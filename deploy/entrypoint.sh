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
