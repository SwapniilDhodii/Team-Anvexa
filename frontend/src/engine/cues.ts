import {
  CONDITIONAL_CUES,
  CONTRAST_CUES,
  EXCLUSION_PREFIX_CUES,
  EXCLUSION_SUFFIX_CUES,
  NEGATION_CUES,
  STANDALONE_PRONOUNS,
  UNRESOLVED_PRONOUN_PHRASES
} from "../data/cueLists";
import { DELIVERABLE_NOUNS } from "../data/deliverableNouns";
import { FEATURE_TERMS } from "../data/featureTerms";
import type { Flag, FlagType, Span } from "./types";
import type { Clause, Sentence } from "./segment";

export interface CueHit {
  type: FlagType;
  text: string;
  start: number;
  end: number;
  note: string;
}

export interface ExclusionHit {
  targetTerm: string;
  targetTitle: string;
  targetKind: "deliverable" | "feature";
  targetKey: string;
  targetStart: number;
  targetEnd: number;
  quote: string;
  start: number;
  end: number;
  cueText: string;
  cueStart: number;
  cueEnd: number;
}

export interface DetectedCues {
  negations: CueHit[];
  exclusions: ExclusionHit[];
  conditionals: CueHit[];
  contrasts: CueHit[];
  pronouns: CueHit[];
}

const WORD_CHAR_EDGE = /[a-zA-Z0-9_]/;
const OPTIONAL_DETERMINER_SUFFIX = /(?:\s+(?:a|an|the|any))?$/i;

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isWordBoundaryAt(text: string, index: number, isStart: boolean): boolean {
  if (isStart) {
    return index <= 0 || !WORD_CHAR_EDGE.test(text[index - 1]);
  }
  return index >= text.length || !WORD_CHAR_EDGE.test(text[index]);
}

export interface PhraseMatch {
  term: string;
  text: string;
  start: number;
  end: number;
}

/**
 * Finds whole-word, case-insensitive, non-overlapping phrase matches in `slice`,
 * checking longer phrases first and returning offsets shifted by `baseOffset`.
 */
export function findPhraseMatches(
  slice: string,
  terms: string[],
  baseOffset = 0
): PhraseMatch[] {
  if (slice.length === 0 || terms.length === 0) {
    return [];
  }

  const orderedTerms = [...terms].sort((a, b) => b.length - a.length);
  const rawMatches: PhraseMatch[] = [];

  for (const term of orderedTerms) {
    if (term.length === 0) {
      continue;
    }
    const pattern = new RegExp(escapeRegExp(term), "gi");
    const needLeftBoundary = WORD_CHAR_EDGE.test(term[0]);
    const needRightBoundary = WORD_CHAR_EDGE.test(term[term.length - 1]);

    let match: RegExpExecArray | null = pattern.exec(slice);
    while (match !== null) {
      const localStart = match.index;
      const localEnd = localStart + match[0].length;
      const leftOk = !needLeftBoundary || isWordBoundaryAt(slice, localStart, true);
      const rightOk = !needRightBoundary || isWordBoundaryAt(slice, localEnd, false);

      if (leftOk && rightOk) {
        rawMatches.push({
          term,
          text: match[0],
          start: baseOffset + localStart,
          end: baseOffset + localEnd
        });
      }
      match = pattern.exec(slice);
    }
  }

  // Prefer earlier start, then longer phrase, and drop overlapping duplicates.
  rawMatches.sort((a, b) => {
    if (a.start !== b.start) {
      return a.start - b.start;
    }
    return b.end - b.start - (a.end - a.start);
  });

  const nonOverlapping: PhraseMatch[] = [];
  let lastEnd = -1;
  for (const item of rawMatches) {
    if (item.start >= lastEnd) {
      nonOverlapping.push(item);
      lastEnd = item.end;
    }
  }

  return nonOverlapping;
}

interface TargetDescriptor {
  term: string;
  title: string;
  kind: "deliverable" | "feature";
  key: string;
}

