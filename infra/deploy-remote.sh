#!/bin/sh
# 서버에서 실행되는 배포 단계. GitHub Actions(.github/workflows/deploy.yml)가 ~/.travel-deploy/ 에
# 이 파일과 env(서버 .env 내용)를 올리고, GHCR에 docker login 한 뒤 실행한다:
#   sh ~/.travel-deploy/deploy.sh <커밋 SHA> <owner/repo>
# 하는 일: 레포를 그 커밋으로 맞춤(compose 파일·인증서 스크립트용) → .env 교체 → 이미지 pull →
#          마이그레이션 적용(migrate deploy) → 컨테이너 교체 후 healthcheck 대기 → 오래된 이미지 정리.
set -eu

sha="${1:?커밋 SHA가 필요합니다}"
repo="${2:?owner/repo가 필요합니다}"
app_dir="${APP_DIR:-$HOME/travel-app}"
drop="$HOME/.travel-deploy"

if [ ! -d "$app_dir/.git" ]; then
  git clone --quiet "https://github.com/$repo.git" "$app_dir"
fi
cd "$app_dir"
git fetch --quiet --depth=1 origin "$sha"
git checkout --quiet --detach FETCH_HEAD

install -m 600 "$drop/env" .env
rm -f "$drop/env"

compose() { docker compose -f infra/docker-compose.yml --env-file .env "$@"; }

compose --profile migrate pull --quiet app nginx migrate
compose --profile migrate run --rm migrate
compose up -d --no-build --wait --wait-timeout 180

# 쓰지 않는 이미지 중 1주일 넘은 것 정리 (이전 배포 이미지가 쌓이지 않게)
docker image prune -af --filter "until=168h" >/dev/null

echo "deployed $(git rev-parse --short HEAD)"
