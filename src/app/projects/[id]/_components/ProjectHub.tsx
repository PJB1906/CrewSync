"use client";

import React, { useCallback, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  api,
  getSessionUser,
  type Project,
  type Task,
  type Member,
  type ActivityEntry,
  type User,
  ApiError,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { Avatar, RoleBadge, StatusBadge, StatusCell } from "@/app/_components/Badge";
import { issueKey } from "@/lib/ui";
import { Modal } from "@/app/_components/Modal";
import { useToast } from "@/app/_components/ToastContext";
import {
  Plus,
  Users,
  Activity as ActivityIcon,
  LayoutGrid,
  List,
  Search,
  Trash2,
  UserPlus,
  Layers,
  ChevronRight,
  Pencil,
} from "lucide-react";

export interface ProjectHubProps {
  projectId: string;
  defaultTab?: "tasks" | "team" | "activity";
}

export function ProjectHub({ projectId, defaultTab = "tasks" }: ProjectHubProps) {
  const { addToast } = useToast();

  const [tab, setTab] = useState<"tasks" | "team" | "activity">(defaultTab);
  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [currentUser] = useState<User | null>(() => getSessionUser());
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [taskSearch, setTaskSearch] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>("all");
  const [taskAssigneeFilter, setTaskAssigneeFilter] = useState<string>("all");

  // Modals
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskStatus, setTaskStatus] = useState<Task["status"]>("todo");
  const [taskAssignee, setTaskAssignee] = useState<string>("");
  const [taskPending, setTaskPending] = useState(false);

  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<"manager" | "member" | "viewer">("member");
  const [memberPending, setMemberPending] = useState(false);

  // Edit project (rename / description)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPending, setEditPending] = useState(false);

  // User project role
  const userMemberRecord = useMemo(() => {
    if (!currentUser) return null;
    return members.find((m) => m.id === currentUser.id);
  }, [currentUser, members]);

  const canManage =
    currentUser?.role === "admin" || userMemberRecord?.project_role === "manager";
  const canWrite =
    canManage ||
    currentUser?.role === "project_manager" ||
    userMemberRecord?.project_role === "member";

  const loadProjectData = useCallback(async () => {
    try {
      const [projRes, tasksRes, memsRes, actRes] = await Promise.all([
        api.getProject(projectId),
        api.listTasks(projectId),
        api.listMembers(projectId),
        api.getActivity(projectId),
      ]);

      setProject(projRes.project);
      setTasks(tasksRes.tasks);
      setMembers(memsRes.members);
      setActivity(actRes.activity);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load project details.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadProjectData();
    api.lookupUsers().then((r) => setAllUsers(r.users)).catch(() => {});
  }, [loadProjectData]);

  // Real-time socket room subscription
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.emit("project:join", projectId);

    const refresh = () => void loadProjectData();
    socket.on("task:created", refresh);
    socket.on("task:updated", refresh);
    socket.on("task:deleted", refresh);
    socket.on("comment:added", refresh);
    socket.on("activity:new", refresh);
    socket.on("member:changed", refresh);
    socket.on("project:updated", refresh);

    return () => {
      socket.emit("project:leave", projectId);
      socket.off("task:created", refresh);
      socket.off("task:updated", refresh);
      socket.off("task:deleted", refresh);
      socket.off("comment:added", refresh);
      socket.off("activity:new", refresh);
      socket.off("member:changed", refresh);
      socket.off("project:updated", refresh);
    };
  }, [projectId, loadProjectData]);

  // Create Task
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    setTaskPending(true);
    try {
      const res = await api.createTask(projectId, {
        title: taskTitle.trim(),
        description: taskDesc.trim(),
        status: taskStatus,
        assignee_id: taskAssignee ? taskAssignee : null,
      });

      setTasks((prev) => [res.task, ...prev]);
      setTaskTitle("");
      setTaskDesc("");
      setTaskStatus("todo");
      setTaskAssignee("");
      setIsTaskModalOpen(false);

      addToast({
        type: "success",
        title: "Task Created",
        message: `"${res.task.title}" added to project.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to create task",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setTaskPending(false);
    }
  };

  // Quick Status Change on Kanban/Table
  const handleQuickStatusChange = async (task: Task, nextStatus: Task["status"]) => {
    if (task.status === nextStatus) return;
    try {
      const res = await api.updateTask(task.id, {
        status: nextStatus,
        version: task.version,
      });

      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      addToast({
        type: "info",
        title: "Status Updated",
        message: `Task moved to ${nextStatus}`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        addToast({
          type: "warning",
          title: "Version Conflict (HTTP 409)",
          message: "Another team member edited this task. Refreshing state…",
        });
        void loadProjectData();
      } else {
        addToast({
          type: "error",
          title: "Update Failed",
          message: err instanceof Error ? err.message : "Permission denied.",
        });
      }
    }
  };

  // Delete Task
  const handleDeleteTask = async (taskId: string, title: string) => {
    if (!confirm(`Are you sure you want to delete task "${title}"?`)) return;
    try {
      await api.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      addToast({
        type: "success",
        title: "Task Deleted",
        message: `"${title}" removed from project.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Delete Failed",
        message: err instanceof Error ? err.message : "Only managers can delete tasks.",
      });
    }
  };

  // Add Member
  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;

    setMemberPending(true);
    try {
      await api.addMember(projectId, selectedUserId, selectedRole);
      setIsMemberModalOpen(false);
      setSelectedUserId("");
      setSelectedRole("member");
      void loadProjectData();
      addToast({
        type: "success",
        title: "Member Added",
        message: "New collaborator added to project team.",
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to add member",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setMemberPending(false);
    }
  };

  // Remove Member
  const handleRemoveMember = async (userId: string, name: string) => {
    if (!confirm(`Remove ${name} from this project?`)) return;
    try {
      await api.removeMember(projectId, userId);
      setMembers((prev) => prev.filter((m) => m.id !== userId));
      addToast({
        type: "info",
        title: "Member Removed",
        message: `${name} has been removed from this project.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to remove member",
        message: err instanceof Error ? err.message : "Permission denied.",
      });
    }
  };

  // Rename / edit project details
  const openEditProject = () => {
    if (!project) return;
    setEditName(project.name);
    setEditDescription(project.description ?? "");
    setIsEditModalOpen(true);
  };

  const handleUpdateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = editName.trim();
    if (!name) return;

    setEditPending(true);
    try {
      const res = await api.updateProject(projectId, {
        name,
        description: editDescription.trim(),
      });
      setProject(res.project);
      setIsEditModalOpen(false);
      addToast({
        type: "success",
        title: "Project Updated",
        message: `Saved as "${res.project.name}".`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to update project",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setEditPending(false);
    }
  };

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesSearch =
        t.title.toLowerCase().includes(taskSearch.toLowerCase()) ||
        t.description?.toLowerCase().includes(taskSearch.toLowerCase());
      const matchesStatus =
        taskStatusFilter === "all" || t.status === taskStatusFilter;
      const matchesAssignee =
        taskAssigneeFilter === "all" || t.assignee_id === taskAssigneeFilter;
      return matchesSearch && matchesStatus && matchesAssignee;
    });
  }, [tasks, taskSearch, taskStatusFilter, taskAssigneeFilter]);

  // Tasks grouped by status for Kanban
  const kanbanColumns = useMemo(() => {
    return {
      todo: filteredTasks.filter((t) => t.status === "todo"),
      in_progress: filteredTasks.filter((t) => t.status === "in_progress"),
      done: filteredTasks.filter((t) => t.status === "done"),
    };
  }, [filteredTasks]);

  // Available users to add as members
  const availableUsersToAdd = useMemo(() => {
    const existingIds = new Set(members.map((m) => m.id));
    return allUsers.filter((u) => !existingIds.has(u.id));
  }, [allUsers, members]);

  if (loading) {
    return (
      <main className="flex flex-1 items-center justify-center p-12">
        <div className="flex flex-col items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="eyebrow">Loading project…</p>
        </div>
      </main>
    );
  }

  if (error && !project) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="panel w-full max-w-md p-8">
          <p className="eyebrow text-danger">Error</p>
          <h1 className="mt-3 text-4xl">Project unavailable.</h1>
          <p className="mt-3 text-sm text-mute">{error}</p>
          <Link href="/projects" className="btn mt-6">
            ← Back to projects
          </Link>
        </div>
      </main>
    );
  }

  if (!project) return null;

  const columns: {
    key: "todo" | "in_progress" | "done";
    label: string;
    empty: string;
    dot: string;
  }[] = [
    { key: "todo", label: "To do", empty: "Nothing waiting", dot: "bg-todo" },
    { key: "in_progress", label: "In progress", empty: "Nothing active", dot: "bg-doing" },
    { key: "done", label: "Done", empty: "Nothing finished yet", dot: "bg-done" },
  ];

  const tabs = [
    { key: "tasks" as const, label: "Board", icon: Layers, count: tasks.length },
    { key: "team" as const, label: "Team", icon: Users, count: members.length },
    { key: "activity" as const, label: "Activity", icon: ActivityIcon, count: activity.length },
  ];

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-mute">
        <Link href="/projects" className="hover:text-accent">
          Projects
        </Link>
        <ChevronRight className="h-3.5 w-3.5 text-faint" />
        <span className="max-w-xs truncate text-ink">{project.name}</span>
      </nav>

      {/* Project header */}
      <header className="rise flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-5xl">{project.name}</h1>
            <StatusBadge status={project.status} size="md" />
            {canManage && (
              <button
                onClick={openEditProject}
                className="p-1.5 text-mute transition-colors hover:text-accent"
                title="Rename or edit project"
                aria-label="Rename or edit project"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-mute">
            {project.description || "No project description provided."}
          </p>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex -space-x-1.5">
              {members.slice(0, 6).map((m) => (
                <span key={m.id} className="rounded-full ring-2 ring-paper">
                  <Avatar name={m.name} seed={m.id} size={26} />
                </span>
              ))}
            </div>
            {members.length > 6 && (
              <span className="text-xs text-mute">+{members.length - 6}</span>
            )}
            {userMemberRecord && (
              <span className="eyebrow">Your role · {userMemberRecord.project_role}</span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {canManage && (
            <button onClick={openEditProject} className="btn">
              <Pencil className="h-4 w-4" /> Edit project
            </button>
          )}
          {canManage && (
            <button onClick={() => setIsMemberModalOpen(true)} className="btn">
              <UserPlus className="h-4 w-4" /> Add member
            </button>
          )}
          {canWrite && (
            <button onClick={() => setIsTaskModalOpen(true)} className="btn btn-primary">
              <Plus className="h-4 w-4" /> Create task
            </button>
          )}
        </div>
      </header>

      {/* Tabs (Jira-style underline) + view switch */}
      <div className="flex items-end justify-between border-b border-line-strong">
        <div className="flex" role="tablist">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.key)}
                className={`relative flex items-center gap-2 px-4 py-3 text-[13px] font-medium transition-colors ${
                  active ? "text-ink" : "text-mute hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
                <span className="num bg-ink/10 px-1.5 text-[10px] leading-4">{t.count}</span>
                {active && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-accent" />}
              </button>
            );
          })}
        </div>

        {tab === "tasks" && (
          <div className="mb-2 hidden items-center border border-line sm:flex">
            {(
              [
                { key: "kanban", label: "Board view", icon: LayoutGrid },
                { key: "table", label: "Table view", icon: List },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.key}
                  onClick={() => setViewMode(v.key)}
                  title={v.label}
                  aria-label={v.label}
                  aria-pressed={viewMode === v.key}
                  className={`p-1.5 transition-colors ${
                    viewMode === v.key ? "bg-ink text-paper" : "text-mute hover:text-ink"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ============================ BOARD ============================ */}
      {tab === "tasks" && (
        <div className="flex flex-col gap-5">
          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full min-w-[220px] max-w-xs flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input
                type="text"
                placeholder="Search tasks"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                className="field h-9 pl-9 text-xs"
              />
            </div>

            <select
              value={taskAssigneeFilter}
              onChange={(e) => setTaskAssigneeFilter(e.target.value)}
              className="field h-9 w-auto text-xs"
              aria-label="Filter by assignee"
            >
              <option value="all">Assignee: all</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="field h-9 w-auto text-xs"
              aria-label="Filter by status"
            >
              <option value="all">Status: all</option>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="done">Done</option>
            </select>

            {(taskSearch || taskStatusFilter !== "all" || taskAssigneeFilter !== "all") && (
              <button
                onClick={() => {
                  setTaskSearch("");
                  setTaskStatusFilter("all");
                  setTaskAssigneeFilter("all");
                }}
                className="btn btn-ghost btn-sm"
              >
                Clear filters
              </button>
            )}
            <span className="eyebrow ml-auto">
              {filteredTasks.length} of {tasks.length} tasks
            </span>
          </div>

          {/* Kanban */}
          {viewMode === "kanban" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {columns.map((col) => {
                const items = kanbanColumns[col.key];
                return (
                  <section
                    key={col.key}
                    aria-label={col.label}
                    className="flex min-h-[420px] flex-col bg-ink/[0.045]"
                  >
                    <header className="flex items-center justify-between px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 ${col.dot}`} />
                        <h3 className="eyebrow text-ink">{col.label}</h3>
                        <span className="num text-[11px] text-mute">{items.length}</span>
                      </div>
                      {canWrite && col.key === "todo" && (
                        <button
                          onClick={() => setIsTaskModalOpen(true)}
                          className="p-1 text-mute transition-colors hover:text-ink"
                          aria-label="Create task"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      )}
                    </header>

                    <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
                      {items.map((t) => (
                        <TaskCard
                          key={t.id}
                          task={t}
                          canManage={canManage}
                          canWrite={canWrite}
                          onStatusChange={handleQuickStatusChange}
                          onDelete={handleDeleteTask}
                        />
                      ))}
                      {items.length === 0 && (
                        <div className="grid flex-1 place-items-center border border-dashed border-line p-6 text-xs text-faint">
                          {col.empty}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {/* Table (Monday-style: solid status cells) */}
          {viewMode === "table" && (
            <div className="overflow-x-auto border border-line-strong bg-surface">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line-strong">
                    {["Key", "Task", "Status", "Assignee", "Ver", "Updated", ""].map((h) => (
                      <th key={h} className="eyebrow px-4 py-2.5 font-normal">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredTasks.map((t) => (
                    <tr key={t.id} className="group transition-colors hover:bg-ink/[0.03]">
                      <td className="num px-4 py-2.5 text-[11px] text-faint">{issueKey(t.id)}</td>
                      <td className="max-w-xs px-4 py-2.5">
                        <Link href={`/tasks/${t.id}`} className="font-medium hover:text-accent">
                          {t.title}
                        </Link>
                        {t.description && (
                          <p className="mt-0.5 truncate text-[11px] text-mute">{t.description}</p>
                        )}
                      </td>
                      <td className="w-40 px-4 py-2.5">
                        {canWrite ? (
                          <StatusSelect
                            value={t.status}
                            onChange={(s) => handleQuickStatusChange(t, s)}
                          />
                        ) : (
                          <StatusCell status={t.status} />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2 whitespace-nowrap text-xs">
                          <Avatar name={t.assignee_name} seed={t.assignee_id} size={22} />
                          {t.assignee_name || <span className="text-faint">Unassigned</span>}
                        </span>
                      </td>
                      <td className="num px-4 py-2.5 text-xs text-mute">v{t.version}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-mute">
                        {new Date(t.updated_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                          <Link href={`/tasks/${t.id}`} className="btn btn-sm">
                            Open
                          </Link>
                          {canManage && (
                            <button
                              onClick={() => handleDeleteTask(t.id, t.title)}
                              className="p-1.5 text-mute transition-colors hover:text-danger"
                              title="Delete task"
                              aria-label={`Delete ${t.title}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTasks.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center text-xs text-faint">
                        No tasks match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ============================ TEAM ============================ */}
      {tab === "team" && (
        <div className="flex flex-col gap-5">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-3xl">Team</h2>
              <p className="mt-1 text-sm text-mute">Who is on this project and what they can do.</p>
            </div>
            {canManage && (
              <button onClick={() => setIsMemberModalOpen(true)} className="btn btn-primary">
                <UserPlus className="h-4 w-4" /> Add member
              </button>
            )}
          </div>

          <div className="overflow-x-auto border border-line-strong bg-surface">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-line-strong">
                  {["Member", "Email", "Project role", ""].map((h) => (
                    <th key={h} className="eyebrow px-4 py-2.5 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {members.map((m) => (
                  <tr key={m.id} className="hover:bg-ink/[0.03]">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3 font-medium">
                        <Avatar name={m.name} seed={m.id} size={28} />
                        {m.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-mute">{m.email}</td>
                    <td className="px-4 py-3">
                      <RoleBadge role={m.project_role} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {canManage && m.id !== currentUser?.id && (
                        <button
                          onClick={() => handleRemoveMember(m.id, m.name)}
                          className="p-1.5 text-mute transition-colors hover:text-danger"
                          title="Remove member"
                          aria-label={`Remove ${m.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =========================== ACTIVITY =========================== */}
      {tab === "activity" && (
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-3xl">Activity</h2>
            <p className="mt-1 text-sm text-mute">
              Every change on this project, newest first.
            </p>
          </div>

          <ol className="relative ml-2 border-l border-line-strong">
            {activity.map((a) => (
              <li key={a.id} className="relative pb-5 pl-6">
                <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 bg-accent" />
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-sm">
                    <span className="font-semibold">{a.user_name || "A collaborator"}</span>{" "}
                    <span className="text-mute">did</span>{" "}
                    <span className="bg-ink/[0.06] px-1.5 py-0.5 font-mono text-xs">{a.action}</span>{" "}
                    <span className="text-mute">
                      on {a.entity_type} · {a.entity_id.slice(0, 8)}
                    </span>
                  </p>
                  <time className="num text-[11px] text-faint">
                    {new Date(a.created_at).toLocaleString()}
                  </time>
                </div>
                {a.metadata && Object.keys(a.metadata).length > 0 && (
                  <p className="mt-1 break-all font-mono text-[11px] text-mute">
                    {JSON.stringify(a.metadata)}
                  </p>
                )}
              </li>
            ))}
            {activity.length === 0 && (
              <li className="py-10 pl-6 text-xs text-faint">No activity recorded yet.</li>
            )}
          </ol>
        </div>
      )}

      {/* ======================= CREATE TASK MODAL ======================= */}
      <Modal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        title="Create New Task"
        description="Add a task item with assignee and initial status."
      >
        <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Task Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Implement Optimistic Locking Guard"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Description</label>
            <textarea
              rows={3}
              placeholder="Provide technical context, acceptance criteria, or design notes…"
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              className="field h-auto py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="eyebrow">Initial Status</label>
              <select
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value as Task["status"])}
                className="field h-10 text-sm"
              >
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Done</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="eyebrow">Assign To</label>
              <select
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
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
          </div>

          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsTaskModalOpen(false)}
              className="px-4 py-2  text-xs font-semibold text-mute hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={taskPending}
              className="px-5 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all disabled:opacity-50"
            >
              {taskPending ? "Creating…" : "Add Task"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================= ADD MEMBER MODAL ======================= */}
      <Modal
        isOpen={isMemberModalOpen}
        onClose={() => setIsMemberModalOpen(false)}
        title="Add Project Collaborator"
        description="Select a user and assign their project-level role."
      >
        <form onSubmit={handleAddMember} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Select User *</label>
            <select
              required
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="field h-10 text-sm"
            >
              <option value="">Choose a team member…</option>
              {availableUsersToAdd.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email}) — Global: {u.role}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Project Role</label>
            <select
              value={selectedRole}
              onChange={(e) =>
                setSelectedRole(e.target.value as "manager" | "member" | "viewer")
              }
              className="field h-10 text-sm"
            >
              <option value="manager">Project Manager (full project management)</option>
              <option value="member">Team Member (task updates & comments)</option>
              <option value="viewer">Viewer (read-only access)</option>
            </select>
          </div>

          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsMemberModalOpen(false)}
              className="px-4 py-2  text-xs font-semibold text-mute hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={memberPending || !selectedUserId}
              className="px-5 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all disabled:opacity-50"
            >
              {memberPending ? "Adding…" : "Add to Project"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ======================= EDIT PROJECT MODAL ======================= */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Project"
        description="Rename the project or update its description. All members see changes live."
      >
        <form onSubmit={handleUpdateProject} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow" htmlFor="project-name">
              Project Name *
            </label>
            <input
              id="project-name"
              type="text"
              required
              maxLength={160}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="field h-10 text-sm"
            />
            <span className="text-[11px] text-faint">{editName.trim().length}/160</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow" htmlFor="project-description">
              Description
            </label>
            <textarea
              id="project-description"
              rows={3}
              maxLength={5000}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              className="field h-auto py-2 text-sm"
            />
          </div>

          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-4 py-2  text-xs font-semibold text-mute hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editPending || !editName.trim()}
              className="px-5 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all disabled:opacity-50"
            >
              {editPending ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </main>
  );
}

/** Monday-style status control: the select itself is the coloured cell. */
function StatusSelect({
  value,
  onChange,
}: {
  value: Task["status"];
  onChange: (s: Task["status"]) => void;
}) {
  const bg =
    value === "done" ? "bg-done" : value === "in_progress" ? "bg-doing" : "bg-todo";
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as Task["status"])}
      aria-label="Task status"
      className={`h-7 w-full cursor-pointer appearance-none px-2 text-center text-xs font-medium text-white focus:outline-none ${bg}`}
    >
      <option value="todo">To do</option>
      <option value="in_progress">In progress</option>
      <option value="done">Done</option>
    </select>
  );
}

// Jira-style board card
function TaskCard({
  task,
  canManage,
  canWrite,
  onStatusChange,
  onDelete,
}: {
  task: Task;
  canManage: boolean;
  canWrite: boolean;
  onStatusChange: (task: Task, next: Task["status"]) => void;
  onDelete: (taskId: string, title: string) => void;
}) {
  const stripe =
    task.status === "done" ? "bg-done" : task.status === "in_progress" ? "bg-doing" : "bg-todo";
  return (
    <article className="group relative flex flex-col gap-3 border border-line bg-surface p-3 pl-4 transition-all hover:-translate-y-px hover:border-line-strong hover:shadow-[3px_3px_0_0_var(--line-strong)]">
      <span className={`absolute inset-y-0 left-0 w-1 ${stripe}`} />

      <div>
        <Link
          href={`/tasks/${task.id}`}
          className="line-clamp-2 text-sm font-medium leading-snug hover:text-accent"
        >
          {task.title}
        </Link>
        {task.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-mute">{task.description}</p>
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="num text-[11px] text-faint">{issueKey(task.id)}</span>
          <span className="num border border-line px-1 text-[10px] text-mute">v{task.version}</span>
        </div>
        <Avatar name={task.assignee_name} seed={task.assignee_id} size={22} />
      </div>

      {(canWrite || canManage) && (
        <div className="flex items-center justify-between border-t border-line pt-2 opacity-70 transition-opacity group-hover:opacity-100">
          <div className="flex items-center gap-0.5">
            {canWrite && task.status !== "todo" && (
              <button
                onClick={() => onStatusChange(task, "todo")}
                title="Move to To do"
                className="px-1.5 py-0.5 text-xs text-mute transition-colors hover:bg-todo/15 hover:text-todo"
              >
                ← To do
              </button>
            )}
            {canWrite && task.status !== "in_progress" && (
              <button
                onClick={() => onStatusChange(task, "in_progress")}
                title="Move to In progress"
                className="px-1.5 py-0.5 text-xs text-mute transition-colors hover:bg-doing/15 hover:text-doing"
              >
                Start →
              </button>
            )}
            {canWrite && task.status !== "done" && (
              <button
                onClick={() => onStatusChange(task, "done")}
                title="Mark as done"
                className="px-1.5 py-0.5 text-xs text-mute transition-colors hover:bg-done/15 hover:text-done"
              >
                ✓ Done
              </button>
            )}
          </div>
          {canManage && (
            <button
              onClick={() => onDelete(task.id, task.title)}
              title="Delete task"
              aria-label={`Delete ${task.title}`}
              className="p-1 text-faint transition-colors hover:text-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
