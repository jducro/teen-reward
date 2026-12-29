# Teen Reward as one Home Assistant app: PHP, MariaDB and Caddy together.
# Build from the root of the repository:
#   docker build -f home-assistant/teen-reward/Dockerfile -t teen-reward-home-assistant .

# --- Assets (Vite) ---
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS assets
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY resources ./resources
COPY vite.config.js postcss.config.js ./
RUN pnpm run build

# --- Caddy with the OVH DNS module ---
FROM caddy:2-builder@sha256:409a9e515de42fb07fda78ac23b0c37f75d6a039858c399cad3de5c1c97eeeeb AS caddy
RUN xcaddy build --with github.com/caddy-dns/ovh

# --- PHP packages ---
FROM composer:2@sha256:e9b7acaf51666397cca0df2e570b7e1bf01a3bb8154737244025b6e215baaa0e AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
# The final image has the required extensions, not this one.
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --no-progress --ignore-platform-reqs
COPY app ./app
COPY database ./database
RUN composer dump-autoload --no-dev --optimize --no-scripts

# --- App ---
FROM php:8.5-fpm-trixie@sha256:e4a0ce80fc551507e3cd4181d23bb29f6fcc7dd1e03421126abe57a5603320a2

COPY --from=mlocati/php-extension-installer:2@sha256:584fcc217b94a10187367552f6571cd8680ee4bf22bd752f1087a7d55e35e7de /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions intl pdo_mysql \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl jq mariadb-server \
    && rm -rf /var/lib/apt/lists/* /var/lib/mysql \
    && useradd --system --user-group --home-dir /data/caddy --shell /usr/sbin/nologin caddy

COPY --from=caddy /usr/bin/caddy /usr/local/bin/caddy

WORKDIR /var/www/html
COPY composer.json composer.lock ./
COPY --from=vendor /app/vendor ./vendor
COPY artisan ./
COPY app ./app
COPY bootstrap ./bootstrap
COPY config ./config
COPY database ./database
COPY lang ./lang
COPY public ./public
COPY resources/views ./resources/views
COPY routes ./routes
COPY --from=assets /app/public/build ./public/build

# Everything the app writes goes to /data, which Home Assistant keeps and backs up.
RUN mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs \
    && php artisan package:discover \
    && rm -rf storage \
    && ln -s /data/storage storage \
    && chown -R www-data:www-data bootstrap/cache

COPY home-assistant/teen-reward/rootfs /
RUN mv /etc/teen-reward/php.ini "$PHP_INI_DIR/conf.d/zz-teen-reward.ini"

ARG BUILD_VERSION=dev
LABEL io.hass.version="$BUILD_VERSION" \
    io.hass.type="app" \
    io.hass.arch="aarch64" \
    org.opencontainers.image.source="https://github.com/jducro/teen-reward"

EXPOSE 80 443
HEALTHCHECK --interval=60s --timeout=10s --start-period=180s --retries=3 \
    CMD curl -fsS -o /dev/null http://127.0.0.1:8080/up
# The PHP image asks for SIGQUIT, which the start script does not expect.
STOPSIGNAL SIGTERM
ENTRYPOINT []
CMD ["/usr/local/bin/teen-reward"]
