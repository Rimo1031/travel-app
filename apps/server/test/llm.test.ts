import { describe, expect, test } from "vitest";
import { z } from "zod";
import { createLlm, LlmError, type LlmStreamEvent } from "../src/llm/index.ts";

// 제공자 SDK에 가짜 fetch를 넣어, 공통 옵션이 각 제공자 요청으로 어떻게 바뀌는지와
// 제공자 응답이 공통 결과로 어떻게 바뀌는지를 본다. 실제 API는 부르지 않는다.

type Call = { url: string; headers: Headers; body: Record<string, unknown> };

function fakeFetch(respond: (call: Call) => Response) {
  const calls: Call[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call = {
      url: String(input instanceof Request ? input.url : input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
    };
    calls.push(call);
    return respond(call);
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

const sse = (events: Array<[string, unknown]>) =>
  new Response(
    events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(""),
    { headers: { "content-type": "text/event-stream" } },
  );

function openAiResponse(over: {
  text: string;
  status?: string;
  incomplete?: string;
  refusal?: boolean;
  annotations?: unknown[];
  webSearch?: boolean;
}) {
  return {
    id: "resp_1",
    object: "response",
    created_at: 0,
    model: "gpt-5.4-mini-2026-03-17",
    status: over.status ?? "completed",
    incomplete_details: over.incomplete ? { reason: over.incomplete } : null,
    error: null,
    output: [
      ...(over.webSearch
        ? [
            {
              type: "web_search_call",
              id: "ws_1",
              status: "completed",
              action: { type: "search", query: "q" },
            },
            {
              type: "web_search_call",
              id: "ws_2",
              status: "completed",
              action: { type: "open_page", url: "https://a.example" },
            },
          ]
        : []),
      {
        type: "message",
        id: "msg_1",
        role: "assistant",
        status: "completed",
        content: over.refusal
          ? [{ type: "refusal", refusal: "안 돼요" }]
          : [{ type: "output_text", text: over.text, annotations: over.annotations ?? [] }],
      },
    ],
    usage: {
      input_tokens: 12,
      output_tokens: 34,
      total_tokens: 46,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 10 },
    },
  };
}

function anthropicMessage(over: {
  text: string;
  stop?: string;
  model?: string;
  citations?: unknown[];
  searches?: number;
}) {
  return {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: over.model ?? "claude-opus-5-5",
    content: [{ type: "text", text: over.text, citations: over.citations ?? null }],
    stop_reason: over.stop ?? "end_turn",
    stop_sequence: null,
    usage: {
      input_tokens: 21,
      output_tokens: 43,
      server_tool_use: { web_search_requests: over.searches ?? 0, web_fetch_requests: 0 },
    },
  };
}

function llmWith(fetch: typeof globalThis.fetch) {
  return createLlm({
    keys: { openai: "sk-test", anthropic: "sk-ant-test" },
    fetch,
    maxRetries: 0,
  });
}

const OAI = "openai:gpt-5.4-mini" as const;

const placeSchema = z.object({
  description: z.string().nullable(),
  tags: z.array(z.string()),
});

describe("공통 옵션 → OpenAI (Responses API)", () => {
  test("글 생성: 옵션 이름·값을 OpenAI 것으로 바꾸고, 응답을 공통 결과로", async () => {
    const f = fakeFetch(() =>
      json(
        openAiResponse({
          text: "오사카의 대표 역이에요.",
          webSearch: true,
          annotations: [
            {
              type: "url_citation",
              url: "https://a.example",
              title: "A",
              start_index: 0,
              end_index: 1,
            },
            {
              type: "url_citation",
              url: "https://a.example",
              title: "A",
              start_index: 2,
              end_index: 3,
            },
          ],
        }),
      ),
    );
    const r = await llmWith(f.fetch).generateText({
      model: OAI,
      system: "한국어로 짧게",
      messages: [{ role: "user", content: "오사카역 소개" }],
      maxOutputTokens: 500,
      effort: "low",
      webSearch: { maxUses: 2 },
    });

    expect(f.calls[0]?.url).toBe("https://api.openai.com/v1/responses");
    expect(f.calls[0]?.body).toEqual({
      model: "gpt-5.4-mini",
      instructions: "한국어로 짧게",
      input: [{ role: "user", content: "오사카역 소개" }],
      max_output_tokens: 500,
      reasoning: { effort: "low" },
      tools: [{ type: "web_search" }],
      store: false,
    });
    expect(r).toEqual({
      text: "오사카의 대표 역이에요.",
      stopReason: "end",
      citations: [{ url: "https://a.example", title: "A" }],
      usage: { inputTokens: 12, outputTokens: 34, webSearches: 1 },
      model: "openai:gpt-5.4-mini-2026-03-17",
    });
  });

  test("옵션을 안 주면 보내지 않고, 출력 한도·거절은 stopReason으로", async () => {
    const f = fakeFetch(() =>
      json(openAiResponse({ text: "잘", status: "incomplete", incomplete: "max_output_tokens" })),
    );
    const llm = llmWith(f.fetch);
    const r = await llm.generateText({ model: OAI, messages: [{ role: "user", content: "안녕" }] });
    expect(f.calls[0]?.body).toEqual({
      model: "gpt-5.4-mini",
      input: [{ role: "user", content: "안녕" }],
      max_output_tokens: 8000,
      store: false,
    });
    expect(r.stopReason).toBe("max_tokens");

    const g = fakeFetch(() => json(openAiResponse({ text: "", refusal: true })));
    const refused = await llmWith(g.fetch).generateText({
      model: OAI,
      messages: [{ role: "user", content: "x" }],
    });
    expect(refused.stopReason).toBe("refusal");
  });

  test("JSON 생성: json_schema(strict)로 보내고 스키마로 검증한 값을 준다", async () => {
    const f = fakeFetch(() =>
      json(openAiResponse({ text: JSON.stringify({ description: "역", tags: ["교통"] }) })),
    );
    const r = await llmWith(f.fetch).generateObject({
      model: OAI,
      messages: [{ role: "user", content: "x" }],
      schema: placeSchema,
      schemaName: "place",
    });
    expect(f.calls[0]?.body.text).toEqual({
      format: {
        type: "json_schema",
        name: "place",
        strict: true,
        schema: {
          type: "object",
          properties: {
            description: { type: ["string", "null"] },
            tags: { type: "array", items: { type: "string" } },
          },
          required: ["description", "tags"],
          additionalProperties: false,
        },
      },
    });
    expect(r.object).toEqual({ description: "역", tags: ["교통"] });
    expect(r).not.toHaveProperty("text");
  });

  test("스트리밍: 조각을 흘리고 마지막에 공통 결과", async () => {
    const final = openAiResponse({ text: "안녕하세요" });
    const f = fakeFetch(() =>
      sse([
        [
          "response.output_text.delta",
          {
            type: "response.output_text.delta",
            delta: "안녕",
            item_id: "m",
            output_index: 0,
            content_index: 0,
            sequence_number: 1,
          },
        ],
        [
          "response.output_text.delta",
          {
            type: "response.output_text.delta",
            delta: "하세요",
            item_id: "m",
            output_index: 0,
            content_index: 0,
            sequence_number: 2,
          },
        ],
        ["response.completed", { type: "response.completed", response: final, sequence_number: 3 }],
      ]),
    );
    const events: LlmStreamEvent[] = [];
    for await (const ev of llmWith(f.fetch).streamText({
      model: OAI,
      messages: [{ role: "user", content: "x" }],
    })) {
      events.push(ev);
    }
    expect(f.calls[0]?.body.stream).toBe(true);
    expect(events.slice(0, 2)).toEqual([
      { type: "text", delta: "안녕" },
      { type: "text", delta: "하세요" },
    ]);
    expect(events[2]).toMatchObject({
      type: "done",
      result: { text: "안녕하세요", stopReason: "end", model: "openai:gpt-5.4-mini-2026-03-17" },
    });
  });
});

describe("공통 옵션 → Anthropic (Messages API)", () => {
  test("같은 옵션이 Anthropic 이름·값으로 바뀐다 (최신 모델은 거절 대비 fallback)", async () => {
    const f = fakeFetch(() =>
      json(
        anthropicMessage({
          text: "오사카의 대표 역이에요.",
          searches: 2,
          citations: [
            {
              type: "web_search_result_location",
              url: "https://b.example",
              title: "B",
              cited_text: "…",
              encrypted_index: "x",
            },
          ],
        }),
      ),
    );
    const r = await llmWith(f.fetch).generateText({
      model: "anthropic:claude-opus-5-5",
      system: "한국어로 짧게",
      messages: [{ role: "user", content: "오사카역 소개" }],
      maxOutputTokens: 500,
      effort: "low",
      webSearch: { maxUses: 2 },
    });

    expect(f.calls[0]?.url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
    expect(f.calls[0]?.headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(f.calls[0]?.body).toEqual({
      model: "claude-opus-5-5",
      max_tokens: 500,
      system: "한국어로 짧게",
      messages: [{ role: "user", content: "오사카역 소개" }],
      output_config: { effort: "low" },
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2 }],
      fallbacks: "default",
    });
    expect(r).toEqual({
      text: "오사카의 대표 역이에요.",
      stopReason: "end",
      citations: [{ url: "https://b.example", title: "B" }],
      usage: { inputTokens: 21, outputTokens: 43, webSearches: 2 },
      model: "anthropic:claude-opus-5-5",
    });
  });

  test("fallback을 못 받는 모델에는 보내지 않는다. refusal·max_tokens를 공통 값으로", async () => {
    const f = fakeFetch(() =>
      json(anthropicMessage({ text: "", stop: "refusal", model: "claude-haiku-5-5" })),
    );
    const r = await llmWith(f.fetch).generateText({
      model: "anthropic:claude-haiku-5-5",
      messages: [{ role: "user", content: "x" }],
    });
    expect(f.calls[0]?.headers.get("anthropic-beta")).toBeNull();
    expect(f.calls[0]?.body).toEqual({
      model: "claude-haiku-5-5",
      max_tokens: 8000,
      messages: [{ role: "user", content: "x" }],
    });
    expect(r.stopReason).toBe("refusal");
  });

  test("JSON 생성: output_config.format으로 같은 스키마를 보낸다", async () => {
    const f = fakeFetch(() =>
      json(anthropicMessage({ text: JSON.stringify({ description: null, tags: [] }) })),
    );
    const r = await llmWith(f.fetch).generateObject({
      model: "anthropic:claude-opus-5-5",
      messages: [{ role: "user", content: "x" }],
      schema: placeSchema,
      effort: "medium",
    });
    expect(f.calls[0]?.body.output_config).toEqual({
      effort: "medium",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: {
            description: { type: ["string", "null"] },
            tags: { type: "array", items: { type: "string" } },
          },
          required: ["description", "tags"],
          additionalProperties: false,
        },
      },
    });
    expect(r.object).toEqual({ description: null, tags: [] });
  });

  test("스트리밍", async () => {
    const f = fakeFetch(() =>
      sse([
        [
          "message_start",
          {
            type: "message_start",
            message: { ...anthropicMessage({ text: "" }), content: [], stop_reason: null },
          },
        ],
        [
          "content_block_start",
          {
            type: "content_block_start",
            index: 0,
            content_block: { type: "text", text: "", citations: null },
          },
        ],
        [
          "content_block_delta",
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "안녕" } },
        ],
        [
          "content_block_delta",
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "하세요" } },
        ],
        ["content_block_stop", { type: "content_block_stop", index: 0 }],
        [
          "message_delta",
          {
            type: "message_delta",
            delta: { stop_reason: "end_turn", stop_sequence: null },
            usage: { output_tokens: 5 },
          },
        ],
        ["message_stop", { type: "message_stop" }],
      ]),
    );
    const events: LlmStreamEvent[] = [];
    for await (const ev of llmWith(f.fetch).streamText({
      model: "anthropic:claude-opus-5-5",
      messages: [{ role: "user", content: "x" }],
    })) {
      events.push(ev);
    }
    expect(f.calls[0]?.body.stream).toBe(true);
    expect(events.filter((e) => e.type === "text").map((e) => e.delta)).toEqual(["안녕", "하세요"]);
    expect(events.at(-1)).toMatchObject({
      type: "done",
      result: { text: "안녕하세요", stopReason: "end", model: "anthropic:claude-opus-5-5" },
    });
  });
});

