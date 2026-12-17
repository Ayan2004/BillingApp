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

const LEGACY_LS_KEYS = {
  bills: 'tallybill_invoices_v1',
  customers: 'tallybill_customers_v1',
  company: 'tallybill_company_v1',
  config: 'tallybill_print_config_v1',
  activeInvoiceId: 'tallybill_active_invoice_id_v1',
} as const;

const LEGACY_COOKIE_PREFIX = {
  bills: 'tb_bills_',
  customers: 'tb_cust_',
  company: 'tb_comp_',
  config: 'tb_cfg',
} as const;

const MIGRATION_MARKER_PREFIX = 'tallybill_firebase_migrated_v1_';
const MAX_CHUNKS_PER_GROUP = 12;

function getAllCookies(): Record<string, string> {
  if (typeof document === 'undefined' || !document.cookie) return {};
  const map: Record<string, string> = {};
  const parts = document.cookie.split('; ');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1);
      try {
        map[k] = decodeURIComponent(v);
      } catch {
        map[k] = v;
      }
    }
  }
  return map;
}

function readLegacyChunkedCookie(prefix: string): string | null {
  try {
    const cookies = getAllCookies();
    const countStr = cookies[`${prefix}count`];
    if (!countStr) return null;
    const count = parseInt(countStr, 10);
    if (!Number.isFinite(count) || count <= 0 || count > MAX_CHUNKS_PER_GROUP) {
      return null;
    }
    let combined = '';
    for (let i = 0; i < count; i++) {
      const piece = cookies[`${prefix}${i}`];
      if (typeof piece !== 'string') return null;
      combined += piece;
    }
    return combined;
  } catch {
    return null;
  }
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export interface LegacyLocalBackup extends FullBackupPayload {
  activeInvoiceId: string | null;
}

/**
 * Checks whether the current browser still holds legacy LocalStorage or cookie
 * billing records from before Firebase migration. Returns null when none exist.
 */
export function readLegacyLocalBackup(): LegacyLocalBackup | null {
  if (typeof window === 'undefined') return null;

  let lsBillsRaw: string | null = null;
  let lsCustomersRaw: string | null = null;
  let lsCompanyRaw: string | null = null;
  let lsConfigRaw: string | null = null;
  let lsActiveId: string | null = null;

  try {
    lsBillsRaw = window.localStorage.getItem(LEGACY_LS_KEYS.bills);
    lsCustomersRaw = window.localStorage.getItem(LEGACY_LS_KEYS.customers);
    lsCompanyRaw = window.localStorage.getItem(LEGACY_LS_KEYS.company);
    lsConfigRaw = window.localStorage.getItem(LEGACY_LS_KEYS.config);
    lsActiveId = window.localStorage.getItem(LEGACY_LS_KEYS.activeInvoiceId);
  } catch {
    // localStorage blocked or unavailable
  }

  const cookies = getAllCookies();
  const cookieBillsRaw = readLegacyChunkedCookie(LEGACY_COOKIE_PREFIX.bills);
  const cookieCustomersRaw = readLegacyChunkedCookie(LEGACY_COOKIE_PREFIX.customers);
  const cookieCompanyRaw = readLegacyChunkedCookie(LEGACY_COOKIE_PREFIX.company);
  const cookieConfigRaw = cookies[LEGACY_COOKIE_PREFIX.config] ?? null;

  const hasAnyLegacyEntry = Boolean(
    lsBillsRaw ||
      lsCustomersRaw ||
      lsCompanyRaw ||
      lsConfigRaw ||
      cookieBillsRaw ||
      cookieCustomersRaw ||
      cookieCompanyRaw ||
      cookieConfigRaw
  );

  if (!hasAnyLegacyEntry) {
    return null;
  }

  const parsedBills =
    safeParseJson<Invoice[]>(lsBillsRaw) ??
    safeParseJson<Invoice[]>(cookieBillsRaw);
  const parsedCustomers =
    safeParseJson<Customer[]>(lsCustomersRaw) ??
    safeParseJson<Customer[]>(cookieCustomersRaw);
  const parsedCompany =
    safeParseJson<Partial<CompanyProfile>>(lsCompanyRaw) ??
    safeParseJson<Partial<CompanyProfile>>(cookieCompanyRaw);
  const parsedConfig =
    safeParseJson<Partial<PrintConfig>>(lsConfigRaw) ??
    safeParseJson<Partial<PrintConfig>>(cookieConfigRaw);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    company: { ...DEFAULT_COMPANY_PROFILE, ...(parsedCompany ?? {}) },
    printConfig: { ...DEFAULT_PRINT_CONFIG, ...(parsedConfig ?? {}) },
    customers: Array.isArray(parsedCustomers) ? parsedCustomers : STARTER_CUSTOMERS,
    invoices: Array.isArray(parsedBills) ? parsedBills : STARTER_INVOICES,
    activeInvoiceId: lsActiveId,
  };
}

export function hasMarkedLocalMigration(uid: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(`${MIGRATION_MARKER_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function markLocalMigrationComplete(uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${MIGRATION_MARKER_PREFIX}${uid}`, '1');
  } catch {
    // ignore
  }
}

export interface FullBackupPayload {
  version: 1;
  exportedAt: string;
  company: CompanyProfile;
  printConfig: PrintConfig;
  customers: Customer[];
  invoices: Invoice[];
}

export function exportBackupJson(
  company: CompanyProfile,
  printConfig: PrintConfig,
  customers: Customer[],
  invoices: Invoice[]
): string {
  const payload: FullBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    company,
    printConfig,
    customers,
    invoices,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): FullBackupPayload | null {
  const parsed = safeParseJson<Partial<FullBackupPayload>>(rawText);
  if (!parsed || typeof parsed !== 'object') return null;
  if (!Array.isArray(parsed.invoices) || !Array.isArray(parsed.customers)) {
    return null;
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    company: { ...DEFAULT_COMPANY_PROFILE, ...(parsed.company || {}) },
    printConfig: { ...DEFAULT_PRINT_CONFIG, ...(parsed.printConfig || {}) },
    customers: parsed.customers,
    invoices: parsed.invoices,
  };
}
