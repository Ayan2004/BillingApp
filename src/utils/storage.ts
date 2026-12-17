import type {
  CompanyProfile,
  Customer,
  Invoice,
  PrintConfig,
} from '../types/billing';
import { DEFAULT_COMPANY_PROFILE, DEFAULT_PRINT_CONFIG } from './defaults';

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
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
