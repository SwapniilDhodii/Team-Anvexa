import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./Button";
import { Card } from "./Card";
import { Notice } from "./Notice";

interface ErrorBoundaryProps {
  screenLabel?: string;
  onRetry?: () => void;
  onBackToStart: () => void;
  resetKey?: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Screen-level React ErrorBoundary providing working "Try again" and "Back to start" actions
 * without writing any logs to console.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(_error: Error, _errorInfo: ErrorInfo) {
    // Deliberately quiet to keep src free of console.* per D7.
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onRetry?.();
  };

  private handleBackToStart = () => {
    this.setState({ hasError: false });
    this.props.onBackToStart();
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const labelText = this.props.screenLabel
      ? `This part of ${this.props.screenLabel} hit an unexpected display problem.`
      : "This screen hit an unexpected display problem.";

    return (
      <div className="br-error-boundary">
        <Card title="Could not show this screen" headingId="error-boundary-heading">
          <div className="br-screen-stack">
            <Notice
              tone="error"
              message={`${labelText} Your entered request remains untouched in memory.`}
            />
            <div className="br-start-actions">
              <Button variant="primary" onClick={this.handleRetry}>
                Try again
              </Button>
              <Button variant="secondary" icon="arrowLeft" onClick={this.handleBackToStart}>
                Back to start
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }
}
