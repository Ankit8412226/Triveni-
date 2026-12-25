'use client';
import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@apna-mart/api-client';
import { Toaster } from 'sonner';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: {
    staleTime: 10_000,
    // Retrying helps with a flaky connection, never with "not found" or "not allowed".
    retry: (n, e) => n < 2 && e instanceof ApiError && (e.isNetwork || e.status >= 500),
  } } }));
  return <QueryClientProvider client={client}>{children}<Toaster richColors position="top-center" closeButton /></QueryClientProvider>;
}
