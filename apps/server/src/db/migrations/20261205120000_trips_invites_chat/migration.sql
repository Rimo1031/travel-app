-- CreateEnum
CREATE TYPE "item_category" AS ENUM ('meal', 'sight', 'transport', 'stay');

-- CreateEnum
CREATE TYPE "chat_role" AS ENUM ('user', 'assistant');

-- AlterTable
ALTER TABLE "app_user" ADD COLUMN     "email" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "trip" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "destination_name" TEXT NOT NULL,
    "destination_lat" DOUBLE PRECISION,
    "destination_lng" DOUBLE PRECISION,
    "time_zone" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_item" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "category" "item_category",
    "place_name" TEXT,
    "address" TEXT,
    "place_lat" DOUBLE PRECISION,
    "place_lng" DOUBLE PRECISION,
    "map_url" TEXT,
    "memo" TEXT,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "trip_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invite" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "code_hash" TEXT NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "used_by_id" UUID,

    CONSTRAINT "invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_message" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "chat_role" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trip_family_id_start_date_idx" ON "trip"("family_id", "start_date");

-- CreateIndex
CREATE INDEX "trip_item_trip_id_date_position_idx" ON "trip_item"("trip_id", "date", "position");

-- CreateIndex
CREATE UNIQUE INDEX "invite_code_hash_key" ON "invite"("code_hash");

-- CreateIndex
CREATE INDEX "invite_family_id_idx" ON "invite"("family_id");

-- CreateIndex
CREATE INDEX "chat_message_trip_id_user_id_created_at_idx" ON "chat_message"("trip_id", "user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invite" ADD CONSTRAINT "invite_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invite" ADD CONSTRAINT "invite_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invite" ADD CONSTRAINT "invite_used_by_id_fkey" FOREIGN KEY ("used_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동 추가: Prisma 스키마로 표현할 수 없는 값 검사
ALTER TABLE "trip" ADD CONSTRAINT "trip_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "trip" ADD CONSTRAINT "trip_destination_coords_check" CHECK (
    ("destination_lat" IS NULL AND "destination_lng" IS NULL)
    OR ("destination_lat" BETWEEN -90 AND 90 AND "destination_lng" BETWEEN -180 AND 180)
);
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_position_check" CHECK ("position" >= 0);
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_place_coords_check" CHECK (
    ("place_lat" IS NULL AND "place_lng" IS NULL)
    OR ("place_lat" BETWEEN -90 AND 90 AND "place_lng" BETWEEN -180 AND 180)
);
ALTER TABLE "invite" ADD CONSTRAINT "invite_used_check" CHECK ("used_by_id" IS NULL OR "used_at" IS NOT NULL);
