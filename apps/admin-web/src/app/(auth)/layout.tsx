import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-dark to-primary p-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-2xl"><img src="/logo-horizontal.svg" alt="Apna Mart by Triveni Enterprises" className="mx-auto mb-6 h-20" />{children}</div>
    </main>
  );
}
