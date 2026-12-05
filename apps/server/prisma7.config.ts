import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// 로컬 개발: 레포 루트의 .env를 읽는다. 이미 설정된 환경변수는 덮어쓰지 않는다
// (테스트·컨테이너에서 주입한 DATABASE_URL이 우선한다).
const rootEnv = new URL("../../.env", import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: "src/db/schema.prisma",
  migrations: {
    path: "src/db/migrations",
    seed: "tsx --conditions=@travel/source src/scripts/seed.ts",
  },
  datasource: {
    // generate는 DB 연결이 필요 없으므로 값이 없어도 실패하지 않게 둔다.
    url: process.env.DATABASE_URL ?? "",
  },
});
