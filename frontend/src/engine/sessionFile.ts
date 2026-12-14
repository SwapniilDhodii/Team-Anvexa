import { MAX_INPUT_CHARS } from "../constants";
import { QUESTION_GREETING } from "../data/questionTemplates";
import { analyse } from "./analyse";
import {
  checkInvariantI1,
  checkInvariantI9,
  checkInvariantI10,
  verifyItemQuoteInTexts
} from "./invariants";
import { validateProposals } from "./proposals";
import { buildQuestions } from "./questions";
import { applyRiskRanking } from "./risk";
import type {
  AnalysisResult,
  ChangeFinding,
  ChatMessage,
  DecisionId,
  HistoryEntry,
  Item,
  Origin,
  Proposal,
  Question,
  SourceTextEntry
} from "./types";

export const SESSION_FILE_SCHEMA_VERSION = "briefready-session-v1";

export interface StoredBriefSectionOverride {
  id: string;
  label: string;
  customValue: string | null;
  isCustom: boolean;
  confirmed?: boolean;
}

export interface StoredCustomDeliverable {
  id: string;
  text: string;
  checked: boolean;
}

export interface StoredEditableQuestion extends Question {
  isCustom?: boolean;
  origin?: Origin;
  includedInMessage?: boolean;
}

export interface SessionBriefEdits {
  sections: StoredBriefSectionOverride[];
  checklistOverrides: Record<string, { text?: string; checked?: boolean }>;
  customDeliverables: StoredCustomDeliverable[];
  greeting: string;
  editableQuestions: StoredEditableQuestion[];
}

export interface SessionFileData {
  schemaVersion: typeof SESSION_FILE_SCHEMA_VERSION;
  projectName: string;
  clientName: string;
  inputSource: string;
  originalText: string;
  texts: SourceTextEntry[];
  items: Item[];
  history: HistoryEntry[];
  questions: Question[];
  proposals: Proposal[];
  chatMessages: ChatMessage[];
  briefEdits: SessionBriefEdits;
  changeBaselineSnapshot?: Item[];
  changeFindings?: ChangeFinding[];
}

export type ParseSessionResult =
  | {
      ok: true;
      session: SessionFileData;
      analysis: AnalysisResult;
      downgradedCount: number;
    }
  | {
      ok: false;
      message: string;
    };

const VALID_DECISIONS = new Set<DecisionId>([
  "DELIVERABLE",
  "PAGES",
  "FEATURES",
  "CONTENT",
  "STYLE",
  "DEADLINE",
  "BUDGET",
  "REVISIONS",
  "DONE"
]);

const VALID_ORIGINS = new Set<Origin>([
  "client_request",
  "user_edit",
  "client_reply",
  "client_followup",
  "ai_suggestion"
]);

