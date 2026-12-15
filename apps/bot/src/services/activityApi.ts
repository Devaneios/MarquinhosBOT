import { callContract } from '@marquinhos/api-client/bot';
import type { GameId } from '@marquinhos/contracts/activity/gameId';
import * as activity from '@marquinhos/contracts/http/routes/activity';
import { apiClient } from './marquinhosApiClient';

/** Reads anonymous counts for channels in a single guild using the bot credential. */
export async function getVoicePresence(guildId: string, channelIds: string[]) {
  return callContract(apiClient(), activity.voicePresence, {
    body: { guildId, channelIds },
  });
}

export async function recordActivityDeepLink(
  userId: string,
  guildId: string,
  game: GameId,
) {
  return callContract(apiClient(), activity.recordDeepLink, {
    body: { userId, guildId, game },
  });
}
