import { Cloud, LogOut, Plus } from 'lucide-react';
import type { AppView } from '../types/billing';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewInvoice: () => void;
  savedBillsCount: number;
  customersCount: number;
  userEmail: string;
  userName?: string | null;
  syncStatusLabel?: string;
  onSignOut: () => void;
}

export function TopBar({
  activeView,
  onSelectView,
  onNewInvoice,
  savedBillsCount,
  customersCount,
  userEmail,
  userName,
  syncStatusLabel = 'Firestore Live',
  onSignOut,
}: TopBarProps) {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'studio', label: 'Invoice Studio' },
    { id: 'bills', label: `Saved Bills (${savedBillsCount})` },
    { id: 'customers', label: `Customers (${customersCount})` },
    { id: 'company', label: 'Company & Bank' },
  ];

  return (
    <header className="no-print md:sticky md:top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-y-2.5 gap-x-4 px-4 sm:px-6 py-3">
        <button
          type="button"
          onClick={() => onSelectView('studio')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          TallyBill Studio
        </button>

        <div className="order-2 md:order-3 flex items-center gap-2 shrink-0">
          <span
            title={`Signed in as ${userEmail}`}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 whitespace-nowrap"
          >
            <Cloud className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>{syncStatusLabel}</span>
          </span>

          <span
            title={userEmail}
            className="hidden xl:inline-block max-w-[170px] truncate text-xs text-slate-600"
          >
            {userName || userEmail}
          </span>

          <button
            type="button"
            onClick={onSignOut}
            title={`Sign out (${userEmail})`}
            aria-label={`Sign out (${userEmail})`}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>

          <button
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Invoice</span>
          </button>
        </div>

        <nav
          aria-label="Primary navigation"
          className="order-3 md:order-2 flex w-full md:w-auto items-center gap-5 sm:gap-6 overflow-x-auto border-t border-slate-100 pt-2 md:border-t-0 md:pt-0"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'text-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 md:-bottom-[13px] h-0.5 bg-blue-700"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
