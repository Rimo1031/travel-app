# syntax=docker/dockerfile:1
# Fastify API 서버 이미지. 빌드 컨텍스트는 레포 루트다 (infra/docker-compose.yml 참고).
#
# pnpm 공식 문서(Working with Docker, pnpm deploy)의 방식을 따른다:
#   1) 빌드 단계에서 server와 그 워크스페이스 의존성(@travel/shared)만 설치·빌드
#   2) `pnpm --filter @travel/server --prod deploy`로 server와 prod 의존성만 담긴 디렉터리를 만든다
#   3) 실행 이미지에는 그 디렉터리만 복사해 node로 실행한다
#
# Prisma Client(prisma-client 생성기)는 src/db/generated 에 TS로 생성되고 tsc가 dist로 컴파일한다.
# 따라서 node_modules/.prisma 같은 숨은 생성물에 의존하지 않고, server의 "files": ["dist"]로 deploy에 포함된다.

ARG NODE_VERSION=24
ARG PNPM_VERSION=12.26.0

FROM ghcr.io/pnpm/pnpm:${PNPM_VERSION} AS pnpm

FROM node:${NODE_VERSION}-slim AS base
COPY --from=pnpm /opt/pnpm /opt/pnpm
RUN for bin in pnpm pn pnpx pnx; do ln -s "/opt/pnpm/$bin" "/usr/local/bin/$bin"; done
# Prisma가 플랫폼(openssl 버전)을 감지하고 마이그레이션 엔진을 실행하는 데 필요하다.
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

# ── 빌드 ─────────────────────────────────────────────────
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm install --store-dir /var/cache/pnpm --frozen-lockfile --filter "@travel/server..."
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
# shared 빌드 → server: prisma generate + tsc
RUN pnpm --filter "@travel/server..." build
RUN --mount=type=cache,id=pnpm,target=/var/cache/pnpm \
    pnpm --filter @travel/server --prod deploy --store-dir /var/cache/pnpm /prod/server

# ── 마이그레이션 (적용 전용) ─────────────────────────────
# 서버 시작 시 자동 마이그레이션을 하지 않는다. 배포 때 이 타깃으로 한 번 실행한다:
#   docker compose -f infra/docker-compose.yml --profile migrate run --rm migrate
FROM build AS migrate
ENV PRISMA_HIDE_UPDATE_MESSAGE=1
WORKDIR /repo/apps/server
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ── 실행 ─────────────────────────────────────────────────
FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /prod/server .
USER node
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/index.js"]
