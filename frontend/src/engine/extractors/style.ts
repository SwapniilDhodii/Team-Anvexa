import {
  EXPLICIT_STYLE_TERMS,
  NAMED_STYLE_COLOURS,
  STYLE_REFERENCE_PREFIXES
} from "../../data/cueLists";
import { escapeRegExp, findPhraseMatches } from "../cues";
import type { ExtractedCandidate } from "./index";

const URL_OR_DOMAIN_PATTERN =
  /\b(?:https?:\/\/|www\.)[^\s,;)\]]+|\b[a-zA-Z0-9-]+\.(?:com|org|net|io|co|in|uk|dev|app|ai)\b/gi;

const REFERENCE_PATTERN = new RegExp(
  `\\b(${STYLE_REFERENCE_PREFIXES.filter((p) => p !== "like").map(escapeRegExp).join("|")})\\s+([a-zA-Z0-9.-]+(?:\\s+[A-Z][a-zA-Z0-9.-]+)?)`,
  "gi"
);

// Matches "like <Brand>" or "like <domain>" while avoiding "would like a website".
const LIKE_SITE_PATTERN =
  /\blike\s+((?:https?:\/\/|www\.)[^\s,;)\]]+|[a-zA-Z0-9-]+\.(?:com|org|net|io|co|in|uk|dev|app|ai)|[A-Z][a-zA-Z0-9-]+)\b/g;

const COLOUR_CONTEXT_WORDS =
  /\b(?:colou?rs?|theme|palette|scheme|background|accent|style|design|look|header|buttons)\b/i;

/**
 * Extracts explicit visual style directions: reference URLs/sites, named colours,
 * and explicit style terms such as "minimal" (Section 9.4).
 */
export function extractStyle(text: string): ExtractedCandidate[] {
  const results: ExtractedCandidate[] = [];
  const claimed: Array<{ start: number; end: number }> = [];

  const isClaimed = (start: number, end: number) =>
    claimed.some((s) => start < s.end && end > s.start);

  // 1. Style reference prefixes ("inspired by Apple", "similar to stripe.com", "like Stripe")
  REFERENCE_PATTERN.lastIndex = 0;
  let refMatch: RegExpExecArray | null = REFERENCE_PATTERN.exec(text);
  while (refMatch !== null) {
    const start = refMatch.index;
    const end = start + refMatch[0].length;
    if (!isClaimed(start, end)) {
      claimed.push({ start, end });
      results.push({
        decision: "STYLE",
        category: "style",
        isExclusion: false,
        title: `Reference: ${refMatch[2]}`,
        quote: refMatch[0],
        spans: [{ start, end }],
        reason: `Explicit style reference stated: "${refMatch[0]}".`,
        flags: [],
        followUp: null
      });
    }
    refMatch = REFERENCE_PATTERN.exec(text);
  }

  LIKE_SITE_PATTERN.lastIndex = 0;
  let likeMatch: RegExpExecArray | null = LIKE_SITE_PATTERN.exec(text);
  while (likeMatch !== null) {
    const start = likeMatch.index;
    const end = start + likeMatch[0].length;
    const before = text.slice(Math.max(0, start - 15), start);
    if (!/\b(?:would|i'd|we'd|'d)\s*$/i.test(before) && !isClaimed(start, end)) {
      claimed.push({ start, end });
      results.push({
        decision: "STYLE",
        category: "style",
        isExclusion: false,
        title: `Reference: ${likeMatch[1]}`,
        quote: likeMatch[0],
        spans: [{ start, end }],
        reason: `Explicit style reference stated: "${likeMatch[0]}".`,
        flags: [],
        followUp: null
      });
    }
    likeMatch = LIKE_SITE_PATTERN.exec(text);
  }

  // 2. Standalone URLs or domains (excluding email addresses)
  URL_OR_DOMAIN_PATTERN.lastIndex = 0;
  let urlMatch: RegExpExecArray | null = URL_OR_DOMAIN_PATTERN.exec(text);
  while (urlMatch !== null) {
    const start = urlMatch.index;
    const end = start + urlMatch[0].length;
    const prevChar = start > 0 ? text[start - 1] : "";
    if (prevChar !== "@" && !isClaimed(start, end)) {
      claimed.push({ start, end });
      results.push({
        decision: "STYLE",
        category: "style",
        isExclusion: false,
        title: `Reference: ${urlMatch[0]}`,
        quote: urlMatch[0],
        spans: [{ start, end }],
        reason: `Explicit example site URL/domain given: "${urlMatch[0]}".`,
        flags: [],
        followUp: null
      });
    }
    urlMatch = URL_OR_DOMAIN_PATTERN.exec(text);
  }

  // 3. Named colours when paired with another colour or colour/theme context
  const colourMatches = findPhraseMatches(text, NAMED_STYLE_COLOURS, 0);
  for (let i = 0; i < colourMatches.length; i += 1) {
    const cm = colourMatches[i];
    if (isClaimed(cm.start, cm.end)) {
      continue;
    }

    const windowBefore = text.slice(Math.max(0, cm.start - 25), cm.start);
    const windowAfter = text.slice(cm.end, Math.min(text.length, cm.end + 25));
    const nextColour = colourMatches[i + 1];
    const pairedWithNext =
      nextColour !== undefined &&
      nextColour.start - cm.end <= 6 &&
      /^(?:\s*(?:,|and|&|\/)\s*)$/i.test(text.slice(cm.end, nextColour.start));
    const prevColour = i > 0 ? colourMatches[i - 1] : undefined;
    const pairedWithPrev =
      prevColour !== undefined &&
      cm.start - prevColour.end <= 6 &&
      /^(?:\s*(?:,|and|&|\/)\s*)$/i.test(text.slice(prevColour.end, cm.start));

    if (
      COLOUR_CONTEXT_WORDS.test(windowBefore) ||
      COLOUR_CONTEXT_WORDS.test(windowAfter) ||
      pairedWithNext ||
      pairedWithPrev
    ) {
      claimed.push({ start: cm.start, end: cm.end });
      results.push({
        decision: "STYLE",
        category: "style",
        isExclusion: false,
        title: `Colour: ${cm.text}`,
        quote: cm.text,
        spans: [{ start: cm.start, end: cm.end }],
        reason: `Explicit colour direction stated: "${cm.text}".`,
        flags: [],
        followUp: null
      });
    }
  }

  // 4. Explicit style keywords ("minimal" per §9.4)
  const styleTermMatches = findPhraseMatches(text, EXPLICIT_STYLE_TERMS, 0);
  for (const m of styleTermMatches) {
    if (isClaimed(m.start, m.end)) {
      continue;
    }
    claimed.push({ start: m.start, end: m.end });
    results.push({
      decision: "STYLE",
      category: "style",
      isExclusion: false,
      title: `Style: ${m.text}`,
      quote: m.text,
      spans: [{ start: m.start, end: m.end }],
      reason: `Explicit style keyword stated: "${m.text}".`,
      flags: [],
      followUp: null
    });
  }

  return results;
}
