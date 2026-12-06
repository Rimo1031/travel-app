# CLAUDE.md

가족 여행 일정 편집 웹앱. 가족 몇 명만 쓰는 비공개 앱이며
AWS Lightsail 한 대에 Docker Compose로 배포한다.

## 구조

- `apps/web` — React SPA (Vite, React Router, TanStack Query, Tailwind)
- `apps/server` — Fastify API. 모듈: `auth/`(Google 로그인·세션·초대), `trips/`, `weather/`(Google Weather), `places/`(Google Places), `llm/`(AI 제공자 래퍼), `place-descriptions/`(식사·관광 장소 설명 AI 생성), `day-summaries/`(하루 일정 AI 요약), `db/`
  - `src/config/env.ts` — 환경변수는 여기서 zod로 검증해 `env`로 내보낸다. 다른 곳에서 `process.env`를 읽지 않는다.
  - `src/db/` — Prisma 스키마(`schema.prisma`), 마이그레이션(`migrations/`), Prisma Client 인스턴스(`index.ts`).
    `src/db/generated/`는 생성물이다 (커밋하지 않음, 직접 수정하지 않음).
- `packages/shared` — web·server 공용 zod 스키마와 타입
- `infra/` — Dockerfile, docker-compose, nginx 설정

## 규칙

- **DB 접근은 `db/` 모듈로만 한다.** 다른 모듈에서 `@prisma/client`, `pg`, `db/generated/**`를 import하지 않는다
  (Biome `noRestrictedImports`로 검사됨).
- **family_id는 인증된 세션에서만 얻는다.** 요청 본문·쿼리·경로 파라미터나 모델(LLM)이 만든 도구 인자에 담긴
  family_id를 신뢰하지 않는다. trips 함수는 세션에서 얻은 family_id를 인자로 받아 모든 쿼리를 그것으로 한정한다.
- **비밀값은 server 환경변수에만 둔다.** `VITE_` 접두사 변수에 넣지 않는다 (VITE_ 변수는 브라우저 번들에 그대로 들어간다).
  새 환경변수는 `apps/server/src/config/env.ts` 스키마와 `.env.example`에 함께 추가한다.
- **AI 호출은 `llm/` 모듈로만 한다.** 다른 모듈에서 `openai`, `@anthropic-ai/sdk`를 import하지 않는다
  (Biome `noRestrictedImports`로 검사됨). 모델은 `"제공자:모델"`(예: `openai:gpt-5.4-mini`)로 호출마다 고르고, 옵션
  (`effort`, `maxOutputTokens`, `webSearch`, `schema` 등)은 제공자와 상관없이 같은 이름·값을 쓴다. 제공자 값으로
  바꾸는 일은 `llm/openai.ts`, `llm/anthropic.ts`가 한다. 새 제공자는 어댑터 하나를 추가한다.
  구조화 출력 스키마에는 `.optional()` 대신 `.nullable()`을 쓴다. 모델은 호출하는 쪽이 매번 정한다 (공통 기본 모델 없음).
- **MCP 엔드포인트(`/mcp`)를 나중에 apps/server에 추가한다.** 일정 조회·수정은 trips 모듈 함수를 재사용하고
  별도 DB 접근 경로를 만들지 않는다. nginx는 이미 `/mcp`, `/.well-known/`을 server로 프록시한다.
- **마이그레이션**: 스키마를 바꾸면 `pnpm db:migrate --name <설명>`으로 SQL을 생성하고, 생성된
  `src/db/migrations/*/migration.sql`을 읽고 검토한 뒤 함께 커밋한다. 이미 적용된 마이그레이션 파일은 수정하지 않는다.
  서버 시작 시 자동 마이그레이션을 하지 않는다 (배포에서는 적용 전용 `migrate deploy`).
- 요청·응답 검증은 zod 스키마로 한다 (`fastify-type-provider-zod`). web과 공유할 스키마는 `packages/shared`에 둔다.
- server 내부 상대 import는 `.ts` 확장자를 쓴다 (`tsc`가 빌드 시 `.js`로 바꾼다).
- 테스트는 mock DB가 아니라 실제 Postgres 테스트 DB(`TEST_DATABASE_URL`)에 붙는다.

## 자주 쓰는 명령어 (레포 루트, Node 24 / pnpm 12)

```sh
pnpm install
pnpm dev               # 개발 DB(docker) + prisma generate + web(5173) + server(3000)
pnpm test              # 개발 DB 기동 → 테스트 DB에 migrate deploy → vitest
pnpm lint              # biome check (자동 수정: pnpm lint:fix)
pnpm typecheck         # prisma generate 후 전체 tsc --noEmit
pnpm build

pnpm db:up / db:down   # 개발용 Postgres (127.0.0.1:5433, DB travel / travel_test)
pnpm db:generate       # Prisma Client 생성
pnpm db:migrate --name <설명>   # 개발: 마이그레이션 SQL 생성 + 적용
pnpm db:deploy         # 적용 전용 (커밋된 마이그레이션만)
pnpm db:seed           # 개발용 시드
pnpm --filter @travel/server script <파일.ts>   # 임의 TS 스크립트 실행 (tsx, 루트 .env 로드)
```

## CI · 배포 (GitHub Actions)

- `.github/workflows/ci.yml` — PR·main push: lint · typecheck · test · build.
- `.github/workflows/deploy.yml` — **`prod` 브랜치에 push하면 배포**: CI → 이미지 3개(server·migrate·nginx)를
  GHCR에 push → SSH로 서버에서 `infra/deploy-remote.sh` 실행 (레포를 그 커밋으로 맞춤 → .env 교체 → pull →
  `migrate deploy` → `up -d --wait`).
- 서버 `.env`는 워크플로가 GitHub `production` 환경의 Secrets/Variables로 매번 새로 만든다. 서버에서 직접 고치지 않는다.
  새 환경변수는 `env.ts`·`.env.example`에 더해 `docker-compose.yml`(app environment)과 `deploy.yml`(.env 만들기)에도 추가한다.
- HTTPS 인증서 최초 발급만 서버에서 한 번 수동: `sh infra/init-letsencrypt.sh` (갱신은 certbot 컨테이너가 한다).
