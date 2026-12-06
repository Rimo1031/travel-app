// db 모듈: Prisma 스키마·마이그레이션·클라이언트를 가진다. DB 접근은 이 모듈을 통해서만 한다.
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../config/env.ts";
import { PrismaClient } from "./generated/prisma/client.ts";

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
});

export async function pingDb(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}

export type {
  AppUser,
  Expense as ExpenseRecord,
  Family,
  Stay as StayRecord,
  Trip as TripRecord,
  TripItem as TripItemRecord,
} from "./generated/prisma/client.ts";
