import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";

const MIGRATIONS_DIRECTORY = fileURLToPath(
  new URL("./migrations", import.meta.url),
);
// Any fixed number: it only has to be the same for every migration run.
const MIGRATION_LOCK_ID = 7_383_234;

/**
 * Applies the migrations that this database has not had yet, in filename
 * order, and returns their names. Each one is applied and recorded together,
 * so a failed migration leaves nothing behind.
 *
 * Databases from before migrations were recorded run files 001 to 006 once
 * more. Those files are safe to repeat. Newer ones don't have to be.
 */
export async function runMigrations(
  pool: Pool,
  directory = MIGRATIONS_DIRECTORY,
): Promise<string[]> {
  const files = (await readdir(directory))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  const applied: string[] = [];
  const client = await pool.connect();
  try {
    // Two releases starting together must not apply the same file twice.
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         filename text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const recorded = await client.query<{ filename: string }>(
      "SELECT filename FROM schema_migrations",
    );
    const done = new Set(recorded.rows.map(({ filename }) => filename));

    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(path.join(directory, file), "utf8");
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [file],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration ${file} failed`, { cause: error });
      }
      applied.push(file);
    }
    return applied;
  } finally {
    // Closing the connection also releases the lock.
    client.release(true);
  }
}
