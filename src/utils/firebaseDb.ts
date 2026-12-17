import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch,
  type Unsubscribe,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import type {
  CompanyProfile,
  Customer,
  Invoice,
  PrintConfig,
} from '../types/billing';
import {
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_PRINT_CONFIG,
  STARTER_CUSTOMERS,
  STARTER_INVOICES,
} from './defaults';
import {
  markLocalMigrationComplete,
  readLegacyLocalBackup,
  type FullBackupPayload,
  type LegacyLocalBackup,
} from './storage';

const BATCH_CHUNK_SIZE = 450;

export interface AppStateDoc {
  activeInvoiceId: string | null;
  initialized: boolean;
  migratedFromLocalStorage?: boolean;
  updatedAt: string;
}

export interface WorkspaceInitResult {
  migratedFromLocalStorage: boolean;
  seededStarterData: boolean;
  migratedInvoicesCount: number;
  migratedCustomersCount: number;
}

export interface SyncMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export interface BillingSyncCallbacks {
  onInvoices: (invoices: Invoice[], meta: SyncMeta) => void;
  onCustomers: (customers: Customer[], meta: SyncMeta) => void;
  onCompany: (company: CompanyProfile, meta: SyncMeta) => void;
  onPrintConfig: (config: PrintConfig, meta: SyncMeta) => void;
  onActiveInvoiceId: (activeInvoiceId: string | null) => void;
  onInitialSyncReady: () => void;
  onError: (error: Error) => void;
}

function invoicesCollection(uid: string) {
  return collection(db, 'users', uid, 'invoices');
}

function invoiceDoc(uid: string, invoiceId: string) {
  return doc(db, 'users', uid, 'invoices', invoiceId);
}

function customersCollection(uid: string) {
  return collection(db, 'users', uid, 'customers');
}

function customerDoc(uid: string, customerId: string) {
  return doc(db, 'users', uid, 'customers', customerId);
}

function companyDoc(uid: string) {
  return doc(db, 'users', uid, 'settings', 'company');
}

function printConfigDoc(uid: string) {
  return doc(db, 'users', uid, 'settings', 'printConfig');
}

function appStateDoc(uid: string) {
  return doc(db, 'users', uid, 'settings', 'appState');
}

type BatchOp = (batch: WriteBatch) => void;

async function commitBatchedOps(ops: BatchOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const apply of chunk) {
      apply(batch);
    }
    await batch.commit();
  }
}

function sortByRecentDesc<T extends { updatedAt?: string; createdAt?: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const timeB = b.updatedAt || b.createdAt || '';
    const timeA = a.updatedAt || a.createdAt || '';
    return timeB.localeCompare(timeA);
  });
}

/**
 * Initializes a signed-in user's Firestore workspace once. If the cloud workspace
 * is brand new and legacy LocalStorage/cookie records exist in this browser, those
 * records are migrated automatically; otherwise starter sample records are seeded.
 */
