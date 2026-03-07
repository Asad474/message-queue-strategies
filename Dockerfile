# ─── Build Stage ──────────────────────────────────────────────────────────────

FROM node:25-alpine AS build

WORKDIR /app

# Install dependencies
COPY package*.json .
COPY tsconfig.json .
RUN npm install

# Copy source code
COPY src/ ./src/

# Build the library (generates dist/ with .js and .d.ts files)
RUN npm run build