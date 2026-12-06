-- AlterTable
ALTER TABLE "stay" ADD COLUMN     "check_in" DATE,
ADD COLUMN     "check_out" DATE;

-- 묵는 기간: 둘 다 있거나 둘 다 없고, 체크아웃은 체크인보다 뒤
ALTER TABLE "stay" ADD CONSTRAINT "stay_period_check" CHECK (
  ("check_in" IS NULL AND "check_out" IS NULL)
  OR ("check_in" IS NOT NULL AND "check_out" IS NOT NULL AND "check_out" > "check_in")
);
