/**
 * One-off copy of the legacy SQLite database into Postgres.
 *
 *   DATABASE_URL=postgres://… bun packages/database/src/etl/importSqlite.ts /app/data/marquinhos.db
 *
 * Runs the Postgres migrations, refuses to touch a target that already holds
 * user data (the defaults the API seeds on boot are replaced), copies every
 * table in one transaction and fails (rolling everything back) unless each
 * table's row count matches the source, less the orphan AI event rows it
 * drops (see AI_CHILD_TABLES).
 */
import { Database } from 'bun:sqlite';
import { is, sql } from 'drizzle-orm';
import { getTableConfig, PgTable, type PgColumn } from 'drizzle-orm/pg-core';
import { existsSync, rmSync } from 'fs';
import postgres from 'postgres';
import { closeDefaultDb, db as defaultDb, type Db, type Tx } from '../client';
import { runMigrations } from '../migrate';
import * as schema from '../schema';
import { legacySqliteImport } from '../schema';

// Postgres caps one statement at 65535 bind parameters.
const MAX_PARAMS_PER_INSERT = 60_000;

// The API seeds these defaults on its first boot, before the import can run.
// The SQLite rows are authoritative (operators may have tuned them), so these
// tables are emptied and refilled instead of blocking the import.
const SEEDED_TABLES = new Set(['achievements', 'ai_chat_config', 'xp_config']);

// Postgres-only columns that stand in for SQLite's implicit rowid.
const ROWID_COLUMNS: Record<string, string> = { wordlist_review: 'seq' };

// AI event tables are telemetry. SQLite never enforced their parent link or
// (parent, seq) uniqueness, so orphans are dropped and duplicate seqs are
// renumbered instead of failing the import. The parent key has the same name
// on both sides.
const AI_CHILD_TABLES: Record<string, { parent: string; key: string }> = {
  ai_trace_events: { parent: 'ai_traces', key: 'trace_id' },
  ai_thread_items: { parent: 'ai_thread_sessions', key: 'thread_id' },
  ai_research_events: { parent: 'ai_research_jobs', key: 'job_id' },
};

export interface TableReport {
  table: string;
  source: number;
  target: number;
  dropped?: number;
  renumbered?: number;
}

type Row = Record<string, unknown>;

function schemaTables(): PgTable[] {
  return (Object.values(schema) as unknown[]).filter(
    (value): value is PgTable => is(value, PgTable),
  );
}

/** Parents before children, so foreign keys hold at every insert. */
function inDependencyOrder(tables: PgTable[]): PgTable[] {
  const byName = new Map(tables.map((t) => [getTableConfig(t).name, t]));
  const ordered: PgTable[] = [];
  const visited = new Set<string>();
  const visit = (table: PgTable) => {
    const { name, foreignKeys } = getTableConfig(table);
    if (visited.has(name)) return;
    visited.add(name);
    for (const fk of foreignKeys) {
      const parent = getTableConfig(fk.reference().foreignTable).name;
      const parentTable = byName.get(parent);
      if (parentTable) visit(parentTable);
    }
    ordered.push(table);
  };
  for (const table of tables) visit(table);
  return ordered;
}

function sqliteColumns(sqlite: Database, table: string): Set<string> {
  const rows = sqlite
    .query<{ name: string }, [string]>('SELECT name FROM pragma_table_info(?)')
    .all(table);
  return new Set(rows.map((row) => row.name));
}

/** SQLite stored booleans as 0/1 and JSON as text; Postgres wants native types. */
export function convert(column: PgColumn, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (column.dataType === 'boolean') return value === 1 || value === true;
  if (column.dataType === 'json' && typeof value === 'string') {
    return JSON.parse(value);
  }
  return value;
}

