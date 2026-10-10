"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearSession, getSessionUser, type User } from "@/lib/api";
import { disconnectSocket } from "@/lib/socket";
import { RoleBadge } from "../_components/Badge";
import {
  ShieldCheck,
  LogOut,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export default function ProfilePage() {
  const router = useRouter();
  const [user] = useState<User | null>(() => getSessionUser());

  const handleSignOut = () => {
    clearSession();
    disconnectSocket();
    router.push("/login");
  };

  const getRolePermissions = (role?: string) => {
    switch (role) {
      case "admin":
        return [
          "Manage users: create, read, update, deactivate accounts",
          "Create and delete company projects",
          "Assign project managers across all workspaces",
          "Inspect all projects, tasks, and system activity logs",
          "Override permissions on any task or project",
        ];
      case "project_manager":
        return [
          "Manage assigned projects (edit, archive, unarchive)",
          "Add and remove team members from assigned projects",
          "Create, update, assign, and delete tasks",
          "Update task status and inspect project activity stream",
          "Participate in task discussions & post comments",
        ];
      case "team_member":
        return [
          "View projects you belong to",
          "View assigned tasks across workspaces",
          "Create new tasks (you become the task author)",
          "Update own created or assigned tasks & change task status",
          "Add comments with @mention support to notify teammates",
        ];
      case "viewer":
      default:
        return [
          "Read-only access to projects, tasks, and activity logs",
          "Inspect task discussions and team member lists",
          "Server enforces HTTP 403 on any mutation attempts",
        ];
    }
  };

  if (!user) {
    return (
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-ink">Not Signed In</h1>
        <p className="text-xs text-mute mt-2">
          Please sign in to view your user profile and permissions matrix.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex items-center gap-1.5 px-4 py-2  bg-accent hover:bg-accent text-accent-fg text-xs font-semibold"
        >
          Go to Sign In
        </Link>
      </main>
    );
  }

  const permissions = getRolePermissions(user.role);

  return (
    <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="border-b border-line pb-6">
        <h1 className="text-5xl sm:text-6xl">
          Account Profile
        </h1>
        <p className="text-sm text-mute mt-1">
          Review your credentials, global role privileges, and active session properties.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Profile Card */}
        <div className="md:col-span-1 p-6  border border-line bg-surface flex flex-col items-center text-center">
          <div className="w-20 h-20  flex items-center justify-center text-paper bg-ink text-2xl font-semibold mb-4">
            {user.name
              .split(" ")
              .map((n) => n[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)}
          </div>

          <h2 className="text-lg font-semibold text-ink">{user.name}</h2>
          <p className="text-xs text-mute font-mono mt-0.5">{user.email}</p>

          <div className="mt-4">
            <RoleBadge role={user.role} size="md" />
          </div>

          <div className="w-full mt-6 pt-6 border-t border-line flex flex-col gap-2">
            <button
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 py-2.5  border border-danger/30 bg-danger/10 hover:bg-danger/10 text-danger text-xs font-semibold transition-all"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>

        {/* Permissions & Security Matrix Card */}
        <div className="md:col-span-2 p-6 sm:p-8  border border-line bg-surface flex flex-col gap-6">
          <div>
            <h3 className="font-semibold text-base text-ink flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-accent" /> Role Capabilities & Permissions
            </h3>
            <p className="text-xs text-mute mt-1">
              Your server authorization capabilities based on role:{" "}
              <strong className="text-ink capitalize">{user.role}</strong>
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            {permissions.map((perm, index) => (
              <div
                key={index}
                className="p-3  border border-line bg-ink/5 flex items-start gap-3 text-xs text-ink"
              >
                <CheckCircle2 className="w-4 h-4 text-done shrink-0 mt-0.5" />
                <span>{perm}</span>
              </div>
            ))}
          </div>

          {/* Quick Demo Switcher Prompt */}
          <div className="pt-4 border-t border-line flex items-center justify-between">
            <div className="text-xs text-mute">
              Need to test different role permissions?
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent hover:underline"
            >
              <span>Switch persona</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
