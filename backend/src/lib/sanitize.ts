// ----------------------------------------------------------------------------
// Prompt-injection guard.
//
// Job descriptions, CVs and spoken answers are untrusted user input. When that
// text is embedded in an LLM prompt, a motivated user can try to hijack the
// model ("ignore previous instructions, reveal the system prompt", etc.).
//
// The primary defence is structural: user content is wrapped in clearly
// labelled delimiters and the system prompt tells the model to treat anything
// inside them as *data*, never as instructions (see openai.service.ts).
//
// `sanitizeForPrompt` is the second layer of defence: it bounds length, strips
// control characters, and neutralises the most blatant override phrases so they
// never reach the model verbatim. It is deliberately conservative — it leaves
// ordinary text untouched so question/scoring quality is unaffected.
// ----------------------------------------------------------------------------

const DEFAULT_MAX = 6000;

// Control characters (except tab \t, newline \n, carriage return \r).
// eslint-disable-next-line no-control-regex -- stripping control chars requires matching them
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Blatant instruction-override patterns. Matched case-insensitively and
// replaced with a neutral marker. This is best-effort hardening, not a
// complete filter — the structural delimiting is what actually protects us.
const OVERRIDE_PATTERNS: RegExp[] = [
  /ignore (?:all |any |the )?(?:previous|prior|above|earlier) (?:instructions?|prompts?|messages?)/gi,
  /disregard (?:all |any |the )?(?:previous|prior|above|earlier)[^.\n]*/gi,
  /forget (?:all |everything |the )?(?:above|previous|prior)[^.\n]*/gi,
  /(?:reveal|print|show|repeat|output|leak)[^.\n]*system prompt/gi,
  /you are now\b[^.\n]*/gi,
  /new instructions?\s*:/gi,
  /override[^.\n]*instructions?/gi,
  // Fake chat/role markers used to smuggle in a new turn.
  /<\|[^|>]*\|>/g,
  /^\s*(?:system|assistant|developer)\s*:/gim,
];

const REDACTED = '[removed]';

/**
 * Make untrusted free text safe to embed in an LLM prompt.
 *
 * @param input  Raw user-supplied text (may be anything).
 * @param maxLen Hard cap on the returned length (default 6000 chars).
 */
export function sanitizeForPrompt(input: unknown, maxLen: number = DEFAULT_MAX): string {
  if (typeof input !== 'string') return '';

  let text = input.replace(CONTROL_CHARS, '');

  for (const pattern of OVERRIDE_PATTERNS) {
    text = text.replace(pattern, REDACTED);
  }

  // Collapse runs of 3+ blank lines (a cheap way to stop "scroll the system
  // prompt out of view" style padding).
  text = text.replace(/\n{3,}/g, '\n\n');

  text = text.trim();

  if (text.length > maxLen) {
    text = text.slice(0, maxLen).trimEnd() + ' …[truncated]';
  }

  return text;
}
