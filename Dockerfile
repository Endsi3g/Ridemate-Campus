# syntax=docker/dockerfile:1
# Production Multi-Stage Dockerfile — RideMate CSSDA (PlanetHoster HybridCloud / VPS / Docker Compose)

FROM oven/bun:1-alpine AS bun-bin

FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=bun-bin /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_USE_MOCK_DATA=false
ARG NEXT_PUBLIC_ALLOW_PILOT_LOGIN=false
ARG NEXT_PUBLIC_APP_URL=https://covoiturage.cssda.ca
ARG NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL=https://teams.microsoft.com

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_USE_MOCK_DATA=${NEXT_PUBLIC_USE_MOCK_DATA}
ENV NEXT_PUBLIC_ALLOW_PILOT_LOGIN=${NEXT_PUBLIC_ALLOW_PILOT_LOGIN}
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL}
ENV NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL=${NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL}

RUN node scripts/copy-maplibre-worker.mjs && npm run build

FROM node:20-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/scripts/migrate-entrypoint.mjs ./scripts/migrate-entrypoint.mjs
COPY --from=deps --chown=nextjs:nodejs /app/node_modules/drizzle-orm ./node_modules/drizzle-orm

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["sh", "-c", "node scripts/migrate-entrypoint.mjs && node server.js"]
