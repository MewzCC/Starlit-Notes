#!/bin/sh
set -eu

NGINX_PID=""

shutdown() {
  if [ -n "$NGINX_PID" ]; then
    kill -QUIT "$NGINX_PID" 2>/dev/null || true
    wait "$NGINX_PID" 2>/dev/null || true
  fi
  kill -TERM "$BLOG_PID" 2>/dev/null || true
  wait "$BLOG_PID" 2>/dev/null || true
}

# Trust only the immediate peer of the container, never an entire bridge.
peer=${BLOG_TRUSTED_PROXY_IP:-}
conf=/etc/nginx/conf.d/blog-realip.conf
: > "$conf"
if [ -n "$peer" ]; then
  case "$peer" in
    *[!0-9.]*|0.*) echo "BLOG_TRUSTED_PROXY_IP must be a single IPv4 address" >&2; exit 1 ;;
  esac
  if ! printf '%s\n' "$peer" | awk -F '[.]' '
    NF != 4 { exit 1 }
    { for (i=1; i<=4; i++) if ($i !~ /^(0|[1-9][0-9]?[0-9]?)$/ || $i > 255) exit 1 }
  '; then
    echo "Invalid BLOG_TRUSTED_PROXY_IP" >&2
    exit 1
  fi
  printf 'set_real_ip_from %s;\nreal_ip_header X-Real-IP;\nreal_ip_recursive off;\n' "$peer" > "$conf"
fi
nginx -t
/app/migrate up
/app/blog-go &
BLOG_PID=$!

trap 'shutdown; exit 0' TERM INT

nginx -g 'daemon off;' &
NGINX_PID=$!

# Keep running until either process exits, then stop the other one.
while kill -0 "$BLOG_PID" 2>/dev/null && kill -0 "$NGINX_PID" 2>/dev/null; do
  sleep 1
done

status=0
if ! kill -0 "$BLOG_PID" 2>/dev/null; then
  wait "$BLOG_PID" || status=$?
else
  wait "$NGINX_PID" || status=$?
fi
shutdown
exit "$status"
