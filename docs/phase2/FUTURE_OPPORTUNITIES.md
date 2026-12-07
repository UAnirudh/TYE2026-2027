# Future product opportunities

**Captured: 2026-12-07.** This is a prioritization exercise, not a commitment to build. Scores are judgment calls based
on public research and the current architecture. Validate with customers before investing.

---

## 1. Framework

Weights reflect what matters for a small, evidence-first vendor selling to local government:

| Criterion | Weight | What it measures |
| --- | --- | --- |
| Customer pain | 20% | Frequency, severity, and political visibility of the problem |
| Buyer access | 15% | Whether the existing buyer can purchase without a new procurement cycle |
| Competitive intensity | 15% | 5 = fragmented/weak; 1 = dominated by entrenched suites |
| Data availability | 10% | Can the product work with documents/data a city can provide? |
| Reuse of CivicLayer infrastructure | 10% | Documents, rules, workflow, portal, audit, inspections |
| Regulatory/legal risk | 10% | 5 = low risk; 1 = high liability or legal ambiguity |
| Technical difficulty | 10% | 5 = achievable with current stack; 1 = research project |
| Revenue potential | 10% | Contract size and expansion path |

Each criterion is scored 1–5. Weighted score = Σ(weight × score). A high score is necessary, not sufficient.

---

## 2. Scored opportunities

| Rank | Opportunity | Pain | Buyer | Competition | Data | Reuse | Legal risk | Tech | Revenue | Weighted |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Business licensing** | 5 | 5 | 3 | 4 | 5 | 4 | 3 | 4 | **4.05** |
| 2 | **311 / resident services** | 4 | 5 | 3 | 4 | 4 | 4 | 4 | 3 | **3.85** |
| 3 | **Code enforcement** | 4 | 4 | 3 | 4 | 5 | 3 | 3 | 3 | **3.55** |
| 4 | **Public records** | 5 | 4 | 3 | 3 | 3 | 1 | 2 | 4 | **3.00** |
| 5 | **Planning and land use** | 4 | 4 | 2 | 3 | 2 | 2 | 2 | 4 | **2.90** |
| 6 | **Council documents / meetings** | 3 | 4 | 2 | 3 | 2 | 3 | 3 | 2 | **2.75** |
| 7 | **Environmental permits** | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 3 | **2.40** |
| 8 | **Transportation permits** | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 3 | **2.40** |
| 9 | **Grant administration** | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 3 | **2.35** |
| 10 | **Procurement** | 3 | 3 | 2 | 2 | 2 | 2 | 2 | 2 | **2.20** |
| 11 | **Asset management** | 3 | 3 | 2 | 2 | 2 | 2 | 1 | 3 | **2.20** |
| 12 | **Budget assistance** | 3 | 3 | 1 | 2 | 2 | 1 | 1 | 4 | **2.00** |

---

## 3. Recommendations

### 3.1 Build next: business licensing (after 311)

**Why:** the same buyer, the same document/workflow/correction/audit core, recurring revenue from renewals, and a clear
deadline-driven pain (expiration and compliance). It is also a natural bundle with permitting for small businesses.

**What to build:** licence categories and requirements, applications, renewals, expiration tracking, fee configuration,
departmental review, corrections, issuance, public verification, renewal calendar, compliance checklist. Reuse the
permit case model, documents, notifications, audit, and portal. Official issuance stays human.

**Risks:** fee/payment integration (not implemented; payments are a separate regulated surface), renewal reminder
delivery (email is console-only), and data migration from incumbent licensing systems.

**Validation before building:** 5–8 interviews with city clerks/licensing staff; confirm renewal volume, current tools,
and whether permitting and licensing share a buyer.

### 3.2 Then: code enforcement

**Why:** adjacent to inspections, documents, notices, and cases; high political visibility; reuses evidence and
correction patterns. It is a better fit than planning for a small team because the workflow is more administrative.

**What to build:** complaint intake, case management, inspection coordination, draft notices, evidence photos, staff
decision workflow, resolution tracking. Do not let AI determine a violation or issue a citation without a human.

**Risks:** legal due process, notice requirements, and public-records exposure. Requires counsel and a careful audit trail.

### 3.3 Public records: valuable, but not next

Public records has high pain and a natural AI use case (classification, retrieval, suggested redactions), but the
liability is different in kind. The brief's requirement that redactions actually remove content, not merely cover it, is
only the start. It needs exemption law per state, counsel review, retention, and a release approval workflow. Building it
before licensing/code enforcement would concentrate risk in the least mature legal area.

If pursued, start with request intake, deadline tracking, and retrieval assistance only; do not ship automated redaction
without professional review.

### 3.4 Planning and land use: strategically important, technically hard

Planning is the deepest regulatory product (zoning, definitions, discretionary review, hearings) and the closest to the
regulatory graph. It also demands public meeting workflows, noticing, and subjective judgment that AI must not make.
Treat it as a later expansion with a design partner, not a feature sprint.

### 3.5 Lower priority

Environmental and transportation permits are vertical variants of the same engine but require domain-specific rules and
buyers. Grant administration, procurement, asset management, and budgeting are adjacent government software markets with
different data models and entrenched competitors; they do not reuse the evidence/review core enough to justify near-term
investment.

---

## 4. What makes an opportunity a good fit for CivicLayer

A strong fit has most of these:

1. Documents must be read and checked against rules.
2. A human must decide, but the administrative work is repetitive.
3. Citation, evidence, and audit matter to the outcome.
4. The city already has the data but struggles to operationalize it.
5. The workflow crosses departments or systems.
6. The buyer is the same permitting/community-development leader.
7. A pilot can be measured in weeks, not years.
8. Failure is administratively recoverable, not life-safety critical.

Opportunities that score poorly on 6–8 should wait.

---

## 5. Expansion sequence (proposed)

1. **Permitting review loop** — finish and validate (Phase 1/2 gate).
2. **311** — prove the shared case model with a low-liability service (in progress).
3. **Business licensing** — recurring revenue and the same buyer.
4. **Code enforcement** — inspection/case adjacency, with counsel.
5. **Planning/land use** — regulatory depth, design-partner led.
6. **Public records** — only with a legal partner and safe redaction.
7. **Vertical permits** (environmental/transportation) — after the horizontal engine is proven.

Do not build all of these. The brief's warning is correct: talking to customers matters more than maximizing modules.

---

## 6. Open questions for customer discovery

- Which administrative task consumes the most staff hours each week, and can it be measured?
- What percentage of applications need a correction, and how many rounds?
- Who owns the system of record, and will they allow an adjacent review layer?
- What evidence would make a reviewer trust (or reject) an AI finding?
- Which documents are scanned versus text-based?
- What does the city's AI policy permit, and who approves exceptions?
- What accuracy and false-negative evidence would procurement accept?
- What is the cost of a bad approval versus a slow one?
- Which outcomes are measured today, and by whom?
- What would make the city stop a pilot?

Answers should change the roadmap. If they do not, the interviews were not real.
