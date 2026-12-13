// ----------------------------------------------------------------------------
// Minimal structured logger.
//
// Emits one JSON object per line (easy to grep locally and to ship to a log
// collector in production) without pulling in a logging dependency. Set
// LOG_LEVEL=debug|info|warn|error to control verbosity; LOG_LEVEL=silent (or
// NODE_ENV=test) mutes it so test output stays clean.
// ----------------------------------------------------------------------------

type Level = 'debug' | 'info' | 'warn' | 'error';

const ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function configuredLevel(): number {
  const raw = (process.env.LOG_LEVEL || '').toLowerCase();
  if (raw === 'silent') return Infinity;
  if (process.env.NODE_ENV === 'test' && !raw) return Infinity;
  return ORDER[(raw as Level)] ?? ORDER.info;
}

function emit(level: Level, msg: string, meta?: Record<string, unknown>): void {
  if (ORDER[level] < configuredLevel()) return;
  const entry = { t: new Date().toISOString(), level, msg, ...(meta ?? {}) };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => emit('debug', msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => emit('info', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit('warn', msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit('error', msg, meta),
};
