import { useMemo } from "react";
import { BrandLogoMark, HeroWorkspaceArt } from "../../components/art/Illustrations";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Icon } from "../../components/ui/Icon";
import { LiveRegion } from "../../components/ui/LiveRegion";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { EXAMPLE_REQUEST } from "../../data/exampleRequest";
import { analyse } from "../../engine/analyse";
import { buildBriefDocument } from "../../engine/brief";
import { ItemCard } from "../components/ItemCard";

interface StartScreenProps {
  onStartAnalysis: () => void;
  onTryExample: () => void;
  onOpenPrivacy: () => void;
  onOpenHelp: () => void;
  isSignedIn?: boolean;
  onSignIn?: () => void;
  onCreateAccount?: () => void;
  onOpenDashboard?: () => void;
  liveAnnouncement?: string;
}

const START_STEPS = [
  {
    num: 1,
    title: "Paste the client's message",
    desc: "Paste WhatsApp chats, emails or call notes as text without rewriting them first."
  },
  {
    num: 2,
    title: "See what is clear, unclear and missing",
    desc: "Every confirmed point links back to an exact quote, while unclear and missing points stay visible."
  },
  {
    num: 3,
    title: "Build a brief from confirmed details only",
    desc: "Unresolved items remain To be confirmed and turn into prioritized clarification questions."
  }
];

const CHECKED_AREAS = [
  "Clear requirements backed by verbatim client quotes",
  "Vague wording across style, timing, budget, and scope",
  "Missing decisions across deliverables, dates, and acceptance",
  "Conditions and tentative requests",
  "Explicit exclusions the client does not want built",
  "Contradictions between statements in the same message"
];

const SHORT_LIMITS = [
  "Built for website project briefs written primarily in English.",
  "Accepts WhatsApp chats, emails or call notes pasted as text (no third-party integrations or automatic document uploads).",
  "Rules-only mode uses exact starter lexicons, so typos or month-only dates may stay uncaptured without AI extraction.",
  "Nothing is saved automatically without signing in; guest sessions stay in browser memory only until you download a copy."
];

/**
 * Landing page aligned with Panel 1 split hero: brand & message left, account / quick-start
 * preview card right, real rules engine sample output, three-step guide, checks, limits, and privacy.
 */
