import { Pool } from "pg";

const connectionString =
  process.env.DATABASE_URL ??
  "postgres://neostats:neostats@localhost:5432/neostats";

export const pool = new Pool({ connectionString });

export async function query<T = unknown>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const client = await pool.connect();
  try {
    const res = await client.query(text, params);
    return res.rows as T[];
  } finally {
    client.release();
  }
}

export async function checkDb(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
