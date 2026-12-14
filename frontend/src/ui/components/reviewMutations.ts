import { getNextHistorySeq } from "../../engine/history";
import { buildQuestions } from "../../engine/questions";
import { applyRiskRanking } from "../../engine/risk";
import type {
  DecisionId,
  HistoryEntry,
  Item,
  Label,
  Question
} from "../../engine/types";

export interface ReviewMutationSuccess {
  ok: true;
  items: Item[];
  questions: Question[];
  history: HistoryEntry[];
  changedItem: Item;
}

export interface ReviewMutationFailure {
  ok: false;
  message: string;
}

export type ReviewMutationResult = ReviewMutationSuccess | ReviewMutationFailure;

function nextUserItemId(items: Item[], seq: number): string {
  let candidateNum = seq;
  while (items.some((item) => item.id === `U-${candidateNum}`)) {
    candidateNum += 1;
  }
  return `U-${candidateNum}`;
}

function finalizeMutation(
  nextItems: Item[],
  requestText: string,
  targetId: string,
  before: Item | null,
  history: HistoryEntry[],
  seq: number
): ReviewMutationSuccess {
  const rankedItems = applyRiskRanking(nextItems);
  const changedItem =
    rankedItems.find((item) => item.id === targetId) ??
    rankedItems[rankedItems.length - 1];
  const nextQuestions = buildQuestions(requestText, rankedItems);
  const entry: HistoryEntry = {
    seq,
    kind: "user_edit",
    itemId: changedItem.id,
    before,
    after: changedItem
  };

  return {
    ok: true,
    items: rankedItems,
    questions: nextQuestions,
    history: [...history, entry],
    changedItem
  };
}

/**
 * Adds a user-defined requirement with provenance `Set by you` (`origin: "user_edit"`)
 * and zero fabricated client quote. Records a `HistoryEntry` (`before: null`) for exact Undo.
 */
export function addUserDefinedRequirement(params: {
  items: Item[];
  history: HistoryEntry[];
  requestText: string;
  decision: DecisionId;
  label: Label;
  title: string;
  isExclusion: boolean;
  note: string;
}): ReviewMutationResult {
  const cleanTitle = params.title.trim();
  if (!cleanTitle) {
    return { ok: false, message: "Requirement wording cannot be empty." };
  }

  const seq = getNextHistorySeq(params.history);
  const newId = nextUserItemId(params.items, seq);
  const isExclusion = params.label === "confirmed" && params.isExclusion;
  const cleanNote = params.note.trim();

  const created: Item = {
    id: newId,
    decision: params.decision,
    category: isExclusion ? "exclusion" : "user_defined",
    label: params.label,
    isExclusion,
    title: cleanTitle,
    quote: null,
    spans: [],
    reason: cleanNote || "Added manually in Requirement review (Set by you).",
    flags: [],
    followUp: null,
    origin: "user_edit",
    source: "rules",
    aiNote: null,
    note: cleanNote,
    dismissed: false,
    risk: null
  };

  return finalizeMutation(
    [...params.items, created],
    params.requestText,
    newId,
    null,
    params.history,
    seq
  );
}

/**
 * Reclassifies an item ONLY via an explicit `Set by you` action with a required non-empty reason.
 * When targeting a client-derived item, leaves that original item completely untouched and creates
 * a separate `user_edit` item + `HistoryEntry`.
 */
