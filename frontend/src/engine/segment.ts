export interface Clause {
  text: string;
  start: number;
  end: number;
}

export interface Sentence {
  text: string;
  start: number;
  end: number;
  clauses: Clause[];
}

const CLAUSE_JOINER_PATTERN = /\b(?:and|but|or)\b/gi;
const DOMAIN_EXTENSION_PATTERN =
  /^(?:com|org|net|io|co|in|uk|dev|app|ai|edu|gov|html|php|js)\b/i;

/**
 * Checks whether a period at index `dotIndex` is part of a decimal, URL/domain,
 * or currency abbreviation (e.g., "Rs. 5000") rather than a sentence ending.
 */
function isNonBoundaryPeriod(text: string, dotIndex: number): boolean {
  const prev = dotIndex > 0 ? text[dotIndex - 1] : "";
  const next = dotIndex + 1 < text.length ? text[dotIndex + 1] : "";

  // Decimal numbers like 500.50
  if (/\d/.test(prev) && /\d/.test(next)) {
    return true;
  }

  // Known web domains / file extensions like stripe.com or www.example.org
  const before = text.slice(Math.max(0, dotIndex - 12), dotIndex);
  const after = text.slice(dotIndex + 1, Math.min(text.length, dotIndex + 12));
  if (/[a-zA-Z0-9-]/.test(prev) && DOMAIN_EXTENSION_PATTERN.test(after)) {
    return true;
  }
  if (/(?:^|\bwww|https?:\/\/\S*)$/i.test(before) && /[a-zA-Z0-9-]/.test(next)) {
    return true;
  }

  // Currency prefix "Rs. 500"
  if (/(?:^|\s)Rs$/i.test(before) && /^\s*\d/.test(after)) {
    return true;
  }

  return false;
}

/**
 * Creates a trimmed slice with exact character offsets relative to `fullText`.
 */
function makeTrimmedSlice(
  fullText: string,
  rawStart: number,
  rawEnd: number
): { text: string; start: number; end: number } | null {
  let start = rawStart;
  let end = rawEnd;

  while (start < end && /\s/.test(fullText[start])) {
    start += 1;
  }
  while (end > start && /\s/.test(fullText[end - 1])) {
    end -= 1;
  }

  if (start >= end) {
    return null;
  }

  return {
    text: fullText.slice(start, end),
    start,
    end
  };
}

/**
 * Splits a single sentence into clauses at commas (excluding digit grouping like 20,000)
 * and standalone conjunctions ("and", "but", "or"), preserving original offsets.
 */
function splitClauses(fullText: string, sentStart: number, sentEnd: number): Clause[] {
  const sentenceSlice = fullText.slice(sentStart, sentEnd);
  const splitPoints: Array<{ start: number; end: number }> = [];

  for (let i = 0; i < sentenceSlice.length; i += 1) {
    if (sentenceSlice[i] === ",") {
      const prev = i > 0 ? sentenceSlice[i - 1] : "";
      const next = i + 1 < sentenceSlice.length ? sentenceSlice[i + 1] : "";
      // Keep thousands separators like 5,000 or 20,000 intact.
      if (!(/\d/.test(prev) && /\d/.test(next))) {
        splitPoints.push({ start: sentStart + i, end: sentStart + i + 1 });
      }
    }
  }

  CLAUSE_JOINER_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = CLAUSE_JOINER_PATTERN.exec(sentenceSlice);
  while (match !== null) {
    splitPoints.push({
      start: sentStart + match.index,
      end: sentStart + match.index + match[0].length
    });
    match = CLAUSE_JOINER_PATTERN.exec(sentenceSlice);
  }

  splitPoints.sort((a, b) => a.start - b.start);

  const clauses: Clause[] = [];
  let cursor = sentStart;

  for (const sep of splitPoints) {
    if (sep.start < cursor) {
      continue;
    }
    const piece = makeTrimmedSlice(fullText, cursor, sep.start);
    if (piece !== null) {
      clauses.push(piece);
    }
    cursor = sep.end;
  }

  const tail = makeTrimmedSlice(fullText, cursor, sentEnd);
  if (tail !== null) {
    clauses.push(tail);
  }

  if (clauses.length === 0) {
    const fallback = makeTrimmedSlice(fullText, sentStart, sentEnd);
    if (fallback !== null) {
      clauses.push(fallback);
    }
  }

  return clauses;
}

/**
 * Segments original text into sentences (. ! ? ; newlines) and clauses (, and but or),
 * keeping all offsets strictly relative to `text`. Never throws.
 */
export function segmentText(text: string): Sentence[] {
  if (text.length === 0) {
    return [];
  }

  const sentences: Sentence[] = [];
  let start = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const isLineOrPunct =
      ch === "\n" || ch === "\r" || ch === "!" || ch === "?" || ch === ";";
    const isSentenceDot = ch === "." && !isNonBoundaryPeriod(text, i);

    if (!isLineOrPunct && !isSentenceDot) {
      continue;
    }

    const slice = makeTrimmedSlice(text, start, i);
    if (slice !== null) {
      sentences.push({
        text: slice.text,
        start: slice.start,
        end: slice.end,
        clauses: splitClauses(text, slice.start, slice.end)
      });
    }
    start = i + 1;
  }

  const tail = makeTrimmedSlice(text, start, text.length);
  if (tail !== null) {
    sentences.push({
      text: tail.text,
      start: tail.start,
      end: tail.end,
      clauses: splitClauses(text, tail.start, tail.end)
    });
  }

  return sentences;
}
