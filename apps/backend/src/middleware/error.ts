import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';
import { logger } from '../config/logger';
import { AppError, isDuplicateKey } from '../utils/errors';

export const notFoundHandler: RequestHandler = (req, _res, next) => next(new AppError(404, 'ROUTE_NOT_FOUND', `No such endpoint: ${req.method} ${req.path}`));

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const send = (status: number, code: string, message: string, errors: unknown[] = [], details?: unknown) =>
    res.status(status).json({ success: false, message, code, errors, ...(details !== undefined && { details }), requestId: req.id });

  if (err instanceof ZodError) return void send(400, 'VALIDATION_ERROR', err.issues[0]?.message ?? 'Validation failed', err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  if (err instanceof AppError) return void send(err.status, err.code, err.message, [], err.details);
  if (isDuplicateKey(err)) return void send(409, 'DUPLICATE', 'That already exists');
  if (err?.type === 'entity.parse.failed') return void send(400, 'INVALID_JSON', 'The request body is not valid JSON');
  if (err?.type === 'entity.too.large') return void send(413, 'PAYLOAD_TOO_LARGE', 'The request is too large');
  if (err instanceof mongoose.mongo.MongoServerSelectionError || err instanceof mongoose.mongo.MongoNetworkError) {
    logger.error({ err, requestId: req.id }, 'Database unavailable');
    return void send(503, 'DATABASE_UNAVAILABLE', 'The store is temporarily unavailable. Please try again.');
  }
  logger.error({ err, requestId: req.id }, 'Unhandled error');
  send(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
};
