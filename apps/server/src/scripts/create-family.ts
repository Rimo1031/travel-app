// 첫 가족과 첫 초대 링크를 만든다. 가입이 초대 전용이라 맨 처음 한 명은 이걸로 시작한다.
// 실행: pnpm --filter @travel/server script src/scripts/create-family.ts "김씨네"
// 출력된 링크를 7일 안에 열어 Google로 로그인하면 그 가족의 첫 구성원이 된다. 이후 초대는 앱에서 만든다.
import { createInvite } from "../auth/index.ts";
import { env } from "../config/env.ts";
import { disconnectDb, prisma } from "../db/index.ts";

const name = process.argv[2]?.trim();
if (!name) {
  console.error('가족 이름을 넣어 주세요: ... create-family.ts "김씨네"');
  process.exit(1);
}

const family = await prisma.family.create({ data: { name } });
const { code, expiresAt } = await createInvite({ familyId: family.id, userId: null });

console.log(`가족을 만들었어요: ${family.name} (${family.id})`);
console.log(`첫 초대 링크 (${expiresAt.toLocaleString("ko-KR")}까지, 한 번만):`);
console.log(`  ${env.PUBLIC_BASE_URL}/invite/${code}`);

await disconnectDb();
