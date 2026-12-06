import { z } from "zod";

/**
 * 서버 환경변수는 여기서만 읽고 검증한다. 다른 모듈은 process.env 대신 env를 import한다.
 * 비밀값(API 키, Cognito 설정 등)은 이 스키마에 추가한다. 웹 쪽 VITE_ 변수에 두지 않는다.
 */
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, "postgresql:// 형식의 연결 문자열이어야 합니다"),
    /**
     * 개발 전용 임시 로그인: 세션이 없으면 이 이메일의 사용자로 로그인된 것처럼 처리한다.
     * production에서는 설정할 수 없다.
     */
    DEV_AUTH_USER_EMAIL: z.email().optional(),
    /**
     * Google Maps Platform 키 (Places API (New), Weather API). 서버에서만 쓴다.
     * 없으면 장소는 글자로만 입력하고 날씨는 보이지 않는다.
     */
    GOOGLE_MAPS_API_KEY: z.string().min(1).optional(),
    /**
     * 지도 표시(Maps JavaScript API)용 브라우저 키. 브라우저에 내려가므로 서버 키와 따로 만들고
     * Google 콘솔에서 HTTP 리퍼러(앱 주소)와 Maps JavaScript API로만 제한한다. 로그인한 사람에게만 API로 준다.
     */
    GOOGLE_MAPS_BROWSER_KEY: z.string().min(1).optional(),
    /** Advanced Marker를 쓰는 지도 스타일 ID (Google 콘솔 > 지도 관리, JavaScript·벡터) */
    GOOGLE_MAPS_MAP_ID: z.string().min(1).optional(),
    /**
     * 브라우저가 보는 앱 주소. Google 로그인 콜백(…/api/auth/callback)과 초대 링크를 만들 때 쓴다.
     * 로컬은 Vite 개발 서버 주소.
     */
    PUBLIC_BASE_URL: z
      .url()
      .default("http://localhost:5173")
      .transform((u) => u.replace(/\/+$/, "")),
    /** Google OAuth 클라이언트 (웹 애플리케이션). 없으면 Google 로그인이 꺼진다. */
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
    /** 세션·로그인 쿠키 서명 키. 32자 이상 (openssl rand -base64 32) */
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET은 32자 이상이어야 합니다").optional(),
    /**
     * AI 제공자 API 키. 쓰는 제공자 것만 있으면 된다. 모델은 호출하는 쪽이 정한다 (src/llm 모듈).
     * 키가 하나도 없으면 AI 기능이 꺼진다.
     */
    OPENAI_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
  })
  .refine((e) => !(e.NODE_ENV === "production" && e.DEV_AUTH_USER_EMAIL), {
    message: "DEV_AUTH_USER_EMAIL은 production에서 쓸 수 없습니다 (개발 전용 임시 로그인)",
    path: ["DEV_AUTH_USER_EMAIL"],
  })
  .refine((e) => !e.GOOGLE_CLIENT_ID === !e.GOOGLE_CLIENT_SECRET, {
    message: "GOOGLE_CLIENT_ID와 GOOGLE_CLIENT_SECRET은 함께 설정해야 합니다",
    path: ["GOOGLE_CLIENT_SECRET"],
  })
  .refine((e) => !e.GOOGLE_CLIENT_ID || e.SESSION_SECRET, {
    message: "Google 로그인을 쓰려면 SESSION_SECRET이 필요합니다",
    path: ["SESSION_SECRET"],
  })
  .refine(
    (e) =>
      e.NODE_ENV !== "production" ||
      (e.GOOGLE_CLIENT_ID && e.SESSION_SECRET && e.PUBLIC_BASE_URL.startsWith("https://")),
    {
      message:
        "production에는 GOOGLE_CLIENT_ID/SECRET, SESSION_SECRET, https PUBLIC_BASE_URL이 필요합니다",
      path: ["GOOGLE_CLIENT_ID"],
    },
  );

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  // .env.example처럼 값을 비워 둔 변수(KEY=)는 설정하지 않은 것으로 본다
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ""));
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`환경변수 검증 실패:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const env = loadEnv();
