"use client";

import { RotateCcw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-lg">
        <p className="eyebrow text-danger">Unexpected error</p>
        <h1 className="mt-3 text-6xl sm:text-7xl">
          Something <em className="text-accent">broke.</em>
        </h1>
        <p className="mt-4 max-w-md break-words border-l-2 border-danger pl-3 font-mono text-xs text-mute">
          {error.message || "An unexpected application error occurred."}
        </p>
        <button onClick={() => reset()} className="btn btn-primary mt-8">
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      </div>
    </main>
  );
}
