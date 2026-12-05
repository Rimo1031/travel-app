// 개발용 시드 예시. 실행: pnpm db:seed (또는 pnpm --filter @travel/server script src/scripts/seed.ts)
import { disconnectDb, prisma } from "../db/index.ts";

const DEMO_FAMILY_ID = "00000000-0000-4000-8000-000000000001";

const family = await prisma.family.upsert({
  where: { id: DEMO_FAMILY_ID },
  update: {},
  create: { id: DEMO_FAMILY_ID, name: "데모 가족" },
});
console.log("seeded family:", family);

await disconnectDb();
