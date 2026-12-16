import { useEffect, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileEdit,
  Printer,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { CompanyProfileView } from './components/CompanyProfileView';
import { CustomersView } from './components/CustomersView';
import { InvoiceEditor } from './components/InvoiceEditor';
import { PrintConfigDrawer } from './components/PrintConfigDrawer';
import { SavedBillsView } from './components/SavedBillsView';
import { TallyInvoicePreview } from './components/TallyInvoicePreview';
import { TopBar } from './components/TopBar';
import type {
  AppView,
  CompanyProfile,
  Customer,
  Invoice,
  PrintConfig,
} from './types/billing';
import { createBlankInvoice, generateNextVoucherNo } from './utils/defaults';
import { generateTallyA4Pdf } from './utils/pdfGenerator';
import {
  loadActiveInvoiceId,
  loadCompanyProfile,
  loadCustomers,
  loadInvoices,
  loadPrintConfig,
  saveActiveInvoiceId,
  saveCompanyProfile,
  saveCustomers,
  saveInvoices,
  savePrintConfig,
  type FullBackupPayload,
} from './utils/storage';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('studio');
  const [company, setCompany] = useState<CompanyProfile>(() => loadCompanyProfile());
  const [printConfig, setPrintConfig] = useState<PrintConfig>(() => loadPrintConfig());
  const [customers, setCustomers] = useState<Customer[]>(() => loadCustomers());
  const [invoices, setInvoices] = useState<Invoice[]>(() => loadInvoices());

  const [draftInvoice, setDraftInvoice] = useState<Invoice>(() => {
    const all = loadInvoices();
    const savedActiveId = loadActiveInvoiceId();
    const matched = all.find((inv) => inv.id === savedActiveId) ?? all[0];
    return matched ?? createBlankInvoice(all, company.state, company.stateCode);
  });

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(72);
  const [mobileStudioPane, setMobileStudioPane] = useState<'editor' | 'preview'>('editor');
  const [saveToast, setSaveToast] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Sync persistent stores whenever core collections change
  useEffect(() => {
    saveInvoices(invoices);
  }, [invoices]);

  useEffect(() => {
    saveCustomers(customers);
  }, [customers]);

  useEffect(() => {
    saveCompanyProfile(company);
  }, [company]);

  useEffect(() => {
    savePrintConfig(printConfig);
  }, [printConfig]);

  useEffect(() => {
    saveActiveInvoiceId(draftInvoice.id);
  }, [draftInvoice.id]);

  // Tally F12 shortcut to open/close Print Configuration
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F12') {
        e.preventDefault();
        setIsConfigOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isConfigOpen) {
        setIsConfigOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isConfigOpen]);

  const showToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(''), 2800);
  };

  const handleDraftChange = (next: Invoice) => {
    setDraftInvoice(next);
    setHasUnsavedChanges(true);
  };

  const handleSaveCurrentBill = () => {
    const now = new Date().toISOString();
    const stamped: Invoice = { ...draftInvoice, updatedAt: now };
    setDraftInvoice(stamped);
    setInvoices((prev) => {
      const idx = prev.findIndex((i) => i.id === stamped.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = stamped;
        return copy;
      }
      return [stamped, ...prev];
    });
    setHasUnsavedChanges(false);
    showToast('Bill saved to LocalStorage & Cookies');
  };

  const handleNewInvoice = () => {
    const blank = createBlankInvoice(invoices, company.state, company.stateCode);
    setDraftInvoice(blank);
    setHasUnsavedChanges(true);
    setActiveView('studio');
    setMobileStudioPane('editor');
  };

  const handleLoadInvoice = (inv: Invoice) => {
    setDraftInvoice(inv);
    setHasUnsavedChanges(false);
    setActiveView('studio');
  };

  const handleDuplicateInvoice = (inv: Invoice) => {
    const now = new Date().toISOString();
    const dup: Invoice = {
      ...inv,
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      voucherNo: generateNextVoucherNo(invoices),
      voucherDate: now.slice(0, 10),
      createdAt: now,
      updatedAt: now,
    };
    setInvoices((prev) => [dup, ...prev]);
    setDraftInvoice(dup);
    setHasUnsavedChanges(false);
    setActiveView('studio');
    showToast(`Duplicated as ${dup.voucherNo}`);
  };

  const handleDeleteInvoice = (id: string) => {
    setInvoices((prev) => prev.filter((i) => i.id !== id));
    if (draftInvoice.id === id) {
      const remaining = invoices.filter((i) => i.id !== id);
      if (remaining.length > 0) {
        setDraftInvoice(remaining[0]);
      } else {
        setDraftInvoice(createBlankInvoice([], company.state, company.stateCode));
      }
    }
  };

  const handleSaveCustomer = (customer: Customer) => {
    setCustomers((prev) => {
      const idx = prev.findIndex((c) => c.id === customer.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = customer;
        return copy;
      }
      return [customer, ...prev];
    });
  };

  const handleDeleteCustomer = (id: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveBuyerAsCustomer = (inv: Invoice) => {
    const now = new Date().toISOString();
    const existing = customers.find(
      (c) =>
        c.id === inv.customerId ||
        (inv.buyerGstin && c.gstin === inv.buyerGstin) ||
        c.name.toLowerCase() === inv.buyerName.trim().toLowerCase()
    );
    const custRecord: Customer = {
      id: existing?.id ?? `cust-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: inv.buyerName.trim(),
      gstin: inv.buyerGstin.trim(),
      state: inv.buyerState,
      stateCode: inv.buyerStateCode,
      address: inv.buyerAddress,
      phone: existing?.phone ?? '',
      email: existing?.email ?? '',
      pan: inv.buyerGstin.length >= 12 ? inv.buyerGstin.slice(2, 12) : existing?.pan ?? '',
      shippingSameAsBilling: inv.consigneeSameAsBuyer,
      shippingName: inv.consigneeName,
      shippingAddress: inv.consigneeAddress,
      shippingState: inv.consigneeState,
      shippingStateCode: inv.consigneeStateCode,
      notes: existing?.notes ?? '',
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    handleSaveCustomer(custRecord);
    setDraftInvoice((prev) => ({ ...prev, customerId: custRecord.id }));
  };

  const handleBillCustomer = (cust: Customer) => {
    const blank = createBlankInvoice(invoices, company.state, company.stateCode);
    const populated: Invoice = {
      ...blank,
      customerId: cust.id,
      buyerName: cust.name,
      buyerAddress: cust.address,
      buyerGstin: cust.gstin,
      buyerState: cust.state,
      buyerStateCode: cust.stateCode,
      placeOfSupply: cust.state,
      consigneeSameAsBuyer: cust.shippingSameAsBilling,
      consigneeName: cust.shippingSameAsBilling ? cust.name : cust.shippingName || cust.name,
      consigneeAddress: cust.shippingSameAsBilling
        ? cust.address
        : cust.shippingAddress || cust.address,
      consigneeGstin: cust.gstin,
      consigneeState: cust.shippingSameAsBilling
        ? cust.state
        : cust.shippingState || cust.state,
      consigneeStateCode: cust.shippingSameAsBilling
        ? cust.stateCode
        : cust.shippingStateCode || cust.stateCode,
    };
    setDraftInvoice(populated);
    setHasUnsavedChanges(true);
    setActiveView('studio');
    setMobileStudioPane('editor');
  };

  const handleDownloadPdf = (inv: Invoice) => {
    generateTallyA4Pdf(inv, company, printConfig);
    showToast(`Exported ${inv.voucherNo}.pdf`);
  };

  const handlePrintInvoice = (inv: Invoice) => {
    if (inv.id !== draftInvoice.id) {
      setDraftInvoice(inv);
      setActiveView('studio');
      setTimeout(() => window.print(), 120);
    } else {
      window.print();
    }
  };

  const handleImportBackup = (payload: FullBackupPayload) => {
    setCompany(payload.company);
    setPrintConfig(payload.printConfig);
    setCustomers(payload.customers);
    setInvoices(payload.invoices);
    if (payload.invoices.length > 0) {
      setDraftInvoice(payload.invoices[0]);
    }
  };

  const isCurrentSaved = invoices.some((i) => i.id === draftInvoice.id);

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      <TopBar
        activeView={activeView}
        onSelectView={(view) => {
          setIsConfigOpen(false);
          setActiveView(view);
        }}
        onNewInvoice={handleNewInvoice}
        savedBillsCount={invoices.length}
        customersCount={customers.length}
      />

      {activeView === 'studio' && (
        <main className="mx-auto max-w-[1440px]">
          {/* Studio Action Toolbar */}
          <div className="no-print border-b border-slate-200 bg-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="font-mono-num font-semibold text-slate-900 text-sm">
                {draftInvoice.voucherNo || 'Draft Invoice'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isCurrentSaved ? (hasUnsavedChanges ? 'Modified' : 'Saved') : 'Unsaved Draft'}</span>
              {saveToast && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {saveToast}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Mobile pane toggle */}
              <div className="flex lg:hidden items-center rounded-md border border-slate-300 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setMobileStudioPane('editor')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    mobileStudioPane === 'editor'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 640 && zoomPercent > 50) {
                      setZoomPercent(45);
                    }
                    setMobileStudioPane('preview');
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    mobileStudioPane === 'preview'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>A4 Preview</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsConfigOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Configure (F12)</span>
              </button>

              <button
                type="button"
                onClick={handleSaveCurrentBill}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Bill</span>
              </button>

              <button
                type="button"
                onClick={() => handlePrintInvoice(draftInvoice)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print A4</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadPdf(draftInvoice)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download A4 PDF</span>
              </button>
            </div>
          </div>

          {/* Two-Column Split: Left Voucher Editor | Right Live TallyPrime A4 Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 items-start">
            <div
              className={`no-print lg:col-span-5 p-4 sm:p-5 lg:max-h-[calc(100vh-115px)] lg:overflow-y-auto ${
                mobileStudioPane === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              <InvoiceEditor
                invoice={draftInvoice}
                customers={customers}
                company={company}
                config={printConfig}
                onChange={handleDraftChange}
                onSaveBuyerAsCustomer={handleSaveBuyerAsCustomer}
              />
            </div>

            <div
              className={`lg:col-span-7 lg:border-l lg:border-slate-200 bg-slate-200/70 p-4 sm:p-6 lg:max-h-[calc(100vh-115px)] lg:overflow-auto ${
                mobileStudioPane === 'editor' ? 'hidden lg:block' : 'block'
              }`}
            >
              {/* Preview Zoom Bar */}
              <div className="no-print mb-3 flex items-center justify-between text-xs text-slate-600">
                <span>A4 Portrait (210 mm × 297 mm) · TallyPrime Layout</span>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="zoom-select" className="text-slate-600">
                    Zoom:
                  </label>
                  <select
                    id="zoom-select"
                    value={zoomPercent}
                    onChange={(e) => setZoomPercent(Number(e.target.value))}
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-900"
                  >
                    <option value={45}>45% (Mobile)</option>
                    <option value={65}>65%</option>
                    <option value={72}>72% (Fit)</option>
                    <option value={85}>85%</option>
                    <option value={100}>100%</option>
                  </select>
                </div>
              </div>

              <TallyInvoicePreview
                invoice={draftInvoice}
                company={company}
                config={printConfig}
                zoomPercent={zoomPercent}
              />
            </div>
          </div>
        </main>
      )}

      {activeView === 'bills' && (
        <main className="no-print">
          <SavedBillsView
            invoices={invoices}
            activeInvoiceId={draftInvoice.id}
            company={company}
            customers={customers}
            config={printConfig}
            onLoadInvoice={handleLoadInvoice}
            onDuplicateInvoice={handleDuplicateInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onDownloadPdf={handleDownloadPdf}
            onPrintInvoice={handlePrintInvoice}
            onImportBackup={handleImportBackup}
            onCreateNew={handleNewInvoice}
          />
        </main>
      )}

      {activeView === 'customers' && (
        <main className="no-print">
          <CustomersView
            customers={customers}
            onSaveCustomer={handleSaveCustomer}
            onDeleteCustomer={handleDeleteCustomer}
            onBillCustomer={handleBillCustomer}
          />
        </main>
      )}

      {activeView === 'company' && (
        <main className="no-print">
          <CompanyProfileView company={company} onSave={setCompany} />
        </main>
      )}

      <PrintConfigDrawer
        isOpen={isConfigOpen}
        config={printConfig}
        onChange={setPrintConfig}
        onClose={() => setIsConfigOpen(false)}
      />
    </div>
  );
}
