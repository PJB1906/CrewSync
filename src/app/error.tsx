"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col gap-4 px-8 py-16">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-zinc-500">{error.message || "Unexpected error."}</p>
      <button
        className="h-11 rounded-full bg-foreground text-background"
        onClick={() => reset()}
      >
        Try again
      </button>
    </main>
  );
}
