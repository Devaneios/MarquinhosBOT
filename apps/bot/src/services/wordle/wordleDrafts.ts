import { callContract } from '@marquinhos/api-client/bot';
import { writeDraft } from '@marquinhos/contracts/http/routes/wordle/gameplay';
import type { WordleDraftWrite } from '@marquinhos/contracts/wordle';
import { apiClient } from '../marquinhosApiClient';

// One entry per player and community: a new day replaces the old one, so
// the map does not grow with every date played.
const draftRevisions = new Map<string, { date: string; revision: number }>();

/**
 * Writes a **Draft** (the player's persisted in-progress board) with optimistic
 * revision tracking. The module remembers the last saved revision per
 * `(userId, guildId, date)` and, on a conflict, adopts the server's revision
 * and retries the write exactly once. A failed non-conflict write forgets the
 * remembered revision.
 *
 * `isCurrent` lets the caller declare the write stale (for example when a
 * newer autocomplete edit superseded it): stale writes never trigger the
 * retry and never update the remembered revision.
 *
 * @throws Whatever the API client throws on failure.
 */
export async function writeWordleDraft(
  userId: string,
  guildId: string,
  draft: Omit<WordleDraftWrite, 'expectedRevision'>,
  isCurrent: () => boolean = () => true,
) {
  const key = `${userId}:${guildId}`;
  const known = draftRevisions.get(key);
  const remember = (revision: number) =>
    draftRevisions.set(key, { date: draft.date, revision });
  let expectedRevision = known?.date === draft.date ? known.revision : 0;
  let result = await callContract(apiClient(), writeDraft, {
    body: { userId, guildId, ...draft, expectedRevision },
  });
  if (result.data.status === 'saved') {
    if (isCurrent()) remember(result.data.draft.revision);
  } else if (result.data.status === 'conflict') {
    if (!isCurrent()) return result;
    expectedRevision = result.data.draft?.revision ?? 0;
    remember(expectedRevision);
    if (result.data.draft) {
      if (!isCurrent()) return result;
      result = await callContract(apiClient(), writeDraft, {
        body: { userId, guildId, ...draft, expectedRevision },
      });
      if (result.data.status === 'saved' && isCurrent())
        remember(result.data.draft.revision);
    }
  } else if (isCurrent()) {
    draftRevisions.delete(key);
  }
  return result;
}
