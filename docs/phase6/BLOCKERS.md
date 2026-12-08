# Phase 6 — blockers

Inherited blockers from [`docs/phase5/BLOCKERS.md`](../phase5/BLOCKERS.md) still apply. This records
the ones that constrain Phase 6 specifically.

## 1. No hosted environment

There is no deployed full-stack instance, so nothing can be marked staging-verified. Sessions behind
TLS, object storage, background workers, and multi-tenant behaviour on a real host are untested.

**Unblocks with:** an authorised hosting target. No service has been purchased.

## 2. GitHub Actions blocked

CI cannot run on push because of account billing limits. The Pages showcase is published from a branch
and is reachable, but there is no automated gate. Verification is manual and recorded per phase.

**Unblocks with:** restored Actions billing.

## 3. No model provider

`AI_PROVIDER=local`. No external model has been called, so no claim about model accuracy, latency, or
cost is possible, and the agent runtime has nothing meaningful to execute against.

**Unblocks with:** a provider key supplied through the environment and tenant authorisation for
external processing.

## 4. No authorised municipal data or partner

Every regulation, drawing, and application is synthetic. The compiler and document intelligence cannot
be measured against real input, and the pilot framework in the brief has no partner to run it with.

**Unblocks with:** a data-processing agreement and a partner with historical records. Not started, and
not to be simulated.

## 5. No independent security or accessibility assessment

No penetration test, dependency audit, or WCAG audit has been performed. None of the brief's security
milestones (42) or accessibility requirements (38) can be closed by the team that wrote the code.

**Unblocks with:** an independent assessor.

## 6. Lint and static analysis not enforced

`eslint` exists as a script but is not run by a gate and was not run in this phase.

**Unblocks with:** a local pre-commit gate or CI. Deliberately deferred rather than faked.

## 7. Postgres path unexecuted

The production schema translation has never run against a Postgres server.

**Unblocks with:** a target database.
