import { z } from "zod";
import { currencySchema } from "./money.ts";

/*
 * 여행·일정 API의 공용 스키마. 서버 DB 스키마(apps/server/src/db/schema.prisma)와 짝을 이룬다.
 * 날짜는 여행지 현지 날짜 "YYYY-MM-DD", 일정 항목에는 시각이 없고 그날 안의 순서(position)만 있다.
 * family_id는 여기에 없다: 서버가 세션에서만 얻는다.
 */

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

/** 위도·경도는 둘 다 있거나 둘 다 없다. */
function coordsTogether(v: { lat?: number | null; lng?: number | null }) {
  return (v.lat == null) === (v.lng == null);
}

/** 여행 ID: URL에 그대로 쓰는 짧은 무작위 문자열 (10자, A-Za-z0-9_-) */
export const tripIdSchema = z.string().regex(/^[A-Za-z0-9_-]{10}$/, "여행 ID 형식이 아니에요");
export type TripId = z.infer<typeof tripIdSchema>;

export const tripSchema = z.object({
  id: tripIdSchema,
  name: z.string().min(1).max(100),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  destinationName: z.string().min(1).max(100),
  destinationLat: latitude.nullable(),
  destinationLng: longitude.nullable(),
  /** IANA 시간대, 예: "Asia/Seoul" */
  timeZone: z.string().min(1),
  /** 현지 통화 (경비의 기본 통화) */
  currency: currencySchema,
  /** 내 환율: 현지 통화 1단위 = n원. null이면 자동 환율 */
  fxRate: z.number().positive().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Trip = z.infer<typeof tripSchema>;

function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * 여행 만들기·수정 입력. 수정은 전체를 다시 보낸다.
 * 수정 시 시작일이 바뀌면 일정도 n일차를 따라 옮겨지고, 새 기간보다 뒤 일차의 일정은 서버에서 삭제된다.
 */
export const tripInputSchema = tripSchema
  .pick({ name: true, startDate: true, endDate: true, destinationName: true, timeZone: true })
  .extend({
    destinationLat: latitude.nullish(),
    destinationLng: longitude.nullish(),
    /** 현지 통화. 만들 때 빠지면 시간대로 추정, 수정 때 빠지면 그대로 */
    currency: currencySchema.optional(),
    /** 내 환율. 수정 때 빠지면 그대로, null이면 지우기 */
    fxRate: z.number().positive().max(1_000_000).nullish(),
    /** 만들 때 함께 저장할 숙소. 수정(PUT)에서는 무시한다 (숙소는 /stays로 따로 관리) */
    stays: z.lazy(() => z.array(stayInputSchema).max(MAX_STAYS)).optional(),
  })
  .refine((v) => isTimeZone(v.timeZone), { message: "알 수 없는 시간대예요", path: ["timeZone"] })
  .refine((v) => v.endDate >= v.startDate, {
    message: "끝나는 날이 시작하는 날보다 빠를 수 없어요",
    path: ["endDate"],
  })
  .refine((v) => coordsTogether({ lat: v.destinationLat, lng: v.destinationLng }), {
    message: "위도와 경도는 함께 입력해야 해요",
    path: ["destinationLng"],
  });
export type TripInput = z.infer<typeof tripInputSchema>;

export const itemCategorySchema = z.enum([
  "meal",
  "sight",
  "transport",
  "stay",
  "shopping",
  "cafe",
  "activity",
]);
export type ItemCategory = z.infer<typeof itemCategorySchema>;

/** 장소 설명을 AI로 만드는 분류 (서버가 만들고, 화면은 만들어지는 동안 다시 불러온다) */
export const DESCRIBED_CATEGORIES: readonly ItemCategory[] = [
  "meal",
  "sight",
  "shopping",
  "cafe",
  "activity",
];

export const tripItemSchema = z.object({
  id: z.uuid(),
  tripId: tripIdSchema,
  date: z.iso.date(),
  position: z.int().min(0),
  title: z.string().min(1).max(200),
  /** null이면 기타 */
  category: itemCategorySchema.nullable(),
  placeName: z.string().max(200).nullable(),
  address: z.string().max(300).nullable(),
  placeLat: latitude.nullable(),
  placeLng: longitude.nullable(),
  mapUrl: z.url().max(2000).nullable(),
  /** 구글 장소 ID (지도 링크에서 서버가 꺼낸다). 읽기 전용 */
  placeId: z.string().nullable(),
  /** 장소 설명 (place_description). 없으면 null. 읽기 전용 */
  placeDescription: z.string().nullable(),
  memo: z.string().max(2000).nullable(),
  /** 방문함으로 표시한 시각. null이면 아직 안 감. 체크·체크 해제 API로만 바뀐다 */
  visitedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type TripItem = z.infer<typeof tripItemSchema>;

export const tripItemInputSchema = tripItemSchema
  .pick({ date: true, title: true })
  .extend({
    category: itemCategorySchema.nullish(),
    placeName: z.string().max(200).nullish(),
    address: z.string().max(300).nullish(),
    placeLat: latitude.nullish(),
    placeLng: longitude.nullish(),
    mapUrl: z.url().max(2000).nullish(),
    memo: z.string().max(2000).nullish(),
  })
  .refine((v) => coordsTogether({ lat: v.placeLat, lng: v.placeLng }), {
    message: "위도와 경도는 함께 입력해야 해요",
    path: ["placeLng"],
  });
export type TripItemInput = z.infer<typeof tripItemInputSchema>;

/** 같은 날짜에 여러 일정을 한 번에 추가 (그날 맨 뒤에 순서대로). 전부 들어가거나 하나도 안 들어간다. */
export const tripItemBulkInputSchema = z.object({
  date: z.iso.date(),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        category: itemCategorySchema.nullish(),
        placeName: z.string().max(200).nullish(),
        address: z.string().max(300).nullish(),
        placeLat: latitude.nullish(),
        placeLng: longitude.nullish(),
        mapUrl: z.url().max(2000).nullish(),
        memo: z.string().max(2000).nullish(),
      }),
    )
    .min(1)
    .max(30),
});
export type TripItemBulkInput = z.infer<typeof tripItemBulkInputSchema>;

/**
 * 일정 항목 일부 수정. 빠진 필드는 그대로, null은 지우기. 날짜·순서는 이동(move)으로만 바꾼다.
 */
export const tripItemPatchSchema = z
  .object({
    title: z.string().min(1).max(200),
    category: itemCategorySchema.nullable(),
    placeName: z.string().max(200).nullable(),
    address: z.string().max(300).nullable(),
    placeLat: latitude.nullable(),
    placeLng: longitude.nullable(),
    mapUrl: z.url().max(2000).nullable(),
    memo: z.string().max(2000).nullable(),
  })
  .partial()
  .refine((v) => (v.placeLat === undefined) === (v.placeLng === undefined), {
    message: "위도와 경도는 함께 보내야 해요",
    path: ["placeLng"],
  })
  .refine((v) => coordsTogether({ lat: v.placeLat, lng: v.placeLng }), {
    message: "위도와 경도는 함께 입력해야 해요",
    path: ["placeLng"],
  });
export type TripItemPatch = z.infer<typeof tripItemPatchSchema>;

/** 일정 항목을 어느 날짜의 몇 번째(0부터)로 옮긴다. index가 개수보다 크면 맨 뒤. */
export const tripItemMoveSchema = z.object({
  date: z.iso.date(),
  index: z.int().min(0),
});
export type TripItemMove = z.infer<typeof tripItemMoveSchema>;

/* ── API 응답 ─────────────────────────────────────────────────────── */

/** 모든 API 오류 응답. error는 기계가 읽는 코드, message는 사람에게 보여 줄 문장. */
export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const meSchema = z.object({
  userId: z.uuid(),
  displayName: z.string(),
  email: z.email(),
  /** Google 프로필 사진 (없으면 null) */
  avatarUrl: z.url().nullable(),
  familyName: z.string(),
});
export type Me = z.infer<typeof meSchema>;

/* ── 가족 ─────────────────────────────────────────────────────────── */

export const familyMemberSchema = z.object({
  userId: z.uuid(),
  displayName: z.string(),
  email: z.email(),
  avatarUrl: z.url().nullable(),
  joinedAt: z.iso.datetime(),
  /** 지금 로그인한 사람인지 */
  isMe: z.boolean(),
});
export type FamilyMember = z.infer<typeof familyMemberSchema>;

export const familySchema = z.object({
  name: z.string(),
  members: z.array(familyMemberSchema),
});
export type Family = z.infer<typeof familySchema>;

export const familyUpdateSchema = z.object({
  name: z.string().trim().min(1, "가족 이름을 입력해 주세요").max(40),
});
export type FamilyUpdate = z.infer<typeof familyUpdateSchema>;

/** 여행 목록의 한 줄: 여행 + 일정 개수 */
export const tripSummarySchema = tripSchema.extend({ itemCount: z.int().min(0) });
export type TripSummary = z.infer<typeof tripSummarySchema>;
export const tripListSchema = z.object({ trips: z.array(tripSummarySchema) });
export const tripUpdateResultSchema = z.object({
  trip: tripSchema,
  /** 기간이 줄어 함께 지워진 일정 수 */
  removedItemCount: z.int().min(0),
  /** 기간이 줄어 함께 지워진 경비 수 */
  removedExpenseCount: z.int().min(0),
});
export type TripUpdateResult = z.infer<typeof tripUpdateResultSchema>;
export const tripItemListSchema = z.object({ items: z.array(tripItemSchema) });

/* ── 메인 화면 ────────────────────────────────────────────────────── */

/** 하루치 일정. dayIndex는 1부터(1일차). */
export const homeDaySchema = z.object({
  date: z.iso.date(),
  dayIndex: z.int().min(1),
  items: z.array(tripItemSchema),
});
export type HomeDay = z.infer<typeof homeDaySchema>;

const homeTripSchema = tripSchema.pick({
  id: true,
  name: true,
  startDate: true,
  endDate: true,
  destinationName: true,
  timeZone: true,
});

/** 여행지 현지 시각과 한국과의 시차. 시차가 없으면 diffMinutes는 0. */
const localClockSchema = z.object({
  time: z.string().regex(/^\d{2}:\d{2}$/),
  /** 현지 시각 - 한국 시각 (분). 일본 0, 파리(서머타임) -420 */
  diffMinutes: z.int(),
});
export type LocalClock = z.infer<typeof localClockSchema>;

/**
 * 메인 화면. 서버가 여행지 현지 시각으로 판단한다.
 * - in_trip.focus: 00–08시 today_preview, 08–20시 today, 20–24시 tomorrow_preview(마지막 날은 today).
 *   시각만으로 정한 값이다. 화면은 현재 위치로 오늘 일정을 다 돌았으면 20시 전에도 마무리(내일 미리보기)를,
 *   아직 남았으면 20시 뒤에도 오늘 일정을 보여 준다 (그래서 오늘·내일을 둘 다 준다)
 * - upcoming.firstDayPreview: 출발 전날 20시 이후에만
 * - upcoming.packing: 출발 PACKING_REMINDER_DAYS일 전부터만
 */
/** 출발 며칠 전부터 홈에 준비물 남은 개수를 보여 줄지 (docs/packing.md) */
export const PACKING_REMINDER_DAYS = 7;

export const homeViewSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("none") }),
  z.object({
    state: z.literal("upcoming"),
    trip: homeTripSchema,
    dDay: z.int().min(1),
    nights: z.int().min(0),
    emptyDays: z.int().min(0),
    clock: localClockSchema,
    firstDayPreview: homeDaySchema.nullable(),
    /** 여행 준비 경비(날짜 없는 경비: 항공권·숙소 예약 등)의 원화 합계와 건수 */
    prepSpent: z.object({ krw: z.int().min(0), count: z.int().min(0) }),
    /**
     * 준비물: 체크 안 한 항목 수(수량이 아니라 항목)와 전체 항목 수.
     * 출발 PACKING_REMINDER_DAYS일 전부터만 주고, 그 전에는 null
     */
    packing: z.object({ remaining: z.int().min(0), total: z.int().min(0) }).nullable(),
  }),
  z.object({
    state: z.literal("in_trip"),
    trip: homeTripSchema,
    dayCount: z.int().min(1),
    clock: localClockSchema,
    focus: z.enum(["today_preview", "today", "tomorrow_preview"]),
    /** 오늘(여행지 날짜) 일정 */
    today: homeDaySchema,
    /** 내일 일정. 마지막 날이면 null */
    tomorrow: homeDaySchema.nullable(),
    /** 오늘 묵는 곳: 오늘의 숙소 일정, 없으면 그 전 가장 가까운 날의 숙소 */
    stay: tripItemSchema.nullable(),
    /** 오늘(여행지 날짜) 쓴 돈: 원화 합계와 건수 */
    spentToday: z.object({ krw: z.int().min(0), count: z.int().min(0) }),
    /**
     * 돌아갈 짐: 돌아올 때 체크 안 한 항목 수와 전체 항목 수 ('할 일' 제외).
     * 마지막 날에만, 준비물이 없으면 null
     */
    packingReturn: z.object({ remaining: z.int().min(0), total: z.int().min(0) }).nullable(),
  }),
]);
export type HomeView = z.infer<typeof homeViewSchema>;

