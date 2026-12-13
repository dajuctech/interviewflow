import { Router } from 'express';
import { admin } from '../lib/supabase.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

/** List the current user's jobs, newest first. */
router.get('/', async (req: AuthedRequest, res) => {
  const { data, error } = await admin
    .from('jobs')
    .select('*')
    .eq('user_id', req.userId!)
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json({ jobs: data });
});

/** Create a job description. */
router.post('/', async (req: AuthedRequest, res) => {
  const { title, company, description, cv } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (typeof description !== 'string' || description.trim().length < 20) {
    return res.status(400).json({ error: 'description must be at least 20 characters' });
  }
  const { data, error } = await admin
    .from('jobs')
    .insert({
      user_id: req.userId!,
      title: title.trim(),
      company: typeof company === 'string' && company.trim() ? company.trim() : null,
      description: description.trim(),
      cv: typeof cv === 'string' && cv.trim() ? cv.trim() : null,
    })
    .select('*')
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json({ job: data });
});

/** Get one job (owned by the user). */
router.get('/:id', async (req: AuthedRequest, res) => {
  const { data, error } = await admin
    .from('jobs')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.userId!)
    .maybeSingle();
  if (error) return res.status(500).json({ error: error.message });
  if (!data) return res.status(404).json({ error: 'Job not found' });
  res.json({ job: data });
});

/** Delete a job (and its sessions cascade). */
router.delete('/:id', async (req: AuthedRequest, res) => {
  const { error } = await admin
    .from('jobs')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.userId!);
  if (error) return res.status(500).json({ error: error.message });
  res.status(204).end();
});

export default router;
