import { useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useTranslate } from 'twenty-sdk/front-component';
import { SettingsRow } from 'twenty-ui/components/settings';
import { Radio, RadioGroup, Select } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { useTheme } from 'twenty-ui/theme';

import { PERSON_PREFERENCES_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { type ContactCreationPolicy } from 'src/lib/person-preferences';

const PREFERENCES_PATH = '/s/separator/person-preferences';
const SETUP_PATH = '/s/separator/setup';

type SetupInfo = {
  separatorUrl: string;
  channels: Array<{ id: string; displayName: string | null; handle: string }>;
};
type ConnectionSummary = { id: string; name: string; handle: string };
type Preferences = {
  connections: ConnectionSummary[];
  connectedAccountId: string | null;
  contactCreationPolicy: ContactCreationPolicy | null;
  notificationsEnabled: boolean;
  notificationPermissionPending: boolean;
};

const PersonPreferences = () => {
  const { t } = useTranslate();
  const theme = useTheme();
  const [policy, setPolicy] = useState<ContactCreationPolicy>('SENT');
  const [connections, setConnections] = useState<ConnectionSummary[]>([]);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [notificationPermissionPending, setNotificationPermissionPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'load' | 'save' | null>(null);
  const [setup, setSetup] = useState<SetupInfo | null>(null);
  const [setupError, setSetupError] = useState(false);

  const applyConnection = (result: Preferences) => {
    setConnections(result.connections);
    setConnectionId(result.connectedAccountId);
    if (result.contactCreationPolicy) setPolicy(result.contactCreationPolicy);
  };

  useEffect(() => {
    let active = true;
    new RestApiClient()
      .post<Preferences>(PREFERENCES_PATH, {})
      .then((result) => {
        if (active) {
          applyConnection(result);
          setNotificationsEnabled(result.notificationsEnabled);
          setNotificationPermissionPending(result.notificationPermissionPending);
        }
      })
      .catch(() => {
        if (active) setError('load');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    new RestApiClient()
      .post<SetupInfo>(SETUP_PATH, {})
      .then((result) => {
        if (active) setSetup(result);
      })
      .catch(() => {
        if (active) setSetupError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const post = async (body: object, undo: () => void) => {
    setSaving(true);
    setError(null);
    try {
      applyConnection(await new RestApiClient().post<Preferences>(PREFERENCES_PATH, { connectedAccountId: connectionId, ...body }));
    } catch {
      undo();
      setError('save');
    } finally {
      setSaving(false);
    }
  };

  const saveNotifications = (checked: boolean) => {
    const previous = notificationsEnabled;
    setNotificationsEnabled(checked);
    void post({ notificationsEnabled: checked }, () => setNotificationsEnabled(previous));
  };

  // Settings belong to the connection picked here; switching it loads that connection's settings.
  const selectConnection = (id: string) => {
    const previous = connectionId;
    setConnectionId(id);
    void post({ connectedAccountId: id }, () => setConnectionId(previous));
  };

  const savePolicy = (value: ContactCreationPolicy) => {
    const previous = policy;
    setPolicy(value);
    void post({ contactCreationPolicy: value }, () => setPolicy(previous));
  };

  const policyOptions: Array<{ value: ContactCreationPolicy; title: string; description: string }> = [
    { value: 'SENT_AND_RECEIVED', title: t('Sent and Received'), description: t('Clients I’ve messaged and received messages from.') },
    { value: 'SENT', title: t('Sent'), description: t('Clients I’ve messaged.') },
    { value: 'NONE', title: t('None'), description: t('Don’t create contacts.') },
  ];

  return (
    <div style={{ padding: theme.spacing['4'] }}>
      {connections.length > 1 && connectionId && (
        <div style={{ marginBottom: theme.spacing['4'] }}>
          <Text id="separator-connection-label" size="sm" color="tertiary">{t('Connection to configure')}</Text>
          <Select.Root<string>
            items={connections.map(({ id, name, handle }) => ({ value: id, label: `${name} · ${handle}` }))}
            value={connectionId}
            onValueChange={(value, details) => {
              if (details.reason === 'item-press' && value && value !== connectionId) selectConnection(value);
            }}
            disabled={loading || saving}
          >
            <Select.Trigger aria-labelledby="separator-connection-label">
              <Select.Value />
              <Select.Icon />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner alignItemWithTrigger={false}>
                <Select.Popup aria-labelledby="separator-connection-label">
                  {connections.map(({ id, name, handle }) => (
                    <Select.Item key={id} value={id}>
                      <Select.ItemText>{`${name} · ${handle}`}</Select.ItemText>
                      <Select.ItemIndicator />
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </div>
      )}
      <section>
        <Text weight="medium" color="primary">{t('Contact auto-creation')}</Text>
        <Text size="sm" color="tertiary">
          {t('Create People for the clients of this connection’s Separator channels. Existing contacts are always linked.')}
        </Text>
        {!loading && !connectionId && <p>{t('Add a Separator connection to choose this setting.')}</p>}
        <RadioGroup
          value={policy}
          onValueChange={(value) => savePolicy(value as ContactCreationPolicy)}
          disabled={loading || saving || !connectionId}
          aria-label={t('Contact auto-creation')}
          style={{ marginTop: theme.spacing['2'] }}
        >
          {policyOptions.map((option) => (
            <label
              key={option.value}
              style={{ display: 'flex', gap: theme.spacing['3'], alignItems: 'center', padding: `${theme.spacing['2']} 0` }}
            >
              <Radio value={option.value} aria-describedby={`policy-${option.value}`} />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <Text weight="medium" color="primary">{option.title}</Text>
                <Text id={`policy-${option.value}`} size="sm" color="tertiary">{option.description}</Text>
              </span>
            </label>
          ))}
        </RadioGroup>
      </section>
      <div style={{ marginTop: theme.spacing['4'] }}>
        <SettingsRow
          checked={notificationsEnabled}
          disabled={loading || saving}
          onCheckedChange={saveNotifications}
          description={t('Show incoming messages from my Separator connections in my Twenty Inbox.')}
        >
          {t('Send notifications')}
        </SettingsRow>
      </div>
      {notificationsEnabled && notificationPermissionPending && (
        <p role="alert">{t('Approve the Separator app AI permission in Twenty to receive Inbox notifications.')}</p>
      )}
      <section style={{ marginTop: theme.spacing['6'] }}>
        <h3>{t('Connect Separator')}</h3>
        <p>{t('Add a Separator connection in this app, then choose your channels in Separator.')}</p>
        {setupError && <p role="alert">{t('Could not load connection details. Refresh the page.')}</p>}
        {!setup && !setupError && <p>{t('Loading connection details...')}</p>}
        {setup && (
          <>
            {setup && <p><a href={`${setup.separatorUrl}/twenty/`} target="_blank" rel="noreferrer">{t('Choose channels in Separator')}</a></p>}
            <h4>{t('Connected channels')}</h4>
            {setup.channels.length === 0
              ? <p>{t('No channels have sent messages yet.')}</p>
              : <ul>{setup.channels.map((channel) => (
                  <li key={channel.id}>{channel.displayName || channel.handle}</li>
                ))}</ul>}
          </>
        )}
      </section>
      {loading && <p>{t('Loading...')}</p>}
      {error && (
        <p role="alert">
          {error === 'load'
            ? t('Could not load this setting. Refresh the page.')
            : t('Could not save this setting. Try again.')}
        </p>
      )}
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: PERSON_PREFERENCES_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'Separator settings',
  component: PersonPreferences,
});
