-- 준비물을 사람별로 나눈다 (docs/packing.md): 여행 준비물은 여행 + 주인(owner)에, 기본 목록은 사람에 속한다.
-- 있던 데이터 옮기기:
--   · 챙길 사람(assignee)이 있던 준비물 → 그 사람 것
--   · 공용(assignee 없음) 준비물 → 그 여행 가족 모두에게 하나씩 복사 (체크 상태 포함).
--     그 사람에게 같은 제목(앞뒤 공백·대소문자 무시)이 이미 있으면 건너뛴다.
--   · 가족 기본 목록 → 가족 모두에게 복사

-- ── packing_item ──

ALTER TABLE "packing_item" ADD COLUMN "owner_id" UUID;

UPDATE "packing_item" SET "owner_id" = "assignee_id" WHERE "assignee_id" IS NOT NULL;

INSERT INTO "packing_item" (
  "id", "trip_id", "owner_id", "title", "quantity", "category", "memo", "position",
  "checked_at", "return_checked_at", "created_at", "updated_at"
)
SELECT
  gen_random_uuid(), p."trip_id", u."id", p."title", p."quantity", p."category", p."memo", p."position",
  p."checked_at", p."return_checked_at", p."created_at", p."updated_at"
FROM "packing_item" p
JOIN "trip" t ON t."id" = p."trip_id"
JOIN "app_user" u ON u."family_id" = t."family_id"
WHERE p."owner_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "packing_item" q
    WHERE q."trip_id" = p."trip_id"
      AND q."owner_id" = u."id"
      AND lower(btrim(q."title")) = lower(btrim(p."title"))
  );

DELETE FROM "packing_item" WHERE "owner_id" IS NULL;

-- 사람마다 순서를 0부터 다시 매긴다 (공용·담당 항목이 섞였으므로)
UPDATE "packing_item" p SET "position" = r."rn" - 1
FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "trip_id", "owner_id" ORDER BY "position", "created_at", "id"
  ) AS "rn"
  FROM "packing_item"
) r
WHERE p."id" = r."id";

ALTER TABLE "packing_item" DROP CONSTRAINT "packing_item_assignee_id_fkey";
ALTER TABLE "packing_item" DROP CONSTRAINT "packing_item_checked_by_id_fkey";
ALTER TABLE "packing_item" DROP CONSTRAINT "packing_item_created_by_id_fkey";
ALTER TABLE "packing_item" DROP CONSTRAINT "packing_item_return_checked_by_id_fkey";
ALTER TABLE "packing_item" DROP CONSTRAINT "packing_item_updated_by_id_fkey";
DROP INDEX "packing_item_trip_id_position_idx";

ALTER TABLE "packing_item" DROP COLUMN "assignee_id",
DROP COLUMN "checked_by_id",
DROP COLUMN "created_by_id",
DROP COLUMN "return_checked_by_id",
DROP COLUMN "updated_by_id",
ALTER COLUMN "owner_id" SET NOT NULL;

CREATE INDEX "packing_item_trip_id_owner_id_position_idx" ON "packing_item"("trip_id", "owner_id", "position");

ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── packing_template_item ──

ALTER TABLE "packing_template_item" ADD COLUMN "user_id" UUID;

INSERT INTO "packing_template_item" (
  "id", "family_id", "user_id", "title", "quantity", "category", "memo", "position", "created_at"
)
SELECT
  gen_random_uuid(), ti."family_id", u."id", ti."title", ti."quantity", ti."category", ti."memo",
  ti."position", ti."created_at"
FROM "packing_template_item" ti
JOIN "app_user" u ON u."family_id" = ti."family_id"
WHERE ti."user_id" IS NULL;

DELETE FROM "packing_template_item" WHERE "user_id" IS NULL;

ALTER TABLE "packing_template_item" DROP CONSTRAINT "packing_template_item_family_id_fkey";
DROP INDEX "packing_template_item_family_id_position_idx";

ALTER TABLE "packing_template_item" DROP COLUMN "family_id",
ALTER COLUMN "user_id" SET NOT NULL;

CREATE INDEX "packing_template_item_user_id_position_idx" ON "packing_template_item"("user_id", "position");

ALTER TABLE "packing_template_item" ADD CONSTRAINT "packing_template_item_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
