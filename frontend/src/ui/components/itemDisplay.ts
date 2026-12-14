import type { Item, Label, SourceTextEntry, Span, TextId } from "../../engine/types";
import type { IconName } from "../../components/ui/Icon";
import type { SemanticTone } from "../../components/ui/StatusBadge";

export interface LabelMeta {
  tone: SemanticTone;
  icon: IconName;
  symbol: string;
  text: string;
}

export interface ContradictionQuoteSide {
  label: string;
  quote: string;
  span: Span | null;
  offsetLabel: string | null;
}

export function getLabelDisplay(label: Label): LabelMeta {
  switch (label) {
    case "confirmed":
      return { tone: "confirmed", icon: "check", symbol: "✓", text: "Confirmed" };
    case "unclear":
      return { tone: "unclear", icon: "question", symbol: "?", text: "Unclear" };
    case "missing":
      return { tone: "missing", icon: "dashedCircle", symbol: "○", text: "Missing" };
  }
}

export function isContradictionItem(item: Item): boolean {
  return item.flags.some((flag) => flag.type === "contradiction");
}

function resolveTextForSpan(
  span: Span,
  originalText?: string,
  texts?: SourceTextEntry[]
): string | null {
  const targetId: TextId = span.textId ?? "request";
  if (texts && texts.length > 0) {
    const found = texts.find((entry) => entry.id === targetId);
    if (found) {
      return found.text;
    }
  }
  if (targetId === "request" && typeof originalText === "string") {
    return originalText;
  }
  return null;
}

export function formatSpanOffset(span: Span): string {
  const targetId: TextId = span.textId ?? "request";
  if (targetId.startsWith("reply-")) {
    return `Quote found in client reply at characters ${span.start} to ${span.end}`;
  }
  if (targetId.startsWith("message-")) {
    return `Quote found in follow-up message at characters ${span.start} to ${span.end}`;
  }
  return `Quote found at characters ${span.start} to ${span.end}`;
}

/**
 * Extracts both sides of a contradiction strictly from verbatim verified spans when source
 * text is supplied, or safely splits the contradiction quote fallback when omitted.
 * Missing items always return an empty array (never display quotes for Missing items).
 */
export function extractContradictionQuotes(
  item: Item,
  originalText?: string,
  texts?: SourceTextEntry[]
): ContradictionQuoteSide[] {
  if (item.label === "missing" || !isContradictionItem(item)) {
    return [];
  }

  const sides: ContradictionQuoteSide[] = [];
  for (let i = 0; i < item.spans.length; i += 1) {
    const span = item.spans[i];
    const source = resolveTextForSpan(span, originalText, texts);
    if (source && span.start >= 0 && span.end <= source.length && span.start < span.end) {
      sides.push({
        label: `Statement ${sides.length + 1}`,
        quote: source.slice(span.start, span.end),
        span,
        offsetLabel: formatSpanOffset(span)
      });
    }
  }

  if (sides.length >= 2) {
    return sides;
  }

  const contradictionFlag = item.flags.find((flag) => flag.type === "contradiction");
  const vsMatch = item.quote?.match(/^"([^"]+)"\s+vs\s+"([^"]+)"$/);
  if (vsMatch) {
    return [
      {
        label: "Statement 1",
        quote: vsMatch[1],
        span: item.spans[0] ?? null,
        offsetLabel: item.spans[0] ? formatSpanOffset(item.spans[0]) : null
      },
      {
        label: "Statement 2",
        quote: vsMatch[2],
        span: item.spans[1] ?? null,
        offsetLabel: item.spans[1] ? formatSpanOffset(item.spans[1]) : null
      }
    ];
  }

  if (contradictionFlag && contradictionFlag.text.includes(" / ")) {
    const [firstPart, secondPart] = contradictionFlag.text.split(" / ");
    return [
      {
        label: "Statement 1",
        quote: firstPart,
        span: item.spans[0] ?? null,
        offsetLabel: item.spans[0] ? formatSpanOffset(item.spans[0]) : null
      },
      {
        label: "Statement 2",
        quote: secondPart,
        span: item.spans[1] ?? null,
        offsetLabel: item.spans[1] ? formatSpanOffset(item.spans[1]) : null
      }
    ];
  }

  return sides;
}

export function getSingleQuoteHeading(item: Item): string {
  if (item.origin === "client_reply") {
    return "Quote (from client reply):";
  }
  if (item.origin === "client_followup") {
    return "Quote (from follow-up message):";
  }
  return "Quote:";
}
