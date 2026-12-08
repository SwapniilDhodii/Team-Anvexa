import { MONTH_NAMES, RELATIVE_DATE_PHRASES } from "../../data/cueLists";
import { VAGUE_LEXICON } from "../../data/vagueLexicon";
import { findContainingClause, findPhraseMatches } from "../cues";
import type { Sentence } from "../segment";
import type { Flag } from "../types";
import type { ExtractedCandidate } from "./index";

const APPROXIMATOR_TERMS = VAGUE_LEXICON.filter((v) => v.category === "approximators").map(
  (v) => v.term
);

const MONTH_ALTERNATION = Object.keys(MONTH_NAMES).join("|");
const ISO_DATE_PATTERN = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
const DAY_MONTH_PATTERN = new RegExp(
  `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_ALTERNATION})(?:\\s*,?\\s*(\\d{4}))?\\b`,
  "gi"
);
const MONTH_DAY_PATTERN = new RegExp(
  `\\b(${MONTH_ALTERNATION})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(\\d{4}))?\\b`,
  "gi"
);
const NUMERIC_SLASH_PATTERN = /\b(\d{1,2})([\/\-])(\d{1,2})(?:\2(\d{2,4}))?\b/g;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function overlaps(spans: Array<{ start: number; end: number }>, start: number, end: number): boolean {
  return spans.some((s) => start < s.end && end > s.start);
}

function attachApproximatorIfPresent(
  text: string,
  sentences: Sentence[],
  start: number,
  end: number,
  flags: Flag[]
): number {
  const clause = findContainingClause(sentences, { start, end });
  if (!clause) {
    return start;
  }
  const prefix = text.slice(clause.start, start);
  const hits = findPhraseMatches(prefix, APPROXIMATOR_TERMS, clause.start);
  if (hits.length === 0) {
    return start;
  }
  const last = hits[hits.length - 1];
  if (/^\s*$/.test(text.slice(last.end, start))) {
    flags.push({
      type: "approximate",
      text: last.text,
      start: last.start,
      end: last.end,
      note: "Approximate deadline wording, not a firm target date."
    });
    return last.start;
  }
  return start;
}

/**
 * Extracts explicit calendar dates, ambiguous dd/mm numeric dates, and relative date phrases (Section 9.4).
 */
