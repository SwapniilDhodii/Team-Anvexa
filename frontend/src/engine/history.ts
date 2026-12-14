import { buildQuestions } from "./questions";
import type { HistoryEntry, Item, Question, SourceTextEntry } from "./types";

export interface UndoResult {
  undone: boolean;
  entry: HistoryEntry | null;
  items: Item[];
  questions: Question[];
  history: HistoryEntry[];
}

export function getNextHistorySeq(history: HistoryEntry[]): number {
  return history.length === 0
    ? 1
    : Math.max(...history.map((entry) => entry.seq)) + 1;
}

/**
 * Restores the exact prior `Item` (or removes an appended item) from the most recent
 * HistoryEntry without mutating original arrays or entries in `texts` (Invariant I7).
 */
export function undoLastHistoryEntry(
  texts: SourceTextEntry[],
  items: Item[],
  history: HistoryEntry[]
): UndoResult {
  if (history.length === 0) {
    return {
      undone: false,
      entry: null,
      items,
      questions: buildQuestions(texts[0]?.text ?? "", items),
      history
    };
  }

  const lastEntry = history[history.length - 1];
  const remainingHistory = history.slice(0, -1);

  const restoredItems =
    lastEntry.before === null
      ? items.filter((item) => item.id !== lastEntry.itemId)
      : items.map((item) => (item.id === lastEntry.itemId ? lastEntry.before! : item));

  const requestText = texts.find((t) => t.id === "request")?.text ?? texts[0]?.text ?? "";
  return {
    undone: true,
    entry: lastEntry,
    items: restoredItems,
    questions: buildQuestions(requestText, restoredItems),
    history: remainingHistory
  };
}
