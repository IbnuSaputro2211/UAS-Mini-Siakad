# Development Runbook (README.dev.md)

## Overview ✅
Panduan singkat untuk menjalankan dan menguji project **siakad-backend** secara lokal.

This document assumes you have PHP 8.3, Composer, Node (for mobile client), and MySQL (or SQLite for CI/local tests) installed.

---

## Environment / .env keys (important) 🔧
- DB_CONNECTION (mysql | sqlite)
- DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD (for MySQL)
- QUEUE_CONNECTION=database (or `sync` for local test runs)
- FIREBASE_CREDENTIALS (optional):
  - Either a full JSON service account string, or a PATH to JSON file.
  - If not present and `APP_ENV=local`, a local `NullFirebaseService` will be used (no external calls).

Examples (PowerShell):

```powershell
# Use a service account file
$env:FIREBASE_CREDENTIALS = Get-Content -Raw 'C:\path\to\service-account.json'
# or path
$env:FIREBASE_CREDENTIALS = 'C:\path\to\service-account.json'
```

Notes: Kreait will also honor `GOOGLE_APPLICATION_CREDENTIALS` if preferred.

---

## Database: Migrate & seed 🗄️

```powershell
cd d:\Siakad\siakad-backend
php artisan migrate:fresh --seed
```

Seeders include demo users, schedules, devices and notification settings.

If you run into duplicate errors when re-seeding during dev, use `firstOrCreate` patterns already included, or run `php artisan migrate:fresh --seed` to reset.

---

## Scheduler & Queue (local testing) 🕒

- To run the scheduler manually (one-off):

```powershell
php artisan notifications:send-scheduled
```

- To inspect who _would_ receive notifications now (debug helper):

```powershell
php scripts/inspect_scheduled_notifications.php
```

- To set all `NotificationSetting.morning_time` to current time for testing:

```powershell
php scripts/set_morning_now.php
```

- To process queued jobs once:

```powershell
php artisan queue:work --once --tries=1
```

- For long-running worker in production use supervisord/systemd (see runbook section below).

Behavior note: if `FIREBASE_CREDENTIALS` is not set (or missing) and you are on `APP_ENV=local`, the app binds `NullFirebaseService` which logs pretend-sends and avoids external errors.

Look for `NullFirebaseService: pretend-sending notification` entries in `storage/logs/laravel.log`.

---

## Testing pushes with Expo (mobile)

1. Run the mobile app (Expo):
   - `cd d:\Siakad\siakad-mobile`
   - `npx expo start`
2. On login, the app requests notification permission and registers the Expo push token with backend (`POST /api/devices/register`).
3. Seeded devices contain example tokens (dev seeder).
4. Run `php artisan notifications:send-scheduled` then `php artisan queue:work --once` to process and trigger push sends. If using `NullFirebaseService` you'll see logs instead of real network calls.

To test *real push delivery*, provide a valid `FIREBASE_CREDENTIALS` service account and run the worker; ensure the device token is a real expo/FCM token.
**Note (token routing):** the server groups recipient devices by `token_type` and dispatches push jobs per group so tokens are routed to the correct provider (Expo vs FCM). Ensure clients register with `token_type` set (e.g., `expo` from the mobile app) and that queued workers are running to process push jobs.
---

## Running tests (PHPUnit) 🧪

On local machine (MySQL configured):

```powershell
php artisan test
```

In CI we set `DB_CONNECTION=sqlite` and `QUEUE_CONNECTION=sync` (jobs run inline) so tests run without external services.

---

## CI (GitHub Actions) notes
- Workflow `ci.yml` runs `composer test` (PHPUnit) and `npx tsc --noEmit` for frontend TypeScript checks.
- Use `DB_CONNECTION=sqlite` and `QUEUE_CONNECTION=sync` for deterministic test runs.

---

## Quick troubleshooting ⚠️
- Error `Unable to determine the Firebase Project ID`: check `FIREBASE_CREDENTIALS` or bind service account correctly.
- Jobs not appearing in `jobs` table: confirm `QUEUE_CONNECTION=database` and ensure `jobs` table exists (`php artisan queue:table && php artisan migrate`).

---

## Runbook: Production notes (short)
- Queue worker (systemd example):

```
[Unit]
Description=Laravel Queue Worker
After=network.target

[Service]
User=www-data
Group=www-data
Restart=always
ExecStart=/usr/bin/php /path/to/artisan queue:work --sleep=3 --tries=3 --timeout=90

[Install]
WantedBy=multi-user.target
```

- Cron for scheduler:

```
* * * * * cd /path/to/project && php artisan schedule:run >> /dev/null 2>&1
```

---

If anything in these steps fails for you, tell me which OS/shell you're using and the exact error and I will update the runbook accordingly.