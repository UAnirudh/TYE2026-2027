# Recommended deployment architecture

**Written 2026-12-07.** This describes a target, not a running system. Nothing in this document has been deployed, and
no provider account was created. Prices live in [`ESTIMATED_MONTHLY_COSTS.md`](ESTIMATED_MONTHLY_COSTS.md); provider
comparison is in [`PRODUCTION_HOSTING_COMPARISON.md`](PRODUCTION_HOSTING_COMPARISON.md).

---

## 1. Two targets, one repository

CivicLayer has two different hosting problems that should not be solved with one host:

| Target | What it serves | Host | Commercial status |
| --- | --- | --- | --- |
| **A. Public showcase** | `site/` — marketing page plus the browser-local synthetic demonstration | GitHub Pages, from `.github/workflows/pages.yml` | Noncommercial project showcase; no data collected |
| **B. Application** | `apps/web` — the Next.js server, sessions, SQLite, document pipeline, job loop | A Node-capable PaaS with a managed Postgres | Pilot/demo deployment only once a municipality is engaged |

The split is deliberate. Target A must stay free, static, and safe to publish publicly. Target B must keep the existing
server architecture rather than being contorted into a static export, which would delete authentication, the review
state machine, tenant scoping, document processing, and audit history.

A static export of the Next.js app was **rejected**: the product's value is server-enforced review gates. A build that
ships those gates to the client would demonstrate the opposite of the product's claim.

## 2. Target A — GitHub Pages

```
push to main (site/** or the workflow)
        │
        ▼
build job: checkout → Node 24 → node scripts/check-site.mjs → upload-pages-artifact
        │
        ▼
deploy job: actions/deploy-pages  (environment: github-pages)
        │
        ▼
https://<owner>.github.io/<repo>/         showcase
https://<owner>.github.io/<repo>/demo.html interactive demonstration
```

Constraints this imposes, and how the build respects them:

- **Project subpath.** The site is served from `/<repo>/`, so every reference is relative. `scripts/check-site.mjs`
  fails the build on any root-relative URL.
- **Static files only.** No server, no cookies, no network calls. The demonstration keeps all state in `localStorage`
  under `civiclayer.demo.v3`, with a "reset demonstration" control.
- **No repository links.** The repository is private; a public page that links to 404s is worse than no link. The
  documentation section is therefore in-page content, and `robots.txt` disallows `/demo.html` so the synthetic
  screens do not compete with real search results.
- **Least privilege.** The workflow holds `pages: write` and `id-token: write` only, runs with a `concurrency` group,
  and needs no secrets.

Pages must be enabled with **GitHub Actions** as the source. This is a repository setting, not something the workflow
can grant itself.

## 3. Target B — application hosting

### 3.1 Recommended shape for a pilot

```
                 ┌──────────────────────────────────────────┐
  browser ──────▶│ Node 24 container: next start (apps/web) │
                 │  - sessions, route handlers, RBAC        │
                 │  - review state machine                  │
                 └───────┬───────────────────┬──────────────┘
                         │                   │
              ┌──────────▼────────┐   ┌──────▼───────────────┐
              │ Managed Postgres  │   │ Private object store │
              │ pgvector          │   │ signed URLs          │
              └───────────────────┘   └──────────────────────┘
                         │
              ┌──────────▼────────────┐
              │ Worker process        │  same image, different command
              │ document/job loop     │
              └───────────────────────┘
```

- **Compute:** one container image, two entry points — the web server and the worker. Railway or Render are the
  straightforward choices; Fly.io is viable if scale-to-zero matters more than operational simplicity.
- **Database:** managed Postgres with `pgvector`. This is a real migration, not a configuration change: `node:sqlite`
  must be replaced by a `pg` driver, the schema ported (`jsonb`, `timestamptz`, `tsvector`), and single-writer
  assumptions removed. Neon is the cheapest development option; Supabase bundles auth and storage the product does not
  currently use.
- **Object storage:** S3-compatible private bucket. The current build writes to a local directory with path-traversal
  checks; the storage adapter is the extraction point. Signed URLs must be verified end to end, because the current
  HMAC URL route is not wired.
- **Filesystem:** no reliance on it. Uploads, caches, and the database go to managed services.
- **Sessions:** keep first-party cookies. Set `Secure`, and terminate TLS at the platform.
- **Secrets:** platform environment variables. Nothing in the repository, nothing in the client bundle.

### 3.2 What must be true before Target B is called production

Ordered by risk, not effort:

1. Postgres migration with a real migration tool and a restore drill.
2. Backup and restore verified, not just scheduled.
3. Authentication hardening: MFA for staff, session expiry behaviour under a proxy, password reset over real email.
4. Malware scanning and size/type limits on uploads.
5. Retention and legal-hold enforcement, which is absent today.
6. CSP and HSTS, plus a review of the current security headers behind a real TLS terminator.
7. Monitoring: error tracking, request latency, job queue depth and failures, database saturation.
8. An independent accessibility and security assessment before any municipal pilot.
9. A support path: who is paged, what the SLA is, how incidents are communicated.

Until those exist, Target B is a **staging/demonstration deployment for a named municipality**, never a live production
service.

## 4. Environments

| Environment | Contents | Data | Access |
| --- | --- | --- | --- |
| Local | `bun run dev` on loopback | Synthetic seed | Developer |
| Preview/staging | Target B, cheapest tier | Synthetic seed, reset nightly | Named reviewers |
| Production | Target B, hardened | Real tenant records only after the list in 3.2 | Municipal staff |

Preview and staging must never contain real municipal documents. The seed is fictional by construction and marked
`is_demo = 1`.

## 5. Deliberate non-decisions

- **No Kubernetes, no service mesh.** One process plus a worker does not need them.
- **No serverless rewrite.** The job loop and single-writer assumptions are a change, not a toggle.
- **No Vercel Hobby.** Its terms exclude commercial use, and the app does not fit the runtime model.
- **No Cloudflare Workers port** at this stage; static assets are already served well by Pages.
- **No public deployment of Target B** in this pass.

## 6. Migration path if the product is acquired by a jurisdiction

The application should be deployable into the customer's own cloud account. That means: container image published to a
registry, configuration entirely through environment variables, no vendor SDKs in the request path, and database
migrations that run forward only. Nothing in the current design prevents that; the portability work is the Postgres
migration plus removing the local-storage assumption.
