-- AlterTable
ALTER TABLE "trip_item" ADD COLUMN     "visited_at" TIMESTAMPTZ(3),
ADD COLUMN     "visited_by_id" UUID;

-- AddForeignKey
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_visited_by_id_fkey" FOREIGN KEY ("visited_by_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