async function assertTargetEmpty(db: Db, tables: PgTable[]): Promise<void> {
  for (const table of tables) {
    const { name } = getTableConfig(table);
    if (SEEDED_TABLES.has(name)) continue;
    const [row] = await db.execute<{ present: boolean }>(
      sql`SELECT EXISTS (SELECT 1 FROM ${sql.identifier(name)}) AS present`,
    );
    if (row?.present) {
      throw new Error(
        `Target table ${name} already has rows; refusing to import over live data`,
      );
    }
  }
}

/**
 * Pong matches are game data, so conflicts with the new foreign keys and
 * winner check are not repaired: they abort the import before anything is
 * written, listing the rows to fix in the SQLite file. Same rules as the
 * migration 0004 pre-check.
 */
function assertLegacyPongConsistent(sqlite: Database): void {
  if (
    sqliteColumns(sqlite, 'pong_tournament_matches').size === 0 ||
    sqliteColumns(sqlite, 'pong_tournament_entries').size === 0
  ) {
    return;
  }
  const conflicts = sqlite
    .query<Row, []>(
      `SELECT m.id, m.tournament_id, m.player_a, m.player_b, m.winner_id,
              CASE WHEN m.player_a IS NOT NULL AND a.user_id IS NULL THEN 'missing_player_a'
                   WHEN m.player_b IS NOT NULL AND b.user_id IS NULL THEN 'missing_player_b'
                   ELSE 'winner_not_participant' END AS issue
       FROM pong_tournament_matches m
       LEFT JOIN pong_tournament_entries a
         ON a.tournament_id = m.tournament_id AND a.user_id = m.player_a
       LEFT JOIN pong_tournament_entries b
         ON b.tournament_id = m.tournament_id AND b.user_id = m.player_b
       WHERE (m.player_a IS NOT NULL AND a.user_id IS NULL)
          OR (m.player_b IS NOT NULL AND b.user_id IS NULL)
          OR (m.winner_id IS NOT NULL AND m.winner_id IS NOT m.player_a
              AND m.winner_id IS NOT m.player_b)`,
    )
    .all();
  if (conflicts.length > 0) {
    throw new Error(
      `Legacy pong tournament conflicts: ${JSON.stringify(conflicts)}`,
    );
  }
}

async function repairAiChildren(
  tx: Tx,
  table: string,
  rows: Row[],
): Promise<{ rows: Row[]; dropped: number; renumbered: number }> {
  const link = AI_CHILD_TABLES[table];
  if (!link) return { rows, dropped: 0, renumbered: 0 };

  // Parents precede children in inDependencyOrder, so they are copied already.
  const parents = await tx.execute<{ id: string }>(
    sql`SELECT ${sql.identifier(link.key)} AS id FROM ${sql.identifier(link.parent)}`,
  );
  const known = new Set(parents.map((row) => row.id));
  const kept = rows.filter((row) => known.has(row[link.key] as string));

  const maxSeq = new Map<string, number>();
  for (const row of kept) {
    const parent = row[link.key] as string;
    maxSeq.set(parent, Math.max(maxSeq.get(parent) ?? 0, Number(row.seq)));
  }
  // Rows arrive in rowid order: the first keeps its seq, later duplicates
  // move past the parent's highest seq.
  const seen = new Set<string>();
  let renumbered = 0;
  const repaired = kept.map((row) => {
    const parent = row[link.key] as string;
    if (!seen.has(`${parent}\u0000${row.seq}`)) {
      seen.add(`${parent}\u0000${row.seq}`);
      return row;
    }
    const seq = maxSeq.get(parent)! + 1;
    maxSeq.set(parent, seq);
    seen.add(`${parent}\u0000${seq}`);
    renumbered++;
    return { ...row, seq };
  });
  return { rows: repaired, dropped: rows.length - kept.length, renumbered };
}

