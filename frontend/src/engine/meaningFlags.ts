import { NUMBER_WORDS, RELATIVE_DATE_PHRASES } from "../data/cueLists";
import { VAGUE_LEXICON, type VagueLexiconEntry } from "../data/vagueLexicon";
import {
  cueToFlag,
  detectExclusionPatternForSpan,
  findContainingClause,
  findContainingSentence,
  findOverlappingClauses,
  findPhraseMatches,
  type DetectedCues
} from "./cues";
import type { QuoteCheckCandidate } from "./quoteCheck";
import type { Sentence } from "./segment";
import type { DecisionId, Flag, ItemSource } from "./types";

export interface FlaggedCandidate extends QuoteCheckCandidate {
  isContradiction?: boolean;
  source?: ItemSource;
  aiNote?: string | null;
}

const NUMBER_WORDS_ALT = Object.keys(NUMBER_WORDS).join("|");
const FOLLOWING_NUMBER_PATTERN = new RegExp(
  `^\\s*(?:[$₹£€]\\s*)?(?:\\d|${NUMBER_WORDS_ALT}\\b)`,
  "i"
);
const PAGE_UNIT_AFTER_PATTERN = /^\s*(?:pages?|sections?)\b/i;
const REVISION_UNIT_AFTER_PATTERN = /^\s*(?:revisions?|rounds?)\b/i;

function spansOverlap(
  a: { start: number; end: number },
  b: { start: number; end: number }
): boolean {
  return a.start < b.end && a.end > b.start;
}

function addFlagIfNew(flags: Flag[], nextFlag: Flag): void {
  const duplicate = flags.some(
    (f) => f.type === nextFlag.type && f.start === nextFlag.start && f.end === nextFlag.end
  );
  if (!duplicate) {
    flags.push(nextFlag);
  }
}

/**
 * Finds all VagueLexicon matches in `text` while filtering approximators that are
 * not followed by a number (e.g., "About page" vs "about 5 pages").
 */
function findValidVagueHits(
  text: string
): Array<{ entry: VagueLexiconEntry; text: string; start: number; end: number }> {
  const terms = VAGUE_LEXICON.map((v) => v.term);
  const matches = findPhraseMatches(text, terms, 0);
  const hits: Array<{ entry: VagueLexiconEntry; text: string; start: number; end: number }> = [];

  for (const m of matches) {
    const entry = VAGUE_LEXICON.find((v) => v.term.toLowerCase() === m.term.toLowerCase());
    if (!entry) {
      continue;
    }

    if (entry.requiresFollowingNumber) {
      const after = text.slice(m.end);
      if (!FOLLOWING_NUMBER_PATTERN.test(after)) {
        continue;
      }
    }

    hits.push({
      entry,
      text: m.text,
      start: m.start,
      end: m.end
    });
  }

  return hits;
}

/**
 * Chooses the appropriate decision for a vague quantity word based on nearby units.
 */
function resolveVagueDecision(
  text: string,
  sentences: Sentence[],
  entry: VagueLexiconEntry,
  start: number,
  end: number
): DecisionId {
  if (entry.category !== "quantity") {
    return entry.decision;
  }

  const clause = findContainingClause(sentences, { start, end });
  const after = clause ? text.slice(end, clause.end) : text.slice(end, Math.min(text.length, end + 25));

  if (PAGE_UNIT_AFTER_PATTERN.test(after)) {
    return "PAGES";
  }
  if (REVISION_UNIT_AFTER_PATTERN.test(after)) {
    return "REVISIONS";
  }
  if (entry.term === "few" || entry.term === "several" || entry.term === "a couple" || entry.term === "a couple of") {
    return PAGE_UNIT_AFTER_PATTERN.test(after) ? "PAGES" : "FEATURES";
  }

  return entry.decision;
}

/**
 * Attaches Check B cue flags (negation, conditional, contrast, pronoun) that apply
 * to a candidate span based on its containing clause and sentence.
 */
