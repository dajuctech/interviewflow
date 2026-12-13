import type { NextFunction, Request, Response } from 'express';
import { getUserFromToken } from '../lib/supabase.js';

export interface AuthedRequest extends Request {
  userId?: string;
  userEmail?: string;
}

/**
 * Requires a valid Supabase access token in `Authorization: Bearer <token>`.
 * Attaches `req.userId` / `req.userEmail`.
 */
export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }
  const user = await getUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  req.userId = user.id;
  req.userEmail = user.email ?? undefined;
  next();
}
