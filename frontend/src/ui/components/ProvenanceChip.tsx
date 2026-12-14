import { getOriginLabel } from "../../engine/brief";
import type { ItemSource, Origin } from "../../engine/types";
import type { IconName } from "../../components/ui/Icon";
import type { SemanticTone } from "../../components/ui/StatusBadge";
import { Chip } from "./Chip";

export type ProvenanceKind =
  | Origin
  | ItemSource
  | "client_message"
  | "ai_proposal"
  | "to_be_confirmed";

interface ProvenanceChipProps {
  kind: ProvenanceKind;
  className?: string;
}

function getProvenanceMeta(kind: ProvenanceKind): {
  tone: SemanticTone;
  icon: IconName;
  text: string;
  extraClass: string;
} {
  switch (kind) {
    case "ai":
      return {
        tone: "accent",
        icon: "shield",
        text: "Found by AI, verified by rules",
        extraClass: "source-tag is-ai"
      };
    case "rules":
      return {
        tone: "neutral",
        icon: "fileText",
        text: "Found by rules",
        extraClass: "source-tag"
      };
    case "client_request":
      return {
        tone: "neutral",
        icon: "fileText",
        text: getOriginLabel("client_request"),
        extraClass: "provenance-tag"
      };
    case "client_reply":
      return {
        tone: "accent",
        icon: "message",
        text: getOriginLabel("client_reply"),
        extraClass: "provenance-tag is-reply"
      };
    case "client_followup":
      return {
        tone: "unclear",
        icon: "gitCompare",
        text: getOriginLabel("client_followup"),
        extraClass: "provenance-tag is-followup"
      };
    case "client_message":
      return {
        tone: "unclear",
        icon: "gitCompare",
        text: "From client message",
        extraClass: "provenance-tag is-followup"
      };
    case "user_edit":
      return {
        tone: "accent",
        icon: "shield",
        text: getOriginLabel("user_edit"),
        extraClass: "provenance-tag is-user"
      };
    case "ai_suggestion":
      return {
        tone: "unclear",
        icon: "warning",
        text: getOriginLabel("ai_suggestion"),
        extraClass: "provenance-tag is-ai-suggestion"
      };
    case "ai_proposal":
      return {
        tone: "unclear",
        icon: "info",
        text: "AI suggestion",
        extraClass: "provenance-tag is-ai-suggestion"
      };
    case "to_be_confirmed":
      return {
        tone: "missing",
        icon: "dashedCircle",
        text: "To be confirmed",
        extraClass: "provenance-tag"
      };
  }
}

/**
 * Icon + explicit text chip separating quote provenance (rules, AI verified, reply, follow-up, Set by you).
 */
export function ProvenanceChip({ kind, className = "" }: ProvenanceChipProps) {
  const meta = getProvenanceMeta(kind);
  return (
    <Chip
      tone={meta.tone}
      icon={meta.icon}
      className={`${meta.extraClass} ${className}`.trim()}
    >
      {meta.text}
    </Chip>
  );
}
