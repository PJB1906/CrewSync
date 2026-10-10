import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center p-8">
      <div className="w-full max-w-lg">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-3 text-7xl sm:text-8xl">
          Not <em className="text-accent">found.</em>
        </h1>
        <p className="mt-4 max-w-sm text-sm text-mute">
          That project, task or page doesn&apos;t exist — or it was removed.
        </p>
        <Link href="/dashboard" className="btn btn-primary mt-8">
          <ArrowLeft className="h-4 w-4" /> Back to overview
        </Link>
      </div>
    </main>
  );
}
