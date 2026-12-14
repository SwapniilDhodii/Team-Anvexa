import {
  DEADLINE_UNCLEAR_DATE_FLAGS,
  DEFAULT_DECISION_FALLBACK_RISK,
  HEAVY_WORK_FEATURE_MATCH_TERMS,
  RISK_REASONS,
  RISK_SORT_WEIGHT,
  STYLE_ESCALATION_FLAGS
} from "../data/riskRules";
import type { Item, ItemRisk, RiskLevel, RiskReason } from "./types";

function pushUniqueReason(list: RiskReason[], reason: RiskReason): void {
  if (!list.some((existing) => existing.code === reason.code)) {
    list.push(reason);
  }
}

function isHeavyFeatureItem(item: Item): boolean {
  if (item.decision !== "FEATURES") {
    return false;
  }
  const haystack = `${item.title} ${item.quote ?? ""}`.toLowerCase();
  return HEAVY_WORK_FEATURE_MATCH_TERMS.some((term) => haystack.includes(term));
}

function escalateLevel(current: RiskLevel, candidate: RiskLevel): RiskLevel {
  return RISK_SORT_WEIGHT[candidate] < RISK_SORT_WEIGHT[current] ? candidate : current;
}

/**
 * Computes deterministic, rule-based Guess-Risk (level + plain reasons) for one Item (Section 5A).
 * Confirmed items always return risk: null unless they somehow carry a contradiction flag.
 * User overrides (setByUser: true) on non-Confirmed items are preserved untouched.
 */
export function evaluateItemRisk(item: Item): ItemRisk | null {
  const hasContradiction = item.flags.some((f) => f.type === "contradiction");

  if (item.label === "confirmed" && !hasContradiction) {
    return null;
  }

  if (item.risk?.setByUser) {
    return item.risk;
  }

  const reasons: RiskReason[] = [];
  let level: RiskLevel = "low";

  if (hasContradiction) {
    level = escalateLevel(level, "high");
    pushUniqueReason(reasons, RISK_REASONS.CONTRADICTION);
  }

  if (item.decision === "DELIVERABLE") {
    level = escalateLevel(level, "high");
    pushUniqueReason(reasons, RISK_REASONS.UNRESOLVED_DELIVERABLE);
  } else if (item.decision === "BUDGET") {
    level = escalateLevel(level, "high");
    pushUniqueReason(reasons, RISK_REASONS.UNRESOLVED_BUDGET);
  } else if (item.decision === "DEADLINE") {
    const hasUnclearDate = item.flags.some((f) =>
      DEADLINE_UNCLEAR_DATE_FLAGS.includes(f.type)
    );
    if (hasUnclearDate) {
      level = escalateLevel(level, "high");
      pushUniqueReason(reasons, RISK_REASONS.UNCLEAR_DEADLINE_DATE);
    } else {
      level = escalateLevel(level, "medium");
      pushUniqueReason(reasons, RISK_REASONS.MISSING_DEADLINE);
    }
  } else if (item.decision === "FEATURES") {
    if (isHeavyFeatureItem(item)) {
      level = escalateLevel(level, "high");
      pushUniqueReason(reasons, RISK_REASONS.HEAVY_FEATURE);
    } else if (item.flags.some((f) => f.type === "conditional")) {
      level = escalateLevel(level, "medium");
      pushUniqueReason(reasons, RISK_REASONS.CONDITIONAL_FEATURE);
    } else {
      level = escalateLevel(level, "medium");
      pushUniqueReason(reasons, RISK_REASONS.UNRESOLVED_FEATURE);
    }
  } else if (item.decision === "STYLE") {
    const hasStyleEscalation = item.flags.some((f) =>
      STYLE_ESCALATION_FLAGS.includes(f.type)
    );
    if (hasStyleEscalation) {
      level = escalateLevel(level, "medium");
      pushUniqueReason(reasons, RISK_REASONS.ESCALATED_STYLE);
    } else {
      pushUniqueReason(reasons, RISK_REASONS.VAGUE_STYLE);
    }
  } else {
    const fallback = DEFAULT_DECISION_FALLBACK_RISK[item.decision];
    level = escalateLevel(level, fallback.level);
    pushUniqueReason(reasons, RISK_REASONS[fallback.reasonKey]);
  }

  return {
    level,
    reasons,
    setByUser: false
  };
}

/**
 * Applies deterministic Guess-Risk evaluation across all items.
 */
export function applyRiskRanking(items: Item[]): Item[] {
  return items.map((item) => ({
    ...item,
    risk: evaluateItemRisk(item)
  }));
}

/**
 * Overrides the Guess-Risk level for one non-Confirmed item (setByUser: true),
 * preserving existing rule explanations alongside the override note.
 */
export function overrideItemRisk(
  items: Item[],
  itemId: string,
  nextLevel: RiskLevel
): Item[] {
  return items.map((item) => {
    if (item.id !== itemId) {
      return item;
    }
    if (item.label === "confirmed") {
      return { ...item, risk: null };
    }
    const baseReasons = item.risk?.reasons ?? evaluateItemRisk(item)?.reasons ?? [];
    const reasons: RiskReason[] = [...baseReasons];
    pushUniqueReason(reasons, RISK_REASONS.USER_OVERRIDE);
    return {
      ...item,
      risk: {
        level: nextLevel,
        reasons,
        setByUser: true
      }
    };
  });
}

/**
 * Compares two risk levels for sorting (High before Medium before Low).
 */
export function compareRiskLevels(a: RiskLevel | null, b: RiskLevel | null): number {
  const rankA = a ? RISK_SORT_WEIGHT[a] : RISK_SORT_WEIGHT.low;
  const rankB = b ? RISK_SORT_WEIGHT[b] : RISK_SORT_WEIGHT.low;
  return rankA - rankB;
}