export function StartScreen({
  onStartAnalysis,
  onTryExample,
  onOpenPrivacy,
  onOpenHelp,
  isSignedIn = false,
  onSignIn,
  onCreateAccount,
  onOpenDashboard,
  liveAnnouncement = ""
}: StartScreenProps) {
  const exampleResult = useMemo(() => analyse(EXAMPLE_REQUEST), []);
  const exampleBrief = useMemo(() => buildBriefDocument(exampleResult), [exampleResult]);

  const sampleConfirmed = exampleResult.items.find(
    (item) => !item.dismissed && item.label === "confirmed" && !item.isExclusion
  );
  const sampleUnclear = exampleResult.items.find(
    (item) => !item.dismissed && item.label === "unclear"
  );
  const sampleMissing = exampleResult.items.find(
    (item) => !item.dismissed && item.label === "missing"
  );
  const previewItems = [sampleConfirmed, sampleUnclear, sampleMissing].filter(
    (item): item is NonNullable<typeof item> => item !== undefined
  );

  return (
    <div className="br-landing-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <LiveRegion message={liveAnnouncement} />

      <header className="br-landing-header">
        <div className="br-landing-header-inner">
          <div className="br-brand">
            <BrandLogoMark />
            <span className="br-brand-text" style={{ color: "var(--ink)" }}>
              BriefReady
            </span>
          </div>

          <nav className="br-landing-nav" aria-label="Landing navigation">
            <a className="br-nav-link" href="#how-it-works">
              How it works
            </a>
            <button type="button" className="br-nav-link" onClick={onOpenPrivacy}>
              Privacy
            </button>
            <button type="button" className="br-nav-link" onClick={onOpenHelp}>
              Help
            </button>
            {isSignedIn && onOpenDashboard ? (
              <Button variant="secondary" size="sm" icon="folder" onClick={onOpenDashboard}>
                Dashboard
              </Button>
            ) : (
              onSignIn && (
                <Button variant="ghost" size="sm" icon="logIn" onClick={onSignIn}>
                  Sign in
                </Button>
              )
            )}
            <Button variant="primary" size="sm" icon="plus" onClick={onStartAnalysis}>
              Start analysis
            </Button>
          </nav>
        </div>
      </header>

      <main id="main-content" className="br-landing-main" tabIndex={-1}>
        <section className="br-auth-split" aria-labelledby="landing-hero-heading">
          <div className="br-auth-hero-col">
            <StatusBadge tone="accent" icon="fileText">
              Website project briefs
            </StatusBadge>
            <h1 id="landing-hero-heading" className="br-landing-title">
              Turn unclear client requests into clear project briefs.
            </h1>
            <p className="br-start-slogan">
              Plan. Clarify. Deliver.
            </p>
            <p className="reading-measure br-start-lead">
              A brief that shows its holes instead of hiding them. Checks pasted messages against verbatim quotes and turns confirmed details into structured scope and clarification questions.
            </p>
            <HeroWorkspaceArt />
            <div className="br-start-actions">
              <Button variant="primary" icon="plus" onClick={onStartAnalysis}>
                Start an analysis
              </Button>
              <Button variant="secondary" icon="fileText" onClick={onTryExample}>
                Try the example
              </Button>
            </div>
          </div>

          <div className="br-auth-card">
            <div className="br-screen-stack">
              <StatusBadge tone="neutral" icon="check">
                Example, from a sample request
              </StatusBadge>
              <h2 className="br-panel-title">See how BriefReady sorts a request</h2>
              <p className="br-panel-desc">
                Real rules-engine counts generated directly on the built-in bakery client request.
              </p>

              <div className="br-overview-tiles" aria-label="Sample request counts">
                <div className="br-overview-tile br-tile-confirmed">
                  <span className="br-overview-numeral">{exampleResult.counts.confirmed}</span>
                  <StatusBadge status="confirmed" />
                </div>
                <div className="br-overview-tile br-tile-unclear">
                  <span className="br-overview-numeral">{exampleResult.counts.unclear}</span>
                  <StatusBadge status="unclear" />
                </div>
                <div className="br-overview-tile br-tile-missing">
                  <span className="br-overview-numeral">{exampleResult.counts.missing}</span>
                  <StatusBadge status="missing" />
                </div>
              </div>

              <div className="br-summary-notice">
                <p>
                  <strong>Sample quote check:</strong> Quotes found in original text:{" "}
                  {exampleResult.checks.quotesFound} of {exampleResult.checks.quotesTotal}.
                  {sampleConfirmed ? ` Confirmed: "${sampleConfirmed.title}".` : ""}
                  {sampleUnclear ? ` Flagged unclear: "${sampleUnclear.title}".` : ""}
                </p>
              </div>

              <div className="br-start-actions">
                {isSignedIn && onOpenDashboard ? (
                  <>
                    <Button variant="primary" icon="folder" onClick={onOpenDashboard}>
                      Open My Briefs
                    </Button>
                    <Button variant="secondary" icon="plus" onClick={onStartAnalysis}>
                      New Analysis
                    </Button>
                  </>
                ) : (
                  <>
                    {onSignIn && (
                      <Button variant="primary" icon="logIn" onClick={onSignIn}>
                        Sign in
                      </Button>
                    )}
                    {onCreateAccount && (
                      <Button variant="secondary" icon="user" onClick={onCreateAccount}>
                        Create account
                      </Button>
                    )}
                    <Button variant="ghost" onClick={onStartAnalysis}>
                      Continue as guest
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        <Card
          title="The problem"
          description="Why checking client wording before building prevents guesswork."
          headingId="landing-problem-heading"
        >
          <p className="reading-measure br-panel-copy">
            Client project messages arrive across emails, chats, and rough notes with confirmed details mixed alongside vague preferences, silent gaps, and conflicting statements. Treating every rough note as an agreed specification hides risk until changes disrupt work later.
          </p>
          <p className="reading-measure br-panel-copy">
            BriefReady separates quote-verified wording from open questions so teams clarify what matters with the client before committing to a draft scope.
          </p>
        </Card>

        <section
          id="how-it-works"
          className="br-landing-section"
          tabIndex={-1}
          aria-labelledby="start-steps-heading"
        >
          <Card
            title="How it works"
            description="Three steps: Paste, Review, and Ask. Run in guest memory mode or sign in to save projects."
            headingId="start-steps-heading"
          >
            <ol className="br-start-steps">
              {START_STEPS.map((step) => (
                <li key={step.num} className="br-start-step">
                  <span className="br-start-step-num" aria-hidden="true">
                    {step.num}
                  </span>
                  <div>
                    <strong className="br-start-step-title">{step.title}</strong>
                    <p className="br-start-step-desc">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </section>

        <Card
          title="Live example preview"
          description="Actual output produced directly by the rules engine for the built-in example client request."
          headingId="landing-example-heading"
          actions={
            <Button variant="secondary" size="sm" icon="fileText" onClick={onTryExample}>
              Try the example
            </Button>
          }
        >
          <div className="br-landing-preview-grid">
            <div className="br-screen-stack">
              {previewItems.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  originalText={exampleResult.originalText}
                  texts={exampleResult.texts}
                  isSelected={false}
                  onSelect={() => {}}
                  onUpdate={() => {}}
                  onDismiss={() => {}}
                  onOverrideRisk={() => {}}
                  previewOnly
                />
              ))}
            </div>

            <Card ariaLabel="Example generated brief preview">
              <div className="br-screen-stack">
                <h3 className="group-heading">{exampleBrief.header}</h3>
                <p className="br-field-hint">{exampleBrief.sourceLine}</p>
                <dl className="br-brief-preview-list">
                  {exampleBrief.fields.slice(0, 6).map((field) => (
                    <div key={field.key} className="br-brief-preview-row">
                      <dt className="br-brief-preview-term">{field.label}</dt>
                      <dd className="br-brief-preview-val">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </Card>
          </div>
        </Card>

        <div className="br-info-grid">
          <Card
            title="What the tool checks"
            description="Applies deterministic rules across your pasted wording."
            headingId="landing-checks-heading"
          >
            <ul className="br-checks-list">
              {CHECKED_AREAS.map((area) => (
                <li key={area} className="br-checks-item">
                  <Icon name="check" size={16} />
                  <span>{area}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            title="Honest limits"
            description="Known scope boundaries directly from the current codebase."
            headingId="landing-limits-heading"
          >
            <ul className="plain-list">
              {SHORT_LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </Card>
        </div>

        <Card
          title="Privacy and architecture summary"
          description="How BriefReady handles text when using AI extraction, guest mode, or saved accounts."
          headingId="landing-privacy-heading"
          actions={
            <Button variant="secondary" size="sm" icon="shield" onClick={onOpenPrivacy}>
              AI and privacy details
            </Button>
          }
        >
          <p className="reading-measure br-panel-copy">
            When AI extraction or conversation assistance runs, pasted text is sent only to the BriefReady server and forwarded to Google&apos;s Gemini API. Guest sessions remain in browser memory only; signed-in accounts save project drafts and messages to your BriefReady server database.
          </p>
        </Card>
      </main>

      <footer className="br-landing-footer">
        <div className="br-landing-footer-inner">
          <span className="br-field-hint">
            BriefReady — Website project briefs. Working draft, not a contract.
          </span>
          <div className="br-start-actions">
            <Button variant="ghost" size="sm" icon="shield" onClick={onOpenPrivacy}>
              AI and privacy
            </Button>
            <Button variant="ghost" size="sm" icon="help" onClick={onOpenHelp}>
              Help
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
