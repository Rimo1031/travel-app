import type { TripItem } from "@travel/shared";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { disconnectDb, prisma } from "../src/db/index.ts";
import type { Llm, LlmObjectRequest } from "../src/llm/index.ts";
import {
  clean,
  createPlaceDescriber,
  isKorean,
  PLACE_DESCRIPTION_MODEL,
  type PlaceDescriber,
} from "../src/place-descriptions/index.ts";

// AI는 가짜(Llm 인터페이스), 저장은 실제 테스트 DB.

type Reply = { description: string | null } | Error;

function fakeLlm(reply: (req: LlmObjectRequest<never>) => Reply | Promise<Reply>) {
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
      const r = await reply(req);
      if (r instanceof Error) throw r;
      return {
        object: r,
        citations: [],
        usage: { inputTokens: 1, outputTokens: 1, webSearches: 1 },
        model: "openai:gpt-6-luna-test",
      };
    }) as Llm["generateObject"],
  };
  return { llm, calls };
}

let seq = 0;
function item(over: Partial<TripItem>): TripItem {
  seq += 1;
  return {
    id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
    tripId: "trip123456",
    date: "2027-03-01",
    position: 0,
    title: "이치란 라멘",
    category: "meal",
    placeName: "이치란 도톤보리점",
    address: "일본 오사카 주오구 도톤보리",
    placeLat: null,
    placeLng: null,
    mapUrl: null,
    placeId: "ChIJ-test-ichiran",
    placeDescription: null,
    memo: null,
    visitedAt: null,
    updatedAt: "2027-01-01T00:00:00.000Z",
    ...over,
  };
}

const descriptionOf = async (placeId: string) =>
  (await prisma.placeDescription.findUnique({ where: { placeId } }))?.description ?? null;

beforeEach(async () => {
  await prisma.placeDescription.deleteMany({ where: { placeId: { startsWith: "ChIJ-test-" } } });
});
afterAll(async () => {
  await prisma.placeDescription.deleteMany({ where: { placeId: { startsWith: "ChIJ-test-" } } });
  await disconnectDb();
});

