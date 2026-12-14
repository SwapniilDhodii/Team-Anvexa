import {
  CURRENCY_CODES,
  EXPLICIT_PAGE_NAMES,
  EXPLICIT_STYLE_TERMS,
  MONTH_NAMES,
  NAMED_STYLE_COLOURS,
  NUMBER_WORDS
} from "../data/cueLists";
import { DELIVERABLE_NOUNS } from "../data/deliverableNouns";
import { FEATURE_TERMS } from "../data/featureTerms";
import {
  BUDGET_MULTIPLIERS,
  CONTENT_SYNONYM_GROUPS,
  CURRENCY_CANONICAL_CODES,
  DELIVERABLE_SYNONYMS,
  DONE_SYNONYM_GROUPS
} from "../data/normalisationRules";
import type { DecisionId, Item } from "./types";

export interface NormalisedValue {
  comparable: boolean;
  /** Canonical subgroup key (e.g. "count" vs "names" for PAGES) to prevent unsafe comparisons. */
  kind: string;
  value: string;
  raw: string;
}

export type ItemComparisonOutcome =
  | "same"
  | "different"
  | "exclusion_conflict"
  | "independent"
  | "incomparable";

const NUMBER_WORD_ALT = Object.keys(NUMBER_WORDS).join("|");
const MONTH_ALT = Object.keys(MONTH_NAMES).join("|");

