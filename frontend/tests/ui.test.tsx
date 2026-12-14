import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_AI_UNAVAILABLE_MESSAGE,
  CHAT_NEEDS_AI_MESSAGE
} from "../src/api/chatClient";
import {
  FALLBACK_ERROR_MESSAGES,
  extractMessageCandidatesFromBackend
} from "../src/api/extractClient";
import {
  listProjects,
  loginAccount,
  updateProject
} from "../src/api/accountClient";
import App from "../src/App";
import { CreateAccountScreen } from "../src/components/screens/CreateAccountScreen";
import { DashboardScreen } from "../src/components/screens/DashboardScreen";
import { EvidenceScreen } from "../src/components/screens/EvidenceScreen";
import { OverviewScreen } from "../src/components/screens/OverviewScreen";
import { ProfileScreen } from "../src/components/screens/ProfileScreen";
import { RequirementsScreen } from "../src/components/screens/RequirementsScreen";
import { RiskScreen } from "../src/components/screens/RiskScreen";
import { SignInScreen } from "../src/components/screens/SignInScreen";
import { AppShell } from "../src/components/shell/AppShell";
import { TopBar } from "../src/components/shell/TopBar";
import { Button } from "../src/components/ui/Button";
import { Card } from "../src/components/ui/Card";
import { Dialog } from "../src/components/ui/Dialog";
import { EmptyState } from "../src/components/ui/EmptyState";
import { ErrorBoundary } from "../src/components/ui/ErrorBoundary";
import { Field } from "../src/components/ui/Field";
import { IconButton } from "../src/components/ui/IconButton";
import { LiveRegion } from "../src/components/ui/LiveRegion";
import { Notice } from "../src/components/ui/Notice";
import { RiskBadge } from "../src/components/ui/RiskBadge";
import { Select } from "../src/components/ui/Select";
import { StageList } from "../src/components/ui/StageList";
import { StatusBadge } from "../src/components/ui/StatusBadge";
import { Tabs } from "../src/components/ui/Tabs";
import { TextArea } from "../src/components/ui/TextArea";
import { CANCELLED_MESSAGE } from "../src/constants";
import { EXAMPLE_REQUEST } from "../src/data/exampleRequest";
import { GUESS_RISK_HELP_TEXT } from "../src/data/riskRules";
import { analyse } from "../src/engine/analyse";
import {
  CLIENT_FOLLOWUP_TAG,
  CLIENT_REPLY_TAG,
  buildBriefDocument,
  buildChecklist
} from "../src/engine/brief";
import { acceptChangeFinding, analyseFollowupMessage } from "../src/engine/changeCheck";
import { buildQuestions } from "../src/engine/questions";
import { acceptReplyProposal, analyseReply } from "../src/engine/reply";
import { undoLastHistoryEntry } from "../src/engine/history";
import { overrideItemRisk } from "../src/engine/risk";
import { validateInput } from "../src/engine/validate";
import type { Proposal } from "../src/engine/types";
import { HighlightedText } from "../src/ui/HighlightedText";
import { PrivacyNote } from "../src/ui/PrivacyNote";
import { Chip } from "../src/ui/components/Chip";
import { ItemCard } from "../src/ui/components/ItemCard";
import { ProposalCard } from "../src/ui/components/ProposalCard";
import { ProvenanceChip } from "../src/ui/components/ProvenanceChip";
import { QuoteBlock } from "../src/ui/components/QuoteBlock";
import { SegmentedControl } from "../src/ui/components/SegmentedControl";
import { SessionFileControl } from "../src/ui/components/SessionFileControl";
import { Table } from "../src/ui/components/Table";
import {
  addUserDefinedRequirement,
  editItemWordingNonDestructive,
  reclassifyItemSetByYou,
  toggleItemDismissWithHistory
} from "../src/ui/components/reviewMutations";
import {
  BriefScreen
} from "../src/ui/screens/BriefScreen";
import {
  ConversationScreen,
  SUGGESTED_CHAT_PROMPTS
} from "../src/ui/screens/ConversationScreen";
import { DeliverablesScreen } from "../src/ui/screens/DeliverablesScreen";
import { ExportScreen } from "../src/ui/screens/ExportScreen";
import { FinalReviewScreen } from "../src/ui/screens/FinalReviewScreen";
import { HelpScreen } from "../src/ui/screens/HelpScreen";
import { NewAnalysisScreen } from "../src/ui/screens/NewAnalysisScreen";
import { NewMessageScreen } from "../src/ui/screens/NewMessageScreen";
import { OriginalView } from "../src/ui/screens/OriginalView";
import { PrivacyScreen } from "../src/ui/screens/PrivacyScreen";
import { ProgressScreen } from "../src/ui/screens/ProgressScreen";
import { QuestionsScreen } from "../src/ui/screens/QuestionsScreen";
import { ReplyScreen } from "../src/ui/screens/ReplyScreen";
import { StartScreen } from "../src/ui/screens/StartScreen";
import {
  buildBriefSectionsFromDoc,
  compileSectionsToBriefText,
  generatePlainQuestionsMessage,
  moveListItem,
  syncBriefSections
} from "../src/ui/screens/workspaceDocState";

describe("Stage R3: Guess-Risk UI and accessibility", () => {
  it("renders non-colour-dependent risk badges and optional Set by you tag", () => {
    const highHtml = renderToStaticMarkup(<RiskBadge level="high" />);
    const medHtml = renderToStaticMarkup(<RiskBadge level="medium" />);
    const lowUserHtml = renderToStaticMarkup(<RiskBadge level="low" setByUser />);

    expect(highHtml).toContain("High risk");
    expect(highHtml).toContain("risk-high");
    expect(highHtml).not.toContain("Set by you");

    expect(medHtml).toContain("Medium risk");
    expect(medHtml).toContain("risk-medium");

    expect(lowUserHtml).toContain("Low risk");
    expect(lowUserHtml).toContain("risk-low");
    expect(lowUserHtml).toContain("Set by you");
  });

  it("renders OverviewScreen with clickable count tiles, top lists with View all, and no verdict wording", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const html = renderToStaticMarkup(
      <OverviewScreen
        mode="rules_only"
        confirmed={3}
        unclear={2}
        missing={4}
        exclusionCount={1}
        contradictionCount={0}
        quotesFound={5}
        quotesTotal={5}
        rejectedCandidates={0}
        items={res.items}
        onOpenRequirements={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    expect(html).toContain("Open Confirmed");
    expect(html).toContain("Open Unclear");
    expect(html).toContain("Open Missing");
    expect(html).toContain("View all");
    expect(html).toContain("Quotes found in original text: 5 of 5");
    expect(html).toContain("Exclusions (1) / Contradictions (0)");
    expect(html).not.toContain("AI suggestions were rejected");
    expect(html).not.toMatch(/readiness|blocked|\bready\b|\d+%|score/i);
  });

  it("renders ItemCard risk badge, plain reasons, keyboard select override, and hides risk on Confirmed items", () => {
    const res = analyse("Build a modern website. Need login if possible.");
    const styleItem = res.items.find((i) => i.decision === "STYLE");
    const confirmedItem = res.items.find((i) => i.label === "confirmed");

    expect(styleItem).toBeDefined();
    expect(confirmedItem).toBeDefined();

    const unclearHtml = renderToStaticMarkup(
      <ItemCard
        item={styleItem!}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );

    expect(unclearHtml).toContain("Low risk");
    expect(unclearHtml).toContain("Guess risk reason");
    expect(unclearHtml).toContain(styleItem!.risk!.reasons[0].text);
    expect(unclearHtml).toContain(`for="risk-select-${styleItem!.id}"`);
    expect(unclearHtml).toContain("<select");

    const overriddenItems = overrideItemRisk(res.items, styleItem!.id, "high");
    const overriddenStyle = overriddenItems.find((i) => i.id === styleItem!.id)!;
    const overriddenHtml = renderToStaticMarkup(
      <ItemCard
        item={overriddenStyle}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );

    expect(overriddenHtml).toContain("High risk");
    expect(overriddenHtml).toContain("Set by you");

    const confirmedHtml = renderToStaticMarkup(
      <ItemCard
        item={confirmedItem!}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );

    expect(confirmedHtml).not.toContain("Guess risk reason");
    expect(confirmedHtml).not.toContain("Change risk level");
  });

  it("renders QuestionsScreen ordered by Guess risk, shows reasons and Set by you after override", () => {
    const res = analyse("Build a modern website. It needs 5 pages.");
    const styleItem = res.items.find((i) => i.decision === "STYLE")!;

    const initialHtml = renderToStaticMarkup(
      <QuestionsScreen
        greeting="Hi,"
        questions={res.questions}
        items={res.items}
        onChangeGreeting={() => {}}
        onChangeQuestion={() => {}}
        onOverrideRisk={() => {}}
      />
    );

    expect(initialHtml).toContain("Ordered by Guess risk (High, Medium, Low)");
    expect(initialHtml).toContain("High risk");
    expect(initialHtml).toContain("Low risk");
    expect(initialHtml).not.toContain("Set by you");

    const overridden = overrideItemRisk(res.items, styleItem.id, "high");
    const reordered = buildQuestions(res.originalText, overridden);
    const reorderedHtml = renderToStaticMarkup(
      <QuestionsScreen
        greeting="Hi,"
        questions={reordered}
        items={overridden}
        onChangeGreeting={() => {}}
        onChangeQuestion={() => {}}
        onOverrideRisk={() => {}}
      />
    );

    expect(reorderedHtml).toContain("Set by you");
    const styleQuestion = reordered.find((q) => q.decision === "STYLE")!;
    const mediumQuestion = reordered.find((q) => q.riskLevel === "medium")!;
    expect(styleQuestion.priority).toBeLessThan(mediumQuestion.priority);
    expect(reorderedHtml.indexOf(`(${styleQuestion.decision})`)).toBeLessThan(
      reorderedHtml.indexOf(`(${mediumQuestion.decision})`)
    );
  });

  it("renders RequirementsScreen with Guess-Risk badges strictly on unresolved items", () => {
    const res = analyse("Build a modern website. Need 5 pages.");
    const html = renderToStaticMarkup(
      <RequirementsScreen
        items={res.items}
        originalText={res.originalText}
        texts={res.texts}
        history={[]}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: res.items[0]! })}
        onReclassifySetByYou={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: res.items[0]! })}
        onAddUserRequirement={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: res.items[0]! })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    expect(html).toContain("High risk");
    expect(html).toContain("Low risk");
    expect(html).toContain("Filter requirements by label");
    expect(html).toContain("vague:");
  });

  it("includes an aria-live polite region in App without verdict wording", () => {
    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('role="status"');
    expect(appHtml).toContain('aria-live="polite"');
    expect(appHtml).toContain('aria-atomic="true"');
    expect(appHtml).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });
});

