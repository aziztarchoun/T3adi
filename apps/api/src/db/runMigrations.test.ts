import { randomUUID } from "node:crypto";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, pool as mainPool } from "./client.js";
import { runMigrations } from "./runMigrations.js";
import {
  addSampleReports,
  assertDevelopmentDatabase,
} from "./sampleReports.js";

// Each test gets its own empty database, next to the development one.
let name: string;
let pool: pg.Pool;

beforeEach(async () => {
  name = `t3adi_test_${randomUUID().replaceAll("-", "")}`;
  await mainPool.query(`CREATE DATABASE ${name}`);
  const url = new URL(process.env.DATABASE_URL ?? "");
  url.pathname = `/${name}`;
  pool = new pg.Pool({ connectionString: url.toString() });
});

afterEach(async () => {
  await pool.end();
  await mainPool.query(`DROP DATABASE ${name} WITH (FORCE)`);
});

afterAll(closeDatabase);

async function countReports() {
  const result = await pool.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM reports",
  );
  return result.rows[0]?.count;
}

describe("migrations", () => {
  it("creates no reports in an empty database", async () => {
    const applied = await runMigrations(pool);

    expect(applied[0]).toBe("001_initial.sql");
    expect(await countReports()).toBe(0);
  });

  it("applies nothing the second time", async () => {
    await runMigrations(pool);

    expect(await runMigrations(pool)).toEqual([]);
  });

  it("applies each migration once when two runs overlap", async () => {
    const [first, second] = await Promise.all([
      runMigrations(pool),
      runMigrations(pool),
    ]);

    expect([first.length, second.length].sort()[0]).toBe(0);
  });

  it("upgrades a database from before migrations were recorded", async () => {
    await runMigrations(pool);
    await addSampleReports(pool);
    await pool.query("DROP TABLE schema_migrations");

    await runMigrations(pool);

    expect(await countReports()).toBe(2);
    expect(await runMigrations(pool)).toEqual([]);
  });

  it("leaves nothing behind when a migration fails, so it can be retried", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "t3adi-migrations-"));
    try {
      const file = path.join(directory, "001_broken.sql");
      await writeFile(file, "CREATE TABLE half_done (id int); SELECT nope;");
      await expect(runMigrations(pool, directory)).rejects.toThrow(
        "001_broken.sql",
      );

      await writeFile(file, "CREATE TABLE half_done (id int);");
      expect(await runMigrations(pool, directory)).toEqual(["001_broken.sql"]);
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe("007_two_votes", () => {
  it("drops old disputes and keeps the reports and other votes", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "t3adi-migrations-"));
    try {
      await cp(
        fileURLToPath(new URL("./migrations", import.meta.url)),
        directory,
        {
          recursive: true,
          filter: (source) => !/[/\\]0(0[7-9]|[1-9])/.test(source),
        },
      );
      await runMigrations(pool, directory);
      await addSampleReports(pool);
      const before = await pool.query("SELECT * FROM reports ORDER BY id");
      const votes = ["confirm", "dispute", "dispute", "resolved"];
      for (const vote of votes) {
        const id = randomUUID();
        await pool.query(
          "INSERT INTO devices (id, device_token) VALUES ($1, $2)",
          [id, id],
        );
        await pool.query(
          `INSERT INTO confirmations (id, report_id, device_id, vote)
           VALUES ($1, $2, $1, $3)`,
          [id, before.rows[0].id, vote],
        );
      }

      expect(await runMigrations(pool)).toContain("007_two_votes.sql");

      const after = await pool.query("SELECT * FROM reports ORDER BY id");
      expect(after.rows).toEqual(before.rows);
      const kept = await pool.query<{ vote: string }>(
        "SELECT vote FROM confirmations ORDER BY vote",
      );
      expect(kept.rows.map(({ vote }) => vote)).toEqual([
        "cleared",
        "still_there",
      ]);
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});

describe("sample reports", () => {
  it("can be added again without duplicates", async () => {
    await runMigrations(pool);
    await addSampleReports(pool);
    await addSampleReports(pool);

    expect(await countReports()).toBe(2);
  });

  it("are refused outside a local development database", () => {
    const local = "postgresql://user:password@localhost:55432/roadsafety";
    const remote = "postgresql://user:password@db.example.com:5432/roadsafety";

    expect(() =>
      assertDevelopmentDatabase({ DATABASE_URL: local }),
    ).not.toThrow();
    expect(() => assertDevelopmentDatabase({ DATABASE_URL: remote })).toThrow();
    expect(() =>
      assertDevelopmentDatabase({
        DATABASE_URL: local,
        NODE_ENV: "production",
      }),
    ).toThrow();
  });
});
