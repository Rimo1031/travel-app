import type { TripInput } from "@travel/shared";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { type FamilyScope, loadScope } from "../src/auth/index.ts";
import { createDaySummarizer, DAY_SUMMARY_MODEL } from "../src/day-summaries/index.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import type { Llm, LlmObjectRequest } from "../src/llm/index.ts";
import { createItem, createTrip, updateItem } from "../src/trips/index.ts";

// AI는 가짜(Llm 인터페이스), 일정·요약 저장은 실제 테스트 DB.

type Reply = { summary: string | null } | Error;

function fakeLlm(reply: () => Reply | Promise<Reply>) {
  const calls: Array<LlmObjectRequest<never>> = [];
  const llm: Llm = {
    supports: () => true,
    generateText: async () => {
      throw new Error("not used");
    },
    streamText: () => {
      throw new Error("not used");
    },
    generateObject: (async (req: LlmObjectRequest<never>) => {
      calls.push(req);
      const r = await reply();
      if (r instanceof Error) throw r;
      return {
        object: r,
        citations: [],
        usage: { inputTokens: 1, outputTokens: 1, webSearches: 0 },
        model: "openai:gpt-6-luna",
      };
    }) as Llm["generateObject"],
  };
  return { llm, calls };
}

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});
afterAll(async () => {
  await disconnectDb();
});

async function makeScope(name: string): Promise<FamilyScope> {
  const family = await prisma.family.create({ data: { name } });
  const user = await prisma.appUser.create({
    data: { familyId: family.id, googleSub: name, email: `${name}@example.com`, displayName: name },
  });
  const scope = await loadScope(user.id);
  if (!scope) throw new Error("scope not loaded");
  return scope;
}

const kobe: TripInput = {
  name: "고베 가족여행",
  startDate: "2027-03-01",
  endDate: "2027-03-03",
  destinationName: "고베",
  timeZone: "Asia/Tokyo",
};

async function seedDay(scope: FamilyScope) {
  const trip = await createTrip(scope, kobe);
  const shrine = await createItem(scope, trip.id, {
    date: "2027-03-02",
    title: "이쿠타 신사",
    category: "sight",
    memo: "오전 9시 출발",
  });
  const lunch = await createItem(scope, trip.id, {
    date: "2027-03-02",
    title: "스테이크 점심",
    category: "meal",
    memo: "12시 예약",
  });
  return { trip, shrine, lunch };
}

const SUMMARY =
  "이쿠타 신사에서 하루를 시작해 12시 예약한 스테이크 점심으로 이어지는 여유로운 날이에요.";

