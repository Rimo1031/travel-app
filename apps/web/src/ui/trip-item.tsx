import { DESCRIBED_CATEGORIES, type ItemCategory, type TripItem } from "@travel/shared";
import {
  BedDouble,
  Coffee,
  FerrisWheel,
  Landmark,
  type LucideIcon,
  MapIcon,
  MapPin,
  Navigation,
  ShoppingBag,
  TramFront,
  Utensils,
} from "lucide-react";

/* 일정 항목 표시에 함께 쓰는 조각: 분류 아이콘·이름, 장소 문구, 지도 링크, 날짜 형식 */

export const categories: Array<{ value: ItemCategory | null; label: string; Icon: LucideIcon }> = [
  { value: "meal", label: "식사", Icon: Utensils },
  { value: "cafe", label: "카페", Icon: Coffee },
  { value: "sight", label: "관광", Icon: Landmark },
  { value: "activity", label: "체험", Icon: FerrisWheel },
  { value: "shopping", label: "쇼핑", Icon: ShoppingBag },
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
    categories.find((c) => c.value === value) ??
    (categories.find((c) => c.value === null) as (typeof categories)[number])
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

/** 장소 이름: 제목과 같으면 null (제목이 이미 보여 준다) */
function placeText(item: Pick<TripItem, "title" | "placeName">): string | null {
  const name = item.placeName?.trim();
  return name && name !== item.title.trim() ? name : null;
}

/**
 * 제목 아래 한 줄: 장소 설명 → 장소 이름(제목과 다를 때) → 주소 중 앞에서부터 있는 하나만.
 * 설명은 두 줄까지, 이름·주소는 한 줄. 버튼 안에서도 쓰도록 span(block)으로 그린다.
 */
export function ItemPlaceLine({
  item,
}: {
  item: Pick<TripItem, "title" | "placeName" | "address" | "placeDescription">;
}) {
  const description = item.placeDescription?.trim();
  if (description) {
    return (
      <span className="mt-0.5 line-clamp-2 block text-label text-pretty text-ink-3">
        {description}
      </span>
    );
  }
  const text = placeText(item) ?? (item.address?.trim() || null);
  return text ? <span className="mt-0.5 block truncate text-label text-ink-3">{text}</span> : null;
}

/** 설명을 서버가 만들고 있을 법한 항목이 있는지: 식사·관광 장소인데 설명이 없고 방금 저장됐다 */
export function awaitingDescription(items: TripItem[], now = Date.now()): boolean {
  return items.some(
    (i) =>
      i.placeId &&
      !i.placeDescription &&
      i.category &&
      DESCRIBED_CATEGORIES.includes(i.category) &&
      now - Date.parse(i.updatedAt) < 90_000,
  );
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

/**
 * 구글 지도 대중교통 길찾기: 현위치 → 이 장소. origin을 비우면 구글 지도가 현위치에서 출발한다.
 * 구글 장소 ID가 있으면 그것으로(이름을 함께 넣어야 한다), 없으면 좌표 → 주소·이름으로 찾는다.
 * https://developers.google.com/maps/documentation/urls/get-started#directions-action
 */
export function directionsHref(
  item: Pick<TripItem, "title" | "placeName" | "placeId" | "placeLat" | "placeLng" | "address">,
): string | null {
  const name = item.placeName?.trim() || item.title;
  const destination = item.placeId
    ? name
    : item.placeLat != null && item.placeLng != null
      ? `${item.placeLat},${item.placeLng}`
      : item.address?.trim() || item.placeName?.trim() || null;
  if (!destination) return null;
  const params = new URLSearchParams({
    api: "1",
    destination,
    ...(item.placeId ? { destination_place_id: item.placeId } : {}),
    travelmode: "transit",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** 아이콘만 있는 링크: 40px 누름 영역, 18px 아이콘 */
const linkClass =
  "flex size-10 shrink-0 items-center justify-center rounded-md text-primary-ink transition-colors duration-150 hover:bg-primary-soft";

/** 일정 줄 오른쪽: 지도에서 보기 + 현위치에서 길찾기 아이콘 (장소가 있을 때만). 모바일은 위아래로 쌓고, md(태블릿·웹) 이상은 가로 */
export function PlaceLinks({ item }: { item: TripItem }) {
  const map = mapHref(item);
  const directions = directionsHref(item);
  if (!map && !directions) return null;
  return (
    <span className="flex shrink-0 flex-col items-center md:flex-row">
      {map && (
        <a
          href={map}
          target="_blank"
          rel="noreferrer"
          title="지도"
          aria-label={`${item.title} 지도에서 보기 (새 창)`}
          className={linkClass}
        >
          <MapIcon size={18} aria-hidden />
        </a>
      )}
      {directions && (
        <a
          href={directions}
          target="_blank"
          rel="noreferrer"
          title="길찾기"
          aria-label={`${item.title} 길찾기: 현위치에서 대중교통 (구글 지도, 새 창)`}
          className={linkClass}
        >
          <Navigation size={18} aria-hidden />
        </a>
      )}
    </span>
  );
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
