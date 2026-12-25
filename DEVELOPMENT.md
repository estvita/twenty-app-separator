# Separator for Twenty: technical reference

The marketplace description is [README.md](README.md); this file is for developers and Twenty server
administrators.

A Twenty application that brings Separator channels (WhatsApp Business, WhatsApp Web, Telegram, OLX and others) into
Twenty as chat message channels. Each Separator `Knot` becomes its own Twenty message channel; one Separator account
serves every channel of a Twenty workspace.

## Install on a Twenty server

Two ways, both run from this folder. First, once per server, save it as a remote and sign in (browser, or an API key
with `--with-token`):

```bash
npx twenty auth login --url https://separator.biz --name separator --use
```

`npx twenty remote list` shows the saved remotes; `-r <name>` picks one for a single command.

### 1. Sync from the CLI

```bash
npx twenty app apply            # build, show the plan, upload and install in the remote's workspace
npx twenty app apply --create   # first time, when the server has no registration of the app yet
```

The app is installed in the remote's workspace at once. `app apply` deletes entities that are no longer in the source
(prune); read the plan before confirming deletions. Repeat the command after every change.

### 2. Upload a package, install from the Twenty UI

```bash
npx twenty app publish          # build and publish to npm or a private Twenty registry
# or
npx twenty app build            # build the package, then upload it on the registration's Distribution tab
```

Then install it in any workspace of the server: Settings → Applications → Separator → **Install**. Publishing may need
settings in `package.json` (package name, version, registry). If the server already has a registration of the app made
by `app apply`, remove it first (`npx twenty app uninstall`, then delete the registration in Admin Panel); this
deletes the app's data: channels, connections, threads.

## Separator address

The address is the server variable `SEPARATOR_URL`: Admin Panel → Applications → Separator → **Config**. Empty means
`https://separator.biz`. The value must be an `https://` origin (no path or port). After changing the address,
reconnect the Separator accounts: their tokens belong to the old server.

The published build may reach only `separator.biz` and its subdomains (`allowedOutboundHosts`,
`src/constants/separator-hosts.ts`); Twenty Cloud enforces the list, a self-hosted server does not. A private build
for a test Separator server adds its origin at build time:

```bash
SEPARATOR_DEV_ORIGIN=https://dev.example.com npx twenty app publish --private
```

The variable also allows that origin's softphone frame to use the microphone. Never set it for a marketplace build.

## Connect

1. In Twenty: Settings → Apps preferences → Separator → **Add connection**. The app's `authorize` function sends the
   workspace ID, receiver route and its Twenty application token (`TWENTY_APP_APPLICATION_ACCESS_TOKEN`) to
   `POST {SEPARATOR_URL}/api/twenty/connect/start/`.
2. Separator calls the app route `POST /s/separator/setup` on that Twenty server with the application token. Twenty
   accepts the token only for the workspace it was issued to, so a matching `workspaceId` and receiver route prove the
   workspace. The token is used once and not stored. No OAuth client is registered, so Twenty lists one Separator app.
3. Twenty opens the Separator page; sign in and confirm. Separator redirects back to Twenty with a one-time code; the
   app redeems it at `/api/twenty/connect/redeem/` and stores the connection token; `on-connect` activates the account
   at `/api/twenty/connect/activate/`.
4. In Separator, link channels to the workspace: **CRM → Twenty** (`/twenty/`) or the channel's **Twenty** tab.

A Twenty message channel is created on the first message of a linked Separator channel, not at connection time.

The connection provider has scope `USER`: Twenty shows the chat reply box only for USER-scope providers. Each member
connects Separator on their own: every connection is a separate account in Separator with its own token, shown on the
Twenty page as "workspace — member". A Separator channel is linked to one member's connection, its Twenty channel is
created on that connection, and only that member replies from Twenty. Reconnecting keeps the account and its channels
and issues a new token; disconnecting stops only that member's connection. All connections of a workspace belong to
one Separator account.

In Settings → Apps preferences → Separator, **Send notifications** lets each member receive messages from their own
Separator connections in Twenty Inbox. It is on by default. Incoming messages are grouped by Message Thread and
repeated deliveries do not create duplicate notifications. The member and the app need Twenty's AI permission for
Inbox messages. When the app's new AI permission is pending after an upgrade, Twenty shows a warning on the Separator
settings page and notifications start after a workspace administrator approves the permission. Notification failures
do not stop message ingestion.

