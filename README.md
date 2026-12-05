# travel-app

가족 여행 일정 편집 웹앱과 일정 기반 인앱 채팅. 작업 규칙은 [CLAUDE.md](./CLAUDE.md).

## 요구 사항

- Node 24 LTS (`.nvmrc`), pnpm 12 (`packageManager` 필드로 고정: pnpm이 자동으로 해당 버전을 쓴다)
- Docker (개발·테스트용 Postgres, 배포)

## 로컬 개발

```sh
nvm use
cp .env.example .env
pnpm install
pnpm db:migrate        # 최초 1회: 개발 DB를 띄우고 마이그레이션 적용
pnpm dev               # http://localhost:5173
```

- 개발 Postgres는 `127.0.0.1:5433`에 뜬다 (`DEV_DB_PORT`로 변경 가능). 테스트는 같은 서버의 `travel_test` DB를 쓴다.
- 서버 포트는 `.env`의 `PORT`. Vite 프록시도 같은 값을 따른다. 5173이 이미 사용 중이면 Vite는 다음 포트로 뜬다.

## 의존성 빌드 스크립트

pnpm 12는 의존성의 install 스크립트를 기본으로 막고, 승인되지 않은 것이 있으면 설치를 실패시킨다
(`strictDepBuilds: true`). `pnpm-workspace.yaml`의 `allowBuilds`에 허용 목록이 있다:
`@prisma/engines`(마이그레이션 엔진 다운로드), `prisma`, `esbuild`.

## 배포 (Lightsail, Docker Compose)

구성: `nginx`(정적 파일·리버스 프록시·HTTPS) → `app`(Fastify) → `postgres`. 볼륨: `pgdata`, `certs`, `certbot-www`.

```sh
# .env 에 DOMAIN, ENABLE_HTTPS=true, CERTBOT_EMAIL, POSTGRES_PASSWORD 설정
docker compose -f infra/docker-compose.yml --env-file .env build
docker compose -f infra/docker-compose.yml --env-file .env up -d postgres
docker compose -f infra/docker-compose.yml --env-file .env --profile migrate run --rm migrate
docker compose -f infra/docker-compose.yml --env-file .env up -d
DRY_RUN=1 sh infra/init-letsencrypt.sh   # 먼저 검증만 (인증서 저장 안 함)
sh infra/init-letsencrypt.sh             # 최초 1회 실제 발급
```

- `--env-file` 없이 `docker compose -f infra/docker-compose.yml up -d --build`하면 로컬 기본값
  (HTTP 전용, `DOMAIN=localhost`)으로 뜬다 → http://localhost
- 마이그레이션은 서버 시작 시 자동으로 돌지 않는다. 배포 때마다 `migrate` 서비스를 실행한다.
- `POSTGRES_PASSWORD`는 연결 URL에 그대로 들어가므로 URL 예약 문자(`@ : / ? #` 등)를 쓰지 않는다.
- nginx 라우팅: `/api/`·`/mcp`·`/.well-known/` → server, `/.well-known/acme-challenge/` → certbot webroot,
  그 밖에는 정적 파일 + SPA 폴백. `/api/`와 `/mcp`는 SSE를 위해 버퍼링 off, 읽기 타임아웃 1시간.
- 인증서 갱신: `certbot` 서비스(`--profile https`)가 12시간마다 `renew`, nginx가 12시간마다 reload.
