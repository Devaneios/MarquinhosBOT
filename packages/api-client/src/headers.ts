/**
 * Merge HTTP header sources case-insensitively into a plain object record.
 * Later sources override earlier keys regardless of letter casing while preserving
 * the winning key's casing; `undefined` sources and entries are ignored.
 */
export function mergeHeaders(
  ...sources: (RequestInit['headers'] | undefined)[]
): Record<string, string> {
  const byLowerKey = new Map<string, [string, string]>();
  for (const source of sources) {
    if (!source) continue;
    if (source instanceof Headers) {
      source.forEach((value, key) => {
        byLowerKey.set(key.toLowerCase(), [key, value]);
      });
    } else if (Array.isArray(source)) {
      for (const [key, value] of source) {
        if (key !== undefined && value !== undefined) {
          byLowerKey.set(key.toLowerCase(), [key, value]);
        }
      }
    } else {
      for (const [key, value] of Object.entries(source)) {
        if (value !== undefined) {
          byLowerKey.set(key.toLowerCase(), [key, String(value)]);
        }
      }
    }
  }
  return Object.fromEntries(byLowerKey.values());
}
