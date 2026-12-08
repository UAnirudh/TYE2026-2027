import { Badge } from "@civiclayer/ui";
import {
  conditionStateLabel,
  outstandingConditions,
  postureLabel,
  postureTone,
  type FindingUncertainty,
} from "@/lib/finding-uncertainty";

/**
 * Shows why a finding is presented as supported, as needing confirmation, or as
 * an abstention. Status is always written as text, so it does not depend on
 * colour, and the unresolved conditions are listed with what would resolve them.
 */
export function FindingUncertaintyPanel({ uncertainty }: { uncertainty: FindingUncertainty }) {
  const outstanding = outstandingConditions(uncertainty);

  return (
    <section
      aria-label="Evidence conditions"
      className="mt-2 rounded border border-line bg-surface-2/60 p-2"
    >
      <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Evidence conditions</p>
      <div className="mt-1">
        <Badge tone={postureTone(uncertainty.posture)}>{postureLabel(uncertainty.posture)}</Badge>
      </div>
      {uncertainty.abstentionReason ? (
        <p className="mt-1 text-2xs leading-relaxed text-ink">{uncertainty.abstentionReason}</p>
      ) : null}
      {outstanding.length > 0 ? (
        <ul className="mt-1.5 space-y-1">
          {outstanding.map((condition) => (
            <li key={condition.id} className="text-2xs leading-relaxed text-ink-muted">
              <span className="font-medium text-ink">{conditionStateLabel(condition.state)}</span>
              {" · "}
              {condition.label}
              {condition.blocking ? " (blocks a conclusion)" : ""}
              {condition.detail ? <span className="block text-ink-subtle">{condition.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-2xs text-ink-muted">Every recorded evidence condition is met.</p>
      )}
      {uncertainty.resolvingInformation.length > 0 ? (
        <div className="mt-1.5">
          <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Would resolve it</p>
          <ul className="mt-0.5 list-disc pl-4 text-2xs leading-relaxed text-ink-muted">
            {uncertainty.resolvingInformation.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {uncertainty.reviewerAction ? (
        <p className="mt-1.5 text-2xs leading-relaxed text-ink-subtle">{uncertainty.reviewerAction}</p>
      ) : null}
    </section>
  );
}
