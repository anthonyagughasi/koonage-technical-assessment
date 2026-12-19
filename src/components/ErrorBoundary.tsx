import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let displayMessage = 'Something went wrong while loading this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        displayMessage = parsed.error.includes('Quota exceeded')
          ? 'Daily Firestore usage quota has been reached. Quota resets at midnight Pacific time.'
          : parsed.error.includes('Missing or insufficient permissions')
            ? `Access denied (${parsed.operationType || 'read'} on ${parsed.path || 'resource'}). Please verify your account permissions.`
            : parsed.error;
      }
    } catch {
      if (error.message) {
        displayMessage = error.message;
      }
    }
    return { hasError: true, message: displayMessage };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-porcelain-50 p-6 text-midnight-950">
          <div className="w-full max-w-md rounded-lg border border-porcelain-200 bg-white p-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h1 className="font-display text-lg font-semibold text-midnight-950">
                  Unable to display this screen
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {this.state.message}
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-5 inline-flex rounded-md bg-electric-400 px-4 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500"
                >
                  Reload application
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
