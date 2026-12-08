/**
 * Safe regulatory expression language.
 *
 * Rules derived from regulation must be executable without evaluating
 * arbitrary code. This module is a small, total interpreter:
 *
 *  - the only values are numbers, strings, booleans, fact references, and
 *    literal lists;
 *  - the only operators are comparison, boolean composition, and membership;
 *  - a fact reference must look like `namespace.name`, so a bare identifier can
 *    never resolve to a host global;
 *  - there is no property access, function call, assignment, or string
 *    interpolation;
 *  - size, depth, and token counts are bounded before evaluation.
 *
 * Evaluation is three-valued. A missing or unparseable fact produces
 * `unknown`, never `false`. That distinction is the difference between "we
 * checked and it is fine" and "we could not check", which matters legally.
 */

export type ComparisonOperator = "==" | "!=" | ">" | ">=" | "<" | "<=" | "in" | "not in";

export type ExpressionNode =
  | { kind: "number"; value: number; unit: string | null }
  | { kind: "string"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "fact"; path: string }
  | { kind: "list"; items: ExpressionNode[] }
  | { kind: "not"; operand: ExpressionNode }
  | { kind: "binary"; operator: "and" | "or"; left: ExpressionNode; right: ExpressionNode }
  | { kind: "compare"; operator: ComparisonOperator; left: ExpressionNode; right: ExpressionNode };

export type ExpressionErrorCode =
  | "syntax"
  | "limit"
  | "invalid_fact"
  | "unsupported"
  | "missing_fact"
  | "type";

export class ExpressionError extends Error {
  readonly code: ExpressionErrorCode;
  readonly position: number;

  constructor(code: ExpressionErrorCode, message: string, position = 0) {
    super(message);
    this.name = "ExpressionError";
    this.code = code;
    this.position = position;
  }
}

export const EXPRESSION_LIMITS = {
  sourceLength: 4000,
  tokens: 512,
  depth: 24,
  listItems: 64,
} as const;

const UNIT_ALIASES: Record<string, string> = {
  ft: "ft",
  foot: "ft",
  feet: "ft",
  in: "in",
  inch: "in",
  inches: "in",
  m: "m",
  meter: "m",
  meters: "m",
  cm: "cm",
  sqft: "sqft",
  sf: "sqft",
  m2: "sqm",
  sqm: "sqm",
  acre: "acre",
  acres: "acre",
  "%": "%",
  percent: "%",
  days: "days",
  stories: "stories",
  cents: "cents",
};

type Token =
  | { type: "number"; value: number; position: number }
  | { type: "string"; value: string; position: number }
  | { type: "ident"; value: string; position: number }
  | { type: "symbol"; value: "==" | "!=" | ">=" | "<=" | ">" | "<" | "(" | ")" | "[" | "]" | ","; position: number };

const FACT_PATH = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

function isUnit(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(UNIT_ALIASES, value.replace(/\.$/, "").toLowerCase());
}

function normaliseUnit(value: string): string {
  const key = value.replace(/\.$/, "").toLowerCase();
  return UNIT_ALIASES[key] ?? key;
}

