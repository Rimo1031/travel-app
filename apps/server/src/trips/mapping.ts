import type { Stay, Trip, TripItem } from "@travel/shared";
import type { StayRecord, TripItemRecord, TripRecord } from "../db/index.ts";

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
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function toTripItem(r: TripItemRecord): TripItem {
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
    memo: r.memo,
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
    createdAt: r.createdAt.toISOString(),
  };
}
