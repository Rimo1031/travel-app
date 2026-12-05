import {
  apiErrorSchema,
  placeDetailSchema,
  placeSearchInputSchema,
  placeSearchResultSchema,
  placeSessionSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate, type ResolveUserId, scopeOf } from "../auth/index.ts";
import type { PlacesClient } from "../places/index.ts";
import { getTrip } from "../trips/index.ts";

// 장소 검색 (로그인 필요). 브라우저는 Google을 직접 부르지 않는다.

export function placeRoutes(deps: {
  resolveUserId: ResolveUserId;
  places: PlacesClient | null;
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
        });
        return suggestions
          ? { available: true as const, suggestions }
          : { available: false as const, reason: "unavailable" as const };
      },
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
