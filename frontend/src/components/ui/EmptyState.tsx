import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

interface EmptyStateProps {
  title: string;
  body: string;
  icon?: IconName;
  action?: ReactNode;
}

/**
 * Plain-voiced empty state container prompting one clear next step.
 */
export function EmptyState({
  title,
  body,
  icon = "fileText",
  action
}: EmptyStateProps) {
  return (
    <section className="br-empty-state" aria-label={title}>
      <Icon name={icon} size={22} />
      <h2 className="br-empty-title">{title}</h2>
      <p className="br-empty-body">{body}</p>
      {action}
    </section>
  );
}
