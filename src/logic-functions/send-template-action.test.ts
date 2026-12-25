import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findActionChannelOrThrow, sendAndRecord, callSeparator } = vi.hoisted(() => ({
  findActionChannelOrThrow: vi.fn(), sendAndRecord: vi.fn(), callSeparator: vi.fn(),
}));

vi.mock('src/lib/action-channel', async (original) => ({ ...await original(), findActionChannelOrThrow, sendAndRecord }));
vi.mock('src/lib/separator-api', async (original) => ({ ...await original(), callSeparator }));

import { parseTemplateVariables, sendSeparatorTemplateAction } from 'src/logic-functions/send-template-action';

const target = { connection: { accessToken: 'token' }, channel: { id: 'ch' }, knot: '7' };
const context = { userWorkspaceId: 'uw1' };

describe('separator-send-template-action', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findActionChannelOrThrow.mockResolvedValue(target);
    sendAndRecord.mockResolvedValue({ externalId: 'wamid.1' });
    callSeparator.mockResolvedValue({ templates: [
      { name: 'hello', lang: 'ru', params: ['name'] },
      { name: 'promo', lang: 'ru', params: [] },
      { name: 'promo', lang: 'en', params: [] },
    ] });
  });

  it('reads variables from lines or an object', () => {
    expect(parseTemplateVariables('name: Jane\n1: 10:30\nbroken')).toEqual({ name: 'Jane', 1: '10:30' });
    expect(parseTemplateVariables({ name: 'Jane', 2: 5 })).toEqual({ name: 'Jane', 2: '5' });
  });

  it('sends the channel template with its variables and shows it in the conversation', async () => {
    await sendSeparatorTemplateAction(
      { recipient: '+7 700 123-45-67', templateName: 'hello', variables: 'name: Jane' }, context);
    expect(callSeparator).toHaveBeenCalledWith('token', '/api/twenty/templates/', { knot: '7' });
    expect(sendAndRecord).toHaveBeenCalledWith(expect.objectContaining({
      thread: '77001234567',
      request: { template: { name: 'hello', lang: 'ru', params: { name: 'Jane' } } },
      shownText: 'Template hello: name: Jane',
    }));
  });

  it('refuses an unknown template, an ambiguous language and missing variables', async () => {
    await expect(sendSeparatorTemplateAction({ recipient: '77001234567', templateName: 'nope' }, context))
      .rejects.toThrow('hello (ru)');
    await expect(sendSeparatorTemplateAction({ recipient: '77001234567', templateName: 'promo' }, context))
      .rejects.toThrow('several languages');
    await expect(sendSeparatorTemplateAction({ recipient: '77001234567', templateName: 'hello' }, context))
      .rejects.toThrow('name');
    expect(sendAndRecord).not.toHaveBeenCalled();
  });
});
