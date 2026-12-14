import { CONDITIONAL_CUES } from "../data/cueLists";
import {
  CONDITIONAL_QUESTION_TEMPLATE,
  QUESTION_TEMPLATES,
  QUOTE_PREFIX_TEMPLATE
} from "../data/questionTemplates";
import { extractItemsForSourceText } from "./analyse";
import { detectCues } from "./cues";
import { getNextHistorySeq } from "./history";
import { checkInvariantI9, verifyItemQuoteInTexts } from "./invariants";
import { compareDecisionItems } from "./normalise";
import { buildQuestions } from "./questions";
import { applyRiskRanking, evaluateItemRisk } from "./risk";
import { segmentText } from "./segment";
import type {
  AnalysisMode,
  Candidate,
  DecisionId,
  HistoryEntry,
  Item,
  Label,
  Question,
  ReplyProposal,
  SourceTextEntry,
  TextId
} from "./types";
import { validateReplyInput } from "./validate";

export type ReplyTargetInput =
  | DecisionId
  | { questionId: string; decision: DecisionId };

export interface ResolvedReplyTarget {
  questionId: string;
  decision: DecisionId;
}

export interface NoAnswerOutcome {
  questionId: string;
  decision: DecisionId;
  replyTextId: TextId;
  note: string;
}

export interface ReplyAnalysisResult {
  ok: boolean;
  message: string | null;
  mode: AnalysisMode;
  texts: SourceTextEntry[];
  replyTextId: TextId | null;
  proposals: ReplyProposal[];
  noAnswerNotes: NoAnswerOutcome[];
  conflictsByProposalId: Record<string, Item[]>;
  checks: {
    quotesFound: number;
    quotesTotal: number;
    downgraded: number;
    rejectedCandidates: number;
  };
}

export interface AcceptReplyResult {
  ok: boolean;
  message: string | null;
  requiresConflictConfirmation: boolean;
  conflictingItems: Item[];
  texts: SourceTextEntry[];
  items: Item[];
  questions: Question[];
  proposals: ReplyProposal[];
  history: HistoryEntry[];
  acceptedItem: Item | null;
}

function nextItemId(items: Item[]): string {
  const maxNum = items.reduce((max, item) => {
    const match = item.id.match(/^I(\d+)$/);
    if (!match) {
      return max;
    }
    return Math.max(max, Number.parseInt(match[1], 10));
  }, 0);
  return `I${maxNum + 1}`;
}

function nextReplyTextId(texts: SourceTextEntry[]): { id: TextId; number: number } {
  const count = texts.filter((t) => t.id.startsWith("reply-")).length + 1;
  return { id: `reply-${count}` as TextId, number: count };
}

function resolveTargets(
  texts: SourceTextEntry[],
  existingItems: Item[],
  targets: ReplyTargetInput[]
): ResolvedReplyTarget[] {
  const requestText = texts.find((t) => t.id === "request")?.text ?? texts[0]?.text ?? "";
  const openQuestions = buildQuestions(requestText, existingItems);
  const usedQuestionIds = new Set<string>();

  return targets.map((target, index) => {
    if (typeof target !== "string") {
      usedQuestionIds.add(target.questionId);
      return target;
    }
    const matchingQ = openQuestions.find(
      (q) => q.decision === target && !usedQuestionIds.has(q.id)
    );
    if (matchingQ) {
      usedQuestionIds.add(matchingQ.id);
      return { questionId: matchingQ.id, decision: target };
    }
    return { questionId: `Q${index + 1}`, decision: target };
  });
}

function buildSuggestedFollowUp(item: Item): string {
  if (item.flags.some((f) => f.type === "conditional")) {
    return CONDITIONAL_QUESTION_TEMPLATE.replace("{quote}", item.quote ?? item.title);
  }
  const baseQuestion = QUESTION_TEMPLATES[item.decision];
  if (item.quote && !item.flags.some((f) => f.type === "contradiction")) {
    return `${QUOTE_PREFIX_TEMPLATE.replace("{quote}", item.quote)}${baseQuestion}`;
  }
  return baseQuestion;
}

