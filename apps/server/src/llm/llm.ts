import { z } from "zod";
import { createAnthropicAdapter } from "./anthropic.ts";
import { createOpenAiAdapter } from "./openai.ts";
import {
  type AdapterRequest,
  type AdapterResult,
  LlmError,
  type LlmObjectRequest,
  type LlmObjectResult,
  type LlmProvider,
  type LlmRequest,
  type LlmStreamEvent,
  type LlmTextResult,
  type ModelRef,
  type ProviderAdapter,
  providers,
} from "./types.ts";

const DEFAULT_MAX_OUTPUT_TOKENS = 8000;

/** 서버가 AI를 부르는 유일한 입구 */
export type Llm = {
  /** 글 생성 (출력 토큰 한도·거절은 stopReason으로 알린다) */
  generateText(req: LlmRequest): Promise<LlmTextResult>;
  /** 스키마에 맞는 JSON 생성. 거절·잘림·스키마 불일치는 LlmError로 던진다 */
  generateObject<S extends z.ZodObject>(
    req: LlmObjectRequest<S>,
  ): Promise<LlmObjectResult<z.output<S>>>;
  /** 글을 조각(text)으로 흘려 보내고 마지막에 done */
  streamText(req: LlmRequest): AsyncIterable<LlmStreamEvent>;
  /** 이 모델을 쓸 수 있는지 (제공자 키가 있는지) */
  supports(model: ModelRef): boolean;
};

export type LlmConfig = {
  /** 제공자별 API 키. 키가 없는 제공자의 모델을 부르면 not_configured */
  keys: Partial<Record<LlmProvider, string>>;
  /** 테스트용: 제공자 SDK가 쓸 fetch */
  fetch?: typeof fetch;
  /** 제공자 SDK의 재시도 횟수 (기본 SDK 기본값) */
  maxRetries?: number;
};

const modelRefPattern = new RegExp(`^(${providers.join("|")}):([A-Za-z0-9._-]+)$`);

/** "openai:gpt-5.4-mini" → 제공자와 모델 ID. 형식이 틀리면 null */
export function parseModelRef(ref: string): { provider: LlmProvider; model: string } | null {
  const m = modelRefPattern.exec(ref);
  return m ? { provider: m[1] as LlmProvider, model: m[2] as string } : null;
}

export function createLlm(config: LlmConfig): Llm {
  const adapters = new Map<LlmProvider, ProviderAdapter>();

  function adapterFor(provider: LlmProvider): ProviderAdapter {
    const cached = adapters.get(provider);
    if (cached) return cached;
    const apiKey = config.keys[provider];
    if (!apiKey) {
      throw new LlmError("not_configured", `${provider} API 키가 설정되지 않았어요`);
    }
    const options = { apiKey, fetch: config.fetch, maxRetries: config.maxRetries };
    const adapter =
      provider === "openai" ? createOpenAiAdapter(options) : createAnthropicAdapter(options);
    adapters.set(provider, adapter);
    return adapter;
  }

  function prepare(req: LlmRequest, json: AdapterRequest["json"]) {
    const parsed = parseModelRef(req.model);
    if (!parsed) {
      throw new LlmError("invalid_request", `모델은 "제공자:모델" 형식이어야 해요: ${req.model}`);
    }
    if (req.messages[0]?.role !== "user") {
      throw new LlmError("invalid_request", "첫 메시지는 user여야 해요");
    }
    const webSearch = req.webSearch
      ? { maxUses: typeof req.webSearch === "object" ? req.webSearch.maxUses : undefined }
      : null;
    const adapterReq: AdapterRequest = {
      model: parsed.model,
      system: req.system,
      messages: req.messages,
      maxOutputTokens: req.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      effort: req.effort,
      webSearch,
      json,
      signal: req.signal,
    };
    return { adapter: adapterFor(parsed.provider), adapterReq, provider: parsed.provider };
  }

  const withRef = (provider: LlmProvider, r: AdapterResult): LlmTextResult => ({
    ...r,
    model: `${provider}:${r.model}`,
  });

  return {
    supports(model) {
      const parsed = parseModelRef(model);
      return Boolean(parsed && config.keys[parsed.provider]);
    },

    async generateText(req) {
      const { adapter, adapterReq, provider } = prepare(req, null);
      return withRef(provider, await adapter.generate(adapterReq));
    },

    async generateObject(req) {
      const schema = jsonSchemaOf(req.schema);
      const name = req.schemaName ?? "output";
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(name)) {
        throw new LlmError("invalid_request", `schemaName 형식이 틀렸어요: ${name}`);
      }
      const { adapter, adapterReq, provider } = prepare(req, { name, schema });
      const r = withRef(provider, await adapter.generate(adapterReq));
      if (r.stopReason === "refusal") throw new LlmError("refused", "모델이 답을 거절했어요");
      if (r.stopReason === "max_tokens") {
        throw new LlmError("truncated", "출력 토큰 한도에 걸려 답이 잘렸어요 (maxOutputTokens)");
      }
      let json: unknown;
      try {
        json = JSON.parse(r.text);
      } catch (e) {
        throw new LlmError("invalid_output", "답이 JSON이 아니에요", { cause: e });
      }
      const parsed = req.schema.safeParse(json);
      if (!parsed.success) {
        throw new LlmError("invalid_output", `답이 스키마에 맞지 않아요: ${parsed.error.message}`, {
          cause: parsed.error,
        });
      }
      const { text: _text, stopReason: _stop, ...rest } = r;
      return { ...rest, object: parsed.data };
    },

    async *streamText(req) {
      const { adapter, adapterReq, provider } = prepare(req, null);
      for await (const ev of adapter.stream(adapterReq)) {
        yield ev.type === "done" ? { type: "done", result: withRef(provider, ev.result) } : ev;
      }
    },
  };
}

/**
 * zod 객체 스키마 → 제공자들이 공통으로 받는 JSON Schema.
 * 구조화 출력은 모든 필드가 required여야 해서 (OpenAI strict) .optional()을 막는다.
 */
export function jsonSchemaOf(schema: z.ZodObject): Record<string, unknown> {
  const { $schema: _, ...json } = z.toJSONSchema(schema, { io: "output" }) as Record<
    string,
    unknown
  >;
  const missing = optionalFields(json, "");
  if (missing.length) {
    throw new LlmError(
      "invalid_request",
      `구조화 출력 스키마에는 선택 필드를 쓸 수 없어요. .optional() 대신 .nullable()을 쓰세요: ${missing.join(", ")}`,
    );
  }
  return json;
}

function optionalFields(node: unknown, path: string): string[] {
  if (!node || typeof node !== "object") return [];
  const n = node as Record<string, unknown>;
  const out: string[] = [];
  if (n.properties && typeof n.properties === "object") {
    const required = new Set(Array.isArray(n.required) ? n.required : []);
    for (const [key, child] of Object.entries(n.properties)) {
      const p = path ? `${path}.${key}` : key;
      if (!required.has(key)) out.push(p);
      out.push(...optionalFields(child, p));
    }
  }
  for (const key of ["items", "anyOf", "oneOf", "allOf", "$defs"]) {
    const v = n[key];
    const children = Array.isArray(v)
      ? v
      : v && typeof v === "object" && key === "$defs"
        ? Object.values(v)
        : [v];
    for (const c of children) out.push(...optionalFields(c, path));
  }
  return out;
}
