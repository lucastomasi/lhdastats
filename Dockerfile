# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV NITRO_PRESET=node-server
ENV VITE_AUTH_ENABLED=false
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV VITE_AUTH_ENABLED=false
ENV SQLITE_DB_PATH=/var/lib/lhdastats/lhdastats.sqlite
COPY --from=build /app/.output ./.output
COPY --from=build /app/data ./data
RUN mkdir -p /var/lib/lhdastats
VOLUME ["/var/lib/lhdastats"]
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
