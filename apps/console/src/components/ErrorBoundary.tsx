import { Component, type ErrorInfo, type ReactNode } from "react";
import * as Sentry from "@sentry/react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@dentiva/ui";

export interface ErrorBoundaryProps {
  children: ReactNode;
  onReload?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(error: Error, info: ErrorInfo): void {
    Sentry.captureException(error, {
      extra: { componentStack: info.componentStack },
    });
    console.error("[ErrorBoundary] Kesalahan tak terduga:", error, info.componentStack);
  }

  private handleReload = (): void => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  public override render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-12 text-center"
      >
        <div className="max-w-md rounded-xl border border-border bg-surface p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-[var(--color-danger)]">
            <AlertTriangle className="h-6 w-6" aria-hidden />
          </div>
          <h1 className="text-lg font-semibold text-text-primary">
            Terjadi kesalahan pada halaman
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            Maaf, Dentiva Console mengalami kendala tak terduga. Silakan muat ulang halaman untuk melanjutkan.
          </p>
          <div className="mt-6 flex justify-center">
            <Button type="button" onClick={this.handleReload}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              Muat Ulang
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
