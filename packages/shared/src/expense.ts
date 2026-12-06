import { z } from "zod";
import { currencySchema, MAX_MINOR } from "./money.ts";
import { tripIdSchema } from "./trip.ts";

/* 여행 경비 (docs/expenses.md). 금액은 통화의 최소 단위 정수, 원화 금액은 원 단위 정수. */

export const expenseCategorySchema = z.enum(["meal", "transport", "stay", "sight", "shopping"]);
export type ExpenseCategory = z.infer<typeof expenseCategorySchema>;

export const paymentMethodSchema = z.enum(["cash", "card"]);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

const minorAmount = z.int().min(1).max(MAX_MINOR);
const fxRate = z.number().positive().max(1_000_000);

export const expenseSchema = z.object({
  id: z.uuid(),
  tripId: tripIdSchema,
  date: z.iso.date(),
  amount: minorAmount,
  currency: currencySchema,
  krwAmount: z.int().min(0),
  /** 적용한 환율: 1단위 = n원 */
  fxRate: z.number().positive(),
  /** 원화 금액을 직접 고쳤는지 (카드 실제 청구액) */
  krwManual: z.boolean(),
  /** null이면 기타 */
  category: expenseCategorySchema.nullable(),
  title: z.string().min(1).max(200),
  payment: paymentMethodSchema,
  tripItemId: z.uuid().nullable(),
  updatedAt: z.iso.datetime(),
});
export type Expense = z.infer<typeof expenseSchema>;

export const expenseListSchema = z.object({ expenses: z.array(expenseSchema) });

/** 경비 추가. fxRate를 주지 않으면 서버가 고른다 (원화 1 → 내 환율 → 자동 환율) */
export const expenseInputSchema = z.object({
  date: z.iso.date(),
  amount: minorAmount,
  currency: currencySchema,
  category: expenseCategorySchema.nullish(),
  title: z.string().trim().min(1).max(200),
  payment: paymentMethodSchema,
  tripItemId: z.uuid().nullish(),
  fxRate: fxRate.optional(),
});
export type ExpenseInput = z.infer<typeof expenseInputSchema>;

/**
 * 경비 고치기. 빠진 필드는 그대로.
 * krwAmount: 숫자면 직접 고친 원화(카드 실제 청구액), null이면 다시 환율로 계산.
 * 금액·통화·환율이 바뀌면 직접 고친 원화가 아닐 때만 원화를 다시 계산한다.
 */
export const expensePatchSchema = z
  .object({
    date: z.iso.date(),
    amount: minorAmount,
    currency: currencySchema,
    category: expenseCategorySchema.nullable(),
    title: z.string().trim().min(1).max(200),
    payment: paymentMethodSchema,
    tripItemId: z.uuid().nullable(),
    fxRate,
    krwAmount: z.int().min(0).max(MAX_MINOR).nullable(),
  })
  .partial();
export type ExpensePatch = z.infer<typeof expensePatchSchema>;

/** 지금 적용할 환율과 출처: fixed(원화) · trip(내 환율) · market(자동, 기준 시각 asOf) */
export const fxQuoteSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    currency: currencySchema,
    rate: z.number().positive(),
    source: z.enum(["fixed", "trip", "market"]),
    asOf: z.iso.datetime().nullable(),
  }),
  z.object({ available: z.literal(false), currency: currencySchema }),
]);
export type FxQuote = z.infer<typeof fxQuoteSchema>;
