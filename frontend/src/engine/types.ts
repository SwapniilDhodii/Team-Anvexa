// Pure TypeScript data contract for the BriefReady analysis engine.
// Keep this file free of React or UI imports so the engine stays testable on its own.

export type Label = "confirmed" | "unclear" | "missing";

export type Origin =
  | "client_request"
  | "user_edit"
  | "client_reply"
  | "client_followup"
  | "ai_suggestion";

export type TextId = "request" | `reply-${number}` | `message-${number}`;

export interface SourceTextEntry {
  id: TextId;
  label: string;
  text: string;
}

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

export type RiskLevel = "high" | "medium" | "low";

export interface RiskReason {
  code: string;
  text: string;
}

export interface ItemRisk {
  level: RiskLevel;
  reasons: RiskReason[];
  setByUser: boolean;
}

export interface Span {
  start: number;
  end: number;
  textId?: TextId;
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
  risk: ItemRisk | null;
}

export interface Question {
  id: string;
  decision: DecisionId;
  itemId: string | null;
  text: string;
  priority: number;
  riskLevel: RiskLevel | null;
  riskReasons: RiskReason[];
}

export interface ReplyProposal {
  id: string;
  questionId: string;
  decision: DecisionId;
  proposedItem: Item;
  replyTextId: TextId;
  status: "pending" | "accepted" | "rejected";
  note: string;
}

export type ChangeFindingKind = "new" | "conflicts" | "modifies" | "repeats" | "unclear";

export interface ChangeFinding {
  id: string;
  kind: ChangeFindingKind;
  newItem: Item;
  relatedItemId: string | null;
  explanation: string;
  status: "pending" | "accepted" | "dismissed";
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  seq: number;
}

export type ProposalKind =
  | "add_requirement"
  | "reword"
  | "mark_exclusion"
  | "add_question"
  | "flag_for_review";

export interface Proposal {
  id: string;
  kind: ProposalKind;
  decision: DecisionId | null;
  content: string;
  reason: string;
  relatedItemId: string | null;
  quote: string | null;
  status: "pending" | "accepted" | "rejected";
}

export interface HistoryEntry {
  seq: number;
  kind: "reply_accepted" | "change_accepted" | "user_edit";
  itemId: string;
  before: Item | null;
  after: Item;
}

export interface AnalysisResult {
  ok: boolean;
  message: string | null;
  mode: AnalysisMode;
  originalText: string;
  texts: SourceTextEntry[];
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