function attachCueFlags(
  candidate: FlaggedCandidate,
  sentences: Sentence[],
  cues: DetectedCues
): void {
  const span = candidate.spans[0];
  if (!span) {
    return;
  }

  const overlappingClauses = findOverlappingClauses(sentences, span);
  const sentence = findContainingSentence(sentences, span);

  const inTargetClause = (cueStart: number, cueEnd: number): boolean =>
    (cueStart < span.end && cueEnd > span.start) ||
    overlappingClauses.some((clause) => cueStart >= clause.start && cueEnd <= clause.end);

  // Negation in overlapping clause (non-exclusions become Unclear per §9.7 rule 4).
  if (!candidate.isExclusion) {
    for (const neg of cues.negations) {
      if (inTargetClause(neg.start, neg.end)) {
        addFlagIfNew(candidate.flags, cueToFlag(neg));
      }
    }
  }

  // Conditionals inside span/clause, or earlier in the same sentence ("If budget allows, add...").
  for (const cond of cues.conditionals) {
    const inClause = inTargetClause(cond.start, cond.end);
    const precedesInSentence =
      sentence !== null &&
      cond.start >= sentence.start &&
      cond.end <= sentence.end &&
      cond.end <= span.start;

    if (inClause || precedesInSentence) {
      addFlagIfNew(candidate.flags, cueToFlag(cond));
    }
  }

  // Contrast cues in overlapping clause (e.g., "actually around eight").
  for (const con of cues.contrasts) {
    if (inTargetClause(con.start, con.end)) {
      addFlagIfNew(candidate.flags, cueToFlag(con));
    }
  }

  // Unresolved pronouns in overlapping clause.
  for (const pro of cues.pronouns) {
    if (inTargetClause(pro.start, pro.end)) {
      addFlagIfNew(candidate.flags, cueToFlag(pro));
    }
  }
}

function getVagueCategoryLabel(entry: VagueLexiconEntry): string {
  switch (entry.category) {
    case "style":
      return "style";
    case "time":
      return "date";
    case "cost":
      return "budget";
    case "quantity":
    case "approximators":
      return "quantity";
    default:
      return "constraint";
  }
}

/**
 * Merges conflicting candidates for the same decision into a single contradiction
 * candidate holding both spans so both quotes are highlighted and asked about.
 */
function detectAndMergeContradictions(candidates: FlaggedCandidate[]): FlaggedCandidate[] {
  const consumedIndices = new Set<number>();
  const contradictionItems: FlaggedCandidate[] = [];

  // 1. Conflicting normalized values within the same decision (e.g., 3 pages vs 6 pages).
  const decisionsWithValues: DecisionId[] = [
    "PAGES",
    "DEADLINE",
    "BUDGET",
    "REVISIONS",
    "CONTENT"
  ];

  for (const decision of decisionsWithValues) {
    const indices: number[] = [];
    candidates.forEach((c, idx) => {
      if (!consumedIndices.has(idx) && c.decision === decision && c.normalizedValue) {
        indices.push(idx);
      }
    });

    if (indices.length < 2) {
      continue;
    }

    const firstIdx = indices[0];
    const first = candidates[firstIdx];
    const conflictingIdx = indices.find(
      (idx) => candidates[idx].normalizedValue !== first.normalizedValue
    );

    if (conflictingIdx !== undefined) {
      const second = candidates[conflictingIdx];
      consumedIndices.add(firstIdx);
      consumedIndices.add(conflictingIdx);

      const mergedFlags: Flag[] = [...first.flags];
      for (const f of second.flags) {
        addFlagIfNew(mergedFlags, f);
      }

      const spanA = first.spans[0];
      const spanB = second.spans[0];
      const contradictionFlag: Flag = {
        type: "contradiction",
        text: `${first.quote} / ${second.quote}`,
        start: spanA.start,
        end: spanA.end,
        note: `Contradiction: "${first.quote}" conflicts with "${second.quote}".`
      };
      addFlagIfNew(mergedFlags, contradictionFlag);

      contradictionItems.push({
        decision,
        category: first.category,
        isExclusion: false,
        isContradiction: true,
        title: `${first.title} vs ${second.title}`,
        quote: `"${first.quote}" vs "${second.quote}"`,
        spans: [spanA, spanB],
        reason: `Conflicting details found: "${first.quote}" and "${second.quote}".`,
        flags: mergedFlags,
        followUp: null,
        quoteCheckFailed: first.quoteCheckFailed || second.quoteCheckFailed
      });
    }
  }

  // 2. Positive requirement + exclusion for the same feature or deliverable key ("no login" + "login").
  const keyGroups = new Map<string, number[]>();
  candidates.forEach((c, idx) => {
    if (consumedIndices.has(idx) || !c.distinctKey) {
      return;
    }
    const groupKey = `${c.decision}:${c.distinctKey}`;
    const list = keyGroups.get(groupKey) ?? [];
    list.push(idx);
    keyGroups.set(groupKey, list);
  });

  for (const indices of keyGroups.values()) {
    const posIdx = indices.find((idx) => !candidates[idx].isExclusion);
    const negIdx = indices.find((idx) => candidates[idx].isExclusion);
    if (posIdx === undefined || negIdx === undefined) {
      continue;
    }

    const pos = candidates[posIdx];
    const neg = candidates[negIdx];
    consumedIndices.add(posIdx);
    consumedIndices.add(negIdx);

    const spanA = pos.spans[0];
    const spanB = neg.spans[0];
    const mergedFlags: Flag[] = [...pos.flags];
    for (const f of neg.flags) {
      if (f.type !== "negation") {
        addFlagIfNew(mergedFlags, f);
      }
    }
    addFlagIfNew(mergedFlags, {
      type: "contradiction",
      text: `${pos.quote} / ${neg.quote}`,
      start: spanA.start,
      end: spanA.end,
      note: `Contradiction: "${pos.quote}" conflicts with "${neg.quote}".`
    });

    contradictionItems.push({
      decision: pos.decision,
      category: pos.category,
      isExclusion: false,
      isContradiction: true,
      title: `${pos.title} (conflicting)`,
      quote: `"${pos.quote}" vs "${neg.quote}"`,
      spans: [spanA, spanB],
      reason: `Conflicting statements: "${pos.quote}" and "${neg.quote}".`,
      flags: mergedFlags,
      followUp: null,
      quoteCheckFailed: pos.quoteCheckFailed || neg.quoteCheckFailed
    });
  }

  const remaining = candidates.filter((_, idx) => !consumedIndices.has(idx));
  const combined = [...remaining, ...contradictionItems];
  combined.sort((a, b) => (a.spans[0]?.start ?? 0) - (b.spans[0]?.start ?? 0));
  return combined;
}

