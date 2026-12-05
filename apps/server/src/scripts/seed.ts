// 개발용 시드. 실행: pnpm db:seed
// 개발용 가족·사용자(dev@example.com, DEV_AUTH_USER_EMAIL과 맞춘다)와 샘플 여행을 만든다. 여러 번 실행해도 된다.
import { disconnectDb, prisma } from "../db/index.ts";

const DEMO_FAMILY_ID = "00000000-0000-4000-8000-000000000001";
const DEMO_USER_ID = "00000000-0000-4000-8000-000000000002";
const DEMO_TRIP_ID = "00000000-0000-4000-8000-000000000003";

await prisma.family.upsert({
  where: { id: DEMO_FAMILY_ID },
  update: {},
  create: { id: DEMO_FAMILY_ID, name: "데모 가족" },
});

await prisma.appUser.upsert({
  where: { id: DEMO_USER_ID },
  update: {},
  create: {
    id: DEMO_USER_ID,
    familyId: DEMO_FAMILY_ID,
    cognitoSub: "dev-local",
    email: "dev@example.com",
    displayName: "개발자",
  },
});

const existing = await prisma.trip.findUnique({ where: { id: DEMO_TRIP_ID } });
if (!existing) {
  const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
  await prisma.trip.create({
    data: {
      id: DEMO_TRIP_ID,
      familyId: DEMO_FAMILY_ID,
      createdById: DEMO_USER_ID,
      name: "제주 가족여행 (샘플)",
      startDate: day("2027-03-01"),
      endDate: day("2027-03-04"),
      destinationName: "제주",
      destinationLat: 33.4996,
      destinationLng: 126.5312,
      timeZone: "Asia/Seoul",
      items: {
        create: [
          { date: day("2027-03-01"), position: 0, title: "제주공항 도착", category: "transport" },
          {
            date: day("2027-03-01"),
            position: 1,
            title: "점심 · 고기국수",
            category: "meal",
            placeName: "자매국수 본점",
          },
          {
            date: day("2027-03-01"),
            position: 2,
            title: "숙소 체크인",
            category: "stay",
            placeName: "애월 해안 펜션",
          },
          {
            date: day("2027-03-02"),
            position: 0,
            title: "한림공원",
            category: "sight",
            address: "제주시 한림읍 한림로 300",
          },
          {
            date: day("2027-03-02"),
            position: 1,
            title: "점심 · 협재 해변 카페",
            category: "meal",
          },
          { date: day("2027-03-04"), position: 0, title: "제주공항 출발", category: "transport" },
        ],
      },
    },
  });
}

console.log("seeded: 데모 가족, dev@example.com, 샘플 여행");
await disconnectDb();
