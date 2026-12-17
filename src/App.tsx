import { useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileEdit,
  Loader2,
  Printer,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { CompanyProfileView } from './components/CompanyProfileView';
import { useConfirm } from './components/ConfirmDialog';
import { CustomersView } from './components/CustomersView';
import { InvoiceEditor } from './components/InvoiceEditor';
import { PrintConfigDrawer } from './components/PrintConfigDrawer';
import { SavedBillsView } from './components/SavedBillsView';
import { TallyInvoicePreview } from './components/TallyInvoicePreview';
import { TopBar } from './components/TopBar';
import { auth, googleProvider } from './firebase/config';
import type {
  AppView,
  CompanyProfile,
  Customer,
  Invoice,
  PrintConfig,
} from './types/billing';
import {
  createBlankInvoice,
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_PRINT_CONFIG,
  generateNextVoucherNo,
} from './utils/defaults';
import {
  deleteCustomerDoc,
  deleteInvoiceDoc,
  ensureUserWorkspaceInitialized,
  importFullBackupToFirestore,
  saveActiveInvoiceIdDoc,
  saveCompanyProfileDoc,
  saveCustomerDoc,
  saveInvoiceDoc,
  savePrintConfigDoc,
  subscribeToUserBillingData,
  type SyncMeta,
} from './utils/firebaseDb';
import { generateTallyA4Pdf } from './utils/pdfGenerator';
import type { FullBackupPayload } from './utils/storage';

function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in popup was closed before completing Google sign-in.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    default:
      return err instanceof Error ? err.message : 'Google sign-in failed.';
  }
}