export function extractDates(text: string, sentences: Sentence[]): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];
  const claimedSpans: Array<{ start: number; end: number }> = [];

  // 1. ISO YYYY-MM-DD
  ISO_DATE_PATTERN.lastIndex = 0;
  let isoMatch: RegExpExecArray | null = ISO_DATE_PATTERN.exec(text);
  while (isoMatch !== null) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    const rawStart = isoMatch.index;
    const end = rawStart + isoMatch[0].length;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const flags: Flag[] = [];
      const start = attachApproximatorIfPresent(text, sentences, rawStart, end, flags);
      const quote = text.slice(start, end);
      claimedSpans.push({ start, end });
      results.push({
        decision: "DEADLINE",
        category: "date",
        isExclusion: false,
        title: quote,
        quote,
        spans: [{ start, end }],
        reason:
          flags.length > 0
            ? `Approximate deadline stated ("${quote}").`
            : `Explicit date stated: "${quote}".`,
        flags,
        followUp: null,
        normalizedValue: `${year}-${pad2(month)}-${pad2(day)}`
      });
    }
    isoMatch = ISO_DATE_PATTERN.exec(text);
  }

  // 2. Day + Month (+ optional Year), e.g., "20 January 2027"
  DAY_MONTH_PATTERN.lastIndex = 0;
  let dmMatch: RegExpExecArray | null = DAY_MONTH_PATTERN.exec(text);
  while (dmMatch !== null) {
    const day = Number.parseInt(dmMatch[1], 10);
    const monthNum = MONTH_NAMES[dmMatch[2].toLowerCase()];
    const yearStr = dmMatch[3];
    const rawStart = dmMatch.index;
    const end = rawStart + dmMatch[0].length;

    if (day >= 1 && day <= 31 && monthNum && !overlaps(claimedSpans, rawStart, end)) {
      const flags: Flag[] = [];
      const start = attachApproximatorIfPresent(text, sentences, rawStart, end, flags);
      const quote = text.slice(start, end);
      claimedSpans.push({ start, end });
      results.push({
        decision: "DEADLINE",
        category: "date",
        isExclusion: false,
        title: quote,
        quote,
        spans: [{ start, end }],
        reason:
          flags.length > 0
            ? `Approximate deadline stated ("${quote}").`
            : `Explicit date stated: "${quote}".`,
        flags,
        followUp: null,
        normalizedValue: yearStr
          ? `${yearStr}-${pad2(monthNum)}-${pad2(day)}`
          : `${pad2(monthNum)}-${pad2(day)}`
      });
    }
    dmMatch = DAY_MONTH_PATTERN.exec(text);
  }

  // 3. Month + Day (+ optional Year), e.g., "January 20, 2027"
  MONTH_DAY_PATTERN.lastIndex = 0;
  let mdMatch: RegExpExecArray | null = MONTH_DAY_PATTERN.exec(text);
  while (mdMatch !== null) {
    const monthNum = MONTH_NAMES[mdMatch[1].toLowerCase()];
    const day = Number.parseInt(mdMatch[2], 10);
    const yearStr = mdMatch[3];
    const rawStart = mdMatch.index;
    const end = rawStart + mdMatch[0].length;

    if (day >= 1 && day <= 31 && monthNum && !overlaps(claimedSpans, rawStart, end)) {
      const flags: Flag[] = [];
      const start = attachApproximatorIfPresent(text, sentences, rawStart, end, flags);
      const quote = text.slice(start, end);
      claimedSpans.push({ start, end });
      results.push({
        decision: "DEADLINE",
        category: "date",
        isExclusion: false,
        title: quote,
        quote,
        spans: [{ start, end }],
        reason:
          flags.length > 0
            ? `Approximate deadline stated ("${quote}").`
            : `Explicit date stated: "${quote}".`,
        flags,
        followUp: null,
        normalizedValue: yearStr
          ? `${yearStr}-${pad2(monthNum)}-${pad2(day)}`
          : `${pad2(monthNum)}-${pad2(day)}`
      });
    }
    mdMatch = MONTH_DAY_PATTERN.exec(text);
  }

  // 4. Numeric dd/mm(/yyyy) or dd-mm(-yyyy)
  NUMERIC_SLASH_PATTERN.lastIndex = 0;
  let numMatch: RegExpExecArray | null = NUMERIC_SLASH_PATTERN.exec(text);
  while (numMatch !== null) {
    const first = Number.parseInt(numMatch[1], 10);
    const second = Number.parseInt(numMatch[3], 10);
    const yearToken = numMatch[4];
    const rawStart = numMatch.index;
    const end = rawStart + numMatch[0].length;

    // Ignore already matched ISO dates and common "24/7" availability shorthand.
    const is247 = !yearToken && first === 24 && second === 7;
    if (!overlaps(claimedSpans, rawStart, end) && !is247) {
      const bothUnder12 = first >= 1 && first <= 12 && second >= 1 && second <= 12;
      const validDayMonth =
        (first >= 1 && first <= 31 && second >= 1 && second <= 12) ||
        (second >= 1 && second <= 31 && first >= 1 && first <= 12);

      if (validDayMonth) {
        const flags: Flag[] = [];
        const start = attachApproximatorIfPresent(text, sentences, rawStart, end, flags);
        const rawQuote = text.slice(rawStart, end);

        if (bothUnder12) {
          flags.push({
            type: "ambiguous_date",
            text: rawQuote,
            start: rawStart,
            end,
            note: "Numeric date could be dd/mm or mm/dd."
          });
        }

        const quote = text.slice(start, end);
        claimedSpans.push({ start, end });
        results.push({
          decision: "DEADLINE",
          category: "date",
          isExclusion: false,
          title: quote,
          quote,
          spans: [{ start, end }],
          reason: bothUnder12
            ? `Ambiguous numeric date ("${quote}"): could be dd/mm or mm/dd.`
            : `Explicit date stated: "${quote}".`,
          flags,
          followUp: null,
          normalizedValue: `num:${rawQuote}`
        });
      }
    }

    numMatch = NUMERIC_SLASH_PATTERN.exec(text);
  }

  // 5. Relative date phrases ("next week", "next Friday", "end of month", "by Diwali")
  const relMatches = findPhraseMatches(text, RELATIVE_DATE_PHRASES, 0);
  for (const m of relMatches) {
    if (overlaps(claimedSpans, m.start, m.end)) {
      continue;
    }
    claimedSpans.push({ start: m.start, end: m.end });
    results.push({
      decision: "DEADLINE",
      category: "date",
      isExclusion: false,
      title: m.text,
      quote: m.text,
      spans: [{ start: m.start, end: m.end }],
      reason: `Relative date "${m.text}" depends on when the message was sent.`,
      flags: [
        {
          type: "relative_date",
          text: m.text,
          start: m.start,
          end: m.end,
          note: "Relative date: no exact calendar date is fixed."
        }
      ],
      followUp: null
    });
  }

  return results;
}
