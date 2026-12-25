import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent, PageLayoutType, STANDARD_OBJECT } from 'twenty-sdk/define';
import {
  enqueueSnackbar, openSidePanelPage, SidePanelPages, useColorScheme, useLocale, useRecordId, useTranslate,
} from 'twenty-sdk/front-component';
import { LightIconButton, SearchInput, SegmentedControl } from 'twenty-ui/components/input';
import {
  IconCalendar, IconCircleDot, IconClock, IconHash, IconHeadphones, IconPhone, IconPlayerPlay, IconPlayerStop, IconUser,
} from 'twenty-ui/icon';
import { Avatar, Tag, type TagColor } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  CALL_FIELDS, type CallNode, groupByContact, type HistoryItem, mergeHistory, searchPattern, toHistoryItem,
} from 'src/lib/call-history';
import { type PhoneDial } from 'src/logic-functions/phone-dial';
import { type PhoneTicket } from 'src/logic-functions/phone-ticket';

const PHONE_PATH = '/s/separator/phone';
// The softphone's own content: header, ringing or current call, dial form. The call history follows below it.
const FRAME_HEIGHT = 300;

type State = { status: 'loading' | 'error' } | PhoneTicket;

const fetchTicket = () => new RestApiClient().post<PhoneTicket>(PHONE_PATH, {});

const withParams = (url: string, params: Record<string, string>) => {
  const target = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    if (value) target.searchParams.set(key, value);
  }
  return target.toString();
};

// The person's first phone, as digits with the calling code, for the softphone's number field.
const usePersonPhone = (recordId: string | null) => {
  const [digits, setDigits] = useState('');
  useEffect(() => {
    if (!recordId) return;
    let active = true;
    new CoreApiClient()
      .query({
        person: {
          __args: { filter: { id: { eq: recordId } } },
          phones: { primaryPhoneNumber: true, primaryPhoneCallingCode: true },
        },
      })
      .then(({ person }: { person?: { phones?: { primaryPhoneNumber?: string | null; primaryPhoneCallingCode?: string | null } | null } | null }) => {
        const phones = person?.phones;
        const number = `${phones?.primaryPhoneCallingCode ?? ''}${phones?.primaryPhoneNumber ?? ''}`.replace(/\D/g, '');
        if (active) setDigits(number);
      })
      .catch(() => {
        // Without the phone the softphone still opens; the member types the number.
      });
    return () => {
      active = false;
    };
  }, [recordId]);
  return digits;
};

const DIAL_PATH = '/s/separator/dial';
const PAGE_SIZE = 20;
const REFRESH_MS = 30 * 1000;
const SEARCH_DELAY_MS = 300;
const TABLE_CLASS = 'separator-call-history';

type Page = { items: HistoryItem[]; endCursor: string | null; hasNextPage: boolean };
type PageInfo = { endCursor?: string | null; hasNextPage?: boolean | null } | null | undefined;
type View = 'calls' | 'contacts';

const toPage = (calls: (CallNode | null | undefined)[], pageInfo: PageInfo): Page => {
  const seen = new Set<string>();
  const items: HistoryItem[] = [];
  for (const call of calls) {
    if (!call || seen.has(call.id)) continue;
    seen.add(call.id);
    const item = toHistoryItem(call);
    if (item) items.push(item);
  }
  return { items, endCursor: pageInfo?.endCursor ?? null, hasNextPage: !!pageInfo?.hasNextPage };
};

const PAGE_INFO = { endCursor: true, hasNextPage: true } as const;

// Calls of the workspace, of the person on a record page, or of the participants whose number or name matches the
// search, newest first.
const fetchPage = async (personId: string | null, search: string, after: string | null): Promise<Page> => {
  const client = new CoreApiClient();
  const page = { first: PAGE_SIZE, ...(after ? { after } : {}) };
  if (search) {
    const pattern = searchPattern(search);
    const match = { or: [{ handle: { ilike: pattern } }, { displayName: { ilike: pattern } }] };
    const { callParticipants } = await client.query({
      callParticipants: {
        __args: {
          ...page,
          filter: personId ? { and: [{ personId: { eq: personId } }, match] } : match,
          orderBy: [{ createdAt: 'DescNullsLast' }],
        },
        edges: { node: { call: CALL_FIELDS } },
        pageInfo: PAGE_INFO,
      },
    });
    return toPage((callParticipants?.edges ?? []).map((edge: { node: { call?: unknown } }) => edge.node.call as CallNode | null), callParticipants?.pageInfo);
  }
  if (personId) {
    const { callTargets } = await client.query({
      callTargets: {
        __args: { ...page, filter: { targetPersonId: { eq: personId } }, orderBy: [{ createdAt: 'DescNullsLast' }] },
        edges: { node: { call: CALL_FIELDS } },
        pageInfo: PAGE_INFO,
      },
    });
    return toPage((callTargets?.edges ?? []).map((edge: { node: { call?: unknown } }) => edge.node.call as CallNode | null), callTargets?.pageInfo);
  }
  const { calls } = await client.query({
    calls: {
      __args: { ...page, orderBy: [{ startedAt: 'DescNullsLast' }] },
      edges: { node: CALL_FIELDS },
      pageInfo: PAGE_INFO,
    },
  });
  return toPage((calls?.edges ?? []).map((edge: { node: unknown }) => edge.node as CallNode), calls?.pageInfo);
};

