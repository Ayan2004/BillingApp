import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FileDown,
  FileUp,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CompanyProfile,
  Customer,
  Invoice,
  PrintConfig,
} from '../types/billing';
import { computeInvoiceTotals, formatMoney, formatTallyDate } from '../utils/calculations';
import {
  exportBackupJson,
  parseBackupJson,
  type FullBackupPayload,
  type LegacyLocalBackup,
} from '../utils/storage';

interface SavedBillsViewProps {
  invoices: Invoice[];
  activeInvoiceId: string;
  company: CompanyProfile;
  customers: Customer[];
  config: PrintConfig;
  syncStatusLabel?: string;
  legacyLocalBackup?: LegacyLocalBackup | null;
  migratingLegacy?: boolean;
  onMigrateLegacyLocal?: () => Promise<void>;
  onLoadInvoice: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (id: string) => void;
  onDownloadPdf: (invoice: Invoice) => void;
  onPrintInvoice: (invoice: Invoice) => void;
  onImportBackup: (payload: FullBackupPayload) => Promise<void> | void;
  onCreateNew: () => void;
}

export function SavedBillsView({
  invoices,
  activeInvoiceId,
  company,
  customers,
  config,
  syncStatusLabel = 'Synced to Cloud Firestore (billapp-44b92)',
  legacyLocalBackup,
  migratingLegacy = false,
  onMigrateLegacyLocal,
  onLoadInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onDownloadPdf,
  onPrintInvoice,
  onImportBackup,
  onCreateNew,
}: SavedBillsViewProps) {
  const [query, setQuery] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = invoices.filter((inv) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      inv.voucherNo.toLowerCase().includes(q) ||
      inv.buyerName.toLowerCase().includes(q) ||
      inv.buyerGstin.toLowerCase().includes(q) ||
      inv.buyerState.toLowerCase().includes(q)
    );
  });

  const totalBilledValue = filtered.reduce((sum, inv) => {
    const calc = computeInvoiceTotals(inv, company.stateCode, config);
    return sum + calc.grandTotal;
  }, 0);

  const handleExportJson = () => {
    const json = exportBackupJson(company, config, customers, invoices);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tallybill_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed) {
        setImportMessage('Invalid backup file format.');
      } else {
        await onImportBackup(parsed);
        setImportMessage(
          `Restored ${parsed.invoices.length} bills and ${parsed.customers.length} customers to Cloud Firestore.`
        );
      }
    } catch {
      setImportMessage('Could not import the selected backup to Cloud Firestore.');
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Saved Bills Register
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {invoices.length} saved {invoices.length === 1 ? 'bill' : 'bills'} ·{' '}
            {syncStatusLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileDown className="h-4 w-4" aria-hidden="true" />
            <span>Export JSON Backup</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileUp className="h-4 w-4" aria-hidden="true" />
            <span>Import Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {importMessage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          {importMessage}
        </div>
      )}

      {legacyLocalBackup && onMigrateLegacyLocal && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <div>
            <span className="font-semibold">Local browser data found:</span>{' '}
            {legacyLocalBackup.invoices.length}{' '}
            {legacyLocalBackup.invoices.length === 1 ? 'bill' : 'bills'} and{' '}
            {legacyLocalBackup.customers.length}{' '}
            {legacyLocalBackup.customers.length === 1 ? 'customer' : 'customers'} from before
            Firebase sync can be merged into your Cloud Firestore database.
          </div>
          <button
            type="button"
            onClick={() => void onMigrateLegacyLocal()}
            disabled={migratingLegacy}
            className="rounded-lg bg-amber-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
          >
            {migratingLegacy ? 'Migrating...' : 'Migrate Local Data to Firebase'}
          </button>
        </div>
      )}

      {/* Search & Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by invoice no., customer name, GSTIN, or state..."
            aria-label="Search saved bills"
            className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div className="text-sm text-slate-600">
          Showing <span className="font-semibold text-slate-900">{filtered.length}</span>{' '}
          {filtered.length === 1 ? 'bill' : 'bills'} · Total Value:{' '}
          <span className="font-mono-num font-bold text-slate-900">
            {config.currencySymbol} {formatMoney(totalBilledValue, config.numberSystem)}
          </span>
        </div>
      </div>

      {/* Table or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {invoices.length === 0 ? 'No saved bills yet' : 'No matching invoices found'}
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            {invoices.length === 0
              ? 'Create your first TallyPrime A4 tax invoice and save it directly to your Firebase Cloud Firestore database.'
              : 'Try clearing or adjusting your search query.'}
          </p>
          {invoices.length === 0 && (
            <button
              type="button"
              onClick={onCreateNew}
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Create First Invoice
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3">Invoice No.</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Buyer (Party)</th>
                <th className="px-4 py-3">State / GSTIN</th>
                <th className="px-4 py-3 text-right">Taxable</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((inv) => {
                const calc = computeInvoiceTotals(inv, company.stateCode, config);
                const isActive = inv.id === activeInvoiceId;
                return (
                  <tr
                    key={inv.id}
                    className={`hover:bg-slate-50 transition-colors ${
                      isActive ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                      {inv.voucherNo}
                      {isActive && (
                        <span className="ml-2 text-xs font-sans font-medium text-blue-700">
                          Editing
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatTallyDate(inv.voucherDate)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {inv.buyerName || 'Walk-in Customer'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {inv.items.length} {inv.items.length === 1 ? 'item' : 'items'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{inv.buyerState}</div>
                      {inv.buyerGstin && (
                        <div className="font-mono text-slate-500">{inv.buyerGstin}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-slate-700 whitespace-nowrap">
                      {config.currencySymbol}{' '}
                      {formatMoney(calc.totalTaxableValue, config.numberSystem)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900 whitespace-nowrap">
                      {config.currencySymbol}{' '}
                      {formatMoney(calc.grandTotal, config.numberSystem)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadInvoice(inv)}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadPdf(inv)}
                          aria-label={`Download PDF for ${inv.voucherNo}`}
                          title="Download A4 PDF"
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrintInvoice(inv)}
                          aria-label={`Print ${inv.voucherNo}`}
                          title="Print A4"
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateInvoice(inv)}
                          aria-label={`Duplicate ${inv.voucherNo}`}
                          title="Duplicate Bill"
                          className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvoice(inv.id)}
                          aria-label={`Delete ${inv.voucherNo}`}
                          title="Delete Bill"
                          className="rounded border border-slate-200 p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
