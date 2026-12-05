import { z } from "zod";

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

export const tripSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(100),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  destinationName: z.string().min(1).max(100),
  destinationLat: latitude.nullable(),
  destinationLng: longitude.nullable(),
  /** IANA 시간대, 예: "Asia/Seoul" */
  timeZone: z.string().min(1),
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

/** 여행 만들기·수정 입력. 수정은 전체를 다시 보낸다. 기간을 줄이면 범위 밖 일정은 서버에서 삭제된다. */
export const tripInputSchema = tripSchema
  .pick({ name: true, startDate: true, endDate: true, destinationName: true, timeZone: true })
  .extend({
    destinationLat: latitude.nullish(),
    destinationLng: longitude.nullish(),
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

export const itemCategorySchema = z.enum(["meal", "sight", "transport", "stay"]);
export type ItemCategory = z.infer<typeof itemCategorySchema>;

export const tripItemSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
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
  memo: z.string().max(2000).nullable(),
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

export const chatRoleSchema = z.enum(["user", "assistant"]);
export const chatMessageSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  role: chatRoleSchema,
  content: z.string().min(1).max(8000),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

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
  familyName: z.string(),
});
export type Me = z.infer<typeof meSchema>;

export const tripListSchema = z.object({ trips: z.array(tripSchema) });
export const tripUpdateResultSchema = z.object({
  trip: tripSchema,
  /** 기간이 줄어 함께 지워진 일정 수 */
  removedItemCount: z.int().min(0),
});
export type TripUpdateResult = z.infer<typeof tripUpdateResultSchema>;
export const tripItemListSchema = z.object({ items: z.array(tripItemSchema) });
