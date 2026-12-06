-- CreateEnum
CREATE TYPE "packing_category" AS ENUM ('documents', 'clothing', 'toiletries', 'electronics', 'medicine', 'kids');

-- CreateTable
CREATE TABLE "packing_item" (
    "id" UUID NOT NULL,
    "trip_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "category" "packing_category",
    "memo" TEXT,
    "position" INTEGER NOT NULL,
    "assignee_id" UUID,
    "checked_at" TIMESTAMPTZ(3),
    "checked_by_id" UUID,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "packing_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "packing_template_item" (
    "id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "category" "packing_category",
    "memo" TEXT,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "packing_template_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "packing_item_trip_id_position_idx" ON "packing_item"("trip_id", "position");

-- CreateIndex
CREATE INDEX "packing_template_item_family_id_position_idx" ON "packing_template_item"("family_id", "position");

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_checked_by_id_fkey" FOREIGN KEY ("checked_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packing_template_item" ADD CONSTRAINT "packing_template_item_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수량: 1–99
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99);
ALTER TABLE "packing_template_item" ADD CONSTRAINT "packing_template_item_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99);
