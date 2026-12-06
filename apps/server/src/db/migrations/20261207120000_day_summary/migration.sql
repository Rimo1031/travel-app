-- CreateTable
CREATE TABLE "day_summary" (
    "trip_id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "items_hash" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "day_summary_pkey" PRIMARY KEY ("trip_id","date")
);

-- AddForeignKey
ALTER TABLE "day_summary" ADD CONSTRAINT "day_summary_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
