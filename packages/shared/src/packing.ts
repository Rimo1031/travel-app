import { z } from "zod";
import { tripIdSchema } from "./trip.ts";

/* 여행 준비물과 가족 기본 목록 (docs/packing.md). */

/** 여행마다, 가족 기본 목록마다 최대 개수 */
export const MAX_PACKING_ITEMS = 200;
export const MAX_PACKING_QUANTITY = 99;

export const packingCategorySchema = z.enum([
  "todo",
  "essentials",
  "clothing",
  "toiletries",
  "electronics",
  "extras",
]);
export type PackingCategory = z.infer<typeof packingCategorySchema>;

/** 화면에 보이는 분류 순서와 이름 (null = 기타, 맨 끝). '할 일'은 물건이 아니라 떠나기 전에 해 둘 일 */
export const packingCategoryLabels: Record<PackingCategory, string> = {
  todo: "할 일",
  essentials: "필수품",
  clothing: "의류",
  toiletries: "위생용품",
  electronics: "전자기기",
  extras: "있으면 좋은 것",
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
  /** 돌아올 때 다시 챙김 표시 (출발할 때 체크와 따로). null이면 아직 */
  returnCheckedAt: z.iso.datetime().nullable(),
  returnCheckedById: z.uuid().nullable(),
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

/**
 * 체크 단계: out = 출발할 때 챙기기, return = 돌아올 때 다시 챙기기 (숙소를 떠날 때·귀국할 때).
 * 돌아올 때 목록에는 '할 일'이 없다 (packingOnReturn)
 */
export const packingLegSchema = z.enum(["out", "return"]);
export type PackingLeg = z.infer<typeof packingLegSchema>;
export const packingLegQuerySchema = z.object({ leg: packingLegSchema.default("out") });

/** 돌아올 때 다시 챙길 항목인지: 할 일이 아닌 것 (분류 없음 포함) */
export function packingOnReturn(item: { category: PackingCategory | null }): boolean {
  return item.category !== "todo";
}

/** 체크 모두 풀기 결과: 푼 개수 */
export const packingUncheckResultSchema = z.object({ unchecked: z.int().min(0) });

/** 비우기 결과: 지운 개수 */
export const packingClearResultSchema = z.object({ deleted: z.int().min(0) });

/** 여행 준비물 순서: 모든 항목 id를 원하는 순서대로 (빠지거나 남는 id가 있으면 400) */
export const packingOrderSchema = z.object({
  ids: z.array(z.uuid()).max(MAX_PACKING_ITEMS),
});

/**
 * 앱에 들어 있는 추천 준비물 (분류 순서대로, 수량 1). 가족 기본 목록이 비었을 때 시작점으로 쓴다
 * (가족 화면에서 채우기, 여행 준비물로 바로 가져오기).
 */
export const recommendedPacking: ReadonlyArray<{
  title: string;
  category: PackingCategory | null;
}> = [
  { title: "항공권 예약", category: "todo" },
  { title: "숙소 예약", category: "todo" },
  { title: "여권 남은 기간 확인", category: "todo" },
  { title: "비자 확인", category: "todo" },
  { title: "여행자 보험 가입", category: "todo" },
  { title: "eSIM/로밍 준비", category: "todo" },
  { title: "환전", category: "todo" },
  { title: "여권", category: "essentials" },
  { title: "바우처", category: "essentials" },
  { title: "트래블카드", category: "essentials" },
  { title: "현금", category: "essentials" },
  { title: "보조배터리", category: "essentials" },
  { title: "돼지코", category: "essentials" },
  { title: "상비약", category: "essentials" },
  { title: "속옷/양말", category: "clothing" },
  { title: "잠옷", category: "clothing" },
  { title: "겉옷", category: "clothing" },
  { title: "신발", category: "clothing" },
  { title: "모자", category: "clothing" },
  { title: "세면도구", category: "toiletries" },
  { title: "칫솔/치약", category: "toiletries" },
  { title: "화장품", category: "toiletries" },
  { title: "선크림", category: "toiletries" },
  { title: "물티슈", category: "toiletries" },
  { title: "손 소독제", category: "toiletries" },
  { title: "이어폰", category: "electronics" },
  { title: "충전기", category: "electronics" },
  { title: "지퍼백", category: "extras" },
  { title: "우산", category: "extras" },
  { title: "장바구니", category: "extras" },
  { title: "펜/수첩", category: "extras" },
];

/** 가져오기: 가족 기본 목록, 앱의 추천 목록, 또는 같은 가족의 다른 여행에서 */
/** replace: 지금 준비물을 모두 지우고 가져온 것으로 다시 채운다 (초기화). 기본은 뒤에 덧붙이기 */
const replace = { replace: z.boolean().default(false) };
export const packingImportSchema = z.discriminatedUnion("from", [
  z.object({ from: z.literal("template"), ...replace }),
  z.object({ from: z.literal("recommended"), ...replace }),
  z.object({ from: z.literal("trip"), tripId: tripIdSchema, ...replace }),
]);
/** 보낼 때는 replace를 빼도 된다 (기본 false) */
export type PackingImport = z.input<typeof packingImportSchema>;

export const packingImportResultSchema = z.object({
  /** 새로 넣은 개수 */
  added: z.int(),
  /** 같은 제목이 있어 건너뛴 개수 */
  skipped: z.int(),
  /** 초기화(replace)로 지운 개수. 덧붙이기면 0 */
  removed: z.int(),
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
