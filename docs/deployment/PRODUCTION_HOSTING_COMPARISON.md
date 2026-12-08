# Production hosting comparison

**Research date: 2026-12-07.** Prices and free-tier allowances change often, and several 2025-era guides are already
wrong. Re-check each provider before committing money. Nothing here is a purchase recommendation for today; no account
was created and no card was entered.

---

## 1. What CivicLayer actually needs

| Requirement | Detail |
| --- | --- |
| Node.js 24 process | Next.js 15 server (route handlers, server components, sessions) |
| Background worker | Job loop; can be a second process or a scheduled task |
| Postgres with `pgvector` | The target production database; the current build uses SQLite |
| Object storage | Private plan-set storage with signed URLs |
| Secrets | Server-side environment variables, never in the bundle |
| Persistent disk or managed DB | The application cannot rely on ephemeral filesystem for records |
| Region | US data residency is the safest default for municipal buyers |
| Budget | Near zero until a pilot is signed |

A serverless-only target is a poor fit because the current application runs a background job loop and a single writer
database. That is changeable, but it is a change, not a configuration toggle.

## 2. Platform comparison

| Provider | Free tier | First paid step | Fits CivicLayer? | Notes |
| --- | --- | --- | --- | --- |
| **Railway** | Trial with a one-time $5 credit; Hobby plan $5/month including $5 of usage | Hobby $5/mo | Good | Simple container and Postgres; usage-based, so a sleeping demo is cheap |
| **Render** | Free web instances with 512 MB RAM; free Postgres expires after 30 days | Starter web service $7/mo; Postgres from about $6/mo | Good | Free instances sleep after ~15 minutes; free database is not durable |
| **Fly.io** | Free plan includes $5 of usage per month, up to 3 Machines, card required | Pay as you go | Good | Machines sleep to zero; needs more operational care than Railway/Render |
| **Vercel** | Hobby: 100 GB transfer, 1M function invocations, **non-commercial use only** | Pro $20/seat/mo | Poor for this app | Next.js-native, but Hobby prohibits commercial use, there is no long-running worker, and SQLite on disk does not work |
| **Cloudflare Workers** | 100,000 requests/day, 10 ms CPU per request; D1 and R2 included | Workers Paid $5/mo minimum | Poor without a rewrite | Excellent for static assets; the current Node server, `node:sqlite`, and background loop do not run as-is |
| **Supabase** | Postgres 500 MB, 5 GB egress, 1 GB storage, 50,000 MAU; projects pause after 1 week idle | Pro from $25/mo | Good as a database only | Auth and storage included; does not host the Next.js server |
| **Neon** | 100 CU-hours/project/month, 1 GB storage, 100 projects, no card | Launch, usage-based ($0.106/CU-hour) | Good as a database only | Scale-to-zero suits a demo; `pgvector` supported |
| **Heroku (student)** | $13/month platform credit for 24 months via GitHub Student Pack | After credits, list price | Fair | Enough for an Eco dyno plus Mini Postgres; card required; older dyno model |
| **Azure (student)** | $100 credit, no card, renewable while enrolled | Consumption pricing | Fair | Credits expire within 12 months; operational overhead is higher than a PaaS |
| **GitHub Pages** | Free static hosting | n/a | Showcase only | Cannot run the application |

### Student benefits — current facts

- **GitHub Student Developer Pack:** still includes GitHub Pro and Copilot Student, `$100` of Azure credit for students
  18+, and **Heroku $13/month for 24 months**. It no longer includes DigitalOcean credit.
- **DigitalOcean student credit was withdrawn.** Redemption closed 31 July 2026 and all credits expired 1 August 2026.
  Older tutorials that recommend it are outdated.
- Render, Railway, and Vercel are **not** part of the Pack.
- Azure for Students credit is renewable while enrolled but expires after 12 months of use.

Sources: GitHub Education pack page (`education.github.com/pack`), the pack changelog
(`github.com/github-education-resources/Student-Developer-Pack-Current-Partners-FAQ`), Heroku's student offer page
(`heroku.com/github-students`), Neon plans (`neon.com/docs/introduction/plans`), Fly.io pricing (`fly.io/pricing`),
Cloudflare Workers pricing (`developers.cloudflare.com/workers/platform/pricing`), Supabase pricing
(`supabase.com/pricing`), Render pricing (`render.com/pricing`). Retrieved 2026-12-07.

## 3. Comparison summary

**Cheapest credible full-stack target:** Render or Railway with a managed Postgres, or Fly.io if zero-scale matters more
than simplicity. All three need a Postgres migration away from `node:sqlite`.

**Cheapest with student credit:** Heroku, using the $13/month Pack credit for an Eco dyno plus Essential-0 Postgres.
That covers a small staging environment for up to 24 months.

**Best database-only option:** Neon free plan for development (scale-to-zero, no card), Supabase if auth and storage are
wanted in the same product.

**Not suitable:** Vercel Hobby for a commercial deployment, and Cloudflare Workers without rewriting the server.

## 4. What this comparison does not claim

- No provider was tested. These are documented allowances, not observed behaviour.
- No student benefit was redeemed in this pass.
- Costs exclude AI inference, email, monitoring, and any paid support.
