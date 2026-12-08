import { EXPLICIT_PAGE_NAMES, NUMBER_WORDS } from "../../data/cueLists";
import { VAGUE_LEXICON } from "../../data/vagueLexicon";
import { findContainingClause, findContainingSentence, findPhraseMatches } from "../cues";
import type { Sentence } from "../segment";
import type { Flag } from "../types";
import type { ExtractedCandidate } from "./index";

const APPROXIMATOR_TERMS = VAGUE_LEXICON.filter((v) => v.category === "approximators").map(
  (v) => v.term
);

const NUMBER_WORD_LIST = Object.keys(NUMBER_WORDS).join("|");
const PAGE_COUNT_PATTERN = new RegExp(
  `\\b(\\d{1,3}|${NUMBER_WORD_LIST})(?:\\s*-\\s*|\\s+)pages?\\b`,
  "gi"
);
const FOLLOWUP_APPROX_COUNT_PATTERN = new RegExp(
  `\\b(${NUMBER_WORD_LIST}|\\d{1,3})\\b`,
  "gi"
);
const PAGE_CONTEXT_PATTERN = /\b(?:pages?|sections?)\b/i;

function parseCountToken(token: string): number | null {
  const lower = token.toLowerCase();
  if (/^\d+$/.test(lower)) {
    return Number.parseInt(lower, 10);
  }
  return NUMBER_WORDS[lower] ?? null;
}

/**
 * Looks immediately before `matchStart` inside the same clause for an approximator
 * such as "around", "about", "roughly", "approximately", or "~".
 */
function findLeadingApproximator(
  text: string,
  clauseStart: number,
  matchStart: number
): { start: number; end: number; text: string } | null {
  const prefix = text.slice(clauseStart, matchStart);
  const hits = findPhraseMatches(prefix, APPROXIMATOR_TERMS, clauseStart);
  if (hits.length === 0) {
    return null;
  }
  const last = hits[hits.length - 1];
  const gap = text.slice(last.end, matchStart);
  if (/^\s*$/.test(gap)) {
    return { start: last.start, end: last.end, text: last.text };
  }
  return null;
}

/**
 * Extracts explicit page counts (digits or number words) and named page lists (Section 9.4).
 */
export function extractPages(
  text: string,
  sentences: Sentence[],
  featureSpans: Array<{ start: number; end: number }>
): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];

  // 1. Explicit "<number> page(s)" / "<numberWord> pages"
  PAGE_COUNT_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = PAGE_COUNT_PATTERN.exec(text);
  while (match !== null) {
    const countToken = match[1];
    const countValue = parseCountToken(countToken);
    const matchStart = match.index;
    const matchEnd = matchStart + match[0].length;

    if (countValue !== null && countValue > 0) {
      const clause = findContainingClause(sentences, { start: matchStart, end: matchEnd });
      const approx = clause
        ? findLeadingApproximator(text, clause.start, matchStart)
        : null;

      const spanStart = approx ? approx.start : matchStart;
      const quote = text.slice(spanStart, matchEnd);
      const flags: Flag[] = approx
        ? [
            {
              type: "approximate",
              text: approx.text,
              start: approx.start,
              end: approx.end,
              note: "Approximate value, not a fixed page count."
            }
          ]
        : [];

      results.push({
        decision: "PAGES",
        category: "quantity",
        isExclusion: false,
        title: `${countValue} ${countValue === 1 ? "page" : "pages"}`,
        quote,
        spans: [{ start: spanStart, end: matchEnd }],
        reason: approx
          ? `Approximate page count stated ("${quote}").`
          : `Explicit page count stated: "${quote}".`,
        flags,
        followUp: null,
        normalizedValue: `count:${countValue}`
      });
    }

    match = PAGE_COUNT_PATTERN.exec(text);
  }

  // 2. Follow-up approximate counts in messages that already mention pages (e.g., "Five pages... actually around eight.")
  const firstPageMention = text.search(/\bpages?\b/i);
  if (firstPageMention !== -1) {
    for (const sentence of sentences) {
      for (const clause of sentence.clauses) {
        if (clause.start <= firstPageMention) {
          continue;
        }
        const approxHits = findPhraseMatches(clause.text, APPROXIMATOR_TERMS, clause.start);
        for (const approx of approxHits) {
          const afterApprox = text.slice(approx.end, clause.end);
          FOLLOWUP_APPROX_COUNT_PATTERN.lastIndex = 0;
          const numMatch = FOLLOWUP_APPROX_COUNT_PATTERN.exec(afterApprox);
          if (!numMatch || !/^\s*$/.test(afterApprox.slice(0, numMatch.index))) {
            continue;
          }

          const numStart = approx.end + numMatch.index;
          const numEnd = numStart + numMatch[0].length;
          const overlapsExisting = results.some((r) =>
            r.spans.some((s) => numStart < s.end && numEnd > s.start)
          );
          if (overlapsExisting) {
            continue;
          }

          // Ignore if followed by another unit (revisions, currency, days, months).
          const trailing = text.slice(numEnd, clause.end).trimStart();
          if (/^(?:revisions?|rounds?|days?|weeks?|months?|years?|usd|inr|eur|gbp|rs|dollars?|rupees?)\b/i.test(trailing)) {
            continue;
          }

          const countValue = parseCountToken(numMatch[1]);
          if (countValue === null || countValue <= 0) {
            continue;
          }

          const quote = text.slice(approx.start, numEnd);
          results.push({
            decision: "PAGES",
            category: "quantity",
            isExclusion: false,
            title: `Around ${countValue} pages`,
            quote,
            spans: [{ start: approx.start, end: numEnd }],
            reason: `Approximate page count stated ("${quote}").`,
            flags: [
              {
                type: "approximate",
                text: approx.text,
                start: approx.start,
                end: approx.end,
                note: "Approximate value, not a fixed page count."
              }
            ],
            followUp: null,
            normalizedValue: `count:${countValue}`
          });
        }
      }
    }
  }

  // 3. Named pages inside a sentence that mentions pages/sections (e.g., "Home, About, and Contact pages").
  for (const sentence of sentences) {
    if (!PAGE_CONTEXT_PATTERN.test(sentence.text)) {
      continue;
    }
    const nameMatches = findPhraseMatches(sentence.text, EXPLICIT_PAGE_NAMES, sentence.start);
    for (const m of nameMatches) {
      // Skip words that are already part of a feature phrase like "contact form" or "about 5".
      const overlapsFeature = featureSpans.some((fs) => m.start < fs.end && m.end > fs.start);
      const overlapsExisting = results.some((r) =>
        r.spans.some((s) => m.start < s.end && m.end > s.start)
      );
      if (overlapsFeature || overlapsExisting) {
        continue;
      }

      // Skip "about" when followed by a digit or number word (approximator usage).
      if (m.term.toLowerCase() === "about") {
        const after = text.slice(m.end).trimStart();
        if (/^(?:\d|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(after)) {
          continue;
        }
      }

      const containingSentence = findContainingSentence(sentences, {
        start: m.start,
        end: m.end
      });
      if (!containingSentence) {
        continue;
      }

      results.push({
        decision: "PAGES",
        category: "quantity",
        isExclusion: false,
        title: `${m.text} page`,
        quote: m.text,
        spans: [{ start: m.start, end: m.end }],
        reason: `Named page requested: "${m.text}".`,
        flags: [],
        followUp: null,
        distinctKey: `page:${m.term.toLowerCase()}`
      });
    }
  }

  return results;
}
