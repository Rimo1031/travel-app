import type { ItemCategory, PlaceDetail, PlaceSuggestion } from "@travel/shared";
import { z } from "zod";

/*
 * Google Places API (New)로 장소를 검색한다. 키는 서버에만 있고, 화면은 우리 API를 거친다.
 * - 자동완성: POST https://places.googleapis.com/v1/places:autocomplete
 * - 상세:     GET  https://places.googleapis.com/v1/places/{placeId}  (X-Goog-FieldMask 필수)
 * 비용: 상세는 Essentials 필드(location, formattedAddress)만 요청한다. 이름은 자동완성의 mainText,
 * 지도 링크는 공식 URL 형식으로 만든다(displayName·googleMapsUri는 Pro SKU라 요청하지 않는다).
 * 자동완성 여러 번과 상세 1번에 같은 sessionToken을 넘겨 한 세션으로 과금되게 한다.
 */

const BASE = "https://places.googleapis.com/v1";

const autocompleteResponse = z.object({
  suggestions: z
    .array(
      z.object({
        placePrediction: z
          .object({
            placeId: z.string(),
            text: z.object({ text: z.string() }),
            structuredFormat: z
              .object({
                mainText: z.object({ text: z.string() }),
                secondaryText: z.object({ text: z.string() }).optional(),
              })
              .optional(),
            types: z.array(z.string()).optional(),
          })
          .optional(),
      }),
    )
    .default([]),
});

const detailResponse = z.object({
  formattedAddress: z.string().optional(),
  location: z.object({ latitude: z.number(), longitude: z.number() }),
});

export type PlacesClient = {
  autocomplete(p: {
    input: string;
    sessionToken: string;
    near?: { lat: number; lng: number } | null;
    /** region이면 도시·지역·나라만 ("(regions)") */
    scope?: "any" | "region";
  }): Promise<PlaceSuggestion[] | null>;
  /** name은 자동완성에서 고른 이름(화면이 넘긴다) */
  detail(p: { placeId: string; sessionToken: string; name: string }): Promise<PlaceDetail | null>;
};

export function createPlacesClient(options: {
  apiKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): PlacesClient {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 5_000;
  const headers = (fieldMask: string) => ({
    "content-type": "application/json",
    "x-goog-api-key": options.apiKey,
    "x-goog-fieldmask": fieldMask,
  });

  return {
    async autocomplete({ input, sessionToken, near, scope = "any" }) {
      try {
        const res = await doFetch(`${BASE}/places:autocomplete`, {
          method: "POST",
          headers: headers(
            "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types",
          ),
          body: JSON.stringify({
            input,
            sessionToken,
            languageCode: "ko",
            ...(scope === "region" ? { includedPrimaryTypes: ["(regions)"] } : {}),
            ...(near
              ? {
                  locationBias: {
                    circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50_000 },
                  },
                }
              : {}),
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return null;
        const body = autocompleteResponse.parse(await res.json());
        return body.suggestions.flatMap(({ placePrediction: p }) =>
          p
            ? [
                {
                  placeId: p.placeId,
                  name: p.structuredFormat?.mainText.text ?? p.text.text,
                  address: p.structuredFormat?.secondaryText?.text ?? null,
                  category: categoryFromTypes(p.types ?? []),
                },
              ]
            : [],
        );
      } catch {
        return null;
      }
    },

    async detail({ placeId, sessionToken, name }) {
      try {
        const url = new URL(`${BASE}/places/${encodeURIComponent(placeId)}`);
        url.search = new URLSearchParams({ languageCode: "ko", sessionToken }).toString();
        const res = await doFetch(url, {
          headers: headers("location,formattedAddress"),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) return null;
        const body = detailResponse.parse(await res.json());
        return {
          placeId,
          name,
          address: body.formattedAddress ?? null,
          lat: body.location.latitude,
          lng: body.location.longitude,
          mapUrl: mapsUrl(name, placeId),
        };
      } catch {
        return null;
      }
    },
  };
}

/** 구글 지도 공식 URL 형식: https://developers.google.com/maps/documentation/urls/get-started#search-action */
export function mapsUrl(name: string, placeId: string): string {
  const u = new URL("https://www.google.com/maps/search/");
  u.search = new URLSearchParams({ api: "1", query: name, query_place_id: placeId }).toString();
  return u.toString();
}

/**
 * 구글 장소 유형 → 일정 분류. 앞의 규칙이 먼저 (숙소 > 이동 > 식사 > 관광). 모르면 null(기타).
 * https://developers.google.com/maps/documentation/places/web-service/place-types
 */
export function categoryFromTypes(types: string[]): ItemCategory | null {
  const has = (re: RegExp) => types.some((t) => re.test(t));
  if (
    has(
      /^(lodging|hotel|motel|resort_hotel|hostel|guest_house|bed_and_breakfast|campground|inn|cottage|private_guest_room|extended_stay_hotel|farmstay|budget_japanese_inn|japanese_inn)$/,
    )
  )
    return "stay";
  if (
    has(
      /^(airport|train_station|subway_station|bus_station|bus_stop|transit_station|transit_depot|ferry_terminal|light_rail_station|taxi_stand|car_rental|international_airport|heliport)$/,
    )
  )
    return "transport";
  if (
    has(
      /(restaurant|cafe|coffee_shop|bakery|bar|food|meal_takeaway|meal_delivery|diner|dessert_shop|ice_cream_shop|tea_house|pub|food_court|brunch|steak_house|ramen|sushi)/,
    )
  )
    return "meal";
  if (
    has(
      /^(tourist_attraction|museum|park|national_park|amusement_park|aquarium|zoo|art_gallery|beach|church|hindu_temple|mosque|synagogue|historical_landmark|monument|cultural_landmark|plaza|garden|botanical_garden|hiking_area|observation_deck|scenic_spot|water_park|theme_park|castle|landmark|natural_feature|point_of_interest)$/,
    )
  )
    return "sight";
  return null;
}
