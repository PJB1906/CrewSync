import Link from "next/link";
import { ApiStatus } from "./_components/ApiStatus";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 dark:bg-black">
      <main className="flex w-full max-w-3xl flex-1 flex-col gap-8 px-8 py-16">
        <div>
          <p className="text-sm font-medium text-zinc-500">NeoStats · Collaborative Project Management</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Projects, tasks and team updates — in real time
          </h1>
          <p className="mt-3 max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Roles, versioned tasks (409 on stale edits), activity log, notifications,
            and Socket.IO live sync across two browser sessions.
          </p>
        </div>

        <ApiStatus />

        <div className="flex flex-col gap-4 sm:flex-row">
          <Link
            href="/login"
            className="flex h-12 items-center justify-center rounded-full bg-foreground px-5 text-background"
          >
            Sign in
          </Link>
          <Link
            href="/dashboard"
            className="flex h-12 items-center justify-center rounded-full border border-black/[.08] px-5 dark:border-white/[.145]"
          >
            Open dashboard
          </Link>
        </div>

        <section className="rounded-xl border border-black/[.08] p-5 text-sm leading-7 text-zinc-600 dark:border-white/[.145] dark:text-zinc-400">
          <h2 className="font-semibold text-black dark:text-zinc-100">Two-user realtime test</h2>
          <p>
            Sign in as <code>pm@neostats.local</code> (normal window) and{" "}
            <code>member@neostats.local</code> (incognito). Open the same project —
            task edits, comments and status changes appear without refresh.
          </p>
        </section>
      </main>
    </div>
  );
}