export async function ensureUserWorkspaceInitialized(
  uid: string
): Promise<WorkspaceInitResult> {
  const stateSnap = await getDoc(appStateDoc(uid));
  if (stateSnap.exists() && stateSnap.data()?.initialized === true) {
    return {
      migratedFromLocalStorage: false,
      seededStarterData: false,
      migratedInvoicesCount: 0,
      migratedCustomersCount: 0,
    };
  }

  const [invProbe, custProbe, compSnap] = await Promise.all([
    getDocs(query(invoicesCollection(uid), limit(1))),
    getDocs(query(customersCollection(uid), limit(1))),
    getDoc(companyDoc(uid)),
  ]);

  if (!invProbe.empty || !custProbe.empty || compSnap.exists()) {
    await setDoc(
      appStateDoc(uid),
      {
        activeInvoiceId: invProbe.docs[0]?.id ?? null,
        initialized: true,
        updatedAt: new Date().toISOString(),
      } satisfies AppStateDoc,
      { merge: true }
    );
    return {
      migratedFromLocalStorage: false,
      seededStarterData: false,
      migratedInvoicesCount: 0,
      migratedCustomersCount: 0,
    };
  }

  const now = new Date().toISOString();
  const legacy = readLegacyLocalBackup();

  if (legacy) {
    const ops: BatchOp[] = [];
    for (const inv of legacy.invoices) {
      ops.push((b) => b.set(invoiceDoc(uid, inv.id), inv));
    }
    for (const cust of legacy.customers) {
      ops.push((b) => b.set(customerDoc(uid, cust.id), cust));
    }
    ops.push((b) => b.set(companyDoc(uid), legacy.company));
    ops.push((b) => b.set(printConfigDoc(uid), legacy.printConfig));
    ops.push((b) =>
      b.set(appStateDoc(uid), {
        activeInvoiceId: legacy.activeInvoiceId ?? legacy.invoices[0]?.id ?? null,
        initialized: true,
        migratedFromLocalStorage: true,
        updatedAt: now,
      } satisfies AppStateDoc)
    );

    await commitBatchedOps(ops);
    markLocalMigrationComplete(uid);

    return {
      migratedFromLocalStorage: true,
      seededStarterData: false,
      migratedInvoicesCount: legacy.invoices.length,
      migratedCustomersCount: legacy.customers.length,
    };
  }

  const starterOps: BatchOp[] = [];
  for (const inv of STARTER_INVOICES) {
    starterOps.push((b) => b.set(invoiceDoc(uid, inv.id), inv));
  }
  for (const cust of STARTER_CUSTOMERS) {
    starterOps.push((b) => b.set(customerDoc(uid, cust.id), cust));
  }
  starterOps.push((b) => b.set(companyDoc(uid), DEFAULT_COMPANY_PROFILE));
  starterOps.push((b) => b.set(printConfigDoc(uid), DEFAULT_PRINT_CONFIG));
  starterOps.push((b) =>
    b.set(appStateDoc(uid), {
      activeInvoiceId: STARTER_INVOICES[0]?.id ?? null,
      initialized: true,
      migratedFromLocalStorage: false,
      updatedAt: now,
    } satisfies AppStateDoc)
  );

  await commitBatchedOps(starterOps);

  return {
    migratedFromLocalStorage: false,
    seededStarterData: true,
    migratedInvoicesCount: 0,
    migratedCustomersCount: 0,
  };
}

/**
 * Merges legacy LocalStorage/cookie data from the current browser into an already-initialized
 * Firestore workspace without deleting existing cloud documents.
 */
export async function mergeLegacyLocalBackupToFirestore(
  uid: string,
  legacy: LegacyLocalBackup
): Promise<void> {
  const now = new Date().toISOString();
  const ops: BatchOp[] = [];

  for (const inv of legacy.invoices) {
    ops.push((b) => b.set(invoiceDoc(uid, inv.id), inv, { merge: true }));
  }
  for (const cust of legacy.customers) {
    ops.push((b) => b.set(customerDoc(uid, cust.id), cust, { merge: true }));
  }
  ops.push((b) => b.set(companyDoc(uid), legacy.company, { merge: true }));
  ops.push((b) => b.set(printConfigDoc(uid), legacy.printConfig, { merge: true }));
  ops.push((b) =>
    b.set(
      appStateDoc(uid),
      {
        activeInvoiceId: legacy.activeInvoiceId ?? legacy.invoices[0]?.id ?? null,
        initialized: true,
        migratedFromLocalStorage: true,
        updatedAt: now,
      } satisfies AppStateDoc,
      { merge: true }
    )
  );

  await commitBatchedOps(ops);
  markLocalMigrationComplete(uid);
}

/**
 * Subscribes to live Firestore updates for all collections and settings of a user.
 */