describe("하루 일정 AI 요약", () => {
  test("처음엔 만들어 저장하고, 일정이 그대로면 저장된 요약을 준다", async () => {
    const scope = await makeScope("kim");
    const { trip } = await seedDay(scope);
    const f = fakeLlm(() => ({ summary: SUMMARY }));
    const s = createDaySummarizer({ llm: f.llm });

    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: SUMMARY });
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: SUMMARY });
    // 서버를 다시 띄워도 (새 인스턴스) DB에 있는 것을 쓴다
    expect(
      await createDaySummarizer({ llm: f.llm }).summarize(scope, trip.id, "2027-03-02"),
    ).toEqual({ summary: SUMMARY });
    expect(f.calls).toHaveLength(1);

    expect(f.calls[0]).toMatchObject({ model: DAY_SUMMARY_MODEL, effort: "low" });
    expect(f.calls[0]?.webSearch).toBeUndefined();
    // 관광 일정만 넘긴다 (식사인 스테이크 점심은 빠진다)
    expect(f.calls[0]?.messages[0]?.content).toBe(
      [
        "여행: 고베 가족여행 (고베)",
        "2일차 (2027-03-02)",
        "관광 일정 (순서대로):",
        "1. 이쿠타 신사 / 메모: 오전 9시 출발",
      ].join("\n"),
    );
  });

  test("관광 일정이 바뀌면 다시 만든다 (방문함 체크나 관광이 아닌 일정 변경은 그대로)", async () => {
    const scope = await makeScope("kim");
    const { trip, shrine, lunch } = await seedDay(scope);
    let n = 0;
    const f = fakeLlm(() => ({ summary: `${SUMMARY} (${++n})` }));
    const s = createDaySummarizer({ llm: f.llm });

    await s.summarize(scope, trip.id, "2027-03-02");
    await prisma.tripItem.update({ where: { id: shrine?.id }, data: { visitedAt: new Date() } });
    await updateItem(scope, lunch?.id ?? "", { memo: "1시로 변경" });
    await createItem(scope, trip.id, { date: "2027-03-02", title: "호텔", category: "stay" });
    await s.summarize(scope, trip.id, "2027-03-02");
    expect(f.calls).toHaveLength(1);

    await updateItem(scope, shrine?.id ?? "", { memo: "오전 10시 출발" });
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: `${SUMMARY} (2)` });
    expect(f.calls).toHaveLength(2);
  });

  test("관광 일정이 없는 날은 AI를 부르지 않고 null", async () => {
    const scope = await makeScope("kim");
    const { trip } = await seedDay(scope);
    await createItem(scope, trip.id, { date: "2027-03-03", title: "공항", category: "transport" });
    await createItem(scope, trip.id, { date: "2027-03-03", title: "우동", category: "meal" });
    const f = fakeLlm(() => ({ summary: SUMMARY }));
    const s = createDaySummarizer({ llm: f.llm });
    expect(await s.summarize(scope, trip.id, "2027-03-03")).toEqual({ summary: null });
    expect(await s.summarize(scope, trip.id, "2027-03-01")).toEqual({ summary: null });
    expect(f.calls).toHaveLength(0);
  });

  test("다른 가족의 여행이면 null(404), AI도 부르지 않는다", async () => {
    const kim = await makeScope("kim");
    const lee = await makeScope("lee");
    const { trip } = await seedDay(kim);
    const f = fakeLlm(() => ({ summary: SUMMARY }));
    const s = createDaySummarizer({ llm: f.llm });
    await s.summarize(kim, trip.id, "2027-03-02");
    expect(await s.summarize(lee, trip.id, "2027-03-02")).toBeNull();
    expect(f.calls).toHaveLength(1);
  });

  test("같은 날을 동시에 열어도 한 번만 만든다", async () => {
    const scope = await makeScope("kim");
    const { trip } = await seedDay(scope);
    const f = fakeLlm(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return { summary: SUMMARY };
    });
    const s = createDaySummarizer({ llm: f.llm });
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => s.summarize(scope, trip.id, "2027-03-02")),
    );
    expect(results.every((r) => r?.summary === SUMMARY)).toBe(true);
    expect(f.calls).toHaveLength(1);
  });

  test("다른 가족이 같은 때에 요청해도 남의 결과를 받지 않는다", async () => {
    const kim = await makeScope("kim");
    const lee = await makeScope("lee");
    const { trip } = await seedDay(kim);
    const f = fakeLlm(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return { summary: SUMMARY };
    });
    const s = createDaySummarizer({ llm: f.llm });
    const [mine, theirs] = await Promise.all([
      s.summarize(kim, trip.id, "2027-03-02"),
      s.summarize(lee, trip.id, "2027-03-02"),
    ]);
    expect(mine).toEqual({ summary: SUMMARY });
    expect(theirs).toBeNull();
  });

  test("실패하거나 한국어가 아니면 저장하지 않고, 10분 동안 다시 시도하지 않는다", async () => {
    const scope = await makeScope("kim");
    const { trip } = await seedDay(scope);
    let now = 0;
    let reply: Reply = new Error("rate limited");
    const f = fakeLlm(() => reply);
    const s = createDaySummarizer({ llm: f.llm, now: () => now });

    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: null });
    now += 5 * 60 * 1000;
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: null });
    expect(f.calls).toHaveLength(1);

    now += 6 * 60 * 1000;
    reply = { summary: "A relaxed day starting at Ikuta Shrine." };
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: null });
    expect(await prisma.daySummary.count()).toBe(0);

    now += 11 * 60 * 1000;
    reply = { summary: SUMMARY };
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: SUMMARY });
  });

  test("지난 날(여행지 시간대 기준)은 일정이 바뀌어도 다시 만들지 않는다", async () => {
    const scope = await makeScope("kim");
    const { trip, shrine } = await seedDay(scope);
    // 고베(UTC+9) 3월 2일 23:30
    let now = Date.parse("2027-03-02T14:30:00Z");
    const f = fakeLlm(() => ({ summary: SUMMARY }));
    const s = createDaySummarizer({ llm: f.llm, now: () => now });
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: SUMMARY });

    // 고베 3월 3일 00:30: 3월 2일은 지난 날
    now = Date.parse("2027-03-02T15:30:00Z");
    await updateItem(scope, shrine?.id ?? "", { memo: "오전 10시 출발" });
    expect(await s.summarize(scope, trip.id, "2027-03-02")).toEqual({ summary: SUMMARY });
    // 저장된 요약이 없는 지난 날도 만들지 않는다
    await createItem(scope, trip.id, { date: "2027-03-01", title: "기타노", category: "sight" });
    expect(await s.summarize(scope, trip.id, "2027-03-01")).toEqual({ summary: null });
    expect(f.calls).toHaveLength(1);

    // 오늘은 바뀌면 다시 만든다
    await createItem(scope, trip.id, {
      date: "2027-03-03",
      title: "메리켄 파크",
      category: "sight",
    });
    expect(await s.summarize(scope, trip.id, "2027-03-03")).toEqual({ summary: SUMMARY });
    expect(f.calls).toHaveLength(2);
  });
});

describe("하루 요약 API", () => {
  const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
    (req.headers["x-test-user"] as string | undefined) ?? null;

  test("요약을 주고, 다른 가족이면 404, 요약 기능이 꺼져 있으면 null", async () => {
    const f = fakeLlm(() => ({ summary: SUMMARY }));
    const on = buildApp(
      {},
      {
        resolveUserId,
        daySummarizer: createDaySummarizer({ llm: f.llm }),
        weather: null,
        places: null,
        google: null,
      },
    );
    const off = buildApp({}, { resolveUserId, weather: null, places: null, google: null });
    try {
      const kim = await makeScope("kim");
      const lee = await makeScope("lee");
      const { trip } = await seedDay(kim);
      const url = `/api/trips/${trip.id}/days/2027-03-02/summary`;

      const r = await on.inject({ url, headers: { "x-test-user": kim.userId } });
      expect(r.json()).toEqual({ summary: SUMMARY });
      expect((await on.inject({ url, headers: { "x-test-user": lee.userId } })).statusCode).toBe(
        404,
      );
      expect((await on.inject({ url })).statusCode).toBe(401);
      expect(
        (
          await on.inject({
            url: `/api/trips/${trip.id}/days/not-a-date/summary`,
            headers: { "x-test-user": kim.userId },
          })
        ).statusCode,
      ).toBe(400);

      expect((await off.inject({ url, headers: { "x-test-user": kim.userId } })).json()).toEqual({
        summary: null,
      });
      expect((await off.inject({ url, headers: { "x-test-user": lee.userId } })).statusCode).toBe(
        404,
      );
    } finally {
      await Promise.all([on.close(), off.close()]);
    }
  });
});
