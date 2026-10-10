import React from "react";

const tagBase =
  "inline-flex items-center gap-1.5 whitespace-nowrap border font-mono uppercase tracking-[0.08em] leading-none";

function sizeClass(size: "sm" | "md") {
  return size === "sm" ? "px-1.5 py-1 text-[10px]" : "px-2 py-1.5 text-[11px]";
}

export function RoleBadge({ role, size = "sm" }: { role: string; size?: "sm" | "md" }) {
  const sz = sizeClass(size);
  switch (role) {
    case "admin":
      return (
        <span className={`${tagBase} ${sz} border-ink bg-ink text-paper`}>Admin</span>
      );
    case "project_manager":
    case "manager":
      return (
        <span className={`${tagBase} ${sz} border-accent text-accent`}>
          {role === "manager" ? "Manager" : "Project Mgr"}
        </span>
      );
    case "team_member":
    case "member":
      return <span className={`${tagBase} ${sz} border-ink/60 text-ink`}>Member</span>;
    case "viewer":
    default:
      return <span className={`${tagBase} ${sz} border-line text-mute`}>Viewer</span>;
  }
}

export function StatusBadge({ status, size = "sm" }: { status: string; size?: "sm" | "md" }) {
  const sz = sizeClass(size);
  const dot = (cls: string) => <span className={`h-1.5 w-1.5 shrink-0 ${cls}`} />;

  switch (status) {
    case "done":
      return (
        <span className={`${tagBase} ${sz} border-done/40 text-done`}>
          {dot("bg-done")} Done
        </span>
      );
    case "active":
      return (
        <span className={`${tagBase} ${sz} border-done/40 text-done`}>
          {dot("bg-done")} Active
        </span>
      );
    case "in_progress":
      return (
        <span className={`${tagBase} ${sz} border-doing/40 text-doing`}>
          {dot("bg-doing")} In progress
        </span>
      );
    case "todo":
      return (
        <span className={`${tagBase} ${sz} border-todo/40 text-todo`}>
          {dot("bg-todo")} To do
        </span>
      );
    case "archived":
      return (
        <span className={`${tagBase} ${sz} border-line text-faint`}>
          {dot("bg-faint")} Archived
        </span>
      );
    default:
      return <span className={`${tagBase} ${sz} border-line text-mute`}>{status}</span>;
  }
}

/** Avatar chip used on boards, tables and lists. */
export function Avatar({
  name,
  seed,
  size = 24,
}: {
  name?: string | null;
  seed?: string | null;
  size?: number;
}) {
  const label = name
    ? name
        .split(" ")
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "?";
  let h = 0;
  const s = seed ?? name ?? "?";
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const hue = [14, 38, 150, 200, 262, 330][h % 6];
  return (
    <span
      title={name ?? "Unassigned"}
      className="inline-grid shrink-0 place-items-center rounded-full font-mono font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        backgroundColor: name ? `hsl(${hue} 42% 38%)` : "transparent",
        color: name ? "#fffaf2" : "var(--faint)",
        border: name ? "none" : "1px dashed var(--faint)",
      }}
    >
      {label}
    </span>
  );
}

/** Monday-style solid status cell. */
export function StatusCell({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    todo: { label: "To do", cls: "bg-todo" },
    in_progress: { label: "In progress", cls: "bg-doing" },
    done: { label: "Done", cls: "bg-done" },
  };
  const m = map[status] ?? { label: status, cls: "bg-faint" };
  return (
    <span
      className={`inline-flex h-7 w-full min-w-28 items-center justify-center px-2 text-xs font-medium text-white ${m.cls}`}
    >
      {m.label}
    </span>
  );
}
