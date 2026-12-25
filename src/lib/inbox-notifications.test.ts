import { beforeEach, describe, expect, it, vi } from 'vitest';

const { referenceRecord, sendMessage } = vi.hoisted(() => ({
  referenceRecord: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock('twenty-sdk/logic-function', () => ({
  inboxReferenceRecord: referenceRecord,
  sendInboxMessage: sendMessage,
}));

import { notifyIncomingMessage } from 'src/lib/inbox-notifications';

const incoming = {
  workspaceMemberId: 'member-1',
  messageId: 'message-1',
  messageThreadId: 'thread-1',
  senderHandle: '+12025550142',
};

describe('notifyIncomingMessage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    referenceRecord.mockResolvedValue('[[messageThread:thread-1]]');
    sendMessage.mockResolvedValue({ threadId: 'inbox-thread-1' });
  });

  it('links to the message thread and uses stable keys for repeat deliveries', async () => {
    await notifyIncomingMessage(incoming);

    expect(referenceRecord).toHaveBeenCalledWith({
      objectNameSingular: 'messageThread',
      recordId: 'thread-1',
    });
    expect(sendMessage).toHaveBeenCalledWith({
      workspaceMemberIds: ['member-1'],
      threadKey: 'separator-message-thread:member-1:thread-1',
      idempotencyKey: 'message-1',
      title: 'Separator: +12025550142',
      text: 'A new message arrived in Separator: [[messageThread:thread-1]]',
    });
  });

  it('still sends the notification when the record reference is unavailable', async () => {
    referenceRecord.mockRejectedValue(new Error('No record reference'));

    await notifyIncomingMessage(incoming);

    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      text: 'A new message arrived in Separator. Open Message Threads to view it.',
    }));
  });
});
