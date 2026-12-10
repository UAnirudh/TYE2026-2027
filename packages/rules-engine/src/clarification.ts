/**
 * Minimal clarification planning.
 *
 * Several requirements often abstain because of the same missing fact. Asking
 * for it once, with every affected requirement named, is better for the
 * applicant and for the reviewer than one request per check. This module finds
 * the smallest practical set of facts that resolves the named needs.
 *
 * It only chooses among facts the caller declared. It never invents a value,
 * never fills a gap, and never sends a request: staff approve official
 * communications.
 */

export interface ClarificationFact {
  key: string;
  label: string;
  /** Optional plain-language prompt, supplied by configuration. */
  question?: string;
}

export interface ClarificationPath {
  /** Every fact in this path must be supplied for the requirement to resolve. */
  facts: ClarificationFact[];
  /** Why this path resolves the requirement, when it is not the only option. */
  note?: string;
}

export interface ClarificationNeed {
  requirementKey: string;
  requirementLabel: string;
  source: "applicant" | "staff";
  /** Alternative ways to resolve the need. Empty means nothing can resolve it. */
  paths: ClarificationPath[];
}

export interface ClarificationGroup {
  audience: "applicant" | "staff" | "mixed";
  facts: ClarificationFact[];
  requirements: { key: string; label: string }[];
  message: string;
}

export interface ClarificationPlan {
  groups: ClarificationGroup[];
  unresolved: { requirementKey: string; requirementLabel: string; reason: string }[];
  selectedFactKeys: string[];
  /** A per-requirement plan would issue this many requests (one per open need). */
  naiveRequestCount: number;
  /** Grouped requests in this plan. */
  requestCount: number;
  /** Distinct facts the plan asks for. */
  factCount: number;
  sharedFactKeys: string[];
  exact: boolean;
  notes: string[];
}

interface SearchResult {
  selected: Set<string>;
  usedPaths: Map<number, ClarificationPath>;
  exact: boolean;
}

function normalise(needs: ClarificationNeed[]): {
  facts: Map<string, ClarificationFact>;
  usable: { need: ClarificationNeed; paths: ClarificationPath[] }[];
  unresolved: ClarificationPlan["unresolved"];
} {
  const facts = new Map<string, ClarificationFact>();
  const usable: { need: ClarificationNeed; paths: ClarificationPath[] }[] = [];
  const unresolved: ClarificationPlan["unresolved"] = [];

  for (const need of needs) {
    const paths = need.paths
      .map((path) => {
        const seen = new Set<string>();
        const deduped = path.facts.filter((fact) => {
          if (!fact.key || seen.has(fact.key)) return false;
          seen.add(fact.key);
          if (!facts.has(fact.key)) facts.set(fact.key, fact);
          return true;
        });
        return { ...path, facts: deduped };
      })
      .filter((path) => path.facts.length > 0);
    if (paths.length === 0) {
      unresolved.push({
        requirementKey: need.requirementKey,
        requirementLabel: need.requirementLabel,
        reason: "No additional fact can resolve this need. A person must interpret or decide it.",
      });
      continue;
    }
    usable.push({ need, paths });
  }
  return { facts, usable, unresolved };
}

/**
 * Exact branch-and-bound while the budget lasts, then a deterministic greedy
 * plan. Both are reported, so a caller can see whether minimality was proven
 * or estimated.
 */
function search(usable: { need: ClarificationNeed; paths: ClarificationPath[] }[], budget: number): SearchResult {
  // Held in an object so TypeScript does not narrow the value to `never` based
  // on the assignment inside the recursive closure.
  const state: { best: { size: number; selected: Set<string>; usedPaths: Map<number, ClarificationPath> } | null } = {
    best: null,
  };
  let nodes = 0;
  let exhausted = false;

  const walk = (covered: Set<number>, selected: Set<string>, usedPaths: Map<number, ClarificationPath>): void => {
    if (exhausted) return;
    nodes += 1;
    if (nodes > budget) {
      exhausted = true;
      return;
    }
    if (covered.size === usable.length) {
      if (!state.best || selected.size < state.best.size) {
        state.best = { size: selected.size, selected: new Set(selected), usedPaths: new Map(usedPaths) };
      }
      return;
    }
    if (state.best && selected.size >= state.best.size) return;

    const index = usable.findIndex((_, position) => !covered.has(position));
    const entry = usable[index];
    if (!entry) return;
    const options = [...entry.paths].sort((left, right) => {
      const leftNew = left.facts.filter((fact) => !selected.has(fact.key)).length;
      const rightNew = right.facts.filter((fact) => !selected.has(fact.key)).length;
      return leftNew - rightNew || left.facts.length - right.facts.length;
    });
    for (const path of options) {
      const added = path.facts.filter((fact) => !selected.has(fact.key));
      for (const fact of added) selected.add(fact.key);
      covered.add(index);
      usedPaths.set(index, path);
      walk(covered, selected, usedPaths);
      usedPaths.delete(index);
      covered.delete(index);
      for (const fact of added) selected.delete(fact.key);
      if (exhausted) return;
    }
  };

  walk(new Set(), new Set(), new Map());
  if (state.best && !exhausted) {
    return { selected: state.best.selected, usedPaths: state.best.usedPaths, exact: true };
  }

  // Deterministic fallback: cover the first open need with its cheapest new
  // path, then repeat. It is still a valid cover; it is only not proven minimal.
  const covered = new Set<number>();
  const selected = new Set<string>();
  const usedPaths = new Map<number, ClarificationPath>();
  while (covered.size < usable.length) {
    const index = usable.findIndex((_, position) => !covered.has(position));
    const entry = usable[index];
    if (!entry) break;
    const path = [...entry.paths].sort((left, right) => {
      const leftNew = left.facts.filter((fact) => !selected.has(fact.key)).length;
      const rightNew = right.facts.filter((fact) => !selected.has(fact.key)).length;
      return leftNew - rightNew || left.facts.length - right.facts.length;
    })[0] as ClarificationPath;
    for (const fact of path.facts) selected.add(fact.key);
    covered.add(index);
    usedPaths.set(index, path);
  }
  return { selected, usedPaths, exact: false };
}