describe("Stage R5: Reply Merge UI, PrivacyNote, Answered state, and provenance", () => {
  it("renders honest main-branch PrivacyNote copy covering AI calls, session memory, and rule-based suggestions", () => {
    const html = renderToStaticMarkup(<PrivacyNote />).replace(/&#x27;/g, "'");
    expect(html).toContain(
      "To use AI-assisted extraction and conversation, your request, reply, message, conversation history, and optional brief text is sent to the BriefReady server and then to Google's Gemini API."
    );
    expect(html).toContain("Nothing is stored on the server or in browser storage");
    expect(html).toContain("refreshing clears the session");
    expect(html).toContain(
      "Risk levels, reply matches and change findings are rule-based suggestions for you to review. This is a working draft, not a contract."
    );
  });

  it("renders ReplyScreen side-by-side highlights, conflict guard, error fallback banner, and empty outcome note", () => {
    const base = analyse("Build a website. Budget is $500.");
    const replyRes = analyseReply(
      base.texts,
      base.items,
      "Budget is $1200 now.",
      [
        { questionId: "Q1", decision: "BUDGET" },
        { questionId: "Q2", decision: "DEADLINE" }
      ]
    );

    const html = renderToStaticMarkup(
      <ReplyScreen
        openQuestions={base.questions}
        selectedQuestionIds={["Q1", "Q2"]}
        replyText="Budget is $1200 now."
        replySourceText="Budget is $1200 now."
        replyMode="rules_only"
        replyChecks={replyRes.checks}
        historyCount={1}
        isLoading={false}
        canRetryAi={true}
        statusMessage={FALLBACK_ERROR_MESSAGES.AI_TIMEOUT}
        statusKind="error"
        proposals={replyRes.proposals}
        noAnswerNotes={replyRes.noAnswerNotes}
        conflictsByProposalId={replyRes.conflictsByProposalId}
        onToggleQuestion={() => {}}
        onChangeReplyText={() => {}}
        onAnalyseReply={() => {}}
        onCancelReply={() => {}}
        onRetryReplyAi={() => {}}
        onClearReply={() => {}}
        onClose={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );

    expect(html).toContain("Questions this reply answers");
    expect(html).toContain("Undo last accepted change (1)");
    expect(html).toContain("20,000");
    expect(html).toContain(FALLBACK_ERROR_MESSAGES.AI_TIMEOUT);
    expect(html).toContain("Retry AI analysis");
    expect(html).toContain("<mark");
    expect(html).toContain("$1200");
    expect(html).toContain("From client reply");
    expect(html).toContain("Conflicts with an already Confirmed detail");
    expect(html).toContain("I confirm replacing the confirmed detail above");
    expect(html).toContain("Accept conflicting change");
    expect(html).toContain("Edit before accepting");
    expect(html).toContain("Reject");
    expect(html).toContain("No usable answer found in this reply for Q2");
  });

  it("renders ReplyScreen loading and Cancel button state cleanly", () => {
    const base = analyse("Build a website.");
    const loadingHtml = renderToStaticMarkup(
      <ReplyScreen
        openQuestions={base.questions}
        selectedQuestionIds={["Q1"]}
        replyText="Budget is $800."
        replySourceText={null}
        replyMode={null}
        replyChecks={null}
        isLoading={true}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        proposals={[]}
        noAnswerNotes={[]}
        conflictsByProposalId={{}}
        onToggleQuestion={() => {}}
        onChangeReplyText={() => {}}
        onAnalyseReply={() => {}}
        onCancelReply={() => {}}
        onRetryReplyAi={() => {}}
        onClearReply={() => {}}
        onClose={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
      />
    );

    expect(loadingHtml).toContain("Analysing reply...");
    expect(loadingHtml).toContain("Cancel");
  });

  it("marks accepted reply items as From client reply in BriefDocument/ItemCard, keeps OriginalView strictly on request text, and displays Answered questions", () => {
    const base = analyse("Build a website.");
    const replyRes = analyseReply(base.texts, base.items, "Budget is $1500 total.", [
      { questionId: "Q1", decision: "BUDGET" }
    ]);
    const accepted = acceptReplyProposal({
      texts: replyRes.texts,
      items: base.items,
      proposals: replyRes.proposals,
      history: [],
      proposalId: replyRes.proposals[0].id
    });

    const budgetItem = accepted.acceptedItem!;
    expect(budgetItem.origin).toBe("client_reply");

    const briefDoc = buildBriefDocument({ ...base, texts: accepted.texts, items: accepted.items });
    expect(briefDoc.fields.find((f) => f.key === "budget")?.value).toBe(
      `$1500 ${CLIENT_REPLY_TAG}`
    );

    const cardHtml = renderToStaticMarkup(
      <ItemCard
        item={budgetItem}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );
    expect(cardHtml).toContain("From client reply");
    expect(cardHtml).toContain("Quote (from client reply):");
    expect(cardHtml).toContain("$1500");
    // ItemCard should not attach a request-pane highlight button for reply-1 spans.
    expect(cardHtml).not.toContain('class="item-title-btn"');

    // OriginalView must never slice reply-1 offsets onto base.originalText ("Build a website.").
    const originalHtml = renderToStaticMarkup(
      <OriginalView
        originalText={base.originalText}
        items={accepted.items}
        selectedItemId={null}
        onSelectItem={() => {}}
      />
    );
    expect(originalHtml).not.toContain("$1500");
    expect(originalHtml).toContain("website");

    const qListHtml = renderToStaticMarkup(
      <QuestionsScreen
        greeting="Hi,"
        questions={accepted.questions}
        items={accepted.items}
        answeredRecords={[
          {
            seq: 1,
            question: base.questions[0],
            acceptedTitle: budgetItem.title,
            replyQuote: budgetItem.quote
          }
        ]}
        onChangeGreeting={() => {}}
        onChangeQuestion={() => {}}
        onOverrideRisk={() => {}}
        onOpenReplyBox={() => {}}
      />
    );
    expect(qListHtml).toContain("Add client reply");
    expect(qListHtml).toContain("Answered questions (1)");
    expect(qListHtml).toContain("Answered");
    expect(qListHtml).toContain("$1500");
  });
});

describe("Stage R7: Change Check UI, baseline display, and accessibility", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders NewMessageScreen highlights, grouped kind badges, related baseline quotes, Accept/Dismiss, Copy summary, Undo, and neutral wording", () => {
    const base = analyse(
      "Build a website with a contact form. It has 5 pages. Budget is $500."
    );
    const followUp = analyseFollowupMessage(
      base.texts,
      base.items,
      "We need 8 pages now. Add a blog section. Budget is $500."
    );

    const html = renderToStaticMarkup(
      <NewMessageScreen
        currentBaselineCount={4}
        messageText="We need 8 pages now. Add a blog section. Budget is $500."
        messageSourceText="We need 8 pages now. Add a blog section. Budget is $500."
        mode="rules_only"
        checks={followUp.checks}
        baselineSnapshot={followUp.baselineSnapshot}
        findings={followUp.findings}
        historyCount={1}
        isLoading={false}
        canRetryAi={true}
        statusMessage={FALLBACK_ERROR_MESSAGES.AI_UNAVAILABLE}
        statusKind="error"
        onChangeMessageText={() => {}}
        onRunChangeCheck={() => {}}
        onCancelChangeCheck={() => {}}
        onRetryChangeAi={() => {}}
        onClearMessage={() => {}}
        onAcceptFinding={() => {}}
        onDismissFinding={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );

    expect(html).toContain("Check a new client message");
    expect(html).toContain("Compared with details confirmed at the moment you clicked Check");
    expect(html).toContain("Undo last accepted change (1)");
    expect(html).toContain("20,000");
    expect(html).toContain(FALLBACK_ERROR_MESSAGES.AI_UNAVAILABLE);
    expect(html).toContain("Retry AI analysis");
    expect(html).toContain("Copy summary");
    expect(html).toContain("Conflicts");
    expect(html).toContain("New");
    expect(html).toContain("Repeats");
    expect(html).toContain("From client message");
    expect(html).toContain("Related baseline item:");
    expect(html).toContain("Original quote:");
    expect(html).toContain("Accept change");
    expect(html).toContain("Dismiss");
    expect(html).not.toMatch(
      /scope\s*creep|extra\s*work|\bcost\b|\bprice\b|\bpricing\b|\btime\b|\breadiness\b|\bblocked\b/i
    );
  });

  it("renders NewMessageScreen loading and Cancel controls cleanly", () => {
    const loadingHtml = renderToStaticMarkup(
      <NewMessageScreen
        currentBaselineCount={3}
        messageText="Add a blog."
        messageSourceText={null}
        mode={null}
        checks={null}
        baselineSnapshot={[]}
        findings={[]}
        historyCount={0}
        isLoading={true}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        onChangeMessageText={() => {}}
        onRunChangeCheck={() => {}}
        onCancelChangeCheck={() => {}}
        onRetryChangeAi={() => {}}
        onClearMessage={() => {}}
        onAcceptFinding={() => {}}
        onDismissFinding={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );

    expect(loadingHtml).toContain("Checking client message...");
    expect(loadingHtml).toContain("Cancel");
  });

  it("displays Changed after baseline in BriefEditor/ItemCard and skips fetch for invalid message bounds", async () => {
    const base = analyse("Build a website with a contact form. Budget is $500.");
    const followUp = analyseFollowupMessage(
      base.texts,
      base.items,
      "Budget is now $1200."
    );
    const conflictFinding = followUp.findings.find(
      (f) => f.kind === "conflicts" && f.newItem.decision === "BUDGET"
    )!;
    const accepted = acceptChangeFinding({
      texts: followUp.texts,
      items: base.items,
      findings: followUp.findings,
      history: [],
      findingId: conflictFinding.id
    });

    const changedResult = { ...base, texts: accepted.texts, items: accepted.items };
    const briefDoc = buildBriefDocument(changedResult, accepted.findings);
    const briefSections = buildBriefSectionsFromDoc(briefDoc);

    const briefHtml = renderToStaticMarkup(
      <BriefScreen
        briefDoc={briefDoc}
        sections={briefSections}
        onChangeSections={() => {}}
        onResetAllSections={() => {}}
        onAnnounce={() => {}}
      />
    );
    expect(briefHtml).toContain("Changed after baseline");
    expect(briefHtml).toContain("Changes since baseline");
    expect(briefHtml).toContain(`$1200 ${CLIENT_FOLLOWUP_TAG}`);

    const cardHtml = renderToStaticMarkup(
      <ItemCard
        item={accepted.acceptedItem!}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );
    expect(cardHtml).toContain("Changed after baseline");
    expect(cardHtml).toContain("Quote (from follow-up message):");

    // Invalid empty/over-long follow-up message must never invoke fetch.
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await extractMessageCandidatesFromBackend("   ")).ok).toBe(false);
    expect((await extractMessageCandidatesFromBackend("x".repeat(20001))).ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Stage R8: Usability pass, Start onboarding, empty states, and accessibility", () => {
  it("renders 3-step public Landing StartScreen in initial App view", () => {
    const appHtml = renderToStaticMarkup(<App />).replace(/&#x27;/g, "'");
    expect(appHtml).toContain("How it works");
    expect(appHtml).toContain("Paste the client's message");
    expect(appHtml).toContain("See what is clear, unclear and missing");
    expect(appHtml).toContain("Build a brief from confirmed details only");
    expect(appHtml).toContain("Start analysis");

    const standalone = renderToStaticMarkup(
      <StartScreen
        onStartAnalysis={() => {}}
        onTryExample={() => {}}
        onOpenPrivacy={() => {}}
        onOpenHelp={() => {}}
      />
    );
    expect(standalone).toContain("Live example preview");
    expect(standalone).toContain("Start analysis");
    expect(standalone).toContain("Try the example");
  });

  it("renders accessible 44px checkbox targets, ReviewList live region, and zero-baseline guidance cleanly", () => {
    const base = analyse("Build a website.");
    const checklistHtml = renderToStaticMarkup(
      <DeliverablesScreen
        checklist={{
          items: [
            {
              id: "I1",
              decision: "DELIVERABLE",
              text: "Website",
              checked: false,
              origin: "client_request"
            }
          ],
          notIncluded: [],
          toBeConfirmed: []
        }}
        onToggleRow={() => {}}
        onUpdateRowText={() => {}}
      />
    );
    expect(checklistHtml).toContain('class="checklist-check-target"');
    expect(checklistHtml).toContain("0 of 1 ticked");

    const reviewHtml = renderToStaticMarkup(
      <RequirementsScreen
        items={base.items.map((item) => ({ ...item, dismissed: true }))}
        originalText={base.originalText}
        texts={base.texts}
        history={[]}
        filter="confirmed"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: base.items, questions: base.questions, history: [], changedItem: base.items[0]! })}
        onReclassifySetByYou={() => ({ ok: true, items: base.items, questions: base.questions, history: [], changedItem: base.items[0]! })}
        onAddUserRequirement={() => ({ ok: true, items: base.items, questions: base.questions, history: [], changedItem: base.items[0]! })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(reviewHtml).toContain("No matching requirements");
    expect(reviewHtml).toContain('aria-live="polite"');

    const emptyBaseChangeHtml = renderToStaticMarkup(
      <NewMessageScreen
        currentBaselineCount={0}
        messageText=""
        messageSourceText={null}
        mode={null}
        checks={null}
        baselineSnapshot={[]}
        findings={[]}
        historyCount={0}
        isLoading={false}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        onChangeMessageText={() => {}}
        onRunChangeCheck={() => {}}
        onCancelChangeCheck={() => {}}
        onRetryChangeAi={() => {}}
        onClearMessage={() => {}}
        onAcceptFinding={() => {}}
        onDismissFinding={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );
    expect(emptyBaseChangeHtml).toContain("No Confirmed baseline details exist yet");
  });
});

describe("Stage U1: Design system primitives and responsive AppShell", () => {
  it("renders AppShell with skip link, navy sidebar, labelled Menu trigger, session notice, scrollable tabs, and footer navigation", () => {
    const html = renderToStaticMarkup(
      <AppShell
        projectLabel="Untitled project"
        screenLabel="Requirements"
        sidebarGroups={[
          {
            id: "primary",
            label: "Menu",
            items: [
              { id: "new", label: "New Analysis", icon: "plus" },
              { id: "help", label: "Help & FAQ", icon: "help" },
              { id: "privacy", label: "Privacy", icon: "shield" }
            ]
          }
        ]}
        activeSidebarId="new"
        onSelectSidebar={() => {}}
        projectTabs={[
          { id: "requirements", label: "Requirements", count: 5 },
          { id: "brief", label: "Brief" }
        ]}
        activeTabId="requirements"
        onSelectTab={() => {}}
        historyCount={2}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        onBackToStart={() => {}}
        liveAnnouncement="Analysis updated."
        backStep={{ label: "Overview", onNavigate: () => {} }}
        nextStep={{ label: "Evidence", onNavigate: () => {} }}
      >
        <p>Shell content</p>
      </AppShell>
    );

    expect(html).toContain('href="#main-content"');
    expect(html).toContain("Not saved. Refreshing clears this session.");
    expect(html).toContain("Undo (2)");
    expect(html).toContain("Clear session");
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("br-tabs-scroll");
    expect(html).toContain("Menu");
    expect(html).toContain("Back: Overview");
    expect(html).toContain("Next: Evidence");
    expect(html).toContain("Help &amp; FAQ");
    expect(html).toContain("Privacy");
  });

  it("renders Dialog (native <dialog>), LiveRegion, Notice with Retry, EmptyState, StageList, Tabs, SegmentedControl, and StatusBadge without forbidden wording", () => {
    const primitivesHtml = renderToStaticMarkup(
      <div>
        <LiveRegion message="Draft updated." />
        <Notice
          tone="error"
          title="Fallback active"
          message="Could not reach server."
          onRetry={() => {}}
        />
        <EmptyState title="No items" body="Paste a client message to start." />
        <StageList
          stages={[
            { id: "s1", label: "Sending your text", status: "done" },
            { id: "s2", label: "Waiting for AI extraction", status: "active" }
          ]}
        />
        <SegmentedControl
          options={[
            { id: "findings", label: "Findings" },
            { id: "original", label: "Original message" }
          ]}
          activeId="findings"
          onChange={() => {}}
          ariaLabel="View mode"
        />
        <Card selected title="Labels" headingId="demo-labels-h">
          <StatusBadge status="confirmed" />
          <Chip tone="exclusion" icon="slash" pressed onClick={() => {}}>
            Exclusion
          </Chip>
          <Button variant="primary" loading>
            Loading button
          </Button>
          <Button variant="ghost" disabled disabledReason="No items to remove.">
            Remove all
          </Button>
          <IconButton icon="close" ariaLabel="Close item" />
        </Card>
        <Tabs
          options={[{ id: "t1", label: "Tab 1", count: 3 }]}
          activeId="t1"
          onChange={() => {}}
          ariaLabel="Demo tabs"
        />
        <Dialog open={true} title="Clear current session?" onClose={() => {}}>
          <p>Confirm wiping session data.</p>
        </Dialog>
      </div>
    );

    expect(primitivesHtml).toContain('role="status"');
    expect(primitivesHtml).toContain('role="alert"');
    expect(primitivesHtml).toContain("<dialog");
    expect(primitivesHtml).toContain("Retry");
    expect(primitivesHtml).toContain("No items to remove.");
    expect(primitivesHtml).toContain('aria-busy="true"');
    expect(primitivesHtml).toContain("Confirmed");
    expect(primitivesHtml).toContain("Exclusion");
    expect(primitivesHtml).toContain("Original message");
    expect(primitivesHtml).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });
});

describe("Stage U2: Start, New Analysis, Progress, and Field primitives", () => {
  it("renders S-Start landing page with real example preview, three steps, supported input, privacy summary, and guest/account options", () => {
    const html = renderToStaticMarkup(
      <StartScreen
        onStartAnalysis={() => {}}
        onTryExample={() => {}}
        onOpenPrivacy={() => {}}
        onOpenHelp={() => {}}
      />
    ).replace(/&#x27;/g, "'");

    expect(html).toContain("Turn unclear client requests into clear project briefs.");
    expect(html).toContain("A brief that shows its holes instead of hiding them.");
    expect(html).toContain("Start analysis");
    expect(html).toContain("Try the example");
    expect(html).toContain("WhatsApp chats, emails or call notes pasted as text");
    expect(html).toContain("AI and privacy details");
    expect(html).toContain("Live example preview");
    expect(html).toContain("Quotes found in original text:");
    expect(html).toContain("To be confirmed");
    expect(html).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });

  it("renders S-New with metadata fields, Select, exact validation and API fallback errors, duplicate note, mode badge, and PrivacyNote", () => {
    const emptyValidation = validateInput("");
    expect(emptyValidation.ok).toBe(false);
    const exactValidationMessage = emptyValidation.ok ? "" : emptyValidation.message;

    const initialHtml = renderToStaticMarkup(
      <NewAnalysisScreen
        projectName=""
        clientName=""
        inputSource=""
        requestText=""
        isLoading={false}
        hasAnalysis={false}
        lastMode={null}
        statusMessage={exactValidationMessage}
        statusKind="error"
        canRetryAi={false}
        duplicatePromptOpen={false}
        onChangeProjectName={() => {}}
        onChangeClientName={() => {}}
        onChangeInputSource={() => {}}
        onChangeRequestText={() => {}}
        onCheckRequirements={() => {}}
        onForceReanalyse={() => {}}
        onRetryAi={() => {}}
        onTryExample={() => {}}
        onRequestClear={() => {}}
      />
    ).replace(/&#x27;/g, "'");

    expect(initialHtml).toContain("Project name (optional)");
    expect(initialHtml).toContain("Client name (optional)");
    expect(initialHtml).toContain("Where this text came from (optional)");
    expect(initialHtml).toContain("Label only. It does not change the analysis.");
    expect(initialHtml).toContain("0 / 20,000");
    expect(initialHtml).toContain(exactValidationMessage);
    expect(initialHtml).toContain("What BriefReady checks");
    expect(initialHtml).toContain("Nothing is stored on the server or in browser storage");

    const fallbackHtml = renderToStaticMarkup(
      <NewAnalysisScreen
        projectName="FitZone Redesign"
        clientName="Priya"
        inputSource="Email"
        requestText={EXAMPLE_REQUEST}
        isLoading={false}
        hasAnalysis={true}
        lastMode="rules_only"
        statusMessage={FALLBACK_ERROR_MESSAGES.AI_TIMEOUT}
        statusKind="error"
        canRetryAi={true}
        duplicatePromptOpen={true}
        onChangeProjectName={() => {}}
        onChangeClientName={() => {}}
        onChangeInputSource={() => {}}
        onChangeRequestText={() => {}}
        onCheckRequirements={() => {}}
        onForceReanalyse={() => {}}
        onRetryAi={() => {}}
        onTryExample={() => {}}
        onRequestClear={() => {}}
        onViewResults={() => {}}
      />
    );

    expect(fallbackHtml).toContain("79 / 20,000");
    expect(fallbackHtml).toContain("Rules-only check (AI unavailable)");
    expect(fallbackHtml).toContain(FALLBACK_ERROR_MESSAGES.AI_TIMEOUT);
    expect(fallbackHtml).toContain("Retry AI analysis");
    expect(fallbackHtml).toContain("This text is already analysed. Analyse again?");
    expect(fallbackHtml).toContain("Analyse again");
    expect(fallbackHtml).toContain("View current findings");
    expect(fallbackHtml).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });

  it("renders S-Progress with real StageList steps, zero percentages, Cancel, and Retry", () => {
    const loadingHtml = renderToStaticMarkup(
      <ProgressScreen
        phase="waiting_ai"
        isLoading={true}
        errorMessage={null}
        onCancel={() => {}}
        onRetry={() => {}}
        onBackToInput={() => {}}
      />
    );

    expect(loadingHtml).toContain("Sending your text");
    expect(loadingHtml).toContain("Waiting for AI extraction");
    expect(loadingHtml).toContain("Checking every quote against your original text");
    expect(loadingHtml).toContain("Building findings");
    expect(loadingHtml).toContain("Analysing...");
    expect(loadingHtml).toContain("Cancel");
    expect(loadingHtml).not.toContain("%");

    const cancelledHtml = renderToStaticMarkup(
      <ProgressScreen
        phase="waiting_ai"
        isLoading={false}
        errorMessage={CANCELLED_MESSAGE}
        onCancel={() => {}}
        onRetry={() => {}}
        onBackToInput={() => {}}
      />
    );

    expect(cancelledHtml).toContain(CANCELLED_MESSAGE);
    expect(cancelledHtml).toContain("Retry");
    expect(cancelledHtml).toContain("Return to request");
    expect(cancelledHtml).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });

  it("renders TextArea overflow counter, Field aria-describedby, and Select options", () => {
    const html = renderToStaticMarkup(
      <div>
        <TextArea
          label="Client message"
          value={"a".repeat(20001)}
          maxChars={20000}
          error="Maximum length exceeded."
          onChange={() => {}}
        />
        <Field
          id="field-project"
          label="Project name"
          required
          hint="Short project title"
          error="Enter a project name."
        >
          {({ inputId, describedBy, invalid }) => (
            <input
              id={inputId}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              value=""
              readOnly
            />
          )}
        </Field>
        <Select
          id="select-source"
          label="Source"
          value="Email"
          options={[
            { value: "WhatsApp", label: "WhatsApp" },
            { value: "Email", label: "Email" }
          ]}
          onChange={() => {}}
        />
      </div>
    );

    expect(html).toContain("20,001 / 20,000");
    expect(html).toContain("is-over-limit");
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="field-project-hint field-project-error"');
    expect(html).toContain("Maximum length exceeded.");
    expect(html).toContain("<select");
  });
});

describe("Stage D3: S4 Overview, S5 Requirements, S6 Evidence (plus 0, 1, and 200-item checks)", () => {
  it("never shows quotes for Missing items in ItemCard, RequirementsScreen, or EvidenceScreen", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const missingItems = res.items.filter((i) => i.label === "missing");
    expect(missingItems.length).toBeGreaterThan(0);

    const sampleMissing = missingItems[0]!;
    const missingCardHtml = renderToStaticMarkup(
      <ItemCard
        item={sampleMissing}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );
    expect(missingCardHtml).toContain("Missing");
    expect(missingCardHtml).toContain("Not mentioned in the request");
    expect(missingCardHtml).not.toContain("br-quote-block");
    expect(missingCardHtml).not.toContain("Quote:");

    const missingReqHtml = renderToStaticMarkup(
      <RequirementsScreen
        items={[sampleMissing]}
        originalText={res.originalText}
        texts={res.texts}
        history={[]}
        filter="missing"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: sampleMissing })}
        onReclassifySetByYou={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: sampleMissing })}
        onAddUserRequirement={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: sampleMissing })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(missingReqHtml).toContain("Not mentioned. No quote.");
    expect(missingReqHtml).not.toContain("br-quote-block");

    const missingEvidenceHtml = renderToStaticMarkup(
      <EvidenceScreen
        originalText={res.originalText}
        texts={res.texts}
        items={[sampleMissing]}
        selectedItemId={sampleMissing.id}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(missingEvidenceHtml).not.toContain("br-quote-block");
    expect(missingEvidenceHtml).toContain("Not mentioned. No quote.");
  });

  it("displays both quotes side by side for Contradictions across ItemCard, RequirementsScreen, and EvidenceScreen", () => {
    const res = analyse("Build a website with 5 pages. Actually we need 10 pages.");
    const contradiction = res.items.find((i) =>
      i.flags.some((f) => f.type === "contradiction")
    );
    expect(contradiction).toBeDefined();
    expect(contradiction!.spans.length).toBeGreaterThanOrEqual(2);

    const cardHtml = renderToStaticMarkup(
      <ItemCard
        item={contradiction!}
        originalText={res.originalText}
        texts={res.texts}
        isSelected={true}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );
    expect(cardHtml).toContain("Contradiction");
    expect(cardHtml).toContain("br-contradiction-pair");
    expect(cardHtml).toContain("Statement 1");
    expect(cardHtml).toContain("Statement 2");
    expect(cardHtml).toContain("5 pages");
    expect(cardHtml).toContain("10 pages");

    const reqHtml = renderToStaticMarkup(
      <RequirementsScreen
        items={res.items}
        originalText={res.originalText}
        texts={res.texts}
        history={[]}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: contradiction! })}
        onReclassifySetByYou={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: contradiction! })}
        onAddUserRequirement={() => ({ ok: true, items: res.items, questions: res.questions, history: [], changedItem: contradiction! })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(reqHtml).toContain("Statement 1");
    expect(reqHtml).toContain("Statement 2");
    expect(reqHtml).toContain("contradiction");

    const evHtml = renderToStaticMarkup(
      <EvidenceScreen
        originalText={res.originalText}
        texts={res.texts}
        items={res.items}
        selectedItemId={contradiction!.id}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(evHtml).toContain("Original message");
    expect(evHtml).toContain("Findings (");
    expect(evHtml).toContain("Statement 1");
    expect(evHtml).toContain("Statement 2");
  });

  it("renders QuoteBlock, ProvenanceChip, HighlightedText underline+icon tokens (no dangerouslySetInnerHTML), and OverviewScreen rejected AI count", () => {
    const quoteHtml = renderToStaticMarkup(
      <QuoteBlock label="Quote:" quote="contact form" meta="Quote found at characters 40 to 52" />
    );
    expect(quoteHtml).toContain("contact form");
    expect(quoteHtml).toContain("Quote found at characters 40 to 52");

    const provHtml = renderToStaticMarkup(<ProvenanceChip kind="ai" />);
    expect(provHtml).toContain("Found by AI, verified by rules");

    const res = analyse(EXAMPLE_REQUEST);
    const rejectedOverview = renderToStaticMarkup(
      <OverviewScreen
        mode="ai_assisted"
        confirmed={res.counts.confirmed}
        unclear={res.counts.unclear}
        missing={res.counts.missing}
        exclusionCount={1}
        contradictionCount={0}
        quotesFound={res.checks.quotesFound}
        quotesTotal={res.checks.quotesTotal}
        rejectedCandidates={2}
        notices={["AI returned zero valid candidates."]}
        items={res.items}
        onOpenRequirements={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(rejectedOverview).toContain(
      "2 AI suggestions were rejected because their quote was not found in your text"
    );
    expect(rejectedOverview).toContain("AI-assisted extraction, rule-checked evidence");
    expect(rejectedOverview).toContain("AI returned zero valid candidates.");
    expect(rejectedOverview).not.toMatch(/readiness|\bblocked\b|\bready\b/i);

    const confirmedItem = res.items.find((i) => i.label === "confirmed" && i.spans.length > 0)!;
    const span = confirmedItem.spans[0]!;
    const hlHtml = renderToStaticMarkup(
      <HighlightedText
        text={EXAMPLE_REQUEST}
        segments={[
          {
            start: span.start,
            end: span.end,
            itemId: confirmedItem.id,
            label: confirmedItem.label,
            title: confirmedItem.title
          }
        ]}
        selectedItemId={confirmedItem.id}
        onSelectItem={() => {}}
      />
    );
    expect(hlHtml).toContain('class="hl-span hl-confirmed is-selected"');
    expect(hlHtml).toContain(`data-highlight-item-id="${confirmedItem.id}"`);
    expect(hlHtml).toContain("<svg");
    expect(hlHtml).toContain("Confirmed");
    expect(hlHtml).toContain('aria-pressed="true"');
  });

  it("never mutates original client-derived items on wording edit or Set by you classification, records history, and restores exact prior state on Undo", () => {
    const base = analyse(EXAMPLE_REQUEST);
    const snapshotTexts = structuredClone(base.texts);
    const snapshotItems = structuredClone(base.items);
    const unclearTarget = base.items.find((item) => item.label === "unclear")!;
    expect(unclearTarget).toBeDefined();

    const noReasonRes = reclassifyItemSetByYou({
      items: base.items,
      history: [],
      requestText: base.originalText,
      sourceItemId: unclearTarget.id,
      nextLabel: "confirmed",
      nextIsExclusion: false,
      nextTitle: "Modern dark blue theme",
      reason: "   "
    });
    expect(noReasonRes.ok).toBe(false);

    const reclassRes = reclassifyItemSetByYou({
      items: base.items,
      history: [],
      requestText: base.originalText,
      sourceItemId: unclearTarget.id,
      nextLabel: "confirmed",
      nextIsExclusion: false,
      nextTitle: "Agreed dark teal palette",
      reason: "Confirmed verbally with client."
    });
    expect(reclassRes.ok).toBe(true);
    if (!reclassRes.ok) {
      return;
    }

    expect(reclassRes.changedItem.origin).toBe("user_edit");
    expect(reclassRes.changedItem.quote).toBeNull();
    expect(reclassRes.changedItem.label).toBe("confirmed");
    expect(reclassRes.items.find((i) => i.id === unclearTarget.id)).toEqual(unclearTarget);
    expect(reclassRes.history).toHaveLength(1);
    expect(reclassRes.history[0]!.kind).toBe("user_edit");
    expect(reclassRes.history[0]!.before).toBeNull();

    const confirmedTarget = reclassRes.items.find(
      (i) => i.label === "confirmed" && i.origin === "client_request"
    )!;
    const editRes = editItemWordingNonDestructive({
      items: reclassRes.items,
      history: reclassRes.history,
      requestText: base.originalText,
      targetItemId: confirmedTarget.id,
      nextTitle: "Responsive business website",
      nextNote: "Clarified naming"
    });
    expect(editRes.ok).toBe(true);
    if (!editRes.ok) {
      return;
    }
    expect(editRes.items.find((i) => i.id === confirmedTarget.id)).toEqual(confirmedTarget);
    expect(editRes.changedItem.origin).toBe("user_edit");
    expect(editRes.changedItem.quote).toBeNull();
    expect(editRes.history).toHaveLength(2);

    const addRes = addUserDefinedRequirement({
      items: editRes.items,
      history: editRes.history,
      requestText: base.originalText,
      decision: "FEATURES",
      label: "confirmed",
      isExclusion: false,
      title: "Cookie notice footer",
      note: "Added during review"
    });
    expect(addRes.ok).toBe(true);
    if (!addRes.ok) {
      return;
    }
    expect(addRes.changedItem.origin).toBe("user_edit");
    expect(addRes.changedItem.quote).toBeNull();
    expect(addRes.history).toHaveLength(3);

    const emptyFlag = toggleItemDismissWithHistory({
      items: addRes.items,
      history: addRes.history,
      requestText: base.originalText,
      itemId: confirmedTarget.id,
      dismissed: true,
      userNote: " ",
      requireNote: true
    });
    expect(emptyFlag.ok).toBe(false);

    const flagged = toggleItemDismissWithHistory({
      items: addRes.items,
      history: addRes.history,
      requestText: base.originalText,
      itemId: confirmedTarget.id,
      dismissed: true,
      userNote: "Covered under duplicate deliverable.",
      requireNote: true
    });
    expect(flagged.ok).toBe(true);
    if (!flagged.ok) {
      return;
    }
    expect(flagged.history).toHaveLength(4);
    expect(flagged.changedItem.dismissed).toBe(true);

    const undo4 = undoLastHistoryEntry(base.texts, flagged.items, flagged.history);
    expect(undo4.undone).toBe(true);
    expect(undo4.items.find((i) => i.id === confirmedTarget.id)?.dismissed).toBe(false);

    const undo3 = undoLastHistoryEntry(base.texts, undo4.items, undo4.history);
    const undo2 = undoLastHistoryEntry(base.texts, undo3.items, undo3.history);
    const undo1 = undoLastHistoryEntry(base.texts, undo2.items, undo2.history);
    expect(undo1.history).toHaveLength(0);
    expect(undo1.items).toEqual(snapshotItems);
    expect(base.texts).toEqual(snapshotTexts);
  });

  it("renders S6 EvidenceScreen desktop two-region + mobile Original/Findings tabs, offsets, and Flag as wrong", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const firstWithSpan = res.items.find((i) => i.spans.length > 0)!;

    const html = renderToStaticMarkup(
      <EvidenceScreen
        originalText={res.originalText}
        texts={res.texts}
        items={res.items}
        selectedItemId={firstWithSpan.id}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    expect(html).toContain("br-evidence-two-col");
    expect(html).toContain("br-evidence-mobile-tabs");
    expect(html).toContain("Original");
    expect(html).toContain(`Findings (${res.items.length})`);
    expect(html).toContain("Search original...");
    expect(html).toContain("Quote found at characters");
    expect(html).toContain("Focus span");
    expect(html).toContain("Flag as wrong");
    expect(html).not.toMatch(/readiness|\bblocked\b|\bready\b/i);

    const emptyHtml = renderToStaticMarkup(
      <EvidenceScreen
        originalText=""
        texts={[]}
        items={[]}
        selectedItemId={null}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(emptyHtml).toContain("No source text yet");
    expect(emptyHtml).toContain("Nothing here yet. Paste a client message to start.");
  });

  it("renders S5 RequirementsScreen label Tabs, Set by you badges, Change log, and Undo", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const addRes = addUserDefinedRequirement({
      items: res.items,
      history: [],
      requestText: res.originalText,
      decision: "FEATURES",
      label: "confirmed",
      isExclusion: false,
      title: "Cookie notice banner",
      note: "Agreed on call"
    });
    expect(addRes.ok).toBe(true);
    if (!addRes.ok) {
      return;
    }

    const html = renderToStaticMarkup(
      <RequirementsScreen
        items={addRes.items}
        originalText={res.originalText}
        texts={res.texts}
        history={addRes.history}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => addRes}
        onReclassifySetByYou={() => addRes}
        onAddUserRequirement={() => addRes}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    expect(html).toContain("All");
    expect(html).toContain("Confirmed");
    expect(html).toContain("Unclear");
    expect(html).toContain("Missing");
    expect(html).toContain("Add requirement");
    expect(html).toContain("Edit");
    expect(html).toContain("Set by you");
    expect(html).toContain("Cookie notice banner");
    expect(html).toContain("Change log (1)");
    expect(html).toContain("#1");
    expect(html).toContain("User edit");
    expect(html).toContain("Undo (1)");
    expect(html).not.toMatch(/readiness|\bblocked\b|\bready\b/i);

    const tableHtml = renderToStaticMarkup(
      <Table
        caption="Sample columns"
        columns={[{ key: "a", label: "Decision" }]}
        rows={[{ id: "1", text: "Website" }]}
        getRowKey={(r) => r.id}
        renderCells={(r) => [r.text]}
      />
    );
    expect(tableHtml).toContain("Swipe table horizontally to see all columns");
    expect(tableHtml).toContain('scope="col"');
  });

  it("handles 0, 1, and 200 items cleanly across S4 Overview, S5 Requirements, and S6 Evidence", () => {
    const sample = analyse(EXAMPLE_REQUEST);
    const seedConfirmed = sample.items.find((i) => i.label === "confirmed")!;
    const seedUnclear = sample.items.find((i) => i.label === "unclear")!;

    // 0 items
    const ov0 = renderToStaticMarkup(
      <OverviewScreen
        mode="rules_only"
        confirmed={0}
        unclear={0}
        missing={0}
        exclusionCount={0}
        contradictionCount={0}
        quotesFound={0}
        quotesTotal={0}
        rejectedCandidates={0}
        items={[]}
        onOpenRequirements={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ov0).toContain("Nothing here yet. Paste a client message to start.");

    const req0 = renderToStaticMarkup(
      <RequirementsScreen
        items={[]}
        originalText=""
        texts={sample.texts}
        history={[]}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: [], questions: [], history: [], changedItem: seedConfirmed })}
        onReclassifySetByYou={() => ({ ok: true, items: [], questions: [], history: [], changedItem: seedConfirmed })}
        onAddUserRequirement={() => ({ ok: true, items: [], questions: [], history: [], changedItem: seedConfirmed })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(req0).toContain("Nothing here yet. Paste a client message to start.");

    const ev0 = renderToStaticMarkup(
      <EvidenceScreen
        originalText={sample.originalText}
        texts={sample.texts}
        items={[]}
        selectedItemId={null}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ev0).toContain("Findings (0)");
    expect(ev0).toContain("No findings extracted yet");

    // 1 item
    const ov1 = renderToStaticMarkup(
      <OverviewScreen
        mode="rules_only"
        confirmed={1}
        unclear={0}
        missing={0}
        exclusionCount={0}
        contradictionCount={0}
        quotesFound={1}
        quotesTotal={1}
        rejectedCandidates={0}
        items={[seedConfirmed]}
        onOpenRequirements={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ov1).toContain(seedConfirmed.title);

    const req1 = renderToStaticMarkup(
      <RequirementsScreen
        items={[seedConfirmed]}
        originalText={sample.originalText}
        texts={sample.texts}
        history={[]}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: [seedConfirmed], questions: [], history: [], changedItem: seedConfirmed })}
        onReclassifySetByYou={() => ({ ok: true, items: [seedConfirmed], questions: [], history: [], changedItem: seedConfirmed })}
        onAddUserRequirement={() => ({ ok: true, items: [seedConfirmed], questions: [], history: [], changedItem: seedConfirmed })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(req1).toContain(seedConfirmed.title);

    const ev1 = renderToStaticMarkup(
      <EvidenceScreen
        originalText={sample.originalText}
        texts={sample.texts}
        items={[seedConfirmed]}
        selectedItemId={seedConfirmed.id}
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ev1).toContain("Findings (1)");

    // 200 items
    const twoHundredItems = Array.from({ length: 200 }, (_, idx) => {
      const baseItem = idx % 2 === 0 ? seedConfirmed : seedUnclear;
      return {
        ...baseItem,
        id: `bulk-${idx + 1}`,
        title: `Requirement item ${idx + 1}`
      };
    });

    const ov200 = renderToStaticMarkup(
      <OverviewScreen
        mode="rules_only"
        confirmed={100}
        unclear={100}
        missing={0}
        exclusionCount={0}
        contradictionCount={0}
        quotesFound={200}
        quotesTotal={200}
        rejectedCandidates={0}
        items={twoHundredItems}
        onOpenRequirements={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ov200).toContain("100");
    // Overview caps preview lists cleanly at 5 items per side instead of rendering 200 rows.
    expect(ov200).not.toContain("Requirement item 200");

    const req200 = renderToStaticMarkup(
      <RequirementsScreen
        items={twoHundredItems}
        originalText={sample.originalText}
        texts={sample.texts}
        history={[]}
        filter="all"
        onChangeFilter={() => {}}
        onInspectEvidence={() => {}}
        onEditWording={() => ({ ok: true, items: twoHundredItems, questions: [], history: [], changedItem: twoHundredItems[0]! })}
        onReclassifySetByYou={() => ({ ok: true, items: twoHundredItems, questions: [], history: [], changedItem: twoHundredItems[0]! })}
        onAddUserRequirement={() => ({ ok: true, items: twoHundredItems, questions: [], history: [], changedItem: twoHundredItems[0]! })}
        onDismissItem={() => {}}
        onRestoreItem={() => {}}
        onUndoLast={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(req200).toContain("Requirement item 1");
    expect(req200).toContain("Requirement item 200");

    const ev200 = renderToStaticMarkup(
      <EvidenceScreen
        originalText={sample.originalText}
        texts={sample.texts}
        items={twoHundredItems}
        selectedItemId="bulk-200"
        onSelectItem={() => {}}
        onFlagAsWrong={() => ({ ok: true })}
        onRestoreItem={() => {}}
        onOpenRequirements={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(ev200).toContain("Findings (200)");
    expect(ev200).toContain("Requirement item 200");
  });
});

describe("Stage U5: Brief, Deliverables checklist, Questions generator, and non-drag reordering", () => {
  it("renders BriefScreen with To be confirmed for unresolved fields, zero Unclear values in brief fields, Up/Down reorder, Preview, Reset, and Custom section", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const doc = buildBriefDocument(res);
    const sections = buildBriefSectionsFromDoc(doc);

    // Every unresolved decision field must be strictly "To be confirmed" (never Unclear wording like "modern" or "quickly").
    const styleField = sections.find((s) => s.id === "field:visualStyle");
    const deadlineField = sections.find((s) => s.id === "field:launchDate");
    const budgetField = sections.find((s) => s.id === "field:budget");
    expect(styleField?.generatedValue).toBe("To be confirmed");
    expect(deadlineField?.generatedValue).toBe("To be confirmed");
    expect(budgetField?.generatedValue).toBe("To be confirmed");

    // Reordering works cleanly without drag-and-drop and leaves source array untouched.
    const reordered = moveListItem(sections, 0, 1);
    expect(reordered[0].id).toBe(sections[1].id);
    expect(reordered[1].id).toBe(sections[0].id);

    // Syncing preserves user edits + custom sections when briefDoc refreshes.
    const edited = reordered.map((s) =>
      s.id === "field:budget" ? { ...s, customValue: "$2500 fixed" } : s
    );
    const withCustom = [
      ...edited,
      {
        id: "custom:1",
        label: "Browser targets",
        generatedValue: "Latest Chrome and Safari",
        customValue: "Latest Chrome and Safari",
        confirmed: true,
        isCustom: true,
        provenance: "user_edit" as const
      }
    ];
    const synced = syncBriefSections(doc, withCustom);
    expect(synced.find((s) => s.id === "field:budget")?.customValue).toBe("$2500 fixed");
    expect(synced.find((s) => s.id === "custom:1")?.label).toBe("Browser targets");

    const compiled = compileSectionsToBriefText(doc, withCustom);
    expect(compiled).toContain("Browser targets:");
    expect(compiled).toContain("To be confirmed");

    const html = renderToStaticMarkup(
      <BriefScreen
        briefDoc={doc}
        sections={withCustom}
        onChangeSections={() => {}}
        onResetAllSections={() => {}}
        onAnnounce={() => {}}
      />
    );
    expect(html).toContain("Working draft brief");
    expect(html).toContain("To be confirmed");
    expect(html).toContain("Edit");
    expect(html).toContain("Preview");
    expect(html).toContain("Add custom section");
    expect(html).toContain("Reset section");
    expect(html).toContain("Reset to generated");
    expect(html).toContain("Remove section");
    expect(html).toContain("Move Project up");
    expect(html).toContain("Move Project down");
    expect(html).toContain("Copy section");
    expect(html).toContain("Copy whole brief");
    expect(html).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });

  it("renders DeliverablesScreen with N of M ticked, custom additions Set by you, View evidence, and zero checkboxes on Exclusions", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const checklist = buildChecklist(res);
    checklist.items[0].checked = true;

    const html = renderToStaticMarkup(
      <DeliverablesScreen
        checklist={checklist}
        customItems={[{ id: "CD-1", text: "Privacy policy page", checked: false }]}
        onToggleRow={() => {}}
        onUpdateRowText={() => {}}
        onAddCustomDeliverable={() => {}}
        onToggleCustomDeliverable={() => {}}
        onDeleteCustomDeliverable={() => {}}
        onViewEvidence={() => {}}
      />
    );

    expect(html).toContain(`1 of ${checklist.items.length + 1} ticked`);
    expect(html).not.toContain("%");
    expect(html).toContain("Core deliverables");
    expect(html).toContain("Confirmed features");
    expect(html).toContain("Custom deliverables (Set by you)");
    expect(html).toContain("Privacy policy page");
    expect(html).toContain("Delete custom deliverable Privacy policy page");
    expect(html).toContain("View evidence");
    expect(html).toContain("Not included (no checkbox)");
    expect(html).toContain("Exclusion");
    expect(html).toContain("To be confirmed");

    // Extract the "Not included" region and ensure it contains zero checkbox inputs.
    const notIncludedStart = html.indexOf('aria-label="Excluded items (not included)"');
    const toBeConfirmedStart = html.indexOf('aria-label="Unresolved decisions to confirm"');
    const notIncludedSlice = html.slice(notIncludedStart, toBeConfirmedStart);
    expect(notIncludedSlice).not.toContain('type="checkbox"');
    expect(html).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });

  it("renders QuestionsScreen with custom add, delete, reorder buttons, Copy one/all, and template-only message generator", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const qHtml = renderToStaticMarkup(
      <QuestionsScreen
        greeting="Hello,"
        questions={[
          ...res.questions.slice(0, 2),
          {
            id: "CQ1",
            decision: "FEATURES",
            itemId: null,
            text: "Which analytics provider should be used?",
            priority: 3,
            riskLevel: null,
            riskReasons: [],
            isCustom: true,
            origin: "user_edit",
            includedInMessage: true
          }
        ]}
        items={res.items}
        onChangeGreeting={() => {}}
        onChangeQuestion={() => {}}
        onAddCustomQuestion={() => {}}
        onDeleteQuestion={() => {}}
        onReorderQuestions={() => {}}
        onToggleIncludeInMessage={() => {}}
        onJumpToItem={() => {}}
        onOverrideRisk={() => {}}
        onOpenReplyBox={() => {}}
      />
    );

    expect(qHtml).toContain("Add custom question (3/7)");
    expect(qHtml).toContain("Move Q1 up");
    expect(qHtml).toContain("Move Q1 down");
    expect(qHtml).toContain("Linked item");
    expect(qHtml).toContain("Copy one");
    expect(qHtml).toContain("Copy all");
    expect(qHtml).toContain("Delete question Q1");
    expect(qHtml).toContain("Plain-text message generator");
    expect(qHtml).toContain("Include in message");
    expect(qHtml).toContain("Set by you");

    const msg = generatePlainQuestionsMessage("Hello,", [
      { ...res.questions[0], includedInMessage: false },
      { ...res.questions[1], includedInMessage: true }
    ]);
    expect(msg).not.toContain(res.questions[0].text);
    expect(msg).toContain(`1. ${res.questions[1].text}`);
    expect(qHtml).not.toMatch(/readiness|\bblocked\b|\bready\b/i);
  });
});

describe("Stage U6: Improvement screens (Guess-Risk, S-Reply, S-NewMessage) acceptance", () => {
  it("renders SVG icon + text on RiskBadge, S-Reply provenance, and S-NewMessage finding kinds cleanly in rules-only mode", () => {
    const highBadge = renderToStaticMarkup(<RiskBadge level="high" setByUser />);
    expect(highBadge).toContain("<svg");
    expect(highBadge).toContain("High risk");
    expect(highBadge).toContain("Set by you");

    const base = analyse("Build a website with a contact form. Launch on 20 July.");
    const replyRes = analyseReply(base.texts, base.items, "Launch on 10 August instead.", [
      { questionId: "Q1", decision: "DEADLINE" }
    ]);

    const replyHtml = renderToStaticMarkup(
      <ReplyScreen
        openQuestions={base.questions}
        selectedQuestionIds={["Q1"]}
        replyText="Launch on 10 August instead."
        replySourceText="Launch on 10 August instead."
        replyMode="rules_only"
        replyChecks={replyRes.checks}
        historyCount={0}
        isLoading={false}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        proposals={replyRes.proposals}
        noAnswerNotes={replyRes.noAnswerNotes}
        conflictsByProposalId={replyRes.conflictsByProposalId}
        onToggleQuestion={() => {}}
        onChangeReplyText={() => {}}
        onAnalyseReply={() => {}}
        onCancelReply={() => {}}
        onRetryReplyAi={() => {}}
        onClearReply={() => {}}
        onClose={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );
    expect(replyHtml).toContain("<svg");
    expect(replyHtml).toContain("Rules-only analysis");
    expect(replyHtml).toContain("Client reply (highlighted)");
    expect(replyHtml).toContain("From client reply");
    expect(replyHtml).toContain("10 August");
    // Conflicting proposal requires explicit second confirmation checkbox checked before accept.
    expect(replyHtml).toContain('disabled=""');
    expect(replyHtml).not.toMatch(/scope\s*creep|\breadiness\b|\bblocked\b|\bready\b/i);

    const followUp = analyseFollowupMessage(
      base.texts,
      base.items,
      "Change contact form to booking system. Add online payments. Maybe a blog."
    );
    const acceptRes = acceptChangeFinding({
      texts: followUp.texts,
      items: base.items,
      findings: followUp.findings,
      history: [],
      findingId: followUp.findings[0].id
    });
    expect(acceptRes.ok).toBe(true);

    const msgHtml = renderToStaticMarkup(
      <NewMessageScreen
        currentBaselineCount={3}
        messageText="Change contact form to booking system. Add online payments. Maybe a blog."
        messageSourceText="Change contact form to booking system. Add online payments. Maybe a blog."
        mode="rules_only"
        checks={followUp.checks}
        baselineSnapshot={followUp.baselineSnapshot}
        findings={acceptRes.ok ? acceptRes.findings : followUp.findings}
        historyCount={1}
        isLoading={false}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        onChangeMessageText={() => {}}
        onRunChangeCheck={() => {}}
        onCancelChangeCheck={() => {}}
        onRetryChangeAi={() => {}}
        onClearMessage={() => {}}
        onAcceptFinding={() => {}}
        onDismissFinding={() => {}}
        onUndoLastAccepted={() => {}}
      />
    );
    expect(msgHtml).toContain("<svg");
    expect(msgHtml).toContain("Rules-only analysis");
    expect(msgHtml).toContain("Changed after baseline");
    expect(msgHtml).toContain("From client message");
    expect(msgHtml).toContain("Modifies");
    expect(msgHtml).toContain("Undo last accepted change (1)");
    expect(msgHtml).not.toMatch(
      /scope\s*creep|extra\s*work|\bcost\b|\bprice\b|\bpricing\b|\btime\b|\breadiness\b|\bblocked\b|\bready\b/i
    );
  });
});

describe("Stage U7: Final review, Export, Privacy, Help acceptance", () => {
  it("renders S-Final with neutral count summary, five tabs, provenance audit, and zero readiness or complete wording", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const briefDoc = buildBriefDocument(res);
    const sections = buildBriefSectionsFromDoc(briefDoc);
    const checklist = buildChecklist(res);

    const finalHtml = renderToStaticMarkup(
      <FinalReviewScreen
        briefDoc={briefDoc}
        briefSections={sections}
        checklist={checklist}
        customDeliverables={[]}
        greeting="Hi,"
        questions={res.questions}
        answeredRecords={[]}
        result={res}
        history={[]}
        onReturnToEditing={() => {}}
        onJumpTab={() => {}}
        onInspectItem={() => {}}
      />
    );

    expect(finalHtml).toContain("Final review");
    expect(finalHtml).toContain(
      `${res.counts.confirmed} confirmed, ${res.counts.unclear} unclear, ${res.counts.missing} missing.`
    );
    expect(finalHtml).toContain("Return to editing");
    expect(finalHtml).toContain("To be confirmed");
    expect(finalHtml).toContain("Brief");
    expect(finalHtml).toContain("Deliverables");
    expect(finalHtml).toContain("Questions");
    expect(finalHtml).toContain("Evidence summary");
    expect(finalHtml).toContain("Unresolved");
    expect(finalHtml).not.toMatch(
      /readiness|\bblocked\b|\bready\b|\bcomplete\b|good to go|\d+%/i
    );
  });

  it("renders S-Export with plain memory notice, copy/download/print controls, and printable To be confirmed brief", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const briefDoc = buildBriefDocument(res);
    const sections = buildBriefSectionsFromDoc(briefDoc);
    const briefText = compileSectionsToBriefText(briefDoc, sections);
    const checklistText = "Deliverables checklist text";
    const questionsText = generatePlainQuestionsMessage("Hi,", res.questions);
    const packText = [briefText, checklistText, questionsText].join("\n\n---\n\n");

    const exportHtml = renderToStaticMarkup(
      <ExportScreen
        projectLabel="FitZone Studio"
        clientName="Priya"
        inputSource="email"
        briefDoc={briefDoc}
        briefSections={sections}
        briefText={briefText}
        checklistText={checklistText}
        questionsText={questionsText}
        completePackText={packText}
        onAnnounce={() => {}}
        onReturnToEditing={() => {}}
      />
    );

    expect(exportHtml).toContain("Not saved automatically");
    expect(exportHtml).toContain(
      "Refreshing clears this session. Download or copy what you need before you close this page."
    );
    expect(exportHtml).toContain("Copy brief");
    expect(exportHtml).toContain("Copy checklist");
    expect(exportHtml).toContain("Copy questions");
    expect(exportHtml).toContain("Copy complete pack");
    expect(exportHtml).toContain("Download as text file");
    expect(exportHtml).toContain("Print / Save as PDF");
    expect(exportHtml).toContain("br-print-brief");
    expect(exportHtml).toContain("To be confirmed");
    expect(exportHtml).toContain("FitZone Studio");
    expect(exportHtml).not.toMatch(/readiness|\bblocked\b|\bready\b|\d+%/i);
  });

  it("renders S-Privacy and S-Help accurately without invented model names, URLs, or claims", () => {
    const privacyHtml = renderToStaticMarkup(
      <PrivacyScreen backLabel="Back to analysis" onBack={() => {}} />
    );
    expect(privacyHtml).toContain("To use AI-assisted extraction and conversation");
    expect(privacyHtml).toContain("POST /api/extract");
    expect(privacyHtml).toContain("POST /api/chat");
    expect(privacyHtml).toContain("Save session file");
    expect(privacyHtml).toContain("Signed-in accounts (SQLite on BriefReady server)");
    expect(privacyHtml).toContain("Delete account");
    expect(privacyHtml).toContain("[TEAM TO CONFIRM]");
    expect(privacyHtml).toContain("API key on server only");
    expect(privacyHtml).toContain("Zero browser storage");
    expect(privacyHtml).toContain("Back to analysis");
    expect(privacyHtml).not.toMatch(/https?:\/\/|gemini-\d|report a problem/i);
    expect(privacyHtml).not.toMatch(/AI-powered|predicts|detects scope creep/i);

    const helpHtml = renderToStaticMarkup(
      <HelpScreen backLabel="Back to analysis" onBack={() => {}} />
    );
    expect(helpHtml).toContain("1. What BriefReady does");
    expect(helpHtml).toContain("2. How to paste a message");
    expect(helpHtml).toContain("3. Meaning of labels");
    expect(helpHtml).toContain("4. How evidence and quote check work");
    expect(helpHtml).toContain("5. What risk levels mean");
    expect(helpHtml).toContain("6. How replies and new messages work");
    expect(helpHtml).toContain("7. Editing the brief, deliverables, and Export");
    expect(helpHtml).toContain("8. Known limitations");
    expect(helpHtml).toContain(GUESS_RISK_HELP_TEXT);
    expect(helpHtml).not.toMatch(
      /https?:\/\/|AI-powered|predicts|detects scope creep|readiness|\bblocked\b|\bready\b/i
    );
  });
});

describe("Stage U8: Accessibility, responsiveness, heading order, and 20,000-char highlight performance", () => {
  it("provides skip-link target tabIndex=-1 on main, landmarks, and single h1 in App landing and AppShell", () => {
    const appHtml = renderToStaticMarkup(<App />);
    expect(appHtml).toContain('href="#main-content"');
    expect(appHtml).toContain('id="main-content" class="br-landing-main" tabindex="-1"');
    expect(appHtml).toContain("<header");
    expect(appHtml).toContain("<nav");
    expect(appHtml).toContain("<footer");
    const h1Matches = appHtml.match(/<h1\b/g) ?? [];
    expect(h1Matches.length).toBe(1);

    const shellHtml = renderToStaticMarkup(
      <AppShell
        projectLabel="Untitled project"
        screenLabel="Overview"
        sidebarGroups={[{ id: "g1", label: "Session", items: [{ id: "overview", label: "Overview", icon: "fileText" }] }]}
        activeSidebarId="overview"
        onSelectSidebar={() => {}}
        historyCount={0}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        onBackToStart={() => {}}
        liveAnnouncement=""
      >
        <p>Workspace body</p>
      </AppShell>
    );
    expect(shellHtml).toContain('href="#main-content"');
    expect(shellHtml).toContain('id="main-content" class="br-main" tabindex="-1"');
    expect(shellHtml).toContain("<aside");
    expect(shellHtml).toContain("<header");
    expect(shellHtml).toContain("<nav");
  });

  it("maintains sequential heading hierarchy in ItemCard and ReplyScreen without skipping levels", () => {
    const res = analyse("Build a website.");
    const missingItem = res.items.find((i) => i.label === "missing")!;
    const cardHtml = renderToStaticMarkup(
      <ItemCard
        item={missingItem}
        isSelected={false}
        onSelect={() => {}}
        onUpdate={() => {}}
        onDismiss={() => {}}
        onOverrideRisk={() => {}}
      />
    );
    expect(cardHtml).toContain('<h3 class="item-title">');

    const base = analyse("Build a website with a contact form. Launch on 20 July.");
    const replyRes = analyseReply(base.texts, base.items, "Launch on 10 August instead.", [
      { questionId: "Q1", decision: "DEADLINE" }
    ]);
    const replyHtml = renderToStaticMarkup(
      <ReplyScreen
        openQuestions={base.questions}
        selectedQuestionIds={["Q1"]}
        replyText="Launch on 10 August instead."
        replySourceText="Launch on 10 August instead."
        replyMode="rules_only"
        replyChecks={replyRes.checks}
        historyCount={0}
        isLoading={false}
        canRetryAi={false}
        statusMessage={null}
        statusKind={null}
        proposals={replyRes.proposals}
        noAnswerNotes={replyRes.noAnswerNotes}
        conflictsByProposalId={replyRes.conflictsByProposalId}
        onToggleQuestion={() => {}}
        onChangeReplyText={() => {}}
        onAnalyseReply={() => {}}
        onCancelReply={() => {}}
        onRetryReplyAi={() => {}}
        onClearReply={() => {}}
        onClose={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
      />
    );
    expect(replyHtml).toContain('<h3 class="br-evidence-subheading">Question</h3>');
    expect(replyHtml).toContain('<h3 class="br-evidence-subheading">Proposed item</h3>');
    expect(replyHtml).toContain('<h4 class="item-title">');
  });

  it("renders memoized HighlightedText smoothly for 20,000 characters without mutation", () => {
    const chunk = "Build a responsive website with contact form. ";
    const longText = chunk.repeat(Math.ceil(20000 / chunk.length)).slice(0, 20000);
    const start = performance.now();
    const html = renderToStaticMarkup(
      <HighlightedText
        text={longText}
        segments={[
          {
            start: 8,
            end: 26,
            itemId: "i-1",
            label: "confirmed",
            title: "Website"
          }
        ]}
        selectedItemId="i-1"
        onSelectItem={() => {}}
      />
    );
    const elapsedMs = performance.now() - start;
    expect(html).toContain("responsive website");
    expect(elapsedMs).toBeLessThan(250);
  });
});

describe("UI BRIEF v5.1 Level 2: Landing Page, AI Conversation, Proposals & Session File UI", () => {
  it("renders ConversationScreen empty state with suggested prompts, context disclosure, include-brief toggle, and plain-text XSS safety", () => {
    const base = analyse(EXAMPLE_REQUEST);

    const emptyHtml = renderToStaticMarkup(
      <ConversationScreen
        originalText={base.originalText}
        items={base.items}
        selectedItemId={null}
        messages={[]}
        proposals={[]}
        proposalsByMessageId={{}}
        composerText=""
        includeBrief={false}
        isLoading={false}
        statusMessage={null}
        lastFailedPrompt={null}
        discardedProposalNotice={null}
        historyCount={0}
        onSelectItemFromSource={() => {}}
        onChangeComposerText={() => {}}
        onToggleIncludeBrief={() => {}}
        onSendMessage={() => {}}
        onStopGenerating={() => {}}
        onRetryFailedMessage={() => {}}
        onClearConversation={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
        onUndoLastAccepted={() => {}}
        onInspectItem={() => {}}
      />
    );

    expect(emptyHtml).toContain('role="log"');
    expect(emptyHtml).toContain('aria-live="polite"');
    expect(emptyHtml).toContain("Not saved. Refreshing clears this conversation.");
    expect(emptyHtml).toContain(
      "The assistant can see: your request text, the findings on screen, and this conversation."
    );
    expect(emptyHtml).toContain("Include the brief");
    expect(emptyHtml).toContain("0 / 2,000");
    for (const prompt of SUGGESTED_CHAT_PROMPTS) {
      expect(emptyHtml).toContain(prompt);
    }

    // Over 20 turns triggers truncation notice, literal script-tag escaping, ProposalCard, Stop generating, Retry.
    const twentyOneMessages = Array.from({ length: 21 }, (_, idx) => ({
      id: `m-${idx}`,
      role: idx % 2 === 0 ? ("user" as const) : ("assistant" as const),
      text:
        idx === 1
          ? '<script>alert("xss")</script> Clarify launch timing.'
          : `Message ${idx}`,
      seq: idx + 1
    }));

    const sampleProposal: Proposal = {
      id: "p-ui-1",
      kind: "add_question",
      decision: "DEADLINE",
      content: "What launch date are you aiming for?",
      reason: "Launch timing has no date.",
      relatedItemId: null,
      quote: null,
      status: "pending"
    };

    const populatedHtml = renderToStaticMarkup(
      <ConversationScreen
        originalText={base.originalText}
        items={base.items}
        selectedItemId={null}
        messages={twentyOneMessages}
        proposals={[sampleProposal]}
        proposalsByMessageId={{ "m-1": ["p-ui-1"] }}
        composerText="Next check"
        includeBrief={false}
        isLoading={true}
        statusMessage={CHAT_AI_UNAVAILABLE_MESSAGE}
        lastFailedPrompt="Review my brief"
        discardedProposalNotice="1 suggested quote was not found in your text and was discarded"
        historyCount={1}
        onSelectItemFromSource={() => {}}
        onChangeComposerText={() => {}}
        onToggleIncludeBrief={() => {}}
        onSendMessage={() => {}}
        onStopGenerating={() => {}}
        onRetryFailedMessage={() => {}}
        onClearConversation={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
        onUndoLastAccepted={() => {}}
        onInspectItem={() => {}}
      />
    );

    expect(populatedHtml).toContain(
      "Older messages are not included in the assistant&#x27;s context."
    );
    expect(populatedHtml).toContain("AI suggestion. Not confirmed by the client.");
    expect(populatedHtml).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(populatedHtml).not.toContain("<script>");
    expect(populatedHtml).toContain("Thinking...");
    expect(populatedHtml).toContain("Stop generating");
    expect(populatedHtml).toContain(CHAT_AI_UNAVAILABLE_MESSAGE);
    expect(populatedHtml).toContain(CHAT_NEEDS_AI_MESSAGE);
    expect(populatedHtml).toContain(
      "1 suggested quote was not found in your text and was discarded"
    );
    expect(populatedHtml).toContain("Add clarification question");
    expect(populatedHtml).toContain("Accept");
    expect(populatedHtml).toContain("Reject");
    expect(populatedHtml).toContain("Edit before accepting");

    const proposalCardHtml = renderToStaticMarkup(
      <ProposalCard
        proposal={{
          ...sampleProposal,
          content: '<img src=x onerror=alert(1)> Launch timing clarification'
        }}
        onAccept={() => {}}
        onReject={() => {}}
        onEdit={() => {}}
      />
    );
    expect(proposalCardHtml).toContain("AI suggestion");
    expect(proposalCardHtml).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(proposalCardHtml).not.toContain("<img");

    // Validation & stopped banners keep message clean without misleading AI-unavailable copy; AI error preserves user message.
    const validationBannerHtml = renderToStaticMarkup(
      <ConversationScreen
        originalText={base.originalText}
        items={base.items}
        selectedItemId={null}
        messages={[{ id: "u-1", role: "user", text: "Keep this question", seq: 1 }]}
        proposals={[]}
        proposalsByMessageId={{}}
        composerText=""
        includeBrief={false}
        isLoading={false}
        statusMessage="Message is empty."
        lastFailedPrompt={null}
        discardedProposalNotice={null}
        historyCount={0}
        onSelectItemFromSource={() => {}}
        onChangeComposerText={() => {}}
        onToggleIncludeBrief={() => {}}
        onSendMessage={() => {}}
        onStopGenerating={() => {}}
        onRetryFailedMessage={() => {}}
        onClearConversation={() => {}}
        onAcceptProposal={() => {}}
        onRejectProposal={() => {}}
        onEditProposal={() => {}}
        onUndoLastAccepted={() => {}}
        onInspectItem={() => {}}
      />
    );
    expect(validationBannerHtml).toContain("Keep this question");
    expect(validationBannerHtml).toContain("Message is empty.");
    expect(validationBannerHtml).not.toContain(CHAT_NEEDS_AI_MESSAGE);
    expect(validationBannerHtml).toContain("Conversation");
    expect(validationBannerHtml).toContain("Original message");
    expect(validationBannerHtml).toContain("Summary");
  });

  it("renders Level 2 SessionFileControl warning, Save session file, and Open session file without fake storage", () => {
    const html = renderToStaticMarkup(
      <SessionFileControl
        onSaveSessionFile={() => {}}
        onOpenSessionFile={() => {}}
        openError="Session file version is unsupported or missing."
      />
    ).replace(/&#x27;/g, "'");

    expect(html).toContain("This file contains your client's text. Store it safely.");
    expect(html).toContain("Save session file");
    expect(html).toContain("Open session file");
    expect(html).toContain("Session file version is unsupported or missing.");

    const base = analyse(EXAMPLE_REQUEST);
    const briefDoc = buildBriefDocument(base);
    const sections = buildBriefSectionsFromDoc(briefDoc);
    const exportWithSession = renderToStaticMarkup(
      <ExportScreen
        projectLabel="Test"
        clientName=""
        inputSource=""
        briefDoc={briefDoc}
        briefSections={sections}
        briefText="Brief"
        checklistText="Checklist"
        questionsText="Questions"
        completePackText="Pack"
        onAnnounce={() => {}}
        onReturnToEditing={() => {}}
        onSaveSessionFile={() => "{}"}
        onOpenSessionFile={() => {}}
        sessionFileError={null}
      />
    ).replace(/&#x27;/g, "'");
    expect(exportWithSession).toContain("Session file (local JSON)");
    expect(exportWithSession).toContain("Save session file");
    expect(exportWithSession).toContain("Open session file");
    expect(exportWithSession).toContain("This file contains your client's text. Store it safely.");
  });

  it("STAGE X1: renders complete split Landing Page in initial App view with real engine preview, auth entry, and valid anchors", () => {
    const landingHtml = renderToStaticMarkup(<App />).replace(/&#x27;/g, "'");
    const realExample = analyse(EXAMPLE_REQUEST);

    // 1. Header & working in-page anchor
    expect(landingHtml).toContain('href="#how-it-works"');
    expect(landingHtml).toContain('id="how-it-works"');
    expect(landingHtml).toContain("Privacy");
    expect(landingHtml).toContain("Help");
    expect(landingHtml).toContain("Start analysis");

    // 2. Hero, Problem, Three steps, Checks, Limits, Privacy, Footer
    expect(landingHtml).toContain("Turn unclear client requests into clear project briefs.");
    expect(landingHtml).toContain("Plan. Clarify. Deliver.");
    expect(landingHtml).toContain("A brief that shows its holes instead of hiding them.");
    expect(landingHtml).toContain("The problem");
    expect(landingHtml).toContain("How it works");
    expect(landingHtml).toContain("What the tool checks");
    expect(landingHtml).toContain("Honest limits");
    expect(landingHtml).toContain("Privacy and architecture summary");
    expect(landingHtml).toContain("BriefReady — Website project briefs. Working draft, not a contract.");

    // 3. Real engine preview counts & quote checks derived directly from EXAMPLE_REQUEST
    expect(landingHtml).toContain(`${realExample.counts.confirmed}`);
    expect(landingHtml).toContain(`${realExample.counts.unclear}`);
    expect(landingHtml).toContain(`${realExample.counts.missing}`);
    expect(landingHtml).toContain(
      `Quotes found in original text: ${realExample.checks.quotesFound} of ${realExample.checks.quotesTotal}`
    );

    // 4. Accessibility & auth entry controls present when Level 3 accounts enabled
    expect(landingHtml).toContain('href="#main-content"');
    expect(landingHtml).toContain('id="main-content" class="br-landing-main" tabindex="-1"');
    expect(landingHtml).toContain("Sign in");
    expect(landingHtml).toContain("Create account");
    expect(landingHtml).not.toMatch(/https?:\/\/|AI-powered|predicts|detects scope creep/i);
  });
});

describe("Stage D + Stage X7: Unified mockup layout screens, RiskScreen, Quick Summary & Accounts UI", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders TopBar guest/account status states, AppShell mode badge, and ErrorBoundary recovery controls", () => {
    const dummyRef = { current: null };
    const guestTopBar = renderToStaticMarkup(
      <TopBar
        projectLabel="Bakery Website"
        historyCount={0}
        drawerOpen={false}
        menuTriggerRef={dummyRef}
        onOpenDrawer={() => {}}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        isSignedIn={false}
        onOpenSignIn={() => {}}
      />
    );
    expect(guestTopBar).toContain("Not saved. Refreshing clears this session.");
    expect(guestTopBar).toContain("Menu");
    expect(guestTopBar).toContain("Sign in");

    const shellModeHtml = renderToStaticMarkup(
      <AppShell
        projectLabel="Bakery Website"
        screenLabel="Overview"
        sidebarGroups={[]}
        activeSidebarId="tab:overview"
        onSelectSidebar={() => {}}
        projectTabs={[{ id: "overview", label: "Overview" }]}
        activeTabId="overview"
        onSelectTab={() => {}}
        historyCount={0}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        onBackToStart={() => {}}
        liveAnnouncement=""
        modeText="AI-assisted extraction, rule-checked evidence"
        isAiMode={true}
      >
        <p>Body</p>
      </AppShell>
    );
    expect(shellModeHtml).toContain("AI-assisted extraction, rule-checked evidence");
    expect(shellModeHtml).toContain("br-tabbar-wrap");
    expect(shellModeHtml).toContain("Overview");

    const savingTopBar = renderToStaticMarkup(
      <TopBar
        projectLabel="Bakery Redesign"
        historyCount={0}
        drawerOpen={false}
        menuTriggerRef={dummyRef}
        onOpenDrawer={() => {}}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        isSignedIn={true}
        userName="Aman"
        saveStatus="saving"
      />
    );
    expect(savingTopBar).toContain("Saving...");

    const failedTopBar = renderToStaticMarkup(
      <TopBar
        projectLabel="Bakery Redesign"
        historyCount={0}
        drawerOpen={false}
        menuTriggerRef={dummyRef}
        onOpenDrawer={() => {}}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        isSignedIn={true}
        saveStatus="error"
        onRetrySave={() => {}}
      />
    );
    expect(failedTopBar).toContain("Not saved");
    expect(failedTopBar).toContain("Retry");

    expect(ErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });
    const boundary = new ErrorBoundary({
      screenLabel: "Overview",
      onRetry: () => {},
      onBackToStart: () => {},
      children: <p>Normal screen content</p>
    });
    expect(renderToStaticMarkup(<>{boundary.render()}</>)).toContain("Normal screen content");
    boundary.state = { hasError: true };
    const fallbackHtml = renderToStaticMarkup(<>{boundary.render()}</>);
    expect(fallbackHtml).toContain("Could not show this screen");
    expect(fallbackHtml).toContain("Try again");
    expect(fallbackHtml).toContain("Back to start");
  });

  it("renders SignInScreen and CreateAccountScreen matching split hero cards without unbacked OAuth/Remember me", () => {
    const signInHtml = renderToStaticMarkup(
      <SignInScreen
        isLoading={false}
        errorMessage="Email or password is incorrect."
        onSubmitSignIn={() => {}}
        onOpenCreateAccount={() => {}}
        onContinueAsGuest={() => {}}
      />
    );
    expect(signInHtml).toContain("Welcome Back");
    expect(signInHtml).toContain("Turn unclear client requests into clear project briefs.");
    expect(signInHtml).toContain("Email or password is incorrect.");
    expect(signInHtml).toContain("Show password");
    expect(signInHtml).toContain("Continue in guest mode (not saved)");
    expect(signInHtml).not.toMatch(/Remember me|Forgot password|Continue with Google/i);

    const registerHtml = renderToStaticMarkup(
      <CreateAccountScreen
        isLoading={false}
        errorMessage={null}
        onSubmitRegister={() => {}}
        onOpenSignIn={() => {}}
        onOpenPrivacy={() => {}}
        onContinueAsGuest={() => {}}
      />
    );
    expect(registerHtml).toContain("Create Account");
    expect(registerHtml).toContain("Turn ideas into structured project plans.");
    expect(registerHtml).toContain("Use at least 10 characters");
    expect(registerHtml).toContain("Confirm password");
    expect(registerHtml).toContain("Read storage summary");
    expect(registerHtml).not.toMatch(/\d+%|Strongest|Continue with Google/i);
  });

  it("renders DashboardScreen greeting hero, guest mode, real project counts, ProfileScreen, and signed-in Landing", () => {
    const guestHtml = renderToStaticMarkup(
      <DashboardScreen
        user={null}
        projects={[]}
        activeProjectId={null}
        searchQuery=""
        sortBy="updated"
        isLoading={false}
        errorMessage={null}
        saveStatus="guest"
        onChangeSearchQuery={() => {}}
        onChangeSortBy={() => {}}
        onRefresh={() => {}}
        onStartNewAnalysis={() => {}}
        onRetrySave={() => {}}
        onOpenProject={() => {}}
        onRenameProject={() => {}}
        onDuplicateProject={() => {}}
        onDeleteProject={() => {}}
        onOpenSignIn={() => {}}
        onOpenCreateAccount={() => {}}
      />
    );
    expect(guestHtml).toContain("Guest mode is active (memory only)");

    const signedInUser = {
      id: "u1",
      name: "Aman",
      email: "aman@example.com",
      created_at: "2026-12-14T00:00:00Z"
    };
    const emptyAuthHtml = renderToStaticMarkup(
      <DashboardScreen
        user={signedInUser}
        projects={[]}
        activeProjectId={null}
        searchQuery=""
        sortBy="updated"
        isLoading={false}
        errorMessage={null}
        saveStatus="idle"
        onChangeSearchQuery={() => {}}
        onChangeSortBy={() => {}}
        onRefresh={() => {}}
        onStartNewAnalysis={() => {}}
        onRetrySave={() => {}}
        onOpenProject={() => {}}
        onRenameProject={() => {}}
        onDuplicateProject={() => {}}
        onDeleteProject={() => {}}
        onOpenSignIn={() => {}}
        onOpenCreateAccount={() => {}}
      />
    );
    expect(emptyAuthHtml).toContain("Welcome back, Aman!");
    expect(emptyAuthHtml).toContain("No saved briefs yet");

    const populatedHtml = renderToStaticMarkup(
      <DashboardScreen
        user={signedInUser}
        projects={[
          {
            id: "p1",
            name: "Bakery Redesign",
            client_name: "Rohan",
            input_source: "Email",
            confirmed_count: 4,
            unclear_count: 2,
            missing_count: 3,
            created_at: "2026-12-14T01:00:00Z",
            updated_at: "2026-12-14T02:00:00Z"
          }
        ]}
        activeProjectId="p1"
        searchQuery=""
        sortBy="updated"
        isLoading={false}
        errorMessage={null}
        saveStatus="error"
        onChangeSearchQuery={() => {}}
        onChangeSortBy={() => {}}
        onRefresh={() => {}}
        onStartNewAnalysis={() => {}}
        onRetrySave={() => {}}
        onOpenProject={() => {}}
        onRenameProject={() => {}}
        onDuplicateProject={() => {}}
        onDeleteProject={() => {}}
        onOpenSignIn={() => {}}
        onOpenCreateAccount={() => {}}
      />
    );
    expect(populatedHtml).toContain("Your Recent Projects");
    expect(populatedHtml).toContain("Bakery Redesign");
    expect(populatedHtml).toContain("4 Confirmed");
    expect(populatedHtml).toContain("Save failed. Retry");

    const profileHtml = renderToStaticMarkup(
      <ProfileScreen
        user={signedInUser}
        isLoading={false}
        errorMessage={null}
        onSignOut={() => {}}
        onDeleteAccount={() => {}}
        onOpenSignIn={() => {}}
      />
    );
    expect(profileHtml).toContain("Profile Information");
    expect(profileHtml).toContain("Aman");
    expect(profileHtml).toContain("aman@example.com");
    expect(profileHtml).not.toMatch(/dark mode|notifications|Auto-save/i);

    const signedInLanding = renderToStaticMarkup(
      <StartScreen
        onStartAnalysis={() => {}}
        onTryExample={() => {}}
        onOpenPrivacy={() => {}}
        onOpenHelp={() => {}}
        isSignedIn={true}
        onOpenDashboard={() => {}}
      />
    );
    expect(signedInLanding).toContain("Open My Briefs");
    expect(signedInLanding).not.toContain("Sign in");
  });

  it("renders RiskScreen, Overview Confirmed/Unclear layout, Brief Quick summary, and Export neutral summary banner", () => {
    const res = analyse(EXAMPLE_REQUEST);
    const briefDoc = buildBriefDocument(res);
    const sections = buildBriefSectionsFromDoc(briefDoc);

    const riskHtml = renderToStaticMarkup(
      <RiskScreen
        items={res.items}
        questions={res.questions}
        onOverrideRisk={() => {}}
        onInspectEvidence={() => {}}
        onOpenQuestions={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(riskHtml).toContain(
      "Risk shows how much an open question could matter. It does not mean the item is confirmed."
    );
    expect(riskHtml).toContain("Could change:");
    expect(riskHtml).toContain("View evidence");
    expect(riskHtml).toContain("Change risk level");

    const overviewHtml = renderToStaticMarkup(
      <OverviewScreen
        mode="rules_only"
        confirmed={res.counts.confirmed}
        unclear={res.counts.unclear}
        missing={res.counts.missing}
        exclusionCount={1}
        contradictionCount={0}
        quotesFound={res.checks.quotesFound}
        quotesTotal={res.checks.quotesTotal}
        rejectedCandidates={0}
        items={res.items}
        onOpenRequirements={() => {}}
        onOpenRisk={() => {}}
        onInspectEvidence={() => {}}
        onStartNewAnalysis={() => {}}
      />
    );
    expect(overviewHtml).toContain("Confirmed Requirements");
    expect(overviewHtml).toContain("Unclear Requirements");
    expect(overviewHtml).toContain("Open Risk review");

    const briefHtml = renderToStaticMarkup(
      <BriefScreen
        briefDoc={briefDoc}
        sections={sections}
        onChangeSections={() => {}}
        onResetAllSections={() => {}}
        onAnnounce={() => {}}
      />
    );
    expect(briefHtml).toContain("Quick summary");
    expect(briefHtml).toContain("Timeline");
    expect(briefHtml).toContain("Budget");
    expect(briefHtml).toContain("Style");

    const exportHtml = renderToStaticMarkup(
      <ExportScreen
        projectLabel="Bakery"
        clientName=""
        inputSource=""
        briefDoc={briefDoc}
        briefSections={sections}
        briefText="Brief"
        checklistText="Checklist"
        questionsText="Questions"
        completePackText="Pack"
        onAnnounce={() => {}}
        onReturnToEditing={() => {}}
      />
    );
    expect(exportHtml).toContain("Brief built from");
    expect(exportHtml).toContain("are still To be confirmed.");
    expect(exportHtml).toContain("Project brief");
  });

  it("accountClient uses cookie credentials and X-CSRF-Token header on state-changing requests", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (url.endsWith("/api/auth/login")) {
          return new Response(
            JSON.stringify({
              error: { code: "AUTH_FAILED", message: "Email or password is incorrect." }
            }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ projects: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      })
    );

    const badLogin = await loginAccount(
      { email: "a@example.com", password: "wrong" },
      "http://127.0.0.1:8000"
    );
    expect(badLogin).toEqual({
      ok: false,
      code: "AUTH_FAILED",
      message: "Email or password is incorrect."
    });
    expect(calls[0]?.init?.credentials).toBe("include");

    await listProjects({ query: "bakery", sort: "name" }, "http://127.0.0.1:8000");
    expect(calls[1]?.url).toContain("/api/projects?q=bakery&sort=name");
    expect(calls[1]?.init?.credentials).toBe("include");

    await updateProject(
      "csrf-xyz",
      "proj-1",
      {
        name: "Test",
        client_name: "",
        input_source: "",
        original_text: "Build a site.",
        snapshot: {}
      },
      "http://127.0.0.1:8000"
    );
    expect(
      (calls[2]?.init?.headers as Record<string, string>)["X-CSRF-Token"]
    ).toBe("csrf-xyz");
    expect(calls[2]?.init?.credentials).toBe("include");
  });

  it("hides guest-only storage warnings when signed in and omits project controls on Dashboard TopBar", () => {
    const dummyRef = { current: null };
    const dashboardTopBar = renderToStaticMarkup(
      <TopBar
        projectLabel="Untitled project"
        historyCount={0}
        drawerOpen={false}
        menuTriggerRef={dummyRef}
        onOpenDrawer={() => {}}
        onUndoLastAccepted={() => {}}
        onRequestClearSession={() => {}}
        showProjectControls={false}
        isSignedIn={true}
        userName="Aman"
        onOpenProfile={() => {}}
      />
    );
    expect(dashboardTopBar).toContain("Aman");
    expect(dashboardTopBar).not.toContain("Untitled project");
    expect(dashboardTopBar).not.toContain("Clear session");
    expect(dashboardTopBar).not.toContain("Undo");

    const signedInNewAnalysis = renderToStaticMarkup(
      <NewAnalysisScreen
        projectName=""
        clientName=""
        inputSource=""
        requestText=""
        isLoading={false}
        hasAnalysis={false}
        lastMode={null}
        statusMessage={null}
        statusKind={null}
        canRetryAi={false}
        duplicatePromptOpen={false}
        onChangeProjectName={() => {}}
        onChangeClientName={() => {}}
        onChangeInputSource={() => {}}
        onChangeRequestText={() => {}}
        onCheckRequirements={() => {}}
        onForceReanalyse={() => {}}
        onRetryAi={() => {}}
        onTryExample={() => {}}
        onRequestClear={() => {}}
        isSignedIn={true}
      />
    );
    expect(signedInNewAnalysis).toContain("Saved to your BriefReady account after analysis.");
    expect(signedInNewAnalysis).not.toContain("Nothing is stored on the server");

    const res = analyse(EXAMPLE_REQUEST);
    const briefDoc = buildBriefDocument(res);
    const sections = buildBriefSectionsFromDoc(briefDoc);
    const signedInExport = renderToStaticMarkup(
      <ExportScreen
        projectLabel="Bakery"
        clientName=""
        inputSource=""
        briefDoc={briefDoc}
        briefSections={sections}
        briefText="Brief"
        checklistText="Checklist"
        questionsText="Questions"
        completePackText="Pack"
        onAnnounce={() => {}}
        onReturnToEditing={() => {}}
        isSignedIn={true}
      />
    );
    expect(signedInExport).toContain("Synced to your account");
    expect(signedInExport).not.toContain("Not saved automatically");
  });
});