function buildVagueDeferralProposalItem(
  reply: string,
  replyTextId: TextId,
  decision: DecisionId,
  extractedItems: Item[]
): Item | null {
  // Handle single-target vague deferrals (e.g. "whatever you think", "not sure", "depends")
  // only when no conflicting decision-specific concrete requirement was extracted.
  const onlyGenericWhatever =
    extractedItems.length === 0 ||
    extractedItems.every(
      (item) =>
        item.label === "unclear" &&
        item.quote?.toLowerCase() === "whatever" &&
        item.flags.every((f) => f.type === "vague")
    );

  if (!onlyGenericWhatever) {
    return null;
  }

  if (extractedItems.length === 1 && extractedItems[0].quote?.toLowerCase() === "whatever") {
    const base = extractedItems[0];
    const followUp = buildSuggestedFollowUp({ ...base, decision });
    const item: Item = {
      ...base,
      id: "R1",
      decision,
      followUp
    };
    return {
      ...item,
      risk: evaluateItemRisk(item)
    };
  }

  const cues = detectCues(reply, segmentText(reply));
  const condCue = cues.conditionals.find((c) =>
    CONDITIONAL_CUES.includes(c.text.toLowerCase())
  );
  if (!condCue) {
    return null;
  }

  const verifiedQuote = reply.slice(condCue.start, condCue.end);
  if (!verifiedQuote) {
    return null;
  }

  const baseItem: Item = {
    id: "R1",
    decision,
    category: "deferral",
    label: "unclear",
    isExclusion: false,
    title: verifiedQuote,
    quote: verifiedQuote,
    spans: [{ start: condCue.start, end: condCue.end, textId: replyTextId }],
    reason: condCue.note,
    flags: [
      {
        type: "conditional",
        text: verifiedQuote,
        start: condCue.start,
        end: condCue.end,
        note: condCue.note
      }
    ],
    followUp: null,
    origin: "client_reply",
    source: "rules",
    aiNote: null,
    note: "",
    dismissed: false,
    risk: null
  };

  const followUp = buildSuggestedFollowUp(baseItem);
  const withFollowUp: Item = { ...baseItem, followUp };
  return {
    ...withFollowUp,
    risk: evaluateItemRisk(withFollowUp)
  };
}

/**
 * Finds active Confirmed items in `existingItems` that contradict `proposedItem`
 * (e.g. different confirmed amount/date/count or opposite inclusion/exclusion).
 */
export function findConflictingConfirmedItems(
  existingItems: Item[],
  proposedItem: Item
): Item[] {
  return existingItems.filter((existing) => {
    if (existing.dismissed || existing.label !== "confirmed") {
      return false;
    }
    const outcome = compareDecisionItems(existing, proposedItem);
    return outcome === "different" || outcome === "exclusion_conflict";
  });
}

function formatProposalNote(item: Item, conflicts: Item[]): string {
  const conflictPrefix =
    conflicts.length > 0
      ? `Conflict with confirmed detail (${conflicts.map((c) => `"${c.title}"`).join(", ")}): explicit confirmation required before accepting. `
      : "";

  if (item.label === "unclear") {
    const followUp = item.followUp ?? buildSuggestedFollowUp(item);
    return `${conflictPrefix}Still unclear: ${item.reason} Follow-up question: ${followUp}`;
  }

  if (item.isExclusion) {
    return `${conflictPrefix}Confirmed exclusion in client reply: "${item.quote ?? item.title}".`;
  }

  return `${conflictPrefix}Confirmed in client reply: "${item.quote ?? item.title}".`;
}

/**
 * Analyses a client reply against the selected target questions/decisions using the
 * shared extraction and quote-check pipeline (Section 5B).
 * Never mutates `texts` or `existingItems` and never applies any proposal automatically.
 */
