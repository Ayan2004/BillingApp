import { RotateCcw, X } from 'lucide-react';
import type { FontScale, NumberSystem, PrintConfig } from '../types/billing';
import { DEFAULT_PRINT_CONFIG } from '../utils/defaults';
import { useConfirm } from './ConfirmDialog';

interface PrintConfigDrawerProps {
  isOpen: boolean;
  config: PrintConfig;
  onChange: (next: PrintConfig) => void;
  onClose: () => void;
}

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <label className="flex items-center justify-between gap-3 py-1.5 text-sm text-slate-700 cursor-pointer hover:text-slate-900">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 cursor-pointer"
      />
    </label>
  );
}

export function PrintConfigDrawer({
  isOpen,
  config,
  onChange,
  onClose,
}: PrintConfigDrawerProps) {
  const confirm = useConfirm();
  if (!isOpen) return null;

  const setField = <K extends keyof PrintConfig>(key: K, val: PrintConfig[K]) => {
    onChange({ ...config, [key]: val });
  };

  const applyPreset = (preset: 'full' | 'compact' | 'supply' | 'proforma') => {
    if (preset === 'full') {
      onChange({ ...DEFAULT_PRINT_CONFIG });
    } else if (preset === 'compact') {
      onChange({
        ...DEFAULT_PRINT_CONFIG,
        showCopyLabel: false,
        showCompanyCin: false,
        showConsignee: false,
        showDeliveryNote: false,
        showReferenceNo: false,
        showOtherReferences: false,
        showBuyerOrder: false,
        showDispatchDoc: false,
        showDispatchedThrough: false,
        showDestination: false,
        showLrRrNo: false,
        showVehicleNo: false,
        showTermsOfDelivery: false,
        showSubDescription: false,
        showDiscountColumn: false,
        showHsnSummaryTable: false,
        showTaxAmountInWords: false,
        fontSizeScale: 'compact',
      });
    } else if (preset === 'supply') {
      onChange({
        ...DEFAULT_PRINT_CONFIG,
        invoiceTitle: 'BILL OF SUPPLY',
        showHsnColumn: true,
        showGstRateColumn: false,
        showHsnSummaryTable: false,
        showTaxAmountInWords: false,
      });
    } else if (preset === 'proforma') {
      onChange({
        ...DEFAULT_PRINT_CONFIG,
        invoiceTitle: 'PROFORMA INVOICE',
        copyLabel: 'ESTIMATE / QUOTATION',
        showEInvoiceIrn: false,
      });
    }
  };

  const handleResetDefault = async () => {
    const ok = await confirm({
      title: 'Reset Print Configuration?',
      description: 'Reset all F12 print layout toggles, columns, and margins back to TallyPrime defaults?',
      confirmLabel: 'Reset Default',
      variant: 'danger',
    });
    if (!ok) return;
    applyPreset('full');
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="no-print fixed inset-0 z-30 bg-slate-900/20"
      />
      <aside
        aria-label="Tally Print Configuration F12"
        className="no-print fixed inset-y-0 right-0 z-40 w-full max-w-[420px] border-l border-slate-200 bg-white shadow-xl flex flex-col"
      >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Configure Print Layout (F12)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Toggle TallyPrime voucher fields, columns, and tax tables
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close print configuration"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Presets */}
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-600">Layout Presets</span>
          <button
            type="button"
            onClick={() => void handleResetDefault()}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset Default</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => applyPreset('full')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer text-left"
          >
            Standard GST Tax Invoice
          </button>
          <button
            type="button"
            onClick={() => applyPreset('compact')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer text-left"
          >
            Compact Minimal Bill
          </button>
          <button
            type="button"
            onClick={() => applyPreset('supply')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer text-left"
          >
            Bill of Supply
          </button>
          <button
            type="button"
            onClick={() => applyPreset('proforma')}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-700 cursor-pointer text-left"
          >
            Proforma Invoice
          </button>
        </div>
      </div>

      {/* Scrollable F12 Controls */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
        {/* Title & Header */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2.5">
            Title &amp; Copy Settings
          </h3>
          <div className="grid grid-cols-2 gap-3 mb-2">
            <div>
              <label htmlFor="cfg-title" className="block text-xs text-slate-600 mb-1">
                Document Title
              </label>
              <select
                id="cfg-title"
                value={config.invoiceTitle}
                onChange={(e) => setField('invoiceTitle', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="TAX INVOICE">TAX INVOICE</option>
                <option value="BILL OF SUPPLY">BILL OF SUPPLY</option>
                <option value="PROFORMA INVOICE">PROFORMA INVOICE</option>
                <option value="DELIVERY CHALLAN">DELIVERY CHALLAN</option>
                <option value="CREDIT NOTE">CREDIT NOTE</option>
                <option value="DEBIT NOTE">DEBIT NOTE</option>
                <option value="INVOICE">INVOICE</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-copy" className="block text-xs text-slate-600 mb-1">
                Copy Header
              </label>
              <select
                id="cfg-copy"
                value={config.copyLabel}
                onChange={(e) => setField('copyLabel', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="ORIGINAL FOR RECIPIENT">ORIGINAL FOR RECIPIENT</option>
                <option value="DUPLICATE FOR TRANSPORTER">DUPLICATE FOR TRANSPORTER</option>
                <option value="TRIPLICATE FOR SUPPLIER">TRIPLICATE FOR SUPPLIER</option>
                <option value="OFFICE COPY">OFFICE COPY</option>
              </select>
            </div>
          </div>
          <ToggleRow
            label="Show Copy Label on Top Right"
            checked={config.showCopyLabel}
            onChange={(v) => setField('showCopyLabel', v)}
          />
          <ToggleRow
            label="Show e-Invoice IRN / Ack / e-Way Strip"
            checked={config.showEInvoiceIrn}
            onChange={(v) => setField('showEInvoiceIrn', v)}
          />
          <ToggleRow
            label="Show Company Logo"
            checked={config.showCompanyLogo}
            onChange={(v) => setField('showCompanyLogo', v)}
          />
        </section>

        {/* Party & Company Details */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            Company &amp; Party Details
          </h3>
          <ToggleRow
            label="Show Company Address"
            checked={config.showCompanyAddress}
            onChange={(v) => setField('showCompanyAddress', v)}
          />
          <ToggleRow
            label="Show Company GSTIN/UIN"
            checked={config.showCompanyGstin}
            onChange={(v) => setField('showCompanyGstin', v)}
          />
          <ToggleRow
            label="Show Company State & Code"
            checked={config.showCompanyState}
            onChange={(v) => setField('showCompanyState', v)}
          />
          <ToggleRow
            label="Show Company CIN"
            checked={config.showCompanyCin}
            onChange={(v) => setField('showCompanyCin', v)}
          />
          <ToggleRow
            label="Show Company Phone & Email"
            checked={config.showCompanyContact}
            onChange={(v) => setField('showCompanyContact', v)}
          />
          <ToggleRow
            label="Show Company PAN in Footer"
            checked={config.showCompanyPan}
            onChange={(v) => setField('showCompanyPan', v)}
          />
          <ToggleRow
            label="Show Consignee (Ship to) Block"
            checked={config.showConsignee}
            onChange={(v) => setField('showConsignee', v)}
          />
          <ToggleRow
            label="Show Buyer GSTIN/UIN"
            checked={config.showBuyerGstin}
            onChange={(v) => setField('showBuyerGstin', v)}
          />
          <ToggleRow
            label="Show Buyer State & Code"
            checked={config.showBuyerState}
            onChange={(v) => setField('showBuyerState', v)}
          />
          <ToggleRow
            label="Show Place of Supply"
            checked={config.showPlaceOfSupply}
            onChange={(v) => setField('showPlaceOfSupply', v)}
          />
        </section>

        {/* Dispatch & Order Details */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            Voucher, Order &amp; Dispatch Details
          </h3>
          <ToggleRow
            label="Show Delivery Note"
            checked={config.showDeliveryNote}
            onChange={(v) => setField('showDeliveryNote', v)}
          />
          <ToggleRow
            label="Show Mode/Terms of Payment"
            checked={config.showPaymentTerms}
            onChange={(v) => setField('showPaymentTerms', v)}
          />
          <ToggleRow
            label="Show Reference No. & Date"
            checked={config.showReferenceNo}
            onChange={(v) => setField('showReferenceNo', v)}
          />
          <ToggleRow
            label="Show Other References"
            checked={config.showOtherReferences}
            onChange={(v) => setField('showOtherReferences', v)}
          />
          <ToggleRow
            label="Show Buyer's Order No. & Dated"
            checked={config.showBuyerOrder}
            onChange={(v) => setField('showBuyerOrder', v)}
          />
          <ToggleRow
            label="Show Dispatch Doc & Delivery Date"
            checked={config.showDispatchDoc}
            onChange={(v) => setField('showDispatchDoc', v)}
          />
          <ToggleRow
            label="Show Dispatched Through"
            checked={config.showDispatchedThrough}
            onChange={(v) => setField('showDispatchedThrough', v)}
          />
          <ToggleRow
            label="Show Destination"
            checked={config.showDestination}
            onChange={(v) => setField('showDestination', v)}
          />
          <ToggleRow
            label="Show Bill of Lading / LR-RR No."
            checked={config.showLrRrNo}
            onChange={(v) => setField('showLrRrNo', v)}
          />
          <ToggleRow
            label="Show Motor Vehicle No."
            checked={config.showVehicleNo}
            onChange={(v) => setField('showVehicleNo', v)}
          />
          <ToggleRow
            label="Show Terms of Delivery"
            checked={config.showTermsOfDelivery}
            onChange={(v) => setField('showTermsOfDelivery', v)}
          />
        </section>

        {/* Table Columns */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            Item Table Columns
          </h3>
          <ToggleRow
            label="Show Serial No. (Sl No.)"
            checked={config.showSlNo}
            onChange={(v) => setField('showSlNo', v)}
          />
          <ToggleRow
            label="Show Part / Item Code Prefix"
            checked={config.showItemCode}
            onChange={(v) => setField('showItemCode', v)}
          />
          <ToggleRow
            label="Show Additional Item Description"
            checked={config.showSubDescription}
            onChange={(v) => setField('showSubDescription', v)}
          />
          <ToggleRow
            label="Show Batch / Lot No."
            checked={config.showBatchNo}
            onChange={(v) => setField('showBatchNo', v)}
          />
          <ToggleRow
            label="Show HSN/SAC Column"
            checked={config.showHsnColumn}
            onChange={(v) => setField('showHsnColumn', v)}
          />
          <ToggleRow
            label="Show GST Rate % Column"
            checked={config.showGstRateColumn}
            onChange={(v) => setField('showGstRateColumn', v)}
          />
          <ToggleRow
            label="Show Alternate Qty Column"
            checked={config.showAltQtyColumn}
            onChange={(v) => setField('showAltQtyColumn', v)}
          />
          <ToggleRow
            label="Show Rate Column"
            checked={config.showRatePerUnit}
            onChange={(v) => setField('showRatePerUnit', v)}
          />
          <ToggleRow
            label="Show 'per' Unit Column"
            checked={config.showPerColumn}
            onChange={(v) => setField('showPerColumn', v)}
          />
          <ToggleRow
            label="Show Discount % Column"
            checked={config.showDiscountColumn}
            onChange={(v) => setField('showDiscountColumn', v)}
          />
          <ToggleRow
            label="Extend Vertical Column Lines to Bottom"
            checked={config.extendVerticalLines}
            onChange={(v) => setField('extendVerticalLines', v)}
          />
        </section>

        {/* Tax, Currency & Totals */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            Tax Analysis &amp; Currency Format
          </h3>
          <ToggleRow
            label="Group Tax Ledgers by GST Slab %"
            checked={config.groupTaxBySlab}
            onChange={(v) => setField('groupTaxBySlab', v)}
          />
          <ToggleRow
            label="Auto Round Off Grand Total"
            checked={config.autoRoundOff}
            onChange={(v) => setField('autoRoundOff', v)}
          />
          <ToggleRow
            label="Show HSN/SAC Tax Analysis Table"
            checked={config.showHsnSummaryTable}
            onChange={(v) => setField('showHsnSummaryTable', v)}
          />
          <ToggleRow
            label="Show Amount Chargeable in Words"
            checked={config.showAmountInWords}
            onChange={(v) => setField('showAmountInWords', v)}
          />
          <ToggleRow
            label="Show Tax Amount in Words"
            checked={config.showTaxAmountInWords}
            onChange={(v) => setField('showTaxAmountInWords', v)}
          />

          <div className="grid grid-cols-3 gap-2 pt-2">
            <div>
              <label htmlFor="cfg-numsys" className="block text-xs text-slate-600 mb-1">
                Numbering
              </label>
              <select
                id="cfg-numsys"
                value={config.numberSystem}
                onChange={(e) => setField('numberSystem', e.target.value as NumberSystem)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              >
                <option value="indian">Indian (Lakhs)</option>
                <option value="international">Intl (Million)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-curr" className="block text-xs text-slate-600 mb-1">
                Symbol
              </label>
              <input
                id="cfg-curr"
                type="text"
                value={config.currencySymbol}
                onChange={(e) => setField('currencySymbol', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="cfg-words" className="block text-xs text-slate-600 mb-1">
                Words Prefix
              </label>
              <input
                id="cfg-words"
                type="text"
                value={config.currencyWordsPrefix}
                onChange={(e) => setField('currencyWordsPrefix', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>
        </section>

        {/* Footer & Page Layout */}
        <section>
          <h3 className="text-xs font-semibold text-slate-900 border-b border-slate-200 pb-1.5 mb-2">
            Footer, Bank &amp; Page Setup
          </h3>
          <ToggleRow
            label="Show Bank Account Details"
            checked={config.showBankDetails}
            onChange={(v) => setField('showBankDetails', v)}
          />
          <ToggleRow
            label="Show UPI ID in Bank Block"
            checked={config.showUpiDetails}
            onChange={(v) => setField('showUpiDetails', v)}
          />
          <ToggleRow
            label="Show Legal Declaration"
            checked={config.showDeclaration}
            onChange={(v) => setField('showDeclaration', v)}
          />
          <ToggleRow
            label="Show Customer Seal & Signature Space"
            checked={config.showCustomerSeal}
            onChange={(v) => setField('showCustomerSeal', v)}
          />
          <ToggleRow
            label="Show Authorised Signatory Box"
            checked={config.showSignatoryBox}
            onChange={(v) => setField('showSignatoryBox', v)}
          />
          <ToggleRow
            label="Show Digital Signature Image"
            checked={config.showSignatureImage}
            onChange={(v) => setField('showSignatureImage', v)}
          />
          <ToggleRow
            label="Show Jurisdiction Line"
            checked={config.showJurisdiction}
            onChange={(v) => setField('showJurisdiction', v)}
          />
          <ToggleRow
            label="Show 'Computer Generated Invoice'"
            checked={config.showComputerGeneratedNote}
            onChange={(v) => setField('showComputerGeneratedNote', v)}
          />

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label htmlFor="cfg-margin" className="block text-xs text-slate-600 mb-1">
                A4 Page Margin (mm)
              </label>
              <select
                id="cfg-margin"
                value={config.paperMarginMm}
                onChange={(e) => setField('paperMarginMm', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value={6}>6 mm (Narrow)</option>
                <option value={8}>8 mm (Tally Default)</option>
                <option value={10}>10 mm (Standard)</option>
                <option value={12}>12 mm (Wide)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-font" className="block text-xs text-slate-600 mb-1">
                Print Text Density
              </label>
              <select
                id="cfg-font"
                value={config.fontSizeScale}
                onChange={(e) => setField('fontSizeScale', e.target.value as FontScale)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="compact">Compact</option>
                <option value="standard">Standard</option>
                <option value="large">Large</option>
              </select>
            </div>
          </div>
        </section>
      </div>
    </aside>
    </>
  );
}
