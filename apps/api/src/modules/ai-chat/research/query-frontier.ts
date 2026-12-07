/** How far a chain of follow-ups may get from the queries the plan wrote. */
export const MAX_FRONTIER_DEPTH = 3;

type QueryOrigin = 'plan' | 'source' | 'reflection';

interface FrontierEntry {
  query: string;
  depth: number;
  origin: QueryOrigin;
}

/** Terms per query above which SearXNG's AND semantics start matching nothing. */
const MAX_QUERY_TERMS = 6;
/**
 * Removes engine operators the models keep inventing. SearXNG passes them
 * through to engines that mostly ignore them, so a query carrying `site:` comes
 * back either empty or full of results that match nothing but the operator.
 *
 * Quotes get the same treatment for a harsher reason: the engines honour them,
 * so a follow-up phrased as `"Semi-Adjusting BSP-tree" 4250 moving objects`
 * asks for an exact phrase plus four more terms and reliably finds nothing.
 */
export function sanitizeQuery(query: string): string {
  return (
    query
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(
        /\b(?:site|filetype|ext|inurl|intitle|intext|related):\S+/gi,
        ' ',
      )
      .replace(/\b(?:OR|AND)\b/g, ' ')
      .replace(/["«»“”()[\]{}]/g, ' ')
      // Only the quoting apostrophes, so "Godot's" survives intact.
      .replace(/(?<![\p{L}\p{N}])['‘’]|['‘’](?![\p{L}\p{N}])/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** Words that cost a term against the engines' AND without narrowing anything. */
const QUERY_STOPWORDS = new Set([
  'a',
  'ao',
  'aos',
  'as',
  'às',
  'com',
  'como',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'nas',
  'no',
  'nos',
  'o',
  'os',
  'ou',
  'para',
  'pelo',
  'por',
  'qual',
  'quais',
  'que',
  'se',
  'sobre',
  'um',
  'uma',
  'é',
  'an',
  'and',
  'are',
  'for',
  'from',
  'how',
  'in',
  'is',
  'of',
  'on',
  'or',
  'the',
  'to',
  'vs',
  'what',
  'why',
  'with',
]);

/**
 * A proper noun, an API name or a version number is what makes a query find the
 * page the model had in mind; a generic verb is what it can afford to lose.
 */
function isDistinctive(term: string): boolean {
  return /[\p{Lu}]/u.test(term) || /[0-9_]/.test(term);
}

/**
 * Rewrites a query that came back empty into the shortest version still worth
 * searching. Slicing off the head instead — which is what this used to do —
 * keeps the stopwords a query opens with and throws away the proper noun it
 * ends with, so the retry misses for the same reason the original did.
 */
export function relaxQuery(query: string): string {
  const kept = query
    .split(/\s+/)
    .filter((term) => term && !QUERY_STOPWORDS.has(term.toLowerCase()));
  if (kept.length <= MAX_QUERY_TERMS) return kept.join(' ');

  return kept
    .map((term, index) => ({ term, index }))
    .sort(
      (a, b) =>
        Number(isDistinctive(b.term)) - Number(isDistinctive(a.term)) ||
        a.index - b.index,
    )
    .slice(0, MAX_QUERY_TERMS)
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.term)
    .join(' ');
}

/** Loose enough that a reworded repeat of a query still counts as the same one. */
function queryKey(query: string): string {
  const key = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // A query written entirely outside the latin alphabet loses everything to the
  // stripping above, so fall back to comparing it as it came.
  return key || query.toLowerCase().trim();
}

/**
 * The queue of things still worth searching. Sources and the reflection step
 * both feed it, which is what turns a fixed plan into a search that follows
 * whatever the pages actually reveal.
 */
export class QueryFrontier {
  private pending: FrontierEntry[] = [];
  private seen = new Set<string>();

  get size(): number {
    return this.pending.length;
  }

  push(queries: string[], depth: number, origin: QueryOrigin): FrontierEntry[] {
    if (depth > MAX_FRONTIER_DEPTH) return [];
    const added: FrontierEntry[] = [];
    for (const raw of queries) {
      const query = sanitizeQuery(raw);
      if (!query) continue;
      const key = queryKey(query);
      // Never search the same ground twice, whoever proposed it.
      if (!key || this.seen.has(key)) continue;
      this.seen.add(key);
      const entry = { query, depth, origin };
      this.pending.push(entry);
      added.push(entry);
    }
    return added;
  }

  /** Shallowest first, so the plan is exhausted before chasing side threads. */
  take(limit: number): FrontierEntry[] {
    this.pending.sort((a, b) => a.depth - b.depth);
    return this.pending.splice(0, limit);
  }
}
