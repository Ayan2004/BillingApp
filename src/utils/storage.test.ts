import test from 'node:test';
import assert from 'node:assert/strict';
import { exportBackupJson, parseBackupJson } from './storage';
import {
  DEFAULT_COMPANY_PROFILE,
  DEFAULT_PRINT_CONFIG,
  STARTER_CUSTOMERS,
  STARTER_INVOICES,
} from './defaults';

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
  assert.equal(parseBackupJson('{}'), null);
});
