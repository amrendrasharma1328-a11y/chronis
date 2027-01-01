# Chronis
Personal memory service: devices capture text events, deterministic rules turn them into cited memories, you ask questions, export or erase.

## Architecture
React (Vite) -> REST -> Express (routes -> controllers -> services) -> PostgreSQL. An in-process worker builds exports.
Devices post to `/ingest` with their own secret. The web UI uses an httpOnly JWT cookie.

Stack: React, React Router, Vite, Node 22, Express, PostgreSQL, JWT, bcrypt.

## Install and run
Install PostgreSQL locally and make sure its service is running. Create a database
named `chronis` (for example, with `createdb -U postgres chronis`), then run these
commands in PowerShell from the project root:

    Copy-Item backend\.env.example backend\.env
    Copy-Item .env.example .env.local

Edit `backend\.env` and set `DATABASE_URL` to your local PostgreSQL connection
and `JWT_SECRET` to a random value of at least 32 characters. For example:

    DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/chronis
    JWT_SECRET=replace-with-a-random-value-at-least-32-characters

Install dependencies and start the backend:

    Set-Location backend
    npm ci
    npm start

`npm start` runs database migrations before listening on port 3000. In a second
PowerShell window, from the project root, start the frontend:

    npm ci
    npm run dev

Open http://localhost:5173. To load demo data, run `npm run seed` from the
backend directory in another terminal.

Seed login: `demo@chronis.dev` / `chronis123`; seed prints the `phone-demo` secret once. Development only.
Commands: root `npm run dev|build|preview`; backend `npm start|migrate|seed|test`. `npm start` also migrates.

## Environment variables
| Name | Where | Default |
|---|---|---|
| DATABASE_URL | API | required (local PostgreSQL connection string) |
| JWT_SECRET | API | required, 32+ characters |
| PORT | API | 3000 |
| CORS_ORIGIN | API | http://localhost:5173 |
| APP_TZ | API | Asia/Kolkata |
| EXPORT_DIR | API | ./exports |
| EXPORT_AUTO | API | true (tests use false) |
| COOKIE_SECURE | API | false; set true behind HTTPS |
| VITE_API_URL | frontend (`.env.local`) | http://localhost:3000 |

## Database
Migrations in `backend/src/migrations` run in filename order and are recorded in `schema_migrations`. They are forward only.

## API
| Method and path | Purpose |
|---|---|
| GET /health | liveness |
| POST /auth/signup, /auth/login, /auth/logout | `{email,password}` |
| POST /ingest | device headers `X-Device-Id`, `X-Device-Secret`; `{events:[{eventId,capturedAt,text,sequence}]}` |
| GET /overview | devices, events, memories |
| POST /devices | `{name,id}`; returns secret once |
| POST /devices/:id/toggle or /state | `{state}` optional for toggle |
| DELETE /devices/:id | erase device and its data |
| POST /events | `{deviceId,text,at,eventId?}` |
| DELETE /events/:id, POST /events/erase | `{ids}` for bulk |
| POST /ask | `{question}` |
| POST /export, GET /export, GET /export/:id | pending, processing, completed, failed |
| GET /export/download, /export/:id/download | completed export |
| DELETE /account | erase everything |

All except health, signup, login and ingest need the cookie or `Authorization: Bearer`.

## Memory rules (not AI)
- A sentence starting "I decided" (decision) or "I will" (intention).
- The same normalised **whole sentence** (2+ words) on 3 different days within 30 (calendar days in APP_TZ).

Ask matches keywords (all must appear) and dates: today, yesterday, YYYY-MM-DD, between two dates, last week, last N days, last <weekday>.
"last Tuesday" = latest Tuesday strictly before today (on a Tuesday, 7 days ago). Relative words inside an event resolve against its capture time. Otherwise: no supported answer.

## Deduplication
Key is (device, eventId). Identical resend: `duplicates`. Same ID, different content: 409, whole batch rolled back. Erased ID: `erased`, not stored.
Limits: 100 events per batch, 2000 characters each, 256 KB body.

## Ordering
capturedAt, device, sequence, eventId. Sequence numbers are per device. Late events are accepted and memories recomputed.

## Memory validity after deletion
Memories are recomputed on every change. A memory losing all support is removed; a repeated memory below 3 days is removed. Citations never point to erased events. Any erase also destroys existing and running exports.

## Isolation and race handling
Every query is scoped by user ID; composite foreign key ties events to the device owner. All writes take a per-user PostgreSQL advisory lock, then the device row lock, and re-check the device. So ingestion either commits before an erase (and is erased) or runs after it (and is rejected). OFF means the latest state on the server when the batch arrives.

## Security tests and fixes
`cd backend && DATABASE_URL=postgresql://.../chronis_test npm test` (**wipes** that database's public schema; name must end `_test`).
Covers cross-user access, tokens (tampered, unsigned, expired, revoked), duplicates, OFF/erased devices, erase races, bad and large payloads, logs, audit, export snapshot.

1. Replaying a batch restored an erased event: ID tombstones (`002_erased_events.sql`).
2. Exports retained erased data: purged on erase.
3. `null` in a batch returned 500: validated.

Evidence: `backend/docs/security-fixes` (diffs, before and after logs from the backend phase).

## Browser demo test
With DATABASE_URL and JWT_SECRET set, backend and root dependencies installed, ports 3000/5173 free:

    npm run build && cd e2e && npm ci && sh run.sh

Uses a bundled Linux x64 Chromium; on macOS/Windows set `CHROME_PATH` to your Chrome (run.sh needs a POSIX shell).

## 10-minute demo
| Min | Show |
|---|---|
| 0-1 | Signup, logout, login |
| 1-2 | Register device, copy secret, turn on |
| 2-4 | Add "I decided to use PostgreSQL" and one sentence on 3 different days |
| 4-5 | Send the curl below twice (accepted, then duplicate) |
| 5-6 | Turn off; change eventId, send again: 409 |
| 6-7 | Ask "What did I decide?", open both citations; ask about something unrecorded |
| 7-8 | Export and download |
| 8-9 | Delete an event; memory updates, export is discarded |
| 9-10 | Security fix 1: run `npm test`, show the diff; erase account |

    curl -X POST localhost:3000/ingest -H 'Content-Type: application/json' -H 'X-Device-Id: YOUR_ID' -H 'X-Device-Secret: YOUR_SECRET' \
      -d '{"events":[{"eventId":"demo-1","capturedAt":"2026-12-31T10:00:00Z","text":"I will present Chronis","sequence":100}]}'

## Known limitations
No rate limiting, password reset or device secret rotation. A captured device secret can be replayed (use TLS).
Memory rebuild, Ask and overview read all of a user's events; no pagination. One API instance only for the export worker. Exports do not expire.
UI and API must be same-site (SameSite=Strict cookie). UI refreshes on page change, not live. Chat history clears when you leave Ask.
