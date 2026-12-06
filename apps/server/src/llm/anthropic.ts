import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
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
 * Anthropic Messages API 어댑터 (beta 엔드포인트: 거절 시 다른 모델로 넘기는 server-side fallback 때문).
 * 공통 옵션 → Anthropic:
 * - system → system, messages → messages
 * - maxOutputTokens → max_tokens (생각 토큰 포함)
 * - effort → output_config.effort (low/medium/high 그대로). thinking은 보내지 않는다 (최신 모델은 adaptive가 기본)
 * - webSearch → tools: [{ type: "web_search_20260318", max_uses }]
 * - json → output_config.format: { type: "json_schema" }
 * - 거절 대비 fallbacks: "default" (지원 모델만)
 * 응답: stop_reason end_turn → end, max_tokens → max_tokens, refusal → refusal,
 *       web_search_result_location 인용 → citations, usage.server_tool_use.web_search_requests → webSearches
 */

/** server-side fallback("default")을 받는 모델 */
const FALLBACK_MODELS = new Set([
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
]);
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

type Params = Omit<MessageCreateParamsNonStreaming, "stream">;

function toParams(req: AdapterRequest): Params {
  const outputConfig = {
    ...(req.effort ? { effort: req.effort } : {}),
    ...(req.json ? { format: { type: "json_schema" as const, schema: req.json.schema } } : {}),
  };
  const fallback = FALLBACK_MODELS.has(req.model);
  return {
    model: req.model,
    max_tokens: req.maxOutputTokens,
    ...(req.system ? { system: req.system } : {}),
    messages: req.messages.map((m) => ({ role: m.role, content: m.content })),
    ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
    ...(req.webSearch
      ? {
          tools: [
            {
              type: "web_search_20260318" as const,
              name: "web_search" as const,
              ...(req.webSearch.maxUses !== undefined ? { max_uses: req.webSearch.maxUses } : {}),
            },
          ],
        }
      : {}),
    ...(fallback ? { betas: [FALLBACK_BETA], fallbacks: "default" as const } : {}),
  };
}

function toResult(msg: BetaMessage): AdapterResult {
  let text = "";
  const citations: Citation[] = [];
  for (const block of msg.content) {
    if (block.type !== "text") continue;
    text += block.text;
    for (const c of block.citations ?? []) {
      if (c.type === "web_search_result_location" && !citations.some((x) => x.url === c.url)) {
        citations.push({ url: c.url, title: c.title });
      }
    }
  }
  const stopReason: StopReason =
    msg.stop_reason === "refusal"
      ? "refusal"
      : msg.stop_reason === "max_tokens" || msg.stop_reason === "model_context_window_exceeded"
        ? "max_tokens"
        : "end";
  return {
    text,
    stopReason,
    citations,
    usage: {
      inputTokens: msg.usage.input_tokens,
      outputTokens: msg.usage.output_tokens,
      webSearches: msg.usage.server_tool_use?.web_search_requests ?? 0,
    },
    model: msg.model,
  };
}

function wrapError(e: unknown): never {
  if (e instanceof LlmError) throw e;
  if (e instanceof Anthropic.APIError) {
    const code = e.status === 400 || e.status === 404 ? "invalid_request" : "provider_error";
    throw new LlmError(code, `Anthropic: ${e.message}`, { cause: e, status: e.status });
  }
  throw new LlmError("provider_error", `Anthropic: ${String(e)}`, { cause: e });
}

export function createAnthropicAdapter(options: {
  apiKey: string;
  fetch?: typeof fetch;
  maxRetries?: number;
}): ProviderAdapter {
  const client = new Anthropic({
    apiKey: options.apiKey,
    ...(options.fetch ? { fetch: options.fetch } : {}),
    ...(options.maxRetries !== undefined ? { maxRetries: options.maxRetries } : {}),
  });

  return {
    async generate(req) {
      try {
        // 웹 검색이 길어지면 서버가 pause_turn으로 멈춘다: 받은 내용을 그대로 붙여 이어 간다
        const params = toParams(req);
        let msg = await client.beta.messages.create(params, { signal: req.signal });
        for (let i = 0; msg.stop_reason === "pause_turn" && i < 5; i++) {
          msg = await client.beta.messages.create(
            {
              ...params,
              messages: [...params.messages, { role: "assistant", content: msg.content }],
            },
            { signal: req.signal },
          );
        }
        return toResult(msg);
      } catch (e) {
        wrapError(e);
      }
    },

    async *stream(req): AsyncGenerator<AdapterStreamEvent> {
      try {
        const stream = client.beta.messages.stream(toParams(req), { signal: req.signal });
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            yield { type: "text", delta: ev.delta.text };
          }
        }
        yield { type: "done", result: toResult(await stream.finalMessage()) };
      } catch (e) {
        wrapError(e);
      }
    },
  };
}
