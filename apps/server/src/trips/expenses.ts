import {
  type CurrencyCode,
  type Expense,
  type ExpenseInput,
  type ExpensePatch,
  type FxQuote,
  krwOf,
} from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma } from "../db/index.ts";
import { TripsRuleError } from "./errors.ts";
import { assertInTrip } from "./items.ts";
import { toDbDate, toExpense } from "./mapping.ts";

// 여행 경비 (docs/expenses.md). 모든 접근은 경비 → 여행 → scope.familyId로 한정한다.

/** 자동 환율: 그 통화 1단위 = n원 (받지 못하면 null). 라우트가 fx 모듈로 만들어 넘긴다. */
export type MarketRate = (currency: CurrencyCode) => Promise<{ rate: number; asOf: string } | null>;

type TripFx = { currency: string; fxRate: number | null };

/** 적용할 환율: 원화 1 → 여행의 현지 통화이고 내 환율이 있으면 그 값 → 자동 환율 */
async function quote(trip: TripFx, currency: CurrencyCode, market: MarketRate): Promise<FxQuote> {
  if (currency === "KRW")
    return { available: true, currency, rate: 1, source: "fixed", asOf: null };
  if (trip.currency === currency && trip.fxRate) {
    return { available: true, currency, rate: trip.fxRate, source: "trip", asOf: null };
  }
  const m = await market(currency);
  return m
    ? { available: true, currency, rate: m.rate, source: "market", asOf: m.asOf }
    : { available: false, currency };
}

async function rateFor(
  trip: TripFx,
  currency: CurrencyCode,
  given: number | undefined,
  market: MarketRate,
): Promise<number> {
  if (currency === "KRW") return 1;
  if (given) return given;
  const q = await quote(trip, currency, market);
  if (!q.available) {
    throw new TripsRuleError("fx_unavailable", "환율을 받지 못했어요. 환율을 직접 입력해 주세요");
  }
  return q.rate;
}

/** 이 여행에 지금 적용할 환율. 여행이 없으면 null. */
export async function getFxQuote(
  scope: FamilyScope,
  tripId: string,
  currency: CurrencyCode,
  market: MarketRate,
): Promise<FxQuote | null> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { currency: true, fxRate: true },
  });
  return trip ? quote(trip, currency, market) : null;
}

/** 여행의 경비 (날짜·기록 순). 여행이 없으면 null. */
export async function listExpenses(scope: FamilyScope, tripId: string): Promise<Expense[] | null> {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { id: true },
  });
  if (!trip) return null;
  const rows = await prisma.expense.findMany({
    where: { tripId: trip.id },
    // 준비 경비(날짜 없음)가 먼저, 그 안에서는 결제일 순
    orderBy: [
      { date: { sort: "asc", nulls: "first" } },
      { paidOn: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
      { id: "asc" },
    ],
  });
  return rows.map(toExpense);
}

async function assertItemInTrip(tripId: string, itemId: string | null | undefined) {
  if (!itemId) return;
  const item = await prisma.tripItem.findFirst({
    where: { id: itemId, tripId },
    select: { id: true },
  });
  if (!item) throw new TripsRuleError("item_not_in_trip", "이 여행의 일정이 아니에요");
}

/** 경비를 추가한다. 여행이 없으면 null. 기간 밖 날짜·다른 여행의 일정·환율 없음은 TripsRuleError. */
export async function createExpense(
  scope: FamilyScope,
  tripId: string,
  input: ExpenseInput,
  market: MarketRate,
): Promise<Expense | null> {
  const trip = await prisma.trip.findFirst({ where: { id: tripId, familyId: scope.familyId } });
  if (!trip) return null;
  if (input.date) assertInTrip(trip, input.date);
  await assertItemInTrip(trip.id, input.date ? input.tripItemId : null);
  const fxRate = await rateFor(trip, input.currency, input.fxRate, market);
  const row = await prisma.expense.create({
    data: {
      tripId: trip.id,
      date: input.date ? toDbDate(input.date) : null,
      paidOn: !input.date && input.paidOn ? toDbDate(input.paidOn) : null,
      amount: input.amount,
      currency: input.currency,
      fxRate,
      krwAmount: krwOf(input.amount, input.currency, fxRate),
      category: input.category ?? null,
      title: input.title,
      payment: input.payment,
      tripItemId: input.date ? (input.tripItemId ?? null) : null,
      createdById: scope.userId,
      updatedById: scope.userId,
    },
  });
  return toExpense(row);
}

/**
 * 경비를 고친다. 없으면 null.
 * 원화: krwAmount가 숫자면 직접 고친 값으로 고정, null이면 환율로 다시 계산.
 * 그 밖에 금액·통화·환율이 바뀌면, 직접 고친 원화가 아닐 때만 다시 계산한다.
 * 통화를 바꾸고 환율을 주지 않으면 새 통화의 환율을 다시 고른다.
 */
export async function updateExpense(
  scope: FamilyScope,
  expenseId: string,
  patch: ExpensePatch,
  market: MarketRate,
): Promise<Expense | null> {
  const found = await prisma.expense.findFirst({
    where: { id: expenseId, trip: { familyId: scope.familyId } },
    include: { trip: true },
  });
  if (!found) return null;
  if (patch.date) assertInTrip(found.trip, patch.date);
  // 준비 경비(바꾼 뒤 날짜 없음)는 일정 연결 없음, 여행 중 경비는 결제일 없음
  const isPrep = patch.date === undefined ? found.date === null : patch.date === null;
  if (isPrep && patch.tripItemId) {
    throw new TripsRuleError("item_not_in_trip", "준비 경비는 일정에 연결하지 않아요");
  }
  if (!isPrep && patch.paidOn) {
    throw new TripsRuleError("date_out_of_range", "결제일은 준비 경비에만 적어요");
  }
  await assertItemInTrip(found.tripId, patch.tripItemId);

  const currency = patch.currency ?? (found.currency as CurrencyCode);
  const amount = patch.amount ?? found.amount;
  const currencyChanged = patch.currency !== undefined && patch.currency !== found.currency;
  const fxRate =
    patch.fxRate ??
    (currencyChanged ? await rateFor(found.trip, currency, undefined, market) : found.fxRate);

  let krwManual = found.krwManual;
  let krwAmount = found.krwAmount;
  if (patch.krwAmount !== undefined) {
    krwManual = patch.krwAmount !== null;
    krwAmount = patch.krwAmount ?? krwOf(amount, currency, fxRate);
  } else if (!krwManual) {
    krwAmount = krwOf(amount, currency, fxRate);
  }

  const { krwAmount: _k, fxRate: _f, date, paidOn, ...rest } = patch;
  const row = await prisma.expense.update({
    where: { id: found.id },
    data: {
      ...rest,
      ...(date !== undefined ? { date: date ? toDbDate(date) : null } : {}),
      ...(isPrep
        ? {
            tripItemId: null,
            ...(paidOn !== undefined ? { paidOn: paidOn ? toDbDate(paidOn) : null } : {}),
          }
        : { paidOn: null }),
      amount,
      currency,
      fxRate,
      krwAmount,
      krwManual,
      updatedById: scope.userId,
    },
  });
  return toExpense(row);
}

export async function deleteExpense(scope: FamilyScope, expenseId: string): Promise<boolean> {
  const { count } = await prisma.expense.deleteMany({
    where: { id: expenseId, trip: { familyId: scope.familyId } },
  });
  return count > 0;
}
