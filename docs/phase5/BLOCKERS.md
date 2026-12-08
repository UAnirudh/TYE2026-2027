# Phase 5 — blockers

Each blocker is stated with what would unblock it. None of these were worked around by inventing a
result.

## 1. No hosting account for a live staging environment

The application runs locally on loopback. There is no deployed full-stack instance, so multi-tenant
behaviour, session handling behind TLS, and object storage have not been exercised on a real host.

**Unblocks with:** an authorised hosting target and credentials. Nothing has been purchased.

## 2. No model provider configured

`AI_PROVIDER` defaults to `local`; no `AI_BASE_URL`, `AI_API_KEY`, or model is set. All review output in
this phase comes from the deterministic pipeline. No external model has been called, so no claim about
model quality, latency, token cost, or extraction accuracy on real drawings can be made.

**Unblocks with:** a tenant authorisation plus an API key supplied through the environment. This also
requires the tenant external-processing flag, which is off by default.

## 3. CI and Actions-based Pages deployment

GitHub Actions is blocked by account billing/spending limits. The showcase is published from the
`gh-pages` branch instead and is live; CI does not run on push, so the test suite is only enforced
locally.

**Unblocks with:** restored Actions billing. Until then, verification is manual and recorded in
[`TEST_RESULTS.md`](TEST_RESULTS.md).

## 4. No Postgres target

The production schema translation exists but has never been executed against a Postgres server. Porting
without a target would produce unverified SQL.

**Unblocks with:** a database instance to run migrations and the integration suite against.

## 5. No OCR, CAD, or BIM ingestion

Scanned pages without a text layer are abstained. There is no OCR engine, no DWG/IFC parser, and no
vector geometry extraction. Any capability description that implies reading a scanned drawing set would
be false.

**Unblocks with:** an OCR dependency with tests, and a drawing-format parser with fixtures.

## 6. No real municipal corpus or authorised data

All regulations, applications, and documents are synthetic. The compiler has been tested on
hand-written provisions, not on a real code. Nothing here demonstrates performance on an actual
municipal code, and no municipal data has been uploaded or processed.

**Unblocks with:** an authorised pilot corpus and a data-processing agreement. Not started.

## 7. No independent security, privacy, or accessibility assessment

No penetration test, no SOC 2 audit, no WCAG conformance audit, and no privacy impact assessment has
been performed. The product must not be described as certified or conformant.

**Unblocks with:** an independent assessor engaged by the operator.

## 8. Evidence knowledge graph and onboarding tooling are not built

Two of the six differentiators have no implementation. They are recorded as absent in
[`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) rather than described as planned features.

**Unblocks with:** a scoped design and build. Neither was attempted in this phase because the
verification and compiler work took priority.
