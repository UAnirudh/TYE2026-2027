# Phase 7 — applied research program

## Status of this document

Milestone 1 was a verification pass, not a research cycle. **No new external competitive or technology research was
performed for this milestone**, and none is reported here. The Phase 7 execution order places the competitor and
forecast cycles in Milestone 7; writing vendor claims before that cycle would violate the project rule that research
needs a source URL, a retrieval date, and a limitation.

What this document does contain:

1. the measured baseline that research must improve;
2. the experiment register, with hypotheses and metrics, all marked **not started**;
3. the guardrails that keep facts separate from forecasts.

Existing competitor and market material from earlier phases lives in `docs/research/` and carries its own retrieval
dates. It is stale by Phase 7 and must be re-verified before it is used in a customer conversation.

## 1. Measured baseline (2026-12-08)

| Quantity | Current value | How measured |
| --- | --- | --- |
| Deterministic benchmark | 47/47 (`2026-12-08.bench-v1`) | `tsx scripts/evaluate.ts` |
| Unit/component tests | 140 in 18 files | `vitest run` |
| Browser tests | 8, covering two lifecycles, four failure paths, two isolation cases, one panel deep link | `playwright test` |
| Seed corpus | 128 permits, 30 documents / 31 versions, 26 regulations, 16 rules, 204 findings | isolated `tsx scripts/seed.ts` |
| Real municipal documents | 0 | nothing authorised |
| External model evaluations | 0 | no provider configured |
| Extraction accuracy | unmeasured | no ground-truth benchmark exists |
| Applicability accuracy | unmeasured | no labelled case set exists |
| Finding precision / recall | unmeasured | no adjudicated ground truth |

The honest headline: the deterministic plumbing is measured; the intelligence claims are not.

## 2. Experiment register

Each experiment states the question, hypothesis, baseline, dataset, method, metrics, and status. An experiment is
promoted into the product only when its result is reproducible and its limitation is documented.

### E7-01 — Applicability accuracy on labelled cases

- **Question:** Does the rules engine ever treat a relevant-looking requirement as applicable without the facts to
  decide it?
- **Hypothesis:** The three-valued evaluator already avoids false `applicable` results; the failure mode is missing facts
  presented as satisfied rather than as unknown.
- **Baseline:** unit tests cover representative branches; no labelled accuracy figure exists.
- **Dataset:** synthetic cases across permit type, scope, code edition, application date, zoning, local amendment,
  conditional requirement, exception, and missing facts.
- **Method:** author cases with expected outcomes, run the engine, score a confusion matrix over
  `applicable` / `not_applicable` / `undetermined`.
- **Metrics:** false-applicable rate (primary), false-not-applicable rate, undetermined rate, per-category accuracy.
- **Status:** not started. First task of Milestone 2.

### E7-02 — Extraction accuracy against ground truth

- **Question:** How accurately does the native PDF extractor recover text and explicit dimension values from generated
  plan sets?
- **Hypothesis:** Text recovery is high on clean vector PDFs; explicit dimension extraction degrades with rotation,
  compression, and overlapping labels.
- **Baseline:** extraction is exercised by seeding but never scored.
- **Dataset:** to build — synthetic plans with known values and positions, split development/validation/held-out.
- **Method:** compare extracted text and field values with generator ground truth; report per difficulty band.
- **Metrics:** character accuracy, field precision/recall, bbox IoU, failure rate, latency.
- **Status:** not started; depends on the synthetic generator (E7-03).

### E7-03 — Synthetic drawing generator with annotations

- **Question:** Can we generate plan sets diverse enough to separate extraction methods, without pretending they are
  real drawings?
- **Hypothesis:** Controlled variation in page size, rotation, typography, annotation style, noise, and missing text
  produces a benchmark where deterministic extraction and OCR differ measurably.
- **Baseline:** the seed generates a small fixed family of PDFs.
- **Dataset:** generated, with a manifest recording every ground-truth value and its position.
- **Metrics:** coverage of the variation matrix; reproducibility of generated files.
- **Status:** not started.

### E7-04 — Incremental review equivalence

- **Question:** When one document changes, does an incremental review produce the same assessment set as a full re-run?
- **Hypothesis:** For changed-document-only cases, equivalence holds if the fact and rule dependency graph is complete;
  otherwise the system must fall back to a full run and say so.
- **Baseline:** every review re-runs in full.
- **Dataset:** seeded permits with controlled single-document revisions.
- **Method:** normalise findings and assessments to a set; compare incremental and full outputs.
- **Metrics:** equivalence rate, fallback rate, processing time, cost.
- **Status:** not started; blocked on the dependency graph.

### E7-05 — Model routing and cost

- **Question:** Which tasks need a generative model, and which are more reliable deterministically?
- **Hypothesis:** Citation validation, number checks, and applicability are deterministic; summarisation and
  paraphrased-excerpt matching benefit from a model.
- **Baseline:** local deterministic provider only; no cost data.
- **Dataset:** the synthetic corpus plus the deterministic benchmark.
- **Method:** run each task through deterministic and hosted paths, compare output quality and cost.
- **Metrics:** task accuracy, abstention rate, latency, cost per document.
- **Status:** externally blocked (no provider key).

### E7-06 — Uncertainty calibration

- **Question:** Do the posture labels track error?
- **Hypothesis:** unknown until measured; no percentages may be displayed before then.
- **Baseline:** labels are categorical and deliberately uncalibrated.
- **Dataset:** adjudicated cases from a pilot, not synthetic fixtures alone.
- **Method:** reliability analysis only where a probabilistic output exists.
- **Metrics:** calibration error, abstention/error relationship.
- **Status:** externally blocked (no adjudicated real data).

## 3. Guardrails

- Facts and forecasts are separated; every external claim will carry a URL, retrieval date, and limitation.
- Synthetic benchmark results are never described as real-world accuracy.
- No experiment is promoted to the product on the strength of a demo or a single favourable case.
- Experiments that add complexity without a measured result are removed rather than maintained.
