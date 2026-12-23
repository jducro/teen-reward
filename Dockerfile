# --- Build des assets (Vite) ---
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS assets
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY resources/js ./resources/js
COPY resources/css ./resources/css
COPY resources/views ./resources/views
COPY vite.config.js postcss.config.js ./
RUN pnpm run build

# --- Image applicative (PHP-FPM + Nginx) ---
FROM serversideup/php:8.5-fpm-nginx@sha256:40790b59ba64446e7f33ed033aa52c0b80af41f003055ef03a5662ea76fb5536

USER root
RUN install-php-extensions intl
USER www-data

ENV PHP_OPCACHE_ENABLE=1
WORKDIR /var/www/html
COPY --chown=www-data:www-data composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-interaction
COPY --chown=www-data:www-data . .
RUN composer dump-autoload --no-dev --optimize --no-scripts \
    && php artisan package:discover --ansi
COPY --from=assets --chown=www-data:www-data /app/public/build ./public/build
