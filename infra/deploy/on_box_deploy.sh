#!/bin/bash
# Runs ON the EC2 instance, invoked by the deploy workflow via SSM. Non-secret
# config arrives as environment variables exported by the SSM command; secrets
# are read from SSM here, by the instance role, so they never pass through CI.
set -euo pipefail

cd "$(dirname "$0")"

log() { echo "=== [on_box_deploy $(date -u +%H:%M:%S)] $* ==="; }

prune_unused_images() {
  log "Pruning unused images older than 24 hours"
  docker image prune --all --force --filter 'until=24h' | tail -n 1
  df -h /
}

: "${API_IMAGE_URI:?}" "${API_HOSTNAME:?}" "${API_GITHUB_CLIENT_ID:?}" "${API_GOOGLE_CLIENT_ID:?}" \
  "${API_AGENTID_CLIENT_ID:?}" \
  "${ARTIFACTS_BUCKET:?}" "${EXPORTS_BUCKET:?}" "${IMPORTS_BUCKET:?}" \
  "${EXPORT_RETENTION_DAYS:?}" \
  "${API_S3_ENDPOINT:?}" "${PG_BACKUP_IMAGE_URI:?}" \
  "${PG_BACKUP_BUCKET:?}" "${SSM_SECRET_PREFIX:?}" "${AWS_REGION:?}" \
  "${DATA_VOLUME_ID:?}" "${DOZZLE_HOSTNAME:?}" \
  "${INTERNAL_PORT:?}" "${LOG_INGEST_PORT:?}" "${APP_HOST_DOMAIN:?}" \
  "${API_CLOUDFLARE_ZONE_ID:?}" "${UMAMI_HOSTNAME:?}" "${METRICS_INGEST_PORT:?}" "${GRAFANA_HOSTNAME:?}"

# Per-deployment values no infrastructure resource feeds, still overridable from
# the deploy so they never have to be edited here. The host port bindings are
# loopback-only in docker-compose.yml; they are not the public surface. The
# MinIO ports are set because compose substitutes the whole file even though
# production does not run that service.
API_PORT="${API_PORT:-3000}"
API_DB_USER="${API_DB_USER:-nibrun}"
API_DB_NAME="${API_DB_NAME:-nibrun}"
API_DB_PORT="${API_DB_PORT:-5432}"
PGWEB_PORT="${PGWEB_PORT:-8081}"
UMAMI_PORT="${UMAMI_PORT:-3003}"
GRAFANA_PORT="${GRAFANA_PORT:-3004}"
PROMETHEUS_PORT="${PROMETHEUS_PORT:-9090}"
API_S3_PORT="${API_S3_PORT:-9000}"
API_S3_CONSOLE_PORT="${API_S3_CONSOLE_PORT:-9001}"
DOZZLE_PORT="${DOZZLE_PORT:-8080}"
VICTORIALOGS_PORT="${VICTORIALOGS_PORT:-9428}"
VICTORIALOGS_RETENTION_PERIOD="${VICTORIALOGS_RETENTION_PERIOD:-30d}"

# Docker does not create missing host directories for local volumes with
# `o: bind` driver_opts (unlike container bind mounts) — volume creation fails.
# Postgres and the log store: production talks to real S3, so MinIO does not run
# here and has no volume to back.
log "Ensuring the persistent data volume is mounted and holds the data-bearing volumes"
bash ensure_data_volume.sh volumes/postgres-data volumes/victorialogs-data volumes/umami-data volumes/prometheus-data volumes/grafana-data volumes/docker-metrics-data
chown 472:0 /data/volumes/grafana-data
chown 65534:65534 /data/volumes/prometheus-data

secret() {
  aws ssm get-parameter --name "${SSM_SECRET_PREFIX}/$1" --with-decryption \
    --query Parameter.Value --output text
}

CLOUDFLARED_TOKEN="$(secret cloudflared_token)"
API_DB_PASSWORD="$(secret api_db_password)"
API_BETTER_AUTH_SECRET="$(secret api_better_auth_secret)"
API_TENANT_SECRETS_KEY="$(secret api_tenant_secrets_key)"
API_GITHUB_CLIENT_SECRET="$(secret api_github_client_secret)"
API_GOOGLE_CLIENT_SECRET="$(secret api_google_client_secret)"
API_AGENTID_CLIENT_SECRET="$(secret api_agentid_client_secret)"
API_POLAR_ACCESS_TOKEN=
API_POLAR_WEBHOOK_SECRET=
if [[ -n "${API_POLAR_HOBBY_PRODUCT_ID:-}" ]]; then
  API_POLAR_ACCESS_TOKEN="$(secret api_polar_access_token)"
  API_POLAR_WEBHOOK_SECRET="$(secret api_polar_webhook_secret)"
  : "${API_POLAR_ACCESS_TOKEN:?}" "${API_POLAR_WEBHOOK_SECRET:?}"
