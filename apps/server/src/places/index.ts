// places 모듈: 외부 장소 검색 API(Google Places). DB에 접근하지 않는다.
import { env } from "../config/env.ts";
import { createPlacesClient, type PlacesClient } from "./google-places.ts";

export {
  categoryFromTypes,
  createPlacesClient,
  mapsUrl,
  type PlacesClient,
} from "./google-places.ts";
export { type MapLinkError, parseMapsUrl, resolveMapLink } from "./map-link.ts";

/** GOOGLE_MAPS_API_KEY로 만든 기본 클라이언트. 키가 없으면 null. */
export const defaultPlacesClient: PlacesClient | null = env.GOOGLE_MAPS_API_KEY
  ? createPlacesClient({ apiKey: env.GOOGLE_MAPS_API_KEY })
  : null;
