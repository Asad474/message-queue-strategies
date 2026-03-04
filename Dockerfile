# Stage 1 - Build Stage

FROM node:22-alpine AS build

WORKDIR /app

# Install dependencies
COPY package*.json .
COPY tsconfig.json .
RUN npm install

# Copy source code
COPY src/ ./src/

RUN npm run build

# Stage 2 - Production Stage

FROM node:22-alpine AS production

WORKDIR /app

# Install only production dependencies
COPY package*.json .
RUN npm ci --only=production --ignore-scripts && \
    npm cache clean --force && \
    rm -rf /tmp/*

# Copy built files from the build stage
COPY --from=build /app/dist ./dist

EXPOSE 3000
CMD ["node", "dist/index.js"]