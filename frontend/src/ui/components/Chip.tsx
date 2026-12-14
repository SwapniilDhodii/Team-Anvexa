import type { ReactNode } from "react";
import { Icon, type IconName } from "../../components/ui/Icon";
import type { SemanticTone } from "../../components/ui/StatusBadge";

interface ChipProps {
  tone?: SemanticTone;
  icon?: IconName;
  pressed?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}

export function Chip({
  tone = "neutral",
  icon,
  pressed,
  onClick,
  children,
  className = ""
}: ChipProps) {
  const classes = `br-chip br-tone-${tone} ${className}`.trim();

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        aria-pressed={pressed}
        onClick={onClick}
      >
        {icon && <Icon name={icon} size={14} />}
        <span>{children}</span>
      </button>
    );
  }

  return (
    <span className={classes}>
      {icon && <Icon name={icon} size={14} />}
      <span>{children}</span>
    </span>
  );
}
