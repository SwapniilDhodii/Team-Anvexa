import { useId, useState } from "react";
import type { AccountUser, ProjectSummary } from "../../api/accountClient";
import type { TopBarSaveStatus } from "../shell/TopBar";
import { DashboardWelcomeArt } from "../art/Illustrations";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dialog } from "../ui/Dialog";
import { EmptyState } from "../ui/EmptyState";
import { Field } from "../ui/Field";
import { Icon } from "../ui/Icon";
import { Notice } from "../ui/Notice";
import { Select } from "../ui/Select";
import { StatusBadge } from "../ui/StatusBadge";

interface DashboardScreenProps {
  user: AccountUser | null;
  projects: ProjectSummary[];
  activeProjectId: string | null;
  searchQuery: string;
  sortBy: "updated" | "created" | "name";
  isLoading: boolean;
  errorMessage: string | null;
  saveStatus: TopBarSaveStatus;
  onChangeSearchQuery: (q: string) => void;
  onChangeSortBy: (sort: "updated" | "created" | "name") => void;
  onRefresh: () => void;
  onStartNewAnalysis: () => void;
  onRetrySave: () => void;
  onOpenProject: (projectId: string) => void;
  onRenameProject: (projectId: string, nextName: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenSignIn: () => void;
  onOpenCreateAccount: () => void;
}

function formatServerDate(isoString: string): string {
  if (!isoString) {
    return "Unknown";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

/**
 * Dashboard & My Briefs aligned with Panel 4: greeting banner with "+ New Analysis" CTA
 * and flat artwork, real stored count totals (0 when empty), search/sort filters, and
 * recent projects with real server counts, timestamps, Open, Rename, Duplicate, and Delete.
 */
export function DashboardScreen({
  user,
  projects,
  activeProjectId,
  searchQuery,
  sortBy,
  isLoading,
  errorMessage,
  saveStatus,
  onChangeSearchQuery,
  onChangeSortBy,
  onRefresh,
  onStartNewAnalysis,
  onRetrySave,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onOpenSignIn,
  onOpenCreateAccount
}: DashboardScreenProps) {
  const searchId = useId();
  const sortId = useId();
  const renameInputId = useId();

  const [renameTarget, setRenameTarget] = useState<ProjectSummary | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);

  if (!user) {
    return (
      <div className="br-screen-stack">
        <Card
          title="My briefs"
          description="Sign in to view your saved briefs across refreshes."
          headingId="dashboard-guest-heading"
        >
          <EmptyState
            title="Guest mode is active (memory only)"
            body="Guest analyses are not saved to the server. Sign in or create an account to keep saved projects and messages, or save a manual JSON session file on Review & Export."
            action={
              <div className="br-start-actions">
                <Button variant="primary" icon="logIn" onClick={onOpenSignIn}>
                  Sign in
                </Button>
                <Button variant="secondary" icon="user" onClick={onOpenCreateAccount}>
                  Create account
                </Button>
                <Button variant="ghost" icon="plus" onClick={onStartNewAnalysis}>
                  Start new analysis
                </Button>
              </div>
            }
          />
        </Card>
      </div>
    );
  }

  const totalConfirmed = projects.reduce((sum, p) => sum + p.confirmed_count, 0);
  const totalUnclear = projects.reduce((sum, p) => sum + p.unclear_count, 0);

  return (
    <div className="br-screen-stack">
      {saveStatus === "error" && (
        <Notice
          tone="error"
          title="Save failed"
          message="Your latest workspace edit could not be saved to your account."
          onRetry={onRetrySave}
          retryLabel="Save failed. Retry"
        />
      )}

      {errorMessage && (
        <Notice
          tone="error"
          title="Could not load saved briefs"
          message={errorMessage}
          onRetry={onRefresh}
        />
      )}

      <section className="br-dash-hero" aria-labelledby="dashboard-welcome-heading">
        <div className="br-start-hero">
          <h2 id="dashboard-welcome-heading" className="br-start-slogan">
            Welcome back, {user.name}!
          </h2>
          <p className="br-panel-copy">
            Turn client requests into quote-checked briefs. Counts and timestamps below reflect stored account projects.
          </p>
          <div className="br-start-actions">
            <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
              New Analysis
            </Button>
            <Button variant="secondary" size="sm" onClick={onRefresh} disabled={isLoading}>
              Refresh
            </Button>
          </div>
        </div>

        <DashboardWelcomeArt />
      </section>

      <div className="br-dash-stats-grid" aria-label="Account project totals">
        <div className="br-dash-stat-card">
          <span className="br-overview-numeral">{projects.length}</span>
          <span className="br-field-hint">Saved briefs</span>
        </div>
        <div className="br-dash-stat-card">
          <span className="br-overview-numeral">{totalConfirmed}</span>
          <StatusBadge status="confirmed" />
        </div>
        <div className="br-dash-stat-card">
          <span className="br-overview-numeral">{totalUnclear}</span>
          <StatusBadge status="unclear" />
        </div>
      </div>

      <section className="br-dash-section" aria-labelledby="dashboard-heading">
        <div className="item-top-row">
          <div>
            <h2 id="dashboard-heading" className="br-panel-title">
              Your Recent Projects
            </h2>
            <p className="br-panel-desc">
              Signed in as {user.name} ({user.email}).
            </p>
          </div>

          <div className="review-toolbar">
            <div className="br-search-input-wrap">
              <label htmlFor={searchId} className="sr-only">
                Search briefs by project or client name
              </label>
              <Icon name="search" size={16} />
              <input
                id={searchId}
                type="search"
                className="br-text-input br-search-input"
                placeholder="Search projects..."
                value={searchQuery}
                onChange={(e) => onChangeSearchQuery(e.target.value)}
              />
            </div>

            <Select
              id={sortId}
              label="Sort order"
              value={sortBy}
              options={[
                { value: "updated", label: "Last updated" },
                { value: "created", label: "Date created" },
                { value: "name", label: "Project name (A-Z)" }
              ]}
              onChange={(val) => onChangeSortBy(val as "updated" | "created" | "name")}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="br-summary-notice" role="status" aria-live="polite">
            <p>Loading saved projects...</p>
          </div>
        ) : projects.length === 0 ? (
          <EmptyState
            title={
              searchQuery.trim()
                ? "No saved briefs match your search"
                : "No saved briefs yet"
            }
            body={
              searchQuery.trim()
                ? "Clear your search filter to view your saved briefs."
                : "Start a new analysis to save a project brief and its conversation messages to your account."
            }
            action={
              <Button variant="primary" icon="plus" onClick={onStartNewAnalysis}>
                Start new analysis
              </Button>
            }
          />
        ) : (
          <div className="br-req-cards-stack">
            {projects.map((project) => {
              const isCurrent = project.id === activeProjectId;
              return (
                <Card
                  key={project.id}
                  ariaLabel={`Saved brief: ${project.name}`}
                  className={isCurrent ? "br-evidence-finding-card is-selected" : undefined}
                >
                  <div className="item-top-row">
                    <div className="item-badges">
                      <Icon name="fileText" size={16} />
                      <strong className="br-project-card-title">{project.name}</strong>
                      {isCurrent && <StatusBadge tone="accent">Currently open</StatusBadge>}
                      {project.client_name && (
                        <StatusBadge tone="neutral">Client: {project.client_name}</StatusBadge>
                      )}
                      {project.input_source && (
                        <StatusBadge tone="neutral">Source: {project.input_source}</StatusBadge>
                      )}
                    </div>

                    <div className="item-badges">
                      <StatusBadge status="confirmed">
                        {project.confirmed_count} Confirmed
                      </StatusBadge>
                      <StatusBadge status="unclear">
                        {project.unclear_count} Unclear
                      </StatusBadge>
                      <StatusBadge status="missing">
                        {project.missing_count} Missing
                      </StatusBadge>
                    </div>
                  </div>

                  <p className="br-field-hint">
                    Created: {formatServerDate(project.created_at)} · Last updated:{" "}
                    {formatServerDate(project.updated_at)}
                  </p>

                  <div className="item-actions">
                    <Button
                      variant="primary"
                      size="sm"
                      icon="folder"
                      onClick={() => onOpenProject(project.id)}
                    >
                      Open
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRenameTarget(project);
                        setRenameDraft(project.name);
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onDuplicateProject(project.id)}
                    >
                      Duplicate
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash"
                      onClick={() => setDeleteTarget(project)}
                    >
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Dialog
        open={renameTarget !== null}
        title="Rename saved project"
        onClose={() => setRenameTarget(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!renameDraft.trim()}
              onClick={() => {
                if (renameTarget && renameDraft.trim()) {
                  onRenameProject(renameTarget.id, renameDraft.trim());
                  setRenameTarget(null);
                }
              }}
            >
              Save name
            </Button>
          </>
        }
      >
        <Field id={renameInputId} label="Project name" required>
          {({ inputId, describedBy }) => (
            <input
              id={inputId}
              type="text"
              className="br-text-input"
              value={renameDraft}
              aria-describedby={describedBy}
              onChange={(e) => setRenameDraft(e.target.value)}
            />
          )}
        </Field>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        title="Delete saved brief?"
        onClose={() => setDeleteTarget(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon="trash"
              onClick={() => {
                if (deleteTarget) {
                  onDeleteProject(deleteTarget.id);
                  setDeleteTarget(null);
                }
              }}
            >
              Confirm delete
            </Button>
          </>
        }
      >
        <p className="br-panel-copy">
          Deleting <strong>{deleteTarget?.name}</strong> permanently removes this saved project and its saved conversation from your account.
        </p>
      </Dialog>
    </div>
  );
}
