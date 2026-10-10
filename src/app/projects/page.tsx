"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  api,
  getSessionUser,
  type Project,
  type User,
  ApiError,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { StatusBadge } from "../_components/Badge";
import { issueKey } from "@/lib/ui";
import { Modal } from "../_components/Modal";
import { useToast } from "../_components/ToastContext";
import {
  Plus,
  Search,
  Archive,
  ArchiveRestore,
  Trash2,
  Users,
  ArrowUpRight,
  AlertCircle,
} from "lucide-react";

export default function ProjectsPage() {
  const { addToast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentUser] = useState<User | null>(() => getSessionUser());
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<"all" | "active" | "archived">("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const canCreate =
    currentUser?.role === "admin" || currentUser?.role === "project_manager";

  const fetchProjects = async () => {
    try {
      const res = await api.listProjects();
      setProjects(res.projects);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load projects.");
    }
  };

  useEffect(() => {
    void fetchProjects();
  }, []);

  // Real-time synchronization
  useEffect(() => {
    const s = getSocket();
    if (!s) return;

    const refresh = () => void fetchProjects();
    s.on("project:created", refresh);
    s.on("project:updated", refresh);
    s.on("project:deleted", refresh);

    return () => {
      s.off("project:created", refresh);
      s.off("project:updated", refresh);
      s.off("project:deleted", refresh);
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Project name is required.");

    setLoading(true);
    setError(null);
    try {
      const res = await api.createProject(name.trim(), description.trim());
      setProjects((prev) => [res.project, ...prev]);
      setName("");
      setDescription("");
      setIsCreateOpen(false);
      addToast({
        type: "success",
        title: "Project Created",
        message: `"${res.project.name}" is now ready for collaboration.`,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create project.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleArchive = async (project: Project) => {
    try {
      const isArchived = project.status === "archived";
      const res = isArchived
        ? await api.unarchiveProject(project.id)
        : await api.archiveProject(project.id);

      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? res.project : p))
      );
      addToast({
        type: "info",
        title: isArchived ? "Project Restored" : "Project Archived",
        message: `"${project.name}" marked as ${res.project.status}.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Action Failed",
        message: err instanceof Error ? err.message : "Permission denied",
      });
    }
  };

  const handleDelete = async (project: Project) => {
    if (!confirm(`Are you sure you want to delete "${project.name}"? This cannot be undone.`)) {
      return;
    }
    setDeletingId(project.id);
    try {
      await api.deleteProject(project.id);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      addToast({
        type: "success",
        title: "Project Deleted",
        message: `Project "${project.name}" has been permanently removed.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Delete Failed",
        message: err instanceof Error ? err.message : "Only Admin can delete projects.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.description?.toLowerCase().includes(search.toLowerCase());
      const matchesStatus = filterStatus === "all" || p.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [projects, search, filterStatus]);

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="rise flex flex-col justify-between gap-4 border-b border-line-strong pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1 className="mt-3 text-5xl sm:text-6xl">Projects</h1>
          <p className="mt-3 text-sm text-mute">
            {projects.length} total · {projects.filter((p) => p.status === "active").length} active
          </p>
        </div>

        {canCreate && (
          <button
            onClick={() => {
              setError(null);
              setIsCreateOpen(true);
            }}
            className="btn btn-primary"
          >
            <Plus className="h-4 w-4" /> Create project
          </button>
        )}
      </header>

      {/* Toolbar */}
      <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            type="text"
            placeholder="Search projects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field h-9 pl-9 text-xs"
          />
        </div>

        <div className="flex border border-line" role="tablist" aria-label="Filter by status">
          {(["all", "active", "archived"] as const).map((tab) => (
            <button
              key={tab}
              role="tab"
              aria-selected={filterStatus === tab}
              onClick={() => setFilterStatus(tab)}
              className={`px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                filterStatus === tab ? "bg-ink text-paper" : "text-mute hover:text-ink"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Projects table */}
      <div className="overflow-x-auto border border-line-strong bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-line-strong">
              {["Project", "Key", "Status", "Members", "Created", ""].map((h) => (
                <th key={h} className="eyebrow px-4 py-2.5 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filteredProjects.map((p) => {
              const canManage =
                currentUser?.role === "admin" || currentUser?.role === "project_manager";
              return (
                <tr key={p.id} className="group transition-colors hover:bg-ink/[0.03]">
                  <td className="px-4 py-3.5">
                    <Link href={`/projects/${p.id}`} className="flex items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center bg-accent font-mono text-xs font-semibold uppercase text-accent-fg">
                        {p.name.charAt(0)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium group-hover:text-accent">
                          {p.name}
                        </span>
                        <span className="block max-w-sm truncate text-xs text-mute">
                          {p.description || "No description"}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="num px-4 py-3.5 text-[11px] text-faint">{issueKey(p.id, "P")}</td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="flex items-center gap-1.5 text-xs text-mute">
                      <Users className="h-3.5 w-3.5" />
                      <span className="num">{p.member_count ?? 1}</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-mute">
                    {new Date(p.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/projects/${p.id}`} className="btn btn-sm">
                        Open <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      {canManage && (
                        <button
                          onClick={() => handleToggleArchive(p)}
                          title={p.status === "archived" ? "Unarchive project" : "Archive project"}
                          aria-label={p.status === "archived" ? "Unarchive project" : "Archive project"}
                          className="p-1.5 text-mute transition-colors hover:text-todo"
                        >
                          {p.status === "archived" ? (
                            <ArchiveRestore className="h-4 w-4" />
                          ) : (
                            <Archive className="h-4 w-4" />
                          )}
                        </button>
                      )}
                      {currentUser?.role === "admin" && (
                        <button
                          onClick={() => handleDelete(p)}
                          disabled={deletingId === p.id}
                          title="Permanently delete project (admin only)"
                          aria-label="Delete project"
                          className="p-1.5 text-mute transition-colors hover:text-danger disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredProjects.length === 0 && (
              <tr>
                <td colSpan={6} className="px-6 py-16 text-center">
                  <p className="font-serif text-3xl">No projects here.</p>
                  <p className="mx-auto mt-2 max-w-sm text-xs text-mute">
                    {search
                      ? `Nothing matches “${search}”. Try different keywords.`
                      : "Create a project to start collaborating."}
                  </p>
                  {canCreate && !search && (
                    <button onClick={() => setIsCreateOpen(true)} className="btn btn-primary mt-5">
                      <Plus className="h-4 w-4" /> Create first project
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create Project Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New Project"
        description="Initiate a collaborative workspace and invite team members."
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Project Name *</label>
            <input
              type="text"
              required
              placeholder="e.g., Mobile App V2 Redesign"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Description</label>
            <textarea
              rows={3}
              placeholder="Outline project objectives, milestones, or team goals…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="field h-auto py-2 text-sm"
            />
          </div>

          {error && (
            <div className="p-3  bg-danger/10 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(false)}
              className="px-4 py-2  text-xs font-semibold text-mute hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all disabled:opacity-50"
            >
              {loading ? "Creating…" : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>
    </main>
  );
}
