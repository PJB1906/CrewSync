"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  api,
  getSessionUser,
  type Comment,
  type Task,
  type Member,
  type User,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { Avatar, StatusBadge } from "@/app/_components/Badge";
import { issueKey } from "@/lib/ui";
import { useToast } from "@/app/_components/ToastContext";
import {
  ArrowLeft,
  Send,
  Trash2,
  AlertTriangle,
  GitBranch,
  AtSign,
  Save,
  ChevronRight,
  RotateCcw,
} from "lucide-react";

export default function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { addToast } = useToast();

  const [currentUser] = useState<User | null>(() => getSessionUser());
  const [task, setTask] = useState<Task | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<Task["status"]>("todo");
  const [assigneeId, setAssigneeId] = useState<string>("");
  const [commentBody, setCommentBody] = useState("");

  const [saving, setSaving] = useState(false);
  const [commentPending, setCommentPending] = useState(false);
  const [conflictState, setConflictState] = useState<{
    serverTask: Task;
    clientDraft: { title: string; description: string; status: Task["status"] };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const taskRes = await api.getTask(id);
      const t = taskRes.task;
      setTask(t);
      setTitle(t.title);
      setDescription(t.description || "");
      setStatus(t.status);
      setAssigneeId(t.assignee_id || "");

      const [commRes, memsRes] = await Promise.all([
        api.listComments(id),
        api.listMembers(t.project_id).catch(() => ({ members: [] })),
      ]);

      setComments(commRes.comments);
      setMembers(memsRes.members);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load task.");
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Real-time synchronization
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !task) return;

    socket.emit("project:join", task.project_id);

    const onTaskUpdated = (updated: Task) => {
      if (updated.id === id) {
        // If conflict is already active, don't silently overwrite
        setTask(updated);
      }
    };

    const onCommentAdded = (comment: Comment) => {
      if (comment.task_id === id) {
        setComments((prev) => {
          if (prev.some((c) => c.id === comment.id)) return prev;
          return [...prev, comment];
        });
      }
    };

    const onCommentDeleted = (data: { id: string }) => {
      setComments((prev) => prev.filter((c) => c.id !== data.id));
    };

    socket.on("task:updated", onTaskUpdated);
    socket.on("comment:added", onCommentAdded);
    socket.on("comment:deleted", onCommentDeleted);

    return () => {
      socket.off("task:updated", onTaskUpdated);
      socket.off("comment:added", onCommentAdded);
      socket.off("comment:deleted", onCommentDeleted);
    };
  }, [id, task]);

  // Save task with Optimistic Concurrency check
  async function handleSave(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!task) return;

    setSaving(true);
    setError(null);

    try {
      const res = await api.updateTask(id, {
        title: title.trim(),
        description: description.trim(),
        status,
        assignee_id: assigneeId ? assigneeId : null,
        version: task.version,
      });

      setTask(res.task);
      setConflictState(null);
      addToast({
        type: "success",
        title: "Task Saved",
        message: `Task updated to version ${res.task.version}`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // HTTP 409: Concurrency conflict
        const latestServerTask = (err.current as Task | undefined) || (await api.getTask(id)).task;
        setConflictState({
          serverTask: latestServerTask,
          clientDraft: { title, description, status },
        });
        addToast({
          type: "warning",
          title: "Version Conflict Detected (409)",
          message: "Another team member made updates concurrently.",
          duration: 6000,
        });
      } else {
        setError(err instanceof Error ? err.message : "Failed to update task.");
      }
    } finally {
      setSaving(false);
    }
  }

  // Resolve conflict: accept server version
  function resolveAcceptServer() {
    if (!conflictState) return;
    const latest = conflictState.serverTask;
    setTask(latest);
    setTitle(latest.title);
    setDescription(latest.description || "");
    setStatus(latest.status);
    setAssigneeId(latest.assignee_id || "");
    setConflictState(null);
    addToast({
      type: "info",
      title: "Server Version Accepted",
      message: `Loaded latest state (version ${latest.version}).`,
    });
  }

  // Resolve conflict: force overwrite with draft on latest version
  async function resolveOverwriteWithDraft() {
    if (!conflictState) return;
    setSaving(true);
    try {
      const res = await api.updateTask(id, {
        title: conflictState.clientDraft.title,
        description: conflictState.clientDraft.description,
        status: conflictState.clientDraft.status,
        assignee_id: assigneeId ? assigneeId : null,
        version: conflictState.serverTask.version,
      });

      setTask(res.task);
      setConflictState(null);
      addToast({
        type: "success",
        title: "Conflict Resolved",
        message: `Changes saved on top of v${conflictState.serverTask.version} → now v${res.task.version}.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resolve conflict.");
    } finally {
      setSaving(false);
    }
  }

  // Add Comment
  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentBody.trim()) return;

    setCommentPending(true);
    try {
      const res = await api.addComment(id, commentBody.trim());
      setComments((prev) => [...prev, res.comment]);
      setCommentBody("");
      addToast({
        type: "success",
        title: "Comment Posted",
        message: "Your message was added to the discussion thread.",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Comment Failed",
        message: err instanceof Error ? err.message : "Could not post comment.",
      });
    } finally {
      setCommentPending(false);
    }
  }

  // Delete Comment
  async function handleDeleteComment(commentId: string) {
    try {
      await api.deleteComment(commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      addToast({
        type: "info",
        title: "Comment Deleted",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Delete Failed",
        message: err instanceof Error ? err.message : "Only author or manager can delete comments.",
      });
    }
  }

  // Mention helper
  function insertMention(email: string) {
    setCommentBody((prev) => (prev ? `${prev} @${email} ` : `@${email} `));
  }

  if (error && !task) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="panel w-full max-w-md p-8">
          <p className="eyebrow text-danger">Error</p>
          <h1 className="mt-3 text-4xl">Task not accessible.</h1>
          <p className="mt-3 text-sm text-mute">{error}</p>
          <button onClick={() => router.back()} className="btn mt-6">
            ← Go back
          </button>
        </div>
      </main>
    );
  }

  if (!task) {
    return (
      <main className="flex flex-1 items-center justify-center p-12">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="eyebrow">Loading task…</p>
        </div>
      </main>
    );
  }

  const assignee = members.find((m) => m.id === assigneeId);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-mute">
        <Link href={`/projects/${task.project_id}`} className="flex items-center gap-1 hover:text-accent">
          <ArrowLeft className="h-3.5 w-3.5" /> Project
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-faint" />
        <span className="num text-faint">{issueKey(task.id)}</span>
        <ChevronRight className="h-3.5 w-3.5 text-faint" />
        <span className="max-w-sm truncate text-ink">{task.title}</span>
      </nav>

      {/* HTTP 409 conflict banner */}
      {conflictState && (
        <div role="alert" className="flex flex-col gap-4 border border-todo bg-todo/10 p-5">
          <div className="flex items-start gap-3">
            <GitBranch className="mt-0.5 h-5 w-5 shrink-0 text-todo" />
            <div>
              <h3 className="text-sm font-semibold text-todo">Someone saved first (HTTP 409)</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink">
                Your edit was based on <strong>v{task.version}</strong>, but the server is already
                on <strong>v{conflictState.serverTask.version}</strong>. Choose which version to keep.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="border border-line bg-surface p-4 text-xs">
              <p className="eyebrow">Your draft · v{task.version}</p>
              <p className="mt-2 text-sm font-semibold">{conflictState.clientDraft.title}</p>
              <p className="mt-1 line-clamp-2 text-mute">
                {conflictState.clientDraft.description || "No description"}
              </p>
              <div className="mt-3">
                <StatusBadge status={conflictState.clientDraft.status} />
              </div>
            </div>
            <div className="border border-accent bg-surface p-4 text-xs">
              <p className="eyebrow text-accent">Server · v{conflictState.serverTask.version}</p>
              <p className="mt-2 text-sm font-semibold">{conflictState.serverTask.title}</p>
              <p className="mt-1 line-clamp-2 text-mute">
                {conflictState.serverTask.description || "No description"}
              </p>
              <div className="mt-3">
                <StatusBadge status={conflictState.serverTask.status} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button onClick={resolveAcceptServer} className="btn btn-sm">
              <RotateCcw className="h-3.5 w-3.5" /> Discard mine, load server version
            </button>
            <button
              onClick={resolveOverwriteWithDraft}
              disabled={saving}
              className="btn btn-primary btn-sm"
            >
              <Save className="h-3.5 w-3.5" /> Re-apply mine onto v{conflictState.serverTask.version}
            </button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        {/* ------------------------------ Left ------------------------------ */}
        <div className="flex min-w-0 flex-col gap-10">
          <form id="task-form" onSubmit={handleSave} className="flex flex-col gap-6">
            <label className="flex flex-col gap-2">
              <span className="eyebrow">Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full border-0 border-b border-line bg-transparent px-0 pb-2 font-serif text-4xl leading-tight tracking-tight focus:border-accent focus:outline-none sm:text-5xl"
              />
            </label>

            <label className="flex flex-col gap-2">
              <span className="eyebrow">Description</span>
              <textarea
                rows={6}
                placeholder="Outline deliverables, acceptance criteria or discussion points…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="field h-auto py-3 text-sm leading-relaxed"
              />
            </label>
          </form>

          {/* Discussion */}
          <section aria-label="Discussion" className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between border-b border-line-strong pb-3">
              <h2 className="text-3xl">Discussion</h2>
              <span className="eyebrow">
                {comments.length} comment{comments.length === 1 ? "" : "s"}
              </span>
            </div>

            {members.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
                <span className="flex shrink-0 items-center gap-1 text-faint">
                  <AtSign className="h-3.5 w-3.5" /> Mention
                </span>
                {members.slice(0, 5).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => insertMention(m.email)}
                    className="shrink-0 border border-line px-2 py-0.5 font-mono text-[11px] text-mute transition-colors hover:border-ink hover:text-ink"
                  >
                    @{m.name.split(" ")[0]}
                  </button>
                ))}
              </div>
            )}

            <ol className="flex max-h-[520px] flex-col gap-4 overflow-y-auto">
              {comments.map((c) => {
                const isAuthor = currentUser?.id === c.author_id;
                return (
                  <li key={c.id} className="flex items-start gap-3">
                    <Avatar name={c.author_name ?? "Collaborator"} seed={c.author_id} size={30} />
                    <div className="min-w-0 flex-1 border border-line bg-surface p-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <p className="flex items-baseline gap-2">
                          <span className="text-[13px] font-semibold">
                            {c.author_name || "Team collaborator"}
                          </span>
                          <span className="num text-[11px] text-faint">
                            {new Date(c.created_at).toLocaleString([], {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                        </p>
                        {(isAuthor ||
                          currentUser?.role === "admin" ||
                          currentUser?.role === "project_manager") && (
                          <button
                            onClick={() => handleDeleteComment(c.id)}
                            className="p-1 text-faint transition-colors hover:text-danger"
                            title="Delete comment"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
                    </div>
                  </li>
                );
              })}
              {comments.length === 0 && (
                <li className="border border-dashed border-line py-10 text-center text-xs text-faint">
                  No comments yet. Start the conversation.
                </li>
              )}
            </ol>

            <form onSubmit={handleAddComment} className="flex gap-2.5">
              <input
                type="text"
                required
                placeholder="Write a comment… (type @email to notify a teammate)"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                className="field h-11 text-sm"
              />
              <button type="submit" disabled={commentPending} className="btn btn-primary h-11">
                <Send className="h-3.5 w-3.5" />
                {commentPending ? "Posting…" : "Post"}
              </button>
            </form>
          </section>
        </div>

        {/* ------------------------------ Right: details ------------------------------ */}
        <aside className="h-fit border border-line-strong bg-surface lg:sticky lg:top-6">
          <div className="flex items-center justify-between border-b border-line-strong px-4 py-3">
            <span className="eyebrow">Details</span>
            <span className="num text-[11px] text-faint">{issueKey(task.id)}</span>
          </div>

          <div className="flex flex-col gap-5 p-4">
            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Status</span>
              <select
                form="task-form"
                value={status}
                onChange={(e) => setStatus(e.target.value as Task["status"])}
                className={`h-10 w-full cursor-pointer appearance-none px-3 text-center text-sm font-medium text-white focus:outline-none ${
                  status === "done" ? "bg-done" : status === "in_progress" ? "bg-doing" : "bg-todo"
                }`}
              >
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Assignee</span>
              <div className="flex items-center gap-2">
                <Avatar name={assignee?.name} seed={assignee?.id} size={28} />
                <select
                  form="task-form"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="field h-10 text-sm"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.project_role})
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <dl className="grid grid-cols-2 gap-y-3 border-t border-line pt-4 text-xs">
              <dt className="text-mute">Version</dt>
              <dd className="num text-right">v{task.version}</dd>
              <dt className="text-mute">Created</dt>
              <dd className="text-right">{new Date(task.created_at).toLocaleDateString()}</dd>
              <dt className="text-mute">Updated</dt>
              <dd className="text-right">{new Date(task.updated_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</dd>
              {task.creator_name && (
                <>
                  <dt className="text-mute">Reporter</dt>
                  <dd className="text-right">{task.creator_name}</dd>
                </>
              )}
            </dl>

            <button type="submit" form="task-form" disabled={saving} className="btn btn-primary w-full">
              <Save className="h-4 w-4" />
              {saving ? "Saving…" : "Save changes"}
            </button>
            <p className="-mt-2 text-[11px] leading-snug text-faint">
              Saves are checked against v{task.version}. If someone else saved first, you&apos;ll
              get to choose which version wins.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
