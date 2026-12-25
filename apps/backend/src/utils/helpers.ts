import type { Pagination } from '@apna-mart/shared-types';
import { istDayEnd, istDayStart } from '@apna-mart/shared-utils';

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const contains = (s: string) => new RegExp(escapeRegex(s), 'i');
export const iso = (d?: Date | null) => d?.toISOString();

export class Page<T> {
  readonly pagination: Pagination;
  constructor(readonly data: T[], total: number, { page, limit }: { page: number; limit: number }) {
    this.pagination = { page, limit, total, totalPages: Math.ceil(total / limit) };
  }
}
export const skipOf = (q: { page: number; limit: number }) => (q.page - 1) * q.limit;

/** Turns inclusive IST calendar days into a Mongo range, or undefined when unbounded. */
export function dayRange(from?: string, to?: string): { $gte?: Date; $lt?: Date } | undefined {
  if (!from && !to) return undefined;
  return { ...(from && { $gte: istDayStart(from) }), ...(to && { $lt: istDayEnd(to) }) };
}

const slugify = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'item';
export async function uniqueSlug(name: string, taken: (slug: string) => Promise<unknown>): Promise<string> {
  const base = slugify(name);
  for (let i = 1; i < 200; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await taken(slug))) return slug;
  }
  return `${base}-${Date.now()}`;
}
/** Drops undefined values so optional patches never unset stored fields by accident. */
export const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
