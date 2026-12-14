import { useId, useState, type FormEvent } from "react";
import { BrandLogoMark, HeroWorkspaceArt } from "../art/Illustrations";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";

interface SignInScreenProps {
  isLoading: boolean;
  errorMessage: string | null;
  onSubmitSignIn: (email: string, password: string) => void;
  onOpenCreateAccount: () => void;
  onContinueAsGuest: () => void;
  onBack?: () => void;
  backLabel?: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Split Welcome / Sign In screen matching Panel 1: hero left column, clean email & password
 * card right with segmented Sign In | Create Account switch and guest mode option.
 * Intentionally omits unbacked social login, Remember me, or Forgot password controls.
 */
export function SignInScreen({
  isLoading,
  errorMessage,
  onSubmitSignIn,
  onOpenCreateAccount,
  onContinueAsGuest,
  onBack,
  backLabel = "Back"
}: SignInScreenProps) {
  const emailId = useId();
  const passwordId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError("Enter both your email address and password.");
      return;
    }
    if (!SIMPLE_EMAIL_RE.test(trimmedEmail)) {
      setLocalError("Enter a valid email address.");
      return;
    }
    setLocalError(null);
    onSubmitSignIn(trimmedEmail, password);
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
      <div className="br-auth-split">
        <div className="br-auth-hero-col">
          <div className="br-brand">
            <BrandLogoMark />
            <span className="br-brand-text" style={{ color: "var(--ink)" }}>
              BriefReady
            </span>
          </div>
          <h1 className="br-landing-title">
            Turn unclear client requests into clear project briefs.
          </h1>
          <p className="br-start-lead">Plan. Clarify. Deliver.</p>
          <HeroWorkspaceArt />
        </div>

        <section className="br-auth-card" aria-labelledby="signin-heading">
          <div className="br-auth-mode-switch" role="group" aria-label="Account mode">
            <button type="button" className="br-auth-switch-btn is-active" aria-pressed="true">
              Sign in
            </button>
            <button
              type="button"
              className="br-auth-switch-btn"
              disabled={isLoading}
              onClick={onOpenCreateAccount}
            >
              Create account
            </button>
          </div>

          <div>
            <h2 id="signin-heading" className="br-panel-title">
              Welcome Back
            </h2>
            <p className="br-panel-desc">
              Sign in to view and save your website project briefs across sessions.
            </p>
          </div>

          {displayedError && <Notice tone="error" message={displayedError} />}

          <form className="br-screen-stack" onSubmit={handleSubmit} noValidate>
            <Field id={emailId} label="Email address" required>
              {({ inputId, describedBy }) => (
                <input
                  id={inputId}
                  type="email"
                  className="br-text-input"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  aria-describedby={describedBy}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                />
              )}
            </Field>

            <Field id={passwordId} label="Password" required>
              {({ inputId, describedBy }) => (
                <div className="br-password-row">
                  <input
                    id={inputId}
                    type={showPassword ? "text" : "password"}
                    className="br-text-input"
                    autoComplete="current-password"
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
                    {showPassword ? "Hide" : "Show password"}
                  </Button>
                </div>
              )}
            </Field>

            <div className="br-auth-submit-stack">
              <Button type="submit" variant="primary" icon="logIn" loading={isLoading}>
                Sign in
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isLoading}
                onClick={onContinueAsGuest}
              >
                Continue in guest mode (not saved)
              </Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
