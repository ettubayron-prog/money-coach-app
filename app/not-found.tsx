import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-5 pt-10">
      <h1 className="screen-title">Page not found</h1>
      <p className="text-sm text-muted-foreground">There is nothing at this address.</p>
      <Link href="/" className="flex h-12 items-center justify-center rounded-2xl border text-[15px] font-medium">
        Go to Home
      </Link>
    </main>
  );
}
