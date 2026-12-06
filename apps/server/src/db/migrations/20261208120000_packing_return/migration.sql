-- AlterTable
ALTER TABLE "packing_item" ADD COLUMN     "return_checked_at" TIMESTAMPTZ(3),
ADD COLUMN     "return_checked_by_id" UUID;

-- AddForeignKey
ALTER TABLE "packing_item" ADD CONSTRAINT "packing_item_return_checked_by_id_fkey" FOREIGN KEY ("return_checked_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