/** 하루 관광 일정의 AI 요약 (홈 '오늘 미리보기'). 관광 일정이 없거나 만들지 못하면 null */
export const daySummarySchema = z.object({ summary: z.string().nullable() });
export type DaySummary = z.infer<typeof daySummarySchema>;

/* ── 날씨 ─────────────────────────────────────────────────────────── */

export const weatherKindSchema = z.enum([
  "clear",
  "partly",
  "cloudy",
  "rain",
  "snow",
  "thunder",
  "fog",
]);
export type WeatherKind = z.infer<typeof weatherKindSchema>;

export const currentWeatherSchema = z.object({
  kind: weatherKindSchema,
  /** OpenWeather 설명(한국어), 예: "튼구름" */
  description: z.string(),
  tempC: z.number(),
  feelsLikeC: z.number(),
});
export type CurrentWeather = z.infer<typeof currentWeatherSchema>;

/** 여행지 현지 날짜 하루의 예보 (3시간 예보를 묶은 값) */
export const dailyWeatherSchema = z.object({
  date: z.iso.date(),
  kind: weatherKindSchema,
  description: z.string(),
  highC: z.number(),
  lowC: z.number(),
  /** 그날 가장 높은 강수 확률 (0–1) */
  pop: z.number().min(0).max(1),
});
export type DailyWeather = z.infer<typeof dailyWeatherSchema>;

