-- CreateEnum
CREATE TYPE "expense_category" AS ENUM ('meal', 'transport', 'stay', 'sight', 'shopping');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('cash', 'card');

-- AlterTable
ALTER TABLE "trip" ADD COLUMN     "currency" CHAR(3) NOT NULL DEFAULT 'KRW',
ADD COLUMN     "fx_rate" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "expense" (
    "id" UUID NOT NULL,
    "trip_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "krw_amount" INTEGER NOT NULL,
    "fx_rate" DOUBLE PRECISION NOT NULL,
    "krw_manual" BOOLEAN NOT NULL DEFAULT false,
    "category" "expense_category",
    "title" TEXT NOT NULL,
    "payment" "payment_method" NOT NULL,
    "trip_item_id" UUID,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_trip_id_date_created_at_idx" ON "expense"("trip_id", "date", "created_at");

-- CreateIndex
CREATE INDEX "expense_trip_item_id_idx" ON "expense"("trip_item_id");

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_trip_item_id_fkey" FOREIGN KEY ("trip_item_id") REFERENCES "trip_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense" ADD CONSTRAINT "expense_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 수동 추가: 값 범위
ALTER TABLE "trip" ADD CONSTRAINT "trip_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "trip" ADD CONSTRAINT "trip_fx_rate_check" CHECK ("fx_rate" IS NULL OR "fx_rate" > 0);
ALTER TABLE "expense" ADD CONSTRAINT "expense_values_check" CHECK (
  "currency" ~ '^[A-Z]{3}$' AND "amount" > 0 AND "krw_amount" >= 0 AND "fx_rate" > 0
);

-- 수동 추가: 기존 여행의 현지 통화를 시간대로 채운다 (모르는 시간대는 KRW 그대로)
UPDATE "trip" SET "currency" = CASE "time_zone"
  WHEN 'Asia/Tokyo' THEN 'JPY'
  WHEN 'Asia/Shanghai' THEN 'CNY'
  WHEN 'Asia/Hong_Kong' THEN 'HKD'
  WHEN 'Asia/Macau' THEN 'MOP'
  WHEN 'Asia/Taipei' THEN 'TWD'
  WHEN 'Asia/Bangkok' THEN 'THB'
  WHEN 'Asia/Ho_Chi_Minh' THEN 'VND'
  WHEN 'Asia/Saigon' THEN 'VND'
  WHEN 'Asia/Manila' THEN 'PHP'
  WHEN 'Asia/Singapore' THEN 'SGD'
  WHEN 'Asia/Kuala_Lumpur' THEN 'MYR'
  WHEN 'Asia/Jakarta' THEN 'IDR'
  WHEN 'Asia/Makassar' THEN 'IDR'
  WHEN 'Pacific/Guam' THEN 'USD'
  WHEN 'Pacific/Saipan' THEN 'USD'
  WHEN 'Pacific/Honolulu' THEN 'USD'
  WHEN 'America/New_York' THEN 'USD'
  WHEN 'America/Chicago' THEN 'USD'
  WHEN 'America/Denver' THEN 'USD'
  WHEN 'America/Los_Angeles' THEN 'USD'
  WHEN 'America/Vancouver' THEN 'CAD'
  WHEN 'America/Toronto' THEN 'CAD'
  WHEN 'Australia/Sydney' THEN 'AUD'
  WHEN 'Australia/Melbourne' THEN 'AUD'
  WHEN 'Australia/Brisbane' THEN 'AUD'
  WHEN 'Pacific/Auckland' THEN 'NZD'
  WHEN 'Europe/London' THEN 'GBP'
  WHEN 'Europe/Zurich' THEN 'CHF'
  WHEN 'Europe/Paris' THEN 'EUR'
  WHEN 'Europe/Berlin' THEN 'EUR'
  WHEN 'Europe/Rome' THEN 'EUR'
  WHEN 'Europe/Madrid' THEN 'EUR'
  WHEN 'Europe/Amsterdam' THEN 'EUR'
  WHEN 'Europe/Vienna' THEN 'EUR'
  WHEN 'Europe/Prague' THEN 'CZK'
  WHEN 'Europe/Istanbul' THEN 'TRY'
  ELSE "currency"
END;
