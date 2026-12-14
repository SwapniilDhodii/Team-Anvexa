import { GUESS_RISK_HELP_TEXT } from "../../data/riskRules";
import { RiskBadge } from "../../components/ui/RiskBadge";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";

interface HelpScreenProps {
  backLabel: string;
  onBack: () => void;
}

/**
 * `S-Help` (`Section 6`): Concise reference covering what BriefReady does, pasting messages,
 * label meanings, quote checking, Guess risk, replies/new messages, brief editing, and verified
 * code limitations with zero invented claims or external links.
 */
export function HelpScreen({ backLabel, onBack }: HelpScreenProps) {
  return (
    <div className="tab-panel br-screen-stack">
      <div className="br-info-grid">
        <Card
          title="1. What BriefReady does"
          description="Keep unverified assumptions out of website project briefs."
          headingId="help-what-heading"
        >
          <p className="br-panel-copy">
            BriefReady inspects pasted client messages, client replies, and follow-up messages across nine website decisions (deliverable, pages, features, content supplier, visual style, launch date, budget, revisions, and definition of done).
          </p>
          <p className="br-panel-copy">
            Confirmed wording generates an editable brief and deliverables checklist, while unclear or omitted decisions generate up to 7 clarification questions.
          </p>
        </Card>

        <Card
          title="2. How to paste a message"
          description="Start in New analysis or try the built-in sample request."
          headingId="help-paste-heading"
        >
          <ul className="plain-list">
            <li>Open <strong>New analysis</strong> and paste an email, chat thread, or call notes up to 20,000 characters (at least 3 words for an initial request).</li>
            <li>Optional metadata fields (Project name, Client name, Input source) stay in memory for display labels and do not alter how requirements are classified.</li>
            <li>Press <strong>Check requirements</strong>, or choose <strong>Try the example</strong> to inspect a sample brief.</li>
          </ul>
        </Card>

        <Card
          title="3. Meaning of labels"
          description="Every label pairs an icon and border with visible text."
          headingId="help-labels-heading"
        >
          <div className="item-badges">
            <StatusBadge tone="confirmed" icon="check">
              Confirmed
            </StatusBadge>
            <StatusBadge tone="unclear" icon="question">
              Unclear
            </StatusBadge>
            <StatusBadge tone="missing" icon="dashedCircle">
              Missing
            </StatusBadge>
            <StatusBadge tone="exclusion" icon="slash">
              Exclusion
            </StatusBadge>
          </div>
          <ul className="plain-list">
            <li><strong>Confirmed:</strong> Explicit wording verified by an exact quote in your pasted text.</li>
            <li><strong>Unclear:</strong> Present in the text but flagged for vague words, conditions, contrasts, ambiguous dates, unresolved pronouns, or contradictions.</li>
            <li><strong>Missing:</strong> A core website decision absent from the request (&ldquo;Not mentioned in the request&rdquo; with no client quote).</li>
            <li><strong>Exclusion:</strong> Explicitly excluded items shown under Not included with zero checkboxes.</li>
          </ul>
        </Card>

        <Card
          title="4. How evidence and quote check work"
          description="Source text stays untouched and every AI candidate is verified."
          headingId="help-evidence-heading"
        >
          <p className="br-panel-copy">
            Your original message text is never altered. When AI extraction suggests candidate quotes, the browser rules engine checks each quote case-sensitively for an exact substring match in that text.
          </p>
          <p className="br-panel-copy">
            Unmatched quotes are rejected and counted under rejected AI candidates. Only the rules engine assigns labels, while optional AI notes appear strictly as <strong>AI note (not evidence)</strong>.
          </p>
        </Card>

        <Card
          title="5. What risk levels mean"
          description="Rule-based priority suggestion, never a score or prediction."
          headingId="help-risk-heading"
        >
          <div className="item-badges">
            <RiskBadge level="high" />
            <RiskBadge level="medium" />
            <RiskBadge level="low" />
          </div>
          <p className="br-panel-copy">{GUESS_RISK_HELP_TEXT}</p>
          <p className="br-panel-copy">
            Questions sort Highest risk first (up to 7 questions). Changing a risk select marks it <strong>Set by you</strong> and re-sorts questions accordingly.
          </p>
        </Card>

        <Card
          title="6. How replies and new messages work"
          description="Review matched quotes and confirm updates before anything changes."
          headingId="help-followups-heading"
        >
          <ul className="plain-list">
            <li><strong>Add client reply (in Questions):</strong> Select target questions, run checks on the reply, inspect side-by-side highlights, confirm any conflict if prompted, and choose Accept, Edit, or Reject.</li>
            <li><strong>New client message (Change check):</strong> Captures active Confirmed items as baseline when you click Check, groups follow-up findings neutrally (New, Conflicts, Modifies, Repeats, Unclear), and updates the brief only when you click <strong>Accept change</strong>.</li>
            <li><strong>AI Conversation:</strong> Ask up to 2,000-character questions about unclear points, missing items, or brief wording (up to the last 20 turns). Replies carry the note &ldquo;AI suggestion. Not confirmed by the client.&rdquo; and structured proposals stay Unclear under <strong>AI suggestions you accepted</strong> unless separately reclassified by you.</li>
            <li>Use <strong>Undo last accepted change</strong> in the top bar or panels to reverse the most recent accepted update.</li>
          </ul>
        </Card>

        <Card
          title="7. Editing the brief, deliverables, and Export"
          description="Human edits and optional local session files stay under your control."
          headingId="help-edit-heading"
        >
          <ul className="plain-list">
            <li>Use <strong>Requirement review</strong> to add custom items or reclassify rows via <strong>Set by you</strong> with a short reason—original client quotes remain preserved.</li>
            <li>Edit sections, reorder items with <strong>Move up</strong> and <strong>Move down</strong> buttons on Brief and Questions, and preview output while unresolved fields stay verbatim as <strong>To be confirmed</strong>.</li>
            <li>Use <strong>Final review</strong> to inspect everything by tab, and use <strong>Export</strong> to copy text, download a plain-text <code>.txt</code> file, print/save the brief, or manually save/open a local <code>.json</code> session file (with automatic quote and invariant re-checks on load).</li>
          </ul>
        </Card>

        <Card
          title="8. Known limitations"
          description="Current scope boundaries observed in the implementation."
          headingId="help-limitations-heading"
        >
          <ul className="plain-list">
            <li>Designed for English website project requests (with limited Hinglish words in starter cue lists).</li>
            <li>In rules-only mode, typos, bare words like &ldquo;site&rdquo;, or month-only/quarter-only timing (&ldquo;in March&rdquo;, &ldquo;by Q3&rdquo;) may stay uncaptured without AI extraction.</li>
            <li>AI quote check requires an exact case-sensitive substring match; paraphrased AI quotes are discarded cleanly rather than guessed.</li>
            <li>Change check classifies incomparable date or metric formats as Unclear instead of guessing Conflicts.</li>
            <li>Guest mode keeps sessions in browser memory only unless you download a manual <code>.json</code> session file; saving projects across refreshes requires signing in to a BriefReady account (stored in server SQLite, with no external third-party tool integrations).</li>
          </ul>

          <div className="item-actions">
            <Button variant="primary" icon="arrowLeft" onClick={onBack}>
              {backLabel}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
