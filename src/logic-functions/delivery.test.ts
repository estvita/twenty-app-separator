import { beforeEach, describe, expect, it, vi } from 'vitest';

const { runIngest } = vi.hoisted(() => ({ runIngest: vi.fn() }));

vi.mock('src/lib/ingest-core', () => ({ runIngest }));

import { RetryableLogicFunctionError, Response } from 'twenty-sdk/logic-function';

import ingest from 'src/logic-functions/ingest';
import resolver from 'src/logic-functions/resolver';
import { UnknownConnectionError } from 'src/lib/separator';

const context = { workspaceId: 'workspace-1', userWorkspaceId: null, workspaceMemberId: null, retryCount: 0, maxRetries: 3 };
const payload = { authorization: 'Bearer token', body: { knot: 1, name: 'WABA', messages: [] } };
// defineLogicFunction returns the validated config; its handler is the function Twenty runs.
const ingestHandler = ingest.config.handler as Function;
const resolverHandler = resolver.config.handler as Function;

describe('separator-ingest', () => {
  beforeEach(() => vi.resetAllMocks());

  it('asks Twenty to retry a failed ingestion instead of dropping it', async () => {
    runIngest.mockRejectedValue(new Error('upload failed'));
    await expect(ingestHandler(payload, context)).rejects.toBeInstanceOf(RetryableLogicFunctionError);
  });

  it('skips a push whose connection is gone without retrying', async () => {
    runIngest.mockRejectedValue(new UnknownConnectionError('No separator connection matches'));
    await expect(ingestHandler(payload, context)).resolves.toEqual({ skipped: 'No separator connection matches' });
  });
});

describe('separator-resolver', () => {
  it('refuses a push without a token or messages with a 4xx response', async () => {
    const noToken = await resolverHandler({ headers: {}, body: { workspace_id: 'w', messages: [] } });
    const noMessages = await resolverHandler({ headers: { authorization: 'Bearer t' }, body: { workspace_id: 'w' } });
    expect(noToken).toBeInstanceOf(Response);
    expect((noToken as Response).status).toBe(401);
    expect((noMessages as Response).status).toBe(400);
  });

  it('dispatches a valid push to the workspace ingestion', async () => {
    const body = { workspace_id: 'w', knot: 1, name: 'WABA', messages: [] };
    const result = await resolverHandler({ headers: { authorization: 'Bearer t' }, body });
    expect(result).toMatchObject({ workspaceId: 'w', payload: { authorization: 'Bearer t', body } });
  });
});
