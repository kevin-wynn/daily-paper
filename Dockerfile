FROM node:22-alpine AS base
WORKDIR /app

# Install build deps for native modules (better-sqlite3)
RUN apk add --no-cache python3 make g++

# ---- deps ----
FROM base AS deps
COPY package*.json ./
RUN npm ci

# ---- build ----
FROM deps AS builder
COPY . .
RUN npm run build

# ---- runtime ----
FROM node:22-alpine AS runner
WORKDIR /app

RUN apk add --no-cache python3 make g++

# Only install production deps + rebuild native modules
COPY package*.json ./
RUN npm ci --omit=dev

# Copy built output and source needed at runtime
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src
COPY --from=builder /app/node_modules ./node_modules

# Persistent data volume
VOLUME ["/app/data"]
ENV DB_DIR=/app/data
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4321

EXPOSE 4321

CMD ["node", "./dist/server/entry.mjs"]
