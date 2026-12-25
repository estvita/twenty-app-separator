import { defineLogicFunction } from 'twenty-sdk/define';
import { RetryableLogicFunctionError } from 'twenty-sdk/logic-function';

import { INGEST_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { type IngestPayload, runIngest } from 'src/lib/ingest-core';
import { UnknownConnectionError } from 'src/lib/separator';

// Twenty runs this queued, after it has answered Separator, and retries only RetryableLogicFunctionError:
// any other error would drop the messages. Ingestion is idempotent (external ids, stable event ids, notification
// idempotency keys), so a retry writes nothing twice.
export default defineLogicFunction({
  universalIdentifier: INGEST_UNIVERSAL_IDENTIFIER,
  name: 'separator-ingest',
  timeoutSeconds: 60,
  handler: async (payload: IngestPayload) => {
    try {
      return await runIngest(payload);
    } catch (error) {
      if (error instanceof UnknownConnectionError) {
        console.warn(`Separator push skipped: ${error.message}`);
        return { skipped: error.message };
      }
      throw new RetryableLogicFunctionError(
        `Separator ingest failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  },
});
