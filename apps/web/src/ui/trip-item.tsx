import type { ItemCategory, TripItem } from "@travel/shared";
import { BedDouble, Landmark, type LucideIcon, MapPin, TramFront, Utensils } from "lucide-react";

/* 일정 항목 표시에 함께 쓰는 조각: 분류 아이콘·이름, 장소 문구, 지도 링크, 날짜 형식 */

export const categories: Array<{ value: ItemCategory | null; label: string; Icon: LucideIcon }> = [
  { value: "meal", label: "식사", Icon: Utensils },
  { value: "sight", label: "관광", Icon: Landmark },
  { value: "transport", label: "이동", Icon: TramFront },
  { value: "stay", label: "숙소", Icon: BedDouble },
  { value: null, label: "기타", Icon: MapPin },
];

/** 분류 고르기 목록 (기타는 "other"로, 저장할 때 null) */
export const categoryOptions = categories.map((c) => ({
  value: (c.value ?? "other") as ItemCategory | "other",
  label: c.label,
  icon: c.Icon,
}));

export function categoryOf(value: ItemCategory | null) {
  return (
    categories.find((c) => c.value === value) ?? (categories[4] as (typeof categories)[number])
  );
}

export function CategoryIcon({ category }: { category: ItemCategory | null }) {
  const c = categoryOf(category);
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
      <c.Icon size={16} aria-hidden />
      <span className="sr-only">{c.label}</span>
    </span>
  );
}

/** 일정 목록에 보일 장소: 장소 이름만 (주소는 보이지 않는다). 제목과 같으면 null */
export function placeText(item: Pick<TripItem, "title" | "placeName">): string | null {
  const name = item.placeName?.trim();
  return name && name !== item.title.trim() ? name : null;
}

/** 지도 링크: 저장된 링크 → 좌표 → 장소 이름·주소 검색 순. 아무것도 없으면 null. */
export function mapHref(item: TripItem): string | null {
  if (item.mapUrl) return item.mapUrl;
  const query =
    item.placeLat != null && item.placeLng != null
      ? `${item.placeLat},${item.placeLng}`
      : (item.address ?? item.placeName);
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    : null;
}

/** "2027-03-02" → "3월 2일 화요일" (withWeekday=false면 "3월 2일") */
export function formatDate(date: string, withWeekday = true): string {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    ...(withWeekday ? { weekday: "long" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "2027-03-02" → "3.2 화" */
export function formatShortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short", timeZone: "UTC" }).format(d);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${weekday}`;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** 여행 기간의 날짜들 */
export function tripDates(startDate: string, endDate: string): string[] {
  const out: string[] = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 1)) out.push(d);
  return out;
}