export function serializeSessionFile(data: Omit<SessionFileData, "schemaVersion">): string {
  const payload: SessionFileData = {
    schemaVersion: SESSION_FILE_SCHEMA_VERSION,
    ...data
  };
  return JSON.stringify(payload, null, 2);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizeSourceTextEntry(raw: unknown): SourceTextEntry | null {
  if (!isPlainRecord(raw)) {
    return null;
  }
  if (typeof raw.id !== "string" || typeof raw.label !== "string" || typeof raw.text !== "string") {
    return null;
  }
  const isValidId =
    raw.id === "request" || /^reply-\d+$/.test(raw.id) || /^message-\d+$/.test(raw.id);
  if (!isValidId || raw.text.length > MAX_INPUT_CHARS) {
    return null;
  }
  return {
    id: raw.id as SourceTextEntry["id"],
    label: raw.label,
    text: raw.text
  };
}

function sanitizeAndVerifyItem(
  raw: unknown,
  texts: SourceTextEntry[]
): { item: Item | null; downgraded: boolean } {
  if (!isPlainRecord(raw)) {
    return { item: null, downgraded: true };
  }
  if (
    typeof raw.id !== "string" ||
    !VALID_DECISIONS.has(raw.decision as DecisionId) ||
    typeof raw.category !== "string" ||
    (raw.label !== "confirmed" && raw.label !== "unclear" && raw.label !== "missing") ||
    typeof raw.title !== "string" ||
    typeof raw.reason !== "string" ||
    !VALID_ORIGINS.has(raw.origin as Origin) ||
    (raw.source !== "ai" && raw.source !== "rules")
  ) {
    return { item: null, downgraded: true };
  }

  const candidateSpans = Array.isArray(raw.spans)
    ? raw.spans
        .filter(
          (s): s is { start: number; end: number; textId?: SourceTextEntry["id"] } =>
            isPlainRecord(s) &&
            typeof s.start === "number" &&
            typeof s.end === "number" &&
            Number.isInteger(s.start) &&
            Number.isInteger(s.end)
        )
        .map((s) => ({
          start: s.start,
          end: s.end,
          ...(typeof s.textId === "string" ? { textId: s.textId } : {})
        }))
    : [];

  let item: Item = {
    id: raw.id,
    decision: raw.decision as DecisionId,
    category: raw.category,
    label: raw.label,
    isExclusion: Boolean(raw.isExclusion),
    title: raw.title,
    quote: typeof raw.quote === "string" ? raw.quote : null,
    spans: candidateSpans,
    reason: raw.reason,
    flags: Array.isArray(raw.flags) ? (raw.flags as Item["flags"]) : [],
    followUp: typeof raw.followUp === "string" ? raw.followUp : null,
    origin: raw.origin as Origin,
    source: raw.source,
    aiNote: typeof raw.aiNote === "string" ? raw.aiNote : null,
    note: typeof raw.note === "string" ? raw.note : "",
    dismissed: Boolean(raw.dismissed),
    risk: null
  };

  let downgraded = false;

  // Enforce Invariant I10: ai_suggestion items can never be Confirmed.
  if (!checkInvariantI10(item)) {
    item = {
      ...item,
      label: "unclear",
      isExclusion: false,
      reason: "Loaded AI suggestion cannot be marked Confirmed; downgraded to Unclear."
    };
    downgraded = true;
  }

  if (item.label === "missing" && (item.quote !== null || item.spans.length > 0)) {
    item = {
      ...item,
      quote: null,
      spans: []
    };
    downgraded = true;
  }

  // Re-run quote verification across all client-derived items (confirmed AND unclear quotes)
  // so tampered quotes on unclear items or broken reply/followup textIds are also downgraded cleanly.
  const needsQuoteVerification =
    item.origin === "client_request" ||
    item.origin === "client_reply" ||
    item.origin === "client_followup";

  if (needsQuoteVerification && item.label !== "missing") {
    const passesI1 = checkInvariantI1(texts, item);
    const passesI9 = checkInvariantI9(texts, item);
    const expectedPrefix =
      item.origin === "client_reply"
        ? "reply-"
        : item.origin === "client_followup"
          ? "message-"
          : null;
    const validPrefix =
      expectedPrefix === null ||
      (item.spans.length > 0 &&
        item.spans.every(
          (span) => typeof span.textId === "string" && span.textId.startsWith(expectedPrefix)
        ));
    const hasValidUnclearOrQuotedSpan =
      item.quote === null || (verifyItemQuoteInTexts(texts, item) && validPrefix);

    if (!passesI1 || !passesI9 || !hasValidUnclearOrQuotedSpan) {
      item = {
        ...item,
        label: "unclear",
        isExclusion: false,
        quote: null,
        spans: [],
        reason: "Quote check failed on session load (quote modified or missing in text); downgraded to Unclear."
      };
      downgraded = true;
    }
  }

  return { item, downgraded };
}

/**
 * Parses and schema-validates a saved Level 2 JSON session file without touching browser storage.
 * Re-runs quote verification and Invariants I1-I10 across all loaded items and proposals.
 */
export function parseAndVerifySessionFile(rawText: string): ParseSessionResult {
  if (!rawText || typeof rawText !== "string") {
    return { ok: false, message: "Selected session file is empty." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      message: "Session file could not be read because it is not valid JSON."
    };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, message: "Session file structure is invalid." };
  }

  if (parsed.schemaVersion !== SESSION_FILE_SCHEMA_VERSION) {
    return {
      ok: false,
      message: "Session file version is unsupported or missing."
    };
  }

  if (
    typeof parsed.originalText !== "string" ||
    parsed.originalText.trim().length === 0 ||
    parsed.originalText.length > MAX_INPUT_CHARS
  ) {
    return {
      ok: false,
      message: "Session file is missing a valid original request text."
    };
  }

  if (!Array.isArray(parsed.texts) || !Array.isArray(parsed.items)) {
    return {
      ok: false,
      message: "Session file must contain valid source texts and requirement items."
    };
  }

  const sanitizedTexts: SourceTextEntry[] = [];
  const seenTextIds = new Set<string>();
  for (const t of parsed.texts) {
    const cleanText = sanitizeSourceTextEntry(t);
    if (!cleanText || seenTextIds.has(cleanText.id)) {
      return {
        ok: false,
        message: "Session file contains an invalid or duplicate source text entry."
      };
    }
    seenTextIds.add(cleanText.id);
    sanitizedTexts.push(cleanText);
  }

  const requestEntry = sanitizedTexts.find((t) => t.id === "request");
  if (!requestEntry || requestEntry.text !== parsed.originalText) {
    return {
      ok: false,
      message: "Session file original request text does not match its source entry."
    };
  }

  if (
    !Array.isArray(parsed.history) ||
    !Array.isArray(parsed.questions) ||
    !Array.isArray(parsed.proposals) ||
    !Array.isArray(parsed.chatMessages) ||
    !isPlainRecord(parsed.briefEdits)
  ) {
    return {
      ok: false,
      message: "Session file schema is incomplete or malformed."
    };
  }

  let downgradedCount = 0;
  const verifiedRawItems: Item[] = [];
  for (const rawItem of parsed.items) {
    const res = sanitizeAndVerifyItem(rawItem, sanitizedTexts);
    if (res.downgraded) {
      downgradedCount += 1;
    }
    if (res.item) {
      verifiedRawItems.push(res.item);
    }
  }

  const rankedItems = applyRiskRanking(verifiedRawItems);
  const proposalCheck = validateProposals(
    parsed.originalText,
    parsed.proposals as Proposal[],
    rankedItems
  );
  downgradedCount += proposalCheck.discardedCount;

  const sanitizedMessages: ChatMessage[] = [];
  for (const rawMsg of parsed.chatMessages) {
    if (
      !isPlainRecord(rawMsg) ||
      typeof rawMsg.id !== "string" ||
      (rawMsg.role !== "user" && rawMsg.role !== "assistant") ||
      typeof rawMsg.text !== "string" ||
      typeof rawMsg.seq !== "number"
    ) {
      return {
        ok: false,
        message: "Session file contains a malformed conversation entry."
      };
    }
    sanitizedMessages.push({
      id: rawMsg.id,
      role: rawMsg.role,
      text: rawMsg.text,
      seq: rawMsg.seq
    });
  }

  const validHistoryKinds = new Set<HistoryEntry["kind"]>([
    "reply_accepted",
    "change_accepted",
    "user_edit"
  ]);
  const sanitizedHistory: HistoryEntry[] = [];
  for (const rawEntry of parsed.history) {
    if (
      !isPlainRecord(rawEntry) ||
      typeof rawEntry.seq !== "number" ||
      !validHistoryKinds.has(rawEntry.kind as HistoryEntry["kind"]) ||
      typeof rawEntry.itemId !== "string"
    ) {
      return {
        ok: false,
        message: "Session file contains a malformed history entry."
      };
    }
    const verifiedAfter = sanitizeAndVerifyItem(rawEntry.after, sanitizedTexts);
    if (!verifiedAfter.item) {
      downgradedCount += 1;
      continue;
    }
    if (verifiedAfter.downgraded) {
      downgradedCount += 1;
    }
    let verifiedBefore: Item | null = null;
    if (rawEntry.before !== null) {
      const beforeRes = sanitizeAndVerifyItem(rawEntry.before, sanitizedTexts);
      if (beforeRes.downgraded) {
        downgradedCount += 1;
      }
      verifiedBefore = beforeRes.item;
    }
    sanitizedHistory.push({
      seq: rawEntry.seq,
      kind: rawEntry.kind as HistoryEntry["kind"],
      itemId: rawEntry.itemId,
      before: verifiedBefore,
      after: verifiedAfter.item
    });
  }

  const history = sanitizedHistory;
  const rebuiltQuestions = buildQuestions(parsed.originalText, rankedItems);

  const rawEdits = parsed.briefEdits;
  const briefEdits: SessionBriefEdits = {
    sections: Array.isArray(rawEdits.sections)
      ? (rawEdits.sections as StoredBriefSectionOverride[]).filter(
          (s) => isPlainRecord(s) && typeof s.id === "string" && typeof s.label === "string"
        )
      : [],
    checklistOverrides: isPlainRecord(rawEdits.checklistOverrides)
      ? (rawEdits.checklistOverrides as Record<string, { text?: string; checked?: boolean }>)
      : {},
    customDeliverables: Array.isArray(rawEdits.customDeliverables)
      ? (rawEdits.customDeliverables as StoredCustomDeliverable[]).filter(
          (d) => isPlainRecord(d) && typeof d.id === "string" && typeof d.text === "string"
        )
      : [],
    greeting: typeof rawEdits.greeting === "string" ? rawEdits.greeting : QUESTION_GREETING,
    editableQuestions: Array.isArray(rawEdits.editableQuestions)
      ? (rawEdits.editableQuestions as StoredEditableQuestion[]).filter(
          (q) => isPlainRecord(q) && typeof q.id === "string" && typeof q.text === "string"
        )
      : rebuiltQuestions
  };

  // Run baseline check on requestText cleanly to recover verified counts & notices metadata.
  const baseEval = analyse(parsed.originalText);
  const activeItems = rankedItems.filter((item) => !item.dismissed);
  const quotesTotal = activeItems.filter((item) => item.quote !== null).length;
  const quotesFound = activeItems.filter(
    (item) => item.quote !== null && checkInvariantI1(sanitizedTexts, item)
  ).length;

  const analysis: AnalysisResult = {
    ok: true,
    message: null,
    mode: rankedItems.some((item) => item.source === "ai") ? "ai_assisted" : "rules_only",
    originalText: parsed.originalText,
    texts: sanitizedTexts,
    items: rankedItems,
    questions: rebuiltQuestions,
    checks: {
      quotesFound,
      quotesTotal,
      downgraded: downgradedCount,
      rejectedCandidates: baseEval.checks.rejectedCandidates
    },
    counts: {
      confirmed: activeItems.filter((item) => item.label === "confirmed").length,
      unclear: activeItems.filter((item) => item.label === "unclear").length,
      missing: activeItems.filter((item) => item.label === "missing").length
    },
    notices:
      downgradedCount > 0
        ? [
            ...baseEval.notices,
            `${downgradedCount} unverified or tampered item/proposal entry was downgraded or discarded while loading this session file.`
          ]
        : baseEval.notices
  };

  const session: SessionFileData = {
    schemaVersion: SESSION_FILE_SCHEMA_VERSION,
    projectName: typeof parsed.projectName === "string" ? parsed.projectName : "",
    clientName: typeof parsed.clientName === "string" ? parsed.clientName : "",
    inputSource: typeof parsed.inputSource === "string" ? parsed.inputSource : "",
    originalText: parsed.originalText,
    texts: sanitizedTexts,
    items: rankedItems,
    history,
    questions: rebuiltQuestions,
    proposals: proposalCheck.valid,
    chatMessages: sanitizedMessages,
    briefEdits,
    changeBaselineSnapshot: Array.isArray(parsed.changeBaselineSnapshot)
      ? (parsed.changeBaselineSnapshot as Item[])
      : [],
    changeFindings: Array.isArray(parsed.changeFindings)
      ? (parsed.changeFindings as ChangeFinding[])
      : []
  };

  return { ok: true, session, analysis, downgradedCount };
}
