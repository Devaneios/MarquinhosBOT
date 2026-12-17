import { apiBase } from '@/platform/api/apiBase';
import type { DiscordIdentity } from '@/platform/discord/auth';
import { fetchContract } from '@marquinhos/api-client/browser';
import {
  isPrivateCasino,
  type GameId,
} from '@marquinhos/contracts/activity/gameId';
import type {
  CreatedRoom,
  RoomListing,
} from '@marquinhos/contracts/http/routes/activity';
import * as activityApi from '@marquinhos/contracts/http/routes/activity';

export type { CreatedRoom, RoomListing };

export function createRoom({
  game,
  identity,
  queueEnabled,
  ruleset,
}: {
  game: GameId;
  identity: DiscordIdentity;
  queueEnabled: boolean;
  ruleset?: string;
}): Promise<CreatedRoom> {
  if (isPrivateCasino(game))
    return Promise.reject(new Error('Este jogo é individual.'));
  return fetchContract(apiBase(), activityApi.createRoom, {
    body: {
      accessToken: identity.accessToken,
      instanceId: identity.instanceId,
      guildId: identity.guildId,
      game,
      queueEnabled,
      ...(ruleset !== undefined ? { ruleset } : {}),
    },
  }).then((response) => response.data);
}

export function getAvailableRooms(
  identity: DiscordIdentity,
): Promise<RoomListing[]> {
  return fetchContract(apiBase(), activityApi.listRooms, {
    body: {
      accessToken: identity.accessToken,
      instanceId: identity.instanceId,
      guildId: identity.guildId,
    },
  }).then((response) => response.data);
}
