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
     * 개발 전용 임시 로그인: 이 이메일의 사용자로 로그인된 것처럼 처리한다 (Cognito 연동 전까지).
     * production에서는 설정할 수 없다.
     */
    DEV_AUTH_USER_EMAIL: z.email().optional(),
    /** OpenWeather API 키. 없으면 날씨 없이 동작한다. */
    OPENWEATHER_API_KEY: z.string().min(1).optional(),
  })
  .refine((e) => !(e.NODE_ENV === "production" && e.DEV_AUTH_USER_EMAIL), {
    message: "DEV_AUTH_USER_EMAIL은 production에서 쓸 수 없습니다 (개발 전용 임시 로그인)",
    path: ["DEV_AUTH_USER_EMAIL"],
  });

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`환경변수 검증 실패:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

export const env = loadEnv();