function tokenize(source: string): Token[] {
  if (source.length > EXPRESSION_LIMITS.sourceLength) {
    throw new ExpressionError(
      "limit",
      `Expression is ${source.length} characters; the limit is ${EXPRESSION_LIMITS.sourceLength}.`,
    );
  }
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index] ?? "";
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (tokens.length >= EXPRESSION_LIMITS.tokens) {
      throw new ExpressionError("limit", `Expression exceeds ${EXPRESSION_LIMITS.tokens} tokens.`, index);
    }
    const two = source.slice(index, index + 2);
    if (two === "==" || two === "!=" || two === ">=" || two === "<=") {
      tokens.push({ type: "symbol", value: two, position: index });
      index += 2;
      continue;
    }
    if (char === ">" || char === "<") {
      tokens.push({ type: "symbol", value: char, position: index });
      index += 1;
      continue;
    }
    if ("()[],".includes(char)) {
      tokens.push({ type: "symbol", value: char as "(" | ")" | "[" | "]" | ",", position: index });
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      const quote = char;
      const start = index;
      index += 1;
      let value = "";
      while (index < source.length && source[index] !== quote) {
        if (source[index] === "\n") {
          throw new ExpressionError("syntax", "String literals cannot span lines.", index);
        }
        value += source[index];
        index += 1;
      }
      if (index >= source.length) {
        throw new ExpressionError("syntax", "Unterminated string literal.", start);
      }
      index += 1;
      tokens.push({ type: "string", value, position: start });
      continue;
    }
    if (/[0-9]/.test(char) || (char === "-" && /[0-9]/.test(source[index + 1] ?? ""))) {
      const match = source.slice(index).match(/^-?\d+(?:\.\d+)?/);
      if (!match) throw new ExpressionError("syntax", "Malformed number.", index);
      tokens.push({ type: "number", value: Number(match[0]), position: index });
      index += match[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const match = source.slice(index).match(/^[A-Za-z_][A-Za-z0-9_.]*/);
      if (!match) throw new ExpressionError("syntax", "Malformed identifier.", index);
      tokens.push({ type: "ident", value: match[0], position: index });
      index += match[0].length;
      continue;
    }
    throw new ExpressionError("syntax", `Unexpected character "${char}".`, index);
  }
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;
  private depth = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.index];
  }

  private next(): Token | undefined {
    const token = this.tokens[this.index];
    this.index += 1;
    return token;
  }

  private expectSymbol(value: "(" | ")" | "[" | "]" | ","): Token {
    const token = this.next();
    if (!token || token.type !== "symbol" || token.value !== value) {
      throw new ExpressionError(
        "syntax",
        `Expected "${value}".`,
        token?.position ?? this.tokens[this.tokens.length - 1]?.position ?? 0,
      );
    }
    return token;
  }

  private enter(): void {
    this.depth += 1;
    if (this.depth > EXPRESSION_LIMITS.depth) {
      throw new ExpressionError("limit", `Expression nesting exceeds ${EXPRESSION_LIMITS.depth} levels.`);
    }
  }

  private leave(): void {
    this.depth -= 1;
  }

  parse(): ExpressionNode {
    if (this.tokens.length === 0) throw new ExpressionError("syntax", "Expression is empty.");
    const node = this.parseOr();
    if (this.peek()) {
      throw new ExpressionError("syntax", "Unexpected trailing input.", this.peek()?.position ?? 0);
    }
    return node;
  }

  private parseOr(): ExpressionNode {
    this.enter();
    let left = this.parseAnd();
    while (this.peek()?.type === "ident" && (this.peek() as { value: string }).value.toLowerCase() === "or") {
      this.next();
      const right = this.parseAnd();
      left = { kind: "binary", operator: "or", left, right };
    }
    this.leave();
    return left;
  }

  private parseAnd(): ExpressionNode {
    this.enter();
    let left = this.parseNot();
    while (this.peek()?.type === "ident" && (this.peek() as { value: string }).value.toLowerCase() === "and") {
      this.next();
      const right = this.parseNot();
      left = { kind: "binary", operator: "and", left, right };
    }
    this.leave();
    return left;
  }

  private parseNot(): ExpressionNode {
    const token = this.peek();
    if (token?.type === "ident" && token.value.toLowerCase() === "not") {
      this.next();
      this.enter();
      const operand = this.parseNot();
      this.leave();
      return { kind: "not", operand };
    }
    return this.parseComparison();
  }

  private compareOperator(): ComparisonOperator | null {
    const token = this.peek();
    if (!token) return null;
    if (token.type === "symbol" && ["==", "!=", ">=", "<=", ">", "<"].includes(token.value)) {
      return token.value as ComparisonOperator;
    }
    if (token.type === "ident" && token.value.toLowerCase() === "in") return "in";
    if (
      token.type === "ident" &&
      token.value.toLowerCase() === "not" &&
      this.tokens[this.index + 1]?.type === "ident" &&
      (this.tokens[this.index + 1] as { value: string }).value.toLowerCase() === "in"
    ) {
      return "not in";
    }
    return null;
  }

  private parseComparison(): ExpressionNode {
    this.enter();
    const left = this.parsePrimary();
    const operator = this.compareOperator();
    if (!operator) {
      this.leave();
      return left;
    }
    if (operator === "not in") this.next();
    this.next();
    const right = this.parsePrimary();
    if (operator === "in" || operator === "not in") {
      if (right.kind !== "list") {
        throw new ExpressionError("type", `"${operator}" requires a bracketed list on the right-hand side.`);
      }
    }
    if (this.compareOperator()) {
      throw new ExpressionError("syntax", "Chained comparisons are not supported; use parentheses with and/or.");
    }
    this.leave();
    return { kind: "compare", operator, left, right };
  }

  private parsePrimary(): ExpressionNode {
    const token = this.next();
    if (!token) throw new ExpressionError("syntax", "Unexpected end of expression.");
    if (token.type === "number") {
      const following = this.peek();
      if (following?.type === "ident" && isUnit(following.value)) {
        this.next();
        return { kind: "number", value: token.value, unit: normaliseUnit(following.value) };
      }
      return { kind: "number", value: token.value, unit: null };
    }
    if (token.type === "string") return { kind: "string", value: token.value };
    if (token.type === "symbol" && token.value === "(") {
      const inner = this.parseOr();
      this.expectSymbol(")");
      return inner;
    }
    if (token.type === "symbol" && token.value === "[") {
      const items: ExpressionNode[] = [];
      if (this.peek()?.type === "symbol" && (this.peek() as { value: string }).value === "]") {
        this.next();
        return { kind: "list", items };
      }
      while (true) {
        if (items.length >= EXPRESSION_LIMITS.listItems) {
          throw new ExpressionError("limit", `Lists are limited to ${EXPRESSION_LIMITS.listItems} items.`);
        }
        const item = this.parsePrimary();
        if (item.kind === "fact" || item.kind === "list") {
          throw new ExpressionError("syntax", "Lists may contain only literal values.");
        }
        items.push(item);
        const separator = this.next();
        if (separator?.type === "symbol" && separator.value === "]") break;
        if (separator?.type !== "symbol" || separator.value !== ",") {
          throw new ExpressionError("syntax", "Expected \",\" or \"]\" in list.", separator?.position ?? 0);
        }
      }
      return { kind: "list", items };
    }
    if (token.type === "ident") {
      const lower = token.value.toLowerCase();
      if (lower === "true") return { kind: "boolean", value: true };
      if (lower === "false") return { kind: "boolean", value: false };
      if (lower === "and" || lower === "or" || lower === "in") {
        throw new ExpressionError("syntax", `Unexpected keyword "${token.value}".`, token.position);
      }
      if (!FACT_PATH.test(token.value)) {
        throw new ExpressionError(
          "invalid_fact",
          `"${token.value}" is not a valid fact reference (expected namespace.name).`,
          token.position,
        );
      }
      return { kind: "fact", path: token.value };
    }
    throw new ExpressionError("syntax", "Unexpected token.", token.position);
  }
}

