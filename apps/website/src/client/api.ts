import type { ApiPage } from '@apna-mart/shared-types';
declare const API_URL: string;
export const live = API_URL !== '';
async function request<T>(path: string, query: Record<string, string | undefined> = {}): Promise<T> {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]));
  const r = await fetch(`${API_URL}/api/v1${path}?${q}`, { signal: AbortSignal.timeout(10_000), credentials: 'omit' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}
export const get = async <T>(path: string, query?: Record<string, string | undefined>) => (await request<{ data: T }>(path, query)).data;
export const page = <T>(path: string, query?: Record<string, string | undefined>) => request<ApiPage<T>>(path, query);
