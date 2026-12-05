import { z } from "zod";

/** 일정 항목(item) 하나. 예시 스키마이며 실제 필드는 일정 기능을 만들 때 확정한다. */
export const tripItemSchema = z.object({
  id: z.uuid(),
  tripId: z.uuid(),
  title: z.string().min(1).max(200),
  date: z.iso.date(),
  startTime: z.iso.time({ precision: -1 }).optional(),
  place: z.string().max(200).optional(),
  memo: z.string().max(2000).optional(),
});

export type TripItem = z.infer<typeof tripItemSchema>;