export function parseExpression(source: string): ExpressionNode {
  return new Parser(tokenize(source)).parse();
}

/** Every fact path referenced by an expression, sorted and de-duplicated. */
export function collectFacts(node: ExpressionNode): string[] {
  const facts = new Set<string>();
  const walk = (entry: ExpressionNode): void => {
    switch (entry.kind) {
      case "fact":
        facts.add(entry.path);
        break;
      case "list":
        entry.items.forEach(walk);
        break;
      case "not":
        walk(entry.operand);
        break;
      case "binary":
        walk(entry.left);
        walk(entry.right);
        break;
      case "compare":
        walk(entry.left);
        walk(entry.right);
        break;
      default:
        break;
    }
  };
  walk(node);
  return [...facts].sort();
}

export type ExpressionValue =
  | { type: "number"; value: number; unit: string | null }
  | { type: "string"; value: string }
  | { type: "boolean"; value: boolean }
  | { type: "list"; items: ExpressionValue[] };

export interface FactLookup {
  value: string | number | boolean | null | undefined;
  unit?: string;
}

function toValue(fact: FactLookup): ExpressionValue {
  if (fact.value === null || fact.value === undefined || fact.value === "") {
    throw new ExpressionError("missing_fact", "Fact has no value.");
  }
  if (typeof fact.value === "boolean") return { type: "boolean", value: fact.value };
  if (typeof fact.value === "number") {
    return { type: "number", value: fact.value, unit: fact.unit ? normaliseUnit(fact.unit) : null };
  }
  const asNumber = Number(fact.value);
  if (fact.unit && Number.isFinite(asNumber) && fact.value.trim() !== "") {
    return { type: "number", value: asNumber, unit: normaliseUnit(fact.unit) };
  }
  return { type: "string", value: fact.value };
}

