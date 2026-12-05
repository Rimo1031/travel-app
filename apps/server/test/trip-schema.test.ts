import { afterAll, beforeEach, expect, test } from "vitest";
import { disconnectDb, prisma } from "../src/db/index.ts";

// 마이그레이션에 손으로 넣은 CHECK 제약과 연쇄 삭제를 실제 DB에서 확인한다.

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});

afterAll(async () => {
  await disconnectDb();
});

async function makeFamily() {
  return prisma.family.create({ data: { name: "김씨네" } });
}

const baseTrip = {
  name: "제주 가족여행",
  startDate: new Date("2027-03-01"),
  endDate: new Date("2027-03-04"),
  destinationName: "제주",
  timeZone: "Asia/Seoul",
};

test("여행과 일정 항목을 날짜·순서대로 조회한다", async () => {
  const family = await makeFamily();
  const trip = await prisma.trip.create({
    data: {
      ...baseTrip,
      familyId: family.id,
      items: {
        create: [
          { date: new Date("2027-03-02"), position: 1, title: "점심", category: "meal" },
          { date: new Date("2027-03-02"), position: 0, title: "한림공원", category: "sight" },
          { date: new Date("2027-03-01"), position: 0, title: "공항 도착" },
        ],
      },
    },
  });

  const items = await prisma.tripItem.findMany({
    where: { tripId: trip.id },
    orderBy: [{ date: "asc" }, { position: "asc" }],
  });
  expect(items.map((i) => i.title)).toEqual(["공항 도착", "한림공원", "점심"]);
  expect(items[0]?.category).toBeNull();
});

test("끝나는 날이 시작하는 날보다 빠르면 거부한다", async () => {
  const family = await makeFamily();
  await expect(
    prisma.trip.create({
      data: { ...baseTrip, familyId: family.id, endDate: new Date("2027-02-28") },
    }),
  ).rejects.toThrow(/trip_dates_check/);
});

test("좌표는 위도·경도가 함께 있어야 한다", async () => {
  const family = await makeFamily();
  await expect(
    prisma.trip.create({ data: { ...baseTrip, familyId: family.id, destinationLat: 33.5 } }),
  ).rejects.toThrow(/trip_destination_coords_check/);
});

test("여행 ID는 짧은 형식만 DB에 들어간다", async () => {
  const family = await makeFamily();
  const trip = await prisma.trip.create({ data: { ...baseTrip, familyId: family.id } });
  expect(trip.id).toMatch(/^[A-Za-z0-9_-]{10}$/);
  await expect(
    prisma.trip.create({ data: { ...baseTrip, id: "not a short id", familyId: family.id } }),
  ).rejects.toThrow(/trip_id_format_check/);
});

test("음수 순서는 거부한다", async () => {
  const family = await makeFamily();
  const trip = await prisma.trip.create({ data: { ...baseTrip, familyId: family.id } });
  await expect(
    prisma.tripItem.create({
      data: { tripId: trip.id, date: new Date("2027-03-01"), position: -1, title: "x" },
    }),
  ).rejects.toThrow(/trip_item_position_check/);
});

test("가족을 지우면 여행·일정·초대·대화가 함께 지워진다", async () => {
  const family = await makeFamily();
  const user = await prisma.appUser.create({
    data: { familyId: family.id, cognitoSub: "sub-1", email: "a@example.com", displayName: "엄마" },
  });
  const trip = await prisma.trip.create({
    data: {
      ...baseTrip,
      familyId: family.id,
      createdById: user.id,
      items: { create: [{ date: new Date("2027-03-01"), position: 0, title: "공항 도착" }] },
      messages: { create: [{ userId: user.id, role: "user", content: "내일 일정 알려 줘" }] },
    },
  });
  await prisma.invite.create({
    data: {
      familyId: family.id,
      codeHash: "h".repeat(64),
      createdById: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
  });

  await prisma.family.delete({ where: { id: family.id } });

  expect(await prisma.trip.count({ where: { id: trip.id } })).toBe(0);
  expect(await prisma.tripItem.count()).toBe(0);
  expect(await prisma.chatMessage.count()).toBe(0);
  expect(await prisma.invite.count()).toBe(0);
});
