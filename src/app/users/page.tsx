"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { api, getSessionUser, type User, ApiError } from "@/lib/api";
import { RoleBadge } from "../_components/Badge";
import { Modal } from "../_components/Modal";
import { useToast } from "../_components/ToastContext";
import {
  UserPlus,
  Search,
  Filter,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from "lucide-react";

export default function UsersPage() {
  const { addToast } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [currentUser] = useState<User | null>(() => getSessionUser());
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Create User Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("team_member");
  const [createPending, setCreatePending] = useState(false);

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editPending, setEditPending] = useState(false);

  const fetchUsers = async () => {
    try {
      const res = await api.listUsers();
      setUsers(res.users);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users list.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser?.role === "admin") {
      void fetchUsers();
    } else {
      setLoading(false);
    }
  }, [currentUser]);

  // Handle Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.includes("@")) return setError("Enter a valid email address.");
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");

    setCreatePending(true);
    setError(null);
    try {
      const res = await api.createUser(newEmail.trim(), newPassword, newName.trim(), newRole);
      setUsers((prev) => [res.user, ...prev]);
      setIsCreateOpen(false);
      setNewEmail("");
      setNewName("");
      setNewPassword("");
      setNewRole("team_member");
      addToast({
        type: "success",
        title: "User Created",
        message: `${res.user.name} (${res.user.role}) has been registered.`,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create user.");
    } finally {
      setCreatePending(false);
    }
  };

  // Open Edit User Modal
  const openEdit = (u: User) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditActive(u.is_active ?? true);
  };

  // Handle Save Edit User
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setEditPending(true);
    try {
      const res = await api.updateUser(editingUser.id, {
        name: editName.trim(),
        role: editRole as User["role"],
        is_active: editActive,
      });

      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? res.user : u)));
      setEditingUser(null);
      addToast({
        type: "success",
        title: "User Updated",
        message: `Profile details for ${res.user.name} saved successfully.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Update Failed",
        message: err instanceof Error ? err.message : "Request failed.",
      });
    } finally {
      setEditPending(false);
    }
  };

  // Quick Toggle Deactivate
  const handleToggleDeactivate = async (u: User) => {
    const nextStatus = !(u.is_active ?? true);
    try {
      const res = await api.updateUser(u.id, { is_active: nextStatus });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? res.user : x)));
      addToast({
        type: "info",
        title: nextStatus ? "User Activated" : "User Deactivated",
        message: `${u.name} is now ${nextStatus ? "active" : "deactivated"}.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "Action Failed",
        message: err instanceof Error ? err.message : "Could not toggle user status.",
      });
    }
  };

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.name.toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase());
      const matchesRole = roleFilter === "all" || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  if (loading) {
    return (
      <main className="flex-1 flex items-center justify-center p-12">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-mute">Loading user directory…</p>
        </div>
      </main>
    );
  }

  if (currentUser?.role !== "admin") {
    return (
      <main className="flex-1 flex items-center justify-center p-8">
        <div className="p-8  border border-danger/30 bg-danger/10 max-w-md w-full text-center">
          <ShieldCheck className="w-10 h-10 text-danger mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-ink">Administrator Access Required</h2>
          <p className="text-xs text-danger mt-2">
            This module is restricted to global platform administrators.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex items-center gap-1.5 px-4 py-2  bg-ink/10 hover:bg-ink/10 text-ink text-xs font-semibold"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const pmCount = users.filter((u) => u.role === "project_manager").length;
  const memberCount = users.filter((u) => u.role === "team_member").length;
  const activeCount = users.filter((u) => u.is_active !== false).length;

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <h1 className="text-5xl sm:text-6xl">
          User Directory & Access Control
          </h1>
          <p className="text-sm text-mute mt-1">
            Global administrative control center: manage team accounts, permissions, and status.
          </p>
        </div>

        <button
          onClick={() => {
            setError(null);
            setIsCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all "
        >
          <UserPlus className="w-4 h-4" /> Create User
        </button>
      </div>

      {/* KPI Stats Overview */}
      <div className="grid grid-cols-2 gap-px border border-line-strong bg-line sm:grid-cols-4">
        <div className="p-4  border border-line bg-surface ">
          <span className="eyebrow">
            Total Users
          </span>
          <p className="num text-4xl font-medium text-ink mt-2">{users.length}</p>
        </div>
        <div className="p-4  border border-line bg-surface ">
          <span className="eyebrow">
            Active Accounts
          </span>
          <p className="num text-4xl font-medium text-done mt-2">{activeCount}</p>
        </div>
        <div className="p-4  border border-line bg-surface ">
          <span className="eyebrow">
            Project Managers
          </span>
          <p className="num text-4xl font-medium text-accent mt-2">{pmCount}</p>
        </div>
        <div className="p-4  border border-line bg-surface ">
          <span className="eyebrow">
            Team Members
          </span>
          <p className="num text-4xl font-medium text-mute mt-2">{memberCount}</p>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-faint" />
          <input
            type="text"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="field h-10 pl-10 text-sm"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-faint" />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="field h-10 text-xs"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="project_manager">Project Manager</option>
            <option value="team_member">Team Member</option>
            <option value="viewer">Viewer</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className=" border border-line bg-surface overflow-hidden ">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-ink/5 text-mute font-semibold border-b border-line uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">User</th>
                <th className="px-5 py-3.5">Global Role</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Joined</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-ink">
              {filteredUsers.map((u) => {
                const isActive = u.is_active !== false;
                const initials = u.name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2);

                return (
                  <tr key={u.id} className="hover:bg-ink/5 transition-colors">
                    <td className="px-5 py-3.5 font-medium text-ink">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8  flex items-center justify-center text-paper bg-ink text-xs font-semibold shrink-0">
                          {initials}
                        </div>
                        <div>
                          <p className="font-semibold text-ink">{u.name}</p>
                          <p className="text-[11px] text-mute font-mono mt-0.5">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-done bg-done/10 px-2 py-0.5  border border-done/30">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-danger bg-danger/10 px-2 py-0.5  border border-danger/30">
                          <XCircle className="w-3 h-3" /> Deactivated
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-mute">
                      {new Date().toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEdit(u)}
                          className="px-2.5 py-1  text-xs font-semibold bg-ink/10 hover:bg-ink/10 text-ink transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleToggleDeactivate(u)}
                          className={`px-2.5 py-1  text-xs font-semibold border transition-colors ${
 isActive
 ? "border-danger/30 text-danger hover:bg-danger/10"
 : "border-done/30 text-done hover:bg-done/10"
 }`}
                        >
                          {isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-faint">
                    No users match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Register New User"
        description="Provision credentials and permissions for a new team collaborator."
      >
        <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Full Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Jordan Smith"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Email Address *</label>
            <input
              type="email"
              required
              placeholder="jordan@crewsync.local"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Password (Min 8 chars) *</label>
            <input
              type="password"
              required
              placeholder="••••••••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Global Role</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              className="field h-10 text-sm"
            >
              <option value="admin">Admin (full system control)</option>
              <option value="project_manager">Project Manager (manage projects & members)</option>
              <option value="team_member">Team Member (assigned projects & tasks)</option>
              <option value="viewer">Viewer (read-only observer)</option>
            </select>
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
              disabled={createPending}
              className="px-5 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold transition-all disabled:opacity-50"
            >
              {createPending ? "Registering…" : "Create User"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        isOpen={editingUser !== null}
        onClose={() => setEditingUser(null)}
        title="Edit User Account"
        description="Update role privileges or account activity status."
      >
        <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Full Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="field h-10 text-sm"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="eyebrow">Global Role</label>
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
              className="field h-10 text-sm"
            >
              <option value="admin">Admin</option>
              <option value="project_manager">Project Manager</option>
              <option value="team_member">Team Member</option>
              <option value="viewer">Viewer</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="editActive"
              checked={editActive}
              onChange={(e) => setEditActive(e.target.checked)}
              className="w-4 h-4 rounded text-accent focus:ring-accent/40"
            />
            <label htmlFor="editActive" className="text-xs text-ink">
              Account Active (deactivating prevents user login)
            </label>
          </div>

          <div className="mt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="px-4 py-2  text-xs font-semibold text-mute hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editPending}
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
