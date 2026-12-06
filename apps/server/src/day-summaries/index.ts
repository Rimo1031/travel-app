// day-summaries 모듈: 하루 일정을 AI로 짧게 요약한다 (홈 '오늘 미리보기').
// AI는 llm 모듈로, 일정 조회·요약 저장은 trips 모듈 함수로만 한다 (가족 범위는 trips가 지킨다).
// 요약에는 분류가 관광인 일정만 넘긴다 (SUMMARY_CATEGORY). 그 일정이 바뀌지 않았으면 저장된 요약을 그대로 준다 (itemsHash).
//
// 공통 제약사항
// - 이미 지난 날(여행지 시간대 기준 오늘 이전)의 요약은 다시 만들지 않는다. 일정이 바뀌었어도 저장된 요약을
//   그대로 주고, 저장된 것이 없으면 null. 지난 날은 AI를 부르지 않는다.
import { createHash } from "node:crypto";
import type { ItemCategory, TripItem } from "@travel/shared";
import { z } from "zod";
import type { FamilyScope } from "../auth/index.ts";
import { defaultLlm, type Llm, type ModelRef } from "../llm/index.ts";
import { isKorean } from "../place-descriptions/index.ts";
import {
  getDaySummary,
  getTrip,
  listItems,
  localNow,
  saveDaySummary,
  type Trip,
} from "../trips/index.ts";

/** 요약을 만들 때 쓰는 모델 */
export const DAY_SUMMARY_MODEL: ModelRef = "openai:gpt-6-luna";

/** 요약에 넘기는 분류: 관광만 (식사·이동·숙소·기타는 넘기지 않는다) */
export const SUMMARY_CATEGORY: ItemCategory = "sight";

/** 만들지 못한 날은 이 시간 동안 다시 시도하지 않는다 (홈을 열 때마다 비용이 들지 않게) */
const RETRY_AFTER_MS = 10 * 60 * 1000;

const MAX_LENGTH = 400;

const outputSchema = z.object({
  /** 하루 요약. 요약할 만한 일정이 없으면 null */
  summary: z.string().nullable(),
});

const SYSTEM = `너는 가족 여행 앱에서 하루 일정을 미리 알려 주는 도우미다.
주어진 그날의 관광 일정만 보고 한국어 2~3문장(150자 안팎)으로 요약한다.
- 어떤 곳들을 어떤 순서로 둘러보는지, 어떤 날인지(역사 탐방, 항구 산책, 쇼핑 거리 구경 등)를 말한다.
- 장소 설명이 있으면 참고하고, 메모에 있는 시각·예약처럼 꼭 챙길 정보는 짚어 준다.
- 일정에 없는 내용(날씨, 영업시간, 추천 장소 등)은 지어내지 않는다.
- 일정을 번호 목록처럼 그대로 나열하지 않는다.
- 친근한 해요체로 쓰고, 마크다운·이모지·URL은 쓰지 않는다.`;

export type DaySummarizer = {
  /**
   * 그날 관광 일정의 요약. 여행이 이 가족 것이 아니면 null (404).
   * 관광 일정이 없거나 만들지 못하면 { summary: null } (화면은 요약 없이 그린다).
   */
  summarize(
    scope: FamilyScope,
    tripId: string,
    date: string,
  ): Promise<{ summary: string | null } | null>;
};

type Logger = {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
};