describe("공통 규칙과 오류", () => {
  const user = [{ role: "user" as const, content: "x" }];

  async function codeOf(p: Promise<unknown>) {
    try {
      await p;
    } catch (e) {
      return e instanceof LlmError ? e.code : `not LlmError: ${String(e)}`;
    }
    return "no error";
  }

  test("그 제공자 키가 없거나 모델 형식이 틀리면 부르기 전에 실패", async () => {
    const f = fakeFetch(() => json({}));
    const onlyOpenAi = createLlm({ keys: { openai: "sk" }, fetch: f.fetch });
    expect(
      await codeOf(onlyOpenAi.generateText({ model: "anthropic:claude-opus-5-5", messages: user })),
    ).toBe("not_configured");
    expect(
      await codeOf(onlyOpenAi.generateText({ model: "gpt-5" as "openai:x", messages: user })),
    ).toBe("invalid_request");
    expect(
      await codeOf(
        onlyOpenAi.generateText({
          model: "openai:gpt-5",
          messages: [{ role: "assistant", content: "x" }],
        }),
      ),
    ).toBe("invalid_request");
    expect(onlyOpenAi.supports("openai:gpt-5")).toBe(true);
    expect(onlyOpenAi.supports("anthropic:claude-opus-5-5")).toBe(false);
    expect(f.calls).toHaveLength(0);
  });

  test("구조화 출력 스키마의 .optional()은 막는다 (.nullable()을 쓴다)", async () => {
    const f = fakeFetch(() => json({}));
    const code = await codeOf(
      llmWith(f.fetch).generateObject({
        model: OAI,
        messages: user,
        schema: z.object({ a: z.string(), b: z.object({ c: z.string().optional() }) }),
      }),
    );
    expect(code).toBe("invalid_request");
    expect(f.calls).toHaveLength(0);
  });

  test("JSON이 잘리거나·거절되거나·스키마와 다르면 LlmError", async () => {
    const cases: Array<[unknown, string]> = [
      [
        openAiResponse({ text: '{"desc', status: "incomplete", incomplete: "max_output_tokens" }),
        "truncated",
      ],
      [openAiResponse({ text: "", refusal: true }), "refused"],
      [openAiResponse({ text: "그냥 글" }), "invalid_output"],
      [openAiResponse({ text: JSON.stringify({ description: 1, tags: [] }) }), "invalid_output"],
    ];
    for (const [body, expected] of cases) {
      const f = fakeFetch(() => json(body));
      expect(
        await codeOf(
          llmWith(f.fetch).generateObject({ model: OAI, messages: user, schema: placeSchema }),
        ),
      ).toBe(expected);
    }
  });

  test("제공자 HTTP 오류는 provider_error(상태 포함), 400은 invalid_request", async () => {
    for (const [status, expected] of [
      [429, "provider_error"],
      [400, "invalid_request"],
    ] as const) {
      const f = fakeFetch(
        () =>
          new Response(JSON.stringify({ error: { message: "boom", type: "x" } }), {
            status,
            headers: { "content-type": "application/json" },
          }),
      );
      try {
        await llmWith(f.fetch).generateText({ model: OAI, messages: user });
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(LlmError);
        expect((e as LlmError).code).toBe(expected);
        expect((e as LlmError).status).toBe(status);
      }
    }
  });
});
