export default function Loading() {
  return (
    <main className="flex flex-1 items-center justify-center p-12">
      <div className="flex flex-col items-center gap-3">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        <p className="eyebrow">Loading workspace…</p>
      </div>
    </main>
  );
}
