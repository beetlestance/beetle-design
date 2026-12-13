# syntax=docker/dockerfile:1
# One build stage, two runtime images: `backend` (also runs setup) and `web` (Nginx).

FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY contracts/package.json contracts/
COPY backend/package.json backend/
COPY web/package.json web/
COPY cli/package.json cli/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY contracts contracts
COPY backend backend
COPY web web
COPY cli cli
COPY tools tools
RUN npm run build

# The backend's only runtime package: sharp with the libvips build for this image's platform.
FROM node:24-alpine AS backend-deps
WORKDIR /deps
COPY package.json package-lock.json ./
COPY contracts/package.json contracts/
COPY backend/package.json backend/
COPY web/package.json web/
COPY cli/package.json cli/
RUN npm ci --omit=dev --workspace=@beetle-design/backend --ignore-scripts --no-audit --no-fund \
 && rm -rf node_modules/@beetle-design \
 && test -d node_modules/@img/sharp-libvips-linuxmusl-$(node -p "process.arch")

FROM node:24-alpine AS backend
ARG VCS_REF=local
LABEL org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.revision="${VCS_REF}"
# A new named volume copies this folder's owner, so the data volume starts owned by node (1000).
RUN mkdir -p /data && chown node:node /data && chmod 0700 /data
COPY --from=build /src/dist/backend /app
COPY --from=backend-deps /deps/node_modules /app/node_modules
ENV NODE_ENV=production BEETLE_DESIGN_DATA=/data
USER node
EXPOSE 4571
CMD ["node", "/app/main.js"]

FROM nginxinc/nginx-unprivileged:1.29-alpine AS web
ARG VCS_REF=local
LABEL org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.revision="${VCS_REF}"
COPY web/container/nginx.conf /etc/nginx/conf.d/default.conf
COPY web/container/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /src/dist/web /usr/share/nginx/html
EXPOSE 8080
