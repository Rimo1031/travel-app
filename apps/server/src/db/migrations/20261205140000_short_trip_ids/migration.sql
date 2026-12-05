-- DropForeignKey
ALTER TABLE "chat_message" DROP CONSTRAINT "chat_message_trip_id_fkey";

-- DropForeignKey
ALTER TABLE "trip_item" DROP CONSTRAINT "trip_item_trip_id_fkey";

-- AlterTable
ALTER TABLE "chat_message" ALTER COLUMN "trip_id" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "trip" DROP CONSTRAINT "trip_pkey",
ALTER COLUMN "id" SET DATA TYPE TEXT,
ADD CONSTRAINT "trip_pkey" PRIMARY KEY ("id");

-- AlterTable
ALTER TABLE "trip_item" ALTER COLUMN "trip_id" SET DATA TYPE TEXT;

-- AddForeignKey
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동 추가: 이미 있는 여행의 UUID를 짧은 ID(10자, A-Za-z0-9_-)로 바꾼다.
-- trip_item·chat_message의 trip_id는 위에서 다시 건 FK의 ON UPDATE CASCADE로 함께 바뀐다.
CREATE FUNCTION pg_temp.short_trip_id() RETURNS TEXT VOLATILE LANGUAGE SQL AS $$
  SELECT string_agg(
    substr('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', 1 + floor(random() * 64)::int, 1),
    ''
  )
  FROM generate_series(1, 10)
$$;
UPDATE "trip" SET "id" = pg_temp.short_trip_id() WHERE "id" !~ '^[A-Za-z0-9_-]{10}$';

ALTER TABLE "trip" ADD CONSTRAINT "trip_id_format_check" CHECK ("id" ~ '^[A-Za-z0-9_-]{10}$');
