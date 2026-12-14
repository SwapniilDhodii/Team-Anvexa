import { useEffect, useMemo, useRef, useState } from "react";
import {
  createProject,
  createProjectMessage,
  deleteAccount as deleteAccountApi,
  deleteProject as deleteProjectApi,
  getCurrentAccount,
  getProject as getProjectApi,
  listProjectMessages,
  listProjects,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateProject,
  type AccountUser,
  type ProjectSavePayload,
  type ProjectSummary
} from "./api/accountClient";
import {
  extractCandidatesFromBackend,
  extractMessageCandidatesFromBackend,
  extractReplyCandidatesFromBackend
} from "./api/extractClient";
import {
  sendChatMessageToBackend,
  validateChatMessage
} from "./api/chatClient";
import { Button } from "./components/ui/Button";
import { CopyButton } from "./components/ui/CopyButton";
import { Dialog } from "./components/ui/Dialog";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { LiveRegion } from "./components/ui/LiveRegion";
import { Notice } from "./components/ui/Notice";
import type { TabOption } from "./components/ui/Tabs";
import { AppShell, type StepNavTarget } from "./components/shell/AppShell";
import type { SidebarFooterLink, SidebarNavGroup } from "./components/shell/Sidebar";
import type { TopBarSaveStatus } from "./components/shell/TopBar";
import {
  CANCELLED_MESSAGE,
  REQUEST_CHANGED_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE
} from "./constants";
import { EXAMPLE_REQUEST } from "./data/exampleRequest";
import { QUESTION_GREETING, MAX_QUESTIONS } from "./data/questionTemplates";
import { RISK_LABELS } from "./data/riskRules";
import { analyse, analyseWithCandidates } from "./engine/analyse";
import {
  buildBriefDocument,
  buildChecklist,
  type ChecklistDocument,
  type ChecklistItem
} from "./engine/brief";
import {
  acceptChangeFinding,
  analyseFollowupMessage,
  captureBaselineSnapshot,
  dismissChangeFinding
} from "./engine/changeCheck";
import { undoLastHistoryEntry } from "./engine/history";
import { buildQuestions } from "./engine/questions";
import {
  acceptChatProposal,
  countInvalidProposalQuotes,
  editChatProposal,
  rejectChatProposal,
  validateProposals
} from "./engine/proposals";
import {
  acceptReplyProposal,
  analyseReply,
  editReplyProposal,
  findConflictingConfirmedItems,
  rejectReplyProposal,
  type NoAnswerOutcome
} from "./engine/reply";
import { applyRiskRanking, overrideItemRisk } from "./engine/risk";
import {
  parseAndVerifySessionFile,
  serializeSessionFile
} from "./engine/sessionFile";
import type {
  AnalysisMode,
  AnalysisResult,
  ChangeFinding,
  ChatMessage,
  DecisionId,
  HistoryEntry,
  Item,
  Label,
  Proposal,
  Question,
  ReplyProposal,
  RiskLevel
} from "./engine/types";
import {
  validateInput,
  validateMessageInput,
  validateReplyInput
} from "./engine/validate";
import {
  addUserDefinedRequirement,
  editItemWordingNonDestructive,
  reclassifyItemSetByYou,
  toggleItemDismissWithHistory,
  type ReviewMutationResult
} from "./ui/components/reviewMutations";
import { CreateAccountScreen } from "./components/screens/CreateAccountScreen";
import { DashboardScreen } from "./components/screens/DashboardScreen";
import { EvidenceScreen } from "./components/screens/EvidenceScreen";
import { OverviewScreen } from "./components/screens/OverviewScreen";
import { ProfileScreen } from "./components/screens/ProfileScreen";
import {
  RequirementsScreen,
  type RequirementsLabelFilter
} from "./components/screens/RequirementsScreen";
import { RiskScreen } from "./components/screens/RiskScreen";
import { SignInScreen } from "./components/screens/SignInScreen";
import { BriefScreen } from "./ui/screens/BriefScreen";
import { ConversationScreen } from "./ui/screens/ConversationScreen";
import { DeliverablesScreen } from "./ui/screens/DeliverablesScreen";
import { ExportScreen } from "./ui/screens/ExportScreen";
import {
  FinalReviewScreen,
  type FinalJumpTarget
} from "./ui/screens/FinalReviewScreen";
import { HelpScreen } from "./ui/screens/HelpScreen";
import {
  NewAnalysisScreen,
  type ClientInputSource
} from "./ui/screens/NewAnalysisScreen";
import { NewMessageScreen } from "./ui/screens/NewMessageScreen";
import { PrivacyScreen } from "./ui/screens/PrivacyScreen";
import { ProgressScreen, type ProgressPhase } from "./ui/screens/ProgressScreen";
import {
  QuestionsScreen,
  type AnsweredQuestionRecord
} from "./ui/screens/QuestionsScreen";
import { ReplyScreen } from "./ui/screens/ReplyScreen";
import { StartScreen } from "./ui/screens/StartScreen";
import {
  buildBriefSectionsFromDoc,
  buildExtendedChecklistText,
  compileSectionsToBriefText,
  generatePlainQuestionsMessage,
  syncBriefSections,
  type BriefSectionItem,
  type CustomDeliverableItem,
  type EditableQuestionItem
} from "./ui/screens/workspaceDocState";

type WorkspaceTab =
  | "overview"
  | "requirements"
  | "evidence"
  | "risk"
  | "brief"
  | "checklist"
  | "questions"
  | "changes"
  | "chat"
  | "final"
  | "export";
type AppSection =
  | "start"
  | "new"
  | "progress"
  | "workspace"
  | "dashboard"
  | "signin"
  | "register"
  | "profile"
  | "privacy"
  | "help";

