import { createHash, timingSafeEqual } from 'node:crypto';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Request } from 'express';
import { ApiError } from './http';

export interface Caller { producerId: string; kind: 'apiKey' | 'admin' }

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * apiKeysJson: {"<producerId>": "<sha256 hex of key>"} stored in Secret Manager.
 * Keys are compared by hash so the secret never holds a usable key.
 */
export async function authenticate(req: Request, apiKeysJson: string): Promise<Caller> {
  const key = req.header('x-api-key');
  if (key) {
    const hash = Buffer.from(sha256(key), 'hex');
    const keys = JSON.parse(apiKeysJson) as Record<string, string>;
    for (const [producerId, stored] of Object.entries(keys)) {
      const b = Buffer.from(stored, 'hex');
      if (b.length === hash.length && timingSafeEqual(b, hash)) return { producerId, kind: 'apiKey' };
    }
    throw new ApiError(401, 'UNAUTHENTICATED', 'invalid API key');
  }

  const bearer = req.header('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) {
    const token = await getAuth().verifyIdToken(bearer).catch(() => null);
    const email = token?.email_verified ? token.email : undefined;
    if (!email) throw new ApiError(401, 'UNAUTHENTICATED', 'invalid ID token');
    const admin = await getFirestore().doc(`admins/${email}`).get();
    if (!admin.exists) throw new ApiError(403, 'FORBIDDEN', 'not an admin');
    return { producerId: `admin:${email}`, kind: 'admin' };
  }

  throw new ApiError(401, 'UNAUTHENTICATED', 'missing X-API-Key or Authorization header');
}