/**
 * Attaches meaning flags (Check B + vagueLexicon) to extracted candidates, creates
 * standalone Unclear items for standalone vague terms or unattached pronouns, and
 * detects same-decision contradictions (Section 9.6).
 */
export function applyMeaningFlags(
  text: string,
  sentences: Sentence[],
  cues: DetectedCues,
  candidates: QuoteCheckCandidate[]
): FlaggedCandidate[] {
  const working: FlaggedCandidate[] = candidates.map((c) => ({
    ...c,
    flags: [...c.flags]
  }));

  const vagueHits = findValidVagueHits(text);

  // 1. Attach matching-decision vague/approximator flags to existing candidates,
  //    or create standalone Unclear items when the vague term stands on its own.
  for (const hit of vagueHits) {
    const decision = resolveVagueDecision(text, sentences, hit.entry, hit.start, hit.end);
    const hitSpan = { start: hit.start, end: hit.end };
    const hitFlag: Flag = {
      type: hit.entry.flagType,
      text: hit.text,
      start: hit.start,
      end: hit.end,
      note: hit.entry.note
    };

    // Check if an existing candidate for the same decision already contains this hit.
    const enclosingCandidate = working.find(
      (c) =>
        c.decision === decision &&
        c.spans.some((s) => hit.start >= s.start && hit.end <= s.end)
    );

    if (enclosingCandidate) {
      addFlagIfNew(enclosingCandidate.flags, hitFlag);
      continue;
    }

    // Also avoid duplicating if another candidate in the same clause & decision is directly modified.
    const hitClause = findContainingClause(sentences, hitSpan);
    const modifiedCandidate = working.find((c) => {
      if (c.decision !== decision || c.spans.length === 0) {
        return false;
      }
      if (c.spans.some((s) => spansOverlap(s, hitSpan))) {
        return true;
      }
      if (!hitClause) {
        return false;
      }
      return c.spans.some(
        (s) =>
          s.start >= hitClause.start &&
          s.end <= hitClause.end &&
          hit.entry.flagType === "approximate"
      );
    });

    if (modifiedCandidate) {
      addFlagIfNew(modifiedCandidate.flags, hitFlag);
      continue;
    }

    // Create standalone Unclear item for the vague term (e.g., "modern", "quickly", "cheap").
    working.push({
      decision,
      category: getVagueCategoryLabel(hit.entry),
      isExclusion: false,
      title: hit.text,
      quote: hit.text,
      spans: [hitSpan],
      reason: hit.entry.note,
      flags: [hitFlag],
      followUp: null
    });
  }

  // 2. Attach Check B cue flags (negation, conditional, contrast, pronoun) to all candidates.
  for (const candidate of working) {
    attachCueFlags(candidate, sentences, cues);
  }

  // 3. Create standalone Unclear items for unresolved pronouns that have no attached candidate
  //    (e.g., "Do the second one." where nothing else in the sentence was extracted).
  for (const pronoun of cues.pronouns) {
    const proSpan = { start: pronoun.start, end: pronoun.end };
    const alreadyAttached = working.some((c) =>
      c.flags.some((f) => f.type === "pronoun" && f.start === pronoun.start && f.end === pronoun.end)
    );
    if (alreadyAttached) {
      continue;
    }

    const hasDeliverable = working.some((c) => c.decision === "DELIVERABLE");
    working.push({
      decision: hasDeliverable ? "FEATURES" : "DELIVERABLE",
      category: "constraint",
      isExclusion: false,
      title: `Unclear reference: "${pronoun.text}"`,
      quote: pronoun.text,
      spans: [proSpan],
      reason: pronoun.note,
      flags: [cueToFlag(pronoun)],
      followUp: null
    });
  }

  // 4. Detect contradictions across items in the same decision.
  return detectAndMergeContradictions(working);
}

