import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/**
 * 초대 링크(/invite/...)용 HTML. 링크 미리보기를 만드는 크롤러(카카오톡 등)는 JS를 실행하지 않아
 * HTML의 메타 태그만 읽으므로, index.html을 복사해 미리보기 문구만 바꾼 invite.html을 만든다.
 * nginx가 /invite/ 경로에 이 파일을 내보낸다 (infra/nginx/snippets/app-locations.conf). 앱은 같다.
 */
function inviteHtml(): Plugin {
  const title = "가족 여행에 초대받았어요 · Tripin";
  const description =
    "Google 계정으로 로그인하면 가족이 만든 여행 일정을 함께 보고 고칠 수 있어요.";
  const replace = (html: string, pattern: RegExp, value: string) => {
    if (!pattern.test(html))
      throw new Error(`invite.html: index.html에서 ${pattern}를 찾지 못했어요`);
    return html.replace(pattern, value);
  };
  return {
    name: "travel:invite-html",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const index = bundle["index.html"];
      if (index?.type !== "asset") throw new Error("invite.html: index.html이 빌드 결과에 없어요");
      let html = String(index.source);
      html = replace(html, /(<meta property="og:title" content=")[^"]*/, `$1${title}`);
      html = replace(html, /(<meta property="og:description" content=")[^"]*/, `$1${description}`);
      html = replace(html, /(<meta name="description" content=")[^"]*/, `$1${description}`);
      // og:url이 루트를 가리키면 일부 크롤러는 루트의 미리보기를 쓴다. 초대 링크에서는 뺀다.
      html = replace(html, /\s*<meta property="og:url" content="[^"]*" \/>/, "");
      this.emitFile({ type: "asset", fileName: "invite.html", source: html });
    },
  };
}

export default defineConfig(({ mode }) => {
  // 루트 .env의 PORT(서버 포트)만 읽어 프록시 대상을 정한다. 이 값은 설정 파일에서만 쓰이고
  // 브라우저 번들에는 들어가지 않는다 (번들에 노출되는 건 VITE_ 접두사 변수뿐).
  const { PORT } = loadEnv(mode, repoRoot, ["PORT"]);
  const apiTarget = `http://127.0.0.1:${PORT || "3000"}`;

  return {
    plugins: [
      react(),
      tailwindcss(),
      inviteHtml(),
      // 서비스 워커: 앱 껍데기(html·js·css·svg)를 미리 받아 두어 오프라인에서도 앱이 뜨게 한다.
      // 데이터(/api)는 캐시하지 않는다. 오프라인이면 앱이 "네트워크 연결 필요" 화면을 띄운다.
      // 새 버전은 바로 적용하지 않고 앱이 "새 버전" 안내를 띄워 사용자가 새로고침한다 (registerType: prompt).
      VitePWA({
        registerType: "prompt",
        injectRegister: false, // 등록은 src/pwa.tsx에서 한다
        manifest: false, // public/manifest.webmanifest를 그대로 쓴다
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg}"],
          globIgnores: ["invite.html"], // 크롤러용. 앱 안에서는 index.html로 충분하다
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
