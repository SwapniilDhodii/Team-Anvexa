import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { extractCandidatesFromBackend } from "./api/extractClient";
import {
  CANCELLED_MESSAGE,
  REQUEST_CHANGED_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE
} from "./constants";
import { EXAMPLE_REQUEST } from "./data/exampleRequest";
import { QUESTION_GREETING } from "./data/questionTemplates";
import { analyse, analyseWithCandidates } from "./engine/analyse";
import {
  buildBriefDocument,
  buildBriefText,
  buildChecklist,
  buildChecklistText,
  buildQuestionsText,
  type ChecklistDocument,
  type ChecklistItem
} from "./engine/brief";
import { buildQuestions } from "./engine/questions";
import type { AnalysisResult, Item, Question } from "./engine/types";
import { validateInput } from "./engine/validate";
import { BriefEditor } from "./ui/BriefEditor";
import { ChecklistView } from "./ui/ChecklistView";
import { CopyButton } from "./ui/CopyButton";
import { CountsBar } from "./ui/CountsBar";
import { InputPanel } from "./ui/InputPanel";
import { Notices } from "./ui/Notices";
import { OriginalView } from "./ui/OriginalView";
import { PrivacyNote } from "./ui/PrivacyNote";
import { QuestionList } from "./ui/QuestionList";
import { ReviewList } from "./ui/ReviewList";

type WorkspaceTab = "review" | "brief" | "checklist" | "questions";

const TAB_ORDER: WorkspaceTab[] = ["review", "brief", "checklist", "questions"];

