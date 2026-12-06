import { z } from "zod";
import { tripIdSchema } from "./trip.ts";

/* 여행 준비물과 가족 기본 목록 (docs/packing.md). */

/** 여행마다, 가족 기본 목록마다 최대 개수 */
export const MAX_PACKING_ITEMS = 200;
export const MAX_PACKING_QUANTITY = 99;

export const packingCategorySchema = z.enum([
  "documents",
  "clothing",
  "toiletries",
  "electronics",
  "medicine",
  "kids",
]);
export type PackingCategory = z.infer<typeof packingCategorySchema>;

/** 화면에 보이는 분류 순서와 이름 (null = 기타, 맨 끝) */
export const packingCategoryLabels: Record<PackingCategory, string> = {
  documents: "서류",
  clothing: "의류",
  toiletries: "세면",
  electronics: "전자기기",
  medicine: "약",
  kids: "아이",
};

const title = z.string().trim().min(1).max(100);
const quantity = z.int().min(1).max(MAX_PACKING_QUANTITY);
const memo = z.string().trim().max(500);

/** 중복 판단용 제목: 앞뒤 공백 제거, 대소문자 무시 */
export function packingTitleKey(t: string): string {
  return t.trim().toLowerCase();
}

export const packingItemSchema = z.object({
  id: z.uuid(),
  tripId: tripIdSchema,
  title: z.string(),
  /** 1이면 화면에 따로 표시하지 않는다 */
  quantity,
  /** null이면 기타 */
  category: packingCategorySchema.nullable(),
  memo: z.string().nullable(),
  position: z.int(),
  /** 챙길 사람 (같은 가족). null이면 공용 */
  assigneeId: z.uuid().nullable(),
  /** 챙김 표시 시각. null이면 아직 */
  checkedAt: z.iso.datetime().nullable(),
  checkedById: z.uuid().nullable(),
  updatedAt: z.iso.datetime(),
});
export type PackingItem = z.infer<typeof packingItemSchema>;

export const packingListSchema = z.object({ items: z.array(packingItemSchema) });

/** 준비물 추가. quantity를 빼면 1, 목록 맨 끝에 들어간다 */
export const packingItemInputSchema = z.object({
  title,
  quantity: quantity.optional(),
  category: packingCategorySchema.nullish(),
  memo: memo.nullish(),
  assigneeId: z.uuid().nullish(),
});
export type PackingItemInput = z.infer<typeof packingItemInputSchema>;

/** 준비물 고치기. 빠진 필드는 그대로, category·memo·assigneeId는 null이면 지운다 (메모는 빈 글자도) */
export const packingItemPatchSchema = z
  .object({
    title,
    quantity,
    category: packingCategorySchema.nullable(),
    memo: memo.nullable(),
    assigneeId: z.uuid().nullable(),
  })
  .partial();
export type PackingItemPatch = z.infer<typeof packingItemPatchSchema>;

/** 여행 준비물 순서: 모든 항목 id를 원하는 순서대로 (빠지거나 남는 id가 있으면 400) */
export const packingOrderSchema = z.object({
  ids: z.array(z.uuid()).max(MAX_PACKING_ITEMS),
});

/**
 * 앱에 들어 있는 추천 준비물. 가족 기본 목록이 비었을 때 시작점으로 쓴다 (가족 화면에서 더하기,
 * 여행 준비물로 바로 가져오기). 여행마다 다른 것(아이 용품, 옷 수량)은 넣지 않는다.
 */
export const recommendedPacking: ReadonlyArray<{
  title: string;
  category: PackingCategory | null;
}> = [
  { title: "여권", category: "documents" },
  { title: "신분증", category: "documents" },
  { title: "항공권·숙소 예약 확인", category: "documents" },
  { title: "카드·현금", category: "documents" },
  { title: "갈아입을 옷", category: "clothing" },
  { title: "속옷·양말", category: "clothing" },
  { title: "잠옷", category: "clothing" },
  { title: "겉옷", category: "clothing" },
  { title: "칫솔·치약", category: "toiletries" },
  { title: "세안용품", category: "toiletries" },
  { title: "선크림", category: "toiletries" },
  { title: "휴대폰 충전기", category: "electronics" },
  { title: "보조배터리", category: "electronics" },
  { title: "멀티 어댑터", category: "electronics" },
  { title: "상비약 (해열·소화·지사제)", category: "medicine" },
  { title: "밴드", category: "medicine" },
  { title: "우산", category: null },
  { title: "물티슈", category: null },
  { title: "지퍼백·비닐봉지", category: null },
];

/** 가져오기: 가족 기본 목록, 앱의 추천 목록, 또는 같은 가족의 다른 여행에서 */
export const packingImportSchema = z.discriminatedUnion("from", [
  z.object({ from: z.literal("template") }),
  z.object({ from: z.literal("recommended") }),
  z.object({ from: z.literal("trip"), tripId: tripIdSchema }),
]);
export type PackingImport = z.infer<typeof packingImportSchema>;

export const packingImportResultSchema = z.object({
  /** 새로 넣은 개수 */
  added: z.int(),
  /** 같은 제목이 있어 건너뛴 개수 */
  skipped: z.int(),
  items: z.array(packingItemSchema),
});
export type PackingImportResult = z.infer<typeof packingImportResultSchema>;

/* ── 가족 기본 목록 ── */

export const packingTemplateItemSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  quantity,
  category: packingCategorySchema.nullable(),
  memo: z.string().nullable(),
  position: z.int(),
});
export type PackingTemplateItem = z.infer<typeof packingTemplateItemSchema>;

export const packingTemplateSchema = z.object({ items: z.array(packingTemplateItemSchema) });

/** 기본 목록 통째로 바꾸기: 이 순서 그대로 저장한다. 같은 제목이 둘이면 400 */
export const packingTemplateInputSchema = z.object({
  items: z
    .array(
      z.object({
        title,
        quantity: quantity.optional(),
        category: packingCategorySchema.nullish(),
        memo: memo.nullish(),
      }),
    )
    .max(MAX_PACKING_ITEMS)
    .refine((items) => new Set(items.map((i) => packingTitleKey(i.title))).size === items.length, {
      message: "같은 이름의 준비물이 있어요",
    }),
});
export type PackingTemplateInput = z.infer<typeof packingTemplateInputSchema>;
