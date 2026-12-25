import { defineLogicFunction } from 'twenty-sdk/define';
import { Response, type RoutePayload } from 'twenty-sdk/logic-function';

import {
  INGEST_UNIVERSAL_IDENTIFIER,
  RESOLVER_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { type IngestPayload } from 'src/lib/ingest-core';

type PushBody = IngestPayload['body'] & { workspace_id: string };

// One server-wide URL for every workspace: dispatch by workspace_id, forward the bearer key.
export default defineLogicFunction({
  universalIdentifier: RESOLVER_UNIVERSAL_IDENTIFIER,
  name: 'separator-resolver',
  timeoutSeconds: 60,
  serverRouteTriggerSettings: {
    httpMethods: ['POST'],
    forwardedRequestHeaders: ['authorization'],
  },
  handler: async (event: RoutePayload<PushBody>) => {
    const body = (event.body ?? {}) as PushBody;
    const authorization = event.headers.authorization;
    // A refusal with a 4xx code tells Separator not to retry; a thrown error would look like a server failure.
    if (!authorization) return new Response({ error: 'Bearer token is required' }, { status: 401 });
    if (!body.workspace_id || !Array.isArray(body.messages)) {
      return new Response({ error: 'workspace_id and messages are required' }, { status: 400 });
    }
    return {
      workspaceId: body.workspace_id,
      targetLogicFunctionUniversalIdentifier: INGEST_UNIVERSAL_IDENTIFIER,
      payload: { authorization, body },
    };
  },
});
