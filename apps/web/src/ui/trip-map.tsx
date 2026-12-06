import { MapPinOff } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "./cn.ts";
import { type MapsLibs, useGoogleMaps } from "./google-maps.ts";

/*
 * 그날 일정 지도. 좌표가 있는 일정에 순서 번호 핀(보라 원)을 찍고, 순서대로 직선으로 잇는다.
 * 핀 번호는 목록의 순서 번호와 같다. 핀을 누르면 onSelect, activeId인 핀은 크게·진하게.
 * 설정(키·Map ID)이 없으면 아무것도 그리지 않는다.
 */

export type MapStop = { id: string; order: number; title: string; lat: number; lng: number };

const PRIMARY = "#6b4ce6";

export function TripMap({
  stops,
  center,
  activeId,
  onSelect,
  className,
}: {
  stops: MapStop[];
  /** 핀이 없을 때 보여 줄 곳 (여행지) */
  center: { lat: number; lng: number } | null;
  activeId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const { libs, error } = useGoogleMaps();
  if (libs === null && !error) return null; // 지도 설정이 없음
  if (error) {
    return (
      <div
        className={cn(
          "flex items-center justify-center gap-2 rounded-xl bg-subtle text-label text-ink-3",
          className,
        )}
      >
        <MapPinOff size={18} aria-hidden />
        지도를 불러오지 못했어요
      </div>
    );
  }
  if (!libs)
    return <div aria-hidden className={cn("animate-skeleton rounded-xl bg-muted", className)} />;
  return (
    <MapCanvas
      libs={libs}
      stops={stops}
      center={center}
      activeId={activeId}
      onSelect={onSelect}
      className={className}
    />
  );
}

function MapCanvas({
  libs,
  stops,
  center,
  activeId,
  onSelect,
  className,
}: {
  libs: MapsLibs;
  stops: MapStop[];
  center: { lat: number; lng: number } | null;
  activeId: string | null;
  onSelect: (id: string) => void;
  className?: string;
}) {
  const el = useRef<HTMLElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const line = useRef<google.maps.Polyline | null>(null);
  const markers = useRef(
    new Map<string, { marker: google.maps.marker.AdvancedMarkerElement; pin: HTMLElement }>(),
  );
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const activeRef = useRef(activeId);
  activeRef.current = activeId;

  // 지도는 한 번만 만든다
  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = new libs.Map(el.current, {
      mapId: libs.mapId,
      center: center ?? { lat: 37.5665, lng: 126.978 },
      zoom: 11,
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
      gestureHandling: "cooperative",
    });
  }, [libs, center]);

  // 날짜·순서가 바뀌면 핀과 선을 다시 그리고 모두 보이게 맞춘다
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const { marker } of markers.current.values()) marker.map = null;
    markers.current.clear();

    for (const s of stops) {
      const pin = document.createElement("div");
      pin.className = "trip-pin";
      pin.textContent = String(s.order);
      const marker = new libs.AdvancedMarkerElement({
        map: m,
        position: { lat: s.lat, lng: s.lng },
        content: pin,
        title: `${s.order}. ${s.title}`,
        gmpClickable: true,
      });
      marker.addListener("click", () => selectRef.current(s.id));
      markers.current.set(s.id, { marker, pin });
      if (s.id === activeRef.current) {
        pin.classList.add("is-active");
        marker.zIndex = 10;
      }
    }
    // 선은 매번 새로 만든다 (setPath가 Google 스크립트 안에서 실패하는 경우가 있어 쓰지 않는다)
    line.current?.setMap(null);
    line.current =
      stops.length > 1
        ? new libs.Polyline({
            map: m,
            path: stops.map((s) => ({ lat: s.lat, lng: s.lng })),
            geodesic: true,
            strokeColor: PRIMARY,
            strokeOpacity: 0.85,
            strokeWeight: 3,
          })
        : null;

    if (stops.length === 1) {
      const only = stops[0] as MapStop;
      m.setCenter({ lat: only.lat, lng: only.lng });
      m.setZoom(14);
    } else if (stops.length > 1) {
      const bounds = new libs.LatLngBounds();
      for (const s of stops) bounds.extend({ lat: s.lat, lng: s.lng });
      m.fitBounds(bounds, 48);
    } else if (center) {
      m.setCenter(center);
      m.setZoom(10);
    }
  }, [libs, stops, center]);

  // 강조
  useEffect(() => {
    for (const [id, { marker, pin }] of markers.current) {
      const on = id === activeId;
      pin.classList.toggle("is-active", on);
      marker.zIndex = on ? 10 : 1;
    }
  }, [activeId]);

  return (
    <section
      ref={el}
      aria-label="그날 일정 지도"
      className={cn("overflow-hidden rounded-xl bg-muted", className)}
    />
  );
}
