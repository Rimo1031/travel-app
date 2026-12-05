import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

const rootEnv = new URL("../../.env", import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL이 없습니다. .env.example을 참고해 루트 .env에 설정하세요.");
}

export default defineConfig({
  resolve: { conditions: ["@travel/source"] },
  ssr: { resolve: { conditions: ["@travel/source"] } },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    globalSetup: ["./test/global-setup.ts"],
    // 테스트는 실제 Postgres 테스트 DB에 붙는다. 같은 DB를 쓰므로 파일을 순차 실행한다.
    fileParallelism: false,
    env: { NODE_ENV: "test", DATABASE_URL: testDatabaseUrl, LOG_LEVEL: "silent" },
  },
});
