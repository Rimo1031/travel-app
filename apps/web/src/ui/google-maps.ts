import { useQuery } from "@tanstack/react-query";
import { type MapsConfig, mapsConfigSchema } from "@travel/shared";
import { apiGet } from "../api.ts";

/*
 * 구글 지도 스크립트(Maps JavaScript API)를 한 번만 불러온다.
 * 키는 로그인한 사람에게만 /api/maps/config 로 받는다 (HTTP 리퍼러로 제한된 브라우저 키, 번들에 넣지 않음).
 */

let loading: Promise<void> | null = null;

function loadScript(apiKey: string): Promise<void> {
  if (typeof window.google?.maps?.importLibrary === "function") return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const callback = "__tripinMapsReady";
    (window as unknown as Record<string, () => void>)[callback] = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key: apiKey,
      v: "weekly",
      loading: "async",
      language: "ko",
      region: "KR",
      callback,
    })}`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      reject(new Error("구글 지도 스크립트를 불러오지 못했어요"));
    };
    document.head.append(s);
  });
  return loading;
}

export type MapsLibs = {
  Map: typeof google.maps.Map;
  Polyline: typeof google.maps.Polyline;
  LatLngBounds: typeof google.maps.LatLngBounds;
  AdvancedMarkerElement: typeof google.maps.marker.AdvancedMarkerElement;
  mapId: string;
};

/** 지도 라이브러리. 설정이 없으면 null(지도 숨김), 불러오는 중이면 undefined. */
export function useGoogleMaps(): { libs: MapsLibs | null | undefined; error: boolean } {
  const config = useQuery({
    queryKey: ["maps-config"],
    queryFn: () => apiGet("/api/maps/config", mapsConfigSchema),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const libs = useQuery({
    queryKey: ["maps-libs", config.data?.available],
    enabled: config.data?.available === true,
    staleTime: Number.POSITIVE_INFINITY,
    retry: 1,
    queryFn: async (): Promise<MapsLibs> => {
      const c = config.data as Extract<MapsConfig, { available: true }>;
      await loadScript(c.apiKey);
      const [{ Map: MapClass, Polyline }, { LatLngBounds }, { AdvancedMarkerElement }] =
        await Promise.all([
          google.maps.importLibrary("maps") as Promise<google.maps.MapsLibrary>,
          google.maps.importLibrary("core") as Promise<google.maps.CoreLibrary>,
          google.maps.importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
        ]);
      return { Map: MapClass, Polyline, LatLngBounds, AdvancedMarkerElement, mapId: c.mapId };
    },
  });

  if (config.isError || libs.isError) return { libs: null, error: true };
  if (config.data && !config.data.available) return { libs: null, error: false };
  return { libs: libs.data, error: false };
}
