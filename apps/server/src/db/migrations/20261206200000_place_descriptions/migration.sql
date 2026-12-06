-- AlterTable
ALTER TABLE "trip_item" ADD COLUMN     "place_id" TEXT;

-- CreateTable
CREATE TABLE "place_description" (
    "place_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "place_description_pkey" PRIMARY KEY ("place_id")
);

-- 기존 일정: 검색으로 고른 장소의 지도 링크(query_place_id=...)에서 장소 ID를 꺼낸다
UPDATE "trip_item"
SET "place_id" = substring("map_url" from '[?&]query_place_id=([A-Za-z0-9_-]+)')
WHERE "map_url" ~ '[?&]query_place_id=[A-Za-z0-9_-]+';
