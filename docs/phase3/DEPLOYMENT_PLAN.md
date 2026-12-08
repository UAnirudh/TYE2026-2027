# Deployment plan

Two deployments, one repository. The static showcase and the full-stack application are separate targets with
separate dependencies, and neither is allowed to weaken the other.

---

## 1. Why two targets

GitHub Pages serves static files. It cannot run:

- Next.js route handlers or server components
- the SQLite database (`node:sqlite`) on persistent disk
- authenticated sessions or cookies with server verification
- the in-process job runner
- private document storage
- any model inference

The application's server-dependent behaviour therefore cannot be published to Pages, and the repository must not try
to smuggle credentials or a database into a static bundle. The demonstration is a **separate client-side build** that
shares concepts and visual language with the application, not code that requires its server.

## 2. Target A — public showcase and demonstration (GitHub Pages)

| Property | Value |
| --- | --- |
| Source | `site/` |
| Output | Static HTML, CSS, JavaScript, SVG, JPEG |
| URL | `https://uanirudh.github.io/civiclayer/` |
| Repository | `https://github.com/UAnirudh/civiclayer` (private) |
| Deploy trigger | `git subtree push --prefix=site origin gh-pages` (current, branch build); the Actions workflow on `site/**` changes once billing is restored |
| Build source | `gh-pages` branch, built by Pages as a legacy branch site with `.nojekyll` |
| Build step | `node scripts/check-site.mjs` (no dependency install, no bundler) |
| State | `localStorage` under `civiclayer.demo.v3`, resettable from the workspace header |
| Network calls | None. There is no API client and no analytics |
| Indexing | Showcase indexable; `demo.html` is `noindex` and disallowed in `robots.txt` |

### Subpath safety

The site is served under `/civiclayer/`, not at the domain root. Every asset reference is relative
(`./assets/css/site.css`, `./demo.html`), and `scripts/check-site.mjs` fails the build if a root-relative
`href="/..."` or `src="/..."` appears. Absolute URLs appear only in Open Graph canonical metadata, where they must be
absolute.

### Publishing requirements

- **Current:** Pages source is **Deploy from a branch** → `gh-pages` / `/`. No Actions minutes are consumed.
- Publishing is therefore explicit: run `node scripts/check-site.mjs` and then
  `git subtree push --prefix=site origin gh-pages`. A push to `main` alone does **not** update the live site, because the
  workflow cannot run.
- **Target:** switch Pages back to **GitHub Actions** once the account's Actions billing is restored. The workflow
  validates, uploads, and deploys; the `github-pages` environment must permit `main`.
- Pages on a private repository is plan-dependent; it is enabled for this repository and serving.

### What the demonstration is allowed to claim

It may show product behaviour, synthetic records, and precomputed findings. It must not claim that inference runs, that
the application is hosted, that any integration is live, or that any certification exists. The notice bar and role gate
carry this disclosure, and the showcase repeats it.

## 3. Target B — full-stack application (not deployed)

| Property | Value |
| --- | --- |
| Runtime | Node.js 24+ (not Bun; `node:sqlite` is required) |
| Framework | Next.js 15.5 App Router |
| Data | SQLite file plus private local document directory |
| Jobs | Durable table plus in-process runner, or `scripts/worker.ts` |
| Auth | First-party sessions, scrypt hashes, hashed opaque tokens |
| Current hosting | Developer machine on loopback only |
| Public URL | None |

The application stays deployable in principle: it reads configuration from environment variables documented in
`.env.example`, writes only to `data/`, and binds to `127.0.0.1` in development. Nothing in the static showcase is
imported by the application, and nothing in the application is imported by the showcase.

### Preserved invariants

- `src`-level tenant scoping and session-derived municipality resolution are unchanged.
- The AI provider default is still the deterministic local provider.
- No new route, permission, or transition was added.
- The static build cannot reach the application's data because it has no client for it.

## 4. Future staging (Phase 4)

The recommended shape is documented in
[`../deployment/RECOMMENDED_ARCHITECTURE.md`](../deployment/RECOMMENDED_ARCHITECTURE.md). In summary: a container host
for the Next.js process and a worker, managed Postgres with `pgvector`, object storage, and secrets in the host's
secret store. A staging environment must use synthetic data only and must not be reachable from the public
demonstration.

## 5. Rollback

- Static site: revert the commit that changed `site/`, then re-run `git subtree push --prefix=site origin gh-pages`.
  The previous branch build stays live until Pages finishes the next one.
- Application (future): the host keeps the previous release; roll back by promoting it. There is no migration runner
  yet, so a schema rollback is a manual restore from backup.

## 6. Reproducing the deployment locally

```bash
node scripts/check-site.mjs     # same validation the workflow runs
node scripts/serve-site.mjs 4173
# open http://127.0.0.1:4173/ and http://127.0.0.1:4173/demo.html
```

The local server serves `site/` at the root. This is the same relative-path behaviour as the repository subpath,
because the pages contain no root-relative URLs.
