import { afterAll, beforeEach, expect, test } from "vitest";
import { disconnectDb, prisma } from "../src/db/index.ts";

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "family" CASCADE`;
});

afterAll(async () => {
  await disconnectDb();
});

test("family와 구성원을 넣고 다시 조회한다", async () => {
  const created = await prisma.family.create({
    data: {
      name: "김씨네",
      members: { create: [{ cognitoSub: "sub-1", email: "mom@example.com", displayName: "엄마" }] },
    },
  });

  const found = await prisma.family.findUnique({
    where: { id: created.id },
    include: { members: true },
  });

  expect(found?.name).toBe("김씨네");
  expect(found?.members).toHaveLength(1);
  expect(found?.members[0]).toMatchObject({ familyId: created.id, displayName: "엄마" });
});
