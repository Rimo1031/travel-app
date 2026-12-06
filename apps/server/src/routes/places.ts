import {
  apiErrorSchema,
  mapsConfigSchema,
  pickedPlaceSchema,
  placeDescriptionInputSchema,
  placeDescriptionSchema,
  placeFromLinkSchema,
  placeIdSchema,
  placeSearchInputSchema,
  placeSearchResultSchema,
  placeSessionSchema,
  timeZoneLookupSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate, type ResolveUserId, scopeOf } from "../auth/index.ts";
import { type MapLinkError, type PlacesClient, resolveMapLink } from "../places/index.ts";
import {
  deletePlaceDescription,
  getPlaceDescription,
  getTrip,
  setPlaceDescription,
} from "../trips/index.ts";
import type { WeatherClient } from "../weather/index.ts";

// 장소 검색 (로그인 필요). 브라우저는 Google을 직접 부르지 않는다.

export function placeRoutes(deps: {
  resolveUserId: ResolveUserId;
  places: PlacesClient | null;
  /** 시간대 찾기에 쓴다 (Google Weather 응답의 timeZone) */
  weather: WeatherClient | null;
  /** 지도 표시용 브라우저 키와 Map ID (둘 다 있어야 지도가 켜진다) */
  maps: { browserKey?: string; mapId?: string };
  linkFetch?: typeof fetch;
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

    /** 구글 지도 링크(공유 짧은 링크 포함)에서 장소 이름·좌표를 꺼낸다 (숙소 추가). */
    app.post(
      "/places/from-link",
      {
        schema: {
          body: z.object({ url: z.string().trim().min(1).max(2000) }),
          response: { 200: placeFromLinkSchema, 401: apiErrorSchema, 422: apiErrorSchema },
        },
      },
      async (req, reply) => {
        const result = await resolveMapLink(req.body.url, {
          places: deps.places,
          fetch: deps.linkFetch,
        });
        if ("error" in result) {
          return reply.code(422).send({ error: result.error, message: linkMessages[result.error] });
        }
        return result;
      },
    );

    // 장소 설명: 구글 장소 ID마다 하나, 가족 공용. 일정 응답의 placeDescription으로 보인다.
    const descriptionParams = z.object({ placeId: placeIdSchema });

    app.get(
      "/places/:placeId/description",
      {
        schema: {
          params: descriptionParams,
          response: { 200: placeDescriptionSchema, 401: apiErrorSchema },
        },
      },
      async (req) => ({
        placeId: req.params.placeId,
        description: await getPlaceDescription(req.params.placeId),
      }),
    );

    /** 저장하거나 바꾼다 (없으면 만든다) */
    app.put(
      "/places/:placeId/description",
      {
        schema: {
          params: descriptionParams,
          body: placeDescriptionInputSchema,
          response: { 200: placeDescriptionSchema, 401: apiErrorSchema },
        },
      },
      async (req) => ({
        placeId: req.params.placeId,
        description: await setPlaceDescription(req.params.placeId, req.body.description),
      }),
    );

    app.delete(
      "/places/:placeId/description",
      {
        schema: {
          params: descriptionParams,
          response: { 204: z.null(), 401: apiErrorSchema, 404: apiErrorSchema },
        },
      },
      async (req, reply) =>
        (await deletePlaceDescription(req.params.placeId))
          ? reply.code(204).send(null)
          : reply.code(404).send({ error: "not_found", message: "이 장소의 설명이 없어요" }),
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
            200: pickedPlaceSchema,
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
        if (!detail) {
          return reply
            .code(502)
            .send({ error: "unavailable", message: "장소 정보를 받지 못했어요" });
        }
        return { ...detail, description: await getPlaceDescription(detail.placeId) };
      },
    );
  };
}

const linkMessages: Record<MapLinkError, string> = {
  not_maps_link: "구글 지도 링크가 아니에요",
  no_location: "링크에서 위치를 찾지 못했어요. 검색으로 추가해 주세요",
  unavailable: "링크를 열지 못했어요. 잠시 후 다시 시도하거나 검색으로 추가해 주세요",
};
