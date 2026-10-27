"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { ApiError, api, setSession } from "@/lib/api";
import { ArrowRight, AlertCircle, Check } from "lucide-react";

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});
const registerSchema = credentialsSchema.extend({
  name: z.string().trim().min(1, "Full name is required."),
});

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center p-8">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

const demoAccounts = [
  { label: "Admin", email: "admin@crewsync.local", pass: "Admin123!" },
  { label: "Project Manager", email: "pm@crewsync.local", pass: "Pm123456!" },
  { label: "Team Member", email: "member@crewsync.local", pass: "Member123!" },
  { label: "Viewer", email: "viewer@crewsync.local", pass: "Viewer123!" },
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const prefillEmail = searchParams.get("email");
    if (prefillEmail) setEmail(prefillEmail);
  }, [searchParams]);

  const handleFillDemo = (acc: (typeof demoAccounts)[0]) => {
    setMode("login");
    setEmail(acc.email);
    setPassword(acc.pass);
    setError(null);
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed =
      mode === "login"
        ? credentialsSchema.safeParse({ email, password })
        : registerSchema.safeParse({ email, password, name });
    if (!parsed.success) {
      return setError(parsed.error.issues[0]?.message ?? "Check the form and try again.");
    }

    setPending(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email.trim(), password)
          : await api.register(email.trim(), password, name.trim());

      setSession(res.token, res.user);
      router.push("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Sign-in failed. Check that the API server is running on port 4000."
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid flex-1 lg:grid-cols-[1fr_1.05fr]">
      {/* Editorial side */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-paper lg:flex">
        <Link href="/" className="flex items-center gap-2" aria-label="CrewSync home">
          <span className="grid h-6 w-6 place-items-center bg-accent font-mono text-[11px] font-semibold text-accent-fg">
            C
          </span>
          <span className="font-serif text-[22px] leading-none">
            CrewSync<span className="text-accent">.</span>
          </span>
        </Link>

        <div>
          <p className="font-serif text-[clamp(2.5rem,4.2vw,4.25rem)] leading-[1] tracking-[-0.025em]">
            “Two people, one task,
            <br />
            <em className="text-accent">zero lost edits.</em>”
          </p>
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-paper/60">
            Version-checked saves, live sync across windows and a role matrix the server enforces.
            Sign in to see it work.
          </p>
        </div>

        <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-paper/40">
          Realtime · Optimistic locking · RBAC
        </p>

        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -right-16 font-serif text-[22rem] leading-none text-paper/[0.04]"
        >
          C
        </span>
      </aside>

      {/* Form side */}
      <main className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="rise w-full max-w-md">
          <p className="eyebrow">{mode === "login" ? "Welcome back" : "New here"}</p>
          <h1 className="mt-3 text-5xl">
            {mode === "login" ? "Sign in" : "Create account"}
          </h1>

          {/* Mode switch */}
          <div className="mt-8 flex border-b border-line" role="tablist">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={`relative px-1 pb-3 pr-6 text-sm font-medium transition-colors ${
                  mode === m ? "text-ink" : "text-mute hover:text-ink"
                }`}
              >
                {m === "login" ? "Sign in" : "Register"}
                {mode === m && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-accent" />}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-5" noValidate>
            {mode === "register" && (
              <label className="flex flex-col gap-1.5">
                <span className="eyebrow">Full name</span>
                <input
                  type="text"
                  required
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  className="field h-11"
                />
              </label>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="eyebrow">Email</span>
              <input
                type="email"
                required
                placeholder="name@crewsync.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="field h-11"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="flex items-baseline justify-between">
                <span className="eyebrow">Password</span>
                <span className="font-mono text-[10px] text-faint">min. 8 characters</span>
              </span>
              <input
                type="password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="field h-11"
              />
            </label>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={pending} className="btn btn-primary mt-1 h-11 text-sm">
              {pending ? (
                "Authenticating…"
              ) : (
                <>
                  {mode === "login" ? "Sign in" : "Create account"}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Demo accounts */}
          <div className="mt-10 border-t border-line pt-6">
            <p className="eyebrow">Demo accounts — tap to fill</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {demoAccounts.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleFillDemo(acc)}
                    className={`flex items-center justify-between border px-3 py-2 text-left text-xs transition-colors ${
                      selected
                        ? "border-ink bg-ink text-paper"
                        : "border-line text-mute hover:border-ink hover:text-ink"
                    }`}
                  >
                    <span className="truncate">{acc.label}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-8 text-xs text-mute">
            <Link href="/" className="underline underline-offset-4 hover:text-ink">
              ← Back to overview
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
