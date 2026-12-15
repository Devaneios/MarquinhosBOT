import { callContract } from '@marquinhos/api-client/bot';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as aiChat from '@marquinhos/contracts/http/routes/aiChat';
import { logger } from '@marquinhos/utils/logger';
import { API_RETRIES, apiClient } from '../marquinhosApiClient';

// An agent_task reply can involve a multi-iteration tool-calling loop that
// outlasts the default timeout.
const AI_CHAT_TIMEOUT_MS = 120_000;

export async function respondToTag(
  body: ContractRequest<typeof aiChat.respond>['body'],
) {
  const startedAt = Date.now();
  const data = await callContract(
    apiClient(),
    aiChat.respond,
    { body },
    { timeout: AI_CHAT_TIMEOUT_MS },
  );
  logger.info(
    `[ai-chat] respondToTag user=${body.userId} status=${data.data.status} category=${data.data.category ?? '-'} trace=${data.data.traceId ?? '-'} ${Date.now() - startedAt}ms`,
  );
  return data;
}

export async function askInThread(
  body: ContractRequest<typeof aiChat.askInThread>['body'],
) {
  const startedAt = Date.now();
  const data = await callContract(
    apiClient(),
    aiChat.askInThread,
    { body },
    { timeout: AI_CHAT_TIMEOUT_MS },
  );
  logger.info(
    `[ai-chat] askInThread thread=${body.threadId} status=${data.data.status} trace=${data.data.traceId ?? '-'} ${Date.now() - startedAt}ms`,
  );
  return data;
}

export async function startResearch(
  body: ContractRequest<typeof aiChat.startResearch>['body'],
) {
  // Safe to repeat: the API dedupes on the body's idempotencyKey.
  const data = await callContract(
    apiClient(),
    aiChat.startResearch,
    { body },
    { retries: API_RETRIES },
  );
  logger.info(
    `[ai-chat] startResearch thread=${body.threadId} status=${data.data.status} job=${data.data.status === 'accepted' ? data.data.jobId : '-'}`,
  );
  return data;
}

export async function getResearchJob(jobId: string) {
  return callContract(apiClient(), aiChat.getResearchJob, {
    params: { jobId },
  });
}
