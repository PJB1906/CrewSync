import "dotenv/config";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";

const candidates = [
  join(process.cwd(), "backend", "db", "migrations"),
  join(process.cwd(), "db", "migrations"),
  join(__dirname, "..", "db", "migrations"),
  join(__dirname, "..", "..", "db", "migrations"),
];
const migrationsDir = candidates.find((p) => existsSync(p)) ?? candidates[0];

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://crewsync:crewsync@localhost:5433/crewsync",
});

async function main() {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())"
  );
  const applied = new Set(
    (await pool.query("SELECT filename FROM schema_migrations")).rows.map((r: { filename: string }) => r.filename)
  );
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (applied.has(f)) {
      console.log(`skip ${f} (already applied)`);
      continue;
    }
    const sql = readFileSync(join(migrationsDir, f), "utf8");
    console.log(`apply ${f}...`);
    await pool.query("BEGIN");
    try {
      await pool.query(sql);
      await pool.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [f]);
      await pool.query("COMMIT");
      console.log(`applied ${f}`);
    } catch (e) {
      await pool.query("ROLLBACK");
      throw e;
    }
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
