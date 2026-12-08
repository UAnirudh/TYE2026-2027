# Operations

This is a development and demonstration guide. The application is **not production-ready**; see
[`LIMITATIONS.md`](LIMITATIONS.md) and [`SECURITY.md`](SECURITY.md) before putting it anywhere reachable from the
internet.

---

## 1. Prerequisites

| Requirement | Why |
| --- | --- |
| **Node.js 24+** | The data layer uses the built-in `node:sqlite`. Older Node lacks it or exposes it behind a flag. |
| **Bun 1.2+** (recommended) or npm | Install dependencies. `bun.lock` is committed. |
| A writable project directory | SQLite database and document storage live under `data/`. |
| A free loopback port | Default 3000; 3100 is used in examples when 3000 is taken. |

Do not run the app, seed, or worker with the Bun runtime. Bun does not provide `node:sqlite`; the process will fail at
the first database call. Bun is for installation and for invoking scripts whose binary shebang is `node`.

No Docker, PostgreSQL, Redis, SMTP server, MinIO, or AI key is required.

---

## 2. First run

```bash
cp .env.example .env          # optional; defaults are demo-safe
bun install
./node_modules/.bin/tsx scripts/seed.ts   # optional; the app seeds on first request
cd apps/web
node ../../node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000`. On the first request the server:

1. opens/creates `data/civiclayer.db` and applies the idempotent schema;
2. seeds the fictional tenant if no municipality exists;
3. starts the in-process job loop unless `JOBS_ENABLED=false`.

Seeding can take a few hundred milliseconds to a few seconds depending on disk and document processing. Watch the
server console for `[startup] seeded demo data…` or an error.

### Environment

Copy `.env.example`. At minimum, replace `AUTH_SECRET` outside the demo. `APP_ORIGIN` is documented but **not read by the
current code**; use the same origin consistently in the browser and any future configuration. `DATABASE_PATH` and
`STORAGE_LOCAL_DIR` are resolved from the repository root if relative.

`NEXT_PUBLIC_*` variables are not used. Do not put secrets in any client-exposed variable.

`APP_ORIGIN`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_COST_CENTS_PER_RUN`, and `SEED_DEMO` are documented in `.env.example` but
are **not read** by the current code. Do not assume changing them changes behaviour; see the defects list in
`docs/IMPLEMENTATION_STATUS.md`.

---

## 3. Commands

| Command | Effect |
| --- | --- |
| `bun run dev` | Next dev through the workspace script; must execute on Node |
| `bun run build` | Production build |
| `bun run start` | Start the production server |
| `bun run typecheck` | `tsc -p apps/web/tsconfig.json --noEmit` |
| `./node_modules/.bin/tsx scripts/seed.ts` | Force a full reseed of the demo tenant |
| `./node_modules/.bin/tsx scripts/reset-demo.ts` | Delete the database and local storage, then reseed |
| `./node_modules/.bin/tsx scripts/worker.ts` | Standalone job loop via `tsx` (Node) |
| `bun run test` | Vitest: 140 unit tests in 18 files |
| `bun run build` then `bun run test:e2e` | Playwright: 8 tests against a production build and fresh isolated seed on port 3210 |

### Port already in use (Windows)

```bash
netstat -ano | grep ':3000'      # last column is the PID
taskkill //F //PID <pid>          # only if you own that process
```

Then start on another port and use that origin consistently. Never kill a process you do not recognise.

### End-to-end tests

Playwright needs a production build first; the E2E launcher refuses to start without `apps/web/.next/BUILD_ID`.

```bash
cd apps/web && ../../node_modules/.bin/next build && cd ../..
./node_modules/.bin/playwright test --reporter=list
```

The launcher deletes and reseeds `data/e2e/`, disables jobs, and serves `next start` on `127.0.0.1:3210`. It does not
touch the normal `data/civiclayer.db`. If a run is interrupted, check for a listener on 3210 before retrying; only kill
the Playwright-owned process.

---

## 4. Data layout and reset

```text
data/
  civiclayer.db          SQLite database (WAL/SHM sidecars possible)
  storage/<municipality>/<document>/v<version>.pdf
  outbox/<timestamp>.json  Console email captures
