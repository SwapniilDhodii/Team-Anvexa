import { AnalysingArt } from "../../components/art/Illustrations";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Notice } from "../../components/ui/Notice";
import { StageList, type StageItem } from "../../components/ui/StageList";

export type ProgressPhase = "sending" | "waiting_ai" | "checking_quotes" | "building_review";

interface ProgressScreenProps {
  phase: ProgressPhase;
  isLoading: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onRetry: () => void;
  onBackToInput: () => void;
}

const PROGRESS_STEPS: Array<{ id: ProgressPhase; label: string }> = [
  { id: "sending", label: "Sending your text" },
  { id: "waiting_ai", label: "Waiting for AI extraction" },
  { id: "checking_quotes", label: "Checking every quote against your original text" },
  { id: "building_review", label: "Building findings" }
];

/**
 * Analysis progress screen aligned with Panel 6: centered calm card, geometric inspection
 * illustration, real `StageList` states without invented percentage numbers, Cancel aborting cleanly,
 * and preserved user text on cancel or failure.
 */
export function ProgressScreen({
  phase,
  isLoading,
  errorMessage,
  onCancel,
  onRetry,
  onBackToInput
}: ProgressScreenProps) {
  const foundIndex = PROGRESS_STEPS.findIndex((step) => step.id === phase);
  const activeIndex = foundIndex >= 0 ? foundIndex : 0;

  const stageItems: StageItem[] = PROGRESS_STEPS.map((step, index) => {
    if (!isLoading) {
      if (index < activeIndex) {
        return { id: step.id, label: step.label, status: "done" };
      }
      if (index === activeIndex) {
        return { id: step.id, label: step.label, status: "error" };
      }
      return { id: step.id, label: step.label, status: "pending" };
    }
    if (index < activeIndex) {
      return { id: step.id, label: step.label, status: "done" };
    }
    if (index === activeIndex) {
      return { id: step.id, label: step.label, status: "active" };
    }
    return { id: step.id, label: step.label, status: "pending" };
  });

  const currentStage = PROGRESS_STEPS[activeIndex];
  const completedSteps = stageItems.filter((item) => item.status === "done").length;

  return (
    <div className="br-progress-focus-card">
      <Card
        title={isLoading ? "Analysing..." : "Analysis stopped"}
        description="Running extraction and checking every quote against your original request."
        headingId="s-progress-heading"
        actions={
          <div className="br-start-actions">
            {isLoading && (
              <Button variant="secondary" icon="close" onClick={onCancel}>
                Cancel
              </Button>
            )}
            {!isLoading && (
              <>
                <Button variant="primary" icon="undo" onClick={onRetry}>
                  Retry
                </Button>
                <Button variant="ghost" onClick={onBackToInput}>
                  Return to request
                </Button>
              </>
            )}
          </div>
        }
      >
        <div className="br-progress-art-wrap">
          <AnalysingArt />
        </div>

        <div role="status" aria-live="polite" className="br-progress-status-row">
          {isLoading && <span className="br-spinner" aria-hidden="true" />}
          <span>
            {isLoading
              ? `Analysing... (${currentStage?.label ?? "Working"})`
              : "Analysis did not complete."}
          </span>
        </div>

        <progress
          className="br-progress-track"
          max={PROGRESS_STEPS.length}
          value={completedSteps}
          aria-hidden="true"
        />

        <StageList stages={stageItems} />

        {errorMessage && (
          <div className="br-banner-stack">
            <Notice tone="error" message={errorMessage} onRetry={onRetry} />
          </div>
        )}
      </Card>
    </div>
  );
}
