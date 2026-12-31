FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json

RUN npm ci

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web

# Both keys end up in the public website. Restrict them to the domain.
ARG VITE_MAPTILER_KEY=
ARG VITE_CARTO_KEY=
# Shows the test locations in the menu. Only deploy/compose.local.yml sets it.
ARG VITE_TEST_LOCATIONS=
ENV VITE_MAPTILER_KEY=$VITE_MAPTILER_KEY VITE_CARTO_KEY=$VITE_CARTO_KEY VITE_TEST_LOCATIONS=$VITE_TEST_LOCATIONS

RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=apps/web

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
RUN SITE_ADDRESS=example.com caddy validate --config /etc/caddy/Caddyfile
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=1s --retries=3 CMD wget --quiet --output-document=/dev/null http://127.0.0.1:2019/config/ || exit 1