Disconnecting in Twenty calls `/api/twenty/connect/disconnect/`.

Twenty checks each connection with `separator-check-connection` (`POST /api/twenty/connect/status/`) and shows a
banner: an error when Separator refuses the token or the account is inactive (reconnect), a warning when Separator
cannot be reached, a linked channel's subscription has expired, or no channel is linked yet.

Opening a conversation in Twenty sends the client a read receipt through `separator-mark-thread-as-read`
(`POST /api/twenty/read/` with the last client message): WhatsApp Business API and Telegram Business. Other
channels ignore it.

## WhatsApp calls

> **Important.** A call rings only in a browser tab where the softphone is open: the **WhatsApp calls** page of the
> left menu or a person's **WhatsApp call** tab. Twenty does not ring and carries no audio. The softphone is a
> Separator page inside Twenty (`/waba/phone/`); the call's audio goes between the member's browser and WhatsApp
> (WebRTC), and Separator only passes the call setup. With no softphone open, the member gets only an Inbox
> notification about the incoming call and cannot answer it from there; the call rings out unanswered. Closing or
> reloading the tab drops the current call: its audio lives in that tab.

- **Which workspace answers.** In Separator, the WhatsApp Business number's call settings send its calls to Twenty
  and name the workspace. The call then rings for every member of that workspace who has a Separator connection and
  an open softphone; the first to answer takes it. Without that setting the softphone shows "No WhatsApp number sends
  its calls to this workspace yet".
- **Microphone.** The browser asks for microphone access on the first call; without it the call cannot be answered
  or placed.
- **Outgoing calls.** Enter a number in the softphone, or open a person's **WhatsApp call** tab or the **Call on
  WhatsApp** command, which fills in the person's phone. `separator-phone-dial` asks the member's open softphone to
  call. WhatsApp places a business call only to a client who has allowed calls from the business; otherwise the
  softphone shows the refusal.
- **Call log.** At the start of a call, Separator pushes `calls: [{type: "ringing", ...}]`. At the end it pushes
  `{type: "ended", ...}`. From the ended push, the app writes Twenty's Call, its two participants (the client and the
  line, with the member who answered or placed it), the client's Person as the target (the person's timeline shows
  the call) and the recording. The softphone's history below the dialer is this log.
- **Recording.** It is made by the browser tab that held the call and uploaded to Separator, only when recording is on
  in the number's settings. Separator keeps it for 2 days. The app copies it into Twenty's file storage when the call
  ends; once the link has expired, the call stays without a recording.
- **Subscription.** If the number's Separator subscription has expired, Separator declines incoming calls and logs
  them with that reason.

## Workflows and AI agents

- **Event "On message received"** (`messageReceived`): emitted for every new incoming client message after it is
  written to Twenty. Properties: `connectedAccountId` (the "Account" filter), `messageId`, `messageThreadId`,
  `messageChannelId`, `knot`, `senderHandle`, `senderName`, `senderPersonId` (left out when the sender matches no
  Person), `isGroupChat`, `text`, `receivedAt`. Outgoing messages emit none; the event id is stable per message, so a
  repeated push runs a workflow once.
- **Event "On message read"** (`messageRead`): a client read a message sent from the channel (WhatsApp Business API
  read status). Properties: `connectedAccountId`, `messageId`, `messageThreadId`, `messageChannelId`, `knot`,
  `readerHandle`, `readerPersonId`, `readAt`; once per message and reader.
- **Action "Send Message"** (`separator-send-message-action`): a workflow step and an AI agent tool. Sends text to a
  phone number from a WhatsApp channel ("Send from" account; the channel number when the account has several),
  starting the conversation when there is none, and writes it into the conversation. WhatsApp Business API delivers
  free text only within 24 hours of the client's last message.
- **Action "Send WhatsApp template"** (`separator-send-template-action`): sends an approved template of the channel's
  WABA (`POST /api/twenty/templates/` lists them) by name, optional language and variables, one `name: value` per
  line (positional variables `1`, `2`, …, `file_link` for a header file, `button_param` for a URL button). The way to
  start a conversation or write after 24 hours.
