import { useId, useState, type FormEvent } from "react";
import { BrandLogoMark, CreatePlanArt } from "../art/Illustrations";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";

interface CreateAccountScreenProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmitRegister: (name: string, email: string, password: string) => void;
  onOpenSignIn: () => void;
  onOpenPrivacy: () => void;
  onContinueAsGuest: () => void;
  onBack?: () => void;
  backLabel?: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LEN = 10;

/**
 * Split Create Account screen matching Panel 2: form card left, structured plan hero right,
 * length-based password guidance (minimum 10 characters), and truthful data-storage notice.
 */
export function CreateAccountScreen({
  isLoading,
  errorMessage,
  onSubmitRegister,
  onOpenSignIn,
  onOpenPrivacy,
  onContinueAsGuest,
  onBack,
  backLabel = "Back"
}: CreateAccountScreenProps) {
  const nameId = useId();
  const emailId = useId();
  const pwId = useId();
  const confirmId = useId();
  const ackId = useId();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedNotice, setAcceptedNotice] = useState(false);
  const [termsExpanded, setTermsExpanded] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const lengthMet = password.length >= MIN_PASSWORD_LEN;
  const remainingChars = Math.max(0, MIN_PASSWORD_LEN - password.length);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setLocalError("Enter your name.");
      return;
    }
    if (!trimmedEmail || !SIMPLE_EMAIL_RE.test(trimmedEmail)) {
      setLocalError("Enter a valid email address.");
      return;
    }
    if (password.length < MIN_PASSWORD_LEN || password.trim().length === 0) {
      setLocalError("Password must be at least 10 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Password and confirmation do not match.");
      return;
    }
    if (!acceptedNotice) {
      setLocalError("Tick the acknowledgement after reviewing how account data is stored.");
      return;
    }

    setLocalError(null);
    onSubmitRegister(trimmedName, trimmedEmail, password);
  }

  const displayedError = localError ?? errorMessage;

  return (
    <div className="br-screen-stack">
      {onBack && (
        <div className="br-auth-topbar">
          <Button variant="ghost" size="sm" icon="arrowLeft" onClick={onBack}>
            {backLabel}
          </Button>
        </div>
      )}
      <div className="br-auth-split is-reversed">
        <section className="br-auth-card br-auth-form-col" aria-labelledby="register-heading">
          <div className="br-auth-mode-switch" role="group" aria-label="Account mode">
            <button
              type="button"
              className="br-auth-switch-btn"
              disabled={isLoading}
              onClick={onOpenSignIn}
            >
              Sign in
            </button>
            <button type="button" className="br-auth-switch-btn is-active" aria-pressed="true">
              Create account
            </button>
          </div>

          <div>
            <h2 id="register-heading" className="br-panel-title">
              Create Account
            </h2>
            <p className="br-panel-desc">
              Save website project briefs, client follow-ups, and conversation messages to your account.
            </p>
          </div>

          {displayedError && <Notice tone="error" message={displayedError} />}

          <form className="br-screen-stack" onSubmit={handleSubmit} noValidate>
            <Field id={nameId} label="Your name" required>
              {({ inputId, describedBy }) => (
                <input
                  id={inputId}
                  type="text"
                  className="br-text-input"
                  autoComplete="name"
                  value={name}
                  aria-describedby={describedBy}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isLoading}
                />
              )}
            </Field>

            <Field id={emailId} label="Email address" required>
              {({ inputId, describedBy }) => (
                <input
                  id={inputId}
                  type="email"
                  className="br-text-input"
                  autoComplete="email"
                  value={email}
                  aria-describedby={describedBy}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                />
              )}
            </Field>

            <Field
              id={pwId}
              label="Password"
              required
              hint={
                lengthMet
                  ? `Minimum length met (${password.length} characters). Longer passphrases are harder to guess.`
                  : `Use at least 10 characters (${remainingChars} more needed). Longer passphrases are harder to guess.`
              }
            >
              {({ inputId, describedBy }) => (
                <div className="br-password-row">
                  <input
                    id={inputId}
                    type={showPassword ? "text" : "password"}
                    className="br-text-input"
                    autoComplete="new-password"
                    value={password}
                    aria-describedby={describedBy}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? "Hide" : "Show passwords"}
                  </Button>
                </div>
              )}
            </Field>

            <Field id={confirmId} label="Confirm password" required>
              {({ inputId, describedBy }) => (
                <input
                  id={inputId}
                  type={showPassword ? "text" : "password"}
                  className="br-text-input"
                  autoComplete="new-password"
                  value={confirmPassword}
                  aria-describedby={describedBy}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                />
              )}
            </Field>

            <div className="br-screen-stack">
              <label htmlFor={ackId} className="br-checkbox-line">
                <input
                  id={ackId}
                  type="checkbox"
                  checked={acceptedNotice}
                  onChange={(e) => setAcceptedNotice(e.target.checked)}
                  disabled={isLoading}
                />
                <span>
                  I understand how BriefReady stores my account details, saved briefs, and messages.
                </span>
              </label>

              <div className="br-start-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={termsExpanded}
                  onClick={() => setTermsExpanded((prev) => !prev)}
                >
                  {termsExpanded ? "Hide storage summary" : "Read storage summary"}
                </Button>
                <Button variant="ghost" size="sm" icon="shield" onClick={onOpenPrivacy}>
                  AI &amp; privacy details
                </Button>
              </div>

              {termsExpanded && (
                <div className="br-summary-notice">
                  <p>
                    Creating an account saves your name, email, Argon2id-hashed password, saved projects, and project messages in the BriefReady server database until you delete them or delete your account. Server host retention and disk encryption depend on deployment settings ([TEAM TO CONFIRM]).
                  </p>
                </div>
              )}
            </div>

            <div className="br-auth-submit-stack">
              <Button type="submit" variant="primary" icon="user" loading={isLoading}>
                Create account
              </Button>
              <Button variant="ghost" size="sm" disabled={isLoading} onClick={onContinueAsGuest}>
                Continue in guest mode (not saved)
              </Button>
            </div>
          </form>
        </section>

        <div className="br-auth-hero-col">
          <div className="br-brand">
            <BrandLogoMark />
            <span className="br-brand-text" style={{ color: "var(--ink)" }}>
              BriefReady
            </span>
          </div>
          <h1 className="br-landing-title">Turn ideas into structured project plans.</h1>
          <p className="br-start-lead">
            Keep quote-checked briefs and follow-up replies stored safely in your workspace.
          </p>
          <CreatePlanArt />
        </div>
      </div>
    </div>
  );
}
