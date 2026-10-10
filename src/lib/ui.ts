// Small presentation helpers shared across screens.

/** Jira-style issue key derived deterministically from a task/project id. */
export function issueKey(id: string, prefix = "NEO"): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return `${prefix}-${100 + (h % 900)}`;
}

export function initials(name?: string | null): string {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export const STATUS_META = {
  todo: { label: "To do", color: "var(--todo)", bg: "bg-todo" },
  in_progress: { label: "In progress", color: "var(--doing)", bg: "bg-doing" },
  done: { label: "Done", color: "var(--done)", bg: "bg-done" },
} as const;
