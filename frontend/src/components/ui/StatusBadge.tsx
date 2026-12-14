import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type SemanticTone =
  | "neutral"
  | "confirmed"
  | "unclear"
  | "missing"
  | "exclusion"
  | "accent"
  | "risk-high"
  | "risk-medium"
  | "risk-low";

export type RequirementStatusKind =
  | "confirmed"
  | "unclear"
  | "missing"
  | "exclusion"
  | "set-by-you";

interface StatusBadgeProps {
  status?: RequirementStatusKind;
  tone?: SemanticTone;
  icon?: IconName;
  children?: ReactNode;
  className?: string;
}

const STATUS_META: Record<
  RequirementStatusKind,
  { tone: SemanticTone; icon: IconName; label: string }
> = {
  confirmed: { tone: "confirmed", icon: "check", label: "Confirmed" },
  unclear: { tone: "unclear", icon: "question", label: "Unclear" },
  missing: { tone: "missing", icon: "dashedCircle", label: "Missing" },
  exclusion: { tone: "exclusion", icon: "slash", label: "Exclusion" },
  "set-by-you": { tone: "accent", icon: "edit", label: "Set by you" }
};

/**
 * Semantic badge pairing a distinct geometric SVG icon and colour-safe border with visible text.
 */
export function StatusBadge({
  status,
  tone,
  icon,
  children,
  className = ""
}: StatusBadgeProps) {
  const preset = status ? STATUS_META[status] : null;
  const resolvedTone = tone ?? preset?.tone ?? "neutral";
  const resolvedIcon = icon ?? preset?.icon;
  const resolvedText = children ?? preset?.label ?? "";

  return (
    <span className={`br-badge br-tone-${resolvedTone} ${className}`.trim()}>
      {resolvedIcon && <Icon name={resolvedIcon} size={14} />}
      <span>{resolvedText}</span>
    </span>
  );
}
