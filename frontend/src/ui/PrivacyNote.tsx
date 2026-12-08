// VERIFY BEFORE LAUNCH: Confirm that BriefReady server logs, hosting, and
// Google Gemini API configuration do not store or retain pasted client text.
export function PrivacyNote() {
  return (
    <aside className="privacy-strip" aria-label="Privacy and draft notice">
      <div className="privacy-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </div>
      <p className="privacy-line">
        To use AI-assisted extraction, your request text is sent to the BriefReady
        server and then to Google&apos;s Gemini API. BriefReady does not store it.
        If AI is unavailable, a rules-only check runs in your browser and nothing
        is sent. Do not paste confidential information you are not allowed to
        share. This is a working draft, not a contract.
      </p>
    </aside>
  );
}
