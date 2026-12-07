import {
  MAX_PACKING_ITEMS,
  type PackingImport,
  type PackingImportResult,
  type PackingItem,
  type PackingItemInput,
  type PackingItemPatch,
  type PackingLeg,
  type PackingTemplateInput,
  type PackingTemplateItem,
  packingTitleKey,
  recommendedPacking,
} from "@travel/shared";
import type { FamilyScope } from "../auth/index.ts";
import { prisma, type DbTx as Tx } from "../db/index.ts";
import { TripsRuleError } from "./errors.ts";
import { toPackingItem, toPackingTemplateItem } from "./mapping.ts";

// 여행 준비물과 내 기본 목록 (docs/packing.md). 준비물은 여행과 사람(owner)에 속한다:
// 모든 접근은 세션의 사람(scope.userId)과 가족(scope.familyId, 여행을 통해)으로 한정한다.
// 다른 가족 구성원의 준비물은 없는 것처럼(null·404) 다룬다.

const packingOrder = [
  { position: "asc" as const },
  { createdAt: "asc" as const },
  { id: "asc" as const },
];

function tooMany(): TripsRuleError {
  return new TripsRuleError(
    "too_many_packing_items",
    `준비물은 ${MAX_PACKING_ITEMS}개까지 넣을 수 있어요`,
  );
}

async function findTrip(tx: Tx, scope: FamilyScope, tripId: string) {
  return tx.trip.findFirst({
    where: { id: tripId, familyId: scope.familyId },
    select: { id: true },
  });
}

/** 여행 안의 내 준비물 */
function mine(scope: FamilyScope, tripId: string) {
  return { tripId, ownerId: scope.userId };
}

/** 내 준비물 하나 (같은 가족의 여행이어야 한다) */
function myItem(scope: FamilyScope, itemId: string) {
  return { id: itemId, ownerId: scope.userId, trip: { familyId: scope.familyId } };
}

async function nextPosition(tx: Tx, scope: FamilyScope, tripId: string): Promise<number> {
  const last = await tx.packingItem.aggregate({
    where: mine(scope, tripId),
    _max: { position: true },
  });
  return (last._max.position ?? -1) + 1;
}

/** 여행의 내 준비물 (순서대로). 여행이 없으면 null. */
export async function listPacking(
  scope: FamilyScope,
  tripId: string,
): Promise<PackingItem[] | null> {
  const trip = await findTrip(prisma, scope, tripId);
  if (!trip) return null;
  const rows = await prisma.packingItem.findMany({
    where: mine(scope, trip.id),
    orderBy: packingOrder,
  });
  return rows.map(toPackingItem);
}

/** 내 준비물 목록 끝에 추가한다. 여행이 없으면 null. */
export async function createPackingItem(
  scope: FamilyScope,
  tripId: string,
  input: PackingItemInput,
): Promise<PackingItem | null> {
  return prisma.$transaction(async (tx) => {
    const trip = await findTrip(tx, scope, tripId);
    if (!trip) return null;
    if ((await tx.packingItem.count({ where: mine(scope, trip.id) })) >= MAX_PACKING_ITEMS) {
      throw tooMany();
    }
    const row = await tx.packingItem.create({
      data: {
        tripId: trip.id,
        ownerId: scope.userId,
        title: input.title,
        quantity: input.quantity ?? 1,
        category: input.category ?? null,
        memo: input.memo || null,
        position: await nextPosition(tx, scope, trip.id),
      },
    });
    return toPackingItem(row);
  });
}

/** 내 준비물을 고친다 (빠진 필드는 그대로). 없거나 남의 것이면 null. */
export async function updatePackingItem(
  scope: FamilyScope,
  itemId: string,
  patch: PackingItemPatch,
): Promise<PackingItem | null> {
  const { count } = await prisma.packingItem.updateMany({
    where: myItem(scope, itemId),
    data: {
      title: patch.title,
      quantity: patch.quantity,
      category: patch.category,
      memo: patch.memo === undefined ? undefined : patch.memo || null,
    },
  });
  if (count === 0) return null;
  const row = await prisma.packingItem.findUnique({ where: { id: itemId } });
  return row ? toPackingItem(row) : null;
}

/** 내 준비물을 지운다. 없거나 남의 것이면 false. */
export async function deletePackingItem(scope: FamilyScope, itemId: string): Promise<boolean> {
  const { count } = await prisma.packingItem.deleteMany({ where: myItem(scope, itemId) });
  return count > 0;
}

