# ─── Build Stage ──────────────────────────────────────────────────────────────

FROM node:18-alpine AS build

WORKDIR /app

COPY package*.json .
COPY tsconfig.json .

RUN npm ci

COPY src/ ./src/

RUN npm run build

# ─── Production Stage ─────────────────────────────────────────────────────────


WORKDIR /app

COPY package*.json .

RUN npm ci --omit=dev && \\
    npm cache clean --force

COPY --from=build /app/dist ./dist

USER node