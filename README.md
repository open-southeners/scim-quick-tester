# SCIM Quick Tester

Open the tester, enter the access code from the operator, and run 19 HTTP checks against a disposable sandbox. The checks cover SCIM discovery, bearer authentication, tenant isolation, user and group CRUD, Microsoft Entra-style PATCH requests, and pagination.

Each run starts with fictional users and groups in a separate SQLite database and receives two short-lived bearer tokens. Runs expire after 15 minutes. A single application instance can host up to 32 simultaneous runs. Expired databases are cleared when a new run starts. Share the tester URL and access code with the intended testers through your usual channels.

## Run locally

Requires PHP 8.5 or 8.6, PDO SQLite, and Composer.

```sh
composer install
mkdir -p bootstrap/cache storage/app storage/logs storage/framework/cache/data storage/framework/views
export SCIM_TESTER_ACCESS_KEY="$(openssl rand -hex 24)"
php -S 127.0.0.1:8080 -t public router.php
```

Open [the local tester](http://127.0.0.1:8080). The access code is the value of `SCIM_TESTER_ACCESS_KEY` in the shell that started it.

## Deploy

Build the included Dockerfile and deploy a single web service on port 8080. The health endpoint is `GET /healthz`. Set `SCIM_TESTER_ACCESS_KEY` through the host's secret settings to a random value of at least 24 characters. Set `APP_URL` to the public HTTPS origin if the host does not provide `RENDER_EXTERNAL_URL`.

The included Render blueprint uses a free Docker web service. App storage is disposable, so deploys and restarts can interrupt active test runs. Keep one replica for this SQLite setup.

## SCIM library version

Composer installs a copy of the package from `packages/laravel-scim` so this app can exercise the tested code before the upstream fixes are published. The snapshot contains the source from the commit recorded in `BASE_COMMIT` plus the interoperability fixes present when the tester was extracted. Its MIT license accompanies the snapshot. Switch the app to the published Composer version when those fixes are released.

## Smoke test

With the app serving locally and `SCIM_TESTER_ACCESS_KEY` set in the test shell, run `python3 scripts/smoke.py`. CI builds the same Docker image and checks authentication, SCIM discovery, pagination, and isolation between runs and tenants.
