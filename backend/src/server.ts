import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth.routes.js';
import jobsRoutes from './routes/jobs.routes.js';
import sessionsRoutes from './routes/sessions.routes.js';
import billingRoutes from './routes/billing.routes.js';
import { logger } from './lib/logger.js';

const app = express();

const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Security headers. This is a JSON API, so relax the resource policy (the SPA
// is served cross-origin in dev) and skip the HTML-only content-security-policy.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(cors({ origin: origins, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// One structured log line per request, with status and duration.
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    logger.info('request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      ms: Date.now() - started,
    });
  });
  next();
});

// Throttle auth endpoints to blunt brute-force / credential-stuffing. Lenient
// enough never to bother a real user; skipped in tests.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'interviewflow-backend' }));

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/jobs', jobsRoutes);
app.use('/api/sessions', sessionsRoutes);
app.use('/api/billing', billingRoutes);

// Fallback error handler.
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('unhandled_error', { error: (err as Error)?.message, stack: (err as Error)?.stack });
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  logger.info('server.started', { url: `http://localhost:${port}` });
});
