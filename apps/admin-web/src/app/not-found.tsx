import Link from 'next/link';
export default function NotFound() {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center"><img src="/mark.svg" alt="" className="size-20" /><h1 className="text-xl font-semibold">This page does not exist</h1><Link href="/" className="font-medium text-primary underline">Go to the dashboard</Link></main>;
}