function buildTargetList(): TargetDescriptor[] {
  const targets: TargetDescriptor[] = [];

  for (const d of DELIVERABLE_NOUNS) {
    if (d.standaloneOnly) {
      // Standalone-only nouns like "blog" are treated as features when excluded ("no blog").
      continue;
    }
    targets.push({
      term: d.term,
      title: d.title,
      kind: "deliverable",
      key: d.term.toLowerCase()
    });
  }

  for (const f of FEATURE_TERMS) {
    for (const alias of f.aliases) {
      targets.push({
        term: alias,
        title: f.title,
        kind: "feature",
        key: f.key
      });
    }
  }

  return targets;
}

const TARGET_DESCRIPTORS = buildTargetList();

/**
 * Checks whether an exclusion prefix or suffix directly governs a feature or
 * deliverable inside the same clause (e.g., "No login needed", "without a blog").
 */
function detectExclusionsInClause(text: string, clause: Clause): ExclusionHit[] {
  const hits: ExclusionHit[] = [];
  const allTargetTerms = TARGET_DESCRIPTORS.map((t) => t.term);
  const matches = findPhraseMatches(clause.text, allTargetTerms, clause.start);

  for (const m of matches) {
    const descriptor = TARGET_DESCRIPTORS.find(
      (t) => t.term.toLowerCase() === m.term.toLowerCase()
    );
    if (!descriptor) {
      continue;
    }

    const beforeInClause = text.slice(clause.start, m.start);
    const trimmedBefore = beforeInClause.replace(OPTIONAL_DETERMINER_SUFFIX, "").trimEnd();
    const afterInClause = text.slice(m.end, clause.end);
    const trimmedAfterStart = afterInClause.trimStart();

    let matchedPrefix: string | null = null;
    let prefixStart = m.start;

    for (const prefixCue of EXCLUSION_PREFIX_CUES) {
      const lowerBefore = trimmedBefore.toLowerCase();
      if (lowerBefore.endsWith(prefixCue)) {
        const cueIndex = trimmedBefore.length - prefixCue.length;
        if (isWordBoundaryAt(trimmedBefore, cueIndex, true)) {
          matchedPrefix = text.slice(clause.start + cueIndex, clause.start + cueIndex + prefixCue.length);
          prefixStart = clause.start + cueIndex;
          break;
        }
      }
    }

    let matchedSuffix: string | null = null;
    let suffixEnd = m.end;

    for (const suffixCue of EXCLUSION_SUFFIX_CUES) {
      const lowerAfter = trimmedAfterStart.toLowerCase();
      if (lowerAfter.startsWith(suffixCue)) {
        const leadingSpaces = afterInClause.length - trimmedAfterStart.length;
        const absStart = m.end + leadingSpaces;
        const absEnd = absStart + suffixCue.length;
        if (isWordBoundaryAt(text, absEnd, false)) {
          // Bare "needed" / "required" only completes an exclusion when paired with a prefix cue ("No login needed").
          if (suffixCue === "needed" && matchedPrefix === null) {
            continue;
          }
          matchedSuffix = text.slice(absStart, absEnd);
          suffixEnd = absEnd;
          break;
        }
      }
    }

    if (matchedPrefix !== null || (matchedSuffix !== null && matchedSuffix.toLowerCase() !== "needed")) {
      const quoteStart = matchedPrefix !== null ? prefixStart : m.start;
      const quoteEnd = matchedSuffix !== null ? suffixEnd : m.end;
      const cueText = matchedPrefix ?? matchedSuffix ?? "";
      const cueStart =
        matchedPrefix !== null
          ? prefixStart
          : suffixEnd - (matchedSuffix ? matchedSuffix.length : 0);
      const cueEnd = cueStart + cueText.length;

      hits.push({
        targetTerm: m.term,
        targetTitle: descriptor.title,
        targetKind: descriptor.kind,
        targetKey: descriptor.key,
        targetStart: m.start,
        targetEnd: m.end,
        quote: text.slice(quoteStart, quoteEnd),
        start: quoteStart,
        end: quoteEnd,
        cueText,
        cueStart,
        cueEnd
      });
    }
  }

  return hits;
}

