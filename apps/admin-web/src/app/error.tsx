'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 p-6 text-center"><h1 className="text-xl font-semibold">This screen ran into a problem</h1><p className="text-sm text-muted">Your data is safe.</p><button type="button" onClick={reset} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white">Try again</button></main>;
}
