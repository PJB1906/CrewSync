import "dotenv/config";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgres://crewsync:crewsync@localhost:5433/crewsync",
});

const SAMPLE_USERS = [
  { email: "admin@crewsync.local", password: "Admin123!", name: "Ava Admin", role: "admin" },
  { email: "pm@crewsync.local", password: "Pm123456!", name: "Priya Manager", role: "project_manager" },
  { email: "member@crewsync.local", password: "Member123!", name: "Max Member", role: "team_member" },
  { email: "viewer@crewsync.local", password: "Viewer123!", name: "Vera Viewer", role: "viewer" },
];

async function main() {
  // Idempotent: wipe demo projects first (cascades members/tasks/comments/notifications/activity).
  await pool.query("DELETE FROM projects WHERE name IN ('Website Redesign', 'Mobile Launch')");
  const ids: Record<string, string> = {};
  for (const u of SAMPLE_USERS) {
    const hash = await bcrypt.hash(u.password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, name = EXCLUDED.name, role = EXCLUDED.role
       RETURNING id`,
      [u.email, hash, u.name, u.role]
    );
    ids[u.email] = rows[0].id;
  }

  const { rows: prows } = await pool.query(
    `INSERT INTO projects (name, description, created_by) VALUES
      ('Website Redesign', 'Marketing site overhaul with realtime collaboration demo.', $1),
      ('Mobile Launch', 'Release checklist for the mobile app.', $1)
     RETURNING id, name`,
    [ids["admin@crewsync.local"]]
  );
  const projects = prows;
  const website = projects.find((p: { name: string }) => p.name === "Website Redesign") ?? projects[0];

  const memberships: Array<[string, string]> = [
    [ids["pm@crewsync.local"], "manager"],
    [ids["member@crewsync.local"], "member"],
    [ids["viewer@crewsync.local"], "viewer"],
  ];
  for (const p of projects) {
    await pool.query(
      "INSERT INTO project_members (project_id, user_id, project_role) VALUES ($1, $2, 'manager') ON CONFLICT DO NOTHING",
      [p.id, ids["admin@crewsync.local"]]
    );
    for (const [uid, role] of memberships) {
      await pool.query(
        "INSERT INTO project_members (project_id, user_id, project_role) VALUES ($1, $2, $3) ON CONFLICT (project_id, user_id) DO UPDATE SET project_role = EXCLUDED.project_role",
        [p.id, uid, role]
      );
    }
  }

  await pool.query("DELETE FROM tasks WHERE project_id = $1", [website.id]);
  const { rows: trows } = await pool.query(
    `INSERT INTO tasks (project_id, title, description, status, assignee_id, created_by) VALUES
      ($1, 'Design homepage', 'Hero + pricing sections', 'in_progress', $2, $3),
      ($1, 'Write launch copy', 'Finalize headlines with marketing', 'todo', $2, $3),
      ($1, 'Fix login redirect', 'Repro: deep link after session expiry', 'todo', $2, $3)
     RETURNING id, title`,
    [website.id, ids["member@crewsync.local"], ids["pm@crewsync.local"]]
  );
  const firstTask = trows[0];
  await pool.query("INSERT INTO comments (task_id, author_id, body) VALUES ($1, $2, $3)", [
    firstTask.id,
    ids["member@crewsync.local"],
    "Started the hero mock — @pm@crewsync.local please review the headline.",
  ]);
  await pool.query(
    `INSERT INTO notifications (user_id, type, entity_type, entity_id, project_id)
     VALUES ($1, 'assignment', 'task', $2, $3)`,
    [ids["member@crewsync.local"], firstTask.id, website.id]
  );
  await pool.query(
    `INSERT INTO activity_logs (user_id, project_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, 'project.created', 'project', $3, '{}')`,
    [ids["admin@crewsync.local"], website.id, website.id]
  );

  console.log("Seed complete. Logins:");
  for (const u of SAMPLE_USERS) console.log(` - ${u.email} / ${u.password} (${u.role})`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
