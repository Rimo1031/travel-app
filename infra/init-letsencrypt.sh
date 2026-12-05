#!/bin/sh
# Let's Encrypt 인증서 최초 발급. 레포 루트에서 실행: sh infra/init-letsencrypt.sh
# 전제: .env에 DOMAIN, CERTBOT_EMAIL, ENABLE_HTTPS=true 가 있고, DOMAIN의 DNS가 이 서버를 가리킨다.
set -eu

[ -f .env ] || { echo ".env가 없습니다 (레포 루트에서 실행하세요)" >&2; exit 1; }
set -a; . ./.env; set +a
: "${DOMAIN:?DOMAIN이 필요합니다}"
: "${CERTBOT_EMAIL:?CERTBOT_EMAIL이 필요합니다}"

compose() { docker compose -f infra/docker-compose.yml --env-file .env "$@"; }

# 1) 인증서가 없으면 nginx는 HTTP 전용으로 뜨고 /.well-known/acme-challenge/ 를 서빙한다.
compose up -d nginx

# 2) webroot 방식으로 발급.
#    DRY_RUN=1 이면 Let's Encrypt 스테이징 서버로 검증만 하고 인증서는 저장하지 않는다
#    (발급 한도를 쓰지 않고 DNS·방화벽·nginx 설정을 미리 확인할 때 사용).
compose run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot \
  -d "$DOMAIN" --email "$CERTBOT_EMAIL" --agree-tos --no-eff-email \
  --non-interactive --keep-until-expiring \
  ${DRY_RUN:+--dry-run}

if [ -n "${DRY_RUN:-}" ]; then
  echo "dry run ok: DRY_RUN 없이 다시 실행하면 실제 인증서를 발급합니다."
  exit 0
fi

# 3) HTTPS 설정으로 다시 띄우고 갱신 컨테이너를 시작한다.
compose up -d --force-recreate nginx
compose --profile https up -d certbot
echo "done: https://${DOMAIN}"
