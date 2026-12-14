import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./Icon";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName;
  ariaLabel: string;
  size?: number;
  variant?: "secondary" | "primary" | "ghost";
}

/**
 * Icon-only button requiring an explicit `ariaLabel` and maintaining a 44x44px hit box.
 */
export function IconButton({
  icon,
  ariaLabel,
  size = 18,
  variant = "secondary",
  type = "button",
  className = "",
  ...rest
}: IconButtonProps) {
  const variantClass = variant === "primary" ? "br-icon-btn-primary" : "";

  return (
    <button
      type={type}
      className={`br-icon-btn ${variantClass} ${className}`.trim()}
      aria-label={ariaLabel}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}
