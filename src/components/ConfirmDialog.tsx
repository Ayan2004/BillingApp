import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface PendingConfirm extends ConfirmOptions {
  resolve: (result: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setPending((prev) => {
        if (prev) prev.resolve(false);
        return { ...options, resolve };
      });
    });
  }, []);

  const handleClose = useCallback((accepted: boolean) => {
    setPending((prev) => {
      if (prev) prev.resolve(accepted);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pending) return;
    if (pending.variant === 'danger') {
      cancelBtnRef.current?.focus();
    } else {
      confirmBtnRef.current?.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, handleClose]);

  const isDanger = pending?.variant === 'danger';

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      {pending && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden="true"
            onClick={() => handleClose(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
          />

          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby="confirm-dialog-desc"
            className="relative z-10 w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                  isDanger
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : 'border-blue-200 bg-blue-50 text-blue-700'
                }`}
              >
                {isDanger ? (
                  <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
                ) : (
                  <HelpCircle className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <h2
                  id="confirm-dialog-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  {pending.title}
                </h2>
                <p
                  id="confirm-dialog-desc"
                  className="mt-1 text-sm text-slate-600 leading-relaxed"
                >
                  {pending.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleClose(false)}
                aria-label="Close confirmation dialog"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={() => handleClose(false)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                {pending.cancelLabel || 'Cancel'}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => handleClose(true)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isDanger
                    ? 'bg-red-600 hover:bg-red-700 focus-visible:outline-red-600'
                    : 'bg-blue-700 hover:bg-blue-800 focus-visible:outline-blue-700'
                }`}
              >
                {pending.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

/**
 * Returns an async confirmation prompt backed by the global ConfirmDialog.
 */
export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  return useCallback<ConfirmFn>(
    (options) => {
      if (ctx) return ctx(options);
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        return Promise.resolve(
          window.confirm(`${options.title}\n\n${options.description}`)
        );
      }
      return Promise.resolve(true);
    },
    [ctx]
  );
}
