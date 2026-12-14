import { Icon } from "./Icon";

export type StageStatus = "pending" | "active" | "done" | "error";

export interface StageItem {
  id: string;
  label: string;
  status: StageStatus;
  detail?: string;
}

interface StageListProps {
  stages: readonly StageItem[];
  ariaLabel?: string;
}

/**
 * Displays real asynchronous pipeline stages (`pending`, `active`, `done`, `error`)
 * without invented percentage bars or simulated timers.
 */
export function StageList({ stages, ariaLabel = "Analysis stages" }: StageListProps) {
  return (
    <ol className="br-stage-list" aria-label={ariaLabel}>
      {stages.map((stage, index) => {
        const stateClass =
          stage.status === "done"
            ? "is-done"
            : stage.status === "active"
              ? "is-active"
              : stage.status === "error"
                ? "is-error"
                : "";

        return (
          <li
            key={stage.id}
            className={`br-stage-item ${stateClass}`.trim()}
            aria-current={stage.status === "active" ? "step" : undefined}
          >
            <span className="br-stage-indicator" aria-hidden="true">
              {stage.status === "done" ? (
                <Icon name="check" size={16} />
              ) : stage.status === "active" ? (
                <span className="br-spinner" />
              ) : stage.status === "error" ? (
                <Icon name="error" size={16} />
              ) : (
                <span>{index + 1}</span>
              )}
            </span>
            <div>
              <span>{stage.label}</span>
              {stage.detail && <p className="br-stage-detail">{stage.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
