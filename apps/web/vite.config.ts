import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  // 루트 .env의 PORT(서버 포트)만 읽어 프록시 대상을 정한다. 이 값은 설정 파일에서만 쓰이고
  // 브라우저 번들에는 들어가지 않는다 (번들에 노출되는 건 VITE_ 접두사 변수뿐).
  const { PORT } = loadEnv(mode, repoRoot, ["PORT"]);
  const apiTarget = `http://127.0.0.1:${PORT || "3000"}`;

  return {
    plugins: [react(), tailwindcss()],
    resolve: { conditions: ["@travel/source"] },
    server: {
      port: 5173,
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
