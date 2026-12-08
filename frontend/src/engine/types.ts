// Pure TypeScript data contract for the BriefReady analysis engine.
// Keep this file free of React or UI imports so the engine stays testable on its own.

export type Label = "confirmed" | "unclear" | "missing";

export type Origin = "client_request" | "user_edit";

export type DecisionId =
  | "DELIVERABLE"
  | "PAGES"
  | "FEATURES"
  | "CONTENT"
  | "STYLE"
  | "DEADLINE"
  | "BUDGET"
  | "REVISIONS"
  | "DONE";

export type FlagType =
  | "vague"
  | "approximate"
  | "relative_date"
  | "ambiguous_date"
  | "negation"
  | "conditional"
  | "contrast"
  | "pronoun"
  | "contradiction";

export interface Span {
  start: number;
  end: number;
}

export interface Flag {
  type: FlagType;
  text: string;
  start: number;
  end: number;
  note: string;
}

export type ItemSource = "ai" | "rules";

export type AnalysisMode = "ai_assisted" | "rules_only";

export interface Candidate {
  id: string;
  decision: DecisionId;
  category: string;
  title: string;
  quote: string;
  start: number | null;
  end: number | null;
  explanation: string;
}

export interface Item {
  id: string;
  decision: DecisionId;
  category: string;
  label: Label;
  isExclusion: boolean;
  title: string;
  quote: string | null;
  spans: Span[];
  reason: string;
  flags: Flag[];
  followUp: string | null;
  origin: Origin;
  source: ItemSource;
  aiNote: string | null;
  note: string;
  dismissed: boolean;
}

export interface Question {
  id: string;
  decision: DecisionId;
  itemId: string | null;
  text: string;
  priority: number;
}

export interface AnalysisResult {
  ok: boolean;
  message: string | null;
  mode: AnalysisMode;
  originalText: string;
  items: Item[];
  questions: Question[];
  checks: {
    quotesFound: number;
    quotesTotal: number;
    downgraded: number;
    rejectedCandidates: number;
  };
  counts: {
    confirmed: number;
    unclear: number;
    missing: number;
  };
  notices: string[];
}
