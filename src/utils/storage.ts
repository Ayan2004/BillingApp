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

const LS_KEYS = {
  bills: 'tallybill_invoices_v1',
  customers: 'tallybill_customers_v1',
  company: 'tallybill_company_v1',
  config: 'tallybill_print_config_v1',
  activeInvoiceId: 'tallybill_active_invoice_id_v1',
} as const;

const COOKIE_PREFIX = {
  bills: 'tb_bills_',
  customers: 'tb_cust_',
  company: 'tb_comp_',
  config: 'tb_cfg',
} as const;

const CHUNK_SIZE = 3200;
const MAX_CHUNKS_PER_GROUP = 12;

function setRawCookie(name: string, value: string, days = 365): void {
  if (typeof document === 'undefined') return;
  const maxAge = days * 24 * 60 * 60;
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAge}; path=/; SameSite=Lax`;
}

function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; max-age=0; path=/; SameSite=Lax`;
}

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

function writeChunkedCookie(prefix: string, jsonText: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const encodedLen = encodeURIComponent(jsonText).length;
    const neededChunks = Math.ceil(encodedLen / CHUNK_SIZE);
    if (neededChunks > MAX_CHUNKS_PER_GROUP) {
      // Fallback: avoid blowing browser cookie limits on very large archives
      return false;
    }

    // Split raw string into pieces small enough after encodeURIComponent
    const chunks: string[] = [];
    let current = '';
    for (let i = 0; i < jsonText.length; i++) {
      const ch = jsonText[i];
      if (encodeURIComponent(current + ch).length > CHUNK_SIZE) {
        chunks.push(current);
        current = ch;
      } else {
        current += ch;
      }
    }
    if (current) chunks.push(current);

    for (let i = 0; i < chunks.length; i++) {
      setRawCookie(`${prefix}${i}`, chunks[i]);
    }
    setRawCookie(`${prefix}count`, String(chunks.length));
    // Clean up old chunks beyond new count
    for (let i = chunks.length; i < MAX_CHUNKS_PER_GROUP; i++) {
      deleteCookie(`${prefix}${i}`);
    }
    return true;
  } catch {
    return false;
  }
}