const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// Twenty's record table look: 32px rows, light dividers, tertiary headers with icons, gray hover. The worker's styles
// reach the page through the front component's style bridge, so the rules carry their own class.
const TABLE_CSS = `
.${TABLE_CLASS} { border-collapse: separate; border-spacing: 0; width: auto; table-layout: auto;
  font-size: var(--t-font-size-md); color: var(--t-font-color-secondary); }
.${TABLE_CLASS} th, .${TABLE_CLASS} td { height: 32px; padding: 0 8px; border-bottom: 1px solid var(--t-border-color-light);
  border-right: 1px solid var(--t-border-color-light); white-space: nowrap; text-align: left; box-sizing: border-box; }
.${TABLE_CLASS} th:last-child, .${TABLE_CLASS} td:last-child { border-right: 0; }
.${TABLE_CLASS} tbody tr:last-child td { border-bottom: 0; }
.${TABLE_CLASS} th { color: var(--t-font-color-tertiary); font-weight: var(--t-font-weight-medium); }
.${TABLE_CLASS} .sch-head { display: flex; align-items: center; gap: 4px; }
.${TABLE_CLASS} .sch-row:hover td { background: var(--t-background-transparent-light); }
.${TABLE_CLASS} .sch-link { cursor: pointer; }
.${TABLE_CLASS} .sch-link:hover .sch-link-text { text-decoration: underline; }
.${TABLE_CLASS} .sch-contact { color: var(--t-font-color-primary); max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
.${TABLE_CLASS} .sch-contact-inner { display: flex; align-items: center; gap: 8px; min-width: 0; }
.${TABLE_CLASS} .sch-contact-inner span { overflow: hidden; text-overflow: ellipsis; }
.${TABLE_CLASS} .sch-num { font-variant-numeric: tabular-nums; }
.${TABLE_CLASS} .sch-empty { color: var(--t-font-color-tertiary); cursor: default; }
.${TABLE_CLASS} .sch-player td { padding: 4px 8px; }
.${TABLE_CLASS} audio { display: block; width: 100%; height: 32px; }
`;

