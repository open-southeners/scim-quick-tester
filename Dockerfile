FROM php:8.5-apache

COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /var/www/html

RUN apt-get update && apt-get install -y --no-install-recommends unzip \
    && rm -rf /var/lib/apt/lists/* \
    && php -m | grep -qx pdo_sqlite

RUN sed -i 's/^Listen 80$/Listen 8080/' /etc/apache2/ports.conf \
    && a2enmod headers
COPY deploy/site.conf /etc/apache2/sites-available/000-default.conf
COPY . .
RUN composer install --no-dev --no-interaction --no-progress --optimize-autoloader \
    && mkdir -p bootstrap/cache storage/app storage/logs storage/framework/cache/data storage/framework/views \
    && chown -R www-data:www-data bootstrap/cache storage

EXPOSE 8080
