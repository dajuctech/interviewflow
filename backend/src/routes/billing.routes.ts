import { Router } from 'express';
import { admin } from '../lib/supabase.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const FREE_SESSION_LIMIT = Number(process.env.FREE_SESSION_LIMIT || 3);

function startOfMonthISO(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** Current plan + this month's usage. */
router.get('/usage', async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const { data: profile } = await admin.from('profiles').select('plan').eq('id', userId).maybeSingle();
  const { count } = await admin
    .from('sessions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', startOfMonthISO());
  const plan = profile?.plan ?? 'free';
  res.json({
    plan,
    used: count ?? 0,
    limit: plan === 'pro' ? null : FREE_SESSION_LIMIT,
  });
});

/**
 * Upgrade to Pro.
 * NOTE: this is a stub — there is no real payment processor wired in.
 * Replace with a Stripe Checkout session + webhook for production.
 */
router.post('/upgrade', async (req: AuthedRequest, res) => {
  const { error } = await admin.from('profiles').update({ plan: 'pro' }).eq('id', req.userId!);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ plan: 'pro', note: 'Stub upgrade — wire Stripe before going live.' });
});

/** Downgrade back to Free (also a stub). */
router.post('/downgrade', async (req: AuthedRequest, res) => {
  const { error } = await admin.from('profiles').update({ plan: 'free' }).eq('id', req.userId!);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ plan: 'free' });
});

export default router;