fi
API_CLOUDFLARE_API_TOKEN="$(secret api_cloudflare_api_token)"
API_S3_ACCESS_KEY_ID="$(secret api_s3_access_key_id)"
API_S3_SECRET_ACCESS_KEY="$(secret api_s3_secret_access_key)"
PGWEB_AUTH_USER="$(secret pgweb_auth_user)"
PGWEB_AUTH_PASS="$(secret pgweb_auth_pass)"
UMAMI_DB_PASSWORD="$(secret umami_db_password)"
UMAMI_APP_SECRET="$(secret umami_app_secret)"
UMAMI_TWO_FACTOR_ENCRYPTION_KEY="$(secret umami_two_factor_encryption_key)"
UMAMI_ADMIN_USERNAME="$(secret umami_admin_username)"
UMAMI_ADMIN_PASSWORD="$(secret umami_admin_password)"
UMAMI_MCP_API_KEY="$(secret umami_mcp_api_key)"

umask 077

# Every key here is a compose substitution variable; docker-compose.yml maps each
# onto the name the image expects. Values fixed by the compose topology
# (container ports, internal service URLs) deliberately do not appear.
cat > .env <<EOF
AWS_REGION=${AWS_REGION}
CLOUDFLARED_TOKEN=${CLOUDFLARED_TOKEN}

API_IMAGE_URI=${API_IMAGE_URI}
API_HOSTNAME=${API_HOSTNAME}
API_PORT=${API_PORT}
API_BASE_URL=https://${API_HOSTNAME}
API_BETTER_AUTH_SECRET=${API_BETTER_AUTH_SECRET}
API_TENANT_SECRETS_KEY=${API_TENANT_SECRETS_KEY}
API_GITHUB_CLIENT_ID=${API_GITHUB_CLIENT_ID}
API_GITHUB_CLIENT_SECRET=${API_GITHUB_CLIENT_SECRET}
API_GOOGLE_CLIENT_ID=${API_GOOGLE_CLIENT_ID}
API_GOOGLE_CLIENT_SECRET=${API_GOOGLE_CLIENT_SECRET}
API_AGENTID_CLIENT_ID=${API_AGENTID_CLIENT_ID}
API_AGENTID_CLIENT_SECRET=${API_AGENTID_CLIENT_SECRET}
API_POLAR_SERVER=${API_POLAR_SERVER:-}
API_POLAR_FREE_PRODUCT_ID=${API_POLAR_FREE_PRODUCT_ID:-}
API_POLAR_HOBBY_PRODUCT_ID=${API_POLAR_HOBBY_PRODUCT_ID:-}
API_POLAR_PRO_PRODUCT_ID=${API_POLAR_PRO_PRODUCT_ID:-}
API_POLAR_ACCESS_TOKEN='${API_POLAR_ACCESS_TOKEN}'
API_POLAR_WEBHOOK_SECRET='${API_POLAR_WEBHOOK_SECRET}'
APP_HOST_DOMAIN=${APP_HOST_DOMAIN}
API_CLOUDFLARE_API_TOKEN=${API_CLOUDFLARE_API_TOKEN}
API_CLOUDFLARE_ZONE_ID=${API_CLOUDFLARE_ZONE_ID}

API_DB_USER=${API_DB_USER}
API_DB_PASSWORD=${API_DB_PASSWORD}
API_DB_NAME=${API_DB_NAME}
API_DB_PORT=${API_DB_PORT}

PGWEB_PORT=${PGWEB_PORT}
PGWEB_AUTH_USER=${PGWEB_AUTH_USER}
PGWEB_AUTH_PASS=${PGWEB_AUTH_PASS}

UMAMI_PORT=${UMAMI_PORT}
UMAMI_HOSTNAME=${UMAMI_HOSTNAME}
UMAMI_DB_PASSWORD=${UMAMI_DB_PASSWORD}
UMAMI_APP_SECRET=${UMAMI_APP_SECRET}
UMAMI_TWO_FACTOR_ENCRYPTION_KEY=${UMAMI_TWO_FACTOR_ENCRYPTION_KEY}
UMAMI_ADMIN_USERNAME=${UMAMI_ADMIN_USERNAME}
UMAMI_ADMIN_PASSWORD=${UMAMI_ADMIN_PASSWORD}
UMAMI_MCP_API_KEY=${UMAMI_MCP_API_KEY}

API_S3_ENDPOINT=${API_S3_ENDPOINT}
ARTIFACTS_BUCKET=${ARTIFACTS_BUCKET}
EXPORTS_BUCKET=${EXPORTS_BUCKET}
IMPORTS_BUCKET=${IMPORTS_BUCKET}
EXPORT_RETENTION_DAYS=${EXPORT_RETENTION_DAYS}
API_S3_ACCESS_KEY_ID=${API_S3_ACCESS_KEY_ID}
API_S3_SECRET_ACCESS_KEY=${API_S3_SECRET_ACCESS_KEY}
API_S3_PORT=${API_S3_PORT}
API_S3_CONSOLE_PORT=${API_S3_CONSOLE_PORT}