function readChunkedCookie(prefix: string): string | null {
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

export interface StorageSyncSummary {
  localStorageAvailable: boolean;
  cookieCount: number;
  billsInCookies: number;
  customersInCookies: number;
}

export function getStorageSyncSummary(): StorageSyncSummary {
  let lsAvailable = false;
  try {
    const testKey = '__tb_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    lsAvailable = true;
  } catch {
    lsAvailable = false;
  }

  const cookies = getAllCookies();
  const cookieCount = Object.keys(cookies).filter((k) => k.startsWith('tb_')).length;
  const billsCookieRaw = readChunkedCookie(COOKIE_PREFIX.bills);
  const custCookieRaw = readChunkedCookie(COOKIE_PREFIX.customers);
  const billsParsed = safeParseJson<Invoice[]>(billsCookieRaw);
  const custParsed = safeParseJson<Customer[]>(custCookieRaw);

  return {
    localStorageAvailable: lsAvailable,
    cookieCount,
    billsInCookies: Array.isArray(billsParsed) ? billsParsed.length : 0,
    customersInCookies: Array.isArray(custParsed) ? custParsed.length : 0,
  };
}

export function loadInvoices(): Invoice[] {
  try {
    const lsRaw = window.localStorage.getItem(LS_KEYS.bills);
    const parsedLs = safeParseJson<Invoice[]>(lsRaw);
    if (Array.isArray(parsedLs) && parsedLs.length > 0) {
      return parsedLs;
    }
    if (lsRaw === '[]') {
      return [];
    }
  } catch {
    // ignore
  }

  // Fallback to cookie if localStorage is empty
  const cookieRaw = readChunkedCookie(COOKIE_PREFIX.bills);
  const parsedCookie = safeParseJson<Invoice[]>(cookieRaw);
  if (Array.isArray(parsedCookie)) {
    return parsedCookie;
  }

  return STARTER_INVOICES;
}

export function saveInvoices(invoices: Invoice[]): void {
  const json = JSON.stringify(invoices);
  try {
    window.localStorage.setItem(LS_KEYS.bills, json);
  } catch {
    // ignore quota errors
  }

  // Mirror to browser cookies (most recent bills first if large)
  const mirrored = writeChunkedCookie(COOKIE_PREFIX.bills, json);
  if (!mirrored && invoices.length > 0) {
    // Store latest 5 bills in cookie so cookies stay within browser size caps
    writeChunkedCookie(COOKIE_PREFIX.bills, JSON.stringify(invoices.slice(0, 5)));
  }
}

export function loadCustomers(): Customer[] {
  try {
    const lsRaw = window.localStorage.getItem(LS_KEYS.customers);
    const parsedLs = safeParseJson<Customer[]>(lsRaw);
    if (Array.isArray(parsedLs) && parsedLs.length > 0) {
      return parsedLs;
    }
    if (lsRaw === '[]') {
      return [];
    }
  } catch {
    // ignore
  }

  const cookieRaw = readChunkedCookie(COOKIE_PREFIX.customers);
  const parsedCookie = safeParseJson<Customer[]>(cookieRaw);
  if (Array.isArray(parsedCookie)) {
    return parsedCookie;
  }

  return STARTER_CUSTOMERS;
}

export function saveCustomers(customers: Customer[]): void {
  const json = JSON.stringify(customers);
  try {
    window.localStorage.setItem(LS_KEYS.customers, json);
  } catch {
    // ignore
  }
  const mirrored = writeChunkedCookie(COOKIE_PREFIX.customers, json);
  if (!mirrored && customers.length > 0) {
    writeChunkedCookie(COOKIE_PREFIX.customers, JSON.stringify(customers.slice(0, 15)));
  }
}

export function loadCompanyProfile(): CompanyProfile {
  try {
    const lsRaw = window.localStorage.getItem(LS_KEYS.company);
    const parsed = safeParseJson<Partial<CompanyProfile>>(lsRaw);
    if (parsed) {
      return { ...DEFAULT_COMPANY_PROFILE, ...parsed };
    }
  } catch {
    // ignore
  }

  const cookieRaw = readChunkedCookie(COOKIE_PREFIX.company);
  const parsedCookie = safeParseJson<Partial<CompanyProfile>>(cookieRaw);
  if (parsedCookie) {
    return { ...DEFAULT_COMPANY_PROFILE, ...parsedCookie };
  }

  return DEFAULT_COMPANY_PROFILE;
}

export function saveCompanyProfile(profile: CompanyProfile): void {
  try {
    window.localStorage.setItem(LS_KEYS.company, JSON.stringify(profile));
  } catch {
    // ignore
  }
  // Omit base64 images from cookie mirror so cookie stays compact
  const compact: CompanyProfile = {
    ...profile,
    logoDataUrl: '',
    signatureDataUrl: '',
  };
  writeChunkedCookie(COOKIE_PREFIX.company, JSON.stringify(compact));
}

export function loadPrintConfig(): PrintConfig {
  try {
    const lsRaw = window.localStorage.getItem(LS_KEYS.config);
    const parsed = safeParseJson<Partial<PrintConfig>>(lsRaw);
    if (parsed) {
      return { ...DEFAULT_PRINT_CONFIG, ...parsed };
    }
  } catch {
    // ignore
  }

  const cookies = getAllCookies();
  const cookieCfg = safeParseJson<Partial<PrintConfig>>(cookies[COOKIE_PREFIX.config] ?? null);
  if (cookieCfg) {
    return { ...DEFAULT_PRINT_CONFIG, ...cookieCfg };
  }

  return DEFAULT_PRINT_CONFIG;
}

export function savePrintConfig(config: PrintConfig): void {
  const json = JSON.stringify(config);
  try {
    window.localStorage.setItem(LS_KEYS.config, json);
  } catch {
    // ignore
  }
  if (encodeURIComponent(json).length <= CHUNK_SIZE) {
    setRawCookie(COOKIE_PREFIX.config, json);
  }
}

export function loadActiveInvoiceId(): string | null {
  try {
    return window.localStorage.getItem(LS_KEYS.activeInvoiceId);
  } catch {
    return null;
  }
}

export function saveActiveInvoiceId(id: string): void {
  try {
    window.localStorage.setItem(LS_KEYS.activeInvoiceId, id);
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
