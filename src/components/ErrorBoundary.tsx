import React from 'react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0A0B0E] text-[#F3F4F6] flex items-center justify-center px-4">
          <div className="max-w-md w-full bg-[#13161F] border border-[#232734] rounded-lg p-8 text-center space-y-4">
            <p className="text-xs font-mono uppercase tracking-widest text-brand-champagne">Application Error</p>
            <h1 className="text-xl font-semibold">Something went wrong</h1>
            <p className="text-sm text-[#9CA3AF]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 rounded-md bg-brand-champagne text-[#0A0B0E] text-sm font-semibold"
            >
              Reload Kanavugal Academy
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.clear();
                } catch { /* ignore */ }
                window.location.href = '/login';
              }}
              className="w-full py-2.5 rounded-md bg-[#0A0B0E] border border-[#232734] text-sm text-[#9CA3AF]"
            >
              Clear local browser data &amp; sign in again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