/** 요약에 들어가는 일정(관광) 내용의 지문. 이게 바뀌면 다시 만든다 */
export function itemsHash(items: TripItem[]): string {
  const content = items.map((i) => [i.title, i.category, i.placeName, i.placeDescription, i.memo]);
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

function itemLine(item: TripItem, index: number): string {
  const parts = [
    `${index + 1}. ${item.title}`,
    item.placeName && item.placeName !== item.title ? `장소: ${item.placeName}` : null,
    item.placeDescription ? `장소 설명: ${item.placeDescription}` : null,
    item.memo ? `메모: ${item.memo.replace(/\s+/g, " ")}` : null,
  ];
  return parts.filter(Boolean).join(" / ");
}

export function createDaySummarizer(deps: {
  llm: Llm;
  model?: ModelRef;
  log?: Logger;
  now?: () => number;
}): DaySummarizer {
  const model = deps.model ?? DAY_SUMMARY_MODEL;
  const now = deps.now ?? Date.now;
  /**
   * 같은 가족·여행·날의 요청은 (조회부터 생성까지) 한 번만 돌린다. 저장된 요약을 확인한 뒤에 합치면,
   * 늦게 온 요청이 앞의 생성이 끝난 사이에 확인을 지나 한 번 더 만들 수 있다.
   * 가족을 키에 넣어 다른 가족의 요청이 남의 결과를 받지 않게 한다.
   */
  const inFlight = new Map<string, Promise<{ summary: string | null } | null>>();
  const failedAt = new Map<string, number>();

  async function generate(
    scope: FamilyScope,
    trip: Trip,
    date: string,
    items: TripItem[],
    hash: string,
  ): Promise<string | null> {
    const tripId = trip.id;
    const dayIndex = Math.round((Date.parse(date) - Date.parse(trip.startDate)) / 86_400_000) + 1;
    const prompt = [
      `여행: ${trip.name} (${trip.destinationName})`,
      `${dayIndex}일차 (${date})`,
      "관광 일정 (순서대로):",
      ...items.map(itemLine),
    ].join("\n");
    try {
      const r = await deps.llm.generateObject({
        model,
        system: SYSTEM,
        messages: [{ role: "user", content: prompt }],
        schema: outputSchema,
        schemaName: "day_summary",
        effort: "low",
        maxOutputTokens: 2000,
      });
      const summary = clean(r.object.summary);
      if (!summary || !isKorean(summary)) {
        failedAt.set(`${tripId}|${date}|${hash}`, now());
        deps.log?.info({ tripId, date }, "하루 요약: 만들지 못함");
        return null;
      }
      await saveDaySummary(scope, tripId, date, { summary, itemsHash: hash });
      deps.log?.info({ tripId, date, usage: r.usage, model: r.model }, "하루 요약 생성");
      return summary;
    } catch (err) {
      failedAt.set(`${tripId}|${date}|${hash}`, now());
      deps.log?.warn({ err, tripId, date }, "하루 요약 생성 실패");
      return null;
    }
  }

  async function run(
    scope: FamilyScope,
    tripId: string,
    date: string,
  ): Promise<{ summary: string | null } | null> {
    const trip = await getTrip(scope, tripId);
    if (!trip) return null;
    // 공통 제약사항: 지난 날은 다시 만들지 않는다 (저장된 요약 그대로)
    if (date < localNow(trip.timeZone, new Date(now())).date) {
      const stored = await getDaySummary(scope, tripId, date);
      return { summary: stored?.summary ?? null };
    }

    const all = await listItems(scope, tripId, date);
    if (!all) return null;
    const items = all.filter((i) => i.category === SUMMARY_CATEGORY);
    if (items.length === 0) return { summary: null };

    const hash = itemsHash(items);
    const stored = await getDaySummary(scope, tripId, date);
    if (stored?.itemsHash === hash) return { summary: stored.summary };

    const key = `${tripId}|${date}|${hash}`;
    const failed = failedAt.get(key);
    if (failed !== undefined && now() - failed < RETRY_AFTER_MS) return { summary: null };

    return { summary: await generate(scope, trip, date, items, hash) };
  }

  return {
    summarize(scope, tripId, date) {
      const key = `${scope.familyId}|${tripId}|${date}`;
      const running = inFlight.get(key);
      if (running) return running;
      const job = run(scope, tripId, date).finally(() => inFlight.delete(key));
      inFlight.set(key, job);
      return job;
    },
  };
}

/** 마크다운·URL을 걷어 내고 길이를 제한한다. 비면 null */
export function clean(text: string | null): string | null {
  if (!text) return null;
  const t = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;
  return t.length > MAX_LENGTH ? `${t.slice(0, MAX_LENGTH - 1).trimEnd()}…` : t;
}

/** 환경변수의 키로 만든 기본값. 이 모델의 제공자 키가 없으면 null (요약 없이) */
export function defaultDaySummarizer(log: Logger): DaySummarizer | null {
  return defaultLlm?.supports(DAY_SUMMARY_MODEL)
    ? createDaySummarizer({ llm: defaultLlm, log })
    : null;
}