describe("장소 설명 생성", () => {
  test("식사 장소: gpt-6-luna + 웹 검색으로 만들어 저장한다", async () => {
    const f = fakeLlm(() => ({
      description: "돈코츠 라멘 체인으로 1인 칸막이 좌석이 특징이에요.",
    }));
    await createPlaceDescriber({ llm: f.llm }).describe([item({})]);

    expect(await descriptionOf("ChIJ-test-ichiran")).toBe(
      "돈코츠 라멘 체인으로 1인 칸막이 좌석이 특징이에요.",
    );
    expect(f.calls).toHaveLength(1);
    expect(PLACE_DESCRIPTION_MODEL).toBe("openai:gpt-6-luna");
    expect(f.calls[0]).toMatchObject({
      model: "openai:gpt-6-luna",
      webSearch: { maxUses: 3 },
      messages: [
        {
          role: "user",
          content:
            "장소 이름: 이치란 도톤보리점\n주소: 일본 오사카 주오구 도톤보리\n분류: 식사\n이 장소를 한국어로 소개해 줘.",
        },
      ],
    });
  });

  test("관광 장소도 만들고, 이동·숙소·기타·장소 ID 없음은 건너뛴다", async () => {
    const f = fakeLlm(() => ({ description: "설명" }));
    await createPlaceDescriber({ llm: f.llm }).describe([
      item({ category: "sight", placeId: "ChIJ-test-castle", placeName: "오사카성" }),
      item({ category: "transport", placeId: "ChIJ-test-station" }),
      item({ category: "stay", placeId: "ChIJ-test-stay" }),
      item({ category: null, placeId: "ChIJ-test-other" }),
      item({ category: "meal", placeId: null }),
    ]);
    expect(f.calls.map((c) => c.messages[0]?.content)).toEqual([
      "장소 이름: 오사카성\n주소: 일본 오사카 주오구 도톤보리\n분류: 관광\n이 장소를 한국어로 소개해 줘.",
    ]);
    expect(await descriptionOf("ChIJ-test-castle")).toBe("설명");
    expect(await descriptionOf("ChIJ-test-station")).toBeNull();
  });

  test("카페·쇼핑·체험 장소도 분류를 넣어 만든다", async () => {
    const f = fakeLlm(() => ({ description: "설명" }));
    await createPlaceDescriber({ llm: f.llm }).describe([
      item({ category: "cafe", placeId: "ChIJ-test-cafe", placeName: "카페" }),
      item({ category: "shopping", placeId: "ChIJ-test-market", placeName: "시장" }),
      item({ category: "activity", placeId: "ChIJ-test-park", placeName: "테마파크" }),
    ]);
    // 동시에 만들어 호출 순서는 정해지지 않는다
    expect(f.calls.map((c) => c.messages[0]?.content).sort()).toEqual([
      "장소 이름: 시장\n주소: 일본 오사카 주오구 도톤보리\n분류: 쇼핑\n이 장소를 한국어로 소개해 줘.",
      "장소 이름: 카페\n주소: 일본 오사카 주오구 도톤보리\n분류: 카페·간식\n이 장소를 한국어로 소개해 줘.",
      "장소 이름: 테마파크\n주소: 일본 오사카 주오구 도톤보리\n분류: 체험\n이 장소를 한국어로 소개해 줘.",
    ]);
    expect(await descriptionOf("ChIJ-test-market")).toBe("설명");
  });

  test("장소 ID로 중복을 막는다: 이미 있거나, 같은 목록·동시 요청에 같은 장소가 있으면 한 번만", async () => {
    const f = fakeLlm(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return { description: "한 번만" };
    });
    const d = createPlaceDescriber({ llm: f.llm });
    await Promise.all([
      d.describe([item({}), item({ title: "또 이치란" })]),
      d.describe([item({})]),
    ]);
    expect(f.calls).toHaveLength(1);

    // 이미 설명이 있는 장소 (응답에 붙어 왔거나 DB에 있거나)
    await d.describe([item({ placeDescription: "있음" })]);
    await d.describe([item({})]);
    await createPlaceDescriber({ llm: f.llm }).describe([item({})]);
    expect(f.calls).toHaveLength(1);
  });

  test("만드는 사이에 사람이 쓴 설명은 덮지 않는다", async () => {
    const f = fakeLlm(async () => {
      await prisma.placeDescription.create({
        data: { placeId: "ChIJ-test-ichiran", description: "가족이 쓴 설명" },
      });
      return { description: "AI 설명" };
    });
    await createPlaceDescriber({ llm: f.llm }).describe([item({})]);
    expect(await descriptionOf("ChIJ-test-ichiran")).toBe("가족이 쓴 설명");
  });

  test("정보를 못 찾거나 실패하면 저장하지 않고, 24시간 동안 다시 시도하지 않는다", async () => {
    let now = 0;
    let reply: Reply = { description: null };
    const f = fakeLlm(() => reply);
    const d = createPlaceDescriber({ llm: f.llm, now: () => now });

    await d.describe([item({})]);
    expect(await descriptionOf("ChIJ-test-ichiran")).toBeNull();
    now += 60 * 60 * 1000;
    await d.describe([item({})]);
    expect(f.calls).toHaveLength(1);

    now += 24 * 60 * 60 * 1000;
    reply = new Error("rate limited");
    await d.describe([item({})]);
    expect(f.calls).toHaveLength(2);
    expect(await descriptionOf("ChIJ-test-ichiran")).toBeNull();

    now += 25 * 60 * 60 * 1000;
    reply = { description: "이번엔 찾음" };
    await d.describe([item({})]);
    expect(await descriptionOf("ChIJ-test-ichiran")).toBe("이번엔 찾음");
  });

  test("한국어가 아니면 검색 없이 한국어로 옮겨 저장하고, 그래도 아니면 저장하지 않는다", async () => {
    const f = fakeLlm((req) =>
      req.webSearch
        ? { description: "神戸・三宮に鎮座する歴史ある神社。" }
        : { description: "고베 산노미야에 있는 역사 깊은 신사예요." },
    );
    await createPlaceDescriber({ llm: f.llm }).describe([item({ category: "sight" })]);
    expect(f.calls).toHaveLength(2);
    expect(f.calls[1]).toMatchObject({
      messages: [{ content: "神戸・三宮に鎮座する歴史ある神社。" }],
    });
    expect(f.calls[1]?.webSearch).toBeUndefined();
    expect(await descriptionOf("ChIJ-test-ichiran")).toBe(
      "고베 산노미야에 있는 역사 깊은 신사예요.",
    );

    const g = fakeLlm(() => ({ description: "Ikuta Shrine is a historic shrine." }));
    await createPlaceDescriber({ llm: g.llm }).describe([item({ placeId: "ChIJ-test-en" })]);
    expect(g.calls).toHaveLength(2);
    expect(await descriptionOf("ChIJ-test-en")).toBeNull();

    expect(isKorean("고베 산노미야의 신사로, 生田の森 산책로가 있어요.")).toBe(true);
    expect(isKorean("Osaka Castle is a landmark.")).toBe(false);
  });

  test("출처 링크·마크다운을 걷어 내고 길이를 제한한다", () => {
    expect(clean("돈코츠 **라멘** 체인이에요. ([ichiran.com](https://ichiran.com))")).toBe(
      "돈코츠 라멘 체인이에요.",
    );
    expect(clean("[이치란](https://x.example) 본점 https://y.example 이에요")).toBe(
      "이치란 본점 이에요",
    );
    expect(clean("  ")).toBeNull();
    expect(clean(null)).toBeNull();
    expect(clean("가".repeat(400))).toHaveLength(300);
  });
});

