import type { ReactNode } from "react";

interface CardProps {
  title?: string;
  description?: string;
  headingId?: string;
  actions?: ReactNode;
  selected?: boolean;
  interactive?: boolean;
  ariaLabel?: string;
  as?: "section" | "article" | "div";
  className?: string;
  children: ReactNode;
}

/**
 * Bounded surface container with 1px hairline border (`--line`), 12px radius,
 * optional header bar, and explicit selection styling.
 */
export function Card({
  title,
  description,
  headingId,
  actions,
  selected = false,
  interactive = false,
  ariaLabel,
  as: Element = title ? "section" : "div",
  className = "",
  children
}: CardProps) {
  const interactiveClass = interactive ? "br-card-interactive" : "";
  const classes =
    `br-card ${selected ? "is-selected" : ""} ${interactiveClass} ${className}`.trim();

  return (
    <Element
      className={classes}
      aria-labelledby={title && headingId ? headingId : undefined}
      aria-label={!title ? ariaLabel : undefined}
    >
      {(title || actions) && (
        <div className="br-panel-header">
          <div>
            {title && (
              <h2 id={headingId} className="br-panel-title">
                {title}
              </h2>
            )}
            {description && <p className="br-panel-desc">{description}</p>}
          </div>
          {actions && <div className="br-topbar-actions">{actions}</div>}
        </div>
      )}
      {children}
    </Element>
  );
}
