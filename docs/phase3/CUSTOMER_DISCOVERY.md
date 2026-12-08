# Customer discovery materials

Internal working documents for early conversations with municipal staff, investors, and advisers. Nothing here is a
marketing claim; every capability statement is tagged **implemented**, **simulated**, or **not implemented**.

> Do not contact any municipality on CivicLayer's behalf without the owner's explicit instruction. These materials
> prepare a conversation; they do not start one.

---

## 1. One-page product summary

**CivicLayer — evidence-first AI review for municipal permitting.**

Municipal permitting is slow because the work is fragmented. Applications arrive as PDFs, requirements live in long
codes, reviewer reasoning is rarely recorded, and correction notices often tell an applicant *that* something is wrong
without telling them *where* or *why*.

CivicLayer is a review and workflow layer that sits beside permitting work:

- It reads submitted plan sets and extracts text, page coordinates, and structured fields. **Simulated in the public
  demo; implemented locally for text-based PDFs.**
- It evaluates configured requirements and drafts candidate findings, each of which must cite a regulation section and
  a region of the document. **Simulated in the demo; implemented locally against synthetic regulations.**
- A human reviewer confirms, modifies, or dismisses every finding. Pending findings block approval. **Implemented and
  simulated consistently in the demo.**
- Correction notices link to the evidence, and resubmissions are compared against the prior revision. **Implemented in
  the application; simulated in the demo.**
- Every legally significant transition is a human action written to an append-only audit trail. **Implemented.**

What it is not: it does not approve permits, it does not perform structural or fire engineering, it does not read
scanned drawings, and it has not been validated on real municipal data.

**Why now:** local governments are under pressure to shorten review times while facing staff turnover. The constraint is
not willingness; it is that institutional knowledge leaves with the reviewer. A system that records *why* a requirement
applies, with evidence, is useful even before any automation.

## 2. Five-minute demonstration script

The script follows the public demonstration. It uses a fictional application so it can be shown without any data
agreement.

| Time | Action | What to say |
| --- | --- | --- |
| 0:00 | Open the showcase homepage | "This is a pre-production project, not a product you can buy today. Everything you are about to see is synthetic." |
| 0:20 | Point at the hero product frame | "This is the shape of the workspace: a queue, a document, and review findings with citations." |
| 0:40 | Open the demonstration, choose **Municipal reviewer** | "Four roles share one synthetic dataset: reviewer, applicant, administrator, inspector." |
| 1:00 | Open application BLD-2026-0101 | "A homeowner's addition. Three sheets, a submission date, and a target date." |
| 1:30 | Run the simulated review | "Six stages: read, extract, identify requirements, evaluate, check evidence, prepare findings. This is precomputed; no model runs in this browser." |
| 2:00 | Click a finding | "Every finding cites a section and points at a region of the drawing. No citation, no finding." |
| 2:30 | Confirm one finding, dismiss another | "The reviewer disposes of each one. The system cannot do this." |
| 3:00 | Generate the correction notice | "The notice is built from confirmed findings, each linked to the evidence." |
| 3:20 | Switch to the applicant | "The applicant sees what to fix and where. They respond with a revised set." |
| 3:50 | Return to the reviewer and resolve | "The reviewer verifies the response against the revision." |
| 4:10 | Record approval with a reason | "Approval is a separate human decision with a written reason. Pending findings would have blocked this button." |
| 4:30 | Open analytics | "Every number here is computed from the demonstration records, not typed in." |
| 4:50 | Close on the limitations page | "Here is what this build does not do. I would rather you hear it from me than find it later." |

**Disclosure line to use verbatim:** "The public demonstration is a static website. The AI review is simulated, all
records are synthetic, and no backend is running."

## 3. Municipal interview questions

Ask about the work, not the product. Do not describe features until the last third.

1. Walk me through what happens today when a resident submits a residential addition. Who touches it, and in what
   order?
2. Where does the application live at each step — a portal, an inbox, a shared drive, paper?
3. How does a reviewer decide which requirements apply to a given project?
4. When you send a correction, how do you describe what needs to change? Show me a recent example.
5. What proportion of applications come back more than once? What is usually missing?
6. How long does a straightforward residential addition take from submission to issuance? What is the range?
7. When a reviewer leaves, what leaves with them?
8. What does your governing body ask you about most often — volume, time, revenue, complaints?
9. Have you tried any software that promised to speed this up? What happened?
10. If a tool drafted findings with citations, who would have to approve using it, and what would they need to see?
11. What would make you distrust an automated finding?
12. What records requests do you receive about permitting decisions, and how do you answer them?

