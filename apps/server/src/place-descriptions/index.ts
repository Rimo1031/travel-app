// place-descriptions 모듈: 일정에 장소를 넣으면 그 장소의 짧은 설명을 AI로 만들어 place_description에 저장한다.
// AI는 llm 모듈로, 저장·조회는 trips 모듈 함수로만 한다 (DB에 직접 접근하지 않는다).
import { DESCRIBED_CATEGORIES, type ItemCategory, type TripItem } from "@travel/shared";
import { z } from "zod";
import { defaultLlm, type Llm, type ModelRef } from "../llm/index.ts";
import { addPlaceDescriptionIfMissing, getPlaceDescription } from "../trips/index.ts";

/** 설명을 만들 때 쓰는 모델 */
export const PLACE_DESCRIPTION_MODEL: ModelRef = "openai:gpt-6-luna";

/** 정보를 못 찾은 장소는 이 시간 동안 다시 만들지 않는다 (같은 장소를 또 넣을 때마다 비용이 들지 않게) */
const RETRY_AFTER_MS = 24 * 60 * 60 * 1000;

const MAX_LENGTH = 300;

const outputSchema = z.object({
  /** 확인된 정보로 쓴 설명. 확실하지 않으면 null */
  description: z.string().nullable(),
});

const SYSTEM = `너는 가족 여행 앱에서 일정에 넣은 장소를 짧게 소개하는 도우미다.
웹 검색으로 이 장소를 찾아 확인한 정보만으로 1~2문장(80자 안팎)을 쓴다.
- 반드시 한국어로 쓴다. 검색 결과가 일본어·영어 등 다른 언어여도 한국어로 옮겨 쓴다.
- 식사 장소: 어떤 음식이 대표 메뉴인지, 어떤 곳인지(노포·체인·현지 인기 등).
- 관광 장소: 어떤 곳인지(역사·특징), 무엇을 보거나 할 수 있는지.
- 카페·간식 장소: 대표 메뉴(음료·디저트·빵 등)와 분위기나 특징.
- 쇼핑 장소: 어떤 곳인지(시장·백화점·상점가·전문점 등), 주로 무엇을 살 수 있는지.
- 체험 장소: 어떤 곳인지, 무엇을 체험하거나 즐길 수 있는지.
- 같은 이름의 다른 장소와 헷갈리지 않게 주소로 확인한다.
- 가격·영업시간처럼 자주 바뀌는 정보, 광고 문구, 확인되지 않은 내용은 쓰지 않는다.
- 본문에 URL, 출처 표시, 마크다운을 넣지 않는다.
- 이 장소를 확실히 찾지 못했으면 description을 null로 한다.`;

const categoryLabel: Record<ItemCategory, string> = {
  meal: "식사",
  transport: "이동",
  sight: "관광",
  stay: "숙소",
  shopping: "쇼핑",
  cafe: "카페·간식",
  activity: "체험",
};

export type PlaceDescriber = {
  /**
   * 일정 항목들 중 설명이 필요한 장소의 설명을 만든다. 응답을 기다리게 하지 않으려고 호출하는 쪽은
   * 결과를 기다리지 않는다 (실패는 로그만 남긴다). 끝나면 resolve (테스트용).
   */
  describe(items: TripItem[]): Promise<void>;
};

type Logger = {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
};

