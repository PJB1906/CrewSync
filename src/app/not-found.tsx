import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col gap-4 px-8 py-16">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <Link className="underline" href="/">
        Back home
      </Link>
    </main>
  );
}