export function analyseReply(
  texts: SourceTextEntry[],
  existingItems: Item[],
  reply: string,
  targetDecisions: ReplyTargetInput[],
  candidates?: Candidate[]
): ReplyAnalysisResult {
  const validation = validateReplyInput(reply);
  if (!validation.ok) {
    return {
      ok: false,
      message: validation.message,
      mode: candidates ? "ai_assisted" : "rules_only",
      texts: [...texts],
      replyTextId: null,
      proposals: [],
      noAnswerNotes: [],
      conflictsByProposalId: {},
      checks: {
        quotesFound: 0,
        quotesTotal: 0,
        downgraded: 0,
        rejectedCandidates: 0
      }
    };
  }

  const { id: replyTextId, number: replyNum } = nextReplyTextId(texts);
  const nextTexts: SourceTextEntry[] = [
    ...texts,
    { id: replyTextId, label: `Client reply ${replyNum}`, text: reply }
  ];

  const resolvedTargets = resolveTargets(texts, existingItems, targetDecisions);
  const extracted = extractItemsForSourceText(reply, {
    textId: replyTextId,
    origin: "client_reply",
    candidates
  });

  const proposals: ReplyProposal[] = [];
  const noAnswerNotes: NoAnswerOutcome[] = [];
  const conflictsByProposalId: Record<string, Item[]> = {};
  const proposedItemsForQuoteCheck: Item[] = [];
  let extraDowngraded = extracted.downgraded;

  for (const target of resolvedTargets) {
    let matchingItems = extracted.items.filter((item) => item.decision === target.decision);

    if (matchingItems.length === 0 && resolvedTargets.length === 1) {
      const deferral = buildVagueDeferralProposalItem(
        reply,
        replyTextId,
        target.decision,
        extracted.items
      );
      if (deferral) {
        matchingItems = [deferral];
      }
    }

    if (matchingItems.length === 0) {
      noAnswerNotes.push({
        questionId: target.questionId,
        decision: target.decision,
        replyTextId,
        note: `No usable answer found in this reply for ${target.questionId}`
      });
      continue;
    }

    for (const rawItem of matchingItems) {
      let item: Item = {
        ...rawItem,
        origin: "client_reply",
        followUp: rawItem.label === "unclear" ? buildSuggestedFollowUp(rawItem) : rawItem.followUp
      };

      // Enforce Invariant I1 & I9 strictly: a reply cannot create a Confirmed item without a verified reply quote.
      if (!verifyItemQuoteInTexts(nextTexts, item)) {
        if (item.label === "confirmed") {
          extraDowngraded += 1;
        }
        item = {
          ...item,
          label: "unclear",
          isExclusion: false,
          reason: "Quote could not be verified in this client reply; marked Unclear.",
          followUp: buildSuggestedFollowUp({ ...item, label: "unclear" })
        };
      }

      const itemWithRisk: Item = {
        ...item,
        risk: evaluateItemRisk(item)
      };

      const conflicts = findConflictingConfirmedItems(existingItems, itemWithRisk);
      const proposalId = `RP-${replyTextId}-${proposals.length + 1}`;
      if (conflicts.length > 0) {
        conflictsByProposalId[proposalId] = conflicts;
      }

      proposals.push({
        id: proposalId,
        questionId: target.questionId,
        decision: target.decision,
        proposedItem: itemWithRisk,
        replyTextId,
        status: "pending",
        note: formatProposalNote(itemWithRisk, conflicts)
      });
      proposedItemsForQuoteCheck.push(itemWithRisk);
    }
  }

  const quotedProposals = proposedItemsForQuoteCheck.filter((i) => i.quote !== null);
  const quotesFound = quotedProposals.filter((i) =>
    verifyItemQuoteInTexts(nextTexts, i)
  ).length;

  return {
    ok: true,
    message: null,
    mode: extracted.mode,
    texts: nextTexts,
    replyTextId,
    proposals,
    noAnswerNotes,
    conflictsByProposalId,
    checks: {
      quotesFound,
      quotesTotal: quotedProposals.length,
      downgraded: extraDowngraded,
      rejectedCandidates: extracted.rejectedCandidates
    }
  };
}

