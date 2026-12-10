export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="font-display text-[28px] font-semibold text-charcoal">Not found</h1>
      <p className="mt-2 text-muted">
        This page doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <a href="/home" className="mt-6 inline-block text-network underline underline-offset-4">
        Go to home
      </a>
    </main>
  );
}