const DETERMINER_NOUN_PATTERN =
  /^\s+(?:website|web site|webpage|landing page|site|page|pages|project|request|design|style|feature|features|form|blog|shop|app|logo|one)\b/i;

const PRIOR_REFERENT_TERMS = [
  ...DELIVERABLE_NOUNS.map((d) => d.term),
  ...FEATURE_TERMS.flatMap((f) => f.aliases),
  "pages",
  "page",
  "site",
  "project",
  "design"
];

/**
 * Checks whether a standalone pronoun ("it", "this", "that", "they", "those", "them")
 * has a concrete referent earlier in the same clause or in a preceding sentence.
 */
function hasClearPriorReferent(text: string, pronounStart: number): boolean {
  const before = text.slice(0, pronounStart);
  if (before.trim().length === 0) {
    return false;
  }
  const matches = findPhraseMatches(before, PRIOR_REFERENT_TERMS, 0);
  return matches.length > 0;
}

function detectPronouns(text: string, sentences: Sentence[]): CueHit[] {
  const hits: CueHit[] = [];

  // 1. Explicit unresolved phrases always flag.
  for (const m of findPhraseMatches(text, UNRESOLVED_PRONOUN_PHRASES, 0)) {
    hits.push({
      type: "pronoun",
      text: m.text,
      start: m.start,
      end: m.end,
      note: "Refers to something outside the pasted text."
    });
  }

  // 2. Standalone pronouns checked against clause & prior sentences.
  for (const sentence of sentences) {
    for (const clause of sentence.clauses) {
      const matches = findPhraseMatches(clause.text, STANDALONE_PRONOUNS, clause.start);
      for (const m of matches) {
        // Avoid double-flagging if inside an already captured unresolved phrase.
        if (hits.some((h) => m.start >= h.start && m.end <= h.end)) {
          continue;
        }

        const lower = m.text.toLowerCase();
        const after = text.slice(m.end);
        const before = text.slice(clause.start, m.start);

        // Skip demonstrative determiners ("this website", "that page").
        if (
          (lower === "this" || lower === "that" || lower === "these" || lower === "those") &&
          DETERMINER_NOUN_PATTERN.test(after)
        ) {
          continue;
        }

        // Skip complementizer "that" after reporting/thinking verbs ("think that we...").
        if (
          lower === "that" &&
          /\b(?:think|know|hope|believe|agree|ensure|make sure|mean|say|said|told|feel)\s*$/i.test(
            before.trim()
          )
        ) {
          continue;
        }

        if (!hasClearPriorReferent(text, m.start)) {
          hits.push({
            type: "pronoun",
            text: m.text,
            start: m.start,
            end: m.end,
            note: "Pronoun has no clear referent in the request."
          });
        }
      }
    }
  }

  hits.sort((a, b) => a.start - b.start);
  return hits;
}

/**
 * Runs Check B lexical cue detection across the segmented text.
 */
export function detectCues(text: string, sentences: Sentence[]): DetectedCues {
  const negations: CueHit[] = findPhraseMatches(text, NEGATION_CUES, 0).map((m) => ({
    type: "negation",
    text: m.text,
    start: m.start,
    end: m.end,
    note: "Negation wording detected near this item."
  }));

  const exclusions: ExclusionHit[] = [];
  for (const sentence of sentences) {
    for (const clause of sentence.clauses) {
      exclusions.push(...detectExclusionsInClause(text, clause));
    }
  }

  const conditionals: CueHit[] = [];
  for (const m of findPhraseMatches(text, CONDITIONAL_CUES, 0)) {
    if (m.text.toLowerCase() === "could") {
      const after = text.slice(m.end);
      if (/^\s+(?:you|we|i)\b/i.test(after)) {
        continue;
      }
    }
    conditionals.push({
      type: "conditional",
      text: m.text,
      start: m.start,
      end: m.end,
      note: "Conditional wording: this point is not firmly decided."
    });
  }

  const contrasts: CueHit[] = findPhraseMatches(text, CONTRAST_CUES, 0).map((m) => ({
    type: "contrast",
    text: m.text,
    start: m.start,
    end: m.end,
    note: "Contrast or revision cue: requirement may override or conflict."
  }));

  const pronouns = detectPronouns(text, sentences);

  return {
    negations,
    exclusions,
    conditionals,
    contrasts,
    pronouns
  };
}

