import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInvoiceTotals,
  computeLineItem,
  formatMoney,
  formatTallyDate,
  numberToWords,
  resolveTaxMode,
} from './calculations';
import type { Invoice, LineItem, PrintConfig } from '../types/billing';

const baseConfig: Pick<
  PrintConfig,
  'groupTaxBySlab' | 'autoRoundOff' | 'numberSystem' | 'currencyWordsPrefix'
> = {
  groupTaxBySlab: true,
  autoRoundOff: true,
  numberSystem: 'indian',
  currencyWordsPrefix: 'INR',
};

function makeItem(overrides: Partial<LineItem> = {}): LineItem {
  return {
    id: '1',
    itemCode: 'SKU-1',
    description: 'Industrial Motor',
    subDescription: '',
    batchNo: '',
    hsnSac: '8501',
    qty: 2,
    unit: 'Nos',
    altQty: '',
    rate: 1000,
    discountPercent: 0,
    gstRate: 18,
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-1',
    voucherNo: 'TI/26-27/001',
    voucherDate: '2026-12-16',
    irn: '',
    ackNo: '',
    ackDate: '',
    eWayBillNo: '',
    deliveryNote: '',
    paymentTerms: '30 Days',
    referenceNo: '',
    otherReferences: '',
    buyerOrderNo: '',
    buyerOrderDate: '',
    dispatchDocNo: '',
    deliveryNoteDate: '',
    dispatchedThrough: '',
    destination: '',
    lrRrNo: '',
    vehicleNo: '',
    termsOfDelivery: '',
    customerId: 'cust-1',
    buyerName: 'Apex Traders',
    buyerAddress: 'Mumbai',
    buyerGstin: '27AAAAA0000A1Z5',
    buyerState: 'Maharashtra',
    buyerStateCode: '27',
    placeOfSupply: 'Maharashtra',
    consigneeSameAsBuyer: true,
    consigneeName: '',
    consigneeAddress: '',
    consigneeGstin: '',
    consigneeState: '',
    consigneeStateCode: '',
    items: [makeItem()],
    additionalCharges: [],
    taxMode: 'auto',
    notes: '',
    createdAt: '2026-12-16T00:00:00Z',
    updatedAt: '2026-12-16T00:00:00Z',
    ...overrides,
  };
}

test('resolveTaxMode detects intra-state vs inter-state automatically', () => {
  assert.equal(resolveTaxMode({ taxMode: 'auto', buyerStateCode: '27', placeOfSupply: '' }, '27'), 'intra');
  assert.equal(resolveTaxMode({ taxMode: 'auto', buyerStateCode: '29', placeOfSupply: '' }, '27'), 'inter');
  assert.equal(resolveTaxMode({ taxMode: 'inter', buyerStateCode: '27', placeOfSupply: '' }, '27'), 'inter');
  assert.equal(resolveTaxMode({ taxMode: 'none', buyerStateCode: '27', placeOfSupply: '' }, '27'), 'none');
});

test('computeLineItem applies discount before GST and splits CGST/SGST on intra-state', () => {
  const computed = computeLineItem(
    makeItem({ qty: 5, rate: 200, discountPercent: 10, gstRate: 18 }),
    'intra'
  );
  assert.equal(computed.grossAmount, 1000);
  assert.equal(computed.discountAmount, 100);
  assert.equal(computed.taxableValue, 900);
  assert.equal(computed.cgstRate, 9);
  assert.equal(computed.sgstRate, 9);
  assert.equal(computed.cgstAmount, 81);
  assert.equal(computed.sgstAmount, 81);
  assert.equal(computed.igstAmount, 0);
  assert.equal(computed.lineTotalWithTax, 1062);
});

test('computeInvoiceTotals aggregates multi-slab GST, HSN summary, and round-off', () => {
  const invoice = makeInvoice({
    items: [
      makeItem({ id: '1', hsnSac: '8501', qty: 1, rate: 1000.3, gstRate: 18 }),
      makeItem({ id: '2', hsnSac: '8501', qty: 2, rate: 500, gstRate: 18 }),
      makeItem({ id: '3', hsnSac: '3926', qty: 1, rate: 400, gstRate: 12 }),
    ],
  });

  const result = computeInvoiceTotals(invoice, '27', baseConfig);
  assert.equal(result.resolvedTaxMode, 'intra');
  assert.equal(result.totalTaxableValue, 2400.3);
  // 18% on 2000.3 = 180.027->180.03 CGST + 180.03 SGST? Let's check per-line:
  // Line 1: 1000.3 * 9% = 90.027 -> 90.03 CGST + 90.03 SGST
  // Line 2: 1000 * 9% = 90 CGST + 90 SGST
  // Line 3: 400 * 6% = 24 CGST + 24 SGST
  assert.equal(result.totalCgst, 204.03);
  assert.equal(result.totalSgst, 204.03);
  assert.equal(result.preRoundGrandTotal, 2808.36);
  assert.equal(result.grandTotal, 2808);
  assert.equal(result.roundOffAmount, -0.36);
  assert.equal(result.hsnSummary.length, 2);
  assert.equal(result.taxLedgerRows.length, 4); // 6% CGST/SGST + 9% CGST/SGST
});

test('computeInvoiceTotals handles inter-state IGST and additional freight charges', () => {
  const invoice = makeInvoice({
    buyerStateCode: '07',
    items: [makeItem({ qty: 2, rate: 1000, gstRate: 18 })],
    additionalCharges: [{ id: 'c1', label: 'Freight Charges', amount: 500, gstRate: 18, isDeduction: false }],
  });

  const result = computeInvoiceTotals(invoice, '27', baseConfig);
  assert.equal(result.resolvedTaxMode, 'inter');
  assert.equal(result.totalTaxableValue, 2500);
  assert.equal(result.totalIgst, 450);
  assert.equal(result.grandTotal, 2950);
  assert.equal(result.taxLedgerRows[0].label, 'Output IGST @ 18%');
  assert.equal(result.hsnSummary.reduce((s, r) => s + r.taxableValue, 0), 2500);
  assert.equal(result.hsnSummary.reduce((s, r) => s + r.totalTaxAmount, 0), 450);
});

test('numberToWords supports Indian Lakhs/Crores, Paise, and International system', () => {
  assert.equal(numberToWords(0, 'indian', 'INR'), 'INR Zero Only');
  assert.equal(
    numberToWords(125430.5, 'indian', 'INR'),
    'INR One Lakh Twenty Five Thousand Four Hundred Thirty and Paise Fifty Only'
  );
  assert.equal(
    numberToWords(1250000, 'international', 'USD'),
    'USD One Million Two Hundred Fifty Thousand Only'
  );
});

test('formatMoney and formatTallyDate format accurately', () => {
  assert.equal(formatMoney(123456.78, 'indian'), '1,23,456.78');
  assert.equal(formatMoney(123456.78, 'international'), '123,456.78');
  assert.equal(formatTallyDate('2026-12-16'), '16-Dec-26');
});