- **Action "Reply in Separator conversation"** (`separator-reply`): a workflow step and an AI agent tool. Input:
  `messageThreadId`, `messageText`, optional `senderName` (default "AI agent"). It sends the text through
  `POST {SEPARATOR_URL}/api/twenty/send/` and writes the reply into the thread with `senderName` as the sender, so
  the chat shows that the agent answered. The client receives only the text.

AI auto-reply: a workflow with the trigger "On message received" → an AI Agent step (any agent configured in the
workspace) → "Reply in Separator conversation" with the trigger's `messageThreadId` and the agent's answer; or give
the agent the reply tool and let it decide.

## Message contract

Separator posts incoming and outgoing channel messages to the app's receiver route with
`Authorization: Bearer <connection token>`:

```json
{
  "workspace_id": "Twenty workspace UUID",
  "knot": 123,
  "handle": "+77001112233",
  "name": "WhatsApp Business",
  "phones": true,
  "messages": [{
    "external_id": "source message ID",
    "thread": "+77009998877",
    "text": "Hello",
    "from": {"handle": "+77009998877", "name": "Client"},
    "outgoing": false,
    "received_at": "2026-12-24T08:00:00+00:00",
    "attachments": [{"url": "https://separator.biz/...", "name": "file.pdf"}]
  }]
}
```

Delivery: the route answers 401 or 400 for a push without a token or body and otherwise queues the ingestion and
answers 200. Separator retries a push that gets no answer, 408, 425, 429 or 5xx, with backoff for about 20 minutes,
and drops one refused with another code. The queued ingestion retries its own failures (Twenty allows 3 retries); a
push with an unknown token is skipped. Messages are written by `external_id`, so a repeated push duplicates nothing;
`received_at` is set when Separator queues the message, so retries keep the order. An attachment the link no longer
serves (4xx) is left out and the message still arrives.

`service` is the Separator channel type (`waba`, `waweb`, `telegram`, `olx`).

A push may carry `events` about messages already in Twenty, with `messages` empty:

```json
{"events": [
  {"type": "read", "thread": "77009998877", "external_id": "wamid...", "at": "2026-12-24T08:01:00+00:00"},
  {"type": "deleted", "thread": "555", "external_ids": ["tg:12:345"]}
]}
```

`read` emits "On message read" for an outgoing message; `deleted` deletes the messages (and their edited copies) a
client deleted in Telegram Business. Events for a channel Twenty does not have yet are ignored.

### Contacts

Clients are matched to People before the messages are written, as in Twenty's own WhatsApp and Telegram apps:

- `phones: true` (WhatsApp Business, WhatsApp Web): the client's E.164 number against the Person **Phones** field,
  primary and additional numbers, calling code included. The channel matches on Phones too.
- Telegram and OLX: the client's id against the app's Person field **Telegram ID (Separator)** or
  **OLX ID (Separator)**; the channel matches on it. In a direct chat, a client not found by id matches the one
  Person with the same full name (two words at least, accents and case ignored) and no id of that service; the id is
  then saved on that Person. A homonym or a group member never matches by name.
- Existing People are always linked. **Contact auto-creation** (the app's Separator page, set for each Separator
  connection, as in Twenty's WhatsApp app) decides when a client of that connection's channels that matches nobody
  gets a new Person. A member sees and changes only their own connections, picked in **Connection to configure**
  when they have several:
  - **Sent and Received**: every client;
  - **Sent** (default): a client the connection has written to: when a push carries an outgoing message to it, or
    when a member or the reply action answers it from Twenty. Twenty then links the conversation's earlier messages
    to the new Person by itself;
  - **None**: never.

  The new Person is named after the client (or its number or id) and gets its number or id. Its id is computed from
  the number or id, so a repeated or concurrent push creates it once. A group conversation (several clients) creates
  nobody on a reply.
- Other channel types without phones link no People.

Replies from Twenty go to `POST {SEPARATOR_URL}/api/twenty/send/` with the same token. The body carries `knot`,
`thread`, `text`, `files` (URLs on the Twenty host) and `idempotency_key`; Separator answers with `external_id` and
`sent_at` once the channel accepts the message. An expired Separator subscription returns 403 and the reply is not
sent.
