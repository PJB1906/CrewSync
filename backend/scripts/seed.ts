import "dotenv/config";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://neostats:neostats@localhost:5432/neostats",
});

const SAMPLE_USERS = [
  { email: "admin@neostats.local", password: "Admin123!", name: "Admin", role: "admin" },
  { email: "user@neostats.local", password: "User1234!", name: "Demo User", role: "user" },
];

async function main() {
  for (const u of SAMPLE_USERS) {
    const hash = await bcrypt.hash(u.password, 10);
    await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name, role = EXCLUDED.role`,
      [u.email, hash, u.name, u.role]
    );
  }
  const { rows } = await pool.query("SELECT id, email FROM users WHERE email = 'user@neostats.local'");
  const userId = rows[0]?.id;
  if (userId) {
    await pool.query("DELETE FROM notes WHERE user_id = $1", [userId]);
    await pool.query(
      `INSERT INTO notes (user_id, title, content) VALUES
       ($1, 'Welcome to NeoStats', 'Sign in with a second browser session to test two users.'),
       ($1, 'Hackathon checklist', 'Migrations + seed make demos reproducible.'),
       ($1, 'Authorization demo', 'Users only see and delete their own notes; admin sees all.')`,
      [userId]
    );
  }
  console.log("Seed complete. Logins:");
  for (const u of SAMPLE_USERS) console.log(` - ${u.email} / ${u.password}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
