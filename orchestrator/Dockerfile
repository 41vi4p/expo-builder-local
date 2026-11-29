# syntax=docker/dockerfile:1.7
# Pinned to a specific major version rather than the rolling "lts" tag: better-sqlite3
# (and other native modules) publish prebuilt binaries some time after a new Node LTS
# ships, and the rolling tag can jump to a version those binaries don't cover yet,
# forcing a from-source node-gyp rebuild that needs network access this environment
# doesn't reliably have. Node 26 is the current LTS line, and better-sqlite3 13+ ships prebuilt binaries for it.
FROM node:26-alpine AS deps
WORKDIR /app
# Patch any CVEs already fixed upstream for packages baked into the node:26-alpine
# base layer itself (not just what we explicitly apk add below).
RUN apk upgrade --no-cache
# better-sqlite3 ships prebuilt binaries for most platforms; these toolchain packages
# are a fallback in case npm has to compile it from source for this platform/Node combo.
RUN apk add --no-cache python3 make g++
COPY package.json package-lock.json* ./
RUN npm install

FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:26-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk upgrade --no-cache
# `git` is used (best-effort, non-fatal if absent) to attach commit/branch metadata to
# each build's metrics; `docker-cli` is NOT needed — we talk to the daemon over the
# mounted socket via dockerode, not the CLI.
RUN apk add --no-cache git
COPY package.json package-lock.json* ./
RUN apk add --no-cache --virtual .build-deps python3 make g++ \
    && npm install --omit=dev \
    && apk del .build-deps
COPY --from=build /app/dist ./dist

EXPOSE 4001
CMD ["node", "dist/server.js"]