async function copyTable(
  sqlite: Database,
  tx: Tx,
  table: PgTable,
): Promise<TableReport> {
  const { name, columns } = getTableConfig(table);
  const available = sqliteColumns(sqlite, name);
  // A table the SQLite file never had (older deploys) simply stays empty.
  if (available.size === 0) return { table: name, source: 0, target: 0 };

  const rowidColumn = ROWID_COLUMNS[name];
  const copied = columns.filter(
    (column) => available.has(column.name) || column.name === rowidColumn,
  );
  const selectList = copied
    .map((column) =>
      column.name === rowidColumn
        ? `rowid AS "${column.name}"`
        : `"${column.name}"`,
    )
    .join(', ');
  const sourceRows = sqlite
    .query<Row, []>(`SELECT ${selectList} FROM "${name}" ORDER BY rowid`)
    .all();
  const { rows, dropped, renumbered } = await repairAiChildren(
    tx,
    name,
    sourceRows,
  );

  const batchSize = Math.max(
    1,
    Math.floor(MAX_PARAMS_PER_INSERT / copied.length),
  );
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize).map((row) => {
      const converted: Row = {};
      for (const column of copied) {
        converted[column.name] = convert(column, row[column.name]);
      }
      return converted;
    });
    await tx.insert(table).values(batch);
  }

  const [counted] = await tx.execute<{ n: number }>(
    sql`SELECT COUNT(*)::int AS n FROM ${sql.identifier(name)}`,
  );
  return {
    table: name,
    source: sourceRows.length,
    target: counted?.n ?? 0,
    ...(dropped ? { dropped } : {}),
    ...(renumbered ? { renumbered } : {}),
  };
}

/**
 * wordle_days has no SQLite source. Compat triggers create its rows while
 * wordle_daily and wordle_sessions are copied; days known only from sessions
 * (no wordle_daily row) still need their counters, as in migration 0005.
 */
async function deriveWordleDayStats(tx: Tx): Promise<void> {
  await tx.execute(sql`
    UPDATE wordle_days d SET
      players_count = ss.players_count,
      winners_count = ss.winners_count,
      total_attempts = ss.total_attempts,
      created_at = ss.created_at
    FROM (
      SELECT guild_id, word_date,
             count(*) FILTER (WHERE attempts > 0)::integer AS players_count,
             count(*) FILTER (WHERE solved)::integer AS winners_count,
             coalesce(sum(attempts) FILTER (WHERE solved), 0)::integer AS total_attempts,
             min(created_at) AS created_at
      FROM wordle_sessions GROUP BY guild_id, word_date
    ) ss
    WHERE d.guild_id = ss.guild_id AND d.word_date = ss.word_date AND d.word IS NULL`);
}

const SERIAL_COLUMN_TYPES = new Set([
  'PgSerial',
  'PgSmallSerial',
  'PgBigSerial53',
  'PgBigSerial64',
]);

/** Explicit ids were copied, so each serial sequence must resume after them. */
async function resetSequences(tx: Tx, tables: PgTable[]): Promise<void> {
  for (const table of tables) {
    const { name, columns } = getTableConfig(table);
    for (const column of columns) {
      if (!SERIAL_COLUMN_TYPES.has(column.columnType)) continue;
      await tx.execute(sql`
        SELECT setval(
          pg_get_serial_sequence(${name}, ${column.name}),
          COALESCE(MAX(${sql.identifier(column.name)}), 1),
          MAX(${sql.identifier(column.name)}) IS NOT NULL
        ) FROM ${sql.identifier(name)}`);
    }
  }
}

/**
 * Writes a consistent, self-contained copy of the SQLite database (WAL
 * folded in) next to it, and returns its path. This copy is the rollback
 * point if the cutover goes wrong.
 */
export function backupSqlite(sqlitePath: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = sqlitePath.replace(
    /(\.db)?$/,
    `.pre-postgres-${stamp}.db`,
  );
  const sqlite = new Database(sqlitePath, { readonly: true });
  try {
    sqlite.query('VACUUM INTO ?').run(backupPath);
  } finally {
    sqlite.close();
  }
  return backupPath;
}

