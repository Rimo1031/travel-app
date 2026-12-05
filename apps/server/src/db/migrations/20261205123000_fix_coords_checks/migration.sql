-- 좌표 CHECK 수정: 한쪽만 NULL이면 BETWEEN이 NULL이 되어 CHECK를 통과하던 문제.
-- 둘 다 NULL이거나, 둘 다 값이 있고 범위 안이어야 한다.
ALTER TABLE "trip" DROP CONSTRAINT "trip_destination_coords_check";
ALTER TABLE "trip" ADD CONSTRAINT "trip_destination_coords_check" CHECK (
    ("destination_lat" IS NULL AND "destination_lng" IS NULL)
    OR (
        "destination_lat" IS NOT NULL AND "destination_lng" IS NOT NULL
        AND "destination_lat" BETWEEN -90 AND 90
        AND "destination_lng" BETWEEN -180 AND 180
    )
);

ALTER TABLE "trip_item" DROP CONSTRAINT "trip_item_place_coords_check";
ALTER TABLE "trip_item" ADD CONSTRAINT "trip_item_place_coords_check" CHECK (
    ("place_lat" IS NULL AND "place_lng" IS NULL)
    OR (
        "place_lat" IS NOT NULL AND "place_lng" IS NOT NULL
        AND "place_lat" BETWEEN -90 AND 90
        AND "place_lng" BETWEEN -180 AND 180
    )
);
