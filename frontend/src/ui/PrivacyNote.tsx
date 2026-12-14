// VERIFY BEFORE LAUNCH: Confirm that BriefReady server logs, hosting disk persistence,
// and Google Gemini API configuration match these deployment disclosures ([TEAM TO CONFIRM]).
export function PrivacyNote() {
  return (
    <aside className="privacy-strip" aria-label="Privacy and draft notice">
      <div className="privacy-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      </div>
      <p className="privacy-line">
        To use AI-assisted extraction and conversation, your request, reply, message,
        conversation history, and optional brief text is sent to the BriefReady server
        and then to Google&apos;s Gemini API. Nothing is stored on the server or in browser
        storage, and refreshing clears the session. If AI is unavailable, a rules-only
        check runs in your browser and nothing is sent. Do not paste confidential
        information you are not allowed to share. Risk levels, reply matches and change
        findings are rule-based suggestions for you to review. This is a working draft,
        not a contract.
      </p>
    </aside>
  );
}
