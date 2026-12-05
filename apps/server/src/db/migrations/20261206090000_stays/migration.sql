-- CreateTable
CREATE TABLE "stay" (
    "id" UUID NOT NULL,
    "trip_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "map_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stay_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stay_trip_id_created_at_idx" ON "stay"("trip_id", "created_at");

-- AddForeignKey
ALTER TABLE "stay" ADD CONSTRAINT "stay_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 수동 추가: 좌표 범위
ALTER TABLE "stay" ADD CONSTRAINT "stay_coords_check" CHECK ("lat" BETWEEN -90 AND 90 AND "lng" BETWEEN -180 AND 180);
