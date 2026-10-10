"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { api, setSession } from "@/lib/api";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { RoleBadge } from "./_components/Badge";

const demoAccounts = [
  {
    role: "admin",
    name: "Ava Admin",
    email: "admin@neostats.local",
    pass: "Admin123!",
    desc: "Manage users, create and delete projects, read the global audit trail.",
  },
  {
    role: "project_manager",
    name: "Priya Manager",
    email: "pm@neostats.local",
    pass: "Pm123456!",
    desc: "Run projects, staff the team, assign work, archive what's finished.",
  },
  {
    role: "team_member",
    name: "Max Member",
    email: "member@neostats.local",
    pass: "Member123!",
    desc: "Work the board: create and update tasks, comment, @mention.",
  },
  {
    role: "viewer",
    name: "Vera Viewer",
    email: "viewer@neostats.local",
    pass: "Viewer123!",
    desc: "Read-only. The server answers every write with a 403.",
  },
];

const principles = [
  {
    n: "01",
    title: "Live by default",
    body: "Socket.IO rooms per project and per user. A task moves on one screen and moves on every other — no refresh, no polling.",
  },
  {
    n: "02",
    title: "Edits never collide silently",
    body: "Every task carries a version. A stale save returns HTTP 409 with the current state so you can resolve it, not lose it.",
  },
  {
    n: "03",
    title: "Roles are enforced on the server",
    body: "Admin, manager, member, viewer — checked per request at the API, not hidden in the UI. Direct calls get a 403 or 404.",
  },
];

const ticker = [
  "Kanban boards",
  "Optimistic locking",
  "Role matrix",
  "Audit trail",
  "@mentions",
  "Live notifications",
  "PostgreSQL",
  "Socket.IO",
];

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.2, 0.7, 0.2, 1] as const } },
};

export default function Home() {
  const router = useRouter();
  const [health, setHealth] = useState<{ ok: boolean; db: boolean } | null>(null);
  const [loadingRole, setLoadingRole] = useState<string | null>(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ ok: false, db: false }));
  }, []);

  const quickLogin = async (acc: (typeof demoAccounts)[0]) => {
    setLoadingRole(acc.role);
    try {
      const res = await api.login(acc.email, acc.pass);
      setSession(res.token, res.user);
      router.push("/dashboard");
    } catch {
      router.push(`/login?email=${encodeURIComponent(acc.email)}`);
    } finally {
      setLoadingRole(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <main className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* ------------------------------ Hero ------------------------------ */}
        <motion.section
          variants={container}
          initial="hidden"
          animate="show"
          className="grid gap-10 pb-14 pt-14 md:pt-20 lg:grid-cols-[1.6fr_1fr] lg:gap-16"
        >
          <div>
            <motion.p variants={item} className="eyebrow flex items-center gap-3">
              <span className="inline-block h-px w-8 bg-ink" />
              Project management, in sync
            </motion.p>

            <motion.h1
              variants={item}
              className="mt-6 text-[clamp(3rem,8.5vw,7.25rem)] leading-[0.92] tracking-[-0.035em]"
            >
              Work moves.
              <br />
              <em className="text-accent">Everyone sees</em> it
              <br />
              the moment it does.
            </motion.h1>

            <motion.p variants={item} className="mt-8 max-w-xl text-lg leading-relaxed text-mute">
              NeoStats is a shared board for teams that edit the same tasks at the same time —
              with live updates, version-checked saves and permissions the server actually
              enforces.
            </motion.p>

            <motion.div variants={item} className="mt-9 flex flex-wrap items-center gap-4">
              <Link href="/dashboard" className="btn btn-primary h-11 px-5 text-sm">
                Open the workspace <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="btn h-11 px-5 text-sm">
                Sign in or register
              </Link>
            </motion.div>
          </div>

          {/* System readout */}
          <motion.aside
            variants={item}
            className="self-end border border-line-strong bg-surface"
            aria-label="System status"
          >
            <div className="flex items-center justify-between border-b border-line-strong px-4 py-2.5">
              <span className="eyebrow">System readout</span>
              <span className="eyebrow">localhost</span>
            </div>
            <dl className="divide-y divide-line font-mono text-xs">
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-mute">api · :4000</dt>
                <dd className={health?.ok ? "text-done" : "text-todo"}>
                  {health === null ? "checking…" : health.ok ? "● operational" : "○ unreachable"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-mute">postgres · :5433</dt>
                <dd className={health?.db ? "text-done" : "text-todo"}>
                  {health === null ? "checking…" : health.db ? "● healthy" : "○ unreachable"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-mute">transport</dt>
                <dd>websocket + polling</dd>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-mute">conflict policy</dt>
                <dd>409 · optimistic lock</dd>
              </div>
            </dl>
          </motion.aside>
        </motion.section>
      </main>

      {/* ----------------------------- Ticker ----------------------------- */}
      <div className="overflow-hidden border-y border-line-strong bg-ink py-3 text-paper" aria-hidden>
        <div className="marquee-track flex w-max gap-10 whitespace-nowrap font-mono text-xs uppercase tracking-[0.14em]">
          {[...ticker, ...ticker, ...ticker, ...ticker].map((t, i) => (
            <span key={i} className="flex items-center gap-10">
              {t}
              <span className="text-accent">✱</span>
            </span>
          ))}
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* --------------------------- Principles --------------------------- */}
        <section className="grid gap-px border-b border-line bg-line py-0 md:grid-cols-3">
          {principles.map((p) => (
            <article key={p.n} className="bg-paper py-10 md:px-8 md:first:pl-0 md:last:pr-0">
              <p className="num text-sm text-accent">{p.n}</p>
              <h3 className="mt-4 font-serif text-3xl leading-none tracking-tight">{p.title}</h3>
              <p className="mt-4 text-sm leading-relaxed text-mute">{p.body}</p>
            </article>
          ))}
        </section>

        {/* ------------------------- Demo personas ------------------------- */}
        <section className="py-16">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="eyebrow">Try it</p>
              <h2 className="mt-3 text-4xl sm:text-5xl">Pick a seat at the table.</h2>
            </div>
            <p className="max-w-xs text-sm text-mute">
              Sign in as a seeded role. Open a second window as someone else to watch changes sync
              live.
            </p>
          </div>

          <ul className="mt-10 border-t border-line-strong">
            {demoAccounts.map((acc, i) => (
              <li
                key={acc.role}
                className="group grid items-center gap-x-6 gap-y-3 border-b border-line py-5 transition-colors hover:bg-ink/[0.03] md:grid-cols-[3rem_14rem_1fr_auto]"
              >
                <span className="num hidden text-sm text-faint md:block">0{i + 1}</span>
                <div>
                  <p className="font-serif text-2xl leading-none">{acc.name}</p>
                  <p className="mt-1.5 font-mono text-[11px] text-mute">{acc.email}</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
                  <span className="shrink-0">
                    <RoleBadge role={acc.role} />
                  </span>
                  <p className="text-sm text-mute">{acc.desc}</p>
                </div>
                <button
                  onClick={() => quickLogin(acc)}
                  disabled={loadingRole !== null}
                  className="btn btn-sm justify-self-start md:justify-self-end"
                >
                  {loadingRole === acc.role ? "Signing in…" : `Enter as ${acc.name.split(" ")[0]}`}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="mt-auto border-t border-line-strong">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 sm:px-6 lg:px-8">
          <span className="font-serif text-xl">
            neostats<span className="text-accent">.</span>
          </span>
          <span className="eyebrow">NeoStats Full Stack Engineering Hackathon · 2026</span>
        </div>
      </footer>
    </div>
  );
}
