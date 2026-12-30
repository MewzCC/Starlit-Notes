#!/bin/sh
# 用法：DEPLOY_SHA=<已验证的完整提交 SHA> sh deploy/update.sh [仓库目录]
set -eu
DIR="${1:-$(dirname "$0")/..}"
cd "$DIR"

# Serialize builds as well as migrations when the two-minute poll overlaps.
exec 9>"$(git rev-parse --git-path starlit-deploy.lock)"
flock -n 9 || { echo "Deployment already running" >&2; exit 1; }
if [ -n "${DEPLOY_SHA:-}" ]; then
  [ "$(git rev-parse HEAD)" = "$DEPLOY_SHA" ] || {
    echo "Checkout does not match approved DEPLOY_SHA" >&2
    exit 1
  }
else
  git pull --ff-only
fi

docker compose build blog
docker compose run --rm --no-deps -T --entrypoint /app/migrate blog up
docker compose up -d --no-build --remove-orphans --wait