function stripItemSuffixes(raw: string): string {
  return raw
    .replace(/:\s*not\s+(?:required|needed|included)\b/gi, "")
    .replace(/\s*\((?:conflicting|set by you|from client reply|changed after baseline)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseCountNumber(text: string): number | null {
  const digitMatch = text.match(/\b(\d{1,4})\b/);
  if (digitMatch) {
    return Number.parseInt(digitMatch[1], 10);
  }
  const wordMatch = text.match(new RegExp(`\\b(${NUMBER_WORD_ALT})\\b`, "i"));
  if (wordMatch) {
    return NUMBER_WORDS[wordMatch[1].toLowerCase()] ?? null;
  }
  return null;
}

function normaliseCurrencyCode(token: string): string {
  const clean = token.toLowerCase().replace(/\./g, "").trim();
  return CURRENCY_CANONICAL_CODES[clean] ?? clean;
}

function normaliseBudget(clean: string, raw: string): NormalisedValue {
  // Ranges or ambiguous comparative budgets should stay incomparable unless identical.
  if (/\d\s*[-–to]+\s*[$₹£€]?\s*\d/i.test(clean)) {
    return { comparable: false, kind: "range", value: clean, raw };
  }

  const codeAlt = CURRENCY_CODES.map((c) => c.replace(".", "\\.")).join("|");
  const multAlt = Object.keys(BUDGET_MULTIPLIERS).join("|");
  const prefixMatch = clean.match(
    new RegExp(`([$₹£€]|\\b(?:${codeAlt}))\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(${multAlt})?\\b`, "i")
  );
  const suffixMatch = clean.match(
    new RegExp(`\\b(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s*(${multAlt})?\\s*(${codeAlt})\\b`, "i")
  );

  let currency = "";
  let numStr = "";
  let multStr = "";

  if (prefixMatch) {
    currency = normaliseCurrencyCode(prefixMatch[1]);
    numStr = prefixMatch[2];
    multStr = prefixMatch[3]?.toLowerCase() ?? "";
  } else if (suffixMatch) {
    currency = normaliseCurrencyCode(suffixMatch[3]);
    numStr = suffixMatch[1];
    multStr = suffixMatch[2]?.toLowerCase() ?? "";
  } else {
    return { comparable: false, kind: "freeform", value: clean, raw };
  }

  const baseNumeric = Number.parseFloat(numStr.replace(/,/g, ""));
  if (!Number.isFinite(baseNumeric)) {
    return { comparable: false, kind: "freeform", value: clean, raw };
  }

  const multiplier = multStr ? (BUDGET_MULTIPLIERS[multStr] ?? 1) : 1;
  const numeric = baseNumeric * multiplier;

  return {
    comparable: true,
    kind: "currency",
    value: `${currency}:${numeric}`,
    raw
  };
}

function normaliseDate(clean: string, raw: string): NormalisedValue {
  const iso = clean.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const m = iso[2].padStart(2, "0");
    const d = iso[3].padStart(2, "0");
    return { comparable: true, kind: "calendar", value: `${iso[1]}-${m}-${d}`, raw };
  }

  const dayMonth = clean.match(
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_ALT})(?:\\s*,?\\s*(\\d{4}))?\\b`, "i")
  );
  if (dayMonth) {
    const day = String(Number.parseInt(dayMonth[1], 10)).padStart(2, "0");
    const monthNum = MONTH_NAMES[dayMonth[2].toLowerCase()];
    const month = String(monthNum).padStart(2, "0");
    const year = dayMonth[3];
    return {
      comparable: true,
      kind: year ? "calendar" : "month_day",
      value: year ? `${year}-${month}-${day}` : `${month}-${day}`,
      raw
    };
  }

  const monthDay = clean.match(
    new RegExp(`\\b(${MONTH_ALT})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`, "i")
  );
  if (monthDay) {
    const monthNum = MONTH_NAMES[monthDay[1].toLowerCase()];
    const month = String(monthNum).padStart(2, "0");
    const day = String(Number.parseInt(monthDay[2], 10)).padStart(2, "0");
    const year = monthDay[3];
    return {
      comparable: true,
      kind: year ? "calendar" : "month_day",
      value: year ? `${year}-${month}-${day}` : `${month}-${day}`,
      raw
    };
  }

  return { comparable: false, kind: "freeform", value: clean, raw };
}

function normaliseDeliverable(clean: string, raw: string): NormalisedValue {
  if (DELIVERABLE_SYNONYMS[clean]) {
    return { comparable: true, kind: "deliverable", value: DELIVERABLE_SYNONYMS[clean], raw };
  }
  const matched = DELIVERABLE_NOUNS.find(
    (d) =>
      d.term.toLowerCase() === clean ||
      d.title.toLowerCase() === clean ||
      clean.includes(d.term.toLowerCase())
  );
  if (matched) {
    const rawKey = matched.title.toLowerCase();
    const key = DELIVERABLE_SYNONYMS[rawKey] ?? rawKey;
    return { comparable: true, kind: "deliverable", value: key, raw };
  }
  return { comparable: false, kind: "freeform", value: clean, raw };
}

function normaliseFeature(clean: string, raw: string): NormalisedValue {
  const matched = FEATURE_TERMS.find(
    (entry) =>
      entry.key.toLowerCase() === clean ||
      entry.title.toLowerCase() === clean ||
      entry.aliases.some((alias) => alias.toLowerCase() === clean || clean.includes(alias.toLowerCase()))
  );
  if (matched) {
    return { comparable: true, kind: "feature", value: matched.key.toLowerCase(), raw };
  }
  // Custom non-lexicon features match exact stripped stems without inventing conflicts across unrelated items.
  return { comparable: true, kind: "feature", value: clean, raw };
}

function normalisePages(clean: string, raw: string): NormalisedValue {
  const count = parseCountNumber(clean);
  if (count !== null && /\bpages?\b/i.test(clean)) {
    return { comparable: true, kind: "count", value: `count:${count}`, raw };
  }

  const matchedNames = EXPLICIT_PAGE_NAMES.filter((pageName) => {
    const escaped = pageName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(clean);
  })
    .map((n) => n.toLowerCase())
    .sort();

  const uniqueNames = Array.from(new Set(matchedNames));
  if (uniqueNames.length > 0) {
    return { comparable: true, kind: "names", value: `names:${uniqueNames.join("|")}`, raw };
  }

  if (count !== null) {
    return { comparable: true, kind: "count", value: `count:${count}`, raw };
  }

  return { comparable: false, kind: "freeform", value: clean, raw };
}

function matchSynonymGroup(
  clean: string,
  groups: readonly { canonical: string; terms: readonly string[] }[]
): string | null {
  for (const group of groups) {
    const sortedTerms = [...group.terms].sort((a, b) => b.length - a.length);
    for (const term of sortedTerms) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(clean)) {
        return group.canonical;
      }
    }
  }
  return null;
}

function normaliseContent(clean: string, raw: string): NormalisedValue {
  const canonical = matchSynonymGroup(clean, CONTENT_SYNONYM_GROUPS);
  if (canonical) {
    return { comparable: true, kind: "actor", value: canonical, raw };
  }
  return { comparable: false, kind: "freeform", value: clean, raw };
}

function normaliseRevisions(clean: string, raw: string): NormalisedValue {
  if (/\b(?:no|without|zero|not included|none)\b/i.test(clean)) {
    return { comparable: true, kind: "count", value: "revisions:0", raw };
  }
  const count = parseCountNumber(clean);
  if (count !== null) {
    return { comparable: true, kind: "count", value: `revisions:${count}`, raw };
  }
  return { comparable: false, kind: "freeform", value: clean, raw };
}

function normaliseStyle(clean: string, raw: string): NormalisedValue {
  const knownTerms = [...EXPLICIT_STYLE_TERMS, ...NAMED_STYLE_COLOURS];
  const matched = knownTerms.filter((t) => new RegExp(`\\b${t}\\b`, "i").test(clean)).sort();
  if (matched.length > 0 && clean.split(/\s+/).length <= 4) {
    return { comparable: true, kind: "style_tokens", value: matched.join("|"), raw };
  }
  // Exact trimmed style phrases can confirm repetition cleanly; differing arbitrary text stays incomparable.
  return { comparable: false, kind: "freeform", value: clean, raw };
}

function normaliseDone(clean: string, raw: string): NormalisedValue {
  const canonical = matchSynonymGroup(clean, DONE_SYNONYM_GROUPS);
  if (canonical) {
    return { comparable: true, kind: "done_rule", value: canonical, raw };
  }
  return { comparable: false, kind: "freeform", value: clean, raw };
}

/**
 * Deterministic per-decision normalisation (Section 5C).
 * Safely marks free-form or ambiguous values as `comparable: false` so comparisons
 * yield "unclear" rather than false conflicts.
 */
export function normaliseDecisionValue(decision: DecisionId, rawValue: string): NormalisedValue {
  const clean = stripItemSuffixes(rawValue);
  if (!clean) {
    return { comparable: false, kind: "empty", value: "", raw: rawValue };
  }

  switch (decision) {
    case "DELIVERABLE":
      return normaliseDeliverable(clean, rawValue);
    case "FEATURES":
      return normaliseFeature(clean, rawValue);
    case "PAGES":
      return normalisePages(clean, rawValue);
    case "BUDGET":
      return normaliseBudget(clean, rawValue);
    case "DEADLINE":
      return normaliseDate(clean, rawValue);
    case "CONTENT":
      return normaliseContent(clean, rawValue);
    case "REVISIONS":
      return normaliseRevisions(clean, rawValue);
    case "STYLE":
      return normaliseStyle(clean, rawValue);
    case "DONE":
      return normaliseDone(clean, rawValue);
  }
}

/**
 * Safely compares two items for the same decision across Reply Merge conflicts
 * and Change Check findings without ever guessing when values cannot be compared.
 */
export function compareDecisionItems(itemA: Item, itemB: Item): ItemComparisonOutcome {
  if (itemA.decision !== itemB.decision) {
    return "independent";
  }

  const normA = normaliseDecisionValue(itemA.decision, itemA.title);
  const normB = normaliseDecisionValue(itemB.decision, itemB.title);

  // Opposite exclusion status on the same feature/deliverable or matching decision target.
  if (itemA.isExclusion !== itemB.isExclusion) {
    if (
      itemA.decision === "FEATURES" ||
      itemA.decision === "DELIVERABLE" ||
      itemA.decision === "REVISIONS"
    ) {
      if (normA.value === normB.value) {
        return "exclusion_conflict";
      }
      return "independent";
    }
    return "exclusion_conflict";
  }

  // Exact normalized string match counts as a repetition even for freeform descriptions.
  if (normA.value.length > 0 && normA.value === normB.value) {
    return "same";
  }

  // Month-day without year vs calendar YYYY-MM-DD sharing same MM-DD cannot be marked conflict safely.
  if (
    itemA.decision === "DEADLINE" &&
    ((normA.kind === "calendar" && normB.kind === "month_day" && normA.value.endsWith(`-${normB.value}`)) ||
      (normB.kind === "calendar" && normA.kind === "month_day" && normB.value.endsWith(`-${normA.value}`)))
  ) {
    return "incomparable";
  }

  // Distinct features (e.g. "Contact form" vs "Blog") can coexist independently.
  if (itemA.decision === "FEATURES") {
    return "independent";
  }

  if (!normA.comparable || !normB.comparable || normA.kind !== normB.kind) {
    return "incomparable";
  }

  return "different";
}
