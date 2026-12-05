-- 로그인을 Cognito 대신 Google OpenID Connect로 직접 한다. 사용자 식별자 컬럼 이름만 바꾼다(값 유지).
ALTER TABLE "app_user" RENAME COLUMN "cognito_sub" TO "google_sub";
ALTER INDEX "app_user_cognito_sub_key" RENAME TO "app_user_google_sub_key";
