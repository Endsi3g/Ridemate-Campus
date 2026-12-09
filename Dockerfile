# syntax=docker/dockerfile:1.7
# Multi-stage production Dockerfile for RideMate CSSDA (VPS PlanetHoster / Docker Compose / Coolify)
# Compatible with Supabase PostgreSQL, self-hosted PostgreSQL, or Neon.

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk add --no-cache libc6-compat

# 1. Install dependencies
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* bun.lock* ./
COPY scripts/copy-maplibre-worker.mjs ./scripts/copy-maplibre-worker.mjs
RUN npm install --legacy-peer-deps

# 2. Build standalone Next.js 15 application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_USE_MOCK_DATA=false
ARG NEXT_PUBLIC_ALLOW_PILOT_LOGIN=false
ARG NEXT_PUBLIC_APP_URL=https://covoiturage.cssda.ca
ARG NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL

ENV NODE_ENV=production
ENV NEXT_PUBLIC_USE_MOCK_DATA=${NEXT_PUBLIC_USE_MOCK_DATA}
ENV NEXT_PUBLIC_ALLOW_PILOT_LOGIN=${NEXT_PUBLIC_ALLOW_PILOT_LOGIN}
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL=${NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL}

RUN npm run build

# 3. Minimal non-root runtime image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
