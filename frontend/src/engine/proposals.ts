import { getNextHistorySeq } from "./history";
import { buildQuestions } from "./questions";
import { applyRiskRanking } from "./risk";
import type {
  DecisionId,
  HistoryEntry,
  Item,
  Origin,
  Proposal,
  ProposalKind,
  Question
} from "./types";

const ALLOWED_DECISIONS = new Set<DecisionId>([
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

const ALLOWED_KINDS = new Set<ProposalKind>([
  "add_requirement",
  "reword",
  "mark_exclusion",
  "add_question",
  "flag_for_review"
]);

const CLIENT_DERIVED_ORIGINS = new Set<Origin>([
  "client_request",
  "client_reply",
  "client_followup"
]);

export const PROPOSAL_KIND_LABELS: Record<ProposalKind, string> = {
  add_requirement: "Add requirement",
  reword: "Change wording",
  mark_exclusion: "Mark as exclusion",
  add_question: "Add clarification question",
  flag_for_review: "Flag for review"
};

export const MAX_PROPOSAL_CONTENT_CHARS = 500;
const MAX_PROPOSAL_QUESTIONS = 7;

export interface ValidateProposalsResult {
  valid: Proposal[];
  discardedCount: number;
}

/**
 * Pure proposal safety validator (Section 2.4):
 * Rejects unknown item ids, quotes missing from `originalText`, attempts to alter
 * client-derived items, empty content, and content over 500 characters.
 */
export function validateProposals(
  originalText: string,
  proposals: Proposal[],
  items: Item[]
): ValidateProposalsResult {
  const valid: Proposal[] = [];
  let discardedCount = 0;
  const itemsById = new Map(items.map((item) => [item.id, item]));

  for (const proposal of proposals) {
    if (!proposal || typeof proposal !== "object") {
      discardedCount += 1;
      continue;
    }

    if (
      typeof proposal.id !== "string" ||
      proposal.id.trim().length === 0 ||
      !ALLOWED_KINDS.has(proposal.kind)
    ) {
      discardedCount += 1;
      continue;
    }

    if (
      proposal.decision !== null &&
      !ALLOWED_DECISIONS.has(proposal.decision)
    ) {
      discardedCount += 1;
      continue;
    }

    if (
      typeof proposal.content !== "string" ||
      proposal.content.trim().length === 0 ||
      proposal.content.length > MAX_PROPOSAL_CONTENT_CHARS
    ) {
      discardedCount += 1;
      continue;
    }

    if (
      typeof proposal.reason !== "string" ||
      proposal.reason.trim().length === 0
    ) {
      discardedCount += 1;
      continue;
    }

    if (proposal.relatedItemId !== null) {
      if (typeof proposal.relatedItemId !== "string") {
        discardedCount += 1;
        continue;
      }
      const target = itemsById.get(proposal.relatedItemId);
      if (!target) {
        discardedCount += 1;
        continue;
      }
      // Reject proposals trying to reword or mark-exclusion an existing client-derived item.
      if (
        CLIENT_DERIVED_ORIGINS.has(target.origin) &&
        (proposal.kind === "reword" || proposal.kind === "mark_exclusion")
      ) {
        discardedCount += 1;
        continue;
      }
    }

    if (proposal.quote !== null) {
      if (
        typeof proposal.quote !== "string" ||
        proposal.quote.trim().length === 0 ||
        !originalText.includes(proposal.quote)
      ) {
        discardedCount += 1;
        continue;
      }
    }

    valid.push({
      id: proposal.id.trim(),
      kind: proposal.kind,
      decision: proposal.decision,
      content: proposal.content.trim(),
      reason: proposal.reason.trim(),
      relatedItemId: proposal.relatedItemId,
      quote: proposal.quote,
      status:
        proposal.status === "accepted" || proposal.status === "rejected"
          ? proposal.status
          : "pending"
    });
  }

  return { valid, discardedCount };
}

export function countInvalidProposalQuotes(
  originalText: string,
  proposals: Proposal[]
): number {
  let droppedQuotes = 0;
  for (const proposal of proposals) {
    if (
      proposal &&
      typeof proposal.quote === "string" &&
      proposal.quote.trim().length > 0 &&
      !originalText.includes(proposal.quote)
    ) {
      droppedQuotes += 1;
    }
  }
  return droppedQuotes;
}

export function editChatProposal(
  proposals: Proposal[],
  proposalId: string,
  patch: { content?: string; reason?: string }
): Proposal[] {
  return proposals.map((proposal) => {
    if (proposal.id !== proposalId) {
      return proposal;
    }
    const nextContent =
      patch.content !== undefined && patch.content.trim().length > 0
        ? patch.content.trim().slice(0, MAX_PROPOSAL_CONTENT_CHARS)
        : proposal.content;
    const nextReason =
      patch.reason !== undefined && patch.reason.trim().length > 0
        ? patch.reason.trim()
        : proposal.reason;
    return {
      ...proposal,
      content: nextContent,
      reason: nextReason
    };
  });
}

export function rejectChatProposal(
  proposals: Proposal[],
  proposalId: string
): Proposal[] {
  return proposals.map((proposal) =>
    proposal.id === proposalId ? { ...proposal, status: "rejected" } : proposal
  );
}

export interface AcceptChatProposalResult {
  ok: boolean;
  message?: string;
  items: Item[];
  questions: Question[];
  proposals: Proposal[];
  history: HistoryEntry[];
  addedItem?: Item;
  addedQuestionText?: string;
}

/**
 * Applies a pending AI conversation proposal cleanly without mutating any client-derived item.
 * Accepted item proposals always receive origin "ai_suggestion", label "unclear" (I10),
 * and quote null, so they never enter confirmed brief decision fields automatically.
 */
export function acceptChatProposal(params: {
  requestText: string;
  items: Item[];
  questions: Question[];
  proposals: Proposal[];
  history: HistoryEntry[];
  proposalId: string;
}): AcceptChatProposalResult {
  const target = params.proposals.find((p) => p.id === params.proposalId);
  if (!target) {
    return {
      ok: false,
      message: "Proposal could not be found.",
      items: params.items,
      questions: params.questions,
      proposals: params.proposals,
      history: params.history
    };
  }
  if (target.status !== "pending") {
    return {
      ok: false,
      message: "This proposal has already been handled.",
      items: params.items,
      questions: params.questions,
      proposals: params.proposals,
      history: params.history
    };
  }

  const nextProposals = params.proposals.map((p) =>
    p.id === target.id ? { ...p, status: "accepted" as const } : p
  );

  if (target.kind === "add_question") {
    if (params.questions.length >= MAX_PROPOSAL_QUESTIONS) {
      return {
        ok: false,
        message: "Question limit (7) reached. Remove a question before accepting.",
        items: params.items,
        questions: params.questions,
        proposals: params.proposals,
        history: params.history
      };
    }
    let qNum = params.questions.length + 1;
    while (params.questions.some((q) => q.id === `CQ${qNum}`)) {
      qNum += 1;
    }
    const related = target.relatedItemId
      ? params.items.find((i) => i.id === target.relatedItemId)
      : undefined;
    const newQuestion: Question = {
      id: `CQ${qNum}`,
      decision: target.decision ?? related?.decision ?? "FEATURES",
      itemId: target.relatedItemId,
      text: target.content,
      priority: params.questions.length + 1,
      riskLevel: null,
      riskReasons: []
    };
    const nextQuestions = [...params.questions, newQuestion];

    return {
      ok: true,
      items: params.items,
      questions: nextQuestions,
      proposals: nextProposals,
      history: params.history,
      addedQuestionText: target.content
    };
  }

  const related = target.relatedItemId
    ? params.items.find((i) => i.id === target.relatedItemId)
    : undefined;
  const seq = getNextHistorySeq(params.history);
  let newIdNum = seq;
  while (params.items.some((item) => item.id === `AIS-${newIdNum}`)) {
    newIdNum += 1;
  }
  const newItemId = `AIS-${newIdNum}`;

  const titlePrefix =
    target.kind === "flag_for_review"
      ? "Review needed: "
      : target.kind === "mark_exclusion"
        ? "Possible exclusion: "
        : "";

  const newItem: Item = {
    id: newItemId,
    decision: target.decision ?? related?.decision ?? "FEATURES",
    category:
      target.kind === "mark_exclusion" ? "exclusion_suggestion" : "ai_suggestion",
    label: "unclear",
    isExclusion: false,
    title: `${titlePrefix}${target.content}`,
    quote: null,
    spans: [],
    reason: `AI suggestion (not confirmed by the client): ${target.reason}`,
    flags: [],
    followUp: null,
    origin: "ai_suggestion",
    source: "ai",
    aiNote: target.reason,
    note: target.reason,
    dismissed: false,
    risk: null
  };

  const rankedItems = applyRiskRanking([...params.items, newItem]);
  const storedNewItem =
    rankedItems.find((item) => item.id === newItemId) ?? newItem;
  const customQuestions = params.questions.filter((q) => q.id.startsWith("CQ"));
  const rebuiltQuestions = buildQuestions(params.requestText, rankedItems).slice(
    0,
    Math.max(0, MAX_PROPOSAL_QUESTIONS - customQuestions.length)
  );
  const nextQuestions = [...rebuiltQuestions, ...customQuestions];
  const entry: HistoryEntry = {
    seq,
    kind: "user_edit",
    itemId: storedNewItem.id,
    before: null,
    after: storedNewItem
  };

  return {
    ok: true,
    items: rankedItems,
    questions: nextQuestions,
    proposals: nextProposals,
    history: [...params.history, entry],
    addedItem: storedNewItem
  };
}

export const applyAcceptedProposal = acceptChatProposal;
