import { describe, expect, test } from 'bun:test';
import { getTableConfig, jsonb, pgTable, text } from 'drizzle-orm/pg-core';
import { parsePositiveIntEnv } from './client';
import { convert } from './etl/importSqlite';

describe('parsePositiveIntEnv', () => {
  test('returns fallback for undefined, empty, whitespace, non-numeric, or non-positive values', () => {
    expect(parsePositiveIntEnv(undefined, 14)).toBe(14);
    expect(parsePositiveIntEnv('', 14)).toBe(14);
    expect(parsePositiveIntEnv('   ', 14)).toBe(14);
    expect(parsePositiveIntEnv('0', 14)).toBe(14);
    expect(parsePositiveIntEnv('-5', 14)).toBe(14);
    expect(parsePositiveIntEnv('not-a-number', 30)).toBe(30);
    expect(parsePositiveIntEnv('Infinity', 30)).toBe(30);
  });

  test('parses positive integers and floors positive decimals', () => {
    expect(parsePositiveIntEnv('7', 14)).toBe(7);
    expect(parsePositiveIntEnv(' 30 ', 14)).toBe(30);
    expect(parsePositiveIntEnv('14.8', 14)).toBe(14);
  });
});

describe('importSqlite convert', () => {
  test('parses JSON strings for json/jsonb columns without double-encoding', () => {
    const t = pgTable('t', {
      cfg: jsonb('cfg').notNull(),
      label: text('label').notNull(),
    });
    const cols = getTableConfig(t).columns;
    const cfgCol = cols.find((c) => c.name === 'cfg')!;
    const labelCol = cols.find((c) => c.name === 'label')!;

    expect(convert(cfgCol, '{"swissRounds":1}')).toEqual({ swissRounds: 1 });
    expect(convert(cfgCol, '[]')).toEqual([]);
    expect(convert(labelCol, '{"raw":true}')).toBe('{"raw":true}');
  });
});