function evaluateValue(node: ExpressionNode, facts: Record<string, FactLookup>): ExpressionValue {
  switch (node.kind) {
    case "number":
      return { type: "number", value: node.value, unit: node.unit };
    case "string":
      return { type: "string", value: node.value };
    case "boolean":
      return { type: "boolean", value: node.value };
    case "list":
      return { type: "list", items: node.items.map((item) => evaluateValue(item, facts)) };
    case "fact": {
      const fact = facts[node.path];
      if (!fact) throw new ExpressionError("missing_fact", `Fact "${node.path}" is not available.`);
      try {
        return toValue(fact);
      } catch {
        throw new ExpressionError("missing_fact", `Fact "${node.path}" has no value.`);
      }
    }
    case "not": {
      const operand = evaluateValue(node.operand, facts);
      if (operand.type !== "boolean") throw new ExpressionError("type", "\"not\" requires a boolean.");
      return { type: "boolean", value: !operand.value };
    }
    case "binary": {
      const left = evaluateValue(node.left, facts);
      const right = evaluateValue(node.right, facts);
      if (left.type !== "boolean" || right.type !== "boolean") {
        throw new ExpressionError("type", `"${node.operator}" requires boolean operands.`);
      }
      return { type: "boolean", value: node.operator === "and" ? left.value && right.value : left.value || right.value };
    }
    case "compare":
      return { type: "boolean", value: compareValues(node.operator, node.left, node.right, facts) };
  }
}

function comparableUnits(left: string | null, right: string | null): boolean {
  return left === null || right === null || left === right;
}

function compareValues(
  operator: ComparisonOperator,
  leftNode: ExpressionNode,
  rightNode: ExpressionNode,
  facts: Record<string, FactLookup>,
): boolean {
  const left = evaluateValue(leftNode, facts);
  const right = evaluateValue(rightNode, facts);

  if (operator === "in" || operator === "not in") {
    if (right.type !== "list") throw new ExpressionError("type", "Membership requires a list.");
    const matched = right.items.some((item) => equalValues(left, item));
    return operator === "in" ? matched : !matched;
  }

  if (operator === "==" || operator === "!=") {
    const equal = equalValues(left, right);
    return operator === "==" ? equal : !equal;
  }

  if (left.type !== "number" || right.type !== "number") {
    throw new ExpressionError("type", `"${operator}" requires numeric operands.`);
  }
  if (!comparableUnits(left.unit, right.unit)) {
    throw new ExpressionError(
      "type",
      `Cannot compare ${left.unit} with ${right.unit}; units must match or one side must be unitless.`,
    );
  }
  switch (operator) {
    case ">":
      return left.value > right.value;
    case ">=":
      return left.value >= right.value;
    case "<":
      return left.value < right.value;
    case "<=":
      return left.value <= right.value;
    default:
      throw new ExpressionError("unsupported", `Unsupported operator "${operator}".`);
  }
}

