-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "expense_category" ADD VALUE 'flight';
ALTER TYPE "expense_category" ADD VALUE 'insurance';
ALTER TYPE "expense_category" ADD VALUE 'telecom';

-- AlterTable
ALTER TABLE "expense" ADD COLUMN     "paid_on" DATE,
ALTER COLUMN "date" DROP NOT NULL;

-- 수동 추가: 결제일은 준비 경비(날짜 없음)에만
ALTER TABLE "expense" ADD CONSTRAINT "expense_paid_on_check" CHECK ("date" IS NULL OR "paid_on" IS NULL);
-- 수동 추가: 준비 경비는 일정에 연결하지 않는다
ALTER TABLE "expense" ADD CONSTRAINT "expense_prep_item_check" CHECK ("date" IS NOT NULL OR "trip_item_id" IS NULL);
