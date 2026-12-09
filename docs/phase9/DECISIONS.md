# Phase 9 — decisions

Format: context → decision → consequences. These extend [`../DECISIONS.md`](../DECISIONS.md); ADR-001…017 still apply.

---

## D9-01 — Completeness is configuration-driven and deterministic

**Context.** The same phrase means different things in different municipalities. A completeness rule cannot be
inferred from a permit name, a document filename, or a model's opinion.

**Decision.** Evaluate only the required fields and documents recorded in the tenant's permit-type configuration.
Evaluate them with a pure function. Do not call a model. Do not read the clock inside the evaluator: the caller supplies
the submission date. Do not accept a requirement set from an API caller.

**Consequences.** The result is reproducible and explainable. Coverage is exactly the configured coverage. A
municipality with an incomplete configuration gets an honest but limited report, not a guess.

---

## D9-02 — A missing controlling answer makes a conditional requirement undetermined

**Context.** A conditional requirement ("contractor licence required when the applicant is a contractor") is often
implemented as "condition false ⇒ not applicable". When the controlling answer is absent, treating it as false silently
drops the requirement.

**Decision.** Use three-valued condition logic: true, false, unknown. Unknown produces an undetermined requirement and a
human-verification item. Only an explicit false makes the requirement not applicable.

**Consequences.** Applicants and staff see an open question instead of a false pass. A condition with an empty compound
expression is a configuration defect, not an implicit false.

---

## D9-03 — Presence is not validity, and completeness is not compliance

**Context.** A file named `site-plan.pdf` in the `site_plan` category exists, but nothing in this check proves it is the
correct site plan, the current revision, or a compliant design.

**Decision.** A document satisfies only the presence check. Every report carries a human-verification list and a
disclaimer. The engine never uses the word "compliant" for a complete result. Structural, fire, electrical, energy,
geometric, and field checks are listed as unsupported.

**Consequences.** A clean report cannot be mistaken for an approval. Reviewers still inspect content. The product cannot
market completeness as permitting compliance.

---

## D9-04 — Stored completeness reports are keyed by a deterministic fingerprint

**Context.** Running a check repeatedly must not create an unbounded audit history of identical rows, but a changed
answer or document must produce a new report.

**Decision.** Fingerprint the configuration, answers, document inventory (category, processing status, version,
superseded flag), and facts with a canonical serialiser and FNV-1a 64-bit. Enforce a unique `(permit_id, fingerprint)`
constraint. A repeat returns the original row and marks the response `cached`.

**Consequences.** Idempotent HTTP behaviour without a client-supplied key. The fingerprint is not a security hash and is
not presented as one. A tampered database row would not be detected by this value.

---

## D9-05 — The standalone evaluator accepts no tenant or requirement input

**Context.** A reusable completeness API is most useful before a permit exists. If callers can pass requirements, they
can also pass another municipality's requirements, or change the standard silently.

**Decision.** Accept only the permit type code, as-of date, answers, document inventory, and optional extracted facts.
Resolve the tenant from the session and the requirements from that tenant's records. Persist nothing. Return a
fingerprint and an explicit `persisted: false`.

**Consequences.** The endpoint can be called during intake or by an integration without creating a permit. It cannot be
used to evaluate against an arbitrary rule set. Machine authentication remains a documented gap: the endpoint uses a
session cookie, not an API key.

---

## D9-06 — No commercial claim is made in this session

**Context.** Phase 9 asks for a commercial website, a capability registry, and pilot materials. The repository has no
customer, partner, deployment, measured accuracy, or independent assessment.

**Decision.** Do not create marketing pages, testimonials, logos, certifications, or pilot claims. Record the work as
not started. The GitHub Pages showcase remains the only public surface.

**Consequences.** The product is less commercially packaged, but no statement exists that the implementation cannot
support.