/**
 * 여행지 날씨. available이 false면 이유와 함께 날씨 없이 그린다.
 * daily는 여행 기간 중 예보가 있는 날만 (오늘부터 약 5일).
 */
export const tripWeatherSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    current: currentWeatherSchema,
    daily: z.array(dailyWeatherSchema),
  }),
  z.object({
    available: z.literal(false),
    reason: z.enum(["no_location", "not_configured", "unavailable"]),
  }),
]);
export type TripWeather = z.infer<typeof tripWeatherSchema>;

/** 시간별 예보 한 칸 (여행지 현지 시각) */
export const hourlyWeatherSchema = z.object({
  /** "06:00" */
  time: z.string().regex(/^\d{2}:00$/),
  kind: weatherKindSchema,
  description: z.string(),
  tempC: z.number(),
  /** 강수 확률 (0–1) */
  pop: z.number().min(0).max(1),
});
export type HourlyWeather = z.infer<typeof hourlyWeatherSchema>;

/**
 * 여행지의 하루 날씨를 1시간 또는 3시간 단위로 (현지 시각, 예보가 있는 칸만).
 * 예보는 지금 시각부터 약 10일까지라 오늘은 남은 시간만, 그 뒤 날짜는 hours가 비어 있다.
 */
export const tripHourlyWeatherSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    date: z.iso.date(),
    hours: z.array(hourlyWeatherSchema),
  }),
  z.object({
    available: z.literal(false),
    reason: z.enum(["no_location", "not_configured", "unavailable"]),
  }),
]);
export type TripHourlyWeather = z.infer<typeof tripHourlyWeatherSchema>;

