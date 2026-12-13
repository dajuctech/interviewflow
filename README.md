# InterviewFlow — AI Interview Simulator

Job-specific mock interviews with rubric-based scoring. Paste a job description (and optionally
your CV), run a hands-free voice interview that follows a real interview arc — introduction,
company and motivation, experience, role deep-dive, behavioural questions, and a closing fit
question — and get a per-answer rubric score plus a final **hire-readiness report**.

## Quick start (zero setup)

InterviewFlow runs fully on your machine with no accounts or API keys. Data is stored in a local
JSON file (`backend/.localdb.json`), and interview questions and scoring use a built-in offline
generator.

```bash
npm install
npm run dev
```

Then open **http://localhost:5173**, create an account, add a job, and start an interview. The
backend runs on http://localhost:4000.

> To run the servers separately: `npm run dev:backend` and `npm run dev:frontend`.

## Run with Docker

Prefer containers? You can run the whole app with one command — no local Node setup needed, just Docker.

```bash
cp backend/.env.example backend/.env   # first time only (edit it to add an OpenAI key, optional)
docker compose up --build
```

Then open **http://localhost:5173** (the backend API is on http://localhost:4000).

- The **frontend** is built with Vite and served by nginx.
- The **backend** runs the API and reads its config from `backend/.env` (git-ignored, so your key stays out of the image and off GitHub).
- Your local database is kept on a named volume (`interviewflow-data`), so accounts and interviews survive restarts.

Stop it with `Ctrl+C`, or `docker compose down` (add `-v` to also wipe the database volume).

## Optional: use a real AI model

The offline generator keeps the full flow working, but a real model writes sharper, more tailored
questions and feedback. Add an OpenAI key to the backend:

```bash
# backend/.env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini   # optional, this is the default
```

Restart the backend. Everything else is identical — the app detects the key and switches to the
model automatically. Untrusted input (job descriptions, CVs, answers) is sanitised and wrapped in
delimiters before it reaches the model (see [`backend/src/lib/sanitize.ts`](backend/src/lib/sanitize.ts)).

## Features

- **Structured interview arc** — introduction → company/motivation → CV-specific → role deep-dive →
  behavioural (STAR) → closing fit, tailored to the job description and your CV.
- **Hands-free voice mode** — the interviewer speaks each question (Web Speech synthesis) and
  listens for your spoken answer (speech recognition). A text transcript is available on toggle.
- **Four-competency rubric** — technical relevance, communication clarity, problem-solving depth,
  and role fit, each scored 0–10 with specific feedback and an adaptive follow-up.
- **Hire-readiness report** — overall 0–100 score, readiness band, strengths, weaknesses, and a
  competency breakdown.
- **Accounts + plans** — email/password auth and a free monthly interview limit with a Pro flag.

## Architecture

```
interviewflow/
  packages/shared/   # TypeScript domain types shared by backend + frontend
  backend/           # Node + Express + TypeScript API
    src/lib/         # data store, auth, logger, prompt sanitiser
    src/services/    # question generation + scoring (offline + OpenAI)
    test/            # Vitest unit tests
    evals/           # AI quality eval harness
  frontend/          # React + Vite + Tailwind SPA
  supabase/          # schema.sql — for the optional hosted-Postgres setup
```

The backend keeps a single surface (`admin.from('table')…` query chains + token auth) regardless of
backend. In local mode that surface is served by a small JSON-file store; the original Supabase
implementation is preserved in [`_local-mode-backup/`](./_local-mode-backup) for a hosted setup.

## Scripts

Run from the repo root:

| Command | What it does |
| --- | --- |
| `npm run dev` | Start backend + frontend in watch mode |
| `npm run build` | Build shared types, backend, and frontend |
| `npm run typecheck` | TypeScript type-check all workspaces |
| `npm run lint` | ESLint across the repo |
| `npm run format` | Prettier write |
| `npm test` | Run the Vitest suite (backend) |
| `npm run eval` | Run the AI quality evals (offline, or live if a key is set) |

CI runs typecheck, lint, test, evals, and build on every push and pull request
(see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Optional: hosted Postgres (Supabase)

For a multi-user deployment you can swap the local store for Supabase:

1. Create a [Supabase](https://supabase.com) project and run [`supabase/schema.sql`](./supabase/schema.sql)
   in its SQL editor (tables + row-level security).
2. Restore the Supabase client and auth shim from [`_local-mode-backup/`](./_local-mode-backup).
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`, and
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` in `frontend/.env`.

## Data & privacy

- **Local mode** stores accounts, jobs, CVs, sessions and scores in `backend/.localdb.json` on your
  machine. Passwords are stored only as salted scrypt hashes, never in plain text. The file is
  git-ignored. Delete it to wipe all data.
- **Your CV** is used only to generate your interview questions. If an OpenAI key is configured, job
  descriptions, CVs and answers are sent to OpenAI to generate questions and scores; otherwise
  nothing leaves your machine.
- The UI warns before you paste a CV so you can avoid sharing sensitive personal details.

## Notes

- **Billing is a stub**: `/api/billing/upgrade` flips the plan flag. Wire up a real payment
  provider and webhook before charging.
- **Voice mode** uses the browser's Web Speech API; support and voice quality vary by browser
  (Chrome is the most capable). A text transcript is always available as a fallback.
