import {
  apiErrorSchema,
  mapsConfigSchema,
  placeDetailSchema,
  placeSearchInputSchema,
  placeSearchResultSchema,
  placeSessionSchema,
  timeZoneLookupSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate, type ResolveUserId, scopeOf } from "../auth/index.ts";
import type { PlacesClient } from "../places/index.ts";
import { getTrip } from "../trips/index.ts";
import type { WeatherClient } from "../weather/index.ts";

// 장소 검색 (로그인 필요). 브라우저는 Google을 직접 부르지 않는다.

export function placeRoutes(deps: {
  resolveUserId: ResolveUserId;
  places: PlacesClient | null;
  /** 시간대 찾기에 쓴다 (Google Weather 응답의 timeZone) */
  weather: WeatherClient | null;
  /** 지도 표시용 브라우저 키와 Map ID (둘 다 있어야 지도가 켜진다) */
  maps: { browserKey?: string; mapId?: string };
}): FastifyPluginAsyncZod {
  return async (app) => {
    app.addHook("preHandler", authenticate(deps.resolveUserId));

    app.post(
      "/places/search",
      {
        schema: {
          body: placeSearchInputSchema,
          response: { 200: placeSearchResultSchema, 401: apiErrorSchema },
        },
      },
      async (req) => {
        if (!deps.places) return { available: false as const, reason: "not_configured" as const };
        const trip = req.body.tripId ? await getTrip(scopeOf(req), req.body.tripId) : null;
        const near =
          trip?.destinationLat != null && trip.destinationLng != null
            ? { lat: trip.destinationLat, lng: trip.destinationLng }
            : null;
        const suggestions = await deps.places.autocomplete({
          input: req.body.input,
          sessionToken: req.body.sessionToken,
          near,
          scope: req.body.scope,
        });
        return suggestions
          ? { available: true as const, suggestions }
          : { available: false as const, reason: "unavailable" as const };
      },
    );

    /** 지도 표시 설정. 리퍼러로 제한된 브라우저 키라 로그인한 사람에게만 준다. */
    app.get(
      "/maps/config",
      { schema: { response: { 200: mapsConfigSchema, 401: apiErrorSchema } } },
      async () =>
        deps.maps.browserKey && deps.maps.mapId
          ? { available: true as const, apiKey: deps.maps.browserKey, mapId: deps.maps.mapId }
          : { available: false as const },
    );

    /** 좌표의 IANA 시간대. 새 여행의 여행지를 고르면 화면이 부른다. 모르면 null. */
    app.get(
      "/places/timezone",
      {
        schema: {
          querystring: z.object({
            lat: z.coerce.number().min(-90).max(90),
            lng: z.coerce.number().min(-180).max(180),
          }),
          response: { 200: timeZoneLookupSchema, 401: apiErrorSchema },
        },
      },
      async (req) => ({
        timeZone: deps.weather ? await deps.weather.timeZone(req.query.lat, req.query.lng) : null,
      }),
    );

    app.post(
      "/places/detail",
      {
        schema: {
          body: z.object({
            placeId: z.string().min(1).max(300),
            sessionToken: placeSessionSchema,
            name: z.string().min(1).max(200),
          }),
          response: {
            200: placeDetailSchema,
            401: apiErrorSchema,
            502: apiErrorSchema,
            503: apiErrorSchema,
          },
        },
      },
      async (req, reply) => {
        if (!deps.places) {
          return reply
            .code(503)
            .send({ error: "not_configured", message: "장소 검색이 설정되지 않았어요" });
        }
        const detail = await deps.places.detail(req.body);
        return (
          detail ??
          reply.code(502).send({ error: "unavailable", message: "장소 정보를 받지 못했어요" })
        );
      },
    );
  };
}