function buildGroups(
  usable: { need: ClarificationNeed; paths: ClarificationPath[] }[],
  facts: Map<string, ClarificationFact>,
  usedPaths: Map<number, ClarificationPath>,
): ClarificationGroup[] {
  // Union-find over "fact:<key>" and "need:<index>" so requirements that share a
  // fact appear in one request instead of several.
  const parent = new Map<string, string>();
  const find = (entry: string): string => {
    const current = parent.get(entry) ?? entry;
    if (current === entry) return entry;
    const root = find(current);
    parent.set(entry, root);
    return root;
  };
  const union = (left: string, right: string): void => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent.set(rightRoot, leftRoot);
  };

  usable.forEach((entry, index) => {
    const path = usedPaths.get(index);
    if (!path) return;
    const needId = `need:${index}`;
    find(needId);
    for (const fact of path.facts) {
      const factId = `fact:${fact.key}`;
      find(factId);
      union(needId, factId);
      parent.set(`label:${fact.key}`, JSON.stringify(facts.get(fact.key) ?? fact));
    }
  });

  const groups = new Map<string, { factKeys: Set<string>; needs: Set<number>; sources: Set<"applicant" | "staff"> }>();
  usable.forEach((entry, index) => {
    const path = usedPaths.get(index);
    if (!path) return;
    const root = find(`need:${index}`);
    const group = groups.get(root) ?? { factKeys: new Set<string>(), needs: new Set<number>(), sources: new Set() };
    for (const fact of path.facts) group.factKeys.add(fact.key);
    group.needs.add(index);
    group.sources.add(entry.need.source);
    groups.set(root, group);
  });

  return [...groups.values()]
    .map((group) => {
      const groupFacts = [...group.factKeys]
        .map((key) => facts.get(key))
        .filter((fact): fact is ClarificationFact => Boolean(fact))
        .sort((left, right) => left.label.localeCompare(right.label));
      const requirements = [...group.needs]
        .map((index) => usable[index]?.need)
        .filter((need): need is ClarificationNeed => Boolean(need))
        .map((need) => ({ key: need.requirementKey, label: need.requirementLabel }))
        .sort((left, right) => left.label.localeCompare(right.label));
      const audience: ClarificationGroup["audience"] =
        group.sources.size > 1 ? "mixed" : group.sources.has("staff") ? "staff" : "applicant";
      const verb = audience === "staff" ? "Confirm or verify" : audience === "mixed" ? "Provide or confirm" : "Provide";
      const items = groupFacts.map((fact) => fact.question ?? fact.label);
      return {
        audience,
        facts: groupFacts,
        requirements,
        message: `${verb} ${items.length === 1 ? items[0] : `${items.slice(0, -1).join("; ")} and ${items[items.length - 1]}`}. This resolves ${requirements.length} check${requirements.length === 1 ? "" : "s"}.`,
      };
    })
    .sort((left, right) => (left.facts[0]?.key ?? "").localeCompare(right.facts[0]?.key ?? ""));
}

export function planClarification(needs: ClarificationNeed[], options: { budget?: number } = {}): ClarificationPlan {
  const { facts, usable, unresolved } = normalise(needs);
  if (usable.length === 0) {
    return {
      groups: [],
      unresolved,
      selectedFactKeys: [],
      naiveRequestCount: 0,
      requestCount: 0,
      factCount: 0,
      sharedFactKeys: [],
      exact: true,
      notes: ["No additional fact can resolve the open checks."],
    };
  }

  const result = search(usable, options.budget ?? 50_000);
  const groups = buildGroups(usable, facts, result.usedPaths);
  const factCounts = new Map<string, Set<number>>();
  usable.forEach((entry, index) => {
    const keys = new Set(entry.paths.flatMap((path) => path.facts.map((fact) => fact.key)));
    for (const key of keys) {
      const seen = factCounts.get(key) ?? new Set<number>();
      seen.add(index);
      factCounts.set(key, seen);
    }
  });
  const sharedFactKeys = [...factCounts.entries()]
    .filter(([, needsForFact]) => needsForFact.size > 1)
    .map(([key]) => key)
    .sort();

  return {
    groups,
    unresolved,
    selectedFactKeys: [...result.selected].sort(),
    naiveRequestCount: usable.length,
    requestCount: groups.length,
    factCount: result.selected.size,
    sharedFactKeys,
    exact: result.exact,
    notes: [
      result.exact
        ? "The plan is a minimum-size fact set for the stated resolution paths."
        : "The search budget was reached; the plan is a valid cover but minimality was not proven.",
      "Staff must approve any official request. The plan does not contact an applicant.",
    ],
  };
}
