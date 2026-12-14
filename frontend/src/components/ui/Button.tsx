import { forwardRef, useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "quiet" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  loading?: boolean;
  icon?: IconName;
  disabledReason?: string;
  children: ReactNode;
}

/**
 * Shared accessible button supporting primary, secondary, ghost, and danger styles,
 * loading state, minimum 44px target height, and an explicit visible reason when disabled.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    loading = false,
    icon,
    disabled,
    disabledReason,
    type = "button",
    className = "",
    children,
    ...rest
  },
  ref
) {
  const reasonId = useId();
  const normalizedVariant = variant === "quiet" ? "ghost" : variant;
  const variantClass = `br-btn-${normalizedVariant}`;
  const sizeClass = size === "sm" ? "br-btn-sm" : "";
  const classes = `br-btn ${variantClass} ${sizeClass} ${className}`.trim();
  const isDisabled = Boolean(disabled || loading);
  const showReason = Boolean(isDisabled && !loading && disabledReason);

  const buttonNode = (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-describedby={showReason ? reasonId : rest["aria-describedby"]}
      {...rest}
    >
      {loading ? (
        <span className="br-spinner" aria-hidden="true" />
      ) : icon ? (
        <Icon name={icon} size={16} />
      ) : null}
      <span>{children}</span>
    </button>
  );

  if (!showReason) {
    return buttonNode;
  }

  return (
    <span className="br-btn-wrap">
      {buttonNode}
      <span id={reasonId} className="br-disabled-reason">
        {disabledReason}
      </span>
    </span>
  );
});
