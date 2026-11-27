import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen bg-[#0B0C10] text-[#F4F1EA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#131620] border border-white/12 rounded-xl p-6 space-y-4">
            <h1 className="font-display text-lg font-semibold text-[#D4A359]">
              ChessNova 3D Encountered an Error
            </h1>
            <p className="text-xs text-[#B8B4A9] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#111216] text-xs font-semibold cursor-pointer"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
