import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  // 루트 .env의 PORT(서버 포트)만 읽어 프록시 대상을 정한다. 이 값은 설정 파일에서만 쓰이고
  // 브라우저 번들에는 들어가지 않는다 (번들에 노출되는 건 VITE_ 접두사 변수뿐).
  const { PORT } = loadEnv(mode, repoRoot, ["PORT"]);
  const apiTarget = `http://127.0.0.1:${PORT || "3000"}`;

  return {
    plugins: [
      react(),
      tailwindcss(),
      // 서비스 워커: 앱 껍데기(html·js·css·svg)를 미리 받아 두어 오프라인에서도 앱이 뜨게 한다.
      // 데이터(/api)는 캐시하지 않는다. 오프라인이면 앱이 "네트워크 연결 필요" 화면을 띄운다.
      // 새 버전은 바로 적용하지 않고 앱이 "새 버전" 안내를 띄워 사용자가 새로고침한다 (registerType: prompt).
      VitePWA({
        registerType: "prompt",
        injectRegister: false, // 등록은 src/pwa.tsx에서 한다
        manifest: false, // public/manifest.webmanifest를 그대로 쓴다
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg}"],
          navigateFallback: "/index.html",
          // 서버가 응답하는 경로는 SPA로 가로채지 않는다 (로그인 콜백 등).
          navigateFallbackDenylist: [/^\/api\//, /^\/mcp(\/|$)/, /^\/\.well-known\//],
          runtimeCaching: [
            {
              // 글꼴 조각(Pretendard dynamic subset)은 100개가 넘어 미리 받지 않고, 쓰일 때 캐시한다.
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin &&
                url.pathname.startsWith("/assets/") &&
                url.pathname.endsWith(".woff2"),
              handler: "CacheFirst",
              options: {
                cacheName: "fonts",
                expiration: { maxEntries: 200 },
              },
            },
          ],
        },
      }),
    ],
    resolve: { conditions: ["@travel/source"] },
    server: {
      port: 5173,
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
      },
    },
  };
});
