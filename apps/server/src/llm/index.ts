// llm 모듈: 서버의 모든 AI 호출(채팅·생성 등)은 이 모듈로만 한다. 제공자 SDK(openai, @anthropic-ai/sdk)를
// 다른 곳에서 import하지 않는다 (Biome noRestrictedImports). 모델은 호출하는 쪽이 "제공자:모델"로
// 정한다 (공통 기본 모델은 없다). 옵션은 제공자와 상관없이 같은 이름·값을 쓰고 (types.ts),
// 제공자 값으로 바꾸는 일은 openai.ts, anthropic.ts가 한다.
import { env } from "../config/env.ts";
import { createLlm, type Llm } from "./llm.ts";

export { createLlm, jsonSchemaOf, type Llm, type LlmConfig, parseModelRef } from "./llm.ts";
export {
  type Citation,
  type Effort,
  LlmError,
  type LlmErrorCode,
  type LlmMessage,
  type LlmObjectRequest,
  type LlmObjectResult,
  type LlmProvider,
  type LlmRequest,
  type LlmStreamEvent,
  type LlmTextResult,
  type LlmUsage,
  type ModelRef,
  type StopReason,
} from "./types.ts";

/**
 * 환경변수의 API 키로 만든 인스턴스. 키가 하나도 없으면 null (AI 기능이 꺼진다).
 * 키가 없는 제공자의 모델을 부르면 not_configured — 미리 보려면 llm.supports(model).
 */
export const defaultLlm: Llm | null =
  env.OPENAI_API_KEY || env.ANTHROPIC_API_KEY
    ? createLlm({ keys: { openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY } })
    : null;
