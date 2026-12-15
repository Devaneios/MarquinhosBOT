import { callContract } from '@marquinhos/api-client/bot';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as emojiReaction from '@marquinhos/contracts/http/routes/emojiReaction';
import { apiClient } from './marquinhosApiClient';

export async function chooseEmojiReactions(
  body: ContractRequest<typeof emojiReaction.choose>['body'],
) {
  return callContract(apiClient(), emojiReaction.choose, { body });
}
