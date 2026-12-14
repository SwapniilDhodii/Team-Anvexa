import { PrivacyNote } from "../PrivacyNote";
import { Notice } from "../../components/ui/Notice";
import { Button } from "../../components/ui/Button";
import { Chip } from "../components/Chip";
import { Card } from "../../components/ui/Card";

interface PrivacyScreenProps {
  backLabel: string;
  onBack: () => void;
}

/**
 * `S-Privacy` (`Level 3 §4.3`): Truthfully describes AI extraction/chat calls,
 * guest in-memory mode vs signed-in SQLite storage, HttpOnly session cookie, account/project
 * deletion, and `[TEAM TO CONFIRM]` hosting retention limits.
 */
export function PrivacyScreen({ backLabel, onBack }: PrivacyScreenProps) {
  return (
    <div className="tab-panel br-screen-stack">
      <PrivacyNote />

      <div className="br-info-grid">
        <Card
          title="Deployed architecture and data flow"
          description="How text moves between your browser, the BriefReady backend, and Google's Gemini API."
          headingId="privacy-flow-heading"
        >
          <ul className="plain-list">
            <li>
              <strong>Local validation first:</strong> Length checks (up to 20,000 characters) run in your browser before any network request is sent.
            </li>
            <li>
              <strong>AI-assisted extraction and conversation:</strong> Only <code>src/api/extractClient.ts</code> and <code>src/api/chatClient.ts</code> send pasted text, replies, follow-ups, conversation history, and optional brief text over <code>POST /api/extract</code> and <code>POST /api/chat</code> to our FastAPI server, which forwards them to Google&apos;s Gemini API strictly to propose candidate spans or structured assistant suggestions.
            </li>
            <li>
              <strong>Server-side credentials:</strong> The Gemini API key and configured model name live only on the server and are never exposed to the browser.
            </li>
            <li>
              <strong>Rules verification and fallback:</strong> Your browser rules engine checks every quote verbatim against source text and sets every label, Guess risk level, reply match, and change finding. If AI is unavailable, rules-only analysis runs completely in your browser and nothing is sent.
            </li>
          </ul>
        </Card>

        <Card
          title="Stored data, guest mode, and deletion"
          description="Exact guest memory, signed-in database storage, session cookies, and deletion controls."
          headingId="privacy-storage-heading"
        >
          <div className="item-actions">
            <Chip tone="accent" icon="shield">
              API key on server only
            </Chip>
            <Chip tone="confirmed" icon="check">
              Zero browser storage
            </Chip>
          </div>

          <ul className="plain-list">
            <li>
              <strong>Guest mode (not signed in):</strong> Requests, replies, conversation messages, edits, and checklist ticks exist only in React memory. Browser storage is never used, and refreshing clears the session unless you click Save session file to download a local JSON copy.
            </li>
            <li>
              <strong>Signed-in accounts (SQLite on BriefReady server):</strong> Creating an account stores your name, email, and an Argon2id password hash. When signed in, <code>src/api/accountClient.ts</code> saves your projects and project messages via <code>POST/PUT /api/projects</code> using an <code>HttpOnly</code>, <code>SameSite=Lax</code> session cookie and CSRF protection.
            </li>
            <li>
              <strong>How long data stays and how to delete:</strong> Saved projects and messages remain in SQLite until you delete a project from My Briefs or use <strong>Delete account</strong> on Profile (which deletes your user row, active sessions, projects, and saved messages). Hosting disk persistence, backups, and log retention depend on server deployment ([TEAM TO CONFIRM]).
            </li>
            <li>
              <strong>Server logs omit client text:</strong> Application logs record request IDs, HTTP paths, status codes, durations, and error codes only—never request bodies, passwords, session tokens, or pasted text.
            </li>
          </ul>

          <Notice
            tone="info"
            message="Client text encryption at rest relies on server filesystem/host settings ([TEAM TO CONFIRM]). Free ephemeral hosting disks may wipe local SQLite files across restarts."
          />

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
