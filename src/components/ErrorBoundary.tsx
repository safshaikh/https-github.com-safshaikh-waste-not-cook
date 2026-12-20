/**
 * React ErrorBoundary component capturing runtime and structured Firestore permission
 * errors with an accessible recovery view.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { logFunctionCall } from '../utils/structuredLogger';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  /**
   * Derives error state when a descendant component throws.
   */
  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  /**
   * Logs caught component exceptions in structured JSON format.
   */
  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    logFunctionCall({
      functionName: 'ErrorBoundary.componentDidCatch',
      moduleName: 'ErrorBoundary',
      inputSummary: { componentStackLength: errorInfo.componentStack?.length || 0 },
      status: 'failed',
      errorMessage: error.message,
    });
  }

  /**
   * Resets the error boundary state so the user can retry without losing context.
   */
  private handleReset = (): void => {
    logFunctionCall({
      functionName: 'ErrorBoundary.handleReset',
      moduleName: 'ErrorBoundary',
      inputSummary: {},
      status: 'completed',
    });
    this.setState({ hasError: false, errorMessage: '' });
  };

  /**
   * Renders children normally or displays a clean recovery panel when an error occurs.
   */
  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendlyMessage = this.state.errorMessage;
    try {
      const parsed = JSON.parse(this.state.errorMessage) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && parsed.error) {
        friendlyMessage = `Database ${parsed.operationType || 'access'} failed on ${
          parsed.path || 'collection'
        }: ${parsed.error}`;
      }
    } catch {
      // Keep raw message if not JSON
    }

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 text-red-700 mb-3">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h1 className="text-lg font-semibold">Something interrupted your kitchen workspace</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-6 break-words">
            {friendlyMessage}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Reload Workspace
          </button>
        </div>
      </div>
    );
  }
}
