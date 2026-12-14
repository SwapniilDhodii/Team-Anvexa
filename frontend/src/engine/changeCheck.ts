import {
  CHANGE_FINDING_KIND_LABELS,
  REPLACEMENT_CUES
} from "../data/normalisationRules";
import { extractItemsForSourceText } from "./analyse";
import { getNextHistorySeq } from "./history";
import { checkInvariantI9, verifyItemQuoteInTexts } from "./invariants";
import { compareDecisionItems } from "./normalise";
import { buildQuestions } from "./questions";
import { applyRiskRanking, evaluateItemRisk } from "./risk";
import { segmentText } from "./segment";
import type {
  AnalysisMode,
  Candidate,
  ChangeFinding,
  ChangeFindingKind,
  HistoryEntry,
  Item,
  Question,
  SourceTextEntry,
  TextId
} from "./types";
import { validateMessageInput } from "./validate";

export interface ChangeCheckAnalysisResult {
  ok: boolean;
  message: string | null;
  mode: AnalysisMode;
  texts: SourceTextEntry[];
  messageTextId: TextId | null;
  baselineSnapshot: Item[];
  findings: ChangeFinding[];
  checks: {
    quotesFound: number;
    quotesTotal: number;
    downgraded: number;
    rejectedCandidates: number;
  };
}

export interface AcceptChangeResult {
  ok: boolean;
  message: string | null;
  texts: SourceTextEntry[];
  items: Item[];
  questions: Question[];
  findings: ChangeFinding[];
  history: HistoryEntry[];
  acceptedItem: Item | null;
}

const UNCERTAINTY_FLAG_TYPES = new Set([
  "conditional",
  "vague",
  "approximate",
  "relative_date",
  "ambiguous_date",
  "pronoun",
  "negation"
]);

function cloneItemSnapshot(item: Item): Item {
  return {
    ...item,
    spans: item.spans.map((span) => ({ ...span })),
    flags: item.flags.map((flag) => ({ ...flag })),
    risk: item.risk
      ? {
          ...item.risk,
          reasons: item.risk.reasons.map((reason) => ({ ...reason }))
        }
      : null
  };
}

/**
 * Captures an immutable deep snapshot of active Confirmed items (and Confirmed exclusions)
 * at the moment Change Check runs (Section 5C step 1). Subsequent edits cannot mutate it.
 */
export function captureBaselineSnapshot(items: Item[]): Item[] {
  return items
    .filter((item) => !item.dismissed && item.label === "confirmed")
    .map(cloneItemSnapshot);
}

function nextMessageTextId(texts: SourceTextEntry[]): { id: TextId; number: number } {
  const count = texts.filter((t) => t.id.startsWith("message-")).length + 1;
  return { id: `message-${count}` as TextId, number: count };
}

function nextFollowupItemId(items: Item[]): string {
  const maxNum = items.reduce((max, item) => {
    const match = item.id.match(/^I(\d+)$/);
    if (!match) {
      return max;
    }
    return Math.max(max, Number.parseInt(match[1], 10));
  }, 0);
  return `I${maxNum + 1}`;
}