/* ── 초대 ─────────────────────────────────────────────────────────── */

/** 초대 코드 (URL용 base64url) */
export const inviteCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

export const inviteCreatedSchema = z.object({
  /** 가족에게 보낼 링크: {앱 주소}/invite/{코드}. 7일 동안 여러 사람이 쓸 수 있다. */
  url: z.url(),
  expiresAt: z.iso.datetime(),
});
export type InviteCreated = z.infer<typeof inviteCreatedSchema>;

/* ── 장소 검색 (Google Places, 서버 경유) ─────────────────────────── */

/** 검색 세션 토큰: 자동완성 여러 번 + 고른 장소 상세 1번을 한 묶음으로 과금한다. 화면이 만든다. */
export const placeSessionSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

export const placeSearchInputSchema = z.object({
  input: z.string().trim().min(1).max(100),
  sessionToken: placeSessionSchema,
  /** 이 여행의 여행지 근처 결과를 먼저 보여 준다 */
  tripId: tripIdSchema.optional(),
  /** region이면 도시·지역·나라만 (여행지 고르기) */
  scope: z.enum(["any", "region"]).default("any"),
});

/** 지도 표시 설정 (로그인한 사람에게만). 키는 HTTP 리퍼러로 제한된 브라우저 키다. */
export const mapsConfigSchema = z.discriminatedUnion("available", [
  z.object({ available: z.literal(true), apiKey: z.string(), mapId: z.string() }),
  z.object({ available: z.literal(false) }),
]);
export type MapsConfig = z.infer<typeof mapsConfigSchema>;

