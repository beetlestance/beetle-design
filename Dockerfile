# syntax=docker/dockerfile:1
# Build stages for the app and the docs, three runtime images including the comparison worker: `backend` (migrates on start) and
# `web` (Nginx, serving the app and the docs at /docs).

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY contracts/package.json contracts/
COPY backend/package.json backend/
COPY cli/package.json cli/
COPY web/package.json web/
COPY worker/package.json worker/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY contracts contracts
COPY backend backend
COPY cli cli
COPY web web
COPY worker worker
COPY tools tools
RUN npm run build

# The user docs (site/, its own package and lock). Static output, so it builds once on the
# build machine's platform for every image platform.
FROM --platform=$BUILDPLATFORM node:24-alpine AS docs
WORKDIR /site
COPY site/package.json site/package-lock.json ./
RUN npm ci --ignore-scripts --include=optional --no-audit --no-fund
COPY site ./
RUN npm run build

# The backend's only runtime package: sharp with the libvips build for this image's platform.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS backend-deps
WORKDIR /deps
COPY package.json package-lock.json ./
COPY contracts/package.json contracts/
COPY backend/package.json backend/
COPY cli/package.json cli/
COPY web/package.json web/
COPY worker/package.json worker/
RUN npm ci --omit=dev --workspace=@beetle-design/backend --ignore-scripts --no-audit --no-fund \
 && rm -rf node_modules/@beetle-design \
 && test -d node_modules/@img/sharp-libvips-linuxmusl-$(node -p "process.arch")

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS backend
ARG VCS_REF=local
LABEL org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.revision="${VCS_REF}"
# Alpine fixes published after the base image was built. The backend runs only `node`, so the
# bundled npm, corepack and yarn (and their dependencies' advisories) are removed.
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
# A new named volume copies this folder's owner, so the data volume starts owned by node (1000).
RUN mkdir -p /run/render && chown node:node /run/render && mkdir -p /data && chown node:node /data && chmod 0700 /data
COPY --from=build /src/dist/backend /app
COPY --from=backend-deps /deps/node_modules /app/node_modules
# The sample project the backend installs by default (tools/sample/build.ts writes it).
COPY --from=build /src/backend/sample /app/sample
# The sample design (D2), stored as written.
COPY --from=build /src/backend/sample-design /app/sample-design
ENV NODE_ENV=production BEETLE_DESIGN_DATA=/data
USER node
EXPOSE 4571
# Node would take about half of the container's memory; little here is held outside the heap.
CMD ["node", "--max-old-space-size-percentage=70", "/app/main.js"]

# Keep the same font families across renderer images.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS worker-fonts
RUN apk add --no-cache font-liberation font-noto font-noto-emoji font-opensans mkfontscale

# Headless Shell and sharp must both use the target platform's glibc.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS worker-base
FROM worker-base AS worker-deps
WORKDIR /deps
COPY package.json package-lock.json ./
COPY contracts/package.json contracts/
COPY backend/package.json backend/
COPY cli/package.json cli/
COPY web/package.json web/
COPY worker/package.json worker/
RUN npm ci --omit=dev --workspace=@beetle-design/worker --ignore-scripts --no-audit --no-fund \
 && rm -rf node_modules/@beetle-design \
 && node -e "require('sharp')"

# No listener on an IP address. Only the driver and validated project inputs reach Chromium.
FROM worker-base AS worker
ARG VCS_REF=local
LABEL org.opencontainers.image.licenses="MIT" org.opencontainers.image.revision="${VCS_REF}"
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini chromium-headless-shell fontconfig \
 && rm -rf /var/lib/apt/lists/* /usr/local/lib/node_modules /opt/yarn-* \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && test -x /usr/lib/chromium/chromium-headless-shell \
 && rm -rf /usr/share/fonts
COPY --from=worker-fonts /usr/share/fonts/ /usr/share/fonts/
RUN mkdir -p /run/render /cache /app \
 && chown node:node /run/render /cache \
 && fc-cache -f \
 && dpkg-query -W -f='${Version}' chromium-headless-shell | sed -E 's/^([0-9]+:)?([0-9.]+)-.*/HeadlessChrome\/\2/' > /app/chromium.product \
 && grep -Eq '^HeadlessChrome/[0-9]+(\.[0-9]+){3}$' /app/chromium.product \
 && find /usr/share/fonts -type f -exec sha256sum {} + | sort > /app/fonts.sha256 \
 && test -s /app/fonts.sha256
COPY --from=build /src/dist/worker /app
COPY --from=worker-deps /deps/node_modules /app/node_modules
USER node
ENTRYPOINT ["/usr/bin/tini", "-s", "--"]
# A share of the container's memory: most of that is the browser's. 192 MB with 1 GB; a large design's
# comparison and checks, which read both of its versions, need more, and get it where there is more.
CMD ["node", "--max-old-space-size-percentage=19", "/app/main.js"]

# nginx mainline: the 1.29 branch gets no more image updates.
FROM nginxinc/nginx-unprivileged:1.31-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e AS web
ARG VCS_REF=local
LABEL org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.revision="${VCS_REF}"
# Alpine fixes published after the base image was built.
USER root
RUN apk upgrade --no-cache
USER 101
COPY web/container/nginx.conf /etc/nginx/conf.d/default.conf
COPY web/container/security-headers.conf web/container/common-headers.conf web/container/docs-headers.conf /etc/nginx/snippets/
COPY --from=docs /site/csp/docs-csp.conf /etc/nginx/snippets/docs-csp.conf
COPY --from=build /src/dist/frame-headers.conf /etc/nginx/snippets/frame-headers.conf
COPY --from=build /src/dist/web /usr/share/nginx/html
COPY --from=docs /site/dist /usr/share/nginx/html/docs
EXPOSE 8080
