// STARTER LIST - team must review before use.

import type { DecisionId, FlagType } from "../engine/types";

export type VagueCategory =
  | "style"
  | "time"
  | "cost"
  | "quantity"
  | "approximators"
  | "scope"
  | "quality";

export interface VagueLexiconEntry {
  term: string;
  category: VagueCategory;
  decision: DecisionId;
  flagType: Extract<FlagType, "vague" | "approximate">;
  note: string;
  isHinglish: boolean;
  /** True when the term only counts as an approximator before a number/count. */
  requiresFollowingNumber?: boolean;
}

// DECISION NEEDED: "minimal" is listed as an explicit style reference in §9.4,
// whereas Document 5 §A listed it as vague. Following §9.4, "minimal" is treated
// as explicit in cueLists.ts and omitted from this vague lexicon.
export const VAGUE_LEXICON: VagueLexiconEntry[] = [
  // Style (subjective visual terms)
  {
    term: "good looking",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective visual term: no concrete style direction given.",
    isHinglish: false
  },
  {
    term: "good-looking",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective visual term: no concrete style direction given.",
    isHinglish: false
  },
  {
    term: "user-friendly",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective usability term: specific UX expectations are not stated.",
    isHinglish: false
  },
  {
    term: "user friendly",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective usability term: specific UX expectations are not stated.",
    isHinglish: false
  },
  {
    term: "easy to use",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective usability term: specific UX expectations are not stated.",
    isHinglish: false
  },
  {
    term: "professional",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: does not name colours, layout, or examples.",
    isHinglish: false
  },
  {
    term: "minimalist",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no reference sites or layout details given.",
    isHinglish: false
  },
  {
    term: "attractive",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "beautiful",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "modern",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no colours or example sites given.",
    isHinglish: false
  },
  {
    term: "stylish",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "simple",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: could mean layout, features, or colours.",
    isHinglish: false
  },
  {
    term: "clean",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "sleek",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "fresh",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "catchy",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },
  {
    term: "nice",
    category: "style",
    decision: "STYLE",
    flagType: "vague",
    note: "Subjective style word: no concrete visual direction given.",
    isHinglish: false
  },

  // Time (vague timing instead of an explicit date)
  {
    term: "as soon as possible",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "at the earliest",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "right away",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "no rush",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: no target deadline date given.",
    isHinglish: false
  },
  {
    term: "urgently",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "quickly",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "urgent",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "quick",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "asap",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "fast",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },
  {
    term: "soon",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Vague timing: not a specific calendar date.",
    isHinglish: false
  },

  // Cost (vague budget words instead of an explicit amount)
  {
    term: "not too expensive",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "budget-friendly",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "low budget",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "low-cost",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "low cost",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "affordable",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "reasonable",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "inexpensive",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },
  {
    term: "cheap",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Vague budget wording: no currency amount given.",
    isHinglish: false
  },

  // Quantity (uncounted or open-ended wording)
  {
    term: "a couple of",
    category: "quantity",
    decision: "PAGES",
    flagType: "vague",
    note: "Imprecise count: exact number is not stated.",
    isHinglish: false
  },
  {
    term: "a couple",
    category: "quantity",
    decision: "PAGES",
    flagType: "vague",
    note: "Imprecise count: exact number is not stated.",
    isHinglish: false
  },
  {
    term: "and so on",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "Open-ended list: remaining items are not specified.",
    isHinglish: false
  },
  {
    term: "and stuff",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "Open-ended list: remaining items are not specified.",
    isHinglish: false
  },
  {
    term: "and more",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "Open-ended list: remaining items are not specified.",
    isHinglish: false
  },
  {
    term: "several",
    category: "quantity",
    decision: "PAGES",
    flagType: "vague",
    note: "No exact count given.",
    isHinglish: false
  },
  {
    term: "many",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "No exact count given.",
    isHinglish: false
  },
  {
    term: "some",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "Open-ended quantity: exact items or count not stated.",
    isHinglish: false
  },
  {
    term: "few",
    category: "quantity",
    decision: "PAGES",
    flagType: "vague",
    note: "No exact count given.",
    isHinglish: false
  },
  {
    term: "etc",
    category: "quantity",
    decision: "FEATURES",
    flagType: "vague",
    note: "Open-ended list: remaining items are not specified.",
    isHinglish: false
  },

  // Approximators (typically used before numbers)
  {
    term: "approximately",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },
  {
    term: "approx",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },
  {
    term: "roughly",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },
  {
    term: "around",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },
  {
    term: "about",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },
  {
    term: "~",
    category: "approximators",
    decision: "PAGES",
    flagType: "approximate",
    note: "Approximate value, not a fixed number.",
    isHinglish: false,
    requiresFollowingNumber: true
  },

  // Scope (broad undefined terms)
  {
    term: "everything",
    category: "scope",
    decision: "FEATURES",
    flagType: "vague",
    note: "Scope not defined: specific features are not listed.",
    isHinglish: false
  },
  {
    term: "whatever",
    category: "scope",
    decision: "FEATURES",
    flagType: "vague",
    note: "Scope not defined: client deferred the choice.",
    isHinglish: false
  },
  {
    term: "complete",
    category: "scope",
    decision: "FEATURES",
    flagType: "vague",
    note: "Scope not defined: what counts as complete is unstated.",
    isHinglish: false
  },
  {
    term: "basic",
    category: "scope",
    decision: "FEATURES",
    flagType: "vague",
    note: "Scope not defined: specific included features are not stated.",
    isHinglish: false
  },
  {
    term: "full",
    category: "scope",
    decision: "FEATURES",
    flagType: "vague",
    note: "Scope not defined: full list of features is not stated.",
    isHinglish: false
  },

  // Quality (subjective or unmeasurable acceptance criteria)
  {
    term: "high-quality",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable: does not define how quality is tested.",
    isHinglish: false
  },
  {
    term: "high quality",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable: does not define how quality is tested.",
    isHinglish: false
  },
  {
    term: "world-class",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },
  {
    term: "world class",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },
  {
    term: "scalable",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable: target load or scale is not stated.",
    isHinglish: false
  },
  {
    term: "robust",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },
  {
    term: "secure",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable: specific security requirements are not stated.",
    isHinglish: false
  },
  {
    term: "great",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },
  {
    term: "best",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },
  {
    term: "good",
    category: "quality",
    decision: "DONE",
    flagType: "vague",
    note: "Not measurable as a definition of done.",
    isHinglish: false
  },

  // Small Hinglish list (§9.6: jaldi, turant, fatafat, sasta)
  {
    term: "fatafat",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Hinglish time word (very quickly): not a calendar date.",
    isHinglish: true
  },
  {
    term: "turant",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Hinglish time word (immediately): not a calendar date.",
    isHinglish: true
  },
  {
    term: "jaldi",
    category: "time",
    decision: "DEADLINE",
    flagType: "vague",
    note: "Hinglish time word (soon/quickly): not a calendar date.",
    isHinglish: true
  },
  {
    term: "sasta",
    category: "cost",
    decision: "BUDGET",
    flagType: "vague",
    note: "Hinglish cost word (cheap): not a currency amount.",
    isHinglish: true
  }
];

export const HINGLISH_TERMS: VagueLexiconEntry[] = VAGUE_LEXICON.filter(
  (entry) => entry.isHinglish
);
