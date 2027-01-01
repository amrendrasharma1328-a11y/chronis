# Chronis

Chronis is a personal memory service with a web client. It accepts text events from a user's app or registered devices, builds source-linked memories using deterministic rules, and lets that user ask questions about those memories.

The server does not record audio or control wearable hardware. A device submits event text and its latest switch state; the server rejects ingestion while that device is off. Events, memories, devices, and exports are scoped to their owner. Chronis does not create shared person profiles across accounts.

## What it does

- Sign up and log in with a hashed password.
- Register a device with its own identifier and secret; turn it on or off.
- Add events in the web client or ingest batches from a device.
- Build memories from explicit decisions/intentions and repeated sentences.
- Ask questions and inspect the memories and events that support each answer.
- Start an asynchronous export, check its status, and download it.
- Delete events, devices, or the entire account and its derived data.
- Review the account profile and privacy controls in the web client.

The landing page's animated event-flow diagram is an illustrative UI demo. Its packets and counters are simulated and do not read or send account data.

## Architecture

```mermaid
flowchart LR
    Owner[Owner in browser] --> Web[React web client<br/>React Router + Vite]
    Device[Registered device client] -->|Device ID + secret| API
    Web -->|REST / JSON<br/>httpOnly JWT cookie| API[Express API]
    API --> Routes[Routes and controllers]
    Routes --> Services[Auth, devices, events,<br/>memories, exports]
    Services --> Pool[PostgreSQL connection pool]
    Pool --> DB[(PostgreSQL)]
    API --> Worker[In-process export worker]
    Worker --> Pool
    API --> Migrations[Startup migration runner]
    Migrations --> DB
```

The browser and device client use separate authentication paths: browser requests use the owner's session, while device ingestion uses that device's credentials. Authorization and ownership checks are enforced in the API and database relationships, not by the UI alone.

An in-process worker processes export jobs. It is designed for one API instance. SQL migrations live in `backend/src/migrations` and run in filename order; applied migrations are recorded in `schema_migrations`.

### Event-to-memory flow

```mermaid
flowchart TD
    Manual[Manual event from web client] --> UserAuth[Verify owner session]
    Device[Batch from registered device] --> DeviceAuth[Verify device ID and secret]
    DeviceAuth --> UserLock
    UserAuth --> UserLock[Acquire per-user transaction lock]
    UserLock --> RowLock[Lock attached device; re-check owner and switch]
    RowLock -->|Off or erased| Reject[Reject request]
    RowLock -->|On| BatchCheck[Validate event shape, dates, and size]
    BatchCheck --> Tombstone{Event ID already erased?}
    Tombstone -->|Yes| Erased[Return erased result; do not restore]
    Tombstone -->|No| Idempotency[Check device + event ID]
    Idempotency -->|Same ID, same content| Duplicate[Return duplicate result]
    Idempotency -->|Same ID, different content| Conflict[Return 409; roll back batch]
    Idempotency -->|New event| Store[Store event]
    Store --> Order[Order by capture time, device, and sequence]
    Order --> Rebuild[Recompute eligible memories]
    Rebuild --> Cite[Store source event IDs with each memory]
    Cite --> Views[Events, memories, and supported answers]
```

Manual events and device batches converge on the same event/memory services and per-user lock. Manual entry uses the owner's session; ingestion uses device credentials. Both are attached to a registered device, and both reject writes when that device is off.

### Recall, export, and erasure

```mermaid
flowchart LR
    Question[Owner asks a question] --> Auth[Authenticate owner]
    Auth --> Scoped[Load only that owner's memories and events]
    Scoped --> Match[Apply supported keywords and date rules]
    Match -->|Evidence found| Answer[Answer with memory and event citations]
    Match -->|No evidence| NoAnswer[Return no supported answer]

    Export[Owner starts export] --> Queue[Create asynchronous job]
    Queue --> Snapshot[Build owner-scoped snapshot]
    Snapshot --> Status[Expose status and download]

    Erase[Owner requests erasure] --> Lock[Acquire same per-user lock]
    Lock --> Delete[Delete owned data and dependent memories]
    Delete --> Purge[Purge affected exports]
    Purge --> Audit[Write counts-only audit record]
```

