import { Cloud, Database, FileText, ShieldCheck } from 'lucide-react';
import type { LegacyLocalBackup } from '../utils/storage';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  errorMessage: string;
  legacyLocalBackup: LegacyLocalBackup | null;
}

export function AuthGate({
  onSignIn,
  signingIn,
  errorMessage,
  legacyLocalBackup,
}: AuthGateProps) {
  return (
    <div className="min-h-screen bg-slate-100/80 flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-xs space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
            <Cloud className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            TallyBill Studio
          </h1>
          <p className="text-sm text-slate-600">
            Sign in with Google to sync your TallyPrime A4 tax invoices, party ledgers, and company
            profile privately with Cloud Firestore.
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs text-slate-700">
          <div className="flex items-start gap-2.5">
            <Database className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Cloud Firestore Sync:</strong> Access your saved bills and customers across
              devices in real time (billapp-44b92).
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>Private Workspace:</strong> Protected by Firebase Authentication and per-user
              Firestore security rules.
            </span>
          </div>
        </div>

        {legacyLocalBackup && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
            <FileText className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-semibold">Local browser data detected</div>
              <div className="mt-0.5">
                {legacyLocalBackup.invoices.length}{' '}
                {legacyLocalBackup.invoices.length === 1 ? 'bill' : 'bills'} and{' '}
                {legacyLocalBackup.customers.length}{' '}
                {legacyLocalBackup.customers.length === 1 ? 'customer' : 'customers'} saved in this
                browser will migrate to your Firebase database automatically after sign-in.
              </div>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <button
          type="button"
          onClick={() => void onSignIn()}
          disabled={signingIn}
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          <span>{signingIn ? 'Signing in with Google...' : 'Continue with Google'}</span>
        </button>
      </div>
    </div>
  );
}
