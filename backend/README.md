# FitAI Pro local API

The preview uses Python 3.12 and PostgreSQL 18. The frontend proxies /api/v1 to 127.0.0.1 port 8110. Run the following from backend in PowerShell 7. The database script creates a new local cluster and generates a password only for first setup. It listens on loopback port 55438.

    python -m venv .venv
    .venv/Scripts/python.exe -m pip install -r requirements.txt
    ./local-db.ps1
    .venv/Scripts/python.exe -m alembic upgrade head
    .venv/Scripts/python.exe -m pytest -q
    .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8110 --no-proxy-headers

In another terminal run npm.cmd run build followed by npm.cmd start -- -H 127.0.0.1 -p 3100 from frontend. Open http://127.0.0.1:3100/register. The Origin must match APP_ORIGIN in backend/.env exactly. See http://127.0.0.1:8110/docs for the OpenAPI contract.

Profiles and session records persist in PostgreSQL. Roles are user and admin. Registration cannot set an admin role. Admin stats require an authenticated admin. Signed-in plans and daily nutrition persist in PostgreSQL. Community posts are stored in PostgreSQL. See [Phase 9](../docs/phase-9.md) for administrator setup and scope.

Local development only. Use throwaway credentials. The local database initializer uses its cluster owner account. Production needs separate restricted roles, HTTPS, Secure cookies, shared throttling, a secrets manager and a deployment security review. Do not commit .env or .pgdata.

Stop the isolated database from backend after shutting down the API with

    & 'C:/Program Files/PostgreSQL/18/bin/pg_ctl.exe' -D .pgdata stop

## Training data

Migration 002_training adds one active plan and training preferences per account and an append-only list of completed sessions. GET /api/v1/training returns the current plan, goal, days and latest 30 completions. PUT /api/v1/preferences edits display name, experience, goal and training days. PUT /api/v1/plan replaces the active workout. POST /api/v1/history records an independent snapshot of the finished workout. Each route requires the current session. Catalog indexes must stay stable. Concurrent edits across tabs use last write wins.

From frontend run node tests/accounts.mjs for a browser round trip and node tests/hero.mjs for automatic rotation and pause. The account test creates a fictional local account.

## Recovery and account data

Apply migration 003_account_features before starting the new API. In Profile & Settings, confirm the current password and generate a recovery code. Save it in a secure location outside the app. Only its digest is stored. A new code invalidates the previous code. Forgot password on the login page accepts the code, email and a new password. Password changes and resets revoke all sessions and the code. There is no email delivery or recovery without a previously generated code.

Signed-in profiles store optional training preferences. GET and PUT /api/v1/nutrition/{day} read and replace a local calendar day's meal entries and hydration. GET /api/v1/activity reports completed workouts from the last 31 days. The dashboard groups them by the browser's local dates for this week and the three preceding weeks. The weekly target uses current settings. The test suite runs with fictional account data.

## Phase 3 exercise library

Apply Alembic through 004_library. Its compressed snapshot seeds 1,016 exercises with stable IDs starting at zero. Existing plans retain their references. Do not regenerate an applied migration. seed_library.py documents the initial mapping from the bundled data. Future content edits belong in the editor or a new migration.

From a trusted local PowerShell terminal in backend, run the following command to create a dedicated administrator. Credentials are entered interactively. The command cannot promote existing accounts.

    .venv/Scripts/python.exe create_admin.py

Sign in at http://127.0.0.1:3100/login and open Exercises > Manage exercises. Create a record with the 11-character YouTube ID, title and creator. The editor accepts comma-separated secondary muscles and one instruction per line. Choose an existing record to update it. Delete archives it and Restore publishes it again. Archived records are excluded from active plans and shown as archived in history. Saving edits checks the revision. Reload other open tabs to see changes. The editor checks the video ID format. Check playback and exercise form manually before publishing.

Public GET /api/v1/exercises accepts q, muscle, equipment, category, difficulty, limit and offset. The frontend filters the lightweight /api/v1/exercises/index response locally, then loads /api/v1/exercises/{id} when details open. If the API cannot be reached, the bundled snapshot is read-only and may be stale. All administrative writes enforce the admin role on the server.

Run .venv/Scripts/python.exe -m pytest -q against a seeded local QA database. The optional .venv/Scripts/python.exe -m tests.editor_browser check uses the local preview and removes the temporary administrator and test exercise afterward.
