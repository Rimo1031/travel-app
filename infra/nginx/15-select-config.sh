#!/bin/sh
# nginx 공식 이미지의 entrypoint가 20-envsubst-on-templates.sh 보다 먼저 실행한다.
# ENABLE_HTTPS와 인증서 존재 여부에 따라 HTTP 전용 / HTTPS 설정 템플릿을 고른다.
set -eu

DOMAIN="${DOMAIN:-localhost}"
mkdir -p /etc/nginx/templates

cert="/etc/letsencrypt/live/${DOMAIN}/fullchain.pem"
if [ "${ENABLE_HTTPS:-false}" = "true" ] && [ -f "$cert" ]; then
  cp /etc/nginx/templates-available/https.conf.template /etc/nginx/templates/default.conf.template
  echo "15-select-config: HTTPS enabled for ${DOMAIN}"
  # certbot이 갱신한 인증서를 반영하도록 주기적으로 reload 한다.
  (while sleep 12h; do nginx -s reload; done) &
else
  if [ "${ENABLE_HTTPS:-false}" = "true" ]; then
    echo "15-select-config: ${cert} not found; serving HTTP only until the certificate is issued" >&2
  fi
  cp /etc/nginx/templates-available/http.conf.template /etc/nginx/templates/default.conf.template
  echo "15-select-config: HTTP only"
fi