/**
 * Converts a CueHit into the public Flag contract shape.
 */
export function cueToFlag(cue: CueHit): Flag {
  return {
    type: cue.type,
    text: cue.text,
    start: cue.start,
    end: cue.end,
    note: cue.note
  };
}

/**
 * Returns the clause containing `span`, or null if none contains it.
 */
export function findContainingClause(sentences: Sentence[], span: Span): Clause | null {
  for (const sentence of sentences) {
    for (const clause of sentence.clauses) {
      if (span.start >= clause.start && span.end <= clause.end) {
        return clause;
      }
    }
  }
  return null;
}

/**
 * Returns all clauses that overlap `span` (handles multi-clause quotes such as
 * "if we have time, add a blog").
 */
export function findOverlappingClauses(sentences: Sentence[], span: Span): Clause[] {
  const overlapping: Clause[] = [];
  for (const sentence of sentences) {
    for (const clause of sentence.clauses) {
      if (span.start < clause.end && span.end > clause.start) {
        overlapping.push(clause);
      }
    }
  }
  return overlapping;
}

/**
 * Checks whether an arbitrary span (for example, an AI-extracted quote like
 * "No login needed" or "without dark mode") matches an explicit exclusion pattern.
 */
export function detectExclusionPatternForSpan(
  text: string,
  span: Span,
  cues: DetectedCues
): { cueText: string; cueStart: number; cueEnd: number } | null {
  const knownHit = cues.exclusions.find(
    (ex) => span.start < ex.end && span.end > ex.start
  );
  if (knownHit) {
    return {
      cueText: knownHit.cueText,
      cueStart: knownHit.cueStart,
      cueEnd: knownHit.cueEnd
    };
  }

  const slice = text.slice(span.start, span.end);
  const lowerSlice = slice.trimStart().toLowerCase();
  const leadingTrim = slice.length - slice.trimStart().length;

  for (const prefixCue of EXCLUSION_PREFIX_CUES) {
    if (lowerSlice.startsWith(prefixCue)) {
      const cueStart = span.start + leadingTrim;
      const cueEnd = cueStart + prefixCue.length;
      if (isWordBoundaryAt(text, cueEnd, false)) {
        return {
          cueText: text.slice(cueStart, cueEnd),
          cueStart,
          cueEnd
        };
      }
    }
  }

  const trimmedEndSlice = slice.trimEnd();
  const lowerEndSlice = trimmedEndSlice.toLowerCase();
  for (const suffixCue of EXCLUSION_SUFFIX_CUES) {
    if (suffixCue === "needed") {
      continue;
    }
    if (lowerEndSlice.endsWith(suffixCue)) {
      const cueStart = span.start + trimmedEndSlice.length - suffixCue.length;
      const cueEnd = cueStart + suffixCue.length;
      if (isWordBoundaryAt(text, cueStart, true)) {
        return {
          cueText: text.slice(cueStart, cueEnd),
          cueStart,
          cueEnd
        };
      }
    }
  }

  return null;
}

/**
 * Returns the sentence containing `span`, or null if none contains it.
 */
export function findContainingSentence(sentences: Sentence[], span: Span): Sentence | null {
  for (const sentence of sentences) {
    if (span.start >= sentence.start && span.end <= sentence.end) {
      return sentence;
    }
  }
  return null;
}
