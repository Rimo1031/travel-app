import type {
  CurrencyCode,
  Expense,
  PackingItem,
  PackingTemplateItem,
  Stay,
  Trip,
  TripItem,
} from "@travel/shared";
import type {
  ExpenseRecord,
  PackingItemRecord,
  PackingTemplateItemRecord,
  StayRecord,
  TripItemRecord,
  TripRecord,
} from "../db/index.ts";

/** "YYYY-MM-DD" → DB DATE 값 (UTC 자정). */
export function toDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

/** DB DATE 값 → "YYYY-MM-DD" */
export function fromDbDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toTrip(r: TripRecord): Trip {
  return {
    id: r.id,
    name: r.name,
    startDate: fromDbDate(r.startDate),
    endDate: fromDbDate(r.endDate),
    destinationName: r.destinationName,
    destinationLat: r.destinationLat,
    destinationLng: r.destinationLng,
    timeZone: r.timeZone,
    // DB CHECK와 입력 검증으로 지원 통화만 들어온다
    currency: r.currency as CurrencyCode,
    fxRate: r.fxRate,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

/** description: 장소 설명 (place_description). 찾아 붙이는 건 places.ts의 toTripItems */
export function toTripItem(r: TripItemRecord, description?: string): TripItem {
  return {
    id: r.id,
    tripId: r.tripId,
    date: fromDbDate(r.date),
    position: r.position,
    title: r.title,
    category: r.category,
    placeName: r.placeName,
    address: r.address,
    placeLat: r.placeLat,
    placeLng: r.placeLng,
    mapUrl: r.mapUrl,
    placeId: r.placeId,
    placeDescription: description ?? null,
    memo: r.memo,
    visitedAt: r.visitedAt?.toISOString() ?? null,
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toStay(r: StayRecord): Stay {
  return {
    id: r.id,
    tripId: r.tripId,
    name: r.name,
    alias: r.alias,
    address: r.address,
    lat: r.lat,
    lng: r.lng,
    mapUrl: r.mapUrl,
    checkIn: r.checkIn ? fromDbDate(r.checkIn) : null,
    checkOut: r.checkOut ? fromDbDate(r.checkOut) : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export function toExpense(r: ExpenseRecord): Expense {
  return {
    id: r.id,
    tripId: r.tripId,
    date: r.date ? fromDbDate(r.date) : null,
    paidOn: r.paidOn ? fromDbDate(r.paidOn) : null,
    amount: r.amount,
    currency: r.currency as CurrencyCode,
    krwAmount: r.krwAmount,
    fxRate: r.fxRate,
    krwManual: r.krwManual,
    category: r.category,
    title: r.title,
    payment: r.payment,
    tripItemId: r.tripItemId,
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toPackingItem(r: PackingItemRecord): PackingItem {
  return {
    id: r.id,
    tripId: r.tripId,
    title: r.title,
    quantity: r.quantity,
    category: r.category,
    memo: r.memo,
    position: r.position,
    assigneeId: r.assigneeId,
    checkedAt: r.checkedAt ? r.checkedAt.toISOString() : null,
    checkedById: r.checkedById,
    returnCheckedAt: r.returnCheckedAt ? r.returnCheckedAt.toISOString() : null,
    returnCheckedById: r.returnCheckedById,
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toPackingTemplateItem(r: PackingTemplateItemRecord): PackingTemplateItem {
  return {
    id: r.id,
    title: r.title,
    quantity: r.quantity,
    category: r.category,
    memo: r.memo,
    position: r.position,
  };
}
