import { ApiError, createApiClient } from '@apna-mart/api-client';

export const SESSION_EXPIRED = 'apna:session-expired';
export const api = createApiClient({ baseUrl: '/api/v1', onSessionExpired: () => window.dispatchEvent(new Event(SESSION_EXPIRED)) });

export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');

export async function download(path: string, filename: string, query?: Record<string, string | undefined>) {
  const url = URL.createObjectURL(await api.blob(path, query));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