```

- `./node_modules/.bin/tsx scripts/reset-demo.ts` closes the connection, deletes the database and storage, then
  reseeds. It is destructive and meant for the demo only.
- The seed wipes rows but keeps the schema. `PRAGMA foreign_keys` is toggled **outside** the transaction because it is a
  no-op inside one.
- FTS5 shadow tables are skipped during the wipe; the virtual table is cleared.
- Seed data is deterministic, but stored document counts depend on how many documents process successfully; check the
  script output rather than assuming a fixed number.

---

## 5. Backups and restore

There is no automated backup. For the demo:

1. Stop the web process and any worker (SQLite is a single writer; copying mid-write can produce an inconsistent file).
2. Copy `data/civiclayer.db` **and** `data/storage/` together. They are a pair: the database references storage keys.
3. To restore, replace both and restart. Do not merge a database from one storage tree with another.

SQLite's online backup API or `VACUUM INTO` would be better for a live system; neither is implemented. A production
deployment should use managed PostgreSQL and object storage with versioning and tested restore.

---

## 6. Jobs and worker

- Job kinds: `document.process`, `review.run`, `notification.email`.
- The web process starts the loop by default. To run it separately, set `JOBS_ENABLED=false` for the web process and run
  `./node_modules/.bin/tsx scripts/worker.ts`.
- Processing is sequential (up to three jobs per tick), with `attempts`/`max_attempts` and a 5-second retry delay.
- A failed job records `last_error` (truncated) and retries until exhausted.
- There is no job dashboard, dead-letter queue, or alert. Inspect the `jobs` table directly for troubleshooting.
- Long PDFs block the loop. This is acceptable for the demo and not for a busy tenant.

---

## 7. Logs and health

- Next and the job runner log to stdout/stderr. There is no structured log pipeline.
- `dbHealth()` exists in `packages/database/src/db.ts` but is not exposed as a route. A future `/api/health` should check
  the database, storage writability, job backlog, and AI provider status without revealing secrets.
- Audit chain verification is available via `verifyAuditChain(municipalityId)` and is surfaced in the staff audit screen
  when present. Run it after any suspected tampering.
- Do not log document bodies, passwords, tokens, or API keys.

---

## 8. Troubleshooting

| Symptom | Likely cause | Action |
| --- | --- | --- |
| `Cannot find module 'node:sqlite'` | Bun runtime or Node < 22.5/24 | Run with Node 24; use `node .../next` or `tsx` |
| `EADDRINUSE` | Another process on the port | Pick another port; check `netstat`; do not kill unknown processes |
| `The 'border-line' class does not exist` | Tailwind `@apply` of a token only used in CSS | Use a CSS property or ensure the utility is generated; already fixed in globals by using `border-color` |
| `UnhandledSchemeError: node:crypto` in a client bundle | A client component imported a server-only module | Move server logic behind a server component/route; use `import type` only |
| Login returns 500 and the log shows a CSS error | Tailwind compile failure | Fix the CSS first; every route fails until it compiles |
| Empty dashboard after reset | Seed failed or is still running | Check the seed output and the `municipalities` row count |
| `database is locked` | Concurrent writer or stale WAL | Ensure one writer; `PRAGMA busy_timeout` is 5s; restart if a process died mid-transaction |
| Documents stuck `queued` | `JOBS_ENABLED=false` and no worker | Start the worker or enable jobs |
| Upload/extraction fails | Scanned PDF, unsupported construct, corrupt file | Expected for some files; the version is marked failed and the pipeline abstains. Do not "fix" by inventing data |
| Session lost after restart | Cookie token invalid or session expired | Sign in again; check `SESSION_TTL_HOURS` and system clock |
| `next build` fails on a type | Strict TS | Run `bun run typecheck` and fix the type; do not suppress |

### Windows specifics

- Use Git Bash for POSIX commands; PowerShell for Windows-native scripts.
- Paths in `.env` can be absolute (`C:\…`) or relative to the repository root.
- The project was developed on Windows ARM64 with Node 24.22.3. Linux behaviour should be equivalent but is not verified
  for this build.

---

## 9. Schema changes

- The schema is versioned (`SCHEMA_VERSION = 1`) and applied idempotently on connection. There is no migration runner,
  no ordered migration files, and no down migrations.
- Adding a table or index is a `CREATE TABLE/INDEX IF NOT EXISTS` change. Changing an existing column requires a manual
  migration strategy that does not yet exist.
- `schema_migrations` records the version but is not used to gate individual steps.
- A real deployment needs a migration tool and a tested upgrade/rollback procedure.

---

## 10. Deployment constraints

Do not deploy publicly without authorisation. Before any shared environment:

- replace the default `AUTH_SECRET`;
- run behind TLS and a trusted proxy;
- move to a database with concurrency and backup guarantees, or accept single-writer limits explicitly;
- run a separate worker and add queue observability;
- add centralised logs, alerting, and an incident process;
- complete a security review and accessibility review;
- configure retention, export, and deletion procedures;
- decide whether external AI is permitted and sign the corresponding terms;
- verify that demo credentials and fictional data are **not** reachable.

The application is intended to bind to loopback. Binding to `0.0.0.0` exposes an unreviewed system and may trigger host
firewall prompts.

GitHub Pages is used only for `site/`: a static product showcase and a browser-local demonstration of the review
workflow. Pages currently builds the `gh-pages` branch, so publishing is the explicit command
`git subtree push --prefix=site origin gh-pages` after `node scripts/check-site.mjs`. Pushing to `main` does not update
the live site while the Actions workflow is blocked by account billing; when that is restored, switch the Pages source
back to GitHub Actions and the workflow takes over. The demonstration keeps all state in `localStorage` under
`civiclayer.demo.v3` and contains no real data. Pages cannot host the application: it serves static files, and the app
needs Node.js 24, a persistent SQLite database, authenticated sessions, route handlers, and background jobs. A deployed
demo needs a Node-capable host with persistent storage, a separate worker, and the constraints above; see
[`deployment/RECOMMENDED_ARCHITECTURE.md`](deployment/RECOMMENDED_ARCHITECTURE.md).