/**
 * Rejects a pending proposal without modifying `items`, `texts`, `history`, or `questions`.
 */
export function rejectReplyProposal(
  proposals: ReplyProposal[],
  proposalId: string
): ReplyProposal[] {
  return proposals.map((proposal) =>
    proposal.id === proposalId && proposal.status === "pending"
      ? { ...proposal, status: "rejected" }
      : proposal
  );
}

/**
 * Lets the user edit a pending reply proposal before accepting (Section 5B step 5).
 * Enforces Invariant I9: a `client_reply` proposal cannot become Confirmed unless it
 * still holds an exact verified quote inside `texts`.
 */
export function editReplyProposal(
  proposals: ReplyProposal[],
  texts: SourceTextEntry[],
  existingItems: Item[],
  proposalId: string,
  patch: { title?: string; label?: Label; note?: string }
): ReplyProposal[] {
  return proposals.map((proposal) => {
    if (proposal.id !== proposalId || proposal.status !== "pending") {
      return proposal;
    }

    const nextTitle =
      patch.title !== undefined && patch.title.trim().length > 0
        ? patch.title.trim()
        : proposal.proposedItem.title;
    const requestedLabel = patch.label ?? proposal.proposedItem.label;
    const nextNote = patch.note !== undefined ? patch.note.trim() : proposal.proposedItem.note;

    const candidateItem: Item = {
      ...proposal.proposedItem,
      title: nextTitle,
      label: requestedLabel,
      note: nextNote
    };

    const hasVerifiedQuote = verifyItemQuoteInTexts(texts, candidateItem);
    const finalLabel: Label =
      requestedLabel === "confirmed" && !hasVerifiedQuote ? "unclear" : requestedLabel;

    const finalItem: Item = {
      ...candidateItem,
      label: finalLabel,
      reason:
        requestedLabel === "confirmed" && !hasVerifiedQuote
          ? "Cannot mark Confirmed from client reply without a verified quote in the reply text."
          : candidateItem.reason
    };
    const itemWithRisk: Item = {
      ...finalItem,
      risk: evaluateItemRisk(finalItem)
    };

    const conflicts = findConflictingConfirmedItems(existingItems, itemWithRisk);

    return {
      ...proposal,
      proposedItem: itemWithRisk,
      note: formatProposalNote(itemWithRisk, conflicts)
    };
  });
}

function findTargetItemToReplace(
  items: Item[],
  proposedItem: Item,
  conflicts: Item[],
  explicitTargetId?: string | null
): Item | null {
  if (conflicts.length > 0) {
    return conflicts[0];
  }
  if (explicitTargetId) {
    const direct = items.find((i) => i.id === explicitTargetId && !i.dismissed);
    if (direct && (direct.label === "missing" || direct.label === "unclear")) {
      return direct;
    }
  }
  const unresolvedForDecision = items.filter(
    (i) => !i.dismissed && i.decision === proposedItem.decision && i.label !== "confirmed"
  );
  if (unresolvedForDecision.length === 0) {
    return null;
  }

  // Prefer replacing an item matching the same normalized subject/feature or Missing slot.
  const exactUnresolvedMatch = unresolvedForDecision.find(
    (i) =>
      i.label !== "missing" &&
      (compareDecisionItems(i, proposedItem) === "same" ||
        compareDecisionItems(i, proposedItem) === "exclusion_conflict")
  );
  if (exactUnresolvedMatch) {
    return exactUnresolvedMatch;
  }

  const missingSlot = unresolvedForDecision.find((i) => i.label === "missing");
  if (missingSlot) {
    return missingSlot;
  }

  // Multi-item FEATURES decision should append a distinct feature rather than overwriting another unclear feature.
  if (proposedItem.decision === "FEATURES") {
    return null;
  }

  return unresolvedForDecision[0];
}