/** 좌표의 IANA 시간대 (모르면 null — 화면에서 직접 고른다) */
export const timeZoneLookupSchema = z.object({ timeZone: z.string().nullable() });

export const placeSuggestionSchema = z.object({
  placeId: z.string(),
  name: z.string(),
  /** 주소 부분. 없을 수 있다 */
  address: z.string().nullable(),
  /** 구글 장소 유형으로 추정한 분류 (모르면 null = 기타) */
  category: itemCategorySchema.nullable(),
});
export type PlaceSuggestion = z.infer<typeof placeSuggestionSchema>;

export const placeSearchResultSchema = z.discriminatedUnion("available", [
  z.object({ available: z.literal(true), suggestions: z.array(placeSuggestionSchema) }),
  z.object({ available: z.literal(false), reason: z.enum(["not_configured", "unavailable"]) }),
]);
export type PlaceSearchResult = z.infer<typeof placeSearchResultSchema>;

/** 고른 장소: 일정 항목의 장소 필드에 그대로 넣는다 */
export const placeDetailSchema = z.object({
  placeId: z.string(),
  name: z.string(),
  address: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  /** 구글 지도에서 이 장소를 여는 링크 */
  mapUrl: z.url(),
});
export type PlaceDetail = z.infer<typeof placeDetailSchema>;

/** /api/places/detail 응답: 고른 장소 + 저장된 장소 설명 (없으면 null) */
export const pickedPlaceSchema = placeDetailSchema.extend({ description: z.string().nullable() });
export type PickedPlaceDetail = z.infer<typeof pickedPlaceSchema>;

