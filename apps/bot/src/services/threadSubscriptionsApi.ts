import { callContract } from '@marquinhos/api-client/bot';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as threads from '@marquinhos/contracts/http/routes/threadSubscriptions';
import { apiClient } from './marquinhosApiClient';

/** Lists or updates only the invoking member’s channel preferences. Throws on API failure. */
export async function threadSubscriptions(
  body: ContractRequest<typeof threads.subscriptions>['body'],
) {
  return (await callContract(apiClient(), threads.subscriptions, { body }))
    .data;
}

/** Candidates only. Check visibility on Discord before sending. Throws on API failure. */
export async function threadSubscribers(guildId: string, channelId: string) {
  return (
    await callContract(apiClient(), threads.subscribers, {
      params: { guildId, channelId },
    })
  ).data;
}
