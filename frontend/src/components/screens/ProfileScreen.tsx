import { useId, useState } from "react";
import type { AccountUser } from "../../api/accountClient";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dialog } from "../ui/Dialog";
import { Field } from "../ui/Field";
import { Notice } from "../ui/Notice";

interface ProfileScreenProps {
  user: AccountUser | null;
  isLoading: boolean;
  errorMessage: string | null;
  onSignOut: () => void;
  onDeleteAccount: (confirmEmail: string) => void;
  onOpenSignIn: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "U";
  }
  const first = parts[0]?.[0] ?? "U";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}

/**
 * Profile & Account screen aligned with Panel 13 card layout: initial avatar badge,
 * read-only stored account details, sign out, and email-confirmed deletion.
 * Omits unbacked Preferences, Language, or Auto-save switches.
 */
export function ProfileScreen({
  user,
  isLoading,
  errorMessage,
  onSignOut,
  onDeleteAccount,
  onOpenSignIn
}: ProfileScreenProps) {
  const confirmEmailId = useId();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [typedEmail, setTypedEmail] = useState("");

  if (!user) {
    return (
      <div className="br-screen-stack">
        <Card
          title="Profile"
          description="You are currently browsing in guest mode."
          headingId="profile-guest-heading"
        >
          <p className="br-panel-copy">
            No account is signed in. Briefs you create in guest mode remain only in browser memory.
          </p>
          <div className="br-new-actions">
            <Button variant="primary" icon="logIn" onClick={onOpenSignIn}>
              Sign in
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const emailMatches =
    typedEmail.trim().toLowerCase() === user.email.trim().toLowerCase();

  return (
    <div className="br-screen-stack">
      {errorMessage && <Notice tone="error" message={errorMessage} />}

      <Card
        title="Profile Information"
        description="Read-only account identity details stored on the BriefReady server."
        headingId="profile-heading"
      >
        <div className="br-profile-avatar-row">
          <div className="br-profile-avatar-circle" aria-hidden="true">
            {getInitials(user.name)}
          </div>
          <div>
            <strong className="br-project-card-title">{user.name}</strong>
            <p className="br-field-hint">{user.email}</p>
          </div>
        </div>

        <dl className="br-brief-preview-list">
          <div className="br-brief-preview-row">
            <dt className="br-brief-preview-term">Name</dt>
            <dd className="br-brief-preview-val">{user.name}</dd>
          </div>
          <div className="br-brief-preview-row">
            <dt className="br-brief-preview-term">Email</dt>
            <dd className="br-brief-preview-val">{user.email}</dd>
          </div>
          <div className="br-brief-preview-row">
            <dt className="br-brief-preview-term">Created</dt>
            <dd className="br-brief-preview-val">{user.created_at}</dd>
          </div>
        </dl>

        <div className="br-new-actions">
          <Button variant="secondary" icon="logOut" loading={isLoading} onClick={onSignOut}>
            Sign out
          </Button>
          <Button
            variant="danger"
            icon="trash"
            disabled={isLoading}
            onClick={() => {
              setTypedEmail("");
              setDeleteDialogOpen(true);
            }}
          >
            Delete account
          </Button>
        </div>
      </Card>

      <Dialog
        open={deleteDialogOpen}
        title="Delete your account?"
        onClose={() => setDeleteDialogOpen(false)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon="trash"
              disabled={!emailMatches || isLoading}
              onClick={() => {
                if (emailMatches) {
                  setDeleteDialogOpen(false);
                  onDeleteAccount(typedEmail.trim());
                }
              }}
            >
              Permanently delete account
            </Button>
          </>
        }
      >
        <div className="br-screen-stack">
          <p className="br-panel-copy">
            This permanently deletes your account, all saved projects, and all saved messages. Type your email address <strong>{user.email}</strong> to confirm.
          </p>
          <Field id={confirmEmailId} label="Confirm email address" required>
            {({ inputId, describedBy }) => (
              <input
                id={inputId}
                type="email"
                className="br-text-input"
                placeholder={user.email}
                value={typedEmail}
                aria-describedby={describedBy}
                onChange={(e) => setTypedEmail(e.target.value)}
              />
            )}
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
