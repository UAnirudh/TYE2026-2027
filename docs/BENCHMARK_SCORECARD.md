# Intelligence benchmark scorecard

**Measured: 2026-12-11.** Node 24.22.3, Windows 11 ARM64, one local run.
Reproduce with `bun run benchmark:intelligence`. Latest machine-readable result:
[`research/results/intelligence-2026-12-11T15-16-54-841Z.json`](../research/results/intelligence-2026-12-11T15-16-54-841Z.json).
The earlier 45-case run is
[`research/results/intelligence-2026-12-11T08-01-38-322Z.json`](../research/results/intelligence-2026-12-11T08-01-38-322Z.json).

Every case is synthetic and hand-authored in this repository. A perfect score means the shipped component still matches
its own ground truth. It is **not** accuracy on municipal applications, drawings, or forms, and it is **not** a model
evaluation. No external model, OCR, or network call is used.

## Golden Dataset v2

| Property | Value |
| --- | --- |
| Dataset version | `2026-12-11.golden-v2` |
| Cases | 71 |
| Development / validation / regression / held-out | 25 / 17 / 17 / 12 |
| Components | 6 |
| Mean latency per golden case | 0.195 ms |
| Run resources | 78,184,448 bytes resident at end (74.6 MiB, not peak); 13,077,912 bytes heap used |

## Component results

| Component | Passed | Accuracy | Mean latency | Known failure categories | Next improvement |
| --- | --- | --- | --- | --- | --- |
| Document classification | 16/16 | 100% | 0.16 ms | Ambiguous filenames that contradict content; no scanned pages | Add contradictory-name and blank-scan cases; measure a real form set when authorised |
| Explicit dimension parsing | 12/12 | 100% | 0.15 ms | No OCR text, no rotated text, no stacked fractions | Add OCR spelling variants and rotated-page cases |
| Evidence-box location | 6/6 | 100% | 0.50 ms | Split runs across columns; no geometry-only pages | Add multi-column and overlapping-run cases |
| Rule outcomes | 11/11 | 100% | 0.12 ms | Two synthetic rules only; no stored rules | Add cases from the stored rule library |
| Sealed-assessment verification | 10/10 | 100% | 0.49 ms | One synthetic rule and citation; one labelled defect per case | Cover a record stored by a real review run, and the read-model checks |
| Interval reasoning | 16/16 | 100% | 0.02 ms | The range is assumed extracted and correctly bounded | Measure bound extraction accuracy separately |
| Deterministic suites (existing) | 47/47 | 100% | not recorded per case | Small hand-written fixture set | Keep as-is; add a case when a defect is found |

Gate: pass. Every split and component met the 100% threshold. A case with a changed expected value fails the gate,
which is covered by tests, including one that changes a sealed-record verdict.

## What is not measured

- **Retrieval, OCR, PDF layout, and real drawing accuracy.** No authorised corpus exists.
- **Bound extraction accuracy.** The interval cases start from a range that is already recorded as verified.
- **The stored rule library and regulatory compilation.** Rule cases use two synthetic rules.
- **Throughput and cost.** Latency is one local sequential run. No external inference means no inference cost.
- **Held-out independence.** The held-out cases were authored in this repository, so they guard against regressions but
  do not estimate generalisation.
- **Competitor comparison.** None is claimed; no comparable measurements were made.