const useTableStyles = () => {
  useEffect(() => {
    const style = document.createElement('style');
    style.setAttribute('data-separator', TABLE_CLASS);
    style.textContent = TABLE_CSS;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);
};

type Row = { key: string; item: HistoryItem; name: string; personId: string | null; count: number | null };

// Calls of the workspace (or of the person on a record page) from Twenty's call log as a table: search by name or
// number, one row per call or per contact, more calls on demand, the recording played in place. A click on the number
// calls it over WhatsApp from the member's open softphone, without reloading it; a click on the contact opens it.
const CallHistory = ({ personId }: { personId: string | null }) => {
  const { t } = useTranslate();
  const theme = useTheme();
  const locale = useLocale();
  useTableStyles();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('calls');
  const [page, setPage] = useState<Page | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  // Answers of an earlier search or person arrive late and are dropped.
  const generation = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const refresh = useCallback((reset: boolean) => {
    const current = generation.current;
    fetchPage(personId, search, null)
      .then((fresh) => {
        if (current !== generation.current) return;
        setPage((previous) => (reset || !previous
          ? fresh
          : { ...previous, items: mergeHistory(fresh.items, previous.items) }));
      })
      .catch(() => {
        if (current === generation.current) setPage((previous) => previous ?? { items: [], endCursor: null, hasNextPage: false });
      });
  }, [personId, search]);

  useEffect(() => {
    generation.current += 1;
    refresh(true);
    const timer = setInterval(() => refresh(false), REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const loadMore = () => {
    if (!page?.endCursor || loadingMore) return;
    const current = generation.current;
    setLoadingMore(true);
    fetchPage(personId, search, page.endCursor)
      .then((next) => {
        if (current !== generation.current) return;
        setPage((previous) => previous && {
          items: [...previous.items, ...next.items.filter((item) => !previous.items.some((known) => known.id === item.id))],
          endCursor: next.endCursor,
          hasNextPage: next.hasNextPage,
        });
      })
      .catch(() => enqueueSnackbar({ message: t('Could not load the calls. Try again.'), variant: 'error' }))
      .finally(() => setLoadingMore(false));
  };

  const statusTag = (item: HistoryItem): { label: string; color: TagColor } => {
    if (item.status === 'NO_ANSWER') return item.outbound ? { label: t('No answer'), color: 'gray' } : { label: t('Missed'), color: 'red' };
    if (item.status === 'BUSY') return { label: t('Declined'), color: 'orange' };
    if (item.status === 'FAILED') return { label: t('Failed'), color: 'red' };
    return item.outbound ? { label: t('Outgoing'), color: 'blue' } : { label: t('Incoming'), color: 'green' };
  };

  const when = (item: HistoryItem) => (item.startedAt
    ? new Date(item.startedAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '');

  const dial = (item: HistoryItem) => {
    new RestApiClient()
      .post<PhoneDial>(DIAL_PATH, { to: item.number })
      .then((result) => {
        if (result.status === 'sent') {
          setTimeout(() => refresh(false), 5000);
          return;
        }
        const message = result.status === 'offline'
          ? t('Open the WhatsApp softphone to call from Twenty.')
          : t('Your Separator connection no longer works. Connect Separator again in Settings → separator.biz.');
        return enqueueSnackbar({ message, variant: 'warning' });
      })
      .catch(() => enqueueSnackbar({ message: t('Could not start the call. Try again.'), variant: 'error' }));
  };

  // The contact opens in the side panel: the softphone on this page stays connected.
  const openContact = (personId: string) => {
    openSidePanelPage({ page: SidePanelPages.ViewRecord, recordId: personId, objectNameSingular: 'person' })
      .catch(() => enqueueSnackbar({ message: t('Could not open the contact.'), variant: 'error' }));
  };

  if (page === null) return null;
  const grouped = view === 'contacts';
  const rows: Row[] = grouped
    ? groupByContact(page.items).map((group) => ({
      key: group.number, item: group.last, name: group.name, personId: group.personId, count: group.count,
    }))
    : page.items.map((item) => ({ key: item.id, item, name: item.name, personId: item.personId, count: null }));
  const iconSize = theme.icon.size.sm;
  const head = (icon: ReactNode, label: string) => (
    <th><span className="sch-head">{icon}{label}</span></th>
  );
  const columns = 6;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing['2'], padding: `${theme.spacing['2']} ${theme.spacing['3']} ${theme.spacing['3']}` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing['2'], maxWidth: 440 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <SearchInput
            size="sm"
            value={query}
            onValueChange={(value: string) => setQuery(value)}
            placeholder={t('Search by name or number')}
            aria-label={t('Search calls')}
          />
        </div>
        <SegmentedControl<View>
          size="sm"
          aria-label={t('Show calls')}
          value={view}
          onValueChange={(value: View) => setView(value)}
          options={[{ value: 'calls', label: t('All calls') }, { value: 'contacts', label: t('By contact') }]}
        />
      </div>
      {/* On a narrow screen the table keeps its columns and scrolls sideways. */}
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
      <table className={TABLE_CLASS}>
        <thead>
          <tr>
            {head(<IconUser size={iconSize} />, t('Contact'))}
            {head(<IconPhone size={iconSize} />, t('Number'))}
            {grouped ? head(<IconHash size={iconSize} />, t('Calls')) : head(<IconCircleDot size={iconSize} />, t('Status'))}
            {head(<IconCalendar size={iconSize} />, grouped ? t('Last call') : t('Date'))}
            {head(<IconClock size={iconSize} />, t('Duration'))}
            {head(<IconHeadphones size={iconSize} />, t('Recording'))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr><td className="sch-empty" colSpan={columns}>{search ? t('No calls found.') : t('No calls yet.')}</td></tr>
          ) : rows.flatMap((row) => {
            const tag = statusTag(row.item);
            const open = playing === row.item.id && row.item.recording;
            const cells = (
              <tr key={row.key} className="sch-row">
                <td
                  className={row.personId ? 'sch-contact sch-link' : 'sch-contact'}
                  title={row.personId ? t('Open the contact') : undefined}
                  onClick={row.personId ? () => openContact(row.personId!) : undefined}
                >
                  <span className="sch-contact-inner">
                    <Avatar size="sm" name={row.name} colorSeed={row.item.number} />
                    <span className="sch-link-text">{row.name}</span>
                  </span>
                </td>
                <td className="sch-num sch-link" title={t('Call over WhatsApp')} onClick={() => dial(row.item)}>
                  <span className="sch-link-text">+{row.item.number}</span>
                </td>
                {grouped ? <td className="sch-num">{row.count}</td> : <td><Tag color={tag.color}>{tag.label}</Tag></td>}
                <td>{when(row.item)}</td>
                <td className="sch-num">{row.item.seconds !== null ? formatDuration(row.item.seconds) : ''}</td>
                <td>
                  {row.item.recording ? (
                    <LightIconButton
                      size="sm"
                      aria-label={open ? t('Stop the recording') : t('Listen to the recording')}
                      tooltip={open ? t('Stop the recording') : t('Listen to the recording')}
                      onClick={() => setPlaying(open ? null : row.item.id)}
                    >
                      {open ? <IconPlayerStop size={iconSize} /> : <IconPlayerPlay size={iconSize} />}
                    </LightIconButton>
                  ) : null}
                </td>
              </tr>
            );
            if (!open) return [cells];
            return [cells, (
              <tr key={`${row.key}:player`} className="sch-player">
                <td colSpan={columns}>
                  <audio controls autoPlay preload="none" src={row.item.recording ?? undefined} onEnded={() => setPlaying(null)} />
                </td>
              </tr>
            )];
          })}
        </tbody>
      </table>
      </div>
      {page.hasNextPage ? (
        <div>
          <Button variant="outline" size="sm" loading={loadingMore} onClick={loadMore}>{t('Show more')}</Button>
        </div>
      ) : null}
    </div>
  );
};

const Softphone = () => {
  const { t } = useTranslate();
  const theme = useTheme();
  const locale = useLocale();
  const colorScheme = useColorScheme();
  const recordId = useRecordId();
  const dial = usePersonPhone(recordId);
  const [state, setState] = useState<State>({ status: 'loading' });

  // A new link whenever the page would reload (language or theme change): an old link may have expired.
  useEffect(() => {
    let active = true;
    fetchTicket()
      .then((ticket) => {
        if (active) setState(ticket);
      })
      .catch(() => {
        if (active) setState({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [locale, colorScheme]);

  const message = (text: string, alert = false) => (
    <div style={{ padding: theme.spacing['4'] }} role={alert ? 'alert' : undefined}>
      <Text size="sm" color={alert ? 'primary' : 'tertiary'}>{text}</Text>
    </div>
  );

  if (state.status === 'loading') return message(t('Loading...'));
  if (state.status === 'error') return message(t('Could not open the softphone. Refresh the page.'), true);
  if (state.status === 'no_connection') {
    return message(t('Add a Separator connection in Settings → separator.biz to answer WhatsApp calls.'));
  }
  if (state.status === 'invalid_connection') {
    return message(t('Your Separator connection no longer works. Connect Separator again in Settings → separator.biz.'), true);
  }
  if (state.status === 'no_lines') {
    return message(t('No WhatsApp number sends its calls to this workspace yet. Choose this workspace in the call settings of a number in Separator.'));
  }

  if (state.status !== 'ok') return null;
  // The link to Separator's site sits here, not in the softphone: Twenty sandboxes the frame, and the browser refuses
  // Separator's pages in a window opened from it.
  const site = new URL(state.url).host;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
      <div style={{ padding: `${theme.spacing['3']} ${theme.spacing['3']} 0` }}>
        <Text size="md" weight="semibold" color="primary">
          <a href={`https://${site}/`} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{site}</a>
        </Text>
      </div>
      <iframe
        src={withParams(state.url, { embedded: '1', dial, lang: locale, theme: colorScheme })}
        allow="microphone; autoplay"
        title={t('WhatsApp softphone')}
        style={{ display: 'block', width: '100%', height: FRAME_HEIGHT, border: 0 }}
      />
      <CallHistory personId={recordId} />
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'WhatsApp softphone',
  description: 'Answers and places WhatsApp calls of Separator numbers.',
  widgetAvailability: {
    pageLayoutType: PageLayoutType.RECORD_PAGE,
    objectUniversalIdentifiers: [STANDARD_OBJECT.person.universalIdentifier],
  },
  component: Softphone,
});