export function reclassifyItemSetByYou(params: {
  items: Item[];
  history: HistoryEntry[];
  requestText: string;
  sourceItemId: string;
  nextLabel: Label;
  nextIsExclusion: boolean;
  nextTitle: string;
  reason: string;
}): ReviewMutationResult {
  const cleanReason = params.reason.trim();
  if (!cleanReason) {
    return {
      ok: false,
      message: "A short reason is required to change classification with Set by you."
    };
  }

  const sourceItem = params.items.find((item) => item.id === params.sourceItemId);
  if (!sourceItem) {
    return { ok: false, message: "Target requirement could not be found." };
  }

  const seq = getNextHistorySeq(params.history);
  const cleanTitle = params.nextTitle.trim() || sourceItem.title;
  const isExclusion = params.nextLabel === "confirmed" && params.nextIsExclusion;

  if (sourceItem.origin === "user_edit") {
    const updatedUserItem: Item = {
      ...sourceItem,
      label: params.nextLabel,
      isExclusion,
      title: cleanTitle,
      reason: cleanReason,
      note: cleanReason,
      risk: null
    };
    const nextItems = params.items.map((item) =>
      item.id === sourceItem.id ? updatedUserItem : item
    );
    return finalizeMutation(
      nextItems,
      params.requestText,
      sourceItem.id,
      sourceItem,
      params.history,
      seq
    );
  }

  // Client-derived item stays 100% untouched; create a separate user_edit item.
  const newId = nextUserItemId(params.items, seq);
  const createdOverride: Item = {
    id: newId,
    decision: sourceItem.decision,
    category: isExclusion ? "exclusion" : sourceItem.category,
    label: params.nextLabel,
    isExclusion,
    title: cleanTitle,
    quote: null,
    spans: [],
    reason: `Classification set by you (${sourceItem.label} kept unchanged): ${cleanReason}`,
    flags: [],
    followUp: null,
    origin: "user_edit",
    source: "rules",
    aiNote: null,
    note: cleanReason,
    dismissed: false,
    risk: null
  };

  return finalizeMutation(
    [...params.items, createdOverride],
    params.requestText,
    newId,
    null,
    params.history,
    seq
  );
}

/**
 * Edits structured wording without changing classification or touching original client-derived items.
 * For client-derived items, creates a separate `user_edit` wording entry and history record.
 */
export function editItemWordingNonDestructive(params: {
  items: Item[];
  history: HistoryEntry[];
  requestText: string;
  targetItemId: string;
  nextTitle: string;
  nextNote: string;
}): ReviewMutationResult {
  const cleanTitle = params.nextTitle.trim();
  if (!cleanTitle) {
    return { ok: false, message: "Structured wording cannot be empty." };
  }

  const targetItem = params.items.find((item) => item.id === params.targetItemId);
  if (!targetItem) {
    return { ok: false, message: "Target requirement could not be found." };
  }

  const seq = getNextHistorySeq(params.history);
  const cleanNote = params.nextNote.trim();

  if (targetItem.origin === "user_edit") {
    const updatedUserItem: Item = {
      ...targetItem,
      title: cleanTitle,
      note: cleanNote
    };
    const nextItems = params.items.map((item) =>
      item.id === targetItem.id ? updatedUserItem : item
    );
    return finalizeMutation(
      nextItems,
      params.requestText,
      targetItem.id,
      targetItem,
      params.history,
      seq
    );
  }

  const newId = nextUserItemId(params.items, seq);
  const createdWording: Item = {
    id: newId,
    decision: targetItem.decision,
    category: targetItem.category,
    label: targetItem.label,
    isExclusion: targetItem.isExclusion,
    title: cleanTitle,
    quote: null,
    spans: [],
    reason: `Structured wording edited by you (from "${targetItem.title}").`,
    flags: [],
    followUp: null,
    origin: "user_edit",
    source: "rules",
    aiNote: null,
    note: cleanNote,
    dismissed: false,
    risk: targetItem.label === "confirmed" ? null : targetItem.risk
  };

  return finalizeMutation(
    [...params.items, createdWording],
    params.requestText,
    newId,
    null,
    params.history,
    seq
  );
}

/**
 * Marks a finding dismissed (`Flag as wrong` or `Dismiss`) with an optional user note
 * without modifying client wording, label, or spans, and pushes a `HistoryEntry` for Undo.
 */
export function toggleItemDismissWithHistory(params: {
  items: Item[];
  history: HistoryEntry[];
  requestText: string;
  itemId: string;
  dismissed: boolean;
  userNote?: string;
  requireNote?: boolean;
}): ReviewMutationResult {
  const targetItem = params.items.find((item) => item.id === params.itemId);
  if (!targetItem) {
    return { ok: false, message: "Target item could not be found." };
  }

  const cleanNote = params.userNote?.trim() ?? "";
  if (params.requireNote && !cleanNote) {
    return {
      ok: false,
      message: "Please enter a short note explaining why this finding is flagged as wrong."
    };
  }

  const seq = getNextHistorySeq(params.history);
  const updatedItem: Item = {
    ...targetItem,
    dismissed: params.dismissed,
    note: cleanNote ? cleanNote : targetItem.note
  };

  const nextItems = params.items.map((item) =>
    item.id === targetItem.id ? updatedItem : item
  );

  return finalizeMutation(
    nextItems,
    params.requestText,
    targetItem.id,
    targetItem,
    params.history,
    seq
  );
}