export function App() {
  const [inputText, setInputText] = useState<string>("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("review");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<"error" | "info" | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [canRetryAi, setCanRetryAi] = useState<boolean>(false);

  const [customBriefText, setCustomBriefText] = useState<string | null>(null);
  const [checklistOverrides, setChecklistOverrides] = useState<
    Record<string, { text?: string; checked?: boolean }>
  >({});
  const [greeting, setGreeting] = useState<string>(QUESTION_GREETING);
  const [editableQuestions, setEditableQuestions] = useState<Question[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  function cancelPendingRequest() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  }

  function resetOutputs() {
    setAnalysis(null);
    setSelectedItemId(null);
    setActiveTab("review");
    setCustomBriefText(null);
    setChecklistOverrides({});
    setGreeting(QUESTION_GREETING);
    setEditableQuestions([]);
  }

  function handleInputChange(nextText: string) {
    cancelPendingRequest();
    setInputText(nextText);
    setCanRetryAi(false);
    if (analysis !== null) {
      resetOutputs();
      setStatusMessage(REQUEST_CHANGED_MESSAGE);
      setStatusKind("info");
    } else if (statusMessage !== null) {
      setStatusMessage(null);
      setStatusKind(null);
    }
  }

  function handleLoadExample() {
    cancelPendingRequest();
    setInputText(EXAMPLE_REQUEST);
    resetOutputs();
    setCanRetryAi(false);
    setStatusMessage("Example request loaded. Press Analyse to run the review.");
    setStatusKind("info");
  }

  function handleClear() {
    cancelPendingRequest();
    setInputText("");
    resetOutputs();
    setCanRetryAi(false);
    setStatusMessage(null);
    setStatusKind(null);
  }

  function handleCancel() {
    cancelPendingRequest();
    setCanRetryAi(false);
    setStatusMessage(CANCELLED_MESSAGE);
    setStatusKind("info");
  }

  function applyCompletedResult(
    nextResult: AnalysisResult,
    nextStatusMessage: string | null,
    nextStatusKind: "error" | "info" | null,
    allowRetry: boolean
  ) {
    setAnalysis(nextResult);
    setSelectedItemId(null);
    setActiveTab("review");
    setCustomBriefText(null);
    setChecklistOverrides({});
    setGreeting(QUESTION_GREETING);
    setEditableQuestions(nextResult.questions);
    setStatusMessage(nextStatusMessage);
    setStatusKind(nextStatusKind);
    setCanRetryAi(allowRetry);
  }

  async function handleAnalyse() {
    const validation = validateInput(inputText);
    if (!validation.ok) {
      cancelPendingRequest();
      resetOutputs();
      setCanRetryAi(false);
      setStatusMessage(validation.message);
      setStatusKind("error");
      return;
    }

    cancelPendingRequest();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    setCanRetryAi(false);
    setStatusMessage(null);
    setStatusKind(null);

    try {
      const apiResult = await extractCandidatesFromBackend(inputText, {
        signal: controller.signal
      });
      if (abortControllerRef.current !== controller) {
        return;
      }
      abortControllerRef.current = null;
      setIsLoading(false);

      if (!apiResult.ok) {
        if (apiResult.code === "CANCELLED") {
          setStatusMessage(CANCELLED_MESSAGE);
          setStatusKind("info");
          return;
        }
        const fallbackResult = analyse(inputText);
        if (!fallbackResult.ok) {
          resetOutputs();
          setStatusMessage(fallbackResult.message);
          setStatusKind("error");
          return;
        }
        applyCompletedResult(fallbackResult, apiResult.message, "error", true);
        return;
      }

      const merged = analyseWithCandidates(inputText, apiResult.candidates);
      if (!merged.ok) {
        resetOutputs();
        setStatusMessage(merged.message);
        setStatusKind("error");
        return;
      }

      const extraNotices: string[] = [];
      if (apiResult.droppedCount > 0) {
        extraNotices.push(`${apiResult.droppedCount} AI candidates were discarded.`);
      }
      if (apiResult.candidates.length === 0) {
        extraNotices.push(
          "AI returned zero valid candidates. Showing rules-only extraction."
        );
      }
      applyCompletedResult(
        { ...merged, notices: [...extraNotices, ...merged.notices] },
        null,
        null,
        false
      );
    } catch (error) {
      if (abortControllerRef.current !== controller) {
        return;
      }
      abortControllerRef.current = null;
      setIsLoading(false);
      console.error("Analysis failed unexpectedly:", error);
      resetOutputs();
      setStatusMessage(UNEXPECTED_ERROR_MESSAGE);
      setStatusKind("error");
    }
  }

  const liveResult = useMemo<AnalysisResult | null>(() => {
    if (!analysis) {
      return null;
    }
    const activeItems = analysis.items.filter((item) => !item.dismissed);
    return {
      ...analysis,
      counts: {
        confirmed: activeItems.filter((item) => item.label === "confirmed").length,
        unclear: activeItems.filter((item) => item.label === "unclear").length,
        missing: activeItems.filter((item) => item.label === "missing").length
      },
      questions: editableQuestions
    };
  }, [analysis, editableQuestions]);

  function updateItemsAndQuestions(nextItems: Item[]) {
    if (!analysis) {
      return;
    }
    const rebuiltQuestions = buildQuestions(analysis.originalText, nextItems);
    setAnalysis({
      ...analysis,
      items: nextItems,
      questions: rebuiltQuestions
    });
    setEditableQuestions(rebuiltQuestions);
  }

  function handleSelectItemFromSource(itemId: string) {
    setSelectedItemId(itemId);
    setActiveTab("review");
  }

  function handleUpdateItem(updated: Item) {
    if (!analysis) {
      return;
    }
    const nextItems = analysis.items.map((item) =>
      item.id === updated.id ? updated : item
    );
    updateItemsAndQuestions(nextItems);
  }

  function handleDismissItem(itemId: string) {
    if (!analysis) {
      return;
    }
    const nextItems = analysis.items.map((item) =>
      item.id === itemId ? { ...item, dismissed: true } : item
    );
    if (selectedItemId === itemId) {
      setSelectedItemId(null);
    }
    updateItemsAndQuestions(nextItems);
  }

  function handleRestoreItem(itemId: string) {
    if (!analysis) {
      return;
    }
    const nextItems = analysis.items.map((item) =>
      item.id === itemId ? { ...item, dismissed: false } : item
    );
    updateItemsAndQuestions(nextItems);
  }

  function handleChangeQuestion(id: string, nextText: string) {
    setEditableQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, text: nextText } : q))
    );
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") {
      return;
    }
    event.preventDefault();
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + offset + TAB_ORDER.length) % TAB_ORDER.length;
    const nextTab = TAB_ORDER[nextIndex];
    setActiveTab(nextTab);
    document.getElementById(`tab-${nextTab}`)?.focus();
  }

  const briefDoc = useMemo(
    () => (liveResult ? buildBriefDocument(liveResult) : null),
    [liveResult]
  );

  const generatedBriefText = useMemo(
    () => (liveResult ? buildBriefText(liveResult) : ""),
    [liveResult]
  );

  const activeBriefText = customBriefText ?? generatedBriefText;

  const checklistDoc = useMemo<ChecklistDocument | null>(() => {
    if (!liveResult) {
      return null;
    }
    const base = buildChecklist(liveResult);
    const mergedItems: ChecklistItem[] = base.items.map((row) => {
      const override = checklistOverrides[row.id];
      if (!override) {
        return row;
      }
      return {
        ...row,
        checked: override.checked ?? row.checked,
        text: override.text ?? row.text,
        origin: override.text !== undefined ? "user_edit" : row.origin
      };
    });
    return {
      ...base,
      items: mergedItems
    };
  }, [liveResult, checklistOverrides]);

  function handleToggleChecklistRow(id: string) {
    setChecklistOverrides((prev) => {
      const currentRow = checklistDoc?.items.find((r) => r.id === id);
      const nextChecked = !(prev[id]?.checked ?? currentRow?.checked ?? false);
      return {
        ...prev,
        [id]: { ...prev[id], checked: nextChecked }
      };
    });
  }

  function handleUpdateChecklistRowText(id: string, nextText: string) {
    setChecklistOverrides((prev) => ({
      ...prev,
      [id]: { ...prev[id], text: nextText }
    }));
  }

  const fullOutputText = useMemo(() => {
    if (!liveResult || !checklistDoc) {
      return "";
    }
    return [
      activeBriefText,
      buildChecklistText(checklistDoc),
      buildQuestionsText(editableQuestions, greeting)
    ].join("\n\n---\n\n");
  }, [liveResult, checklistDoc, activeBriefText, editableQuestions, greeting]);

  const activeItemCount = liveResult
    ? liveResult.items.filter((i) => !i.dismissed).length
    : 0;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="site-header">
        <div className="header-inner">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 28 28" width="28" height="28" fill="none">
                <rect x="1" y="1" width="26" height="26" rx="5" fill="#111111" />
                <path
                  d="M7.5 8h8.5l3 3v9a1 1 0 0 1-1 1H7.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"
                  fill="#ffffff"
                />
                <path d="M16 8v3h3" fill="#a1a1aa" />
                <path
                  d="m10 15.2 2 1.9 4-3.8"
                  stroke="#111111"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h1 className="brand-wordmark">BriefReady</h1>
              <p className="brand-tagline">
                A brief that shows its holes instead of hiding them.
              </p>
            </div>
          </div>

          <span className="header-scope-tag">Website project briefs</span>
        </div>
      </header>

      <main id="main-content" className="main-container">
        <PrivacyNote />

        <div className={liveResult ? "top-workbench-grid" : "input-solo-stage"}>
          <InputPanel
            value={inputText}
            isLoading={isLoading}
            canRetryAi={canRetryAi}
            statusMessage={statusMessage}
            statusKind={statusKind}
            compact={Boolean(liveResult)}
            onChange={handleInputChange}
            onAnalyse={() => {
              void handleAnalyse();
            }}
            onCancel={handleCancel}
            onRetryAi={() => {
              void handleAnalyse();
            }}
            onLoadExample={handleLoadExample}
            onClear={handleClear}
          />

          {liveResult && (
            <CountsBar
              mode={liveResult.mode}
              confirmed={liveResult.counts.confirmed}
              unclear={liveResult.counts.unclear}
              missing={liveResult.counts.missing}
              quotesFound={liveResult.checks.quotesFound}
              quotesTotal={liveResult.checks.quotesTotal}
              downgraded={liveResult.checks.downgraded}
              rejectedCandidates={liveResult.checks.rejectedCandidates}
            />
          )}
        </div>

        {liveResult && briefDoc && checklistDoc && (
          <section className="workbench-split" aria-label="Brief inspection workbench">
            <div className="workbench-left">
              <OriginalView
                originalText={liveResult.originalText}
                items={liveResult.items}
                selectedItemId={selectedItemId}
                onSelectItem={handleSelectItemFromSource}
              />
            </div>

            <div className="card workbench-right">
              <div className="workbench-tabs-bar">
                <div className="tab-strip" role="tablist" aria-label="Brief outputs">
                  <button
                    id="tab-review"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "review"}
                    aria-controls="panel-review"
                    className={`tab-btn ${activeTab === "review" ? "is-active" : ""}`}
                    onClick={() => setActiveTab("review")}
                    onKeyDown={(e) => handleTabKeyDown(e, 0)}
                  >
                    Review ({activeItemCount})
                  </button>
                  <button
                    id="tab-brief"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "brief"}
                    aria-controls="panel-brief"
                    className={`tab-btn ${activeTab === "brief" ? "is-active" : ""}`}
                    onClick={() => setActiveTab("brief")}
                    onKeyDown={(e) => handleTabKeyDown(e, 1)}
                  >
                    Draft brief
                  </button>
                  <button
                    id="tab-checklist"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "checklist"}
                    aria-controls="panel-checklist"
                    className={`tab-btn ${activeTab === "checklist" ? "is-active" : ""}`}
                    onClick={() => setActiveTab("checklist")}
                    onKeyDown={(e) => handleTabKeyDown(e, 2)}
                  >
                    Checklist ({checklistDoc.items.length})
                  </button>
                  <button
                    id="tab-questions"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "questions"}
                    aria-controls="panel-questions"
                    className={`tab-btn ${activeTab === "questions" ? "is-active" : ""}`}
                    onClick={() => setActiveTab("questions")}
                    onKeyDown={(e) => handleTabKeyDown(e, 3)}
                  >
                    Questions ({editableQuestions.length})
                  </button>
                </div>

                <CopyButton text={fullOutputText} label="Copy all" buttonId="copy-all-btn" />
              </div>

              <div className="workbench-tab-body">
                {activeTab === "review" && (
                  <div
                    id="panel-review"
                    role="tabpanel"
                    aria-labelledby="tab-review"
                    className="tab-panel"
                  >
                    <Notices notices={liveResult.notices} />
                    <ReviewList
                      items={liveResult.items}
                      selectedItemId={selectedItemId}
                      onSelectItem={setSelectedItemId}
                      onUpdateItem={handleUpdateItem}
                      onDismissItem={handleDismissItem}
                      onRestoreItem={handleRestoreItem}
                    />
                  </div>
                )}

                {activeTab === "brief" && (
                  <div
                    id="panel-brief"
                    role="tabpanel"
                    aria-labelledby="tab-brief"
                    className="tab-panel"
                  >
                    <BriefEditor
                      briefDoc={briefDoc}
                      briefText={activeBriefText}
                      hasCustomEdit={customBriefText !== null}
                      onChangeBriefText={setCustomBriefText}
                      onResetBriefText={() => setCustomBriefText(null)}
                    />
                  </div>
                )}

                {activeTab === "checklist" && (
                  <div
                    id="panel-checklist"
                    role="tabpanel"
                    aria-labelledby="tab-checklist"
                    className="tab-panel"
                  >
                    <ChecklistView
                      checklist={checklistDoc}
                      onToggleRow={handleToggleChecklistRow}
                      onUpdateRowText={handleUpdateChecklistRowText}
                    />
                  </div>
                )}

                {activeTab === "questions" && (
                  <div
                    id="panel-questions"
                    role="tabpanel"
                    aria-labelledby="tab-questions"
                    className="tab-panel"
                  >
                    <QuestionList
                      greeting={greeting}
                      questions={editableQuestions}
                      onChangeGreeting={setGreeting}
                      onChangeQuestion={handleChangeQuestion}
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
