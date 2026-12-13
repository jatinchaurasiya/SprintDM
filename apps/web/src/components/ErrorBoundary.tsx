import { Component, type ReactNode } from 'react';

/**
 * Last-resort boundary: a render error (e.g. a lazy chunk purged by a
 * service-worker update while this tab was open) shows a recovery screen
 * instead of a permanent blank page. Reloading fetches the current shell.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-body px-6 text-center text-primary">
        <p className="text-lg font-semibold">Something went wrong</p>
        <p className="max-w-sm text-sm text-secondary">
          This view failed to load — usually because the app updated while it
          was open. Reload to get the latest version.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-brand-500 px-5 py-2.5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
        >
          Reload SprintDm
        </button>
      </div>
    );
  }
}
