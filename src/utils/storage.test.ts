import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportBackupJson,
  hasMarkedLocalMigration,
  markLocalMigrationComplete,
  parseBackupJson,
  readLegacyLocalBackup,
} from './storage';
import {
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_PRINT_CONFIG,
  STARTER_CUSTOMERS,
  STARTER_INVOICES,
} from './defaults';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, val: string) {
      store.set(key, String(val));
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('readLegacyLocalBackup returns null when neither localStorage nor cookies have legacy records', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  try {
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: createMemoryStorage(),
    };
    (globalThis as unknown as { document: unknown }).document = { cookie: '' };

    assert.equal(readLegacyLocalBackup(), null);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWindow;
    (globalThis as unknown as { document: unknown }).document = prevDocument;
  }
});

test('readLegacyLocalBackup parses legacy localStorage records and tracks per-UID migration marker', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  try {
    const customCompany = { ...DEFAULT_COMPANY_PROFILE, name: 'Test Co Pvt Ltd' };
    const storage = createMemoryStorage({
      tallybill_invoices_v1: JSON.stringify(STARTER_INVOICES),
      tallybill_customers_v1: JSON.stringify(STARTER_CUSTOMERS),
      tallybill_company_v1: JSON.stringify(customCompany),
      tallybill_print_config_v1: JSON.stringify(DEFAULT_PRINT_CONFIG),
      tallybill_active_invoice_id_v1: STARTER_INVOICES[0].id,
    });
    (globalThis as unknown as { window: unknown }).window = { localStorage: storage };
    (globalThis as unknown as { document: unknown }).document = { cookie: '' };

    const backup = readLegacyLocalBackup();
    assert.ok(backup);
    assert.equal(backup.company.name, 'Test Co Pvt Ltd');
    assert.equal(backup.invoices.length, STARTER_INVOICES.length);
    assert.equal(backup.customers.length, STARTER_CUSTOMERS.length);
    assert.equal(backup.activeInvoiceId, STARTER_INVOICES[0].id);

    assert.equal(hasMarkedLocalMigration('uid-123'), false);
    markLocalMigrationComplete('uid-123');
    assert.equal(hasMarkedLocalMigration('uid-123'), true);
    assert.equal(hasMarkedLocalMigration('uid-456'), false);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWindow;
    (globalThis as unknown as { document: unknown }).document = prevDocument;
  }
});

test('readLegacyLocalBackup falls back to legacy chunked cookies when localStorage is empty', () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  try {
    const billsJson = encodeURIComponent(JSON.stringify(STARTER_INVOICES));
    const half = Math.ceil(billsJson.length / 2);
    const cookieStr = [
      `tb_bills_0=${billsJson.slice(0, half)}`,
      `tb_bills_1=${billsJson.slice(half)}`,
      `tb_bills_count=2`,
    ].join('; ');

    (globalThis as unknown as { window: unknown }).window = {
      localStorage: createMemoryStorage(),
    };
    (globalThis as unknown as { document: unknown }).document = { cookie: cookieStr };

    const backup = readLegacyLocalBackup();
    assert.ok(backup);
    assert.equal(backup.invoices.length, STARTER_INVOICES.length);
    assert.equal(backup.invoices[0].voucherNo, STARTER_INVOICES[0].voucherNo);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWindow;
    (globalThis as unknown as { document: unknown }).document = prevDocument;
  }
});

test('exportBackupJson and parseBackupJson round-trip cleanly', () => {
  const json = exportBackupJson(
    DEFAULT_COMPANY_PROFILE,
    DEFAULT_PRINT_CONFIG,
    STARTER_CUSTOMERS,
    STARTER_INVOICES
  );
  const parsed = parseBackupJson(json);
  assert.ok(parsed);
  assert.equal(parsed.company.name, DEFAULT_COMPANY_PROFILE.name);
  assert.equal(parsed.invoices.length, STARTER_INVOICES.length);
  assert.equal(parsed.customers.length, STARTER_CUSTOMERS.length);
  assert.equal(parseBackupJson('not json'), null);
});