/** 여행의 내 준비물을 모두 지운다 (비우기). 지운 개수, 여행이 없으면 null. */
export async function clearPacking(scope: FamilyScope, tripId: string): Promise<number | null> {
  const trip = await findTrip(prisma, scope, tripId);
  if (!trip) return null;
  const { count } = await prisma.packingItem.deleteMany({ where: mine(scope, trip.id) });
  return count;
}

/** 단계별 체크 칸 */
function legField(leg: PackingLeg) {
  return leg === "out" ? ("checkedAt" as const) : ("returnCheckedAt" as const);
}

/**
 * 챙김 표시(checked=true)·해제(false). leg는 출발할 때(out)·돌아올 때(return) 중 어느 체크인지.
 * 멱등: 이미 그 상태면 바꾸지 않아서 (여러 기기에서 눌러도) 처음 체크한 시각이 남는다.
 * 체크는 편집이 아니므로 updatedAt은 그대로 둔다. 없거나 남의 것이면 null.
 */
export async function setPackingChecked(
  scope: FamilyScope,
  itemId: string,
  checked: boolean,
  leg: PackingLeg = "out",
): Promise<PackingItem | null> {
  const found = await prisma.packingItem.findFirst({
    where: myItem(scope, itemId),
    select: { id: true, updatedAt: true },
  });
  if (!found) return null;
  const at = legField(leg);
  await prisma.packingItem.updateMany({
    where: { id: found.id, [at]: checked ? null : { not: null } },
    data: { [at]: checked ? new Date() : null, updatedAt: found.updatedAt },
  });
  const row = await prisma.packingItem.findUnique({ where: { id: found.id } });
  return row ? toPackingItem(row) : null;
}

/**
 * 여행의 내 준비물에서 한 단계 체크를 모두 푼다 (예: 숙소를 옮길 때 돌아올 때 체크를 다시 하려고).
 * 푼 개수, 여행이 없으면 null. 편집 기록(updatedAt)은 그대로 둔다.
 */
export async function uncheckAllPacking(
  scope: FamilyScope,
  tripId: string,
  leg: PackingLeg,
): Promise<number | null> {
  const trip = await findTrip(prisma, scope, tripId);
  if (!trip) return null;
  // updateMany는 @updatedAt을 새로 찍으므로 SQL로 바꿔 updated_at을 그대로 둔다
  const count =
    leg === "out"
      ? await prisma.$executeRaw`UPDATE "packing_item" SET "checked_at" = NULL WHERE "trip_id" = ${trip.id} AND "owner_id" = ${scope.userId}::uuid AND "checked_at" IS NOT NULL`
      : await prisma.$executeRaw`UPDATE "packing_item" SET "return_checked_at" = NULL WHERE "trip_id" = ${trip.id} AND "owner_id" = ${scope.userId}::uuid AND "return_checked_at" IS NOT NULL`;
  return count;
}

/**
 * 내 준비물 순서를 바꾼다: ids는 여행의 내 모든 준비물 id를 원하는 순서대로. 빠지거나 남는 id가 있으면
 * TripsRuleError (그사이 다른 기기에서 추가·삭제했으면 화면이 다시 불러와서 보낸다). 여행이 없으면 null.
 */
export async function reorderPacking(
  scope: FamilyScope,
  tripId: string,
  ids: string[],
): Promise<PackingItem[] | null> {
  return prisma.$transaction(async (tx) => {
    const trip = await findTrip(tx, scope, tripId);
    if (!trip) return null;
    const rows = await tx.packingItem.findMany({
      where: mine(scope, trip.id),
      select: { id: true, position: true, updatedAt: true },
    });
    const current = new Set(rows.map((r) => r.id));
    if (
      ids.length !== current.size ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => current.has(id))
    ) {
      throw new TripsRuleError(
        "packing_order_mismatch",
        "준비물 목록이 바뀌었어요. 새로 불러온 뒤 다시 옮겨 주세요",
      );
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const [position, id] of ids.entries()) {
      const r = byId.get(id);
      if (!r || r.position === position) continue;
      // 순서는 편집 기록으로 남기지 않는다
      await tx.packingItem.update({ where: { id }, data: { position, updatedAt: r.updatedAt } });
    }
    const after = await tx.packingItem.findMany({
      where: mine(scope, trip.id),
      orderBy: packingOrder,
    });
    return after.map(toPackingItem);
  });
}

/**
 * 내 기본 목록, 앱의 추천 목록, 같은 가족의 다른 여행에 있는 내 준비물을 가져와 내 목록 끝에 붙인다.
 * replace면 지금 내 준비물을 모두 지우고 가져온 것으로 다시 채운다 (초기화).
 * 제목·수량·분류·메모만 복사하고 체크는 해제한다. 같은 제목(공백·대소문자 무시)이
 * 이미 있으면 건너뛴다. 합쳐서 MAX_PACKING_ITEMS를 넘으면 TripsRuleError.
 * 여행이나 가져올 여행이 없으면 null.
 */
