import { Router, type Request, type RequestHandler, type Response } from 'express';
import { z, type ZodType } from 'zod';
import type { Role } from '@apna-mart/shared-types';
import { authenticate, type AuthUser } from '../middleware/auth';
import { Page } from './helpers';

export type Access = 'public' | 'any' | Role;
type Out<S> = S extends ZodType ? z.output<S> : undefined;

interface Spec<P, Q, B> {
  summary: string;
  access: Access;
  params?: P; query?: Q; body?: B;
  status?: number;
  message?: string;
  before?: RequestHandler[];
  /** Usable while a temporary password is waiting to be changed. */
  allowPasswordChange?: boolean;
  headers?: { name: string; description: string }[];
  produces?: string;
}
interface Ctx<P, Q, B, A> {
  params: Out<P>; query: Out<Q>; body: Out<B>; req: Request; res: Response;
  user: A extends 'public' ? AuthUser | undefined : AuthUser;
}
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const operations: Record<string, Record<string, unknown>> = {};
const jsonSchema = (s: ZodType) => z.toJSONSchema(s, { io: 'input', target: 'openapi-3.0', unrepresentable: 'any' }) as Record<string, unknown>;

/**
 * Registers a route with validation, access control and its OpenAPI entry in one place,
 * so an endpoint cannot exist undocumented or without an explicit access rule.
 */
export class ApiModule {
  readonly router = Router();
  constructor(private readonly prefix: string, private readonly tag: string) {}

  route<A extends Access, P extends ZodType | undefined = undefined, Q extends ZodType | undefined = undefined, B extends ZodType | undefined = undefined>(
    method: Method, path: string, spec: Spec<P, Q, B> & { access: A }, handler: (ctx: Ctx<P, Q, B, A>) => Promise<unknown>,
  ): this {
    this.document(method, path, spec);
    this.router[method](this.prefix + path, ...(spec.before ?? []), async (req: Request, res: Response) => {
      const user = await authenticate(req, spec.access, spec.allowPasswordChange);
      const ctx = {
        req, res, user,
        params: spec.params?.parse(req.params), query: spec.query?.parse(req.query), body: spec.body?.parse(req.body ?? {}),
      } as Ctx<P, Q, B, A>;
      const result = await handler(ctx);
      if (res.headersSent) return;
      if (result instanceof Page) res.json({ success: true, data: result.data, pagination: result.pagination });
      else res.status(spec.status ?? 200).json({ success: true, message: spec.message ?? 'Operation completed successfully', data: result ?? null });
    });
    return this;
  }

  private document(method: Method, path: string, spec: Spec<ZodType | undefined, ZodType | undefined, ZodType | undefined>) {
    const params = (schema: ZodType | undefined, where: 'path' | 'query') => {
      const s = schema && jsonSchema(schema) as { properties?: Record<string, unknown>; required?: string[] };
      return Object.entries(s?.properties ?? {}).map(([name, sch]) => ({ name, in: where, required: where === 'path' || !!s?.required?.includes(name), schema: sch }));
    };
    const url = `/api/v1${this.prefix}${path}`.replace(/:(\w+)/g, '{$1}');
    (operations[url] ??= {})[method] = {
      tags: [this.tag], summary: spec.summary, description: `Access: ${spec.access}`,
      ...(spec.access !== 'public' && { security: [{ bearer: [] }, { cookie: [] }] }),
      parameters: [
        ...params(spec.params, 'path'), ...params(spec.query, 'query'),
        ...(spec.headers ?? []).map((h) => ({ name: h.name, in: 'header', required: true, description: h.description, schema: { type: 'string' } })),
      ],
      ...(spec.body && { requestBody: { required: true, content: { 'application/json': { schema: jsonSchema(spec.body) } } } }),
      responses: {
        [spec.status ?? 200]: { description: 'Success', content: { [spec.produces ?? 'application/json']: { schema: spec.produces ? { type: 'string', format: 'binary' } : { $ref: '#/components/schemas/Success' } } } },
        default: { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      },
    };
  }
}

export const openApiDocument = () => ({
  openapi: '3.0.3',
  info: { title: 'Apna Mart API', version: '1.0.0', description: 'Grocery ordering API for Apna Mart by Triveni Enterprises. All money values are integer paise.' },
  paths: operations,
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, cookie: { type: 'apiKey', in: 'cookie', name: 'am_access' } },
    schemas: {
      Success: { type: 'object', properties: { success: { type: 'boolean', example: true }, message: { type: 'string' }, data: {}, pagination: { type: 'object', properties: { page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } } } } },
      Error: { type: 'object', properties: { success: { type: 'boolean', example: false }, message: { type: 'string' }, code: { type: 'string', example: 'VALIDATION_ERROR' }, errors: { type: 'array', items: { type: 'object' } } } },
    },
  },
});
