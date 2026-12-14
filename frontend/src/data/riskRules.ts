// STARTER LIST - team must review before use.
// Pure data tables and plain-language explanations for Guess-Risk ranking (Section 5A).
// Keep free of UI or network imports. Never include numeric scores or percentages.

import { FEATURE_TERMS } from "./featureTerms";
import type { DecisionId, FlagType, RiskLevel, RiskReason } from "../engine/types";

export const GUESS_RISK_HELP_TEXT =
  "Guess risk: how much could go wrong if you assumed this instead of asking. This is a rule-based suggestion, not a prediction. You can change it.";

export const RISK_LABELS: Record<RiskLevel, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk"
};

// Internal sort order only (High -> Medium -> Low); never surfaced as a numeric score.
export const RISK_SORT_WEIGHT: Record<RiskLevel, number> = {
  high: 0,
  medium: 1,
  low: 2
};

export const HEAVY_WORK_FEATURE_KEYS: readonly string[] = [
  "payment",
  "booking",
  "admin panel",
  "multilingual",
  "login"
];

export const HEAVY_WORK_FEATURE_MATCH_TERMS: string[] = Array.from(
  new Set(
    FEATURE_TERMS.filter((entry) => HEAVY_WORK_FEATURE_KEYS.includes(entry.key)).flatMap(
      (entry) => [entry.key, entry.title, ...entry.aliases].map((t) => t.toLowerCase())
    )
  )
);

export const DEADLINE_UNCLEAR_DATE_FLAGS: readonly FlagType[] = [
  "relative_date",
  "ambiguous_date",
  "vague",
  "approximate"
];

export const STYLE_ESCALATION_FLAGS: readonly FlagType[] = [
  "conditional",
  "contrast",
  "negation",
  "pronoun"
];

export const RISK_REASONS: Record<string, RiskReason> = {
  CONTRADICTION: {
    code: "CONTRADICTION",
    text: "The client made conflicting statements here, so assuming either option risks rework."
  },
  UNRESOLVED_DELIVERABLE: {
    code: "UNRESOLVED_DELIVERABLE",
    text: "The main deliverable is unclear, so the entire project scope could be wrong."
  },
  UNRESOLVED_BUDGET: {
    code: "UNRESOLVED_BUDGET",
    text: "The budget is not agreed, so scope and pricing expectations could conflict."
  },
  UNCLEAR_DEADLINE_DATE: {
    code: "UNCLEAR_DEADLINE_DATE",
    text: "The launch date is unclear, so planning and pricing could be wrong."
  },
  MISSING_DEADLINE: {
    code: "MISSING_DEADLINE",
    text: "No target launch date is confirmed, so schedule expectations remain open."
  },
  HEAVY_FEATURE: {
    code: "HEAVY_FEATURE",
    text: "This feature involves heavy account, booking, payment, admin, or language logic, so guessing how it works risks major rework."
  },
  CONDITIONAL_FEATURE: {
    code: "CONDITIONAL_FEATURE",
    text: "This feature was stated conditionally, so building it unconfirmed could add unwanted work."
  },
  UNRESOLVED_FEATURE: {
    code: "UNRESOLVED_FEATURE",
    text: "Requested features are not settled yet, so effort assumptions could miss expectations."
  },
  UNRESOLVED_PAGES: {
    code: "UNRESOLVED_PAGES",
    text: "The page count and site structure are unclear, which affects layout and content planning."
  },
  UNRESOLVED_CONTENT: {
    code: "UNRESOLVED_CONTENT",
    text: "Who supplies text and images is not settled, which often delays launch."
  },
  UNRESOLVED_DONE: {
    code: "UNRESOLVED_DONE",
    text: "Acceptance criteria are not stated, so finishing the project could be disputed later."
  },
  ESCALATED_STYLE: {
    code: "ESCALATED_STYLE",
    text: "Visual style wording includes qualifying or conflicting terms that need clarification."
  },
  VAGUE_STYLE: {
    code: "VAGUE_STYLE",
    text: "Visual style words are subjective and are safer to clarify with example sites after core scope is settled."
  },
  UNRESOLVED_REVISIONS: {
    code: "UNRESOLVED_REVISIONS",
    text: "Revision rounds are unconfirmed, which can be settled after main deliverables are agreed."
  },
  USER_OVERRIDE: {
    code: "USER_OVERRIDE",
    text: "Risk level set by you."
  }
};

export const DEFAULT_DECISION_FALLBACK_RISK: Record<
  DecisionId,
  { level: RiskLevel; reasonKey: keyof typeof RISK_REASONS }
> = {
  DELIVERABLE: { level: "high", reasonKey: "UNRESOLVED_DELIVERABLE" },
  BUDGET: { level: "high", reasonKey: "UNRESOLVED_BUDGET" },
  DEADLINE: { level: "medium", reasonKey: "MISSING_DEADLINE" },
  FEATURES: { level: "medium", reasonKey: "UNRESOLVED_FEATURE" },
  PAGES: { level: "medium", reasonKey: "UNRESOLVED_PAGES" },
  CONTENT: { level: "medium", reasonKey: "UNRESOLVED_CONTENT" },
  DONE: { level: "medium", reasonKey: "UNRESOLVED_DONE" },
  STYLE: { level: "low", reasonKey: "VAGUE_STYLE" },
  REVISIONS: { level: "low", reasonKey: "UNRESOLVED_REVISIONS" }
};
