# syntax=docker/dockerfile:1

FROM node:24-alpine AS frontend
WORKDIR /src/blog-front
COPY blog-front/package.json blog-front/package-lock.json ./
RUN npm ci
COPY blog-front/ ./
RUN npm run build
# Vite copies public files with their source modes, which may be owner-only on the build host.
RUN find dist -type d -exec chmod 755 {} + && find dist -type f -exec chmod 644 {} +

FROM golang:1.26-alpine AS backend
ARG GOPROXY=https://proxy.golang.org,direct
ARG GOSUMDB=sum.golang.org
ENV GOPROXY=${GOPROXY} \
    GOSUMDB=${GOSUMDB}
WORKDIR /src/blog-go
COPY blog-go/go.mod blog-go/go.sum ./
RUN go mod download
COPY blog-go/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/blog-go ./cmd/server && \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate

FROM nginx:alpine
ADD --checksum=sha256:6521281ff8f6a9c03559cf8b140fc7d7e884e1d56fb439cc3e32dc533c8aea4e https://raw.githubusercontent.com/lionsoul2014/ip2region/e31db9f94e88/data/ip2region_v4.xdb /app/
ADD --checksum=sha256:ff19d609aed160428dc1070af2a9bcd1ddefbb2e74704086f6da701e4ef586f4 https://raw.githubusercontent.com/lionsoul2014/ip2region/e31db9f94e88/data/ip2region_v6.xdb /app/
ENV IP2REGION_DIR=/app
ENV SERVER_HOST=127.0.0.1 \
    BLOG_INDEX_FILE=/usr/share/nginx/html/index.html \
    SERVER_PORT=8080 \
    UPLOAD_DIR=/data/uploads
RUN rm -f /etc/nginx/conf.d/default.conf && mkdir -p /data/uploads /app
COPY deploy/nginx.conf /etc/nginx/conf.d/blog.conf
COPY deploy/entrypoint.sh /entrypoint.sh
COPY --from=frontend /src/blog-front/dist /usr/share/nginx/html
COPY --from=backend /out/blog-go /app/blog-go
COPY --from=backend /out/migrate /app/migrate
RUN chmod +x /entrypoint.sh
EXPOSE 80
VOLUME ["/data/uploads"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1/api/site/settings >/dev/null || exit 1
ENTRYPOINT ["/entrypoint.sh"]
