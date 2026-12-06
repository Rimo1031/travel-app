import {
  apiErrorSchema,
  currencySchema,
  daySummarySchema,
  expenseInputSchema,
  expenseListSchema,
  expensePatchSchema,
  expenseSchema,
  fxQuoteSchema,
  homeViewSchema,
  meSchema,
  packingClearResultSchema,
  packingImportResultSchema,
  packingImportSchema,
  packingItemInputSchema,
  packingItemPatchSchema,
  packingItemSchema,
  packingLegQuerySchema,
  packingListSchema,
  packingOrderSchema,
  packingTemplateInputSchema,
  packingTemplateSchema,
  packingUncheckResultSchema,
  stayInputSchema,
  stayListSchema,
  stayPatchSchema,
  staySchema,
  type TripItem,
  type TripWeather,
  tripHourlyWeatherSchema,
  tripIdSchema,
  tripInputSchema,
  tripItemBulkInputSchema,
  tripItemInputSchema,
  tripItemListSchema,
  tripItemMoveSchema,
  tripItemPatchSchema,
  tripItemSchema,
  tripListSchema,
  tripSchema,
  tripUpdateResultSchema,
  tripWeatherSchema,
} from "@travel/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { authenticate, getMe, type ResolveUserId, scopeOf } from "../auth/index.ts";
import type { DaySummarizer } from "../day-summaries/index.ts";
import type { FxClient } from "../fx/index.ts";
import type { PlaceDescriber } from "../place-descriptions/index.ts";
import {
  clearPacking,
  createExpense,
  createItem,
  createItems,
  createPackingItem,
  createStay,
  createTrip,
  deleteExpense,
  deleteItem,
  deletePackingItem,
  deleteStay,
  deleteTrip,
  getFxQuote,
  getHome,
  getPackingTemplate,
  getTrip,
  importPacking,
  listExpenses,
  listItems,
  listPacking,
  listStays,
  listTrips,
  type MarketRate,
  moveItem,
  reorderPacking,
  savePackingAsTemplate,
  setItemVisited,
  setPackingChecked,
  setPackingTemplate,
  TripsRuleError,
  uncheckAllPacking,
  updateExpense,
  updateItem,
  updatePackingItem,
  updateStay,
  updateTrip,
} from "../trips/index.ts";
import type { WeatherClient } from "../weather/index.ts";

// 로그인한 가족의 여행·일정 API. family_id는 요청에서 받지 않고 세션(scopeOf)에서만 얻는다.

const tripParams = z.object({ tripId: tripIdSchema });
const itemParams = z.object({ itemId: z.uuid() });
const stayParams = z.object({ stayId: z.uuid() });
const expenseParams = z.object({ expenseId: z.uuid() });
const packingParams = z.object({ itemId: z.uuid() });
const notFound = { error: "not_found", message: "찾을 수 없어요" } as const;
const errors = { 400: apiErrorSchema, 401: apiErrorSchema, 404: apiErrorSchema };

export type TripRouteDeps = {
  resolveUserId: ResolveUserId;
  /** null이면 날씨 없이 (키 미설정) */
  weather: WeatherClient | null;
  /** 자동 환율 */
  fx: FxClient;
  /** 장소를 넣으면 장소 설명을 만든다 (null이면 안 만든다) */
  placeDescriber?: PlaceDescriber | null;
  /** 하루 일정 AI 요약 (null이면 요약 없이) */
  daySummarizer?: DaySummarizer | null;
};

