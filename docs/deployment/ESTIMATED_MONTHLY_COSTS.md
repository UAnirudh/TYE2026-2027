# Estimated monthly costs

**Estimates, not quotes. Research date 2026-12-07.** Figures are derived from published list prices at that date and from
assumptions stated below. No account was created, no card entered, and no invoice exists. Providers change pricing
without notice; re-check before committing money. Provider-by-provider allowances are in
[`PRODUCTION_HOSTING_COMPARISON.md`](PRODUCTION_HOSTING_COMPARISON.md).

---

## 1. Scenarios

| Scenario | What runs | Estimated USD/month |
| --- | --- | --- |
| **S0 — Published showcase** | GitHub Pages for `site/` | **$0** |
| **S1 — Private staging** | One small web container, one worker, smallest managed Postgres, object storage | **$13–35** |
| **S2 — Pilot production** | Two containers, Postgres with backups, object storage, email, monitoring | **$45–110** |
| **S3 — Multi-tenant growth** | Larger database, more compute, log retention, support tooling | **$150–400+** |

The jump from S1 to S2 is mostly backups, monitoring, and email, not compute.

## 2. S0 — Showcase (current, $0)

| Item | Cost | Notes |
| --- | --- | --- |
| GitHub Pages hosting | $0 | Public project site on a private repository; subject to GitHub's acceptable-use terms and soft bandwidth limits |
| Custom domain | $0–15/year | Optional; not configured. GitHub Pages serves HTTPS for the default domain |
| Social image, fonts, icons | $0 | Generated image; system font stack, no webfont request |

There is no server, database, or third-party service in this scenario, and no analytics. This is the only cost that is
currently real, and it is zero.

## 3. S1 — Private staging

| Line item | Low | High | Basis |
| --- | --- | --- | --- |
| Web container (always on, ~512 MB) | $5 | $7 | Railway Hobby $5/mo incl. $5 usage; Render Starter $7/mo |
| Worker container | $0 | $7 | Same image, second command; may fit inside the included usage or need its own instance |
| Managed Postgres (smallest paid) | $5 | $12 | Render Postgres from ~$6/mo; Neon Launch is usage-based |
| Object storage | $1 | $5 | A few GB of synthetic PDFs plus requests |
| Email (transactional, low volume) | $0 | $5 | Free tiers cover hundreds of messages; verification and reset only |
| **Subtotal** | **$11** | **$36** | Before any discount |

Free-tier caveats that make S1 not actually free: Render's free Postgres expires after 30 days, free web instances sleep
after ~15 minutes, and Supabase projects pause after a week idle. A demo that is cold for a week stops being a demo.

## 4. S2 — Pilot production

| Line item | Low | High | Basis |
| --- | --- | --- | --- |
| Web container (1 GB, always on) | $12 | $25 | Mid-tier PaaS instance |
| Worker container | $7 | $25 | Extraction is the expensive step; may need more memory |
| Managed Postgres with backups, 10–20 GB | $15 | $35 | Daily backups and point-in-time recovery are paid features |
| Object storage, 50–200 GB | $2 | $10 | Plan sets are PDFs; versions multiply storage |
| Transactional email | $0 | $10 | Notification volume is low per municipality |
| Error tracking / uptime monitoring | $0 | $30 | Free tiers for one project; paid when retention is needed |
| Log retention | $0 | $15 | Most PaaS tiers keep logs for days, not months |
| TLS, domain | $0 | $2 | Platform TLS; one domain a year amortised |
| **Subtotal** | **$36** | **$152** | Wide range because of instance sizing and observability choices |

Add, and budget separately:

- **AI inference.** The current build makes no external model calls; document review is deterministic rules plus lexical
  retrieval. A provider-backed model would add cost per document, not per month, and is not enabled.
- **Independent security/accessibility assessment.** One-off, four or five figures, not monthly.
- **Support.** The real cost of a municipal pilot is people, not infrastructure.

## 5. Student and startup credits

Available at the research date, and all temporary:

| Program | What it covers | Constraint |
| --- | --- | --- |
| GitHub Student Developer Pack | Heroku **$13/month for 24 months**; $100 Azure credit; GitHub Pro; Copilot Student | Must be enrolled; card required for Heroku |
| Azure for Students | $100 credit | Renewable while enrolled; expires within 12 months |
| Railway trial | One-time $5 credit | Not recurring |
| Fly.io free allowance | ~$5 of usage/month, 3 Machines | Card required |
| Neon free plan | 100 CU-hours/project/month, 1 GB storage | Scale-to-zero; sufficient for staging |
| Supabase free plan | 500 MB database, 1 GB storage | Pauses after one week idle |

DigitalOcean's student credit is **no longer available**; redemption closed 31 July 2026. Guides recommending it are
outdated.

Using the Heroku credit, S1 is effectively **$0 for up to 24 months**; S2 is not, because backups, monitoring, and
storage exceed it.

## 6. What is excluded

- Salaries, contractors, and support staff.
- Legal review of terms, DPAs, and municipal procurement costs.
- Insurance.
- Any paid marketplace listing or advertising.
- Sales travel.
- Currency, tax, and payment processing.

## 7. Confidence

- **S0: high.** Static hosting on GitHub Pages is free at this scale, and this is verifiable today.
- **S1: medium.** Two published list prices with a narrow range; usage-based billing can surprise on egress.
- **S2: low.** Depends on instance sizing, backup retention, and observability choices that have not been measured. No
  load test exists, so the compute line is a guess bounded by published tiers.
- **S3: speculative.** Included only to show shape, not to plan a budget.
