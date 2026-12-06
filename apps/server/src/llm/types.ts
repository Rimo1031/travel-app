import type { z } from "zod";

/*
 * llm 모듈의 공통 타입. 호출하는 쪽은 어느 제공자(OpenAI, Anthropic …)를 쓰든 같은 이름·값으로 요청하고,
 * 제공자마다 다른 이름·값으로 바꾸는 일은 각 어댑터(openai.ts, anthropic.ts)가 한다.
 */

export const providers = ["openai", "anthropic"] as const;
export type LlmProvider = (typeof providers)[number];

/** "제공자:모델" (예: "openai:gpt-5.4-mini", "anthropic:claude-opus-5-5") */
export type ModelRef = `${LlmProvider}:${string}`;

/** 생각(추론)에 들이는 노력. 제공자의 effort/reasoning 값으로 바뀐다 */
export type Effort = "low" | "medium" | "high";

export type LlmMessage = { role: "user" | "assistant"; content: string };

/** 모든 호출에 공통인 옵션 */
export type LlmRequest = {
  /** 쓸 모델. 호출하는 쪽이 용도에 맞게 고른다 (공통 기본값은 없다) */
  model: ModelRef;
  /** 시스템 지시 */
  system?: string;
  /** 대화. 첫 메시지는 user */
  messages: LlmMessage[];
  /** 출력(추론 포함) 최대 토큰. 기본 8000 */
  maxOutputTokens?: number;
  /** 없으면 제공자 기본값 */
  effort?: Effort;
  /**
   * 웹 검색을 허용한다. maxUses는 한 번 호출에서의 최대 검색 횟수 (지원하는 제공자만: Anthropic).
   * 결과의 citations에 출처가 담긴다.
   */
  webSearch?: boolean | { maxUses?: number };
  signal?: AbortSignal;
};

/** JSON 출력 요청. 스키마의 모든 필드는 필수여야 한다 (선택 필드는 .optional() 대신 .nullable()) */
export type LlmObjectRequest<S extends z.ZodObject> = LlmRequest & {
  schema: S;
  /** 스키마 이름 (영문·숫자·_·-, 제공자에게 힌트로 간다). 기본 "output" */
  schemaName?: string;
};

/** 끝난 이유: 정상 종료 / 출력 토큰 한도 / 모델이 거절 */
export type StopReason = "end" | "max_tokens" | "refusal";

export type Citation = { url: string; title: string | null };

export type LlmUsage = { inputTokens: number; outputTokens: number; webSearches: number };

export type LlmTextResult = {
  text: string;
  stopReason: StopReason;
  citations: Citation[];
  usage: LlmUsage;
  /** 실제로 답한 모델 (제공자가 다른 모델로 넘겼으면 그 모델) */
  model: ModelRef;
};

export type LlmObjectResult<T> = Omit<LlmTextResult, "text" | "stopReason"> & { object: T };

export type LlmStreamEvent =
  | { type: "text"; delta: string }
  | { type: "done"; result: LlmTextResult };

export type LlmErrorCode =
  /** 그 모델 제공자의 API 키가 없다 */
  | "not_configured"
  /** 요청이 잘못됐다 (모델 이름 형식, 스키마 규칙 등) — 코드를 고쳐야 한다 */
  | "invalid_request"
  /** 모델이 답을 거절했다 */
  | "refused"
  /** 출력 토큰 한도에 걸려 JSON이 잘렸다 */
  | "truncated"
  /** JSON이 스키마에 맞지 않는다 */
  | "invalid_output"
  /** 제공자 API 오류 (요청 한도, 서버 오류, 네트워크 등) */
  | "provider_error";

export class LlmError extends Error {
  readonly code: LlmErrorCode;
  /** 제공자 HTTP 상태 (있으면) */
  readonly status: number | undefined;
  constructor(code: LlmErrorCode, message: string, options?: { cause?: unknown; status?: number }) {
    super(message, { cause: options?.cause });
    this.name = "LlmError";
    this.code = code;
    this.status = options?.status;
  }
}

/** 어댑터가 받는 요청: 공통 옵션을 정리한 값 */
export type AdapterRequest = {
  /** 제공자 쪽 모델 ID ("gpt-5.4-mini") */
  model: string;
  system: string | undefined;
  messages: LlmMessage[];
  maxOutputTokens: number;
  effort: Effort | undefined;
  webSearch: { maxUses: number | undefined } | null;
  /** JSON 출력: 이름과 JSON Schema (draft 2020-12, 모든 필드 필수, additionalProperties false) */
  json: { name: string; schema: Record<string, unknown> } | null;
  signal: AbortSignal | undefined;
};

/** 어댑터가 돌려주는 결과 (model은 제공자 쪽 모델 ID) */
export type AdapterResult = Omit<LlmTextResult, "model"> & { model: string };

export type AdapterStreamEvent =
  | { type: "text"; delta: string }
  | { type: "done"; result: AdapterResult };

/** 제공자 하나. 공통 요청을 그 제공자의 API로 바꿔 부르고, 응답을 공통 형태로 바꾼다 */
export type ProviderAdapter = {
  generate(req: AdapterRequest): Promise<AdapterResult>;
  stream(req: AdapterRequest): AsyncIterable<AdapterStreamEvent>;
};
