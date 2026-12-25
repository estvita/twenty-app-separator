import { defineLogicFunction } from 'twenty-sdk/define';

import { SEND_TEMPLATE_ACTION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  type ActionContext,
  findActionChannelOrThrow,
  parseRecipientOrThrow,
  sendAndRecord,
} from 'src/lib/action-channel';
import { callSeparator } from 'src/lib/separator-api';

const DEFAULT_SENDER_NAME = 'Workflow';

type SendTemplateInput = {
  connectedAccountId?: unknown;
  from?: unknown;
  recipient?: unknown;
  templateName?: unknown;
  language?: unknown;
  variables?: unknown;
  senderName?: unknown;
};

type SeparatorTemplate = { name: string; lang: string; params: string[] };

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// "name: Jane" per line, or an object from an earlier step. Positional variables are named 1, 2, …;
// file_link is the header file URL, button_param the dynamic part of a URL button.
export const parseTemplateVariables = (variables: unknown): Record<string, string> => {
  if (variables && typeof variables === 'object' && !Array.isArray(variables)) {
    return Object.fromEntries(Object.entries(variables).map(([key, value]) => [key.trim(), String(value ?? '').trim()]));
  }
  const result: Record<string, string> = {};
  for (const line of text(variables).split('\n')) {
    const separator = line.indexOf(':');
    if (separator > 0) result[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return result;
};

export const sendSeparatorTemplateAction = async (
  { connectedAccountId, from, recipient, templateName, language, variables, senderName }: SendTemplateInput,
  context: ActionContext,
) => {
  const name = text(templateName);
  if (!name) throw new Error('templateName is required');
  const lang = text(language);
  const thread = parseRecipientOrThrow(recipient);
  const target = await findActionChannelOrThrow({
    connectedAccountId: text(connectedAccountId),
    from: text(from),
    context,
  });
  const { templates } = await callSeparator<{ templates: SeparatorTemplate[] }>(
    target.connection.accessToken, '/api/twenty/templates/', { knot: target.knot },
  );
  const found = templates.filter((template) => template.name === name && (!lang || template.lang === lang));
  if (found.length !== 1) {
    const available = templates.map((template) => `${template.name} (${template.lang})`).join(', ') || 'none';
    throw new Error(found.length
      ? `Template ${name} exists in several languages: set the language. Templates: ${available}.`
      : `The channel has no approved template ${name}. Templates: ${available}.`);
  }
  const params = parseTemplateVariables(variables);
  const missing = found[0].params.filter((param) => !params[param]);
  if (missing.length) throw new Error(`Template ${name} needs the variables: ${missing.join(', ')}`);
  const values = found[0].params.map((param) => `${param}: ${params[param]}`).join(', ');
  return sendAndRecord({
    target,
    thread,
    request: { template: { name, lang: found[0].lang, params } },
    shownText: values ? `Template ${name}: ${values}` : `Template ${name}`,
    senderName: text(senderName) || DEFAULT_SENDER_NAME,
  });
};

export default defineLogicFunction({
  universalIdentifier: SEND_TEMPLATE_ACTION_UNIVERSAL_IDENTIFIER,
  name: 'separator-send-template-action',
  description: 'Sends an approved WhatsApp Business API template through Separator to a phone number: the way to '
    + 'start a conversation or write after 24 hours without a client message.',
  timeoutSeconds: 30,
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        recipient: { type: 'string', description: 'Phone number in international format, e.g. +77001234567.' },
        templateName: { type: 'string', description: 'Name of the approved template. A wrong name fails and lists the templates.' },
        language: { type: 'string', description: 'Template language code, e.g. ru. Only needed when the template has several.' },
        variables: {
          type: 'object',
          description: 'Template variables by name; positional ones are "1", "2", …, file_link is the header file URL, button_param the URL button suffix.',
        },
        from: {
          type: 'string',
          description: 'Number of the WhatsApp channel to send from. Only needed when several are available: the tool then fails and lists them.',
        },
      },
      required: ['recipient', 'templateName'],
    },
  },
  workflowActionTriggerSettings: {
    label: 'Send WhatsApp template',
    icon: 'IconTemplate',
    inputSchema: [{
      type: 'object',
      properties: {
        connectedAccountId: { type: 'string', label: 'Send from', format: 'connection' },
        from: { type: 'string', label: 'WhatsApp channel number (when the account has several)' },
        recipient: { type: 'string', label: 'Phone number' },
        templateName: { type: 'string', label: 'Template name' },
        language: { type: 'string', label: 'Language (when the template has several)' },
        variables: { type: 'string', label: 'Variables, one "name: value" per line', multiline: true },
        senderName: { type: 'string', label: `Sender name shown in Twenty (default "${DEFAULT_SENDER_NAME}")` },
      },
    }],
    outputSchema: [{
      type: 'object',
      properties: { externalId: { type: 'string' }, messageId: { type: 'string' }, messageThreadId: { type: 'string' } },
    }],
  },
  handler: sendSeparatorTemplateAction,
});
