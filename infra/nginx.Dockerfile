# syntax=docker/dockerfile:1
# nginx 이미지: web(SPA) 빌드 결과를 서빙하고 /api, /mcp, /.well-known 을 server로 프록시한다.
# 빌드 컨텍스트는 레포 루트다.

ARG NODE_VERSION=24
ARG PNPM_VERSION=12.26.0
ARG NGINX_VERSION=1.30

FROM ghcr.io/pnpm/pnpm:${PNPM_VERSION} AS pnpm

FROM node:${NODE_VERSION}-slim AS build
COPY --from=pnpm /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --filter "@travel/web..."
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN pnpm --filter @travel/web build

FROM nginx:${NGINX_VERSION}-alpine
COPY infra/nginx/templates /etc/nginx/templates-available
COPY infra/nginx/snippets /etc/nginx/snippets
COPY --chmod=0755 infra/nginx/15-select-config.sh /docker-entrypoint.d/15-select-config.sh
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
