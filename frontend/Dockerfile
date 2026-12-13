# syntax=docker/dockerfile:1

# InterviewFlow frontend: build the static site with Vite, then serve it
# with nginx. Two stages keep the final image small (no Node at runtime).

# ---- build stage ----
FROM node:22-slim AS build
WORKDIR /app

# The API base URL is baked into the static bundle at build time. The browser
# (running on the host) reaches the backend container via the published port.
ARG VITE_API_URL=http://localhost:4000/api
ENV VITE_API_URL=$VITE_API_URL

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY packages/shared packages/shared
COPY frontend frontend

# Same order the root build uses: shared first, then the frontend.
RUN npm run build --workspace packages/shared \
 && npm run build --workspace frontend

# ---- runtime stage ----
FROM nginx:alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
# nginx:alpine already runs the server by default.
