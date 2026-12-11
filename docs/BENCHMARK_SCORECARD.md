# Intelligence benchmark scorecard

**Measured: 2026-12-11.** Node 24.22.3, Windows 11 ARM64, one local run.
Reproduce with `bun run benchmark:intelligence`. The machine-readable result is
[`research/results/intelligence-2026-12-11T08-01-38-322Z.json`](../research/results/intelligence-2026-12-11T08-01-38-322Z.json).

Every case is synthetic and hand-authored in this repository. A perfect score means the shipped component still matches
its own ground truth. It is **not** accuracy on municipal applications, drawings, or forms, and it is **not** a model
evaluation. No external model, OCR, or network call is used.

## Golden Dataset v1

| Property | Value |
| --- | --- |
| Dataset version | `2026-12-11.golden-v1` |
| Cases | 45 |
| Development / validation / regression / held-out | 18 / 10 / 10 / 7 |
| Rule, pipeline, model versions | Two synthetic rule versions; no model |
| Run resources | 75.2 MB resident at end (not peak); 15.0 MB heap used |

## Component results

| Component | Passed | Accuracy | Mean latency | Known failure categories | Next improvement |
| --- | --- | --- | --- | --- | --- |
| Document classification | 16/16 | 100% | 0.22 ms | Ambiguous filenames that contradict content; no scanned pages | Add contradictory-name and blank-scan cases; measure a real form set when authorised |
| Explicit dimension parsing | 12/12 | 100% | 0.23 ms | No OCR text, no rotated text, no stacked fractions | Add OCR spelling variants and rotated-page cases |
| Evidence-box location | 6/6 | 100% | 0.85 ms | Split runs across columns; no geometry-only pages | Add multi-column and overlapping-run cases |
| Rule outcomes | 11/11 | 100% | 0.03 ms | Two synthetic rules only; no stored rules or intervals | Add interval and sealed-record cases |
| Deterministic suites (existing) | 47/47 | 100% | not recorded per case | Small hand-written fixture set | Keep as-is; add a case when a defect is found |

Gate: pass. Every split and component met the 100% threshold. A case with a changed expected value fails the gate, which
is covered by a test.

## What is not measured

- **Retrieval, OCR, PDF layout, and real drawing accuracy.** No authorised corpus exists.
- **Sealed-assessment verification and interval reasoning at benchmark level.** They have separate experiments
  (`experiment:assessment`, `experiment:intervals`, `experiment:bounds`).
- **Throughput and cost.** Latency is one local sequential run. No external inference means no inference cost.
- **Held-out independence.** The held-out cases were authored in this repository, so they guard against regressions but
  do not estimate generalisation.
- **Competitor comparison.** None is claimed; no comparable measurements were made.
