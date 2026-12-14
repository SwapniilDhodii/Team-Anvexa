import type { Item, SourceTextEntry, Span } from "./types";

const QUOTE_BOUND_ORIGINS = new Set<Item["origin"]>([
  "client_request",
  "client_reply",
  "client_followup"
]);

/**
 * Resolves the untouched source string referenced by a span's textId
 * (defaulting omitted textId to "request" per Section 4).
 */
export function resolveSpanText(texts: SourceTextEntry[], span: Span): string | null {
  const targetId = span.textId ?? "request";
  const entry = texts.find((t) => t.id === targetId);
  return entry ? entry.text : null;
}

/**
 * Checks whether an item's quote matches exact substring slice(s) in the
 * corresponding source entry inside `texts`.
 */
export function verifyItemQuoteInTexts(texts: SourceTextEntry[], item: Item): boolean {
  if (item.quote === null || item.spans.length === 0) {
    return false;
  }

  if (item.spans.length === 1) {
    const span = item.spans[0];
    const sourceText = resolveSpanText(texts, span);
    if (sourceText === null) {
      return false;
    }
    return (
      span.start >= 0 &&
      span.end <= sourceText.length &&
      span.start < span.end &&
      sourceText.slice(span.start, span.end) === item.quote
    );
  }

  // Contradiction items hold multiple verified spans whose slices appear inside item.quote.
  return item.spans.every((span) => {
    const sourceText = resolveSpanText(texts, span);
    if (
      sourceText === null ||
      span.start < 0 ||
      span.end > sourceText.length ||
      span.start >= span.end
    ) {
      return false;
    }
    const slice = sourceText.slice(span.start, span.end);
    return slice.length > 0 && item.quote !== null && item.quote.includes(slice);
  });
}

/**
 * Amended Invariant I1: Every Confirmed item with origin client_request, client_reply,
 * or client_followup must have a quote matching texts[span.textId].text.slice(start, end).
 */
export function checkInvariantI1(texts: SourceTextEntry[], item: Item): boolean {
  if (item.label !== "confirmed" || !QUOTE_BOUND_ORIGINS.has(item.origin)) {
    return true;
  }
  return verifyItemQuoteInTexts(texts, item);
}

/**
 * Invariant I7: Every existing text entry in `beforeTexts` stays identical in `afterTexts`.
 */
export function checkInvariantI7(
  beforeTexts: SourceTextEntry[],
  afterTexts: SourceTextEntry[]
): boolean {
  return beforeTexts.every((prev) => {
    const current = afterTexts.find((entry) => entry.id === prev.id);
    return current !== undefined && current.label === prev.label && current.text === prev.text;
  });
}

/**
 * Invariant I8: No prior item changes label, value (title), or origin unless
 * its item id was explicitly accepted or edited by the user.
 */
export function checkInvariantI8(
  beforeItems: Item[],
  afterItems: Item[],
  approvedItemIds: ReadonlySet<string>
): boolean {
  for (const prev of beforeItems) {
    if (approvedItemIds.has(prev.id)) {
      continue;
    }
    const next = afterItems.find((candidate) => candidate.id === prev.id);
    if (
      !next ||
      next.label !== prev.label ||
      next.title !== prev.title ||
      next.origin !== prev.origin
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Invariant I9: Every Confirmed item coming from a reply or follow-up message
 * must have at least one span pointing to THAT reply/message textId with a verified quote.
 */
export function checkInvariantI9(texts: SourceTextEntry[], item: Item): boolean {
  if (item.label !== "confirmed") {
    return true;
  }
  if (item.origin !== "client_reply" && item.origin !== "client_followup") {
    return true;
  }
  if (item.spans.length === 0) {
    return false;
  }
  const expectedPrefix = item.origin === "client_reply" ? "reply-" : "message-";
  if (!item.spans.every((span) => typeof span.textId === "string" && span.textId.startsWith(expectedPrefix))) {
    return false;
  }
  return verifyItemQuoteInTexts(texts, item);
}

/**
 * Invariant I10: An item with origin "ai_suggestion" can never have label "confirmed"
 * (unless the user separately creates a user_edit item via Set by you).
 */
export function checkInvariantI10(item: Item): boolean {
  return !(item.origin === "ai_suggestion" && item.label === "confirmed");
}