export function subscribeToUserBillingData(
  uid: string,
  callbacks: BillingSyncCallbacks
): Unsubscribe {
  const pending = new Set([
    'invoices',
    'customers',
    'company',
    'printConfig',
    'appState',
  ]);
  let readyFired = false;

  const markReady = (part: string) => {
    pending.delete(part);
    if (!readyFired && pending.size === 0) {
      readyFired = true;
      callbacks.onInitialSyncReady();
    }
  };

  const unsubInvoices = onSnapshot(
    invoicesCollection(uid),
    { includeMetadataChanges: true },
    (snap) => {
      const list = sortByRecentDesc(
        snap.docs.map((d) => ({ ...(d.data() as Invoice), id: d.id }))
      );
      callbacks.onInvoices(list, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
      markReady('invoices');
    },
    (err) => callbacks.onError(err)
  );

  const unsubCustomers = onSnapshot(
    customersCollection(uid),
    { includeMetadataChanges: true },
    (snap) => {
      const list = sortByRecentDesc(
        snap.docs.map((d) => ({ ...(d.data() as Customer), id: d.id }))
      );
      callbacks.onCustomers(list, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
      markReady('customers');
    },
    (err) => callbacks.onError(err)
  );

  const unsubCompany = onSnapshot(
    companyDoc(uid),
    { includeMetadataChanges: true },
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<CompanyProfile>) : {};
      callbacks.onCompany(
        { ...DEFAULT_COMPANY_PROFILE, ...data },
        {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        }
      );
      markReady('company');
    },
    (err) => callbacks.onError(err)
  );

  const unsubConfig = onSnapshot(
    printConfigDoc(uid),
    { includeMetadataChanges: true },
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<PrintConfig>) : {};
      callbacks.onPrintConfig(
        { ...DEFAULT_PRINT_CONFIG, ...data },
        {
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
        }
      );
      markReady('printConfig');
    },
    (err) => callbacks.onError(err)
  );

  const unsubState = onSnapshot(
    appStateDoc(uid),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<AppStateDoc>) : null;
      callbacks.onActiveInvoiceId(data?.activeInvoiceId ?? null);
      markReady('appState');
    },
    (err) => callbacks.onError(err)
  );

  return () => {
    unsubInvoices();
    unsubCustomers();
    unsubCompany();
    unsubConfig();
    unsubState();
  };
}

export async function saveInvoiceDoc(uid: string, invoice: Invoice): Promise<void> {
  await setDoc(invoiceDoc(uid, invoice.id), invoice);
}

export async function deleteInvoiceDoc(uid: string, invoiceId: string): Promise<void> {
  await deleteDoc(invoiceDoc(uid, invoiceId));
}

export async function saveCustomerDoc(uid: string, customer: Customer): Promise<void> {
  await setDoc(customerDoc(uid, customer.id), customer);
}

export async function deleteCustomerDoc(uid: string, customerId: string): Promise<void> {
  await deleteDoc(customerDoc(uid, customerId));
}

export async function saveCompanyProfileDoc(
  uid: string,
  profile: CompanyProfile
): Promise<void> {
  await setDoc(companyDoc(uid), profile);
}

export async function savePrintConfigDoc(
  uid: string,
  config: PrintConfig
): Promise<void> {
  await setDoc(printConfigDoc(uid), config);
}

export async function saveActiveInvoiceIdDoc(
  uid: string,
  activeInvoiceId: string | null
): Promise<void> {
  await setDoc(
    appStateDoc(uid),
    {
      activeInvoiceId,
      initialized: true,
      updatedAt: new Date().toISOString(),
    } satisfies AppStateDoc,
    { merge: true }
  );
}

export async function importFullBackupToFirestore(
  uid: string,
  payload: FullBackupPayload
): Promise<void> {
  const [existingInvSnap, existingCustSnap] = await Promise.all([
    getDocs(invoicesCollection(uid)),
    getDocs(customersCollection(uid)),
  ]);

  const incomingInvIds = new Set(payload.invoices.map((i) => i.id));
  const incomingCustIds = new Set(payload.customers.map((c) => c.id));
  const ops: BatchOp[] = [];

  for (const d of existingInvSnap.docs) {
    if (!incomingInvIds.has(d.id)) {
      ops.push((b) => b.delete(d.ref));
    }
  }
  for (const d of existingCustSnap.docs) {
    if (!incomingCustIds.has(d.id)) {
      ops.push((b) => b.delete(d.ref));
    }
  }
  for (const inv of payload.invoices) {
    ops.push((b) => b.set(invoiceDoc(uid, inv.id), inv));
  }
  for (const cust of payload.customers) {
    ops.push((b) => b.set(customerDoc(uid, cust.id), cust));
  }

  ops.push((b) => b.set(companyDoc(uid), payload.company));
  ops.push((b) => b.set(printConfigDoc(uid), payload.printConfig));
  ops.push((b) =>
    b.set(
      appStateDoc(uid),
      {
        activeInvoiceId: payload.invoices[0]?.id ?? null,
        initialized: true,
        updatedAt: new Date().toISOString(),
      } satisfies AppStateDoc,
      { merge: true }
    )
  );

  await commitBatchedOps(ops);
}
