# Research workspace

This directory is experimentation only. Nothing here is imported by the application, and nothing here
should be read as a product claim, a benchmark of a hosted model, or a measurement against real
municipal data.

## Layout

- `results/` — one JSON file per benchmark run. Written by `scripts/evaluate.ts`.
- anything else you add (notebooks, scratch scripts, extracts) stays untracked unless it is a result
  worth keeping.

## Running the benchmark

```bash
./node_modules/.bin/tsx scripts/evaluate.ts
```

To compare against a previous run and fail on a regression:

```bash
./node_modules/.bin/tsx scripts/evaluate.ts --baseline research/results/benchmark-<stamp>.json
```

## What a result file means

`benchmarkVersion`, `generatedAt`, and `runtime` identify the run. Each suite lists individual cases
with `expected` and `observed` so a reader can check any single assertion rather than trusting a
percentage.

`scope` and `limitations` inside the file state what was measured. The benchmark covers deterministic
components only: rule-engine scope handling, regulatory extraction and draft compilation, the guard
expression language, and workflow graph validation. It does not measure model inference, OCR, PDF
layout analysis, or extraction from real drawings.

The `detection` block counts fixtures that declare whether a finding is expected. Those counts describe
this fixture set. They are not production precision or recall and must not be presented as such.
