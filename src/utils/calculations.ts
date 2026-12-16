import type {
  Invoice,
  LineItem,
  NumberSystem,
  PrintConfig,
} from '../types/billing';

export interface ComputedLineItem {
  item: LineItem;
  grossAmount: number;
  discountAmount: number;
  taxableValue: number;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  lineTotalWithTax: number;
}

export interface TaxLedgerRow {
  label: string;
  rate: number;
  amount: number;
}

export interface HsnSummaryRow {
  hsnSac: string;
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTaxAmount: number;
}

export interface QtyTotalByUnit {
  unit: string;
  qty: number;
}

export interface InvoiceComputation {
  resolvedTaxMode: 'intra' | 'inter' | 'none';
  lines: ComputedLineItem[];
  itemsTaxableSubtotal: number;
  additionalChargesTotal: number;
  totalTaxableValue: number;
  taxLedgerRows: TaxLedgerRow[];
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  totalTaxAmount: number;
  preRoundGrandTotal: number;
  roundOffAmount: number;
  grandTotal: number;
  qtyTotals: QtyTotalByUnit[];
  hsnSummary: HsnSummaryRow[];
  amountInWords: string;
  taxAmountInWords: string;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function resolveTaxMode(
  invoice: Pick<Invoice, 'taxMode' | 'buyerStateCode' | 'placeOfSupply'>,
  companyStateCode: string
): 'intra' | 'inter' | 'none' {
  if (invoice.taxMode === 'intra' || invoice.taxMode === 'inter' || invoice.taxMode === 'none') {
    return invoice.taxMode;
  }
  const sellerCode = (companyStateCode || '').trim().padStart(2, '0');
  const buyerCode = (invoice.buyerStateCode || '').trim().padStart(2, '0');
  if (!sellerCode || !buyerCode) {
    return 'intra';
  }
  return sellerCode === buyerCode ? 'intra' : 'inter';
}

export function computeLineItem(
  item: LineItem,
  mode: 'intra' | 'inter' | 'none'
): ComputedLineItem {
  const qty = Math.max(0, Number(item.qty) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);
  const discPct = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
  const gstRate = mode === 'none' ? 0 : Math.max(0, Number(item.gstRate) || 0);

  const grossAmount = round2(qty * rate);
  const discountAmount = round2((grossAmount * discPct) / 100);
  const taxableValue = round2(grossAmount - discountAmount);

  let cgstRate = 0;
  let sgstRate = 0;
  let igstRate = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (mode === 'intra' && gstRate > 0) {
    cgstRate = round2(gstRate / 2);
    sgstRate = round2(gstRate / 2);
    cgstAmount = round2((taxableValue * cgstRate) / 100);
    sgstAmount = round2((taxableValue * sgstRate) / 100);
  } else if (mode === 'inter' && gstRate > 0) {
    igstRate = gstRate;
    igstAmount = round2((taxableValue * igstRate) / 100);
  }

  const totalTax = round2(cgstAmount + sgstAmount + igstAmount);
  return {
    item,
    grossAmount,
    discountAmount,
    taxableValue,
    cgstRate,
    sgstRate,
    igstRate,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalTax,
    lineTotalWithTax: round2(taxableValue + totalTax),
  };
}

export function computeInvoiceTotals(
  invoice: Invoice,
  companyStateCode: string,
  config: Pick<PrintConfig, 'groupTaxBySlab' | 'autoRoundOff' | 'numberSystem' | 'currencyWordsPrefix'>
): InvoiceComputation {
  const resolvedTaxMode = resolveTaxMode(invoice, companyStateCode);
  const lines = invoice.items.map((item) => computeLineItem(item, resolvedTaxMode));

  const itemsTaxableSubtotal = round2(
    lines.reduce((acc, l) => acc + l.taxableValue, 0)
  );

  // Additional charges (e.g. Freight, Packing, Discount)
  let additionalChargesTotal = 0;
  let extraCgst = 0;
  let extraSgst = 0;
  let extraIgst = 0;

  const slabMap = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();

  const addToSlab = (
    gstRate: number,
    taxable: number,
    cgst: number,
    sgst: number,
    igst: number
  ) => {
    const existing = slabMap.get(gstRate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    existing.taxable = round2(existing.taxable + taxable);
    existing.cgst = round2(existing.cgst + cgst);
    existing.sgst = round2(existing.sgst + sgst);
    existing.igst = round2(existing.igst + igst);
    slabMap.set(gstRate, existing);
  };

  for (const l of lines) {
    const rate = resolvedTaxMode === 'none' ? 0 : Math.max(0, Number(l.item.gstRate) || 0);
    addToSlab(rate, l.taxableValue, l.cgstAmount, l.sgstAmount, l.igstAmount);
  }

  for (const ch of invoice.additionalCharges) {
    const amt = Math.max(0, Number(ch.amount) || 0);
    const signedAmt = ch.isDeduction ? -amt : amt;
    additionalChargesTotal = round2(additionalChargesTotal + signedAmt);

    const rate = resolvedTaxMode === 'none' ? 0 : Math.max(0, Number(ch.gstRate) || 0);
    if (rate > 0 && signedAmt !== 0) {
      if (resolvedTaxMode === 'intra') {
        const half = round2((signedAmt * (rate / 2)) / 100);
        extraCgst = round2(extraCgst + half);
        extraSgst = round2(extraSgst + half);
        addToSlab(rate, signedAmt, half, half, 0);
      } else if (resolvedTaxMode === 'inter') {
        const igst = round2((signedAmt * rate) / 100);
        extraIgst = round2(extraIgst + igst);
        addToSlab(rate, signedAmt, 0, 0, igst);
      }
    }
  }

  const totalTaxableValue = round2(itemsTaxableSubtotal + additionalChargesTotal);
  const totalCgst = round2(lines.reduce((acc, l) => acc + l.cgstAmount, 0) + extraCgst);
  const totalSgst = round2(lines.reduce((acc, l) => acc + l.sgstAmount, 0) + extraSgst);
  const totalIgst = round2(lines.reduce((acc, l) => acc + l.igstAmount, 0) + extraIgst);
  const totalTaxAmount = round2(totalCgst + totalSgst + totalIgst);

  // Build tax ledger rows for the Tally invoice main body
  const taxLedgerRows: TaxLedgerRow[] = [];
  if (resolvedTaxMode !== 'none') {
    if (config.groupTaxBySlab) {
      const sortedRates = Array.from(slabMap.keys())
        .filter((r) => r > 0)
        .sort((a, b) => a - b);

      for (const r of sortedRates) {
        const slab = slabMap.get(r)!;
        if (resolvedTaxMode === 'intra') {
          const halfRate = round2(r / 2);
          if (slab.cgst !== 0) {
            taxLedgerRows.push({ label: `Output CGST @ ${halfRate}%`, rate: halfRate, amount: slab.cgst });
          }
          if (slab.sgst !== 0) {
            taxLedgerRows.push({ label: `Output SGST @ ${halfRate}%`, rate: halfRate, amount: slab.sgst });
          }
        } else {
          if (slab.igst !== 0) {
            taxLedgerRows.push({ label: `Output IGST @ ${r}%`, rate: r, amount: slab.igst });
          }
        }
      }
    } else {
      if (resolvedTaxMode === 'intra') {
        if (totalCgst !== 0) taxLedgerRows.push({ label: 'Output CGST', rate: 0, amount: totalCgst });
        if (totalSgst !== 0) taxLedgerRows.push({ label: 'Output SGST', rate: 0, amount: totalSgst });
      } else if (totalIgst !== 0) {
        taxLedgerRows.push({ label: 'Output IGST', rate: 0, amount: totalIgst });
      }
    }
  }

  const preRoundGrandTotal = round2(totalTaxableValue + totalTaxAmount);
  const roundedTotal = config.autoRoundOff ? Math.round(preRoundGrandTotal) : preRoundGrandTotal;
  const roundOffAmount = round2(roundedTotal - preRoundGrandTotal);
  const grandTotal = round2(roundedTotal);

  // Quantity totals grouped by unit
  const unitMap = new Map<string, number>();
  for (const item of invoice.items) {
    const unit = (item.unit || 'Nos').trim();
    const qty = Math.max(0, Number(item.qty) || 0);
    unitMap.set(unit, round2((unitMap.get(unit) ?? 0) + qty));
  }
  const qtyTotals: QtyTotalByUnit[] = Array.from(unitMap.entries()).map(([unit, qty]) => ({
    unit,
    qty,
  }));

  // HSN/SAC Summary grouped by HSN + GST rate (including taxable additional charges)
  const hsnMap = new Map<string, HsnSummaryRow>();
  for (const l of lines) {
    const hsn = (l.item.hsnSac || '-').trim() || '-';
    const gstRate = resolvedTaxMode === 'none' ? 0 : Math.max(0, Number(l.item.gstRate) || 0);
    const key = `${hsn}::${gstRate}`;
    const existing = hsnMap.get(key) ?? {
      hsnSac: hsn,
      taxableValue: 0,
      cgstRate: resolvedTaxMode === 'intra' ? round2(gstRate / 2) : 0,
      cgstAmount: 0,
      sgstRate: resolvedTaxMode === 'intra' ? round2(gstRate / 2) : 0,
      sgstAmount: 0,
      igstRate: resolvedTaxMode === 'inter' ? gstRate : 0,
      igstAmount: 0,
      totalTaxAmount: 0,
    };
    existing.taxableValue = round2(existing.taxableValue + l.taxableValue);
    existing.cgstAmount = round2(existing.cgstAmount + l.cgstAmount);
    existing.sgstAmount = round2(existing.sgstAmount + l.sgstAmount);
    existing.igstAmount = round2(existing.igstAmount + l.igstAmount);
    existing.totalTaxAmount = round2(
      existing.cgstAmount + existing.sgstAmount + existing.igstAmount
    );
    hsnMap.set(key, existing);
  }

  for (const ch of invoice.additionalCharges) {
    const amt = Math.max(0, Number(ch.amount) || 0);
    const signedAmt = ch.isDeduction ? -amt : amt;
    if (signedAmt === 0) continue;
    const gstRate = resolvedTaxMode === 'none' ? 0 : Math.max(0, Number(ch.gstRate) || 0);
    const hsn = 'Charges';
    const key = `${hsn}::${gstRate}`;
    const existing = hsnMap.get(key) ?? {
      hsnSac: hsn,
      taxableValue: 0,
      cgstRate: resolvedTaxMode === 'intra' ? round2(gstRate / 2) : 0,
      cgstAmount: 0,
      sgstRate: resolvedTaxMode === 'intra' ? round2(gstRate / 2) : 0,
      sgstAmount: 0,
      igstRate: resolvedTaxMode === 'inter' ? gstRate : 0,
      igstAmount: 0,
      totalTaxAmount: 0,
    };
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (resolvedTaxMode === 'intra' && gstRate > 0) {
      cgst = round2((signedAmt * (gstRate / 2)) / 100);
      sgst = round2((signedAmt * (gstRate / 2)) / 100);
    } else if (resolvedTaxMode === 'inter' && gstRate > 0) {
      igst = round2((signedAmt * gstRate) / 100);
    }
    existing.taxableValue = round2(existing.taxableValue + signedAmt);
    existing.cgstAmount = round2(existing.cgstAmount + cgst);
    existing.sgstAmount = round2(existing.sgstAmount + sgst);
    existing.igstAmount = round2(existing.igstAmount + igst);
    existing.totalTaxAmount = round2(
      existing.cgstAmount + existing.sgstAmount + existing.igstAmount
    );
    hsnMap.set(key, existing);
  }
  const hsnSummary = Array.from(hsnMap.values());

  const amountInWords = numberToWords(
    grandTotal,
    config.numberSystem,
    config.currencyWordsPrefix
  );
  const taxAmountInWords = numberToWords(
    totalTaxAmount,
    config.numberSystem,
    config.currencyWordsPrefix
  );

  return {
    resolvedTaxMode,
    lines,
    itemsTaxableSubtotal,
    additionalChargesTotal,
    totalTaxableValue,
    taxLedgerRows,
    totalCgst,
    totalSgst,
    totalIgst,
    totalTaxAmount,
    preRoundGrandTotal,
    roundOffAmount,
    grandTotal,
    qtyTotals,
    hsnSummary,
    amountInWords,
    taxAmountInWords,
  };
}

export function formatMoney(amount: number, system: NumberSystem = 'indian'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = system === 'indian' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatTallyDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = parseInt(m, 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  const dayNum = parseInt(d, 10);
  return `${dayNum}-${months[monthIdx]}-${y.slice(-2)}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundreds = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundreds > 0) parts.push(threeDigitsToWords(hundreds));
  return parts.join(' ').trim();
}

function integerToInternationalWords(num: number): string {
  if (num === 0) return 'Zero';
  const billion = Math.floor(num / 1000000000);
  const million = Math.floor((num % 1000000000) / 1000000);
  const thousand = Math.floor((num % 1000000) / 1000);
  const hundreds = num % 1000;

  const parts: string[] = [];
  if (billion > 0) parts.push(`${threeDigitsToWords(billion)} Billion`);
  if (million > 0) parts.push(`${threeDigitsToWords(million)} Million`);
  if (thousand > 0) parts.push(`${threeDigitsToWords(thousand)} Thousand`);
  if (hundreds > 0) parts.push(threeDigitsToWords(hundreds));
  return parts.join(' ').trim();
}

export function numberToWords(
  amount: number,
  system: NumberSystem = 'indian',
  currencyWordsPrefix: string = 'INR'
): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const totalPaise = Math.round(safe * 100);
  const whole = Math.floor(totalPaise / 100);
  const fraction = totalPaise % 100;

  const wholeWords =
    system === 'indian'
      ? integerToIndianWords(whole)
      : integerToInternationalWords(whole);

  const subUnitName = currencyWordsPrefix.toUpperCase() === 'INR' ? 'Paise' : 'Cents';
  const prefix = currencyWordsPrefix ? `${currencyWordsPrefix.trim()} ` : '';

  if (fraction === 0) {
    return `${prefix}${wholeWords} Only`;
  }
  const fractionWords = twoDigitsToWords(fraction);
  return `${prefix}${wholeWords} and ${subUnitName} ${fractionWords} Only`;
}
