FROM node:22-slim AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY packages/shared packages/shared
COPY backend backend

WORKDIR /app/backend
ENV NODE_ENV=production
EXPOSE 4000

# shared is TS source, so run with tsx rather than compiled JS
CMD ["npx", "tsx", "src/server.ts"]