export function App() {
  const [inputText, setInputText] = useState<string>("");
  const [projectName, setProjectName] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");
  const [inputSource, setInputSource] = useState<ClientInputSource>("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [requirementsFilter, setRequirementsFilter] = useState<RequirementsLabelFilter>("all");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<"error" | "info" | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [progressPhase, setProgressPhase] = useState<ProgressPhase>("sending");
  const [canRetryAi, setCanRetryAi] = useState<boolean>(false);
  const [duplicatePromptOpen, setDuplicatePromptOpen] = useState<boolean>(false);

  const [briefSections, setBriefSections] = useState<BriefSectionItem[]>([]);
  const [checklistOverrides, setChecklistOverrides] = useState<
    Record<string, { text?: string; checked?: boolean }>
  >({});
  const [customDeliverables, setCustomDeliverables] = useState<CustomDeliverableItem[]>([]);
  const [greeting, setGreeting] = useState<string>(QUESTION_GREETING);
  const [editableQuestions, setEditableQuestions] = useState<EditableQuestionItem[]>([]);
  const [showStart, setShowStart] = useState<boolean>(true);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [activeSection, setActiveSection] = useState<AppSection>("start");
  const [sectionHistory, setSectionHistory] = useState<AppSection[]>([]);
  const [isClearDialogOpen, setIsClearDialogOpen] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [answeredRecords, setAnsweredRecords] = useState<AnsweredQuestionRecord[]>([]);
  const [acceptedSeqByProposalId, setAcceptedSeqByProposalId] = useState<
    Record<string, number>
  >({});

  const [isReplyBoxOpen, setIsReplyBoxOpen] = useState<boolean>(false);
  const [selectedReplyQuestionIds, setSelectedReplyQuestionIds] = useState<string[]>([]);
  const [replyText, setReplyText] = useState<string>("");
  const [replySourceText, setReplySourceText] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<AnalysisMode | null>(null);
  const [replyChecks, setReplyChecks] = useState<{
    quotesFound: number;
    quotesTotal: number;
    downgraded: number;
    rejectedCandidates: number;
  } | null>(null);
  const [replyIsLoading, setReplyIsLoading] = useState<boolean>(false);
  const [replyCanRetryAi, setReplyCanRetryAi] = useState<boolean>(false);
  const [replyStatusMessage, setReplyStatusMessage] = useState<string | null>(null);
  const [replyStatusKind, setReplyStatusKind] = useState<"error" | "info" | null>(null);
  const [replyProposals, setReplyProposals] = useState<ReplyProposal[]>([]);
  const [replyNoAnswerNotes, setReplyNoAnswerNotes] = useState<NoAnswerOutcome[]>([]);
  const [replyConflicts, setReplyConflicts] = useState<Record<string, Item[]>>({});
  const replyAbortControllerRef = useRef<AbortController | null>(null);

  const [changeMessageText, setChangeMessageText] = useState<string>("");
  const [changeSourceText, setChangeSourceText] = useState<string | null>(null);
  const [changeMode, setChangeMode] = useState<AnalysisMode | null>(null);
  const [changeChecks, setChangeChecks] = useState<{
    quotesFound: number;
    quotesTotal: number;
    downgraded: number;
    rejectedCandidates: number;
  } | null>(null);
  const [changeBaselineSnapshot, setChangeBaselineSnapshot] = useState<Item[]>([]);
  const [changeFindings, setChangeFindings] = useState<ChangeFinding[]>([]);
  const [acceptedFindingSeqById, setAcceptedFindingSeqById] = useState<
    Record<string, number>
  >({});
  const [changeIsLoading, setChangeIsLoading] = useState<boolean>(false);
  const [changeCanRetryAi, setChangeCanRetryAi] = useState<boolean>(false);
  const [changeStatusMessage, setChangeStatusMessage] = useState<string | null>(null);
  const [changeStatusKind, setChangeStatusKind] = useState<"error" | "info" | null>(null);
  const changeAbortControllerRef = useRef<AbortController | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatProposals, setChatProposals] = useState<Proposal[]>([]);
  const [proposalsByMessageId, setProposalsByMessageId] = useState<Record<string, string[]>>({});
  const [chatComposerText, setChatComposerText] = useState<string>("");
  const [chatIncludeBrief, setChatIncludeBrief] = useState<boolean>(false);
  const [chatIsLoading, setChatIsLoading] = useState<boolean>(false);
  const [chatStatusMessage, setChatStatusMessage] = useState<string | null>(null);
  const [chatLastFailedPrompt, setChatLastFailedPrompt] = useState<string | null>(null);
  const [chatDiscardedNotice, setChatDiscardedNotice] = useState<string | null>(null);
  const [acceptedChatProposalSeqById, setAcceptedChatProposalSeqById] = useState<
    Record<string, number>
  >({});
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const [sessionFileError, setSessionFileError] = useState<string | null>(null);

  const [authUser, setAuthUser] = useState<AccountUser | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState<boolean>(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState<string>("");
  const [projectSort, setProjectSort] = useState<"updated" | "created" | "name">("updated");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<TopBarSaveStatus>("guest");
  const lastSavedSnapshotRef = useRef<string>("");

  async function refreshSavedProjects(
    query: string = projectSearch,
    sort: "updated" | "created" | "name" = projectSort,
    options: { keepAuthOnError?: boolean } = {}
  ): Promise<boolean> {
    setProjectsLoading(true);
    setProjectsError(null);
    const res = await listProjects({ query, sort });
    setProjectsLoading(false);
    if (!res.ok) {
      if (res.code === "AUTH_REQUIRED" && !options.keepAuthOnError) {
        setAuthUser(null);
        setCsrfToken(null);
        setSavedProjects([]);
        setSaveStatus("guest");
      }
      setProjectsError(
        res.code === "AUTH_REQUIRED" && options.keepAuthOnError
          ? "Signed in, but the browser did not retain the session cookie. Ensure localhost HTTP dev uses the Vite /api proxy and SESSION_COOKIE_SECURE=false on the backend."
          : res.message
      );
      return false;
    }
    setSavedProjects(res.data.projects);
    return true;
  }

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    let mounted = true;
    void getCurrentAccount().then((res) => {
      if (!mounted) {
        return;
      }
      if (res.ok) {
        setAuthUser(res.data.user);
        setCsrfToken(res.data.csrf_token);
        setSaveStatus("idle");
        void refreshSavedProjects("", "updated");
      }
    });
    return () => {
      mounted = false;
      abortControllerRef.current?.abort();
      replyAbortControllerRef.current?.abort();
      changeAbortControllerRef.current?.abort();
      chatAbortControllerRef.current?.abort();
    };
    // Run initial session probe once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function navigateTo(nextSection: AppSection) {
    setShowStart(nextSection === "start");
    const isSiblingAuth =
      (activeSection === "signin" || activeSection === "register") &&
      (nextSection === "signin" || nextSection === "register");
    const isSiblingInfo =
      (activeSection === "help" || activeSection === "privacy") &&
      (nextSection === "help" || nextSection === "privacy");

    if (nextSection !== activeSection && !isSiblingAuth && !isSiblingInfo) {
      setSectionHistory((prev) => {
        const cleaned = prev.filter((sec) => sec !== nextSection);
        return [...cleaned.slice(-7), activeSection];
      });
    }
    setActiveSection(nextSection);
  }

  function getFallbackReturnSection(): AppSection {
    if (authUser) {
      return analysis && activeSection !== "dashboard" ? "workspace" : "dashboard";
    }
    if (analysis) {
      return "workspace";
    }
    return showStart ? "start" : "new";
  }

  function getReturnSection(): AppSection {
    const last = sectionHistory[sectionHistory.length - 1];
    if (last && last !== activeSection) {
      return last;
    }
    return getFallbackReturnSection();
  }

  function navigateBack() {
    const target = getReturnSection();
    setSectionHistory((prev) => prev.slice(0, -1));
    setShowStart(target === "start");
    setActiveSection(target);
  }

  function cancelPendingRequest() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  }

  function cancelPendingReply() {
    if (replyAbortControllerRef.current) {
      replyAbortControllerRef.current.abort();
      replyAbortControllerRef.current = null;
    }
    setReplyIsLoading(false);
  }

  function cancelPendingChangeCheck() {
    if (changeAbortControllerRef.current) {
      changeAbortControllerRef.current.abort();
      changeAbortControllerRef.current = null;
    }
    setChangeIsLoading(false);
  }

  function cancelPendingChat() {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    setChatIsLoading(false);
  }

  function clearConversationState() {
    cancelPendingChat();
    setChatMessages([]);
    setChatProposals([]);
    setProposalsByMessageId({});
    setChatComposerText("");
    setChatIncludeBrief(false);
    setChatStatusMessage(null);
    setChatLastFailedPrompt(null);
    setChatDiscardedNotice(null);
    setAcceptedChatProposalSeqById({});
  }

  function clearReplyComposerResults() {
    setReplySourceText(null);
    setReplyMode(null);
    setReplyChecks(null);
    setReplyCanRetryAi(false);
    setReplyStatusMessage(null);
    setReplyStatusKind(null);
    setReplyProposals([]);
    setReplyNoAnswerNotes([]);
    setReplyConflicts({});
  }

  function clearChangeCheckResults() {
    setChangeSourceText(null);
    setChangeMode(null);
    setChangeChecks(null);
    setChangeBaselineSnapshot([]);
    setChangeFindings([]);
    setChangeCanRetryAi(false);
    setChangeStatusMessage(null);
    setChangeStatusKind(null);
  }

  function resetOutputs() {
    cancelPendingReply();
    cancelPendingChangeCheck();
    clearConversationState();
    setAnalysis(null);
    setSelectedItemId(null);
    setActiveTab("overview");
    setRequirementsFilter("all");
    setBriefSections([]);
    setChecklistOverrides({});
    setCustomDeliverables([]);
    setGreeting(QUESTION_GREETING);
    setEditableQuestions([]);
    setHistory([]);
    setAnsweredRecords([]);
    setAcceptedSeqByProposalId({});
    setAcceptedFindingSeqById({});
    setIsReplyBoxOpen(false);
    setSelectedReplyQuestionIds([]);
    setReplyText("");
    clearReplyComposerResults();
    setChangeMessageText("");
    clearChangeCheckResults();
    setSessionFileError(null);
    setActiveProjectId(null);
    lastSavedSnapshotRef.current = "";
    setSaveStatus(authUser ? "idle" : "guest");
  }

  function handleInputChange(nextText: string) {
    cancelPendingRequest();
    setInputText(nextText);
    setCanRetryAi(false);
    setDuplicatePromptOpen(false);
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
    navigateTo("new");
    setInputText(EXAMPLE_REQUEST);
    resetOutputs();
    setCanRetryAi(false);
    setDuplicatePromptOpen(false);
    setStatusMessage("Example request loaded. Press Check requirements to run.");
    setStatusKind("info");
    setLiveAnnouncement("Example request loaded.");
  }

  function handleStartAnalysis() {
    cancelPendingRequest();
    cancelPendingReply();
    cancelPendingChangeCheck();
    cancelPendingChat();
    setInputText("");
    setProjectName("");
    setClientName("");
    setInputSource("");
    resetOutputs();
    setCanRetryAi(false);
    setDuplicatePromptOpen(false);
    setStatusMessage(null);
    setStatusKind(null);
    navigateTo("new");
    setLiveAnnouncement("Started a new empty analysis.");
  }

  function handleClear() {
    cancelPendingRequest();
    cancelPendingReply();
    cancelPendingChangeCheck();
    cancelPendingChat();
    setInputText("");
    setProjectName("");
    setClientName("");
    setInputSource("");
    resetOutputs();
    setCanRetryAi(false);
    setDuplicatePromptOpen(false);
    setStatusMessage(null);
    setStatusKind(null);
    setShowStart(false);
    setSectionHistory([]);
    setActiveSection(authUser && activeSection === "dashboard" ? "dashboard" : "new");
    setLiveAnnouncement(
      "Cleared client request, project metadata, replies, change findings, AI conversation, history, and draft outputs."
    );
  }

  function handleCancel() {
    cancelPendingRequest();
    setCanRetryAi(false);
    setStatusMessage(CANCELLED_MESSAGE);
    setStatusKind("info");
    setActiveSection("progress");
    setLiveAnnouncement(CANCELLED_MESSAGE);
  }

  function applyCompletedResult(
    nextResult: AnalysisResult,
    nextStatusMessage: string | null,
    nextStatusKind: "error" | "info" | null,
    allowRetry: boolean
  ) {
    setAnalysis(nextResult);
    setSelectedItemId(null);
    setActiveTab("overview");
    setRequirementsFilter("all");
    setActiveSection("workspace");
    setDuplicatePromptOpen(false);
    setBriefSections(buildBriefSectionsFromDoc(buildBriefDocument(nextResult)));
    setChecklistOverrides({});
    setCustomDeliverables([]);
    setGreeting(QUESTION_GREETING);
    setEditableQuestions(nextResult.questions);
    setStatusMessage(nextStatusMessage);
    setStatusKind(nextStatusKind);
    setCanRetryAi(allowRetry);
    setHistory([]);
    setAnsweredRecords([]);
    setAcceptedSeqByProposalId({});
    setAcceptedFindingSeqById({});
    clearConversationState();
    setIsReplyBoxOpen(false);
    setSelectedReplyQuestionIds([]);
    setReplyText("");
    clearReplyComposerResults();
    setChangeMessageText("");
    clearChangeCheckResults();
    setSessionFileError(null);
    setActiveProjectId(null);
    lastSavedSnapshotRef.current = "";
    setSaveStatus(authUser ? "saving" : "guest");
    setLiveAnnouncement(
      `Analysis complete: ${nextResult.counts.confirmed} confirmed, ${nextResult.counts.unclear} unclear, ${nextResult.counts.missing} missing.`
    );
  }

  async function handleAnalyse(force = false) {
    const validation = validateInput(inputText);
    if (!validation.ok) {
      cancelPendingRequest();
      resetOutputs();
      setCanRetryAi(false);
      setDuplicatePromptOpen(false);
      setShowStart(false);
      setActiveSection("new");
      setStatusMessage(validation.message);
      setStatusKind("error");
      return;
    }

    if (!force && analysis !== null && inputText === analysis.originalText) {
      setDuplicatePromptOpen(true);
      setShowStart(false);
      setActiveSection("new");
      setLiveAnnouncement("This text is already analysed. Analyse again?");
      return;
    }

    cancelPendingRequest();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setShowStart(false);
    setDuplicatePromptOpen(false);
    setIsLoading(true);
    setProgressPhase("sending");
    setActiveSection("progress");
    setCanRetryAi(false);
    setStatusMessage(null);
    setStatusKind(null);

    try {
      setProgressPhase("waiting_ai");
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
          setActiveSection("progress");
          return;
        }
        setProgressPhase("checking_quotes");
        const fallbackResult = analyse(inputText);
        if (!fallbackResult.ok) {
          resetOutputs();
          setStatusMessage(fallbackResult.message);
          setStatusKind("error");
          setActiveSection("new");
          return;
        }
        setProgressPhase("building_review");
        applyCompletedResult(fallbackResult, apiResult.message, "error", true);
        return;
      }

      setProgressPhase("checking_quotes");
      const merged = analyseWithCandidates(inputText, apiResult.candidates);
      if (!merged.ok) {
        resetOutputs();
        setStatusMessage(merged.message);
        setStatusKind("error");
        setActiveSection("new");
        return;
      }

      setProgressPhase("building_review");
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
    } catch {
      if (abortControllerRef.current !== controller) {
        return;
      }
      abortControllerRef.current = null;
      setIsLoading(false);
      resetOutputs();
      setStatusMessage(UNEXPECTED_ERROR_MESSAGE);
      setStatusKind("error");
      setActiveSection("progress");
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
    const rankedItems = applyRiskRanking(nextItems);
    const rebuiltQuestions = buildQuestions(analysis.originalText, rankedItems);
    setAnalysis({
      ...analysis,
      items: rankedItems,
      questions: rebuiltQuestions
    });
    setEditableQuestions(rebuiltQuestions);
  }

  function handleSelectItemFromSource(itemId: string) {
    setSelectedItemId(itemId);
    const target = liveResult?.items.find((item) => item.id === itemId && !item.dismissed);
    if (!target) {
      return;
    }
    setLiveAnnouncement(`Selected ${target.label} finding: ${target.title}.`);
  }

  function handleOpenRequirementsFilter(filter: RequirementsLabelFilter) {
    setRequirementsFilter(filter);
    setActiveSection("workspace");
    setActiveTab("requirements");
    const labelText = filter === "all" ? "all" : filter;
    setLiveAnnouncement(`Opened Requirements filtered to ${labelText}.`);
  }

  function handleInspectItemFromOverview(itemId: string) {
    const target = liveResult?.items.find((item) => item.id === itemId && !item.dismissed);
    if (!target) {
      return;
    }
    setSelectedItemId(itemId);
    setActiveSection("workspace");
    setActiveTab("evidence");
    setLiveAnnouncement(`Opened Evidence screen for ${target.title}.`);
  }

  function handleOpenQuestionFromItem(item: Item) {
    setActiveTab("questions");
    setLiveAnnouncement(`Opened Questions tab for ${item.decision}.`);
  }

  function applyReviewMutation(
    result: ReviewMutationResult,
    announcement: string
  ): ReviewMutationResult {
    if (!analysis || !result.ok) {
      return result;
    }
    setAnalysis({
      ...analysis,
      items: result.items,
      questions: result.questions
    });
    setEditableQuestions(result.questions);
    setHistory(result.history);
    refreshProposalConflicts(result.items, replyProposals);
    setLiveAnnouncement(announcement);
    return result;
  }

  function handleAddUserRequirement(params: {
    decision: DecisionId;
    label: Label;
    title: string;
    isExclusion: boolean;
    note: string;
  }): ReviewMutationResult {
    if (!analysis) {
      return { ok: false, message: "No active analysis session." };
    }
    const result = addUserDefinedRequirement({
      ...params,
      items: analysis.items,
      history,
      requestText: analysis.originalText
    });
    return applyReviewMutation(
      result,
      result.ok
        ? `Added ${result.changedItem.decision} requirement "${result.changedItem.title}" (Set by you).`
        : ""
    );
  }

  function handleEditWording(params: {
    targetItemId: string;
    nextTitle: string;
    nextNote: string;
  }): ReviewMutationResult {
    if (!analysis) {
      return { ok: false, message: "No active analysis session." };
    }
    const result = editItemWordingNonDestructive({
      ...params,
      items: analysis.items,
      history,
      requestText: analysis.originalText
    });
    return applyReviewMutation(
      result,
      result.ok
        ? `Saved wording edit "${result.changedItem.title}" (Set by you).`
        : ""
    );
  }

  function handleReclassifySetByYou(params: {
    sourceItemId: string;
    nextLabel: Label;
    nextIsExclusion: boolean;
    nextTitle: string;
    reason: string;
  }): ReviewMutationResult {
    if (!analysis) {
      return { ok: false, message: "No active analysis session." };
    }
    const result = reclassifyItemSetByYou({
      ...params,
      items: analysis.items,
      history,
      requestText: analysis.originalText
    });
    return applyReviewMutation(
      result,
      result.ok
        ? `Recorded Set by you entry for ${result.changedItem.title} (${result.changedItem.label}).`
        : ""
    );
  }

  function handleFlagAsWrong(itemId: string, note: string): ReviewMutationResult {
    if (!analysis) {
      return { ok: false, message: "No active analysis session." };
    }
    const result = toggleItemDismissWithHistory({
      items: analysis.items,
      history,
      requestText: analysis.originalText,
      itemId,
      dismissed: true,
      userNote: note,
      requireNote: true
    });
    if (result.ok && selectedItemId === itemId) {
      setSelectedItemId(null);
    }
    return applyReviewMutation(
      result,
      result.ok
        ? `Flagged "${result.changedItem.title}" as wrong and marked dismissed.`
        : ""
    );
  }

  function handleOverrideRisk(itemId: string, nextLevel: RiskLevel) {
    if (!analysis) {
      return;
    }
    const target = analysis.items.find((item) => item.id === itemId);
    const nextItems = overrideItemRisk(analysis.items, itemId, nextLevel);
    updateItemsAndQuestions(nextItems);
    if (target) {
      setLiveAnnouncement(
        `Guess risk for ${target.title} changed to ${RISK_LABELS[nextLevel]}. Set by you. Questions re-ordered.`
      );
    }
  }

  function handleDismissItem(itemId: string) {
    if (!analysis) {
      return;
    }
    const result = toggleItemDismissWithHistory({
      items: analysis.items,
      history,
      requestText: analysis.originalText,
      itemId,
      dismissed: true
    });
    if (result.ok && selectedItemId === itemId) {
      setSelectedItemId(null);
    }
    applyReviewMutation(
      result,
      result.ok
        ? `Dismissed ${result.changedItem.title}. Summary and questions updated.`
        : ""
    );
  }

  function handleRestoreItem(itemId: string) {
    if (!analysis) {
      return;
    }
    const result = toggleItemDismissWithHistory({
      items: analysis.items,
      history,
      requestText: analysis.originalText,
      itemId,
      dismissed: false
    });
    applyReviewMutation(
      result,
      result.ok
        ? `Restored ${result.changedItem.title}. Summary and questions updated.`
        : ""
    );
  }

  function handleOpenReplyBox(question: Question) {
    cancelPendingReply();
    setIsReplyBoxOpen(true);
    setSelectedReplyQuestionIds([question.id]);
    setReplyStatusMessage(null);
    setReplyStatusKind(null);
    setReplyCanRetryAi(false);
    setLiveAnnouncement(`Reply box opened for ${question.id} (${question.decision}).`);
  }

  function handleToggleReplyQuestion(questionId: string) {
    setSelectedReplyQuestionIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    );
  }

  function handleClearReply() {
    cancelPendingReply();
    setReplyText("");
    clearReplyComposerResults();
    setLiveAnnouncement("Cleared client reply input and proposals.");
  }

  function handleCancelReply() {
    cancelPendingReply();
    setReplyCanRetryAi(false);
    setReplyStatusMessage(CANCELLED_MESSAGE);
    setReplyStatusKind("info");
    setLiveAnnouncement("Reply check cancelled.");
  }

  async function handleAnalyseReply() {
    if (!analysis) {
      return;
    }
    if (selectedReplyQuestionIds.length === 0) {
      setReplyStatusMessage("Tick at least one question before checking this reply.");
      setReplyStatusKind("error");
      setReplyCanRetryAi(false);
      return;
    }

    const validation = validateReplyInput(replyText);
    if (!validation.ok) {
      cancelPendingReply();
      clearReplyComposerResults();
      setReplyStatusMessage(validation.message);
      setReplyStatusKind("error");
      setReplyCanRetryAi(false);
      setLiveAnnouncement(validation.message ?? "Reply validation failed.");
      return;
    }

    const targets = editableQuestions
      .filter((q) => selectedReplyQuestionIds.includes(q.id))
      .map((q) => ({ questionId: q.id, decision: q.decision }));
    const focusDecisions = targets.map((t) => t.decision);

    cancelPendingReply();
    const controller = new AbortController();
    replyAbortControllerRef.current = controller;
    setReplyIsLoading(true);
    setReplyCanRetryAi(false);
    setReplyStatusMessage(null);
    setReplyStatusKind(null);

    try {
      const apiResult = await extractReplyCandidatesFromBackend(
        replyText,
        focusDecisions,
        { signal: controller.signal }
      );
      if (replyAbortControllerRef.current !== controller) {
        return;
      }
      replyAbortControllerRef.current = null;
      setReplyIsLoading(false);

      if (!apiResult.ok) {
        if (apiResult.code === "CANCELLED") {
          setReplyStatusMessage(CANCELLED_MESSAGE);
          setReplyStatusKind("info");
          return;
        }

        const fallbackReply = analyseReply(
          analysis.texts,
          analysis.items,
          replyText,
          targets
        );
        if (!fallbackReply.ok) {
          clearReplyComposerResults();
          setReplyStatusMessage(fallbackReply.message);
          setReplyStatusKind("error");
          return;
        }

        setAnalysis((prev) => (prev ? { ...prev, texts: fallbackReply.texts } : prev));
        setReplySourceText(replyText);
        setReplyMode(fallbackReply.mode);
        setReplyChecks(fallbackReply.checks);
        setReplyProposals(fallbackReply.proposals);
        setReplyNoAnswerNotes(fallbackReply.noAnswerNotes);
        setReplyConflicts(fallbackReply.conflictsByProposalId);
        setReplyStatusMessage(apiResult.message);
        setReplyStatusKind("error");
        setReplyCanRetryAi(true);
        setLiveAnnouncement(
          `Reply checked in rules-only mode: ${fallbackReply.proposals.length} proposal(s) for review.`
        );
        return;
      }

      const aiReply = analyseReply(
        analysis.texts,
        analysis.items,
        replyText,
        targets,
        apiResult.candidates
      );
      if (!aiReply.ok) {
        clearReplyComposerResults();
        setReplyStatusMessage(aiReply.message);
        setReplyStatusKind("error");
        return;
      }

      setAnalysis((prev) => (prev ? { ...prev, texts: aiReply.texts } : prev));
      setReplySourceText(replyText);
      setReplyMode(aiReply.mode);
      setReplyChecks(aiReply.checks);
      setReplyProposals(aiReply.proposals);
      setReplyNoAnswerNotes(aiReply.noAnswerNotes);
      setReplyConflicts(aiReply.conflictsByProposalId);
      setReplyCanRetryAi(false);

      if (apiResult.droppedCount > 0) {
        setReplyStatusMessage(
          `${apiResult.droppedCount} AI candidate(s) were discarded during quote check.`
        );
        setReplyStatusKind("info");
      } else {
        setReplyStatusMessage(null);
        setReplyStatusKind(null);
      }

      setLiveAnnouncement(
        `Reply checked: ${aiReply.proposals.length} proposal(s) for review.`
      );
    } catch {
      if (replyAbortControllerRef.current !== controller) {
        return;
      }
      replyAbortControllerRef.current = null;
      setReplyIsLoading(false);
      clearReplyComposerResults();
      setReplyStatusMessage(UNEXPECTED_ERROR_MESSAGE);
      setReplyStatusKind("error");
    }
  }

  function refreshProposalConflicts(nextItems: Item[], proposals: ReplyProposal[]) {
    const nextConflicts: Record<string, Item[]> = {};
    for (const proposal of proposals) {
      if (proposal.status !== "pending") {
        continue;
      }
      const conflicts = findConflictingConfirmedItems(nextItems, proposal.proposedItem);
      if (conflicts.length > 0) {
        nextConflicts[proposal.id] = conflicts;
      }
    }
    setReplyConflicts(nextConflicts);
  }

  function handleEditProposal(
    proposalId: string,
    patch: { title?: string; label?: Label; note?: string }
  ) {
    if (!analysis) {
      return;
    }
    const nextProposals = editReplyProposal(
      replyProposals,
      analysis.texts,
      analysis.items,
      proposalId,
      patch
    );
    setReplyProposals(nextProposals);
    refreshProposalConflicts(analysis.items, nextProposals);
    setLiveAnnouncement("Proposal edit saved for review.");
  }

  function handleRejectProposal(proposalId: string) {
    const nextProposals = rejectReplyProposal(replyProposals, proposalId);
    setReplyProposals(nextProposals);
    setLiveAnnouncement("Reply proposal rejected. No change applied.");
  }

  function handleAcceptProposal(proposalId: string, confirmConflict: boolean) {
    if (!analysis) {
      return;
    }
    const proposal = replyProposals.find((p) => p.id === proposalId);
    const matchedQ =
      editableQuestions.find((q) => q.id === proposal?.questionId) ??
      analysis.questions.find((q) => q.id === proposal?.questionId);

    const accepted = acceptReplyProposal({
      texts: analysis.texts,
      items: analysis.items,
      proposals: replyProposals,
      history,
      proposalId,
      confirmConflict,
      targetItemId: matchedQ?.itemId ?? null
    });

    if (!accepted.ok) {
      setReplyStatusMessage(accepted.message);
      setReplyStatusKind("error");
      setLiveAnnouncement(accepted.message ?? "Could not accept reply proposal.");
      return;
    }

    setAnalysis({
      ...analysis,
      texts: accepted.texts,
      items: accepted.items,
      questions: accepted.questions
    });
    setEditableQuestions(accepted.questions);
    setHistory(accepted.history);
    setReplyProposals(accepted.proposals);
    refreshProposalConflicts(accepted.items, accepted.proposals);
    setReplyStatusMessage(null);
    setReplyStatusKind(null);

    const latestHistory = accepted.history[accepted.history.length - 1];
    if (latestHistory) {
      setAcceptedSeqByProposalId((prev) => ({
        ...prev,
        [proposalId]: latestHistory.seq
      }));
      const acceptedItem = accepted.acceptedItem;
      if (matchedQ && acceptedItem && acceptedItem.label === "confirmed") {
        setAnsweredRecords((prev) => [
          ...prev,
          {
            seq: latestHistory.seq,
            question: matchedQ,
            acceptedTitle: acceptedItem.title,
            replyQuote: acceptedItem.quote
          }
        ]);
      }
    }

    setLiveAnnouncement(
      `Accepted reply update: ${accepted.acceptedItem?.title ?? "updated item"}. Brief and questions updated.`
    );
  }

  function handleUndoLastAccepted() {
    if (!analysis || history.length === 0) {
      return;
    }
    const undone = undoLastHistoryEntry(analysis.texts, analysis.items, history);
    if (!undone.undone || !undone.entry) {
      return;
    }

    const undoneSeq = undone.entry.seq;
    setAnalysis({
      ...analysis,
      items: undone.items,
      questions: undone.questions
    });
    setEditableQuestions(undone.questions);
    setHistory(undone.history);
    setAnsweredRecords((prev) => prev.filter((r) => r.seq !== undoneSeq));

    const reopenedProposals = replyProposals.map((proposal) =>
      acceptedSeqByProposalId[proposal.id] === undoneSeq
        ? { ...proposal, status: "pending" as const }
        : proposal
    );
    setReplyProposals(reopenedProposals);
    refreshProposalConflicts(undone.items, reopenedProposals);

    const reopenedFindings = changeFindings.map((finding) =>
      acceptedFindingSeqById[finding.id] === undoneSeq
        ? { ...finding, status: "pending" as const }
        : finding
    );
    setChangeFindings(reopenedFindings);

    const reopenedChatProposals = chatProposals.map((proposal) =>
      acceptedChatProposalSeqById[proposal.id] === undoneSeq
        ? { ...proposal, status: "pending" as const }
        : proposal
    );
    setChatProposals(reopenedChatProposals);

    setLiveAnnouncement(
      `Undid last accepted change (${undone.entry.after.title}). Previous state restored.`
    );
  }

  async function handleSendChatMessage(overrideMessage?: string, skipAppendUser = false) {
    if (!analysis) {
      return;
    }
    const rawPrompt =
      overrideMessage !== undefined ? overrideMessage : chatComposerText;
    const validation = validateChatMessage(rawPrompt);
    if (!validation.ok) {
      setChatStatusMessage(validation.message);
      setLiveAnnouncement(validation.message);
      return;
    }

    cancelPendingChat();
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    let historyForRequest = chatMessages;
    if (skipAppendUser) {
      const lastTurn = chatMessages[chatMessages.length - 1];
      if (lastTurn && lastTurn.role === "user" && lastTurn.text === rawPrompt) {
        historyForRequest = chatMessages.slice(0, -1);
      }
    } else {
      const nextUserSeq =
        chatMessages.length === 0
          ? 1
          : chatMessages[chatMessages.length - 1].seq + 1;
      const userMsg: ChatMessage = {
        id: `chat-${nextUserSeq}`,
        role: "user",
        text: rawPrompt,
        seq: nextUserSeq
      };
      setChatMessages([...chatMessages, userMsg]);
      historyForRequest = chatMessages;
      if (overrideMessage === undefined) {
        setChatComposerText("");
      }
    }

    setChatIsLoading(true);
    setChatStatusMessage(null);
    setChatLastFailedPrompt(null);

    try {
      const chatRes = await sendChatMessageToBackend({
        signal: controller.signal,
        originalText: analysis.originalText,
        items: analysis.items,
        history: historyForRequest,
        message: rawPrompt,
        includeBrief: chatIncludeBrief,
        briefText: chatIncludeBrief ? activeBriefText : undefined
      });
      if (chatAbortControllerRef.current !== controller) {
        return;
      }
      chatAbortControllerRef.current = null;
      setChatIsLoading(false);

      if (!chatRes.ok) {
        if (chatRes.code === "CANCELLED") {
          setChatStatusMessage("Generation stopped.");
          setLiveAnnouncement("Stopped AI Conversation response.");
          return;
        }
        setChatStatusMessage(chatRes.message);
        setChatLastFailedPrompt(rawPrompt);
        setLiveAnnouncement(chatRes.message);
        return;
      }

      const invalidQuoteCount = countInvalidProposalQuotes(
        analysis.originalText,
        chatRes.proposals
      );
      const checkedProposals = validateProposals(
        analysis.originalText,
        chatRes.proposals,
        analysis.items
      );
      const totalDiscarded =
        chatRes.droppedProposals + checkedProposals.discardedCount;

      if (invalidQuoteCount > 0) {
        setChatDiscardedNotice(
          invalidQuoteCount === 1
            ? "1 suggested quote was not found in your text and was discarded."
            : `${invalidQuoteCount} suggested quotes were not found in your text and were discarded.`
        );
      } else if (totalDiscarded > 0) {
        setChatDiscardedNotice(
          `${totalDiscarded} suggested item(s) could not be verified and were discarded.`
        );
      } else {
        setChatDiscardedNotice(null);
      }

      setChatMessages((prev) => {
        const lastPrev = prev[prev.length - 1];
        const nextSeq = lastPrev ? lastPrev.seq + 1 : 1;
        const assistantId = `chat-${nextSeq}`;
        const normalizedAttached = checkedProposals.valid.map((p, idx) => ({
          ...p,
          id: `${assistantId}-p${idx + 1}-${p.id}`
        }));

        if (normalizedAttached.length > 0) {
          setChatProposals((oldProps) => [...oldProps, ...normalizedAttached]);
          setProposalsByMessageId((oldMap) => ({
            ...oldMap,
            [assistantId]: normalizedAttached.map((p) => p.id)
          }));
        }

        return [
          ...prev,
          {
            id: assistantId,
            role: "assistant",
            text: chatRes.reply,
            seq: nextSeq
          }
        ];
      });
      setLiveAnnouncement("Assistant reply added as AI suggestion.");

      if (authUser && csrfToken && activeProjectId) {
        const prevLastMsg = chatMessages[chatMessages.length - 1];
        const userSeq = prevLastMsg ? prevLastMsg.seq + 1 : 1;
        void (async () => {
          const uSave = await createProjectMessage(csrfToken, activeProjectId, {
            role: "user",
            text: rawPrompt,
            proposals: [],
            seq: userSeq
          });
          const aSave = await createProjectMessage(csrfToken, activeProjectId, {
            role: "assistant",
            text: chatRes.reply,
            proposals: checkedProposals.valid.slice(0, 5),
            seq: userSeq + 1
          });
          if (!uSave.ok || !aSave.ok) {
            setSaveStatus("error");
          } else {
            setSaveStatus("saved");
          }
        })();
      }
    } catch {
      if (chatAbortControllerRef.current !== controller) {
        return;
      }
      chatAbortControllerRef.current = null;
      setChatIsLoading(false);
      setChatStatusMessage("The AI service could not return a usable result.");
      setChatLastFailedPrompt(rawPrompt);
    }
  }

  function handleStopChatGeneration() {
    cancelPendingChat();
    setChatStatusMessage("Generation stopped.");
    setLiveAnnouncement("Stopped AI Conversation response.");
  }

  function handleRetryChatMessage() {
    if (!chatLastFailedPrompt) {
      return;
    }
    void handleSendChatMessage(chatLastFailedPrompt, true);
  }

  function handleClearConversation() {
    clearConversationState();
    setLiveAnnouncement("Cleared AI conversation history and pending proposals.");
  }

  function handleAcceptChatProposal(proposalId: string) {
    if (!analysis) {
      return;
    }
    const targetProposal = chatProposals.find((p) => p.id === proposalId);
    const accepted = acceptChatProposal({
      requestText: analysis.originalText,
      items: analysis.items,
      questions: editableQuestions,
      proposals: chatProposals,
      history,
      proposalId
    });
    if (!accepted.ok) {
      setChatStatusMessage(accepted.message ?? "Could not accept proposal.");
      return;
    }

    setChatProposals(accepted.proposals);
    setAnalysis({
      ...analysis,
      items: accepted.items,
      questions: accepted.questions
    });

    if (targetProposal?.kind === "add_question" && accepted.addedQuestionText) {
      setHistory(accepted.history);
      const latestHistory = accepted.history[accepted.history.length - 1];
      if (latestHistory) {
        setAcceptedChatProposalSeqById((prev) => ({
          ...prev,
          [proposalId]: latestHistory.seq
        }));
      }
      if (editableQuestions.length < MAX_QUESTIONS) {
        handleAddCustomQuestion(accepted.addedQuestionText);
      } else {
        setChatStatusMessage(
          accepted.message ?? "Question limit reached (max 7)."
        );
      }
      return;
    }

    const customQs = editableQuestions.filter((q) => q.isCustom);
    const engineQs = accepted.questions
      .filter((q) => !q.id.startsWith("CQ"))
      .slice(0, Math.max(0, MAX_QUESTIONS - customQs.length));
    setEditableQuestions([...engineQs, ...customQs]);
    setHistory(accepted.history);
    const latestHistory = accepted.history[accepted.history.length - 1];
    if (latestHistory) {
      setAcceptedChatProposalSeqById((prev) => ({
        ...prev,
        [proposalId]: latestHistory.seq
      }));
    }
    setLiveAnnouncement(
      `Accepted AI suggestion as Unclear (${accepted.addedItem?.title ?? "suggestion"}).`
    );
  }

  function handleRejectChatProposal(proposalId: string) {
    setChatProposals((prev) => rejectChatProposal(prev, proposalId));
    setLiveAnnouncement("Rejected AI suggestion. No brief change applied.");
  }

  function handleEditChatProposal(
    proposalId: string,
    patch: { content?: string; reason?: string }
  ) {
    setChatProposals((prev) => editChatProposal(prev, proposalId, patch));
    setLiveAnnouncement("Updated proposal wording. Accept when ready to apply.");
  }

  function handleSaveSessionFile(): string {
    if (!analysis) {
      return "{}";
    }
    return serializeSessionFile({
      projectName,
      clientName,
      inputSource,
      originalText: analysis.originalText,
      texts: analysis.texts,
      items: analysis.items,
      history,
      questions: editableQuestions,
      proposals: chatProposals,
      chatMessages,
      briefEdits: {
        sections: resolvedBriefSections.map((sec) => ({
          id: sec.id,
          label: sec.label,
          customValue: sec.customValue,
          isCustom: sec.isCustom,
          confirmed: sec.confirmed
        })),
        checklistOverrides,
        customDeliverables,
        greeting,
        editableQuestions
      },
      changeBaselineSnapshot,
      changeFindings
    });
  }

  function handleOpenSessionFile(rawJson: string) {
    const parsed = parseAndVerifySessionFile(rawJson);
    if (!parsed.ok) {
      setSessionFileError(parsed.message);
      setLiveAnnouncement(parsed.message);
      return;
    }

    cancelPendingRequest();
    cancelPendingReply();
    cancelPendingChangeCheck();
    cancelPendingChat();

    const loaded = parsed.session;
    setProjectName(loaded.projectName);
    setClientName(loaded.clientName);
    setInputSource(loaded.inputSource as ClientInputSource);
    setInputText(loaded.originalText);
    setAnalysis(parsed.analysis);
    setSelectedItemId(null);
    setActiveTab("overview");
    setRequirementsFilter("all");
    setShowStart(false);
    setActiveSection("workspace");
    setHistory(loaded.history);
    setChatMessages(loaded.chatMessages);
    setChatProposals(loaded.proposals);
    setProposalsByMessageId({});
    setChatComposerText("");
    setChatStatusMessage(null);
    setChatLastFailedPrompt(null);
    setChatDiscardedNotice(null);
    setAcceptedChatProposalSeqById({});
    setSessionFileError(null);
    setChangeBaselineSnapshot(loaded.changeBaselineSnapshot ?? []);
    setChangeFindings(loaded.changeFindings ?? []);
    setChecklistOverrides(loaded.briefEdits.checklistOverrides);
    setCustomDeliverables(loaded.briefEdits.customDeliverables);
    setGreeting(loaded.briefEdits.greeting || QUESTION_GREETING);
    setEditableQuestions(
      loaded.briefEdits.editableQuestions.length > 0
        ? loaded.briefEdits.editableQuestions
        : parsed.analysis.questions
    );

    const rebuiltDoc = buildBriefDocument(parsed.analysis, loaded.changeFindings);
    const freshSections = buildBriefSectionsFromDoc(rebuiltDoc);
    const overrideById = new Map(
      loaded.briefEdits.sections.map((s) => [s.id, s])
    );
    const restoredSections: BriefSectionItem[] = freshSections.map((sec) => {
      const ov = overrideById.get(sec.id);
      if (ov && ov.customValue !== null) {
        return { ...sec, customValue: ov.customValue, provenance: "user_edit" };
      }
      return sec;
    });
    for (const storedSec of loaded.briefEdits.sections) {
      if (storedSec.isCustom) {
        restoredSections.push({
          id: storedSec.id,
          label: storedSec.label,
          generatedValue: storedSec.customValue ?? "To be confirmed",
          customValue: storedSec.customValue,
          confirmed: true,
          isCustom: true,
          provenance: "user_edit"
        });
      }
    }
    setBriefSections(restoredSections);

    if (parsed.downgradedCount > 0) {
      setStatusMessage(
        `${parsed.downgradedCount} unverified or tampered item/proposal entry was downgraded while loading the session file.`
      );
      setStatusKind("error");
      setLiveAnnouncement(
        `Session file loaded with ${parsed.downgradedCount} downgraded item or proposal checks.`
      );
    } else {
      setStatusMessage(null);
      setStatusKind(null);
      setLiveAnnouncement("Session file loaded cleanly after quote verification.");
    }
  }

  function buildCurrentProjectPayload(): ProjectSavePayload | null {
    if (!analysis) {
      return null;
    }
    return {
      name: projectName.trim() || "Untitled project",
      client_name: clientName.trim(),
      input_source: inputSource,
      original_text: analysis.originalText,
      snapshot: {
        schemaVersion: "briefready-session-v1",
        projectName,
        clientName,
        inputSource,
        originalText: analysis.originalText,
        texts: analysis.texts,
        items: analysis.items,
        history,
        questions: editableQuestions,
        proposals: chatProposals,
        chatMessages,
        briefEdits: {
          sections: briefSections.map((sec) => ({
            id: sec.id,
            label: sec.label,
            customValue: sec.customValue,
            isCustom: sec.isCustom,
            confirmed: sec.confirmed
          })),
          checklistOverrides,
          customDeliverables,
          greeting,
          editableQuestions
        },
        changeBaselineSnapshot,
        changeFindings
      }
    };
  }

  async function persistCurrentProject() {
    if (!authUser || !csrfToken || !analysis) {
      return;
    }
    const payload = buildCurrentProjectPayload();
    if (!payload) {
      return;
    }
    const serializedKey = JSON.stringify(payload);
    if (activeProjectId && serializedKey === lastSavedSnapshotRef.current) {
      setSaveStatus("saved");
      return;
    }

    setSaveStatus("saving");
    const res = activeProjectId
      ? await updateProject(csrfToken, activeProjectId, payload)
      : await createProject(csrfToken, payload);

    if (!res.ok) {
      if (res.code === "AUTH_REQUIRED") {
        setAuthUser(null);
        setCsrfToken(null);
        setSaveStatus("error");
        setAuthError(res.message);
        setLiveAnnouncement("Your session expired. Sign in again to save project updates.");
        return;
      }
      setSaveStatus("error");
      setLiveAnnouncement("Save failed. Use Retry in the top bar to save again.");
      return;
    }

    lastSavedSnapshotRef.current = serializedKey;
    if (!activeProjectId) {
      setActiveProjectId(res.data.project.id);
    }
    setSaveStatus("saved");
    void refreshSavedProjects();
  }

  useEffect(() => {
    if (!authUser || !csrfToken || !analysis || activeSection !== "workspace") {
      return;
    }
    const timer = globalThis.setTimeout(() => {
      void persistCurrentProject();
    }, 350);
    return () => {
      globalThis.clearTimeout(timer);
    };
    // Auto-save persists workspace edits while signed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authUser,
    csrfToken,
    analysis,
    activeSection,
    activeProjectId,
    projectName,
    clientName,
    inputSource,
    history,
    editableQuestions,
    chatProposals,
    briefSections,
    checklistOverrides,
    customDeliverables,
    greeting,
    changeFindings
  ]);

  async function handleSignInSubmit(email: string, password: string) {
    setAuthLoading(true);
    setAuthError(null);
    const res = await loginAccount({ email, password });
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.message);
      setLiveAnnouncement(res.message);
      return;
    }
    setAuthUser(res.data.user);
    setCsrfToken(res.data.csrf_token);
    setShowStart(false);
    setSectionHistory([]);
    setSaveStatus(analysis ? "saving" : "idle");
    setActiveSection("dashboard");
    setLiveAnnouncement(`Signed in as ${res.data.user.name}.`);
    await refreshSavedProjects("", projectSort, { keepAuthOnError: true });
  }

  async function handleRegisterSubmit(name: string, email: string, password: string) {
    setAuthLoading(true);
    setAuthError(null);
    const res = await registerAccount({ name, email, password });
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.message);
      setLiveAnnouncement(res.message);
      return;
    }
    setAuthUser(res.data.user);
    setCsrfToken(res.data.csrf_token);
    setShowStart(false);
    setSectionHistory([]);
    setSaveStatus(analysis ? "saving" : "idle");
    setActiveSection("dashboard");
    setLiveAnnouncement(`Created account for ${res.data.user.name}.`);
    await refreshSavedProjects("", projectSort, { keepAuthOnError: true });
  }

  async function handleSignOut() {
    if (!csrfToken) {
      return;
    }
    setAuthLoading(true);
    await logoutAccount(csrfToken);
    setAuthLoading(false);
    setAuthUser(null);
    setCsrfToken(null);
    setSavedProjects([]);
    setActiveProjectId(null);
    lastSavedSnapshotRef.current = "";
    setSaveStatus("guest");
    setSectionHistory([]);
    setActiveSection("start");
    setShowStart(true);
    setLiveAnnouncement("Signed out. Guest mode is active.");
  }

  async function handleDeleteAccountSubmit(confirmEmail: string) {
    if (!csrfToken) {
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    const res = await deleteAccountApi(csrfToken, confirmEmail);
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.message);
      setLiveAnnouncement(res.message);
      return;
    }
    setAuthUser(null);
    setCsrfToken(null);
    setSavedProjects([]);
    setActiveProjectId(null);
    lastSavedSnapshotRef.current = "";
    handleClear();
    setShowStart(true);
    setActiveSection("start");
    setLiveAnnouncement("Account, saved projects, and saved messages deleted.");
  }

  async function handleOpenSavedProject(projectId: string) {
    setProjectsLoading(true);
    setProjectsError(null);
    const [projRes, msgsRes] = await Promise.all([
      getProjectApi(projectId),
      listProjectMessages(projectId)
    ]);
    setProjectsLoading(false);

    if (!projRes.ok) {
      setProjectsError(projRes.message);
      return;
    }

    const detail = projRes.data.project;
    const rawSnapshot = {
      schemaVersion: "briefready-session-v1",
      projectName: detail.name,
      clientName: detail.client_name,
      inputSource: detail.input_source,
      originalText: detail.original_text,
      texts: detail.snapshot.texts ?? [
        { id: "request", label: "Client request", text: detail.original_text }
      ],
      items: detail.snapshot.items ?? [],
      history: detail.snapshot.history ?? [],
      questions: detail.snapshot.questions ?? [],
      proposals: detail.snapshot.proposals ?? [],
      chatMessages: msgsRes.ok
        ? msgsRes.data.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            seq: m.seq
          }))
        : detail.snapshot.chatMessages ?? [],
      briefEdits: detail.snapshot.briefEdits ?? {
        sections: [],
        checklistOverrides: {},
        customDeliverables: [],
        greeting: QUESTION_GREETING,
        editableQuestions: []
      },
      changeBaselineSnapshot: detail.snapshot.changeBaselineSnapshot ?? [],
      changeFindings: detail.snapshot.changeFindings ?? []
    };

    handleOpenSessionFile(JSON.stringify(rawSnapshot));
    if (msgsRes.ok) {
      const rebuiltMessages: ChatMessage[] = [];
      const rebuiltProps: Proposal[] = [];
      const rebuiltMap: Record<string, string[]> = {};
      for (const m of msgsRes.data.messages) {
        rebuiltMessages.push({
          id: m.id,
          role: m.role,
          text: m.text,
          seq: m.seq
        });
        if (m.proposals.length > 0) {
          const attachedIds: string[] = [];
          for (const p of m.proposals) {
            rebuiltProps.push({ ...p, status: "pending" });
            attachedIds.push(p.id);
          }
          rebuiltMap[m.id] = attachedIds;
        }
      }
      setChatMessages(rebuiltMessages);
      if (rebuiltProps.length > 0) {
        setChatProposals(rebuiltProps);
        setProposalsByMessageId(rebuiltMap);
      }
    }
    setActiveProjectId(detail.id);
    setSaveStatus("saved");
    setLiveAnnouncement(`Opened saved brief "${detail.name}".`);
  }

  async function handleRenameSavedProject(projectId: string, nextName: string) {
    if (!csrfToken) {
      return;
    }
    const existing = await getProjectApi(projectId);
    if (!existing.ok) {
      setProjectsError(existing.message);
      return;
    }
    const detail = existing.data.project;
    const upd = await updateProject(csrfToken, projectId, {
      name: nextName,
      client_name: detail.client_name,
      input_source: detail.input_source,
      original_text: detail.original_text,
      snapshot: detail.snapshot
    });
    if (!upd.ok) {
      setProjectsError(upd.message);
      return;
    }
    if (activeProjectId === projectId) {
      setProjectName(nextName);
    }
    setLiveAnnouncement(`Renamed saved project to "${nextName}".`);
    await refreshSavedProjects();
  }

  async function handleDuplicateSavedProject(projectId: string) {
    if (!csrfToken) {
      return;
    }
    const existing = await getProjectApi(projectId);
    if (!existing.ok) {
      setProjectsError(existing.message);
      return;
    }
    const detail = existing.data.project;
    const created = await createProject(csrfToken, {
      name: `${detail.name} (Copy)`.slice(0, 120),
      client_name: detail.client_name,
      input_source: detail.input_source,
      original_text: detail.original_text,
      snapshot: detail.snapshot
    });
    if (!created.ok) {
      setProjectsError(created.message);
      return;
    }
    setLiveAnnouncement(`Duplicated "${detail.name}".`);
    await refreshSavedProjects();
  }

  async function handleDeleteSavedProject(projectId: string) {
    if (!csrfToken) {
      return;
    }
    const res = await deleteProjectApi(csrfToken, projectId);
    if (!res.ok) {
      setProjectsError(res.message);
      return;
    }
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
      setSaveStatus("idle");
    }
    setLiveAnnouncement("Deleted saved brief from your account.");
    await refreshSavedProjects();
  }

  function handleClearChangeMessage() {
    cancelPendingChangeCheck();
    setChangeMessageText("");
    clearChangeCheckResults();
    setLiveAnnouncement("Cleared follow-up client message and change findings.");
  }

  function handleCancelChangeCheck() {
    cancelPendingChangeCheck();
    setChangeCanRetryAi(false);
    setChangeStatusMessage(CANCELLED_MESSAGE);
    setChangeStatusKind("info");
    setLiveAnnouncement("Change check cancelled.");
  }

  async function handleRunChangeCheck() {
    if (!analysis) {
      return;
    }

    const validation = validateMessageInput(changeMessageText);
    if (!validation.ok) {
      cancelPendingChangeCheck();
      clearChangeCheckResults();
      setChangeStatusMessage(validation.message);
      setChangeStatusKind("error");
      setChangeCanRetryAi(false);
      setLiveAnnouncement(validation.message ?? "Follow-up message validation failed.");
      return;
    }

    const baselineAtClick = captureBaselineSnapshot(analysis.items);

    cancelPendingChangeCheck();
    const controller = new AbortController();
    changeAbortControllerRef.current = controller;
    setChangeIsLoading(true);
    setChangeCanRetryAi(false);
    setChangeStatusMessage(null);
    setChangeStatusKind(null);

    try {
      const apiResult = await extractMessageCandidatesFromBackend(changeMessageText, {
        signal: controller.signal
      });
      if (changeAbortControllerRef.current !== controller) {
        return;
      }
      changeAbortControllerRef.current = null;
      setChangeIsLoading(false);

      if (!apiResult.ok) {
        if (apiResult.code === "CANCELLED") {
          setChangeStatusMessage(CANCELLED_MESSAGE);
          setChangeStatusKind("info");
          return;
        }

        const fallbackChange = analyseFollowupMessage(
          analysis.texts,
          baselineAtClick,
          changeMessageText
        );
        if (!fallbackChange.ok) {
          clearChangeCheckResults();
          setChangeStatusMessage(fallbackChange.message);
          setChangeStatusKind("error");
          return;
        }

        setAnalysis((prev) => (prev ? { ...prev, texts: fallbackChange.texts } : prev));
        setChangeSourceText(changeMessageText);
        setChangeMode(fallbackChange.mode);
        setChangeChecks(fallbackChange.checks);
        setChangeBaselineSnapshot(fallbackChange.baselineSnapshot);
        setChangeFindings(fallbackChange.findings);
        setChangeStatusMessage(apiResult.message);
        setChangeStatusKind("error");
        setChangeCanRetryAi(true);
        setLiveAnnouncement(
          `Change check fell back to rules-only: ${fallbackChange.findings.length} finding(s) for review.`
        );
        return;
      }

      const aiChange = analyseFollowupMessage(
        analysis.texts,
        baselineAtClick,
        changeMessageText,
        apiResult.candidates
      );
      if (!aiChange.ok) {
        clearChangeCheckResults();
        setChangeStatusMessage(aiChange.message);
        setChangeStatusKind("error");
        return;
      }

      setAnalysis((prev) => (prev ? { ...prev, texts: aiChange.texts } : prev));
      setChangeSourceText(changeMessageText);
      setChangeMode(aiChange.mode);
      setChangeChecks(aiChange.checks);
      setChangeBaselineSnapshot(aiChange.baselineSnapshot);
      setChangeFindings(aiChange.findings);
      setChangeCanRetryAi(false);

      if (apiResult.droppedCount > 0) {
        setChangeStatusMessage(
          `${apiResult.droppedCount} AI candidate(s) were discarded during quote check.`
        );
        setChangeStatusKind("info");
      } else {
        setChangeStatusMessage(null);
        setChangeStatusKind(null);
      }

      setLiveAnnouncement(
        `Change check complete: ${aiChange.findings.length} finding(s) for review.`
      );
    } catch {
      if (changeAbortControllerRef.current !== controller) {
        return;
      }
      changeAbortControllerRef.current = null;
      setChangeIsLoading(false);
      clearChangeCheckResults();
      setChangeStatusMessage(UNEXPECTED_ERROR_MESSAGE);
      setChangeStatusKind("error");
    }
  }

  function handleDismissChangeFinding(findingId: string) {
    const nextFindings = dismissChangeFinding(changeFindings, findingId);
    setChangeFindings(nextFindings);
    setLiveAnnouncement("Change finding dismissed. No edit applied.");
  }

  function handleAcceptChangeFinding(findingId: string) {
    if (!analysis) {
      return;
    }

    const accepted = acceptChangeFinding({
      texts: analysis.texts,
      items: analysis.items,
      findings: changeFindings,
      history,
      findingId
    });

    if (!accepted.ok) {
      setChangeStatusMessage(accepted.message);
      setChangeStatusKind("error");
      setLiveAnnouncement(accepted.message ?? "Could not accept change finding.");
      return;
    }

    setAnalysis({
      ...analysis,
      texts: accepted.texts,
      items: accepted.items,
      questions: accepted.questions
    });
    setEditableQuestions(accepted.questions);
    setHistory(accepted.history);
    setChangeFindings(accepted.findings);
    refreshProposalConflicts(accepted.items, replyProposals);

    const latestHistory = accepted.history[accepted.history.length - 1];
    if (latestHistory) {
      setAcceptedFindingSeqById((prev) => ({
        ...prev,
        [findingId]: latestHistory.seq
      }));
    }

    setLiveAnnouncement(
      `Accepted change: ${accepted.acceptedItem?.title ?? "updated item"}. Marked Changed after baseline.`
    );
  }

  function handleChangeQuestion(id: string, nextText: string) {
    setEditableQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, text: nextText } : q))
    );
  }

  function handleAddCustomQuestion(text: string) {
    if (editableQuestions.length >= MAX_QUESTIONS) {
      return;
    }
    const nextNum = editableQuestions.length + 1;
    const customQ: EditableQuestionItem = {
      id: `CQ${nextNum}`,
      decision: "FEATURES",
      itemId: null,
      text,
      priority: nextNum,
      riskLevel: null,
      riskReasons: [],
      isCustom: true,
      origin: "user_edit",
      includedInMessage: true
    };
    setEditableQuestions((prev) => [...prev, customQ]);
    setLiveAnnouncement(`Added custom question ${customQ.id} (Set by you).`);
  }

  function handleDeleteQuestion(id: string) {
    setEditableQuestions((prev) => prev.filter((q) => q.id !== id));
    setLiveAnnouncement(`Removed question ${id} from this session list.`);
  }

  function handleToggleIncludeQuestion(id: string) {
    setEditableQuestions((prev) =>
      prev.map((q) =>
        q.id === id
          ? { ...q, includedInMessage: q.includedInMessage === false }
          : q
      )
    );
  }

  function handleJumpToQuestionItem(itemId: string) {
    const target = liveResult?.items.find((i) => i.id === itemId && !i.dismissed);
    if (!target) {
      return;
    }
    setSelectedItemId(itemId);
    setActiveTab("evidence");
    setLiveAnnouncement(`Opened Evidence for ${target.title}.`);
  }

  function handleSelectSidebar(id: string) {
    if (id === "start") {
      setSectionHistory([]);
      setShowStart(true);
      setActiveSection("start");
      setLiveAnnouncement("Returned to start page.");
      return;
    }

    if (id === "new") {
      if (isLoading) {
        navigateTo("progress");
        setLiveAnnouncement("Returned to analysis progress.");
      } else if (activeSection !== "new" || analysis !== null || activeProjectId !== null) {
        handleStartAnalysis();
      }
      return;
    }

    if (
      id === "privacy" ||
      id === "help" ||
      id === "dashboard" ||
      id === "signin" ||
      id === "register" ||
      id === "profile"
    ) {
      setAuthError(null);
      if (id === "dashboard") {
        setSectionHistory([]);
        setShowStart(false);
        setActiveSection("dashboard");
        if (authUser) {
          void refreshSavedProjects();
        }
      } else {
        navigateTo(id);
      }
      const labels: Record<string, string> = {
        privacy: "Opened AI and privacy details.",
        help: "Opened Help & FAQ.",
        dashboard: "Opened My Briefs dashboard.",
        signin: "Opened Sign in.",
        register: "Opened Create account.",
        profile: "Opened Profile."
      };
      setLiveAnnouncement(labels[id] ?? "");
      return;
    }

    if (id.startsWith("tab:")) {
      const nextTab = id.slice(4) as WorkspaceTab;
      setShowStart(false);
      setActiveSection("workspace");
      setActiveTab(nextTab);
      setLiveAnnouncement(`Switched to ${nextTab} tab.`);
    }
  }

  const briefDoc = useMemo(
    () => (liveResult ? buildBriefDocument(liveResult, changeFindings) : null),
    [liveResult, changeFindings]
  );

  useEffect(() => {
    if (!briefDoc) {
      return;
    }
    setBriefSections((prev) => syncBriefSections(briefDoc, prev));
  }, [briefDoc]);

  const resolvedBriefSections = useMemo(() => {
    if (!briefDoc) {
      return [];
    }
    return briefSections.length > 0 ? briefSections : buildBriefSectionsFromDoc(briefDoc);
  }, [briefDoc, briefSections]);

  const activeBriefText = useMemo(() => {
    if (!briefDoc) {
      return "";
    }
    return compileSectionsToBriefText(briefDoc, resolvedBriefSections);
  }, [briefDoc, resolvedBriefSections]);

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

  function handleAddCustomDeliverable(text: string) {
    const nextNum =
      customDeliverables.reduce(
        (max, row) => Math.max(max, Number(row.id.replace("CD-", "")) || 0),
        0
      ) + 1;
    const newItem: CustomDeliverableItem = {
      id: `CD-${nextNum}`,
      text,
      checked: false
    };
    setCustomDeliverables((prev) => [...prev, newItem]);
    setLiveAnnouncement(`Added custom deliverable "${text}" (Set by you).`);
  }

  function handleToggleCustomDeliverable(id: string) {
    setCustomDeliverables((prev) =>
      prev.map((row) => (row.id === id ? { ...row, checked: !row.checked } : row))
    );
  }

  function handleDeleteCustomDeliverable(id: string) {
    const target = customDeliverables.find((row) => row.id === id);
    setCustomDeliverables((prev) => prev.filter((row) => row.id !== id));
    if (target) {
      setLiveAnnouncement(`Deleted custom deliverable "${target.text}".`);
    }
  }

  function handleViewDeliverableEvidence(itemId: string) {
    setSelectedItemId(itemId);
    setActiveTab("evidence");
    setLiveAnnouncement("Opened Evidence review for selected deliverable.");
  }

  const activeChecklistText = useMemo(() => {
    if (!checklistDoc) {
      return "";
    }
    return buildExtendedChecklistText(checklistDoc, customDeliverables);
  }, [checklistDoc, customDeliverables]);

  const activeQuestionsText = useMemo(
    () => generatePlainQuestionsMessage(greeting, editableQuestions),
    [greeting, editableQuestions]
  );

  const fullOutputText = useMemo(() => {
    if (!liveResult || !checklistDoc) {
      return "";
    }
    return [activeBriefText, activeChecklistText, activeQuestionsText].join("\n\n---\n\n");
  }, [liveResult, checklistDoc, activeBriefText, activeChecklistText, activeQuestionsText]);

  const activeItems = liveResult
    ? liveResult.items.filter((i) => !i.dismissed)
    : [];

  const exclusionCount = activeItems.filter((i) => i.isExclusion).length;
  const contradictionCount = activeItems.filter((i) =>
    i.flags.some((f) => f.type === "contradiction")
  ).length;

  const pendingChangeCount = changeFindings.filter((f) => f.status === "pending").length;

  const pendingChatCount = chatProposals.filter((p) => p.status === "pending").length;
  const totalDeliverablesCount = checklistDoc ? checklistDoc.items.length + customDeliverables.length : 0;

  const projectTabs = useMemo<TabOption<WorkspaceTab>[]>(() => {
    if (activeSection !== "workspace" || !liveResult || !checklistDoc) {
      return [];
    }
    return [
      { id: "overview", label: "Overview" },
      { id: "requirements", label: "Requirements", count: activeItems.length },
      { id: "evidence", label: "Evidence" },
      { id: "risk", label: "Risk" },
      { id: "questions", label: "Questions", count: editableQuestions.length },
      {
        id: "changes",
        label: "Change Check",
        count: pendingChangeCount > 0 ? pendingChangeCount : undefined
      },
      { id: "brief", label: "Brief" },
      { id: "checklist", label: "Deliverables", count: totalDeliverablesCount },
      {
        id: "chat",
        label: "Conversation",
        count: pendingChatCount > 0 ? pendingChatCount : undefined
      },
      { id: "final", label: "Final review" },
      { id: "export", label: "Review & Export" }
    ];
  }, [
    activeSection,
    liveResult,
    checklistDoc,
    activeItems.length,
    editableQuestions.length,
    pendingChangeCount,
    totalDeliverablesCount,
    pendingChatCount
  ]);

  const sidebarGroups: SidebarNavGroup[] = [
    {
      id: "primary",
      label: authUser ? "Workspace" : "Menu",
      items: authUser
        ? [
            {
              id: "dashboard",
              label: "Dashboard",
              icon: "home",
              count: savedProjects.length
            },
            { id: "new", label: "New Analysis", icon: "plus" },
            { id: "profile", label: "Profile", icon: "user" }
          ]
        : [
            { id: "start", label: "Home", icon: "home" },
            { id: "new", label: "New Analysis", icon: "plus" }
          ]
    },
    ...(!authUser
      ? [
          {
            id: "account",
            label: "Account",
            items: [
              { id: "signin", label: "Sign in", icon: "logIn" as const },
              { id: "register", label: "Create account", icon: "user" as const }
            ]
          }
        ]
      : []),
    ...(liveResult && checklistDoc
      ? [
          {
            id: "project",
            label: "This project",
            items: [
              { id: "tab:overview", label: "Overview", icon: "listChecks" as const },
              {
                id: "tab:requirements",
                label: "Requirements",
                icon: "listChecks" as const,
                count: activeItems.length
              },
              { id: "tab:evidence", label: "Evidence", icon: "eye" as const },
              { id: "tab:risk", label: "Risk", icon: "warning" as const },
              {
                id: "tab:questions",
                label: "Questions",
                icon: "message" as const,
                count: editableQuestions.length
              },
              {
                id: "tab:changes",
                label: "Change Check",
                icon: "gitCompare" as const,
                count: pendingChangeCount > 0 ? pendingChangeCount : undefined
              },
              { id: "tab:brief", label: "Brief", icon: "fileText" as const },
              {
                id: "tab:checklist",
                label: "Deliverables",
                icon: "check" as const,
                count: totalDeliverablesCount
              },
              {
                id: "tab:chat",
                label: "Conversation",
                icon: "message" as const,
                count: pendingChatCount > 0 ? pendingChatCount : undefined
              },
              { id: "tab:final", label: "Final review", icon: "listChecks" as const },
              { id: "tab:export", label: "Review & Export", icon: "download" as const }
            ]
          }
        ]
      : [])
  ];

  const sidebarFooterLinks: SidebarFooterLink[] = [
    { id: "help", label: "Help & FAQ" },
    { id: "privacy", label: "Privacy" }
  ];

  const activeSidebarId =
    activeSection === "workspace" && liveResult
      ? `tab:${activeTab}`
      : activeSection === "progress"
        ? "new"
        : activeSection;

  const screenTitleMap: Record<AppSection, string> = {
    start: "Welcome",
    new: "Paste Client Request",
    progress: "Analysing",
    workspace: "Analysis Results",
    dashboard: "Dashboard",
    signin: "Sign in",
    register: "Create account",
    profile: "Profile",
    privacy: "Privacy",
    help: "Help & FAQ"
  };

  const tabTitleMap: Record<WorkspaceTab, string> = {
    overview: "Overview",
    requirements: "Requirements",
    evidence: "Evidence",
    risk: "Risk",
    brief: "Project Brief",
    checklist: "Deliverables Checklist",
    questions: "Clarification Questions",
    changes: "Change Check",
    chat: "AI Conversation",
    final: "Final review",
    export: "Review & Export"
  };

  const tabSubtitleMap: Record<WorkspaceTab, string> = {
    overview: "Summary counts from rules checking and quote verification.",
    requirements: "Filter by status, inspect flags, and save wording edits as Set by you.",
    evidence: "Side-by-side client wording and quote-linked findings.",
    risk: "Unresolved questions ranked High, Medium, or Low.",
    brief: "Clear, structured brief built strictly from confirmed items.",
    checklist: "Track and confirm deliverables backed by client wording.",
    questions: "Up to 7 clarification questions to send to your client.",
    changes: "Compare new client messages against your confirmed baseline.",
    chat: "Ask questions about unclear wording or missing details.",
    final: "Check completeness across the brief, checklist, and questions.",
    export: "Copy results, download a plain-text brief, or save a session file."
  };

  const mainPathTabs: WorkspaceTab[] = [
    "overview",
    "requirements",
    "evidence",
    "risk",
    "questions",
    "changes",
    "brief",
    "checklist",
    "final",
    "export"
  ];
  const currentMainPathIndex =
    activeSection === "workspace" ? mainPathTabs.indexOf(activeTab) : -1;
  const prevMainTab =
    currentMainPathIndex > 0 ? mainPathTabs[currentMainPathIndex - 1] : undefined;
  const nextMainTab =
    currentMainPathIndex >= 0 && currentMainPathIndex < mainPathTabs.length - 1
      ? mainPathTabs[currentMainPathIndex + 1]
      : undefined;

  const backStep: StepNavTarget | null =
    activeSection === "workspace" && liveResult && prevMainTab
      ? {
          label: tabTitleMap[prevMainTab],
          onNavigate: () => {
            setActiveTab(prevMainTab);
            setLiveAnnouncement(`Moved back to ${tabTitleMap[prevMainTab]}.`);
          }
        }
      : null;

  const nextStep: StepNavTarget | null =
    activeSection === "workspace" && liveResult && nextMainTab
      ? {
          label: tabTitleMap[nextMainTab],
          onNavigate: () => {
            setActiveTab(nextMainTab);
            setLiveAnnouncement(`Moved to ${tabTitleMap[nextMainTab]}.`);
          }
        }
      : null;

  const screenLabel =
    activeSection === "workspace" && liveResult
      ? tabTitleMap[activeTab]
      : screenTitleMap[activeSection];

  const modeText =
    liveResult === null
      ? null
      : liveResult.mode === "ai_assisted"
        ? "AI-assisted extraction, rule-checked evidence"
        : "Rules-only check (AI unavailable)";

  const returnSection = getReturnSection();

  const returnSectionLabels: Record<AppSection, string> = {
    start: "Start page",
    new: "New analysis",
    progress: "Analysis progress",
    workspace: "Workspace",
    dashboard: "Dashboard",
    signin: "Sign in",
    register: "Create account",
    profile: "Profile",
    privacy: "Privacy",
    help: "Help & FAQ"
  };

  const backLabel = `Back to ${returnSectionLabels[returnSection]}`;

  const headerBack: StepNavTarget | null =
    activeSection === "workspace"
      ? activeTab === "overview"
        ? {
            label: authUser ? "Back to Dashboard" : "Back to input",
            onNavigate: () => navigateTo(authUser ? "dashboard" : "new")
          }
        : null
      : activeSection === "new"
        ? {
            label: authUser ? "Back to Dashboard" : "Back to Home",
            onNavigate: () => navigateTo(authUser ? "dashboard" : "start")
          }
        : activeSection === "help" || activeSection === "privacy" || activeSection === "profile"
          ? {
              label: backLabel,
              onNavigate: navigateBack
            }
          : null;

  if (activeSection === "start") {
    return (
      <ErrorBoundary
        screenLabel="Start"
        onBackToStart={() => navigateTo("start")}
        resetKey={activeSection}
      >
        <StartScreen
          onStartAnalysis={handleStartAnalysis}
          onTryExample={handleLoadExample}
          onOpenPrivacy={() => navigateTo("privacy")}
          onOpenHelp={() => navigateTo("help")}
          isSignedIn={Boolean(authUser)}
          onSignIn={() => {
            setAuthError(null);
            navigateTo("signin");
          }}
          onCreateAccount={() => {
            setAuthError(null);
            navigateTo("register");
          }}
          onOpenDashboard={() => {
            setSectionHistory([]);
            navigateTo("dashboard");
            void refreshSavedProjects();
          }}
          liveAnnouncement={liveAnnouncement}
        />
      </ErrorBoundary>
    );
  }

  if (activeSection === "signin" || activeSection === "register") {
    return (
      <div className="br-landing-shell">
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <LiveRegion message={liveAnnouncement} />
        <main id="main-content" className="br-auth-page" tabIndex={-1}>
          <ErrorBoundary
            screenLabel={screenTitleMap[activeSection]}
            onBackToStart={() => navigateTo("start")}
            resetKey={activeSection}
          >
            {activeSection === "signin" ? (
              <SignInScreen
                isLoading={authLoading}
                errorMessage={authError}
                onBack={navigateBack}
                backLabel={backLabel}
                onSubmitSignIn={(email, password) => {
                  void handleSignInSubmit(email, password);
                }}
                onOpenCreateAccount={() => {
                  setAuthError(null);
                  navigateTo("register");
                }}
                onContinueAsGuest={() => {
                  setAuthError(null);
                  navigateTo(liveResult ? "workspace" : "new");
                }}
              />
            ) : (
              <CreateAccountScreen
                isLoading={authLoading}
                errorMessage={authError}
                onBack={navigateBack}
                backLabel={backLabel}
                onSubmitRegister={(name, email, password) => {
                  void handleRegisterSubmit(name, email, password);
                }}
                onOpenSignIn={() => {
                  setAuthError(null);
                  navigateTo("signin");
                }}
                onOpenPrivacy={() => navigateTo("privacy")}
                onContinueAsGuest={() => {
                  setAuthError(null);
                  navigateTo(liveResult ? "workspace" : "new");
                }}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>
    );
  }

  const showProjectControls =
    activeSection === "workspace" || activeSection === "new" || activeSection === "progress";

  return (
    <AppShell
      projectLabel={projectName.trim() || "Untitled project"}
      screenLabel={screenLabel}
      screenSubtitle={
        activeSection === "workspace" && liveResult
          ? tabSubtitleMap[activeTab]
          : activeSection === "new"
            ? "Paste the client's message, email, or call notes to check requirements."
            : undefined
      }
      sidebarGroups={sidebarGroups}
      sidebarFooterLinks={sidebarFooterLinks}
      activeSidebarId={activeSidebarId}
      onSelectSidebar={handleSelectSidebar}
      onBrandClick={() => {
        setSectionHistory([]);
        navigateTo(authUser ? "dashboard" : "start");
      }}
      showProjectControls={showProjectControls}
      projectTabs={projectTabs}
      activeTabId={activeTab}
      onSelectTab={(nextId) => setActiveTab(nextId as WorkspaceTab)}
      historyCount={history.length}
      onUndoLastAccepted={handleUndoLastAccepted}
      onRequestClearSession={() => setIsClearDialogOpen(true)}
      onBackToStart={() => {
        setSectionHistory([]);
        navigateTo(authUser ? "dashboard" : "start");
      }}
      liveAnnouncement={liveAnnouncement}
      modeText={activeSection === "workspace" && activeTab !== "overview" ? modeText : null}
      isAiMode={liveResult?.mode === "ai_assisted"}
      isSignedIn={Boolean(authUser)}
      userName={authUser?.name ?? null}
      saveStatus={saveStatus}
      onRetrySave={() => {
        void persistCurrentProject();
      }}
      onOpenSignIn={() => {
        setAuthError(null);
        navigateTo("signin");
      }}
      onOpenProfile={() => {
        setAuthError(null);
        navigateTo("profile");
      }}
      headerBack={headerBack}
      backStep={backStep}
      nextStep={nextStep}
      boundaryResetKey={`${activeSection}:${activeTab}`}
      headerActions={
        activeSection === "workspace" && liveResult && checklistDoc ? (
          <CopyButton text={fullOutputText} label="Copy all" buttonId="copy-all-btn" />
        ) : undefined
      }
    >
      {activeSection === "dashboard" && (
        <DashboardScreen
          user={authUser}
          projects={savedProjects}
          activeProjectId={activeProjectId}
          searchQuery={projectSearch}
          sortBy={projectSort}
          isLoading={projectsLoading}
          errorMessage={projectsError}
          saveStatus={saveStatus}
          onChangeSearchQuery={(q) => {
            setProjectSearch(q);
            void refreshSavedProjects(q, projectSort);
          }}
          onChangeSortBy={(nextSort) => {
            setProjectSort(nextSort);
            void refreshSavedProjects(projectSearch, nextSort);
          }}
          onRefresh={() => {
            void refreshSavedProjects();
          }}
          onStartNewAnalysis={handleStartAnalysis}
          onRetrySave={() => {
            void persistCurrentProject();
          }}
          onOpenProject={(id) => {
            void handleOpenSavedProject(id);
          }}
          onRenameProject={(id, nextName) => {
            void handleRenameSavedProject(id, nextName);
          }}
          onDuplicateProject={(id) => {
            void handleDuplicateSavedProject(id);
          }}
          onDeleteProject={(id) => {
            void handleDeleteSavedProject(id);
          }}
          onOpenSignIn={() => {
            setAuthError(null);
            navigateTo("signin");
          }}
          onOpenCreateAccount={() => {
            setAuthError(null);
            navigateTo("register");
          }}
        />
      )}

      {activeSection === "profile" && (
        <ProfileScreen
          user={authUser}
          isLoading={authLoading}
          errorMessage={authError}
          onSignOut={() => {
            void handleSignOut();
          }}
          onDeleteAccount={(confirmEmail) => {
            void handleDeleteAccountSubmit(confirmEmail);
          }}
          onOpenSignIn={() => {
            setAuthError(null);
            navigateTo("signin");
          }}
        />
      )}
      {activeSection === "privacy" && (
        <PrivacyScreen backLabel={backLabel} onBack={navigateBack} />
      )}

      {activeSection === "help" && (
        <HelpScreen backLabel={backLabel} onBack={navigateBack} />
      )}

      {activeSection === "new" && (
        <NewAnalysisScreen
          projectName={projectName}
          clientName={clientName}
          inputSource={inputSource}
          requestText={inputText}
          isLoading={isLoading}
          hasAnalysis={Boolean(liveResult)}
          lastMode={liveResult?.mode ?? null}
          statusMessage={statusMessage}
          statusKind={statusKind}
          canRetryAi={canRetryAi}
          duplicatePromptOpen={duplicatePromptOpen}
          onChangeProjectName={setProjectName}
          onChangeClientName={setClientName}
          onChangeInputSource={setInputSource}
          onChangeRequestText={handleInputChange}
          onCheckRequirements={() => {
            void handleAnalyse(false);
          }}
          onForceReanalyse={() => {
            void handleAnalyse(true);
          }}
          onRetryAi={() => {
            void handleAnalyse(true);
          }}
          onTryExample={handleLoadExample}
          onRequestClear={() => setIsClearDialogOpen(true)}
          onViewResults={() => navigateTo("workspace")}
          onOpenSessionFile={handleOpenSessionFile}
          sessionFileError={sessionFileError}
          isSignedIn={Boolean(authUser)}
          onOpenPrivacy={() => navigateTo("privacy")}
        />
      )}

      {activeSection === "progress" && (
        <ProgressScreen
          phase={progressPhase}
          isLoading={isLoading}
          errorMessage={statusMessage}
          onCancel={handleCancel}
          onRetry={() => {
            void handleAnalyse(true);
          }}
          onBackToInput={() => setActiveSection("new")}
        />
      )}

      {activeSection === "workspace" && liveResult && briefDoc && checklistDoc && (
        <div className="br-screen-stack">
          {statusMessage && (
            <Notice
              tone={statusKind === "error" ? "error" : "info"}
              message={statusMessage}
              onRetry={canRetryAi && !isLoading ? () => { void handleAnalyse(true); } : undefined}
              retryLabel="Retry AI analysis"
            />
          )}

          {activeTab === "overview" && (
            <div id="panel-overview" role="tabpanel" aria-labelledby="tab-overview">
              <OverviewScreen
                mode={liveResult.mode}
                confirmed={liveResult.counts.confirmed}
                unclear={liveResult.counts.unclear}
                missing={liveResult.counts.missing}
                exclusionCount={exclusionCount}
                contradictionCount={contradictionCount}
                quotesFound={liveResult.checks.quotesFound}
                quotesTotal={liveResult.checks.quotesTotal}
                rejectedCandidates={liveResult.checks.rejectedCandidates}
                notices={liveResult.notices}
                items={liveResult.items}
                onOpenRequirements={handleOpenRequirementsFilter}
                onOpenRisk={() => setActiveTab("risk")}
                onInspectEvidence={handleInspectItemFromOverview}
                onStartNewAnalysis={handleStartAnalysis}
              />
            </div>
          )}

          {activeTab === "requirements" && (
            <div id="panel-requirements" role="tabpanel" aria-labelledby="tab-requirements">
              <RequirementsScreen
                items={liveResult.items}
                originalText={liveResult.originalText}
                texts={liveResult.texts}
                history={history}
                filter={requirementsFilter}
                onChangeFilter={setRequirementsFilter}
                onInspectEvidence={handleInspectItemFromOverview}
                onAskQuestion={handleOpenQuestionFromItem}
                onEditWording={handleEditWording}
                onReclassifySetByYou={handleReclassifySetByYou}
                onAddUserRequirement={handleAddUserRequirement}
                onDismissItem={handleDismissItem}
                onRestoreItem={handleRestoreItem}
                onOverrideRisk={handleOverrideRisk}
                onUndoLast={handleUndoLastAccepted}
                onStartNewAnalysis={handleStartAnalysis}
              />
            </div>
          )}

          {activeTab === "evidence" && (
            <div id="panel-evidence" role="tabpanel" aria-labelledby="tab-evidence">
              <EvidenceScreen
                originalText={liveResult.originalText}
                texts={liveResult.texts}
                items={liveResult.items}
                selectedItemId={selectedItemId}
                onSelectItem={setSelectedItemId}
                onFlagAsWrong={(id, note) => handleFlagAsWrong(id, note)}
                onRestoreItem={handleRestoreItem}
                onOpenRequirements={() => setActiveTab("requirements")}
                onStartNewAnalysis={handleStartAnalysis}
              />
            </div>
          )}

          {activeTab === "risk" && (
            <div id="panel-risk" role="tabpanel" aria-labelledby="tab-risk">
              <RiskScreen
                items={liveResult.items}
                questions={editableQuestions}
                onOverrideRisk={handleOverrideRisk}
                onInspectEvidence={handleInspectItemFromOverview}
                onOpenQuestions={handleOpenQuestionFromItem}
                onStartNewAnalysis={handleStartAnalysis}
              />
            </div>
          )}

          {activeTab === "brief" && (
            <div id="panel-brief" role="tabpanel" aria-labelledby="tab-brief">
              <BriefScreen
                briefDoc={briefDoc}
                sections={
                  briefSections.length > 0
                    ? briefSections
                    : buildBriefSectionsFromDoc(briefDoc)
                }
                onChangeSections={setBriefSections}
                onResetAllSections={() => {
                  setBriefSections(buildBriefSectionsFromDoc(briefDoc));
                  setLiveAnnouncement("Reset entire draft brief to match confirmed items.");
                }}
                onAnnounce={setLiveAnnouncement}
              />
            </div>
          )}

          {activeTab === "checklist" && (
            <div id="panel-checklist" role="tabpanel" aria-labelledby="tab-checklist">
              <DeliverablesScreen
                checklist={checklistDoc}
                customItems={customDeliverables}
                onToggleRow={handleToggleChecklistRow}
                onUpdateRowText={handleUpdateChecklistRowText}
                onAddCustomDeliverable={handleAddCustomDeliverable}
                onToggleCustomDeliverable={handleToggleCustomDeliverable}
                onDeleteCustomDeliverable={handleDeleteCustomDeliverable}
                onViewEvidence={handleViewDeliverableEvidence}
              />
            </div>
          )}

          {activeTab === "questions" && (
            <div id="panel-questions" role="tabpanel" aria-labelledby="tab-questions">
              <QuestionsScreen
                greeting={greeting}
                questions={editableQuestions}
                items={liveResult.items}
                answeredRecords={answeredRecords}
                replyComposer={
                  isReplyBoxOpen ? (
                    <ReplyScreen
                      openQuestions={editableQuestions}
                      selectedQuestionIds={selectedReplyQuestionIds}
                      replyText={replyText}
                      replySourceText={replySourceText}
                      replyMode={replyMode}
                      replyChecks={replyChecks}
                      historyCount={history.length}
                      isLoading={replyIsLoading}
                      canRetryAi={replyCanRetryAi}
                      statusMessage={replyStatusMessage}
                      statusKind={replyStatusKind}
                      proposals={replyProposals}
                      noAnswerNotes={replyNoAnswerNotes}
                      conflictsByProposalId={replyConflicts}
                      onToggleQuestion={handleToggleReplyQuestion}
                      onChangeReplyText={setReplyText}
                      onAnalyseReply={() => {
                        void handleAnalyseReply();
                      }}
                      onCancelReply={handleCancelReply}
                      onRetryReplyAi={() => {
                        void handleAnalyseReply();
                      }}
                      onClearReply={handleClearReply}
                      onClose={() => {
                        cancelPendingReply();
                        setIsReplyBoxOpen(false);
                        setLiveAnnouncement("Reply box closed.");
                        document.getElementById("tab-questions")?.focus();
                      }}
                      onAcceptProposal={handleAcceptProposal}
                      onRejectProposal={handleRejectProposal}
                      onEditProposal={handleEditProposal}
                      onUndoLastAccepted={handleUndoLastAccepted}
                    />
                  ) : null
                }
                onChangeGreeting={setGreeting}
                onChangeQuestion={handleChangeQuestion}
                onAddCustomQuestion={handleAddCustomQuestion}
                onDeleteQuestion={handleDeleteQuestion}
                onReorderQuestions={setEditableQuestions}
                onToggleIncludeInMessage={handleToggleIncludeQuestion}
                onJumpToItem={handleJumpToQuestionItem}
                onOverrideRisk={handleOverrideRisk}
                onOpenReplyBox={handleOpenReplyBox}
              />
            </div>
          )}

          {activeTab === "changes" && (
            <div id="panel-changes" role="tabpanel" aria-labelledby="tab-changes">
              <NewMessageScreen
                currentBaselineCount={
                  liveResult.items.filter(
                    (item) => !item.dismissed && item.label === "confirmed"
                  ).length
                }
                messageText={changeMessageText}
                messageSourceText={changeSourceText}
                mode={changeMode}
                checks={changeChecks}
                baselineSnapshot={changeBaselineSnapshot}
                findings={changeFindings}
                historyCount={history.length}
                isLoading={changeIsLoading}
                canRetryAi={changeCanRetryAi}
                statusMessage={changeStatusMessage}
                statusKind={changeStatusKind}
                onChangeMessageText={setChangeMessageText}
                onRunChangeCheck={() => {
                  void handleRunChangeCheck();
                }}
                onCancelChangeCheck={handleCancelChangeCheck}
                onRetryChangeAi={() => {
                  void handleRunChangeCheck();
                }}
                onClearMessage={handleClearChangeMessage}
                onAcceptFinding={handleAcceptChangeFinding}
                onDismissFinding={handleDismissChangeFinding}
                onUndoLastAccepted={handleUndoLastAccepted}
              />
            </div>
          )}

          {activeTab === "chat" && (
            <div id="panel-chat" role="tabpanel" aria-labelledby="tab-chat">
              <ConversationScreen
                originalText={liveResult.originalText}
                items={liveResult.items}
                selectedItemId={selectedItemId}
                messages={chatMessages}
                proposals={chatProposals}
                proposalsByMessageId={proposalsByMessageId}
                composerText={chatComposerText}
                includeBrief={chatIncludeBrief}
                isLoading={chatIsLoading}
                statusMessage={chatStatusMessage}
                lastFailedPrompt={chatLastFailedPrompt}
                discardedProposalNotice={chatDiscardedNotice}
                historyCount={history.length}
                onSelectItemFromSource={handleSelectItemFromSource}
                onChangeComposerText={setChatComposerText}
                onToggleIncludeBrief={setChatIncludeBrief}
                onSendMessage={(msg) => {
                  void handleSendChatMessage(msg, false);
                }}
                onStopGenerating={handleStopChatGeneration}
                onRetryFailedMessage={handleRetryChatMessage}
                onClearConversation={handleClearConversation}
                onAcceptProposal={handleAcceptChatProposal}
                onRejectProposal={handleRejectChatProposal}
                onEditProposal={handleEditChatProposal}
                onUndoLastAccepted={handleUndoLastAccepted}
                onInspectItem={handleInspectItemFromOverview}
                conversationSaveNote={
                  authUser
                    ? activeProjectId
                      ? "Saved in your BriefReady account."
                      : "Saves to your BriefReady account once project sync completes."
                    : "Not saved. Refreshing clears this conversation."
                }
              />
            </div>
          )}

          {activeTab === "final" && (
            <div id="panel-final" role="tabpanel" aria-labelledby="tab-final">
              <FinalReviewScreen
                briefDoc={briefDoc}
                briefSections={resolvedBriefSections}
                checklist={checklistDoc}
                customDeliverables={customDeliverables}
                greeting={greeting}
                questions={editableQuestions}
                answeredRecords={answeredRecords}
                result={liveResult}
                history={history}
                onReturnToEditing={() => {
                  setActiveTab("brief");
                  setLiveAnnouncement("Returned to Draft brief editing.");
                }}
                onJumpTab={(target: FinalJumpTarget) => {
                  if (
                    target === "confirmed" ||
                    target === "unclear" ||
                    target === "missing"
                  ) {
                    handleOpenRequirementsFilter(target);
                    return;
                  }
                  if (target === "exclusions") {
                    handleOpenRequirementsFilter("all");
                    return;
                  }
                  setActiveTab(target);
                  setLiveAnnouncement(`Opened ${tabTitleMap[target]}.`);
                }}
                onInspectItem={handleInspectItemFromOverview}
              />
            </div>
          )}

          {activeTab === "export" && (
            <div id="panel-export" role="tabpanel" aria-labelledby="tab-export">
              <ExportScreen
                projectLabel={projectName.trim() || "Untitled project"}
                clientName={clientName}
                inputSource={inputSource}
                briefDoc={briefDoc}
                briefSections={resolvedBriefSections}
                briefText={activeBriefText}
                checklistText={activeChecklistText}
                questionsText={activeQuestionsText}
                completePackText={fullOutputText}
                onAnnounce={setLiveAnnouncement}
                onReturnToEditing={() => {
                  setActiveTab("brief");
                  setLiveAnnouncement("Returned to Draft brief editing.");
                }}
                onSaveSessionFile={handleSaveSessionFile}
                onOpenSessionFile={handleOpenSessionFile}
                sessionFileError={sessionFileError}
                isSignedIn={Boolean(authUser)}
              />
            </div>
          )}
        </div>
      )}

      <Dialog
        open={isClearDialogOpen}
        title="Clear current session?"
        onClose={() => setIsClearDialogOpen(false)}
        actions={
          <>
            <Button variant="quiet" onClick={() => setIsClearDialogOpen(false)}>
              Keep working
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                handleClear();
                setIsClearDialogOpen(false);
              }}
            >
              Confirm clear session
            </Button>
          </>
        }
      >
        <p>
          All pasted text, client replies, follow-up checks, edits, and history exist only in browser memory and will be wiped.
        </p>
      </Dialog>
    </AppShell>
  );
}

export default App;
