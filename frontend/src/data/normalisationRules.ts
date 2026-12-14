// STARTER LIST - team must review before use.
// Rule-as-data synonym tables, replacement cues, and neutral labels for normalisation
// and Change Check (Section 5C). Never include cost, price, time, readiness, or scope-creep wording.

import type { ChangeFindingKind } from "../engine/types";

export const CHANGE_FINDING_KIND_LABELS: Record<ChangeFindingKind, string> = {
  new: "New",
  conflicts: "Conflicts",
  modifies: "Modifies",
  repeats: "Repeats",
  unclear: "Unclear"
};

export const CURRENCY_CANONICAL_CODES: Record<string, string> = {
  "$": "usd",
  usd: "usd",
  dollar: "usd",
  dollars: "usd",
  "₹": "inr",
  inr: "inr",
  rs: "inr",
  rupee: "inr",
  rupees: "inr",
  "£": "gbp",
  gbp: "gbp",
  pound: "gbp",
  pounds: "gbp",
  "€": "eur",
  eur: "eur",
  euro: "eur",
  euros: "eur"
};

export const BUDGET_MULTIPLIERS: Record<string, number> = {
  k: 1000,
  lakh: 100000,
  lakhs: 100000,
  crore: 10000000,
  crores: 10000000
};

export const DELIVERABLE_SYNONYMS: Record<string, string> = {
  "web site": "website",
  "ecommerce site": "e-commerce site",
  "online shop": "e-commerce site"
};

export interface SynonymGroup {
  canonical: string;
  terms: readonly string[];
}

export const CONTENT_SYNONYM_GROUPS: readonly SynonymGroup[] = [
  {
    canonical: "client",
    terms: ["client", "we will", "we'll", "i will", "i'll", "owner", "by client", "supplied by client"]
  },
  {
    canonical: "developer",
    terms: ["developer", "you will", "you'll", "freelancer", "agency", "by developer"]
  },
  {
    canonical: "shared",
    terms: ["both", "shared", "together", "joint"]
  }
];

export const DONE_SYNONYM_GROUPS: readonly SynonymGroup[] = [
  {
    canonical: "signoff",
    terms: ["sign-off", "sign off", "client sign-off", "client sign off", "client approval", "approval", "approved"]
  },
  {
    canonical: "acceptance_criteria",
    terms: ["acceptance criteria"]
  }
];

/**
 * Replacement cue phrases checked for `modifies` findings (Section 5C).
 */
export const REPLACEMENT_CUES: readonly string[] = [
  "instead of",
  "rather than",
  "replace",
  "change",
  "switch from",
  "swap"
];