export function createPlaceDescriber(deps: {
  llm: Llm;
  model?: ModelRef;
  log?: Logger;
  now?: () => number;
}): PlaceDescriber {
  const model = deps.model ?? PLACE_DESCRIPTION_MODEL;
  const now = deps.now ?? Date.now;
  /** 지금 만들고 있는 장소 ID: 같은 장소를 동시에 두 번 만들지 않는다 */
  const inFlight = new Map<string, Promise<void>>();
  /** 정보를 못 찾았거나 실패한 장소 → 그때 시각 */
  const failedAt = new Map<string, number>();

  async function describeOne(item: TripItem & { placeId: string }): Promise<void> {
    if (await getPlaceDescription(item.placeId)) return;
    const name = item.placeName?.trim() || item.title;
    const prompt = [
      `장소 이름: ${name}`,
      item.address ? `주소: ${item.address}` : null,
      item.category ? `분류: ${categoryLabel[item.category]}` : null,
    ]
      .filter(Boolean)
      .concat("이 장소를 한국어로 소개해 줘.")
      .join("\n");
    try {
      const r = await deps.llm.generateObject({
        model,
        system: SYSTEM,
        messages: [{ role: "user", content: prompt }],
        schema: outputSchema,
        schemaName: "place_description",
        effort: "low",
        maxOutputTokens: 4000,
        webSearch: { maxUses: 3 },
      });
      let description = clean(r.object.description);
      if (description && !isKorean(description)) {
        // 검색 결과의 언어(일본어 등)로 답하는 일이 있다: 같은 내용을 한국어로 옮긴다 (검색 없이)
        description = await toKorean(description);
        if (!description) {
          failedAt.set(item.placeId, now());
          deps.log?.warn({ placeId: item.placeId, name }, "장소 설명: 한국어로 옮기지 못함");
          return;
        }
      }
      if (!description) {
        failedAt.set(item.placeId, now());
        deps.log?.info({ placeId: item.placeId, name }, "장소 설명: 정보를 찾지 못함");
        return;
      }
      const saved = await addPlaceDescriptionIfMissing(item.placeId, description);
      failedAt.delete(item.placeId);
      deps.log?.info(
        { placeId: item.placeId, name, saved, usage: r.usage, model: r.model },
        "장소 설명 생성",
      );
    } catch (err) {
      failedAt.set(item.placeId, now());
      deps.log?.warn({ err, placeId: item.placeId, name }, "장소 설명 생성 실패");
    }
  }

  async function toKorean(text: string): Promise<string | null> {
    const r = await deps.llm.generateObject({
      model,
      system:
        "주어진 장소 설명을 자연스러운 한국어 1~2문장으로 옮긴다. 내용을 더하거나 빼지 않는다. 고유명사는 한국어 표기로 쓴다.",
      messages: [{ role: "user", content: text }],
      schema: outputSchema,
      schemaName: "place_description",
      effort: "low",
      maxOutputTokens: 2000,
    });
    const translated = clean(r.object.description);
    return translated && isKorean(translated) ? translated : null;
  }

  return {
    async describe(items) {
      const jobs: Promise<void>[] = [];
      for (const item of items) {
        const placeId = item.placeId;
        if (!placeId || item.placeDescription) continue;
        if (!item.category || !DESCRIBED_CATEGORIES.includes(item.category)) continue;
        const running = inFlight.get(placeId);
        if (running) {
          jobs.push(running);
          continue;
        }
        const failed = failedAt.get(placeId);
        if (failed !== undefined && now() - failed < RETRY_AFTER_MS) continue;
        const job = describeOne({ ...item, placeId }).finally(() => inFlight.delete(placeId));
        inFlight.set(placeId, job);
        jobs.push(job);
      }
      await Promise.all(jobs);
    },
  };
}

/** 한국어 설명인지: 글자(공백·숫자·문장부호 제외) 중 한글이 절반 이상 */
export function isKorean(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  const hangul = letters.filter((c) => /\p{Script=Hangul}/u.test(c)).length;
  return letters.length > 0 && hangul / letters.length >= 0.5;
}

/** 모델이 넣었을 수 있는 출처 링크·마크다운을 걷어 내고 길이를 제한한다. 비면 null */
export function clean(text: string | null): string | null {
  if (!text) return null;
  const t = text
    .replace(/\s*\(\s*\[[^\]]*\]\([^)]*\)\s*\)/g, "") // ([사이트](URL))
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [글](URL) → 글
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return null;
  return t.length > MAX_LENGTH ? `${t.slice(0, MAX_LENGTH - 1).trimEnd()}…` : t;
}

/** 환경변수의 키로 만든 기본값. 이 모델의 제공자 키가 없으면 null (설명을 만들지 않는다) */
export function defaultPlaceDescriber(log: Logger): PlaceDescriber | null {
  return defaultLlm?.supports(PLACE_DESCRIPTION_MODEL)
    ? createPlaceDescriber({ llm: defaultLlm, log })
    : null;
}
