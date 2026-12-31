import { closeDatabase, pool } from "./client.js";
import { runMigrations } from "./runMigrations.js";

async function migrate() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to run migrations");
  }
  const applied = await runMigrations(pool);
  for (const file of applied) console.log(`Applied ${file}`);
  if (applied.length === 0) console.log("No new migrations");
}

migrate()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
