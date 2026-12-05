import {
  apiErrorSchema,
  meSchema,
  tripInputSchema,
  tripItemInputSchema,
  tripItemListSchema,
  tripItemMoveSchema,
  tripItemPatchSchema,
  tripItemSchema,
  tripListSchema,
  tripSchema,
  tripUpdateResultSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate, getMe, type ResolveUserId, scopeOf } from "../auth/index.ts";
import {
  createItem,
  createTrip,
  deleteItem,
  deleteTrip,
  getTrip,
  listItems,
  listTrips,
  moveItem,
  TripsRuleError,
  updateItem,
  updateTrip,
} from "../trips/index.ts";

// 로그인한 가족의 여행·일정 API. family_id는 요청에서 받지 않고 세션(scopeOf)에서만 얻는다.

const tripParams = z.object({ tripId: z.uuid() });
const itemParams = z.object({ itemId: z.uuid() });
const notFound = { error: "not_found", message: "찾을 수 없어요" } as const;
const errors = { 400: apiErrorSchema, 401: apiErrorSchema, 404: apiErrorSchema };

export function tripRoutes(resolveUserId: ResolveUserId): FastifyPluginAsyncZod {
  return async (app) => {
    app.addHook("preHandler", authenticate(resolveUserId));

    app.setErrorHandler((err, _request, reply) => {
      if (err instanceof TripsRuleError) {
        return reply.code(400).send({ error: err.code, message: err.message });
      }
      return reply.send(err);
    });

    app.get("/me", { schema: { response: { 200: meSchema, ...errors } } }, async (req, reply) => {
      const me = await getMe(scopeOf(req));
      return me ?? reply.code(404).send(notFound);
    });

    /* ── 여행 ── */

    app.get(
      "/trips",
      { schema: { response: { 200: tripListSchema, ...errors } } },
      async (req) => ({
        trips: await listTrips(scopeOf(req)),
      }),
    );

    app.post(
      "/trips",
      { schema: { body: tripInputSchema, response: { 201: tripSchema, ...errors } } },
      async (req, reply) => reply.code(201).send(await createTrip(scopeOf(req), req.body)),
    );

    app.get(
      "/trips/:tripId",
      { schema: { params: tripParams, response: { 200: tripSchema, ...errors } } },
      async (req, reply) =>
        (await getTrip(scopeOf(req), req.params.tripId)) ?? reply.code(404).send(notFound),
    );

    app.put(
      "/trips/:tripId",
      {
        schema: {
          params: tripParams,
          body: tripInputSchema,
          response: { 200: tripUpdateResultSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await updateTrip(scopeOf(req), req.params.tripId, req.body)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/trips/:tripId",
      { schema: { params: tripParams, response: { 204: z.null(), ...errors } } },
      async (req, reply) =>
        (await deleteTrip(scopeOf(req), req.params.tripId))
          ? reply.code(204).send(null)
          : reply.code(404).send(notFound),
    );

    /* ── 일정 항목 ── */

    app.get(
      "/trips/:tripId/items",
      {
        schema: {
          params: tripParams,
          querystring: z.object({ date: z.iso.date().optional() }),
          response: { 200: tripItemListSchema, ...errors },
        },
      },
      async (req, reply) => {
        const items = await listItems(scopeOf(req), req.params.tripId, req.query.date);
        return items ? { items } : reply.code(404).send(notFound);
      },
    );

    app.post(
      "/trips/:tripId/items",
      {
        schema: {
          params: tripParams,
          body: tripItemInputSchema,
          response: { 201: tripItemSchema, ...errors },
        },
      },
      async (req, reply) => {
        const item = await createItem(scopeOf(req), req.params.tripId, req.body);
        return item ? reply.code(201).send(item) : reply.code(404).send(notFound);
      },
    );

    app.patch(
      "/items/:itemId",
      {
        schema: {
          params: itemParams,
          body: tripItemPatchSchema,
          response: { 200: tripItemSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await updateItem(scopeOf(req), req.params.itemId, req.body)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/items/:itemId",
      { schema: { params: itemParams, response: { 204: z.null(), ...errors } } },
      async (req, reply) =>
        (await deleteItem(scopeOf(req), req.params.itemId))
          ? reply.code(204).send(null)
          : reply.code(404).send(notFound),
    );

    app.post(
      "/items/:itemId/move",
      {
        schema: {
          params: itemParams,
          body: tripItemMoveSchema,
          response: { 200: tripItemListSchema, ...errors },
        },
      },
      async (req, reply) => {
        const items = await moveItem(scopeOf(req), req.params.itemId, req.body);
        return items ? { items } : reply.code(404).send(notFound);
      },
    );
  };
}
