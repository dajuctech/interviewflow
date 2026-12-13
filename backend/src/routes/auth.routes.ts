import { Router } from 'express';
import { admin, createUser, authenticate, AuthError } from '../lib/supabase.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

const router = Router();

function validateCreds(body: any): { email: string; password: string } | { error: string } {
  const email = body?.email;
  const password = body?.password;
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email)) {
    return { error: 'A valid email is required.' };
  }
  if (typeof password !== 'string' || password.length < 6) {
    return { error: 'Password must be at least 6 characters.' };
  }
  return { email, password };
}

/** Create an account (local auth). */
router.post('/signup', async (req, res) => {
  const creds = validateCreds(req.body);
  if ('error' in creds) return res.status(400).json({ error: creds.error });
  try {
    const user = createUser(creds.email, creds.password);
    res.status(201).json({ user });
  } catch (e) {
    const status = e instanceof AuthError ? e.status : 500;
    res.status(status).json({ error: (e as Error).message });
  }
});

/** Log in and receive an access token (local auth). */
router.post('/login', async (req, res) => {
  const creds = validateCreds(req.body);
  if ('error' in creds) return res.status(400).json({ error: creds.error });
  try {
    const result = authenticate(creds.email, creds.password);
    res.json(result);
  } catch (e) {
    const status = e instanceof AuthError ? e.status : 500;
    res.status(status).json({ error: (e as Error).message });
  }
});

/** Return the current user's profile, creating it on first call if needed. */
router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;

  let { data: profile } = await admin
    .from('profiles')
    .select('id, email, plan, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (!profile) {
    const { data, error } = await admin
      .from('profiles')
      .insert({ id: userId, email: req.userEmail ?? null })
      .select('id, email, plan, created_at')
      .single();
    if (error) return res.status(500).json({ error: error.message });
    profile = data;
  }

  res.json({ profile });
});

export default router;