PG_BACKUP_IMAGE_URI=${PG_BACKUP_IMAGE_URI}
PG_BACKUP_BUCKET=${PG_BACKUP_BUCKET}

DOZZLE_HOSTNAME=${DOZZLE_HOSTNAME}
DOZZLE_PORT=${DOZZLE_PORT}

VPC_IPV4_CIDR_BLOCK=${VPC_IPV4_CIDR_BLOCK:?}
INTERNAL_PORT=${INTERNAL_PORT}
LOG_INGEST_PORT=${LOG_INGEST_PORT}

VICTORIALOGS_PORT=${VICTORIALOGS_PORT}
VICTORIALOGS_RETENTION_PERIOD=${VICTORIALOGS_RETENTION_PERIOD}

PROMETHEUS_PORT=${PROMETHEUS_PORT}
METRICS_INGEST_PORT=${METRICS_INGEST_PORT}
GRAFANA_HOSTNAME=${GRAFANA_HOSTNAME}
GRAFANA_PORT=${GRAFANA_PORT}
DOCKER_METRICS_CONFIG_SHA256=$(sha256sum infra/alloy/docker.alloy | cut -d ' ' -f 1)
EOF

compose="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

# `compose up` reports a taken port as a docker-proxy bind failure minutes in,
# costing a CI round trip to learn what the box knew before it started. The edge
# binds every interface, so any listener on the port collides whatever address it
# holds — including a loopback-only one, which is how Dozzle's 8080 broke this.
# Compose removes the previous single proxy as an orphan on the first upgrade.
require_free_port() {
  local name=$1 port=$2 holder
  log "Checking port ${port} is free"
  holder=$(ss -lntpH "sport = :${port}")
  [ -n "$holder" ] || return 0
  case "$(docker ps --filter "publish=${port}" --format '{{.Names}}')" in
    internal-caddy|caddy) return 0 ;;
  esac
  log "${name} ${port} is already held:"
  printf '%s\n' "$holder"
  exit 1
}

require_free_port INTERNAL_PORT "${INTERNAL_PORT}"
require_free_port LOG_INGEST_PORT "${LOG_INGEST_PORT}"
require_free_port METRICS_INGEST_PORT "${METRICS_INGEST_PORT}"

# Recover headroom before downloading another release; keep recent images cached
# for rollbacks. Docker also preserves every image referenced by a container.
prune_unused_images

log "Pulling images"
$compose pull

log "Starting Umami before exposing its public route"
$compose up -d --wait --wait-timeout 180 umami
log "Seeding Umami administrator, website and MCP key"
UMAMI_MCP_API_KEY="$UMAMI_MCP_API_KEY" $compose exec -T -e UMAMI_MCP_API_KEY \
  umami node --input-type=module < seed-umami.mjs

log "Starting services (up -d --remove-orphans)"
$compose up -d --remove-orphans

# Gate the deploy on container health: every long-running service must report a
# `healthy` healthcheck, and one-shot services (migrations) must have exited 0.
# Poll until that holds or we time out, then fail so CI/SSM surfaces a bad deploy
# instead of reporting success while a container is unhealthy or crash-looping.
# Parsed with pure shell (the box has no jq).
log "Waiting for all containers to become healthy"
deadline=$((SECONDS + 360))
while :; do
  unhealthy=""
  while IFS='|' read -r name state health exitcode; do
    [ -z "$name" ] && continue
    if [ -n "$health" ]; then
      [ "$health" = "healthy" ] || unhealthy="${unhealthy}${name}: health=${health}\n"
    elif [ "$state" = "exited" ]; then
      [ "${exitcode:-0}" = "0" ] || unhealthy="${unhealthy}${name}: exited(${exitcode})\n"
    elif [ "$state" != "running" ]; then
      unhealthy="${unhealthy}${name}: state=${state}\n"
    fi
  done <<EOF
$($compose ps -a --format '{{.Name}}|{{.State}}|{{.Health}}|{{.ExitCode}}')
EOF
  [ -z "$unhealthy" ] && { log "All containers healthy"; break; }
  if [ "$SECONDS" -ge "$deadline" ]; then
    log "Containers not healthy after timeout:"
    printf '%b' "$unhealthy"
    $compose ps -a --format 'table {{.Name}}\t{{.Status}}'
    exit 1
  fi
  sleep 5
done

# Compose does not recreate a container when only its mounted config changes.
log "Reloading both Caddy proxies"
for proxy in internal-caddy public-caddy; do
  $compose exec -T "$proxy" caddy reload --config /etc/caddy/Caddyfile --force
done

prune_unused_images

log "Compose service status"
$compose ps -a --format 'table {{.Name}}\t{{.Status}}'

log "Image versions"
$compose images

log "Deploy finished"