export function tripRoutes({
  resolveUserId,
  weather,
  fx,
  placeDescriber,
  daySummarizer,
}: TripRouteDeps): FastifyPluginAsyncZod {
  const market: MarketRate = (currency) => fx.toKrw(currency);
  /** 응답을 기다리게 하지 않는다: 설명은 뒤에서 만들고, 다음 조회부터 보인다 */
  const describeLater = (items: TripItem[]) => {
    if (placeDescriber) void placeDescriber.describe(items);
  };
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

    app.get("/home", { schema: { response: { 200: homeViewSchema, ...errors } } }, async (req) =>
      getHome(scopeOf(req)),
    );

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

    /** 여행지 날씨: 현재 + 여행 기간 중 예보가 있는 날. 브라우저는 Google을 직접 부르지 않는다. */
    app.get(
      "/trips/:tripId/weather",
      { schema: { params: tripParams, response: { 200: tripWeatherSchema, ...errors } } },
      async (req, reply) => {
        const trip = await getTrip(scopeOf(req), req.params.tripId);
        if (!trip) return reply.code(404).send(notFound);
        let result: TripWeather;
        if (trip.destinationLat == null || trip.destinationLng == null) {
          result = { available: false, reason: "no_location" };
        } else if (!weather) {
          result = { available: false, reason: "not_configured" };
        } else {
          const report = await weather.get(trip.destinationLat, trip.destinationLng, {
            throughDate: trip.endDate,
          });
          result = report
            ? {
                available: true,
                current: report.current,
                daily: report.daily.filter(
                  (d) => d.date >= trip.startDate && d.date <= trip.endDate,
                ),
              }
            : { available: false, reason: "unavailable" };
        }
        return reply.send(result);
      },
    );

    /**
     * 여행지의 하루 날씨를 step(1·3, 기본 3)시간 단위로. 날짜는 여행 기간 안.
     * 홈 '오늘 미리보기'의 오늘 날씨(1시간)·'오늘 마무리'의 내일 날씨(3시간)
     */
    app.get(
      "/trips/:tripId/weather/hourly",
      {
        schema: {
          params: tripParams,
          querystring: z.object({
            date: z.iso.date(),
            step: z.enum(["1", "3"]).default("3"),
          }),
          response: { 200: tripHourlyWeatherSchema, ...errors },
        },
      },
      async (req, reply) => {
        const trip = await getTrip(scopeOf(req), req.params.tripId);
        if (!trip) return reply.code(404).send(notFound);
        const { date } = req.query;
        if (date < trip.startDate || date > trip.endDate) {
          return reply.code(400).send({
            error: "date_out_of_range",
            message: `여행 기간(${trip.startDate}–${trip.endDate}) 밖의 날짜예요: ${date}`,
          });
        }
        if (trip.destinationLat == null || trip.destinationLng == null) {
          return { available: false as const, reason: "no_location" as const };
        }
        if (!weather) return { available: false as const, reason: "not_configured" as const };
        const step = req.query.step === "1" ? 1 : 3;
        const hours = await weather.hourly(trip.destinationLat, trip.destinationLng, date, step);
        return hours
          ? { available: true as const, date, hours }
          : { available: false as const, reason: "unavailable" as const };
      },
    );

    /* ── 숙소 ── */

    app.get(
      "/trips/:tripId/stays",
      { schema: { params: tripParams, response: { 200: stayListSchema, ...errors } } },
      async (req, reply) => {
        const stays = await listStays(scopeOf(req), req.params.tripId);
        return stays ? { stays } : reply.code(404).send(notFound);
      },
    );

    app.post(
      "/trips/:tripId/stays",
      {
        schema: {
          params: tripParams,
          body: stayInputSchema,
          response: { 201: staySchema, ...errors },
        },
      },
      async (req, reply) => {
        const stay = await createStay(scopeOf(req), req.params.tripId, req.body);
        return stay ? reply.code(201).send(stay) : reply.code(404).send(notFound);
      },
    );

    app.patch(
      "/stays/:stayId",
      {
        schema: {
          params: stayParams,
          body: stayPatchSchema,
          response: { 200: staySchema, ...errors },
        },
      },
      async (req, reply) =>
        (await updateStay(scopeOf(req), req.params.stayId, req.body)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/stays/:stayId",
      { schema: { params: stayParams, response: { 204: z.null(), ...errors } } },
      async (req, reply) =>
        (await deleteStay(scopeOf(req), req.params.stayId))
          ? reply.code(204).send(null)
          : reply.code(404).send(notFound),
    );

    /* ── 준비물 (docs/packing.md) ── */

    app.get(
      "/trips/:tripId/packing",
      { schema: { params: tripParams, response: { 200: packingListSchema, ...errors } } },
      async (req, reply) => {
        const items = await listPacking(scopeOf(req), req.params.tripId);
        return items ? { items } : reply.code(404).send(notFound);
      },
    );

    app.post(
      "/trips/:tripId/packing",
      {
        schema: {
          params: tripParams,
          body: packingItemInputSchema,
          response: { 201: packingItemSchema, ...errors },
        },
      },
      async (req, reply) => {
        const item = await createPackingItem(scopeOf(req), req.params.tripId, req.body);
        return item ? reply.code(201).send(item) : reply.code(404).send(notFound);
      },
    );

    // 비우기: 여행의 준비물을 모두 지운다
    app.delete(
      "/trips/:tripId/packing",
      { schema: { params: tripParams, response: { 200: packingClearResultSchema, ...errors } } },
      async (req, reply) => {
        const deleted = await clearPacking(scopeOf(req), req.params.tripId);
        return deleted === null ? reply.code(404).send(notFound) : { deleted };
      },
    );

    app.put(
      "/trips/:tripId/packing/order",
      {
        schema: {
          params: tripParams,
          body: packingOrderSchema,
          response: { 200: packingListSchema, ...errors },
        },
      },
      async (req, reply) => {
        const items = await reorderPacking(scopeOf(req), req.params.tripId, req.body.ids);
        return items ? { items } : reply.code(404).send(notFound);
      },
    );

    app.post(
      "/trips/:tripId/packing/import",
      {
        schema: {
          params: tripParams,
          body: packingImportSchema,
          response: { 200: packingImportResultSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await importPacking(scopeOf(req), req.params.tripId, req.body)) ??
        reply.code(404).send(notFound),
    );

    app.post(
      "/trips/:tripId/packing/save-as-template",
      { schema: { params: tripParams, response: { 200: packingTemplateSchema, ...errors } } },
      async (req, reply) => {
        const items = await savePackingAsTemplate(scopeOf(req), req.params.tripId);
        return items ? { items } : reply.code(404).send(notFound);
      },
    );

    app.patch(
      "/packing/:itemId",
      {
        schema: {
          params: packingParams,
          body: packingItemPatchSchema,
          response: { 200: packingItemSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await updatePackingItem(scopeOf(req), req.params.itemId, req.body)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/packing/:itemId",
      { schema: { params: packingParams, response: { 204: z.null(), ...errors } } },
      async (req, reply) =>
        (await deletePackingItem(scopeOf(req), req.params.itemId))
          ? reply.code(204).send(null)
          : reply.code(404).send(notFound),
    );

    // 챙김 체크·해제 (?leg=out 출발할 때(기본) / return 돌아올 때). 각각 멱등이다:
    // 이미 그 상태면 바꾸지 않고 현재 항목을 준다.
    app.put(
      "/packing/:itemId/check",
      {
        schema: {
          params: packingParams,
          querystring: packingLegQuerySchema,
          response: { 200: packingItemSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await setPackingChecked(scopeOf(req), req.params.itemId, true, req.query.leg)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/packing/:itemId/check",
      {
        schema: {
          params: packingParams,
          querystring: packingLegQuerySchema,
          response: { 200: packingItemSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await setPackingChecked(scopeOf(req), req.params.itemId, false, req.query.leg)) ??
        reply.code(404).send(notFound),
    );

    // 한 단계 체크 모두 풀기 (숙소를 옮길 때 돌아올 때 체크를 다시 하려고 등)
    app.delete(
      "/trips/:tripId/packing/checks",
      {
        schema: {
          params: tripParams,
          querystring: packingLegQuerySchema,
          response: { 200: packingUncheckResultSchema, ...errors },
        },
      },
      async (req, reply) => {
        const unchecked = await uncheckAllPacking(scopeOf(req), req.params.tripId, req.query.leg);
        return unchecked === null ? reply.code(404).send(notFound) : { unchecked };
      },
    );

    app.get(
      "/family/packing-template",
      { schema: { response: { 200: packingTemplateSchema, ...errors } } },
      async (req) => ({ items: await getPackingTemplate(scopeOf(req)) }),
    );

    app.put(
      "/family/packing-template",
      {
        schema: {
          body: packingTemplateInputSchema,
          response: { 200: packingTemplateSchema, ...errors },
        },
      },
      async (req) => ({ items: await setPackingTemplate(scopeOf(req), req.body) }),
    );

    /* ── 경비 ── */

    app.get(
      "/trips/:tripId/expenses",
      { schema: { params: tripParams, response: { 200: expenseListSchema, ...errors } } },
      async (req, reply) => {
        const expenses = await listExpenses(scopeOf(req), req.params.tripId);
        return expenses ? { expenses } : reply.code(404).send(notFound);
      },
    );

    app.post(
      "/trips/:tripId/expenses",
      {
        schema: {
          params: tripParams,
          body: expenseInputSchema,
          response: { 201: expenseSchema, ...errors },
        },
      },
      async (req, reply) => {
        const expense = await createExpense(scopeOf(req), req.params.tripId, req.body, market);
        return expense ? reply.code(201).send(expense) : reply.code(404).send(notFound);
      },
    );

    app.patch(
      "/expenses/:expenseId",
      {
        schema: {
          params: expenseParams,
          body: expensePatchSchema,
          response: { 200: expenseSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await updateExpense(scopeOf(req), req.params.expenseId, req.body, market)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/expenses/:expenseId",
      { schema: { params: expenseParams, response: { 204: z.null(), ...errors } } },
      async (req, reply) =>
        (await deleteExpense(scopeOf(req), req.params.expenseId))
          ? reply.code(204).send(null)
          : reply.code(404).send(notFound),
    );

    /** 이 여행에서 그 통화에 지금 적용할 환율 (경비 시트의 원화 미리보기) */
    app.get(
      "/trips/:tripId/fx",
      {
        schema: {
          params: tripParams,
          querystring: z.object({ currency: currencySchema }),
          response: { 200: fxQuoteSchema, ...errors },
        },
      },
      async (req, reply) =>
        (await getFxQuote(scopeOf(req), req.params.tripId, req.query.currency, market)) ??
        reply.code(404).send(notFound),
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
        if (!item) return reply.code(404).send(notFound);
        describeLater([item]);
        return reply.code(201).send(item);
      },
    );

    app.post(
      "/trips/:tripId/items/bulk",
      {
        schema: {
          params: tripParams,
          body: tripItemBulkInputSchema,
          response: { 201: tripItemListSchema, ...errors },
        },
      },
      async (req, reply) => {
        const items = await createItems(scopeOf(req), req.params.tripId, req.body);
        if (!items) return reply.code(404).send(notFound);
        describeLater(items);
        return reply.code(201).send({ items });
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
      async (req, reply) => {
        const item = await updateItem(scopeOf(req), req.params.itemId, req.body);
        if (!item) return reply.code(404).send(notFound);
        // 장소나 분류를 바꿔 식사·이동 장소가 됐을 수 있다
        describeLater([item]);
        return item;
      },
    );

    /** 하루 일정의 AI 요약. 그날 일정이 그대로면 저장된 요약, 바뀌었으면 새로 만든다 (몇 초 걸릴 수 있다). 지난 날은 다시 만들지 않는다 */
    app.get(
      "/trips/:tripId/days/:date/summary",
      {
        schema: {
          params: tripParams.extend({ date: z.iso.date() }),
          response: { 200: daySummarySchema, ...errors },
        },
      },
      async (req, reply) => {
        const scope = scopeOf(req);
        if (!daySummarizer) {
          return (await getTrip(scope, req.params.tripId))
            ? { summary: null }
            : reply.code(404).send(notFound);
        }
        const r = await daySummarizer.summarize(scope, req.params.tripId, req.params.date);
        return r ?? reply.code(404).send(notFound);
      },
    );

    // 방문함 체크·해제. 따로 둔 두 API가 각각 멱등이다: 이미 그 상태면 아무것도 바꾸지 않고 현재 항목을 준다.
    // 체크는 그날 앞순서의 체크 안 된 일정도, 해제는 뒷순서의 체크된 일정도 함께 바꾼다
    // (화면은 그런 일정이 있으면 먼저 묻는다. 위치 기반 자동 체크는 묻지 않는다).
    // 가족이 동시에 부르거나 위치 기반 자동 체크와 겹쳐도 결과가 같다.
    app.put(
      "/items/:itemId/visit",
      { schema: { params: itemParams, response: { 200: tripItemSchema, ...errors } } },
      async (req, reply) =>
        (await setItemVisited(scopeOf(req), req.params.itemId, true)) ??
        reply.code(404).send(notFound),
    );

    app.delete(
      "/items/:itemId/visit",
      { schema: { params: itemParams, response: { 200: tripItemSchema, ...errors } } },
      async (req, reply) =>
        (await setItemVisited(scopeOf(req), req.params.itemId, false)) ??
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
