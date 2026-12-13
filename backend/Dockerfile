# syntax=docker/dockerfile:1

# InterviewFlow backend API.
#
# The @interviewflow/shared workspace is consumed as TypeScript *source*
# (its package.json "exports" point at src/index.ts), so the server is run
# with tsx. Running compiled JS with plain `node` would fail the moment it
# imports the shared package's .ts entry point.

FROM node:22-slim AS base
WORKDIR /app

# Install workspace dependencies from the manifests first for better caching.
# NODE_ENV is left unset here so dev dependencies (tsx, typescript) install —
# they are required at runtime, not just at build time.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

# Copy only the source the backend needs to run.
COPY packages/shared packages/shared
COPY backend backend

WORKDIR /app/backend
ENV NODE_ENV=production
EXPOSE 4000

# PORT and LOCALDB_PATH are provided by docker-compose; see docker-compose.yml.
CMD ["npx", "tsx", "src/server.ts"]
