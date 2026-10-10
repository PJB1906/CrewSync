"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  api,
  getSessionUser,
  type Project,
  type Task,
  type User,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { RoleBadge, StatusBadge } from "../_components/Badge";
import { issueKey } from "@/lib/ui";
import { FolderKanban, ArrowUpRight, AlertCircle } from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

export default function DashboardPage() {
  const router = useRouter();
  const [currentUser] = useState<User | null>(() => getSessionUser());
  const [projects, setProjects] = useState<Project[]>([]);
  const [myTasks, setMyTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "unauthorized" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (typeof window !== "undefined" && !localStorage.getItem("neostats_token")) {
      setStatus("unauthorized");
      return;
    }
    const user = currentUser;

    try {
      const [projRes, notifRes] = await Promise.all([
        api.listProjects(),
        api.listNotifications(true),
      ]);

      setProjects(projRes.projects);
      setUnreadCount(notifRes.unread);

      // Collect tasks across visible projects for analytics & "My Tasks"
      const taskPromises = projRes.projects.slice(0, 10).map((p) =>
        api.listTasks(p.id).catch(() => ({ tasks: [] }))
      );
      const taskResults = await Promise.all(taskPromises);
      const aggregatedTasks: Task[] = taskResults.flatMap((r) => r.tasks);
      setAllTasks(aggregatedTasks);

      if (user) {
        const assigned = aggregatedTasks.filter((t) => t.assignee_id === user.id);
        setMyTasks(assigned);
      }

      setStatus("ready");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStatus("unauthorized");
      } else {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Failed to load dashboard data.");
      }
    }
  }, [currentUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Real-time synchronization
  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    const refresh = () => void loadData();
    s.on("task:created", refresh);
    s.on("task:updated", refresh);
    s.on("task:deleted", refresh);
    s.on("notification:new", refresh);
    s.on("project:created", refresh);
    s.on("project:updated", refresh);

    return () => {
      s.off("task:created", refresh);
      s.off("task:updated", refresh);
      s.off("task:deleted", refresh);
      s.off("notification:new", refresh);
      s.off("project:created", refresh);
      s.off("project:updated", refresh);
    };
  }, [loadData]);

  if (status === "loading") {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="eyebrow">Loading workspace…</p>
        </div>
      </main>
    );
  }

  if (status === "unauthorized") {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="panel w-full max-w-md p-8">
          <p className="eyebrow">401 · Unauthorized</p>
          <h1 className="mt-3 text-4xl">Sign in to continue.</h1>
          <p className="mt-3 text-sm text-mute">
            Your session has expired or you haven&apos;t signed in yet.
          </p>
          <button
            onClick={() => router.push("/login")}
            className="btn btn-primary mt-6 w-full"
          >
            Go to sign in
          </button>
        </div>
      </main>
    );
  }

  // Calculate metrics
  const todoCount = allTasks.filter((t) => t.status === "todo").length;
  const inProgressCount = allTasks.filter((t) => t.status === "in_progress").length;
  const doneCount = allTasks.filter((t) => t.status === "done").length;
  const totalTasks = allTasks.length;
  const completionRate = totalTasks > 0 ? Math.round((doneCount / totalTasks) * 100) : 0;

  const chartData = [
    { name: "To do", value: todoCount, color: "var(--todo)" },
    { name: "In progress", value: inProgressCount, color: "var(--doing)" },
    { name: "Done", value: doneCount, color: "var(--done)" },
  ];

  const projectDistribution = projects.slice(0, 6).map((p) => {
    const projTasks = allTasks.filter((t) => t.project_id === p.id);
    return {
      name: p.name.length > 10 ? p.name.substring(0, 10) + "…" : p.name,
      total: projTasks.length,
      done: projTasks.filter((t) => t.status === "done").length,
    };
  });

  const tooltipStyle = {
    backgroundColor: "var(--surface)",
    border: "1px solid var(--line-strong)",
    borderRadius: 0,
    color: "var(--ink)",
    fontSize: "12px",
    boxShadow: "3px 3px 0 0 var(--line-strong)",
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  const kpis = [
    {
      label: "Projects",
      value: projects.length,
      sub: `${projects.filter((p) => p.status === "active").length} active · ${
        projects.filter((p) => p.status === "archived").length
      } archived`,
    },
    {
      label: "Assigned to me",
      value: myTasks.length,
      sub: `${myTasks.filter((t) => t.status === "in_progress").length} in progress`,
    },
    {
      label: "Work items",
      value: totalTasks,
      sub: `${inProgressCount} active · ${todoCount} waiting`,
    },
    {
      label: "Completion",
      value: `${completionRate}%`,
      sub: `${doneCount} of ${totalTasks} done`,
      bar: completionRate,
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="rise flex flex-col justify-between gap-5 border-b border-line-strong pb-6 md:flex-row md:items-end">
        <div>
          <p className="eyebrow">Overview · {new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</p>
          <h1 className="mt-3 text-5xl sm:text-6xl">
            {greeting}, <em className="text-accent">{currentUser?.name?.split(" ")[0]}</em>.
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute">
            {currentUser && <RoleBadge role={currentUser.role} />}
            <span>{projects.length} accessible projects</span>
            <span aria-hidden>·</span>
            <Link href="/notifications" className="text-ink underline underline-offset-4 hover:text-accent">
              {unreadCount} unread
            </Link>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/projects" className="btn btn-primary">
            <FolderKanban className="h-4 w-4" /> All projects
          </Link>
          {currentUser?.role === "admin" && (
            <Link href="/users" className="btn">
              Manage people
            </Link>
          )}
        </div>
      </header>

      {message && (
        <div className="flex items-center justify-between border border-todo/40 bg-todo/10 p-3 text-sm text-todo">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
          <button onClick={() => void loadData()} className="text-xs font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* KPI strip — one bordered row, not four floating cards */}
      <section
        aria-label="Key figures"
        className="rise grid grid-cols-2 border border-line-strong bg-surface lg:grid-cols-4"
        style={{ animationDelay: "60ms" }}
      >
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className={`p-5 ${i % 2 === 1 ? "border-l border-line" : ""} ${
              i > 1 ? "border-t border-line lg:border-t-0" : ""
            } ${i > 0 ? "lg:border-l lg:border-line" : ""}`}
          >
            <p className="eyebrow">{k.label}</p>
            <p className="num mt-3 text-5xl font-medium leading-none tracking-tight">{k.value}</p>
            <p className="mt-2 text-xs text-mute">{k.sub}</p>
            {"bar" in k && (
              <div className="mt-3 h-1 w-full bg-ink/10">
                <div className="h-1 bg-done transition-all duration-500" style={{ width: `${k.bar}%` }} />
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Charts */}
      <section className="rise grid grid-cols-1 gap-6 lg:grid-cols-3" style={{ animationDelay: "120ms" }}>
        <div className="panel flex flex-col p-5">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Status breakdown</h3>
            <span className="eyebrow">{totalTasks} total</span>
          </div>

          <div className="relative my-3 h-44 w-full">
            {totalTasks > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="var(--surface)"
                      strokeWidth={2}
                    >
                      {chartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center">
                  <div className="text-center">
                    <p className="num text-3xl leading-none">{completionRate}%</p>
                    <p className="eyebrow mt-1">done</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid h-full place-items-center text-xs text-faint">No tasks to chart</div>
            )}
          </div>

          <ul className="mt-auto flex flex-col gap-1.5 border-t border-line pt-3">
            {chartData.map((item) => (
              <li key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-mute">
                  <span className="h-2.5 w-2.5" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="num">{item.value}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel flex flex-col p-5 lg:col-span-2">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Workload by project</h3>
            <Link href="/projects" className="text-xs text-mute underline underline-offset-4 hover:text-accent">
              View all
            </Link>
          </div>

          <div className="mt-4 h-52 w-full">
            {projectDistribution.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projectDistribution} barGap={2} margin={{ left: -20 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="var(--faint)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: "var(--line-strong)" }}
                  />
                  <YAxis stroke="var(--faint)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--ink)", opacity: 0.05 }} />
                  <Bar dataKey="total" name="Total" fill="var(--ink)" radius={0} maxBarSize={22} />
                  <Bar dataKey="done" name="Done" fill="var(--accent)" radius={0} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-faint">No active projects</div>
            )}
          </div>

          <div className="mt-3 flex items-center gap-5 text-xs text-mute">
            <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 bg-ink" /> Total</span>
            <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 bg-accent" /> Done</span>
          </div>
        </div>
      </section>

      {/* Work + projects */}
      <section className="rise grid grid-cols-1 gap-6 lg:grid-cols-2" style={{ animationDelay: "180ms" }}>
        {/* My work */}
        <div className="panel flex flex-col">
          <div className="flex items-baseline justify-between border-b border-line-strong px-5 py-3">
            <h3 className="text-sm font-semibold">Assigned to me</h3>
            <span className="eyebrow">{myTasks.length} items</span>
          </div>

          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {myTasks.length > 0 ? (
              myTasks.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/tasks/${t.id}`}
                    className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink/[0.04]"
                  >
                    <span className="num w-16 shrink-0 text-[11px] text-faint">{issueKey(t.id)}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium group-hover:text-accent">{t.title}</p>
                      <p className="mt-0.5 text-[11px] text-mute">
                        v{t.version} · updated {new Date(t.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusBadge status={t.status} />
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-faint transition-colors group-hover:text-ink" />
                  </Link>
                </li>
              ))
            ) : (
              <li className="px-5 py-10 text-center text-xs text-faint">
                Nothing is assigned to you right now.
              </li>
            )}
          </ul>
        </div>

        {/* Projects */}
        <div className="panel flex flex-col">
          <div className="flex items-baseline justify-between border-b border-line-strong px-5 py-3">
            <h3 className="text-sm font-semibold">Projects</h3>
            <Link href="/projects" className="text-xs text-mute underline underline-offset-4 hover:text-accent">
              View all ({projects.length})
            </Link>
          </div>

          <ul className="max-h-96 divide-y divide-line overflow-y-auto">
            {projects.length > 0 ? (
              projects.map((p) => {
                const projTasks = allTasks.filter((t) => t.project_id === p.id);
                const pDone = projTasks.filter((t) => t.status === "done").length;
                const pTotal = projTasks.length;
                const pPct = pTotal > 0 ? Math.round((pDone / pTotal) * 100) : 0;

                return (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      className="group block px-5 py-3 transition-colors hover:bg-ink/[0.04]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="truncate text-sm font-medium group-hover:text-accent">{p.name}</span>
                        <StatusBadge status={p.status} />
                      </div>
                      <p className="mt-1 truncate text-xs text-mute">
                        {p.description || "No description"}
                      </p>
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="h-1 flex-1 bg-ink/10">
                          <div className="h-1 bg-accent" style={{ width: `${pPct}%` }} />
                        </div>
                        <span className="num w-24 text-right text-[11px] text-mute">
                          {pDone}/{pTotal} · {pPct}%
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })
            ) : (
              <li className="px-5 py-10 text-center text-xs text-faint">No accessible projects found.</li>
            )}
          </ul>
        </div>
      </section>
    </main>
  );
}
