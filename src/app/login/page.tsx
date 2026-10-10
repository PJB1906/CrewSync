"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ApiError, api, setSession } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (mode === "register" && name.trim().length === 0) return setError("Name is required.");
    setPending(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email.trim(), password)
          : await api.register(email.trim(), password, name.trim());
      setSession(res.token, res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed. Is the API running?");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-8 py-16">
      <div>
        <h1 className="text-3xl font-semibold">{mode === "login" ? "Sign in" : "Create account"}</h1>
        <p className="mt-2 text-sm text-zinc-500">
          Sample logins: <code>admin@neostats.local / Admin123!</code>,{" "}
          <code>pm@neostats.local / Pm123456!</code>, <code>member@neostats.local / Member123!</code>,{" "}
          <code>viewer@neostats.local / Viewer123!</code>
        </p>
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {mode === "register" && (
          <label className="flex flex-col gap-1 text-sm">
            Name
            <input
              className="h-11 rounded-lg border px-3"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Email
          <input
            className="h-11 rounded-lg border px-3"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Password
          <input
            className="h-11 rounded-lg border px-3"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-100 px-4 py-3 text-sm text-red-900">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="h-12 rounded-full bg-foreground text-background disabled:opacity-50"
        >
          {pending ? "Please wait…" : mode === "login" ? "Sign in" : "Register"}
        </button>
      </form>
      <p className="text-sm text-zinc-500">
        {mode === "login" ? (
          <>
            No account?{" "}
            <button className="underline" onClick={() => setMode("register")}>
              Register
            </button>
          </>
        ) : (
          <>
            Have an account?{" "}
            <button className="underline" onClick={() => setMode("login")}>
              Sign in
            </button>
          </>
        )}{" "}
        · <Link className="underline" href="/">Home</Link>
      </p>
    </main>
  );
}