export default function App() {
  const confirm = useConfirm();
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  const [cloudReady, setCloudReady] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [syncMeta, setSyncMeta] = useState<SyncMeta>({
    fromCache: false,
    hasPendingWrites: false,
  });

  const [activeView, setActiveView] = useState<AppView>('studio');
  const [company, setCompany] = useState<CompanyProfile>(DEFAULT_COMPANY_PROFILE);
  const [printConfig, setPrintConfig] = useState<PrintConfig>(DEFAULT_PRINT_CONFIG);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [draftInvoice, setDraftInvoice] = useState<Invoice>(() =>
    createBlankInvoice([], DEFAULT_COMPANY_PROFILE.state, DEFAULT_COMPANY_PROFILE.stateCode)
  );

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(72);
  const [mobileStudioPane, setMobileStudioPane] = useState<'editor' | 'preview'>('editor');
  const [saveToast, setSaveToast] = useState('');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const latestInvoicesRef = useRef<Invoice[]>([]);
  const latestCompanyRef = useRef<CompanyProfile>(DEFAULT_COMPANY_PROFILE);
  const latestActiveIdRef = useRef<string | null>(null);
  const configSaveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setSaveToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setSaveToast('');
      toastTimerRef.current = null;
    }, 3200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthLoading(false);
      if (!nextUser) {
        setCloudReady(false);
        setInvoices([]);
        setCustomers([]);
        setCompany(DEFAULT_COMPANY_PROFILE);
        setPrintConfig(DEFAULT_PRINT_CONFIG);
        setDraftInvoice(
          createBlankInvoice([], DEFAULT_COMPANY_PROFILE.state, DEFAULT_COMPANY_PROFILE.stateCode)
        );
        setHasUnsavedChanges(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let unsubscribeData: (() => void) | null = null;

    setCloudReady(false);
    setSyncError('');
    latestInvoicesRef.current = [];
    latestCompanyRef.current = DEFAULT_COMPANY_PROFILE;
    latestActiveIdRef.current = null;

    const startSync = async () => {
      try {
        await ensureUserWorkspaceInitialized(user.uid);
        if (cancelled) return;

        unsubscribeData = subscribeToUserBillingData(user.uid, {
          onInvoices: (nextInvoices, meta) => {
            if (cancelled) return;
            latestInvoicesRef.current = nextInvoices;
            setInvoices(nextInvoices);
            setSyncMeta(meta);
          },
          onCustomers: (nextCustomers, meta) => {
            if (cancelled) return;
            setCustomers(nextCustomers);
            setSyncMeta(meta);
          },
          onCompany: (nextCompany, meta) => {
            if (cancelled) return;
            latestCompanyRef.current = nextCompany;
            setCompany(nextCompany);
            setSyncMeta(meta);
          },
          onPrintConfig: (nextConfig, meta) => {
            if (cancelled) return;
            setPrintConfig(nextConfig);
            setSyncMeta(meta);
          },
          onActiveInvoiceId: (nextId) => {
            if (cancelled) return;
            latestActiveIdRef.current = nextId;
          },
          onInitialSyncReady: () => {
            if (cancelled) return;
            const all = latestInvoicesRef.current;
            const comp = latestCompanyRef.current;
            const activeId = latestActiveIdRef.current;
            const matched = all.find((inv) => inv.id === activeId) ?? all[0];
            setDraftInvoice(
              matched ?? createBlankInvoice(all, comp.state, comp.stateCode)
            );
            setHasUnsavedChanges(false);
            setCloudReady(true);
          },
          onError: (err) => {
            if (cancelled) return;
            setSyncError(err.message || 'Could not sync with Cloud Firestore.');
            setCloudReady(true);
          },
        });
      } catch (err) {
        if (cancelled) return;
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Could not initialize your Firebase database.'
        );
        setCloudReady(true);
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (unsubscribeData) unsubscribeData();
      if (configSaveTimerRef.current !== null) {
        window.clearTimeout(configSaveTimerRef.current);
        configSaveTimerRef.current = null;
      }
    };
  }, [user]);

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

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (configSaveTimerRef.current !== null && user) {
      window.clearTimeout(configSaveTimerRef.current);
      configSaveTimerRef.current = null;
      try {
        await savePrintConfigDoc(user.uid, printConfig);
      } catch {
        // ignore flush errors on sign out
      }
    }
    await signOut(auth);
  };

  const handleDraftChange = (next: Invoice) => {
    setDraftInvoice(next);
    setHasUnsavedChanges(true);
  };

  const handleSaveCurrentBill = async () => {
    if (!user) return;
    const isExisting = invoices.some((i) => i.id === draftInvoice.id);
    if (isExisting) {
      const ok = await confirm({
        title: `Save Edits to ${draftInvoice.voucherNo || 'Invoice'}?`,
        description: `This will update the existing saved invoice for ${
          draftInvoice.buyerName || 'Walk-in Customer'
        } in Cloud Firestore.`,
        confirmLabel: 'Save Changes',
        variant: 'primary',
      });
      if (!ok) return;
    }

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

    try {
      await Promise.all([
        saveInvoiceDoc(user.uid, stamped),
        saveActiveInvoiceIdDoc(user.uid, stamped.id),
      ]);
      setSyncError('');
      showToast('Bill saved to Cloud Firestore');
    } catch (err) {
      setHasUnsavedChanges(true);
      setSyncError(
        err instanceof Error ? err.message : 'Failed to save bill to Cloud Firestore.'
      );
    }
  };

  const handleNewInvoice = async () => {
    if (hasUnsavedChanges) {
      const ok = await confirm({
        title: 'Discard Unsaved Changes?',
        description: `You have unsaved edits on ${
          draftInvoice.voucherNo || 'the current draft'
        }. Start a new blank invoice anyway?`,
        confirmLabel: 'Discard & Create New',
        variant: 'danger',
      });
      if (!ok) return;
    }
    const blank = createBlankInvoice(invoices, company.state, company.stateCode);
    setDraftInvoice(blank);
    setHasUnsavedChanges(true);
    setActiveView('studio');
    setMobileStudioPane('editor');
  };

  const handleLoadInvoice = async (inv: Invoice) => {
    const ok = await confirm({
      title: `Open Invoice ${inv.voucherNo} for Editing?`,
      description: hasUnsavedChanges
        ? `Your unsaved edits on ${
            draftInvoice.voucherNo || 'the current draft'
          } will be discarded. Load invoice ${inv.voucherNo} (${
            inv.buyerName || 'Walk-in Customer'
          }) into the editor?`
        : `Load saved invoice ${inv.voucherNo} (${
            inv.buyerName || 'Walk-in Customer'
          }) into Invoice Studio for editing?`,
      confirmLabel: 'Open for Edit',
      variant: hasUnsavedChanges ? 'danger' : 'primary',
    });
    if (!ok) return;

    setDraftInvoice(inv);
    setHasUnsavedChanges(false);
    setActiveView('studio');
    if (user) {
      void saveActiveInvoiceIdDoc(user.uid, inv.id).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Failed to update active invoice.');
      });
    }
  };

  const handleDuplicateInvoice = async (inv: Invoice) => {
    if (!user) return;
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

    try {
      await Promise.all([
        saveInvoiceDoc(user.uid, dup),
        saveActiveInvoiceIdDoc(user.uid, dup.id),
      ]);
      setSyncError('');
      showToast(`Duplicated as ${dup.voucherNo}`);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Failed to duplicate invoice in Cloud Firestore.'
      );
    }
  };

  const handleDeleteInvoice = async (id: string) => {
    if (!user) return;
    const target = invoices.find((i) => i.id === id);
    const ok = await confirm({
      title: `Delete Invoice ${target?.voucherNo || ''}?`,
      description: `This will permanently delete the invoice for ${
        target?.buyerName || 'Walk-in Customer'
      } from Cloud Firestore.`,
      confirmLabel: 'Delete Bill',
      variant: 'danger',
    });
    if (!ok) return;

    const remaining = invoices.filter((i) => i.id !== id);
    setInvoices(remaining);
    let nextActiveId: string | null = draftInvoice.id;
    if (draftInvoice.id === id) {
      if (remaining.length > 0) {
        setDraftInvoice(remaining[0]);
        nextActiveId = remaining[0].id;
      } else {
        const blank = createBlankInvoice([], company.state, company.stateCode);
        setDraftInvoice(blank);
        nextActiveId = null;
      }
      setHasUnsavedChanges(false);
    }

    try {
      await deleteInvoiceDoc(user.uid, id);
      if (draftInvoice.id === id) {
        await saveActiveInvoiceIdDoc(user.uid, nextActiveId);
      }
      setSyncError('');
      showToast('Bill deleted from Cloud Firestore');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Failed to delete bill from Cloud Firestore.'
      );
    }
  };

  const handleSaveCustomer = async (customer: Customer) => {
    if (!user) return;
    setCustomers((prev) => {
      const idx = prev.findIndex((c) => c.id === customer.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = customer;
        return copy;
      }
      return [customer, ...prev];
    });

    try {
      await saveCustomerDoc(user.uid, customer);
      setSyncError('');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Failed to save customer to Cloud Firestore.'
      );
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    if (!user) return;
    const target = customers.find((c) => c.id === id);
    const ok = await confirm({
      title: 'Delete Customer?',
      description: `Permanently remove "${
        target?.name || 'this customer'
      }" from your Cloud Firestore party ledgers?`,
      confirmLabel: 'Delete Customer',
      variant: 'danger',
    });
    if (!ok) return;

    setCustomers((prev) => prev.filter((c) => c.id !== id));
    try {
      await deleteCustomerDoc(user.uid, id);
      setSyncError('');
      showToast('Customer deleted from Cloud Firestore');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Failed to delete customer from Cloud Firestore.'
      );
    }
  };

  const handleSaveBuyerAsCustomer = async (inv: Invoice): Promise<boolean> => {
    const now = new Date().toISOString();
    const existing = customers.find(
      (c) =>
        c.id === inv.customerId ||
        (inv.buyerGstin && c.gstin === inv.buyerGstin) ||
        c.name.toLowerCase() === inv.buyerName.trim().toLowerCase()
    );
    if (existing) {
      const ok = await confirm({
        title: `Update Customer "${existing.name}"?`,
        description: `Overwrite the saved details for "${existing.name}" in Cloud Firestore with the buyer information from this invoice?`,
        confirmLabel: 'Update Customer',
        variant: 'primary',
      });
      if (!ok) return false;
    }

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
    void handleSaveCustomer(custRecord);
    setDraftInvoice((prev) => ({ ...prev, customerId: custRecord.id }));
    return true;
  };

  const handleBillCustomer = async (cust: Customer) => {
    if (hasUnsavedChanges) {
      const ok = await confirm({
        title: 'Discard Unsaved Changes?',
        description: `You have unsaved edits on ${
          draftInvoice.voucherNo || 'the current draft'
        }. Start a new invoice for "${cust.name}" anyway?`,
        confirmLabel: 'Discard & Continue',
        variant: 'danger',
      });
      if (!ok) return;
    }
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

  const handleSaveCompany = async (next: CompanyProfile) => {
    if (!user) return;
    setCompany(next);
    await saveCompanyProfileDoc(user.uid, next);
    setSyncError('');
  };

  const handlePrintConfigChange = (next: PrintConfig) => {
    setPrintConfig(next);
    if (!user) return;
    if (configSaveTimerRef.current !== null) {
      window.clearTimeout(configSaveTimerRef.current);
    }
    configSaveTimerRef.current = window.setTimeout(() => {
      configSaveTimerRef.current = null;
      void savePrintConfigDoc(user.uid, next).catch((err) => {
        setSyncError(
          err instanceof Error
            ? err.message
            : 'Failed to sync Print Configuration to Cloud Firestore.'
        );
      });
    }, 350);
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

  const handleImportBackup = async (payload: FullBackupPayload) => {
    if (!user) return;
    setCompany(payload.company);
    setPrintConfig(payload.printConfig);
    setCustomers(payload.customers);
    setInvoices(payload.invoices);
    if (payload.invoices.length > 0) {
      setDraftInvoice(payload.invoices[0]);
    }
    setHasUnsavedChanges(false);
    await importFullBackupToFirestore(user.uid, payload);
    setSyncError('');
    showToast('Backup restored to Cloud Firestore');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-100/80 flex items-center justify-center px-4">
        <div className="inline-flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-700 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
          <span>Connecting to Firebase...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        errorMessage={authError}
      />
    );
  }

  if (!cloudReady) {
    return (
      <div className="min-h-screen bg-slate-100/80 flex items-center justify-center px-4">
        <div className="inline-flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-700 shadow-xs">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
          <span>Loading your Cloud Firestore billing workspace...</span>
        </div>
      </div>
    );
  }

  const topBarSyncLabel = syncMeta.hasPendingWrites
    ? 'Syncing...'
    : syncMeta.fromCache
    ? 'Offline Cache'
    : 'Firestore Live';

  const registerSyncLabel = syncMeta.hasPendingWrites
    ? 'Syncing changes to Cloud Firestore (billapp-44b92)...'
    : syncMeta.fromCache
    ? 'Viewing offline Firestore cache (billapp-44b92)'
    : 'Synced to Cloud Firestore (billapp-44b92)';

  const isCurrentSaved = invoices.some((i) => i.id === draftInvoice.id);

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      <TopBar
        activeView={activeView}
        onSelectView={(view) => {
          setIsConfigOpen(false);
          setActiveView(view);
        }}
        onNewInvoice={() => void handleNewInvoice()}
        savedBillsCount={invoices.length}
        customersCount={customers.length}
        userEmail={user.email || ''}
        userName={user.displayName}
        syncStatusLabel={topBarSyncLabel}
        onSignOut={() => void handleSignOut()}
      />

      {syncError && (
        <div
          role="alert"
          className="no-print mx-auto max-w-[1440px] px-4 sm:px-6 pt-3"
        >
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{syncError}</span>
          </div>
        </div>
      )}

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
                onClick={() => void handleSaveCurrentBill()}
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
            syncStatusLabel={registerSyncLabel}
            onLoadInvoice={(inv) => void handleLoadInvoice(inv)}
            onDuplicateInvoice={(inv) => void handleDuplicateInvoice(inv)}
            onDeleteInvoice={(id) => void handleDeleteInvoice(id)}
            onDownloadPdf={handleDownloadPdf}
            onPrintInvoice={handlePrintInvoice}
            onImportBackup={handleImportBackup}
            onCreateNew={() => void handleNewInvoice()}
          />
        </main>
      )}

      {activeView === 'customers' && (
        <main className="no-print">
          <CustomersView
            customers={customers}
            onSaveCustomer={(c) => void handleSaveCustomer(c)}
            onDeleteCustomer={(id) => void handleDeleteCustomer(id)}
            onBillCustomer={(cust) => void handleBillCustomer(cust)}
          />
        </main>
      )}

      {activeView === 'company' && (
        <main className="no-print">
          <CompanyProfileView company={company} onSave={handleSaveCompany} />
        </main>
      )}

      <PrintConfigDrawer
        isOpen={isConfigOpen}
        config={printConfig}
        onChange={handlePrintConfigChange}
        onClose={() => setIsConfigOpen(false)}
      />
    </div>
  );
}