/**
 * Applies ONE user-accepted ReplyProposal cleanly (Section 5B steps 6–7):
 * - Blocks unconfirmed conflict merges unless `confirmConflict` is true.
 * - Enforces Invariants I1, I7, I8, I9.
 * - Updates items, recomputes risk & questions, records HistoryEntry, and marks accepted.
 */
export function acceptReplyProposal(params: {
  texts: SourceTextEntry[];
  items: Item[];
  proposals: ReplyProposal[];
  history: HistoryEntry[];
  proposalId: string;
  confirmConflict?: boolean;
  targetItemId?: string | null;
}): AcceptReplyResult {
  const {
    texts,
    items,
    proposals,
    history,
    proposalId,
    confirmConflict = false,
    targetItemId = null
  } = params;

  const requestText = texts.find((t) => t.id === "request")?.text ?? texts[0]?.text ?? "";
  const proposal = proposals.find((p) => p.id === proposalId);

  if (!proposal || proposal.status !== "pending") {
    return {
      ok: false,
      message: "Proposal is not pending.",
      requiresConflictConfirmation: false,
      conflictingItems: [],
      texts,
      items,
      questions: buildQuestions(requestText, items),
      proposals,
      history,
      acceptedItem: null
    };
  }

  const conflicts = findConflictingConfirmedItems(items, proposal.proposedItem);
  if (conflicts.length > 0 && !confirmConflict) {
    return {
      ok: false,
      message:
        "This reply conflicts with a Confirmed item. Explicit confirmation is required before accepting.",
      requiresConflictConfirmation: true,
      conflictingItems: conflicts,
      texts,
      items,
      questions: buildQuestions(requestText, items),
      proposals,
      history,
      acceptedItem: null
    };
  }

  let baseAccepted: Item = {
    ...proposal.proposedItem,
    origin: "client_reply",
    dismissed: false
  };

  if (baseAccepted.label === "confirmed" && !checkInvariantI9(texts, baseAccepted)) {
    baseAccepted = {
      ...baseAccepted,
      label: "unclear",
      isExclusion: false,
      reason: "Quote could not be verified inside client reply; kept as Unclear."
    };
  }

  const targetToReplace = findTargetItemToReplace(items, baseAccepted, conflicts, targetItemId);
  const assignedId = targetToReplace ? targetToReplace.id : nextItemId(items);
  const candidateWithId: Item = {
    ...baseAccepted,
    id: assignedId
  };
  const finalAcceptedItem: Item = {
    ...candidateWithId,
    risk: evaluateItemRisk(candidateWithId)
  };

  const nextRawItems = targetToReplace
    ? items.map((item) => (item.id === targetToReplace.id ? finalAcceptedItem : item))
    : [...items, finalAcceptedItem];

  const rankedItems = applyRiskRanking(nextRawItems);
  const finalStoredItem =
    rankedItems.find((item) => item.id === finalAcceptedItem.id) ?? finalAcceptedItem;

  const historyEntry: HistoryEntry = {
    seq: getNextHistorySeq(history),
    kind: "reply_accepted",
    itemId: finalStoredItem.id,
    before: targetToReplace ? { ...targetToReplace } : null,
    after: finalStoredItem
  };

  const nextProposals = proposals.map((p) =>
    p.id === proposalId ? { ...p, status: "accepted" as const } : p
  );

  return {
    ok: true,
    message: null,
    requiresConflictConfirmation: false,
    conflictingItems: conflicts,
    texts,
    items: rankedItems,
    questions: buildQuestions(requestText, rankedItems),
    proposals: nextProposals,
    history: [...history, historyEntry],
    acceptedItem: finalStoredItem
  };
}
