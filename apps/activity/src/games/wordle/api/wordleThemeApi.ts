import { apiBase } from '@/platform/api/apiBase';
import { fetchContract } from '@marquinhos/api-client/browser';
import * as routes from '@marquinhos/contracts/http/routes/wordle/theme';
import type { WordleTheme } from '@marquinhos/contracts/wordle';

export async function getWordleTheme(
  token: string,
  guildId: string,
  manage = false,
) {
  const response = await fetchContract(
    apiBase(),
    manage ? routes.manageTheme : routes.getTheme,
    { params: { guildId } },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data.theme;
}

export async function saveWordleTheme(
  token: string,
  guildId: string,
  theme: WordleTheme,
) {
  const response = await fetchContract(
    apiBase(),
    routes.updateTheme,
    { params: { guildId }, body: { theme } },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data.theme;
}
