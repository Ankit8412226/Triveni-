import type { ApiFailure, ApiPage, ApiSuccess, SessionDto } from '@apna-mart/shared-types';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly errors: ApiFailure['errors'] = [], readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
  get isNetwork() { return this.status === 0; }
}

export interface TokenStore {
  get(): Promise<{ accessToken: string; refreshToken: string } | null>;
  set(tokens: { accessToken: string; refreshToken: string }): Promise<void>;
  clear(): Promise<void>;
}

export interface ClientOptions {
  baseUrl: string;
  /** Mobile apps pass a token store. The admin web omits it and relies on HTTP-only cookies. */
  tokens?: TokenStore;
  /** Called once when the session can no longer be refreshed. */
  onSessionExpired?: () => void;
  timeoutMs?: number;
}

type Query = Record<string, string | number | boolean | undefined | null>;
interface RequestOptions { query?: Query; body?: unknown; headers?: Record<string, string>; noRefresh?: boolean }

export function createApiClient(options: ClientOptions) {
  const base = options.baseUrl.replace(/\/$/, '');
  let refreshing: Promise<boolean> | null = null;

  async function raw(method: string, path: string, opts: RequestOptions): Promise<Response> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.tokens) {
      const t = await options.tokens.get();
      if (t) headers.Authorization = `Bearer ${t.accessToken}`;
    } else {
      // Cross-site pages cannot add this header without a CORS preflight, which the API refuses.
      headers['X-Apna-Client'] = 'admin-web';
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);
    try {
      const query = qs.toString();
      return await fetch(`${base}${path}${query ? `?${query}` : ''}`, {
        method, headers, signal: controller.signal, credentials: options.tokens ? 'omit' : 'same-origin',
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
    } catch {
      throw new ApiError('Cannot reach the store right now. Check your internet connection.', 0, 'NETWORK_ERROR');
    } finally {
      clearTimeout(timer);
    }
  }

  async function doRefresh(): Promise<boolean> {
    const current = await options.tokens?.get();
    if (options.tokens && !current) return false;
    const res = await raw('POST', '/auth/refresh', { body: current ? { refreshToken: current.refreshToken } : {} });
    if (!res.ok) {
      // Only a definite "no" ends the session. A 5xx or rate limit must not log people out.
      if (res.status === 401 || res.status === 403) {
        await options.tokens?.clear();
        options.onSessionExpired?.();
        return false;
      }
      throw new ApiError('The store is busy. Please try again.', res.status, 'REFRESH_UNAVAILABLE');
    }
    const json = (await res.json()) as ApiSuccess<SessionDto>;
    if (options.tokens) await options.tokens.set({ accessToken: json.data.accessToken, refreshToken: json.data.refreshToken });
    return true;
  }

  async function send(method: string, path: string, opts: RequestOptions = {}): Promise<Response> {
    let res = await raw(method, path, opts);
    if (res.status === 401 && !opts.noRefresh) {
      // Concurrent 401s share one refresh; rotating the token twice would look like token theft.
      refreshing ??= doRefresh().finally(() => { refreshing = null; });
      if (await refreshing) res = await raw(method, path, opts);
    }
    if (!res.ok) {
      const failure = (await res.json().catch(() => null)) as ApiFailure | null;
      throw new ApiError(failure?.message ?? 'Something went wrong. Please try again.', res.status, failure?.code ?? 'UNKNOWN', failure?.errors, failure?.details);
    }
    return res;
  }

  const data = async <T>(method: string, path: string, opts?: RequestOptions): Promise<T> =>
    ((await (await send(method, path, opts)).json()) as ApiSuccess<T>).data;

  return {
    get: <T>(path: string, query?: Query) => data<T>('GET', path, { query }),
    page: async <T>(path: string, query?: Query) => (await (await send('GET', path, { query })).json()) as ApiPage<T>,
    post: <T>(path: string, body: unknown = {}, headers?: Record<string, string>) => data<T>('POST', path, { body, headers }),
    put: <T>(path: string, body: unknown) => data<T>('PUT', path, { body }),
    patch: <T>(path: string, body: unknown = {}) => data<T>('PATCH', path, { body }),
    delete: <T>(path: string, query?: Query) => data<T>('DELETE', path, { query }),
    /** Login-style call: a 401 here means wrong credentials, so it must not trigger a refresh. */
    login: <T>(path: string, body: unknown) => data<T>('POST', path, { body, noRefresh: true }),
    blob: async (path: string, query?: Query) => (await send('GET', path, { query })).blob(),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
