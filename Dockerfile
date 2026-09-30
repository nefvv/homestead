# Self-hosted image: builds the Vite app and a bundled Node server, then runs
# them as the unprivileged "node" user. Vercel ignores this file.
# Pinned on purpose; bump deliberately (see the host's update procedure).
ARG NODE_IMAGE=node:22.23.3-alpine3.24

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run build:server

FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/dist \
    STORAGE_DIR=/data
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "dist-server/server.cjs"]
