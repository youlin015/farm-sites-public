import type { Response } from 'express';

export type ApiCode =
  | 'OK' | 'CREATED' | 'INVALID_ARGUMENT' | 'BLOCKED_TERMS' | 'UNAUTHENTICATED'
  | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'METHOD_NOT_ALLOWED' | 'INTERNAL';

/** Every response uses the platform envelope { code, data, message }. */
export function send(res: Response, status: number, code: ApiCode, data: unknown = null, message = ''): void {
  res.status(status).json({ code, data, message });
}

export class ApiError extends Error {
  constructor(public status: number, public code: ApiCode, message: string, public data: unknown = null) {
    super(message);
  }
}
