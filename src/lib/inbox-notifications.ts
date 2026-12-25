import { inboxReferenceRecord, sendInboxMessage } from 'twenty-sdk/logic-function';

type IncomingNotification = {
  workspaceMemberId: string;
  messageId: string;
  messageThreadId: string;
  senderHandle: string;
};

export const notifyIncomingMessage = async ({
  workspaceMemberId,
  messageId,
  messageThreadId,
  senderHandle,
}: IncomingNotification) => {
  let recordReference = '';
  try {
    recordReference = await inboxReferenceRecord({
      objectNameSingular: 'messageThread',
      recordId: messageThreadId,
    });
  } catch {
    // The notification is still useful when the record cannot be referenced.
  }

  return sendInboxMessage({
    workspaceMemberIds: [workspaceMemberId],
    threadKey: `separator-message-thread:${workspaceMemberId}:${messageThreadId}`,
    idempotencyKey: messageId,
    title: `Separator: ${senderHandle}`,
    text: recordReference
      ? `A new message arrived in Separator: ${recordReference}`
      : 'A new message arrived in Separator. Open Message Threads to view it.',
  });
};