/* ── 장소 설명 (구글 장소 ID마다 하나, 가족 공용) ─────────────────── */

/** 구글 장소 ID (예: "ChIJ..."). 지도 링크의 query_place_id와 같은 값 */
export const placeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,300}$/);

export const placeDescriptionSchema = z.object({
  placeId: placeIdSchema,
  /** 없으면 null */
  description: z.string().nullable(),
});
export type PlaceDescription = z.infer<typeof placeDescriptionSchema>;

export const placeDescriptionInputSchema = z.object({
  description: z.string().trim().min(1).max(2000),
});
export type PlaceDescriptionInput = z.infer<typeof placeDescriptionInputSchema>;

/* ── 숙소 (여행마다, 일정의 장소 프리셋) ─────────────────────────── */

export const MAX_STAYS = 20;

/** 숙소 추가 입력: 장소 검색에서 고르거나 구글 지도 링크에서 꺼낸 값 */
/** 숙소 별칭: 가족이 부르는 이름. 빈 글자는 없음(null)으로 저장한다 */
const stayAlias = z.string().trim().max(50);

/** 묵는 기간이 맞는지: 둘 다 있거나 둘 다 없고, 체크아웃이 체크인보다 뒤 (여행 기간 안인지는 서버가 본다) */
function periodOk(v: { checkIn?: string | null; checkOut?: string | null }): boolean {
  const a = v.checkIn ?? null;
  const b = v.checkOut ?? null;
  return (a === null) === (b === null) && (a === null || b === null || b > a);
}
const periodMessage = "체크아웃은 체크인 다음 날 이후로, 둘을 함께 골라 주세요";

export const stayInputSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    alias: stayAlias.nullish(),
    address: z.string().max(300).nullish(),
    lat: latitude,
    lng: longitude,
    mapUrl: z.url().max(2000).nullish(),
    /** 묵는 기간 (선택): 체크인 날 */
    checkIn: z.iso.date().nullish(),
    /** 체크아웃 날 (체크인보다 뒤) */
    checkOut: z.iso.date().nullish(),
  })
  .refine(periodOk, { message: periodMessage, path: ["checkOut"] });
export type StayInput = z.infer<typeof stayInputSchema>;

export const staySchema = z.object({
  id: z.uuid(),
  tripId: tripIdSchema,
  name: z.string(),
  alias: z.string().nullable(),
  address: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  mapUrl: z.string().nullable(),
  /** 묵는 기간 (없으면 둘 다 null). 체크인 날 밤부터 체크아웃 전날 밤까지 묵는다 */
  checkIn: z.iso.date().nullable(),
  checkOut: z.iso.date().nullable(),
  createdAt: z.iso.datetime(),
});
export type Stay = z.infer<typeof staySchema>;

export const stayListSchema = z.object({ stays: z.array(staySchema) });

/**
 * 숙소 고치기: 별칭(null이나 빈 글자면 지우기)·묵는 기간. 빠진 필드는 그대로.
 * 기간은 체크인·체크아웃을 함께 보낸다 (둘 다 null이면 기간 지우기).
 */
export const stayPatchSchema = z
  .object({
    alias: stayAlias.nullable(),
    checkIn: z.iso.date().nullable(),
    checkOut: z.iso.date().nullable(),
  })
  .partial()
  .refine((v) => (v.checkIn === undefined) === (v.checkOut === undefined), {
    message: "체크인과 체크아웃은 함께 보내야 해요",
    path: ["checkOut"],
  })
  .refine(periodOk, { message: periodMessage, path: ["checkOut"] });
export type StayPatch = z.infer<typeof stayPatchSchema>;

/** 구글 지도 링크(공유 짧은 링크 포함)에서 꺼낸 장소. 이름이 링크에 없으면 null — 화면에서 입력한다 */
export const placeFromLinkSchema = z.object({
  name: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  mapUrl: z.url(),
});
export type PlaceFromLink = z.infer<typeof placeFromLinkSchema>;
