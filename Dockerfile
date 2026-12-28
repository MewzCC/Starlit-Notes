# syntax=docker/dockerfile:1

FROM node:24-alpine AS frontend
WORKDIR /src/blog-front
COPY blog-front/package.json blog-front/package-lock.json ./
RUN npm ci
COPY blog-front/ ./
RUN npm run build

FROM golang:1.26-alpine AS backend
ARG GOPROXY=https://proxy.golang.org,direct
ARG GOSUMDB=sum.golang.org
ENV GOPROXY=${GOPROXY} \
    GOSUMDB=${GOSUMDB}
WORKDIR /src/blog-go
COPY blog-go/go.mod blog-go/go.sum ./
RUN go mod download
COPY blog-go/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/blog-go ./cmd/server

FROM nginx:alpine
ENV SERVER_HOST=127.0.0.1 \
    SERVER_PORT=8080 \
    UPLOAD_DIR=/data/uploads
RUN rm -f /etc/nginx/conf.d/default.conf && mkdir -p /data/uploads /app
COPY deploy/nginx.conf /etc/nginx/conf.d/blog.conf
COPY deploy/entrypoint.sh /entrypoint.sh
COPY --from=frontend /src/blog-front/dist /usr/share/nginx/html
COPY --from=backend /out/blog-go /app/blog-go
RUN chmod +x /entrypoint.sh
EXPOSE 80
VOLUME ["/data/uploads"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1/api/site/settings >/dev/null || exit 1
ENTRYPOINT ["/entrypoint.sh"]