Ingestion and erasure serialize on the same per-user lock. If ingestion commits first, erasure removes its data; if erasure commits first, the ingestion re-check finds the device/user unavailable and rejects the request. The export snapshot is owner-scoped and fixed at job start, so later events do not enter an already-started export.

### Stack

- Node.js 22+
- React, React Router, Vite
- Express 5
- PostgreSQL 16+
- `pg`, `bcrypt`, and `jsonwebtoken`

## Run locally

### Prerequisites

Install Node.js 22 or newer and PostgreSQL 16 or newer. Start the PostgreSQL service and create an empty database named `chronis`:

```powershell
createdb -U postgres chronis
```

If `createdb` is not on `PATH`, use `psql` or your PostgreSQL administration tool to create the database.

### Configure

From the project root, copy the example environment files:

```powershell
Copy-Item .env.example .env.local
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env`:

```dotenv
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/chronis
JWT_SECRET=replace-this-with-a-random-secret-of-at-least-32-characters
```

Generate a secret locally with Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use the generated value for `JWT_SECRET`. URL-encode reserved characters in the PostgreSQL password if they appear in `DATABASE_URL`. The root `.env.local` example points the web client at `http://localhost:3000`.

### Install and start

Install the frontend and backend dependencies once:

```powershell
npm ci
Set-Location backend
npm ci
```

Start the API in the backend directory:

```powershell
npm start
```

`npm start` applies pending migrations and starts the API on port 3000. In a second terminal, from the project root, start the web client:

```powershell
npm run dev
```

Open <http://localhost:5173>. The API health check is <http://localhost:3000/health>.

To load development-only sample data, run this once from the backend directory:

```powershell
npm run seed
```

The seed account is `demo@chronis.dev` with password `chronis123`. The seed script prints the `phone-demo` device secret once. Do not use the seed account or secret in production.

### Useful commands

| Directory | Command | Purpose |
|---|---|---|
| Project root | `npm run dev` | Start Vite |
| Project root | `npm run build` | Build the web client |
| Project root | `npm run preview` | Preview the production build |
| `backend` | `npm start` | Migrate and start the API |
| `backend` | `npm run migrate` | Apply pending migrations |
| `backend` | `npm run seed` | Add development sample data |
| `backend` | `npm test` | Run backend unit and integration tests |

## Environment variables

| Variable | Used by | Required/default |
|---|---|---|
| `DATABASE_URL` | API | Required; local PostgreSQL connection string |
| `JWT_SECRET` | API | Required; at least 32 characters |
| `PORT` | API | `3000` |
| `CORS_ORIGIN` | API | `http://localhost:5173` |
| `APP_TZ` | API | `Asia/Kolkata` |
| `EXPORT_DIR` | API | `./exports` |
| `EXPORT_AUTO` | API | `true` (`false` disables automatic worker processing) |
| `COOKIE_SECURE` | API | `false`; set to `true` behind HTTPS |
| `VITE_API_URL` | Web client | `http://localhost:3000` |

Keep `.env`, `.env.local`, and `backend/.env` private; they are ignored by Git.

## API

All request and response bodies use JSON unless a download is being returned.

| Method and path | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `POST /auth/signup`, `POST /auth/login` | Create or start a user session with `{ "email", "password" }` |
| `POST /auth/logout` | Revoke the current user's sessions |
| `POST /ingest` | Ingest a device batch; requires `X-Device-Id` and `X-Device-Secret` |
| `GET /overview` | Return the signed-in user's devices, events, and memories |
| `POST /devices` | Register a device with `{ "name", "id" }`; returns its secret once |
| `POST /devices/:id/toggle`, `POST /devices/:id/state` | Change a device's switch state |
| `DELETE /devices/:id` | Remove a device and its dependent data |
| `POST /events` | Add a manual event with `{ "deviceId", "text", "at", "eventId?" }` |
| `DELETE /events/:id`, `POST /events/erase` | Delete one or more events |
| `POST /ask` | Ask a question with `{ "question" }` |
| `POST /export`, `GET /export`, `GET /export/:id` | Start an export or check its status |
| `GET /export/download`, `GET /export/:id/download` | Download a completed export |
| `DELETE /account` | Erase the signed-in user's account and data |

