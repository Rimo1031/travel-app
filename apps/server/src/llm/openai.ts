import OpenAI from "openai";
import type {
  Response,
  ResponseCreateParamsNonStreaming,
  ResponseCreateParamsStreaming,
} from "openai/resources/responses/responses";
import {
  type AdapterRequest,
  type AdapterResult,
  type AdapterStreamEvent,
  type Citation,
  LlmError,
  type ProviderAdapter,
  type StopReason,
} from "./types.ts";

/*
 * OpenAI Responses API 어댑터.
 * 공통 옵션 → OpenAI:
 * - system → instructions, messages → input
 * - maxOutputTokens → max_output_tokens (추론 토큰 포함)
 * - effort → reasoning.effort (low/medium/high 그대로)
 * - webSearch → tools: [{ type: "web_search" }] (maxUses는 OpenAI에 해당 옵션이 없어 무시)
 * - json → text.format: { type: "json_schema", strict: true }
 * 응답: status incomplete(max_output_tokens) → max_tokens, 거절(refusal 파트·content_filter) → refusal,
 *       url_citation 주석 → citations, 검색(action search)인 web_search_call 수 → usage.webSearches
 */

type Params = Omit<ResponseCreateParamsNonStreaming, "stream">;

function toParams(req: AdapterRequest): Params {
  return {
    model: req.model,
    ...(req.system ? { instructions: req.system } : {}),
    input: req.messages.map((m) => ({ role: m.role, content: m.content })),
    max_output_tokens: req.maxOutputTokens,
    ...(req.effort ? { reasoning: { effort: req.effort } } : {}),
    ...(req.webSearch ? { tools: [{ type: "web_search" as const }] } : {}),
    ...(req.json
      ? {
          text: {
            format: {
              type: "json_schema" as const,
              name: req.json.name,
              schema: req.json.schema,
              strict: true,
            },
          },
        }
      : {}),
    // 대화 기록은 우리 DB에 둔다
    store: false,
  };
}

function toResult(res: Response): AdapterResult {
  // output_text는 SDK가 스트리밍이 아닌 응답에만 채워 주므로 직접 모은다
  let text = "";
  const citations: Citation[] = [];
  let refused = false;
  let webSearches = 0;
  for (const item of res.output) {
    // 페이지 열기(open_page) 등은 빼고 검색만 센다 (Anthropic의 web_search_requests와 같은 뜻)
    if (item.type === "web_search_call" && item.action?.type === "search") webSearches += 1;
    if (item.type !== "message") continue;
    for (const part of item.content) {
      if (part.type === "refusal") refused = true;
      if (part.type !== "output_text") continue;
      text += part.text;
      for (const a of part.annotations) {
        if (a.type === "url_citation" && !citations.some((c) => c.url === a.url)) {
          citations.push({ url: a.url, title: a.title || null });
        }
      }
    }
  }
  const reason = res.incomplete_details?.reason;
  const stopReason: StopReason =
    refused || reason === "content_filter"
      ? "refusal"
      : reason === "max_output_tokens"
        ? "max_tokens"
        : "end";
  return {
    text,
    stopReason,
    citations,
    usage: {
      inputTokens: res.usage?.input_tokens ?? 0,
      outputTokens: res.usage?.output_tokens ?? 0,
      webSearches,
    },
    model: res.model,
  };
}

function wrapError(e: unknown): never {
  if (e instanceof LlmError) throw e;
  if (e instanceof OpenAI.APIError) {
    const code = e.status === 400 || e.status === 404 ? "invalid_request" : "provider_error";
    throw new LlmError(code, `OpenAI: ${e.message}`, { cause: e, status: e.status });
  }
  throw new LlmError("provider_error", `OpenAI: ${String(e)}`, { cause: e });
}

export function createOpenAiAdapter(options: {
  apiKey: string;
  fetch?: typeof fetch;
  maxRetries?: number;
}): ProviderAdapter {
  const client = new OpenAI({
    apiKey: options.apiKey,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
  });

  return {
    async generate(req) {
      try {
        const res = await client.responses.create(toParams(req), { signal: req.signal });
        if (res.status === "failed") {
          throw new LlmError("provider_error", `OpenAI: ${res.error?.message ?? "failed"}`);
        }
        return toResult(res);
      } catch (e) {
        wrapError(e);
      }
    },

    async *stream(req): AsyncGenerator<AdapterStreamEvent> {
      try {
        const params: ResponseCreateParamsStreaming = { ...toParams(req), stream: true };
        const events = await client.responses.create(params, { signal: req.signal });
        for await (const ev of events) {
          if (ev.type === "response.output_text.delta") {
            yield { type: "text", delta: ev.delta };
          } else if (ev.type === "response.completed" || ev.type === "response.incomplete") {
            yield { type: "done", result: toResult(ev.response) };
            return;
          } else if (ev.type === "response.failed") {
            throw new LlmError(
              "provider_error",
              `OpenAI: ${ev.response.error?.message ?? "failed"}`,
            );
          } else if (ev.type === "error") {
            throw new LlmError("provider_error", `OpenAI: ${ev.message}`);
          }
        }
        throw new LlmError("provider_error", "OpenAI: 스트림이 끝 이벤트 없이 닫혔어요");
      } catch (e) {
        wrapError(e);
      }
    },
  };
}
