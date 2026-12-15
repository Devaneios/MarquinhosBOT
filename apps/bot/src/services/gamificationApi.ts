import { callContract } from '@marquinhos/api-client/bot';
import type { ContractRequest } from '@marquinhos/contracts/http/contract';
import * as gamification from '@marquinhos/contracts/http/routes/gamification';
import { apiClient } from './marquinhosApiClient';

export async function addXP(
  userId: string,
  guildId: string,
  eventType: string,
) {
  return callContract(apiClient(), gamification.addXp, {
    body: { userId, guildId, eventType },
  });
}

export async function postGameResult(
  body: ContractRequest<typeof gamification.recordGameResult>['body'],
) {
  return callContract(apiClient(), gamification.recordGameResult, { body });
}

export async function getUserGameStats(userId: string, guildId: string) {
  return callContract(apiClient(), gamification.getUserGameStats, {
    params: { userId, guildId },
  });
}

export async function getGameLeaderboard(guildId: string, gameType: string) {
  return callContract(apiClient(), gamification.getGameLeaderboard, {
    params: { guildId, gameType },
  });
}

export async function getUserLevel(userId: string, guildId: string) {
  return callContract(apiClient(), gamification.getUserLevel, {
    params: { userId, guildId },
  });
}

export async function getLeaderboard(guildId: string, limit: number = 10) {
  return callContract(apiClient(), gamification.getLeaderboard, {
    params: { guildId },
    query: { limit },
  });
}
