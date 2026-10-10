import Link from "next/link";
import { ApiStatus } from "./_components/ApiStatus";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 dark:bg-black">
      <main className="flex w-full max-w-3xl flex-1 flex-col gap-8 px-8 py-16">
        <div>
          <p className="text-sm font-medium text-zinc-500">NeoStats · Hackathon build</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-black dark:text-zinc-50">
            Full-stack starter: Next.js + Express + PostgreSQL
          </h1>
          <p className="mt-3 max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
            Separate frontend and API processes, server-enforced validation and
            authorization, SQL migrations, and seed data for instant demos.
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
          <h2 className="font-semibold text-black dark:text-zinc-100">Two-user test</h2>
          <p>
            Open a normal window and an incognito window, sign in as{" "}
            <code>admin@neostats.local</code> and <code>user@neostats.local</code>,
            then verify users only see and delete their own notes while admin sees all.
          </p>
        </section>
      </main>
    </div>
  );
}