The browser uses an httpOnly JWT cookie. Protected routes also accept `Authorization: Bearer <token>` for API clients. Health, signup, login, and device ingestion are the unauthenticated entry points; ingestion authenticates with the device's own credentials.

### Ingestion payload

```json
{
  "events": [
    {
      "eventId": "event-001",
      "capturedAt": "2026-12-31T10:00:00Z",
      "text": "I will finish the project README",
      "sequence": 1
    }
  ]
}
```

Each batch is limited to 100 events, each text payload to 2,000 characters, and each request body to 256 KB. Invalid or oversized input is rejected with a client error.

## Memory and recall behavior

- An event sentence beginning with `I decided` is treated as a decision; one beginning with `I will` is treated as an intention.
- A repeated memory is created when the same normalized whole sentence (at least two words) occurs on three different calendar days within a 30-day window.
- Repeated-memory day boundaries use `APP_TZ`.
- Questions use supported keywords and dates. Supported date expressions include today, yesterday, an ISO date, a date range, last week, the last N days, and the last weekday.
- “Last Tuesday” means the most recent Tuesday strictly before today; if today is Tuesday, it means seven days earlier.
- Relative dates in an event are resolved against that event's capture time.
- If no owned memory supports an answer, Chronis says there is no supported answer. Answers link to their supporting memories and events.

## Design decisions

### Authentication: signed JWT with revocation

Passwords are hashed with bcrypt. The API signs one-hour HS256 JWTs with a required server secret. The token carries the user ID and a token version; verification checks the version against the user's current database record. This keeps the browser session small while allowing logout or account erasure to revoke existing tokens. The browser cookie is httpOnly so page scripts cannot read it; the UI and API are intended to be same-site.

### Event order and deduplication

The idempotency key is `(device, eventId)`, not the payload or arrival time. An identical resend is reported as a duplicate and is not stored again. Reusing an ID with different content returns `409 Conflict` and rolls back the full batch rather than silently changing the event. An erased event ID is kept as a tombstone so a replay cannot restore erased content.

Events are presented deterministically by capture time, device, per-device sequence, and event ID. A late event is accepted and placed by its capture time; dependent memories are recomputed after changes.

### Memory validity after erasure

Memories retain the IDs of their source events. On a data change, memory rules are recomputed from the remaining owned events. A memory with no surviving source is removed; repeated memories that no longer meet the three-day rule are removed as well. Citations are therefore derived from surviving events, not kept as independent text. Erasure also purges affected completed and in-progress exports.

### Cross-user isolation and shared entities

Chronis does not create a global shared-entity graph. A name or place mentioned by two users remains part of each user's separate event data. Queries and mutations are scoped by the authenticated user, and database relationships tie events to their owning device and user. This deliberately rejects cross-user linking: the assignment permits shared entities, but does not require them, and avoiding shared entities removes a path for one account to infer another account's data.

### Device-off and erase/ingest races

Ingestion checks the device's latest server-side state and rejects an off or erased device. Writes take a per-user PostgreSQL advisory lock, then the relevant device row lock, and re-check the device before accepting the batch. Erasure uses the same user-level serialization. Thus an ingestion either commits before erasure and its data is erased, or runs after erasure and is refused; an in-flight request cannot repopulate the erased account.

### Export snapshots

Exports are asynchronous jobs with explicit statuses. The export captures a user-scoped snapshot when the job starts, so later events do not appear in that export. Export queries remain scoped to the owner even when records contain similar names or text.