function escapeRegExpText(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textMatchesBaselineCueTarget(fragmentLower: string, baselineItem: Item): boolean {
  const quoteLower = baselineItem.quote?.toLowerCase().trim();
  const titleLower = baselineItem.title.toLowerCase().trim();
  if (quoteLower && fragmentLower.includes(quoteLower)) {
    return true;
  }
  if (titleLower && fragmentLower.includes(titleLower)) {
    return true;
  }
  return false;
}

interface ReplacementResolution {
  replacedItemId: string | null;
  baselineItem: Item;
  replacementCandidate: Item;
}

function findReplacementPairFromClause(
  clauseText: string,
  clauseStart: number,
  baselineConfirmed: Item[],
  clauseItems: Item[],
  fullMessageText: string
): ReplacementResolution | null {
  const lowerClause = clauseText.toLowerCase();
  const hasReplacementCue = REPLACEMENT_CUES.some((cue) =>
    new RegExp(`\\b${escapeRegExpText(cue)}\\b`, "i").test(lowerClause)
  );
  if (!hasReplacementCue) {
    return null;
  }

  // Case 1: Two spans merged into a contradiction item (e.g. "Change 5 pages to 8 pages").
  if (clauseItems.length === 1 && clauseItems[0].spans.length === 2) {
    const merged = clauseItems[0];
    const [spanA, spanB] = merged.spans;
    const textA = fullMessageText.slice(spanA.start, spanA.end);
    const textB = fullMessageText.slice(spanB.start, spanB.end);

    const probeA: Item = { ...merged, title: textA, quote: textA, spans: [spanA] };
    const probeB: Item = { ...merged, title: textB, quote: textB, spans: [spanB] };

    const baseMatchA = baselineConfirmed.find(
      (b) => b.decision === merged.decision && compareDecisionItems(b, probeA) === "same"
    );
    const baseMatchB = baselineConfirmed.find(
      (b) => b.decision === merged.decision && compareDecisionItems(b, probeB) === "same"
    );

    if (baseMatchA && !baseMatchB) {
      const replacementFlags = merged.flags.filter(
        (f) => f.type !== "contradiction" && f.type !== "contrast" && f.start >= spanB.start
      );
      const hasUncertainty = replacementFlags.some((f) => UNCERTAINTY_FLAG_TYPES.has(f.type));
      const cleanReplacement: Item = {
        ...merged,
        label: hasUncertainty ? "unclear" : "confirmed",
        title: textB,
        quote: textB,
        spans: [spanB],
        flags: replacementFlags,
        reason: hasUncertainty
          ? merged.reason
          : `Follow-up replacement wording stated: "${textB}".`,
        risk: null
      };
      return {
        replacedItemId: null,
        baselineItem: baseMatchA,
        replacementCandidate: {
          ...cleanReplacement,
          risk: evaluateItemRisk(cleanReplacement)
        }
      };
    }

    if (baseMatchB && !baseMatchA) {
      const replacementFlags = merged.flags.filter(
        (f) => f.type !== "contradiction" && f.type !== "contrast" && f.start >= spanA.start && f.end <= spanA.end
      );
      const hasUncertainty = replacementFlags.some((f) => UNCERTAINTY_FLAG_TYPES.has(f.type));
      const cleanReplacement: Item = {
        ...merged,
        label: hasUncertainty ? "unclear" : "confirmed",
        title: textA,
        quote: textA,
        spans: [spanA],
        flags: replacementFlags,
        reason: hasUncertainty
          ? merged.reason
          : `Follow-up replacement wording stated: "${textA}".`,
        risk: null
      };
      return {
        replacedItemId: null,
        baselineItem: baseMatchB,
        replacementCandidate: {
          ...cleanReplacement,
          risk: evaluateItemRisk(cleanReplacement)
        }
      };
    }
  }

  // Case 2: Multiple separate items extracted in the clause (e.g. "Replace contact form with booking").
  if (clauseItems.length >= 2) {
    let oldSideItem: Item | null = null;
    let matchedBaseline: Item | null = null;

    // Identify the item sitting directly after a replacement cue phrase ("instead of X", "replace X", "change X").
    const cueRegex = /\b(instead of|rather than|replace|change|switch from|swap)\s+/gi;
    cueRegex.lastIndex = 0;
    let cueMatch: RegExpExecArray | null = cueRegex.exec(lowerClause);
    const cueEnds: number[] = [];
    while (cueMatch !== null) {
      cueEnds.push(cueMatch.index + cueMatch[0].length);
      cueMatch = cueRegex.exec(lowerClause);
    }

    for (const candidateItem of clauseItems) {
      const matchingBase = baselineConfirmed.find(
        (b) => compareDecisionItems(b, candidateItem) === "same"
      );
      if (!matchingBase) {
        continue;
      }
      const itemSpan = candidateItem.spans[0];
      if (!itemSpan) {
        continue;
      }
      const relStart = itemSpan.start - clauseStart;
      const isDirectlyAfterCue = cueEnds.some(
        (cueEnd) => relStart >= cueEnd && relStart <= cueEnd + 16
      );
      const afterText = lowerClause.slice(itemSpan.end - clauseStart);
      const isRightBeforeReplacePrep = /^\s*(?:with|to|for)\b/i.test(afterText);

      if (
        isDirectlyAfterCue ||
        (isRightBeforeReplacePrep &&
          cueEnds.some((cueEnd) => cueEnd <= relStart) &&
          textMatchesBaselineCueTarget(
            lowerClause.slice(0, itemSpan.end - clauseStart),
            matchingBase
          ))
      ) {
        oldSideItem = candidateItem;
        matchedBaseline = matchingBase;
        break;
      }
    }

    if (oldSideItem && matchedBaseline) {
      const replacement = clauseItems.find((c) => c.id !== oldSideItem!.id);
      if (replacement) {
        const filteredFlags = replacement.flags.filter((f) => f.type !== "contrast");
        const hasOtherUncertainty = filteredFlags.some((f) =>
          UNCERTAINTY_FLAG_TYPES.has(f.type)
        );
        const promoted: Item =
          replacement.label === "unclear" && !hasOtherUncertainty && !replacement.flags.some((f) => f.type === "contradiction")
            ? {
                ...replacement,
                label: "confirmed",
                flags: filteredFlags,
                reason: `Replacement stated in follow-up: "${replacement.quote ?? replacement.title}".`,
                risk: null
              }
            : replacement;

        return {
          replacedItemId: oldSideItem.id,
          baselineItem: matchedBaseline,
          replacementCandidate: {
            ...promoted,
            risk: evaluateItemRisk(promoted)
          }
        };
      }
    }
  }

  return null;
}

/**
 * Rules-based baseline comparison engine (Section 5C steps 3–4).
 * Classifies each extracted follow-up item strictly by rule into:
 * `modifies`, `conflicts`, `repeats`, `new`, or `unclear` (never guessing when
 * values cannot be safely compared, and keeping all wording neutral).
 */
export function compareWithBaseline(
  baselineItems: Item[],
  newItems: Item[],
  messageText?: string
): ChangeFinding[] {
  const baselineConfirmed = baselineItems.filter(
    (item) => !item.dismissed && item.label === "confirmed"
  );
  const findings: ChangeFinding[] = [];
  const consumedNewItemIds = new Set<string>();
  const replacementOverrides = new Map<
    string,
    { baselineItem: Item; replacementItem: Item }
  >();

  // 1. Resolve explicit replacement cues ("instead of", "change X to", "replace", "rather than").
  if (messageText !== undefined && messageText.length > 0) {
    const sentences = segmentText(messageText);
    for (const sentence of sentences) {
      for (const clause of sentence.clauses) {
        const clauseItems = newItems.filter((item) =>
          item.spans.some((s) => s.start < clause.end && s.end > clause.start)
        );
        const resolution = findReplacementPairFromClause(
          clause.text,
          clause.start,
          baselineConfirmed,
          clauseItems,
          messageText
        );
        if (resolution) {
          if (resolution.replacedItemId) {
            consumedNewItemIds.add(resolution.replacedItemId);
          }
          const keyId =
            clauseItems.length === 1
              ? clauseItems[0].id
              : resolution.replacementCandidate.id;
          replacementOverrides.set(keyId, {
            baselineItem: resolution.baselineItem,
            replacementItem: resolution.replacementCandidate
          });
        }
      }
    }
  } else {
    // Two-arg call fallback: match contrast cue siblings against baseline items.
    for (const item of newItems) {
      const hasContrastOrCue = item.flags.some(
        (f) => f.type === "contrast" || REPLACEMENT_CUES.some((cue) => f.text.toLowerCase().includes(cue))
      );
      if (!hasContrastOrCue) {
        continue;
      }
      const siblingBaseMatch = newItems.find(
        (other) =>
          other.id !== item.id &&
          baselineConfirmed.some((b) => compareDecisionItems(b, other) === "same")
      );
      if (siblingBaseMatch) {
        const baseTarget = baselineConfirmed.find(
          (b) => compareDecisionItems(b, siblingBaseMatch) === "same"
        )!;
        consumedNewItemIds.add(siblingBaseMatch.id);
        const filteredFlags = item.flags.filter((f) => f.type !== "contrast");
        const hasUncertainty = filteredFlags.some((f) => UNCERTAINTY_FLAG_TYPES.has(f.type));
        const normalizedItem: Item =
          item.label === "unclear" && !hasUncertainty
            ? { ...item, label: "confirmed", flags: filteredFlags, risk: null }
            : item;
        replacementOverrides.set(item.id, {
          baselineItem: baseTarget,
          replacementItem: { ...normalizedItem, risk: evaluateItemRisk(normalizedItem) }
        });
      }
    }
  }

  // 2. Classify each extracted follow-up item strictly by rule priority.
  for (const rawNewItem of newItems) {
    if (rawNewItem.dismissed || consumedNewItemIds.has(rawNewItem.id)) {
      continue;
    }

    const repOverride = replacementOverrides.get(rawNewItem.id);
    if (repOverride) {
      const { baselineItem, replacementItem } = repOverride;
      const isStillUnclear = replacementItem.label === "unclear";
      const kind: ChangeFindingKind = isStillUnclear ? "unclear" : "modifies";
      findings.push({
        id: `CF-${findings.length + 1}`,
        kind,
        newItem: replacementItem,
        relatedItemId: baselineItem.id,
        explanation: isStillUnclear
          ? `Replacement wording references "${baselineItem.title}", but the new wording ("${replacementItem.quote ?? replacementItem.title}") is unclear: ${replacementItem.reason}`
          : `Replacement wording indicates updating "${baselineItem.title}" to "${replacementItem.title}".`,
        status: "pending"
      });
      continue;
    }

    const sameDecisionBaseline = baselineConfirmed.filter(
      (b) => b.decision === rawNewItem.decision
    );

    // Check explicit exclusion flips or exact repeats first, while never guessing when Unclear.
    let matchedRepeat: Item | null = null;
    let matchedConflict: { item: Item; kind: "different" | "exclusion_conflict" } | null = null;
    let hasIncomparableBaseline = false;
    let firstIncomparableBaseline: Item | null = null;

    for (const base of sameDecisionBaseline) {
      const outcome = compareDecisionItems(base, rawNewItem);
      if (outcome === "exclusion_conflict") {
        matchedConflict = { item: base, kind: "exclusion_conflict" };
        break;
      }
      if (outcome === "same") {
        matchedRepeat = base;
        break;
      }
      if (outcome === "different" && !matchedConflict) {
        matchedConflict = { item: base, kind: "different" };
      } else if (outcome === "incomparable" && !firstIncomparableBaseline) {
        hasIncomparableBaseline = true;
        firstIncomparableBaseline = base;
      }
    }

    // Rule: Unclear items stay "unclear" unless an explicit Confirmed-vs-Confirmed conflict/repeat exists;
    // vague values like "affordable" or "soon" must never be guessed as "conflicts".
    if (rawNewItem.label === "unclear") {
      const related =
        matchedConflict?.kind === "exclusion_conflict"
          ? matchedConflict.item
          : matchedRepeat ?? matchedConflict?.item ?? firstIncomparableBaseline ?? sameDecisionBaseline[0] ?? null;

      findings.push({
        id: `CF-${findings.length + 1}`,
        kind: "unclear",
        newItem: rawNewItem,
        relatedItemId: related?.id ?? null,
        explanation: `This point is unclear and cannot be settled automatically: ${rawNewItem.reason}`,
        status: "pending"
      });
      continue;
    }

    if (matchedConflict) {
      const base = matchedConflict.item;
      const explanation =
        matchedConflict.kind === "exclusion_conflict"
          ? rawNewItem.isExclusion
            ? `"${rawNewItem.title}" excludes an item that was confirmed as included in the baseline ("${base.title}").`
            : `"${rawNewItem.title}" requests an item that was excluded in the baseline ("${base.title}").`
          : `"${rawNewItem.title}" differs from the confirmed baseline detail "${base.title}".`;

      findings.push({
        id: `CF-${findings.length + 1}`,
        kind: "conflicts",
        newItem: rawNewItem,
        relatedItemId: base.id,
        explanation,
        status: "pending"
      });
      continue;
    }

    if (matchedRepeat) {
      findings.push({
        id: `CF-${findings.length + 1}`,
        kind: "repeats",
        newItem: rawNewItem,
        relatedItemId: matchedRepeat.id,
        explanation: `Matches the confirmed detail already recorded in the baseline ("${matchedRepeat.title}").`,
        status: "pending"
      });
      continue;
    }

    // If a confirmed detail exists for the same decision and cannot be compared safely, return "unclear".
    if (hasIncomparableBaseline && firstIncomparableBaseline && rawNewItem.decision !== "FEATURES") {
      findings.push({
        id: `CF-${findings.length + 1}`,
        kind: "unclear",
        newItem: rawNewItem,
        relatedItemId: firstIncomparableBaseline.id,
        explanation: `Cannot compare "${rawNewItem.title}" reliably against the baseline "${firstIncomparableBaseline.title}". Please review manually.`,
        status: "pending"
      });
      continue;
    }

    // Otherwise, this is a confirmed item (such as a deliverable, feature, or page) not present in baseline.
    findings.push({
      id: `CF-${findings.length + 1}`,
      kind: "new",
      newItem: rawNewItem,
      relatedItemId: null,
      explanation: `Adds "${rawNewItem.title}" (${rawNewItem.decision}), which is not present in the baseline.`,
      status: "pending"
    });
  }

  return findings;
}

/**
 * Analyses a follow-up client message against a captured baseline snapshot
 * through the exact same extraction + quote-check pipeline (Section 5C).
 */
export function analyseFollowupMessage(
  texts: SourceTextEntry[],
  baselineItems: Item[],
  message: string,
  candidates?: Candidate[]
): ChangeCheckAnalysisResult {
  const snapshot = captureBaselineSnapshot(baselineItems);
  const validation = validateMessageInput(message);

  if (!validation.ok) {
    return {
      ok: false,
      message: validation.message,
      mode: candidates ? "ai_assisted" : "rules_only",
      texts: [...texts],
      messageTextId: null,
      baselineSnapshot: snapshot,
      findings: [],
      checks: { quotesFound: 0, quotesTotal: 0, downgraded: 0, rejectedCandidates: 0 }
    };
  }

  const { id: messageTextId, number: messageNum } = nextMessageTextId(texts);
  const nextTexts: SourceTextEntry[] = [
    ...texts,
    { id: messageTextId, label: `Follow-up message ${messageNum}`, text: message }
  ];

  const extracted = extractItemsForSourceText(message, {
    textId: messageTextId,
    origin: "client_followup",
    candidates
  });

  const rawFindings = compareWithBaseline(snapshot, extracted.items, message);
  let extraDowngraded = extracted.downgraded;

  const verifiedFindings = rawFindings.map((finding) => {
    let candidateItem: Item = {
      ...finding.newItem,
      origin: "client_followup"
    };

    if (!verifyItemQuoteInTexts(nextTexts, candidateItem)) {
      if (candidateItem.label === "confirmed") {
        extraDowngraded += 1;
      }
      candidateItem = {
        ...candidateItem,
        label: "unclear",
        isExclusion: false,
        reason: "Quote could not be verified inside the follow-up message; marked Unclear."
      };
      return {
        ...finding,
        kind: "unclear" as const,
        newItem: {
          ...candidateItem,
          risk: evaluateItemRisk(candidateItem)
        },
        explanation:
          "Quote could not be verified inside the follow-up message; kept Unclear for review."
      };
    }

    return {
      ...finding,
      newItem: {
        ...candidateItem,
        risk: evaluateItemRisk(candidateItem)
      }
    };
  });

  const quotedFindingItems = verifiedFindings
    .map((f) => f.newItem)
    .filter((i) => i.quote !== null);
  const quotesFound = quotedFindingItems.filter((i) =>
    verifyItemQuoteInTexts(nextTexts, i)
  ).length;

  return {
    ok: true,
    message: null,
    mode: extracted.mode,
    texts: nextTexts,
    messageTextId,
    baselineSnapshot: snapshot,
    findings: verifiedFindings,
    checks: {
      quotesFound,
      quotesTotal: quotedFindingItems.length,
      downgraded: extraDowngraded,
      rejectedCandidates: extracted.rejectedCandidates
    }
  };
}

/**
 * Dismisses a pending ChangeFinding without mutating items, texts, history, or baseline.
 */
export function dismissChangeFinding(
  findings: ChangeFinding[],
  findingId: string
): ChangeFinding[] {
  return findings.map((finding) =>
    finding.id === findingId && finding.status === "pending"
      ? { ...finding, status: "dismissed" }
      : finding
  );
}

/**
 * Applies ONE user-accepted ChangeFinding (Section 5C step 5), enforcing Invariants
 * I1, I7, I8, I9, appending a `HistoryEntry`, and recomputing risk and questions.
 */
export function acceptChangeFinding(params: {
  texts: SourceTextEntry[];
  items: Item[];
  findings: ChangeFinding[];
  history: HistoryEntry[];
  findingId: string;
}): AcceptChangeResult {
  const { texts, items, findings, history, findingId } = params;
  const requestText = texts.find((t) => t.id === "request")?.text ?? texts[0]?.text ?? "";
  const finding = findings.find((f) => f.id === findingId);

  if (!finding || finding.status !== "pending") {
    return {
      ok: false,
      message: "Change finding is not pending.",
      texts,
      items,
      questions: buildQuestions(requestText, items),
      findings,
      history,
      acceptedItem: null
    };
  }

  let candidateItem: Item = {
    ...finding.newItem,
    origin: "client_followup",
    dismissed: false
  };

  if (candidateItem.label === "confirmed" && !checkInvariantI9(texts, candidateItem)) {
    candidateItem = {
      ...candidateItem,
      label: "unclear",
      isExclusion: false,
      reason: "Quote could not be verified inside follow-up message; kept as Unclear."
    };
  }

  let targetToReplace: Item | null = null;
  if (finding.relatedItemId) {
    targetToReplace =
      items.find((i) => i.id === finding.relatedItemId && !i.dismissed) ?? null;
  }

  if (!targetToReplace) {
    const unresolvedMissing = items.find(
      (i) => !i.dismissed && i.decision === candidateItem.decision && i.label === "missing"
    );
    if (unresolvedMissing) {
      targetToReplace = unresolvedMissing;
    } else if (candidateItem.decision !== "FEATURES") {
      targetToReplace =
        items.find(
          (i) => !i.dismissed && i.decision === candidateItem.decision && i.label === "unclear"
        ) ?? null;
    }
  }

  const assignedId = targetToReplace ? targetToReplace.id : nextFollowupItemId(items);
  const itemWithId: Item = {
    ...candidateItem,
    id: assignedId
  };
  const evaluatedItem: Item = {
    ...itemWithId,
    risk: evaluateItemRisk(itemWithId)
  };

  const nextRawItems = targetToReplace
    ? items.map((item) => (item.id === targetToReplace!.id ? evaluatedItem : item))
    : [...items, evaluatedItem];

  const rankedItems = applyRiskRanking(nextRawItems);
  const finalStoredItem =
    rankedItems.find((item) => item.id === evaluatedItem.id) ?? evaluatedItem;

  const historyEntry: HistoryEntry = {
    seq: getNextHistorySeq(history),
    kind: "change_accepted",
    itemId: finalStoredItem.id,
    before: targetToReplace ? cloneItemSnapshot(targetToReplace) : null,
    after: finalStoredItem
  };

  const nextFindings = findings.map((f) =>
    f.id === findingId ? { ...f, status: "accepted" as const } : f
  );

  return {
    ok: true,
    message: null,
    texts,
    items: rankedItems,
    questions: buildQuestions(requestText, rankedItems),
    findings: nextFindings,
    history: [...history, historyEntry],
    acceptedItem: finalStoredItem
  };
}

/**
 * Generates a neutral, copyable plain-text summary of Change Check findings (Section 5C step 6).
 */
export function buildChangeSummaryText(
  findings: ChangeFinding[],
  baselineItems: Item[]
): string {
  const baselineById = new Map(baselineItems.map((item) => [item.id, item]));
  const lines: string[] = ["CHANGE CHECK SUMMARY (working review, not a contract)", ""];

  if (findings.length === 0) {
    lines.push("No requirement details detected in this follow-up message.");
    return lines.join("\n");
  }

  for (const finding of findings) {
    const kindLabel = CHANGE_FINDING_KIND_LABELS[finding.kind];
    const baselineRef = finding.relatedItemId
      ? baselineById.get(finding.relatedItemId)
      : undefined;

    lines.push(`[${kindLabel}] ${finding.newItem.decision}: ${finding.newItem.title}`);
    lines.push(`New quote: ${finding.newItem.quote ? `"${finding.newItem.quote}"` : "None"}`);
    if (baselineRef) {
      lines.push(
        `Baseline detail: ${baselineRef.title}${baselineRef.quote ? ` (Quote: "${baselineRef.quote}")` : ""}`
      );
    }
    lines.push(`Explanation: ${finding.explanation}`);
    lines.push(`Status: ${finding.status}`);
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}
