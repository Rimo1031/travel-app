import { execFileSync } from "node:child_process";

// 테스트 실행 전에 테스트 DB에 커밋된 마이그레이션을 적용한다 (생성은 하지 않는다).
export default function setup() {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl) throw new Error("TEST_DATABASE_URL is not set");
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
}