export async function importPacking(
  scope: FamilyScope,
  tripId: string,
  source: PackingImport,
): Promise<PackingImportResult | null> {
  return prisma.$transaction(async (tx) => {
    const trip = await findTrip(tx, scope, tripId);
    if (!trip) return null;

    let from: {
      title: string;
      quantity: number;
      category: PackingItem["category"];
      memo: string | null;
    }[];
    if (source.from === "template") {
      from = await tx.packingTemplateItem.findMany({
        where: { userId: scope.userId },
        orderBy: [{ position: "asc" }, { id: "asc" }],
      });
    } else if (source.from === "recommended") {
      from = recommendedPacking.map((r) => ({ ...r, quantity: 1, memo: null }));
    } else {
      const other = await findTrip(tx, scope, source.tripId);
      if (!other) return null;
      from = await tx.packingItem.findMany({
        where: mine(scope, other.id),
        orderBy: packingOrder,
      });
    }

    // 초기화: 가져올 것을 다 읽은 뒤 지운다 (같은 트랜잭션이라 실패하면 지운 것도 되돌아간다)
    const removed = source.replace
      ? (await tx.packingItem.deleteMany({ where: mine(scope, trip.id) })).count
      : 0;

    const existing = await tx.packingItem.findMany({
      where: mine(scope, trip.id),
      select: { title: true },
    });
    const seen = new Set(existing.map((e) => packingTitleKey(e.title)));
    const toAdd: typeof from = [];
    for (const f of from) {
      const key = packingTitleKey(f.title);
      if (seen.has(key)) continue;
      seen.add(key);
      toAdd.push(f);
    }
    if (existing.length + toAdd.length > MAX_PACKING_ITEMS) throw tooMany();

    const start = await nextPosition(tx, scope, trip.id);
    await tx.packingItem.createMany({
      data: toAdd.map((f, i) => ({
        tripId: trip.id,
        ownerId: scope.userId,
        title: f.title,
        quantity: f.quantity,
        category: f.category,
        memo: f.memo,
        position: start + i,
      })),
    });
    const items = await tx.packingItem.findMany({
      where: mine(scope, trip.id),
      orderBy: packingOrder,
    });
    return {
      added: toAdd.length,
      skipped: from.length - toAdd.length,
      removed,
      items: items.map(toPackingItem),
    };
  });
}

/* ── 내 기본 목록 ── */

/** 내 기본 준비물 목록 (순서대로) */
export async function getPackingTemplate(scope: FamilyScope): Promise<PackingTemplateItem[]> {
  const rows = await prisma.packingTemplateItem.findMany({
    where: { userId: scope.userId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  return rows.map(toPackingTemplateItem);
}

async function replaceTemplate(
  tx: Tx,
  scope: FamilyScope,
  items: PackingTemplateInput["items"],
): Promise<PackingTemplateItem[]> {
  await tx.packingTemplateItem.deleteMany({ where: { userId: scope.userId } });
  await tx.packingTemplateItem.createMany({
    data: items.map((i, position) => ({
      userId: scope.userId,
      title: i.title,
      quantity: i.quantity ?? 1,
      category: i.category ?? null,
      memo: i.memo || null,
      position,
    })),
  });
  const rows = await tx.packingTemplateItem.findMany({
    where: { userId: scope.userId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
  });
  return rows.map(toPackingTemplateItem);
}

/** 내 기본 목록을 통째로 바꾼다 (주어진 순서대로) */
export async function setPackingTemplate(
  scope: FamilyScope,
  input: PackingTemplateInput,
): Promise<PackingTemplateItem[]> {
  return prisma.$transaction((tx) => replaceTemplate(tx, scope, input.items));
}

/**
 * 여행의 지금 내 준비물로 내 기본 목록을 바꾼다 (순서·수량·분류·메모. 같은 제목은 처음 것만).
 * 여행이 없으면 null.
 */
export async function savePackingAsTemplate(
  scope: FamilyScope,
  tripId: string,
): Promise<PackingTemplateItem[] | null> {
  return prisma.$transaction(async (tx) => {
    const trip = await findTrip(tx, scope, tripId);
    if (!trip) return null;
    const rows = await tx.packingItem.findMany({
      where: mine(scope, trip.id),
      orderBy: packingOrder,
    });
    const seen = new Set<string>();
    const items = rows.filter((r) => {
      const key = packingTitleKey(r.title);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return replaceTemplate(tx, scope, items);
  });
}
