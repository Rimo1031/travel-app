-- 준비물 분류 바꾸기: 서류·의류·세면·전자기기·약·아이 → 할 일·필수품·의류·위생용품·전자기기·있으면 좋은 것
-- 있던 값은 옮긴다: 서류·약 → 필수품, 아이 → 기타(NULL). 의류·세면(위생용품)·전자기기는 그대로.
ALTER TYPE "packing_category" RENAME TO "packing_category_old";

CREATE TYPE "packing_category" AS ENUM ('todo', 'essentials', 'clothing', 'toiletries', 'electronics', 'extras');

ALTER TABLE "packing_item" ALTER COLUMN "category" TYPE "packing_category" USING (
  CASE "category"::text
    WHEN 'documents' THEN 'essentials'
    WHEN 'medicine' THEN 'essentials'
    WHEN 'kids' THEN NULL
    ELSE "category"::text
  END
)::"packing_category";

ALTER TABLE "packing_template_item" ALTER COLUMN "category" TYPE "packing_category" USING (
  CASE "category"::text
    WHEN 'documents' THEN 'essentials'
    WHEN 'medicine' THEN 'essentials'
    WHEN 'kids' THEN NULL
    ELSE "category"::text
  END
)::"packing_category";

DROP TYPE "packing_category_old";
