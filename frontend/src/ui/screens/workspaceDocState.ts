import { QUESTION_GREETING } from "../../data/questionTemplates";
import {
  AI_SUGGESTION_BRIEF_TAG,
  NO_EXCLUSIONS_VALUE,
  UNRESOLVED_VALUE,
  buildChecklistText,
  type BriefDocument,
  type ChecklistDocument
} from "../../engine/brief";
import type { DecisionId, Origin, Question } from "../../engine/types";

export interface BriefSectionItem {
  id: string;
  label: string;
  decision?: DecisionId | "EXCLUSIONS";
  generatedValue: string;
  customValue: string | null;
  confirmed: boolean;
  isCustom: boolean;
  provenance: Origin | "to_be_confirmed";
}

export interface CustomDeliverableItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface EditableQuestionItem extends Question {
  isCustom?: boolean;
  origin?: Origin;
  includedInMessage?: boolean;
}

/**
 * Shared immutable array reordering helper for keyboard up/down move buttons (zero drag-and-drop).
 */
export function moveListItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return list;
  }
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

export function buildBriefSectionsFromDoc(briefDoc: BriefDocument): BriefSectionItem[] {
  const sections: BriefSectionItem[] = briefDoc.fields.map((field) => {
    const provenance: Origin | "to_be_confirmed" = !field.confirmed
      ? "to_be_confirmed"
      : field.hasUserEdit
        ? "user_edit"
        : briefDoc.sourceLine.includes("follow-up") &&
            field.value.includes("Changed after baseline")
          ? "client_followup"
          : field.value.includes("From client reply")
            ? "client_reply"
            : "client_request";

    return {
      id: `field:${field.key}`,
      label: field.label,
      decision: field.decision,
      generatedValue:
        field.decision === "EXCLUSIONS"
          ? field.confirmed
            ? field.value
            : NO_EXCLUSIONS_VALUE
          : field.confirmed
            ? field.value
            : UNRESOLVED_VALUE,
      customValue: null,
      confirmed: field.confirmed,
      isCustom: false,
      provenance
    };
  });

  if (briefDoc.changesSinceBaseline.length > 0) {
    const changesLines = briefDoc.changesSinceBaseline
      .map(
        (change) =>
          `- ${change.decision}: ${change.title}${
            change.quote ? ` (Quote: "${change.quote}")` : ""
          }`
      )
      .join("\n");
    sections.push({
      id: "section:changes",
      label: "Changes since baseline",
      generatedValue: changesLines,
      customValue: null,
      confirmed: true,
      isCustom: false,
      provenance: "client_followup"
    });
  }

  const unclearText =
    briefDoc.unclearItems.length === 0
      ? "None"
      : briefDoc.unclearItems
          .map((item) => `- "${item.quote}" (${item.reason})`)
          .join("\n");
  sections.push({
    id: "section:unclear",
    label: "Client wording still unclear",
    generatedValue: unclearText,
    customValue: null,
    confirmed: false,
    isCustom: false,
    provenance: "client_request"
  });

  if (briefDoc.acceptedAiSuggestions && briefDoc.acceptedAiSuggestions.length > 0) {
    const suggestionLines = briefDoc.acceptedAiSuggestions
      .map(
        (suggestion) =>
          `- ${suggestion.decision}: ${suggestion.title} ${AI_SUGGESTION_BRIEF_TAG}`
      )
      .join("\n");
    sections.push({
      id: "section:ai-suggestions",
      label: "AI suggestions you accepted",
      generatedValue: suggestionLines,
      customValue: null,
      confirmed: false,
      isCustom: false,
      provenance: "ai_suggestion"
    });
  }

  return sections;
}

/**
 * Merges freshly recomputed generated sections with any in-memory custom edits,
 * custom user sections, and user ordering.
 */
export function syncBriefSections(
  briefDoc: BriefDocument,
  previousSections: BriefSectionItem[]
): BriefSectionItem[] {
  const fresh = buildBriefSectionsFromDoc(briefDoc);
  if (previousSections.length === 0) {
    return fresh;
  }

  const freshById = new Map(fresh.map((s) => [s.id, s]));
  const merged: BriefSectionItem[] = [];
  const seen = new Set<string>();

  for (const prev of previousSections) {
    if (prev.isCustom) {
      merged.push(prev);
      seen.add(prev.id);
      continue;
    }
    const updated = freshById.get(prev.id);
    if (updated) {
      merged.push({
        ...updated,
        customValue: prev.customValue,
        provenance: prev.customValue !== null ? "user_edit" : updated.provenance
      });
      seen.add(prev.id);
    }
  }

  for (const item of fresh) {
    if (!seen.has(item.id)) {
      merged.push(item);
    }
  }

  return merged;
}

export function compileSectionsToBriefText(
  briefDoc: BriefDocument,
  sections: BriefSectionItem[]
): string {
  const lines: string[] = [briefDoc.header, briefDoc.sourceLine, ""];

  for (const section of sections) {
    const body = section.customValue ?? section.generatedValue;
    if (body.includes("\n")) {
      lines.push("");
      lines.push(`${section.label}:`);
      lines.push(body);
    } else {
      const paddedLabel = `${section.label}:`.padEnd(20, " ");
      lines.push(`${paddedLabel}${body}`);
    }
  }

  return lines.join("\n");
}

export function buildExtendedChecklistText(
  checklist: ChecklistDocument,
  customItems: CustomDeliverableItem[]
): string {
  const baseText = buildChecklistText(checklist);
  if (customItems.length === 0) {
    return baseText;
  }

  const customLines = customItems.map(
    (item) => `${item.checked ? "[x]" : "[ ]"} ${item.text} (set by you)`
  );
  return `${baseText}\n\nCustom deliverables (Set by you):\n${customLines.join("\n")}`;
}

export function generatePlainQuestionsMessage(
  greeting: string,
  questions: EditableQuestionItem[],
  selectedIds?: Set<string>
): string {
  const cleanGreeting =
    greeting.trim().length > 0 ? greeting.trim() : QUESTION_GREETING;
  const chosen = questions.filter((q) =>
    selectedIds ? selectedIds.has(q.id) : q.includedInMessage !== false
  );
  if (chosen.length === 0) {
    return cleanGreeting;
  }
  const numbered = chosen.map((q, index) => `${index + 1}. ${q.text}`);
  return `${cleanGreeting}\n\n${numbered.join("\n")}`;
}
