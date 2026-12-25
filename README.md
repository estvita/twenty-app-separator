# WhatsApp Cloud: calls and messages

WhatsApp Cloud API calls and messages in Twenty. Separator connects your WhatsApp Business numbers; this app brings
their conversations and WhatsApp calls into Twenty, so your team answers clients from the CRM and every message lands
on the right Person.

## What you get

- **Conversations in Twenty.** Each WhatsApp number connected in Separator becomes a Twenty message channel.
  Incoming and outgoing messages, with files, appear in the conversation, and members reply from Twenty.
- **Clients matched to People.** WhatsApp numbers match the Person Phones field. Each connection chooses when
  unknown clients get a new Person: always, only once you have written to them, or never.
- **Read receipts.** Opening a conversation marks the client's messages as read in WhatsApp; client reads reach
  Twenty.
- **WhatsApp calls.** Answer and place WhatsApp Business calls in the browser, on the WhatsApp Calls page or a
  Person's WhatsApp call tab. Each call goes to Twenty's call log with its participants and recording.
- **Workflows and AI agents.** Triggers "On message received" and "On message read"; actions "Send Message", "Send
  WhatsApp template" and "Reply in Separator conversation", also available as AI agent tools, for example for AI
  auto-replies.
- **Inbox notifications** about new messages and incoming calls, which each member can turn off.

## Important: how calls ring

A call rings only in a browser tab where the softphone is open: the WhatsApp Calls page or a Person's WhatsApp call
tab. Without an open softphone a member gets only an Inbox notification and cannot answer. The audio goes between the
browser and WhatsApp; closing or reloading the tab drops the current call. The browser asks for microphone access on
the first call.

## Requirements

- A Separator account at separator.biz with at least one channel.
- A paid Separator subscription for each channel. WhatsApp calls need a WhatsApp Business API number with calling
  enabled.

## Setup

1. Install the app from the marketplace.
2. Each member who answers clients opens Settings → Apps preferences → separator.biz → **Add connection** and signs in
   to Separator.
3. In Separator, open **CRM → Twenty** and link channels to the workspace. For calls, choose the workspace in the
   call settings of the WhatsApp number.
4. Send a message to a linked channel: its conversation appears in Twenty.

## Self-hosted Twenty

A self-hosted server installs the app from the Admin panel, no GitHub account or marketplace listing needed.

**Before you start**

- Twenty 2.75 or later, with outgoing access to the npm registry (registry.npmjs.org).
- The server is reachable over HTTPS from the internet: Separator delivers messages and calls to it, and the
  softphone opens inside its pages.
- A server admin account: Settings shows **Admin Panel**. The first user who signed up on the server is a server
  admin.
- On a server with several workspaces, the app works in **one** of them: the workspace that owns the app. Sign in to
  that workspace before the steps below.

**Install**

1. Open Settings → **Admin Panel** → **Apps** and click **Synchronize catalog**. The server loads the app list from
   npm; without the click it does so every hour.
2. In **All App Registrations**, search for **separator** and open **WhatsApp Cloud: calls and messages** by Separator.
3. Click **Claim** in the red banner "Claim this app" (or **Claim ownership** in the Danger zone) and confirm. The
   current workspace becomes the app's owner. Separator delivers messages and calls through the app's server route,
   and Twenty runs it only in the owner workspace: without the claim nothing arrives.
4. Click **Install** in the banner "Install this app on this workspace", then **Install** on the app page.
5. Continue with step 2 of [Setup](#setup): each member adds a connection, then link channels in Separator.

## Pricing

The app is free. Separator channels are paid subscriptions; see separator.biz for plans and prices. Meta bills
WhatsApp Business API template messages separately.

## Privacy

- **What leaves the workspace, and why:** replies, templates and files your members send, read receipts, and the
  numbers members call. They go to Separator (separator.biz), which delivers them to the client's messenger. On
  connection, Separator also receives the workspace id and the member id, so it can push conversations to the right
  member.
- **What comes in:** client messages, files, call details and call recordings, written into your workspace.
- **Retention:** Separator keeps call recordings for 2 days, until the app copies them into Twenty. Other data is
  handled as described in the Separator privacy policy (separator.biz/en/privacy).
- **AI:** the app sends no data to AI providers; AI replies use only the agents configured in your workspace.
- **Deletion:** disconnecting in Twenty stops all transfer for that member. Uninstalling the app deletes its channels
  and conversations from Twenty. To delete data kept by Separator, contact Separator support.

## Support

Support: support@separator.biz or the form at separator.biz/en/support. Terms of service: separator.biz/en/terms-of-service.