function equalValues(left: ExpressionValue, right: ExpressionValue): boolean {
  if (left.type !== right.type) return false;
  if (left.type === "number" && right.type === "number") {
    if (!comparableUnits(left.unit, right.unit)) {
      throw new ExpressionError("type", `Cannot compare ${left.unit} with ${right.unit}.`);
    }
    return Math.abs(left.value - right.value) < 1e-9;
  }
  if (left.type === "string" && right.type === "string") {
    return left.value.trim().toLowerCase() === right.value.trim().toLowerCase();
  }
  if (left.type === "boolean" && right.type === "boolean") return left.value === right.value;
  if (left.type === "list" && right.type === "list") {
    return (
      left.items.length === right.items.length &&
      left.items.every((item, index) => {
        const other = right.items[index];
        return other ? equalValues(item, other) : false;
      })
    );
  }
  return false;
}

export type GuardState = "met" | "unmet" | "unknown";

export interface GuardResult {
  state: GuardState;
  value: boolean | null;
  reason: string;
  missingFacts: string[];
  factsUsed: string[];
}

interface PartialResult {
  value: boolean | null;
  missing: Set<string>;
  reason: string | null;
}

function guardBoolean(node: ExpressionNode, facts: Record<string, FactLookup>): PartialResult {
  if (node.kind === "binary") {
    const left = guardBoolean(node.left, facts);
    const right = guardBoolean(node.right, facts);
    const missing = new Set([...left.missing, ...right.missing]);
    if (node.operator === "and") {
      if (left.value === false || right.value === false) return { value: false, missing, reason: null };
      if (left.value === null || right.value === null) {
        return { value: null, missing, reason: left.reason ?? right.reason ?? "A condition could not be resolved." };
      }
      return { value: true, missing, reason: null };
    }
    if (left.value === true || right.value === true) return { value: true, missing, reason: null };
    if (left.value === null || right.value === null) {
      return { value: null, missing, reason: left.reason ?? right.reason ?? "A condition could not be resolved." };
    }
    return { value: false, missing, reason: null };
  }

  if (node.kind === "not") {
    const operand = guardBoolean(node.operand, facts);
    return { value: operand.value === null ? null : !operand.value, missing: operand.missing, reason: operand.reason };
  }

  try {
    const value = evaluateValue(node, facts);
    if (value.type !== "boolean") {
      return { value: null, missing: new Set(), reason: "The condition does not evaluate to true or false." };
    }
    return { value: value.value, missing: new Set(), reason: null };
  } catch (error) {
    if (error instanceof ExpressionError && error.code === "missing_fact") {
      const match = error.message.match(/"([^"]+)"/);
      return { value: null, missing: new Set(match ? [match[1]] : []), reason: error.message };
    }
    if (error instanceof ExpressionError) {
      return { value: null, missing: new Set(), reason: error.message };
    }
    throw error;
  }
}

/**
 * Evaluate a guard with three-valued logic.
 *
 * Unknown is never coerced to false. A caller that treats unknown as a pass, or
 * as a failure, is making a decision this module deliberately refuses to make.
 */
export function evaluateGuard(node: ExpressionNode, facts: Record<string, FactLookup>): GuardResult {
  const result = guardBoolean(node, facts);
  const state: GuardState = result.value === null ? "unknown" : result.value ? "met" : "unmet";
  return {
    state,
    value: result.value,
    reason:
      result.reason ??
      (state === "unknown" ? "The condition could not be resolved." : state === "met" ? "Condition met." : "Condition not met."),
    missingFacts: [...result.missing].sort(),
    factsUsed: collectFacts(node),
  };
}

/** Convenience for callers that already know the expression must resolve. */
export function evaluateExpression(node: ExpressionNode, facts: Record<string, FactLookup>): boolean {
  const value = evaluateValue(node, facts);
  if (value.type !== "boolean") throw new ExpressionError("type", "Expression did not produce a boolean.");
  return value.value;
}