## Security review and regression tests

The tests target this local project only. They do not send requests to `chronis.in` or any other live system.

| Risk checked | Test/result | Protection |
|---|---|---|
| Changing an ID, body field, or token to access another user's data | Cross-user access tests; tampered, unsigned, expired, and revoked token tests | User-scoped queries, ownership checks, signed tokens, and token-version revocation |
| Replaying an accepted event or using an off/erased device | Duplicate batch, changed-payload conflict, off-device, erased-device, and erased-ID replay tests | Unique device/event key, conflict rejection, server-side switch check, and erased-ID tombstones |
| Malformed, null, oversized, or unsafe input | Validation and payload-limit tests; invalid input is rejected with 4xx responses | Shape/date/size validation and parameterized SQL |
| Secrets or event text appearing in logs/errors | Logging and audit tests check counts-only audit data and content-free errors | Sensitive request bodies and credentials are not included in audit entries |
| Audit records being altered | Append-only audit test | Database restrictions prevent ordinary application updates/deletes |
| Erase racing with ingestion or export | Concurrent erase/ingest and export-during-erase tests | Per-user serialization, device re-check, and export purge on erase |
| Export containing later or another user's data | Snapshot and ownership tests | User-scoped snapshot query |

Regression fixes recorded in `backend/docs/security-fixes`:

1. Replaying a batch could restore an erased event. Tombstones now reject the replay (`fix1-replay.diff`).
2. An export could retain erased data. Erasure now purges existing and running exports (`fix1-fix2-privacy.diff`).
3. A `null` batch item could reach an internal error. Validation now rejects it as a client error (`fix3-null-event.diff`).

Run backend tests against a separate database whose name ends in `_test`. **The integration setup drops and recreates that database's `public` schema. Never point it at `chronis` or any database containing data you need.**

```powershell
createdb -U postgres chronis_test
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/chronis_test"
$env:JWT_SECRET = "a-local-test-secret-at-least-32-characters"
Set-Location backend
npm test
```

The suite covers authentication, isolation, ingestion, switch state, deletion, races, validation, audit, exports, memory rules, and recall. At the time this README was updated, all 19 backend tests passed.

## Browser demo

With the API running, its environment configured, root dependencies installed, and ports 3000 and 5173 free:

```powershell
npm run build
Set-Location e2e
npm ci
sh run.sh
```

The browser demo script requires a POSIX shell. On Windows, run it from Git Bash or another compatible shell and set `CHROME_PATH` to an installed Chrome executable if the bundled browser is unavailable.

## 10-minute demonstration outline

| Time | Show |
|---|---|
| 0-1 min | Start the API and web client; sign up, log out, and log in |
| 1-2 min | Register a device, save its one-time secret, and turn it on |
| 2-4 min | Add a decision and repeat a sentence across three different days |
| 4-5 min | Send an ingestion event twice and show the duplicate result |
| 5-6 min | Turn the device off and show ingestion is rejected |
| 6-7 min | Ask a question, open citations, and try an unsupported question |
| 7-8 min | Start, poll, and download an export |
| 8-9 min | Delete an event and show dependent memories/exports are updated |
| 9-10 min | Run the security regression tests and erase the account |

## Known limitations and next steps

- There is no wearable firmware or microphone/audio capture implementation; devices submit text events to the API.
- There is no rate limiting, password reset, or device-secret rotation.
- A stolen device secret can be replayed while that device is on; use TLS and protect device credentials.
- Overview, Ask, and memory rebuilding read all of one user's events; pagination and large-account optimization remain future work.
- The export worker is in-process and supports one API instance; exports do not expire automatically.
- The UI refreshes account data on page changes rather than live-polling; chat history clears when leaving Ask.
- The account supports email/password only; profile editing is not implemented.

## Assignment references

These public pages were listed as permitted product references in the assignment:

- <https://chronis.in/>
- <https://chronis.in/how-it-works>
- <https://chronis.in/ethics>
- <https://chronis.in/locket>