const NUMERIC_SLASH_DATE_PATTERN = /\b(\d{1,2})([\/\-])(\d{1,2})(?:\2(\d{2,4}))?\b/g;

/**
 * Evaluates AI-proposed candidates whose quotes were already matched in `text` (Step 3 of Section 6).
 * Detects exclusions, attaches Check B clause cues, flags vague/date uncertainties, and avoids letting
 * the AI directly supply any label.
 */
export function evaluateAiCandidates(
  text: string,
  sentences: Sentence[],
  cues: DetectedCues,
  aiCandidates: FlaggedCandidate[]
): FlaggedCandidate[] {
  const vagueHits = findValidVagueHits(text);
  const relativeDateHits = findPhraseMatches(text, RELATIVE_DATE_PHRASES, 0);

  return aiCandidates.map((raw) => {
    const candidate: FlaggedCandidate = {
      ...raw,
      flags: [...raw.flags],
      source: "ai"
    };
    const span = candidate.spans[0];
    if (!span) {
      return candidate;
    }

    // 1. Check explicit exclusion patterns (e.g., "No login needed").
    const exclusion = detectExclusionPatternForSpan(text, span, cues);
    if (exclusion !== null) {
      candidate.isExclusion = true;
      if (!candidate.title.toLowerCase().includes("not required")) {
        candidate.title = `${candidate.title}: not required`;
      }
      candidate.reason = "Explicit exclusion verified by rules engine.";
      addFlagIfNew(candidate.flags, {
        type: "negation",
        text: exclusion.cueText,
        start: exclusion.cueStart,
        end: exclusion.cueEnd,
        note: "Explicit exclusion pattern directly governs this item."
      });
    }

    // 2. Attach vague/approximator flags for matching decision or overlapping span.
    const overlappingClauses = findOverlappingClauses(sentences, span);
    for (const hit of vagueHits) {
      const hitDecision = resolveVagueDecision(text, sentences, hit.entry, hit.start, hit.end);
      const overlapsSpan = hit.start < span.end && hit.end > span.start;
      const inSameClauseApprox =
        hit.entry.flagType === "approximate" &&
        hitDecision === candidate.decision &&
        overlappingClauses.some((c) => hit.start >= c.start && hit.end <= c.end);

      if (
        (overlapsSpan && hitDecision === candidate.decision) ||
        inSameClauseApprox
      ) {
        addFlagIfNew(candidate.flags, {
          type: hit.entry.flagType,
          text: hit.text,
          start: hit.start,
          end: hit.end,
          note: hit.entry.note
        });
      }
    }

    // 3. Flag relative or ambiguous numeric dates on DEADLINE AI candidates.
    if (candidate.decision === "DEADLINE") {
      for (const rel of relativeDateHits) {
        if (rel.start < span.end && rel.end > span.start) {
          addFlagIfNew(candidate.flags, {
            type: "relative_date",
            text: rel.text,
            start: rel.start,
            end: rel.end,
            note: "Relative date: no exact calendar date is fixed."
          });
        }
      }

      const slice = text.slice(span.start, span.end);
      NUMERIC_SLASH_DATE_PATTERN.lastIndex = 0;
      let m: RegExpExecArray | null = NUMERIC_SLASH_DATE_PATTERN.exec(slice);
      while (m !== null) {
        const a = Number.parseInt(m[1], 10);
        const b = Number.parseInt(m[3], 10);
        if (a >= 1 && a <= 12 && b >= 1 && b <= 12) {
          addFlagIfNew(candidate.flags, {
            type: "ambiguous_date",
            text: m[0],
            start: span.start + m.index,
            end: span.start + m.index + m[0].length,
            note: "Numeric date could be dd/mm or mm/dd."
          });
        }
        m = NUMERIC_SLASH_DATE_PATTERN.exec(slice);
      }
    }

    // 4. Attach Check B cues (negation, conditional, contrast, pronoun).
    attachCueFlags(candidate, sentences, cues);

    return candidate;
  });
}
