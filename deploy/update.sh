#!/bin/sh
# 在部署目录执行：拉取最新源码、本地重新构建镜像并重启容器
# 用法：deploy/update.sh [仓库目录，默认脚本所在仓库根目录]
set -eu
DIR="${1:-$(dirname "$0")/..}"
cd "$DIR"

git pull --ff-only
docker compose up -d --build --remove-orphans
docker image prune -f >/dev/null 2>&1 || true
