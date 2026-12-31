import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('FoodFlow ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-[#FAF8F5] text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-stone-200 rounded-2xl p-8">
            <h1 className="text-xl font-bold text-stone-900 mb-2">
              Something interrupted this view
            </h1>
            <p className="text-sm text-stone-600 mb-4 leading-relaxed">
              FoodFlow encountered a runtime or permission check error. Your cart and demo state remain safe.
            </p>
            <pre className="text-xs font-mono bg-stone-100 text-stone-700 p-3 rounded-lg overflow-x-auto mb-6">
              {this.state.message}
            </pre>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#E85D2A] rounded-lg hover:bg-[#D14C1B] transition-colors"
              >
                Retry view
              </button>
              <a
                href="/"
                className="px-4 py-2 text-sm font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50 transition-colors"
              >
                Return home
              </a>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