describe("일정 API가 장소 설명 생성을 부른다", () => {
  const seen: TripItem[][] = [];
  const describer: PlaceDescriber = {
    describe: async (items) => {
      seen.push(items);
    },
  };
  const resolveUserId = async (req: { headers: Record<string, unknown> }) =>
    (req.headers["x-test-user"] as string | undefined) ?? null;
  const app = buildApp(
    {},
    { resolveUserId, placeDescriber: describer, weather: null, places: null, google: null },
  );

  afterAll(async () => {
    await app.close();
  });

  test("추가·여러 개 추가·수정 뒤에 저장된 항목으로 부른다", async () => {
    await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
    const family = await prisma.family.create({ data: { name: "kim" } });
    const u = await prisma.appUser.create({
      data: { familyId: family.id, googleSub: "kim", email: "kim@example.com", displayName: "kim" },
    });
    const trip = await prisma.trip.create({
      data: {
        familyId: family.id,
        name: "오사카",
        startDate: new Date("2027-03-01"),
        endDate: new Date("2027-03-02"),
        destinationName: "오사카",
        timeZone: "Asia/Tokyo",
      },
    });
    const h = { "x-test-user": u.id };
    const mapUrl = "https://www.google.com/maps/search/?api=1&query=x&query_place_id=ChIJ-test-a";

    const one = await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items`,
      headers: h,
      payload: { date: "2027-03-01", title: "라멘", category: "meal", mapUrl },
    });
    expect(one.statusCode).toBe(201);
    await app.inject({
      method: "POST",
      url: `/api/trips/${trip.id}/items/bulk`,
      headers: h,
      payload: { date: "2027-03-01", items: [{ title: "역", category: "transport" }] },
    });
    await app.inject({
      method: "PATCH",
      url: `/api/items/${one.json().id}`,
      headers: h,
      payload: { category: "sight" },
    });

    expect(seen.map((items) => items.map((i) => [i.title, i.category, i.placeId]))).toEqual([
      [["라멘", "meal", "ChIJ-test-a"]],
      [["역", "transport", null]],
      [["라멘", "sight", "ChIJ-test-a"]],
    ]);
  });
});
