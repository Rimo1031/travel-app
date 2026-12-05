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

export const tripInputSchema = tripSchema
  .pick({ name: true, startDate: true, endDate: true, destinationName: true, timeZone: true })
  .extend({
    destinationLat: latitude.nullish(),
    destinationLng: longitude.nullish(),
  })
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

export const chatRoleSchema = z.enum(["user", "assistant"]);
export const chatMessageSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  role: chatRoleSchema,
  content: z.string().min(1).max(8000),
  createdAt: z.iso.datetime(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;
