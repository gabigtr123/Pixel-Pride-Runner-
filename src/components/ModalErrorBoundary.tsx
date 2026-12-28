import React from 'react';

interface ModalErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface ModalErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolates lazy-loaded modal chunk or render failures so a flaky network/offline chunk
 * error never blanks the live game canvas.
 */
export class ModalErrorBoundary extends React.Component<
  ModalErrorBoundaryProps,
  ModalErrorBoundaryState
> {
  public state: ModalErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ModalErrorBoundaryState {
    return { hasError: true };
  }

  public override componentDidCatch(): void {
    // Error state is handled via the recovery overlay below.
  }

  private handleRecover = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  public override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md modal-safe-area"
          role="alertdialog"
          aria-modal="true"
          aria-label="Menu failed to load"
        >
          <div className="v8-glass rounded-2xl p-5 max-w-sm w-full text-center flex flex-col items-center gap-3">
            <p className="font-pixel-display text-xs text-[#FFE05C]">MENU LOAD FAILED</p>
            <p className="font-pixel-ui text-[11px] text-slate-300">
              Connection dropped while opening this menu.
            </p>
            <button
              type="button"
              onClick={this.handleRecover}
              className="v8-btn-play px-4 py-2 rounded-xl font-pixel-display text-[10px] cursor-pointer"
            >
              CONTINUE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