## 4. Pilot proposal template

**Purpose.** Evaluate whether evidence-linked review findings reduce correction cycles and reviewer time on a defined
permit type, with no automated decisions.

**Scope.** One permit type (for example residential additions), one reviewer group, six to eight weeks, synthetic or
properly authorised data only.

**Design.**
- Baseline two weeks of current cycle times, correction counts, and reviewer minutes per application.
- Side-by-side review for the pilot period: the tool drafts findings; a human reviewer accepts, edits, or discards each.
- Every disposition is logged, including rejections. Rejection rate is the primary quality signal.

**Measures.** Correction cycles per application, days from submission to first review, reviewer minutes per
application, finding acceptance rate, finding citation accuracy as judged by the reviewer, and applicant-reported
clarity of notices.

**Explicit non-goals.** No automated approvals, no reduction in required review, no change to statutory timelines, no
production data outside an approved environment.

**Exit criteria.** The pilot stops early if any finding is found to cite a non-existent section, if reviewers cannot
explain a finding, or if the review burden increases without a compensating reduction in corrections.

**What the municipality must provide.** A named reviewer, a permit type with written requirements, and an approval path
for data handling. CivicLayer provides the environment, the configuration, and the analysis.

## 5. AI reliability explanation (plain language)

The system does not decide whether a project complies. It drafts *candidate* findings from configured requirements and
extracted document text. Each candidate must name a regulation section and a region of the document that supports it.
If either is missing, the candidate is dropped rather than shown with a weaker warning.

Two consequences follow. First, the system will sometimes stay silent when a human would have caught something — that is
the intended trade. Second, a finding is only as good as the requirement it cites: if the municipality's rule is
ambiguous or out of date, the finding will be too.

There is no probability score. Confidence is expressed as evidence quality (whether a citation and region were found)
and verification (whether a human confirmed it). The current build has not been measured against real applications, so
no accuracy figure should be quoted.

## 6. Data handling overview

| Question | Answer |
| --- | --- |
| Where does the public demo store data? | In the visitor's browser (`localStorage`), under a versioned key, resettable at any time. Nothing is transmitted. |
| Does the demo send documents anywhere? | No. There is no network client in the static build. |
| Does the application call an external model by default? | No. The default provider is deterministic and local. External processing requires both a tenant setting and an environment flag. |
| Where are uploaded documents stored? | Private local storage in the demonstration build, with path traversal checks; the S3 adapter is implemented but unexercised. |
| Are audit records mutable? | Not through the application. Events are append-only and hash-chained per tenant. A database administrator could still alter the file; there is no external anchor. |
| Is any of this certified? | No. There is no SOC 2, FedRAMP, WCAG conformance, or legal opinion. |

## 7. Integration overview

| Category | State |
| --- | --- |
| Local filesystem storage | Implemented and used |
| S3-compatible object storage | Adapter implemented, never exercised against a live endpoint |
| Console email | Implemented (writes to a local outbox) |
| SMTP | Not implemented; throws |
| ArcGIS, Socrata | Adapter code exists, untested, no map |
| Accela, OpenGov | Explicit unconfigured stubs |
| CSV | Parse/write helpers only |
| Webhooks, OIDC/SAML, payments, SMS, e-signature | Not implemented |

No integration may be described as live, certified, or tested.

## 8. Pilot evaluation methodology

1. Define the decision being evaluated: does evidence-linked drafting reduce correction cycles without increasing
   reviewer error?
2. Pre-register the metrics and the analysis window before the pilot starts.
3. Log every finding disposition, including discards and edits, with the reviewer and the timestamp.
4. Sample findings for citation accuracy: does the cited section exist, does it say what the finding claims, and does
   the evidence region support it.
5. Compare against the matched baseline, not against a vendor-supplied benchmark.
6. Publish the negative results to the participating municipality even if the pilot fails.

No performance claim may be made from a pilot until its analysis is complete and reviewed by the municipality.