export async function importSqlite(
  sqlitePath: string,
  db: Db,
): Promise<TableReport[]> {
  const sqlite = new Database(sqlitePath, { readonly: true });
  try {
    await runMigrations(db);
    const tables = inDependencyOrder(schemaTables());
    await assertTargetEmpty(db, tables);
    assertLegacyPongConsistent(sqlite);

    return await db.transaction(async (tx) => {
      // DELETE, not TRUNCATE: Postgres refuses to truncate a table other
      // tables reference, even when those are empty (checked above).
      for (const name of SEEDED_TABLES) {
        await tx.execute(sql`DELETE FROM ${sql.identifier(name)}`);
      }
      const reports: TableReport[] = [];
      for (const table of tables) {
        reports.push(await copyTable(sqlite, tx, table));
      }
      await deriveWordleDayStats(tx);
      await resetSequences(tx, tables);

      const mismatched = reports.filter(
        (r) => r.source - (r.dropped ?? 0) !== r.target,
      );
      if (mismatched.length > 0) {
        throw new Error(
          `Row counts differ: ${mismatched
            .map((r) => `${r.table} ${r.source}→${r.target}`)
            .join(', ')}`,
        );
      }
      // Same transaction as the copy: the marker exists iff the data does.
      await tx
        .insert(legacySqliteImport)
        .values({ imported_at: Date.now(), snapshot_path: sqlitePath });
      return reports;
    });
  } finally {
    sqlite.close();
  }
}

export type LegacyImportOutcome =
  | { status: 'no-source' }
  | { status: 'already-imported'; importedAt: number; snapshotPath: string }
  | { status: 'imported'; snapshotPath: string; reports: TableReport[] };

const LEGACY_IMPORT_ADVISORY_LOCK_KEY = 815_224_003;

/**
 * Runs the SQLite import unless it already ran. Snapshots the source first and
 * imports from the snapshot, which is kept as the rollback point. On failure
 * the snapshot is deleted (the source is read-only, so it is unchanged) and
 * the error propagates, so a crash-looping API can't fill the disk.
 */
export async function importLegacySqliteOnce(
  sqlitePath: string,
  db: Db,
): Promise<LegacyImportOutcome> {
  if (!existsSync(sqlitePath)) return { status: 'no-source' };

  const run = async (): Promise<LegacyImportOutcome> => {
    await runMigrations(db);
    const [done] = await db.select().from(legacySqliteImport);
    if (done) {
      return {
        status: 'already-imported',
        importedAt: done.imported_at,
        snapshotPath: done.snapshot_path,
      };
    }

    const snapshotPath = backupSqlite(sqlitePath);
    try {
      const reports = await importSqlite(snapshotPath, db);
      return { status: 'imported', snapshotPath, reports };
    } catch (error) {
      rmSync(snapshotPath, { force: true });
      throw error;
    }
  };

  if (db === defaultDb && process.env.DATABASE_URL) {
    const lockClient = postgres(process.env.DATABASE_URL, {
      max: 1,
      connect_timeout: 10,
      onnotice: () => undefined,
    });
    try {
      await lockClient`SELECT pg_advisory_lock(${LEGACY_IMPORT_ADVISORY_LOCK_KEY})`;
      try {
        return await run();
      } finally {
        try {
          await lockClient`SELECT pg_advisory_unlock(${LEGACY_IMPORT_ADVISORY_LOCK_KEY})`;
        } catch {
          // Preserve import outcome/error; closing lockClient releases the session lock.
        }
      }
    } finally {
      await lockClient.end({ timeout: 5 });
    }
  }

  return await run();
}

if (import.meta.main) {
  const sqlitePath = process.argv[2];
  if (!sqlitePath) {
    console.error('usage: bun importSqlite.ts <path-to-marquinhos.db>');
    process.exit(2);
  }
  try {
    const outcome = await importLegacySqliteOnce(sqlitePath, defaultDb);
    if (outcome.status === 'imported') console.table(outcome.reports);
    console.log(outcome);
  } catch (error) {
    console.error('Import failed; Postgres was left unchanged.', error);
    process.exitCode = 1;
  } finally {
    await closeDefaultDb();
  }
}
