import { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2, UserPlus } from 'lucide-react';
import {
  COMMON_UNITS,
  extractStateCodeFromGstin,
  findStateByCode,
  GST_RATES,
  INDIAN_STATES,
} from '../data/indianStates';
import type {
  AdditionalCharge,
  CompanyProfile,
  Customer,
  Invoice,
  LineItem,
  PrintConfig,
  TaxMode,
} from '../types/billing';
import { computeInvoiceTotals, formatMoney } from '../utils/calculations';
import { useConfirm } from './ConfirmDialog';

interface InvoiceEditorProps {
  invoice: Invoice;
  customers: Customer[];
  company: CompanyProfile;
  config: PrintConfig;
  onChange: (next: Invoice) => void;
  onSaveBuyerAsCustomer: (invoice: Invoice) => Promise<boolean> | boolean | void;
}

export function InvoiceEditor({
  invoice,
  customers,
  company,
  config,
  onChange,
  onSaveBuyerAsCustomer,
}: InvoiceEditorProps) {
  const confirm = useConfirm();
  const [showDispatch, setShowDispatch] = useState(false);
  const [showConsigneeSection, setShowConsigneeSection] = useState(
    !invoice.consigneeSameAsBuyer
  );
  const [savedNotice, setSavedNotice] = useState('');

  const calc = computeInvoiceTotals(invoice, company.stateCode, config);

  const updateField = <K extends keyof Invoice>(key: K, val: Invoice[K]) => {
    onChange({
      ...invoice,
      [key]: val,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectCustomer = (custId: string) => {
    if (!custId) {
      updateField('customerId', '');
      return;
    }
    const cust = customers.find((c) => c.id === custId);
    if (!cust) return;
    onChange({
      ...invoice,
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
      updatedAt: new Date().toISOString(),
    });
    if (!cust.shippingSameAsBilling) {
      setShowConsigneeSection(true);
    }
  };

  const handleBuyerGstinChange = (gstinVal: string) => {
    const upper = gstinVal.toUpperCase();
    const detectedCode = extractStateCodeFromGstin(upper);
    const detectedState = detectedCode ? findStateByCode(detectedCode) : undefined;
    onChange({
      ...invoice,
      buyerGstin: upper,
      ...(detectedState
        ? {
            buyerState: detectedState.name,
            buyerStateCode: detectedState.code,
            placeOfSupply: detectedState.name,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleBuyerStateChange = (stateCode: string) => {
    const st = findStateByCode(stateCode);
    if (!st) return;
    onChange({
      ...invoice,
      buyerState: st.name,
      buyerStateCode: st.code,
      placeOfSupply: st.name,
      updatedAt: new Date().toISOString(),
    });
  };

  const updateItem = (id: string, patch: Partial<LineItem>) => {
    onChange({
      ...invoice,
      items: invoice.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      updatedAt: new Date().toISOString(),
    });
  };

  const addItem = () => {
    const newItem: LineItem = {
      id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      itemCode: '',
      description: '',
      subDescription: '',
      batchNo: '',
      hsnSac: '',
      qty: 1,
      unit: 'Nos',
      altQty: '',
      rate: 0,
      discountPercent: 0,
      gstRate: 18,
    };
    updateField('items', [...invoice.items, newItem]);
  };

  const removeItem = async (item: LineItem, idx: number) => {
    if (invoice.items.length <= 1) return;
    const ok = await confirm({
      title: `Remove Item #${idx + 1}?`,
      description: `Remove "${
        item.description.trim() || 'Untitled item'
      }" from this invoice?`,
      confirmLabel: 'Remove Item',
      variant: 'danger',
    });
    if (!ok) return;
    updateField(
      'items',
      invoice.items.filter((it) => it.id !== item.id)
    );
  };

  const addCharge = () => {
    const ch: AdditionalCharge = {
      id: `chg-${Date.now()}`,
      label: 'Freight / Transport Charges',
      amount: 0,
      gstRate: 18,
      isDeduction: false,
    };
    updateField('additionalCharges', [...invoice.additionalCharges, ch]);
  };

  const updateCharge = (id: string, patch: Partial<AdditionalCharge>) => {
    updateField(
      'additionalCharges',
      invoice.additionalCharges.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const removeCharge = async (chg: AdditionalCharge) => {
    const ok = await confirm({
      title: 'Remove Additional Charge?',
      description: `Remove "${
        chg.label.trim() || 'this charge'
      }" from this invoice?`,
      confirmLabel: 'Remove Charge',
      variant: 'danger',
    });
    if (!ok) return;
    updateField(
      'additionalCharges',
      invoice.additionalCharges.filter((c) => c.id !== chg.id)
    );
  };

  const handleQuickSaveCustomer = async () => {
    if (!invoice.buyerName.trim()) return;
    const saved = await onSaveBuyerAsCustomer(invoice);
    if (saved === false) return;
    setSavedNotice('Buyer saved to Customers');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const taxModeDescription =
    calc.resolvedTaxMode === 'intra'
      ? 'Intra-State (CGST + SGST)'
      : calc.resolvedTaxMode === 'inter'
        ? 'Inter-State (IGST)'
        : 'Exempt / No GST';

  return (
    <div className="space-y-4">
      {/* Section 1: Voucher & Tax Mode */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Voucher &amp; Tax Details
          </h2>
          <span className="text-xs text-slate-500">{taxModeDescription}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="inv-no" className="block text-xs font-medium text-slate-700 mb-1">
              Invoice / Voucher No.
            </label>
            <input
              id="inv-no"
              type="text"
              value={invoice.voucherNo}
              onChange={(e) => updateField('voucherNo', e.target.value)}
              placeholder="SGE/26-27/001"
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono-num text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="inv-date" className="block text-xs font-medium text-slate-700 mb-1">
              Invoice Date
            </label>
            <input
              id="inv-date"
              type="date"
              value={invoice.voucherDate}
              onChange={(e) => updateField('voucherDate', e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="inv-taxmode" className="block text-xs font-medium text-slate-700 mb-1">
              GST Supply Type
            </label>
            <select
              id="inv-taxmode"
              value={invoice.taxMode}
              onChange={(e) => updateField('taxMode', e.target.value as TaxMode)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="auto">Auto (By State Code)</option>
              <option value="intra">Intra-State (CGST + SGST)</option>
              <option value="inter">Inter-State (IGST)</option>
              <option value="none">No GST / Exempt</option>
            </select>
          </div>
        </div>

        {config.showEInvoiceIrn && (
          <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label htmlFor="inv-irn" className="block text-xs font-medium text-slate-700 mb-1">
                e-Invoice IRN Hash
              </label>
              <input
                id="inv-irn"
                type="text"
                value={invoice.irn}
                onChange={(e) => updateField('irn', e.target.value)}
                placeholder="64-character IRN"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inv-ack" className="block text-xs font-medium text-slate-700 mb-1">
                Ack No.
              </label>
              <input
                id="inv-ack"
                type="text"
                value={invoice.ackNo}
                onChange={(e) => updateField('ackNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inv-ackdate" className="block text-xs font-medium text-slate-700 mb-1">
                Ack Date
              </label>
              <input
                id="inv-ackdate"
                type="date"
                value={invoice.ackDate}
                onChange={(e) => updateField('ackDate', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inv-eway" className="block text-xs font-medium text-slate-700 mb-1">
                e-Way Bill No.
              </label>
              <input
                id="inv-eway"
                type="text"
                value={invoice.eWayBillNo}
                onChange={(e) => updateField('eWayBillNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Buyer & Consignee */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 mb-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Party Details — Buyer (Bill to)
          </h2>
          <div className="flex items-center gap-2">
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-700">{savedNotice}</span>
            )}
            <button
              type="button"
              onClick={() => void handleQuickSaveCustomer()}
              disabled={!invoice.buyerName.trim()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save to Customers</span>
            </button>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="party-select" className="block text-xs font-medium text-slate-700 mb-1">
              Load Saved Customer Ledger
            </label>
            <select
              id="party-select"
              value={invoice.customerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">-- Enter Party Manually or Pick Saved Customer --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.gstin ? `(${c.gstin})` : ''} — {c.state}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="buyer-name" className="block text-xs font-medium text-slate-700 mb-1">
                Buyer / Party Name
              </label>
              <input
                id="buyer-name"
                type="text"
                value={invoice.buyerName}
                onChange={(e) => updateField('buyerName', e.target.value)}
                placeholder="M/s Customer Enterprises"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="buyer-gstin" className="block text-xs font-medium text-slate-700 mb-1">
                Buyer GSTIN / UIN
              </label>
              <input
                id="buyer-gstin"
                type="text"
                maxLength={15}
                value={invoice.buyerGstin}
                onChange={(e) => handleBuyerGstinChange(e.target.value)}
                placeholder="27AABCU9603R1ZM"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm font-mono uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="buyer-state" className="block text-xs font-medium text-slate-700 mb-1">
                State &amp; Code
              </label>
              <select
                id="buyer-state"
                value={invoice.buyerStateCode}
                onChange={(e) => handleBuyerStateChange(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.code} - {st.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="buyer-pos" className="block text-xs font-medium text-slate-700 mb-1">
                Place of Supply
              </label>
              <input
                id="buyer-pos"
                type="text"
                value={invoice.placeOfSupply}
                onChange={(e) => updateField('placeOfSupply', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="buyer-addr" className="block text-xs font-medium text-slate-700 mb-1">
              Billing Address
            </label>
            <textarea
              id="buyer-addr"
              rows={2}
              value={invoice.buyerAddress}
              onChange={(e) => updateField('buyerAddress', e.target.value)}
              placeholder="Street, Area, City - PIN Code"
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Consignee Toggle */}
          <div className="pt-1">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={invoice.consigneeSameAsBuyer}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    updateField('consigneeSameAsBuyer', checked);
                    setShowConsigneeSection(!checked);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                <span>Consignee (Ship to) is same as Buyer</span>
              </label>

              {!invoice.consigneeSameAsBuyer && (
                <button
                  type="button"
                  onClick={() => setShowConsigneeSection((s) => !s)}
                  className="text-xs text-blue-700 hover:underline cursor-pointer"
                >
                  {showConsigneeSection ? 'Hide Ship-to' : 'Edit Ship-to'}
                </button>
              )}
            </div>

            {!invoice.consigneeSameAsBuyer && showConsigneeSection && (
              <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cons-name" className="block text-xs text-slate-600 mb-1">
                      Consignee Name
                    </label>
                    <input
                      id="cons-name"
                      type="text"
                      value={invoice.consigneeName}
                      onChange={(e) => updateField('consigneeName', e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="cons-gstin" className="block text-xs text-slate-600 mb-1">
                      Consignee GSTIN
                    </label>
                    <input
                      id="cons-gstin"
                      type="text"
                      value={invoice.consigneeGstin}
                      onChange={(e) => updateField('consigneeGstin', e.target.value.toUpperCase())}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono uppercase"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="cons-addr" className="block text-xs text-slate-600 mb-1">
                    Shipping Address
                  </label>
                  <textarea
                    id="cons-addr"
                    rows={2}
                    value={invoice.consigneeAddress}
                    onChange={(e) => updateField('consigneeAddress', e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 3: Order & Dispatch Details (Collapsible) */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowDispatch((s) => !s)}
          aria-expanded={showDispatch}
          className="flex w-full items-center justify-between px-4 py-3 text-left cursor-pointer hover:bg-slate-50 rounded-lg"
        >
          <div>
            <span className="font-display text-sm font-semibold text-slate-900">
              Order, Reference &amp; Dispatch Details
            </span>
            <span className="ml-2 text-xs text-slate-500">
              {invoice.paymentTerms || 'Terms'} · {invoice.dispatchedThrough || 'Transport'}
            </span>
          </div>
          {showDispatch ? (
            <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
          )}
        </button>

        {showDispatch && (
          <div className="border-t border-slate-100 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="disp-dn" className="block text-xs text-slate-600 mb-1">
                Delivery Note
              </label>
              <input
                id="disp-dn"
                type="text"
                value={invoice.deliveryNote}
                onChange={(e) => updateField('deliveryNote', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-pay" className="block text-xs text-slate-600 mb-1">
                Mode / Terms of Payment
              </label>
              <input
                id="disp-pay"
                type="text"
                value={invoice.paymentTerms}
                onChange={(e) => updateField('paymentTerms', e.target.value)}
                placeholder="30 Days / NEFT / Advance"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-ref" className="block text-xs text-slate-600 mb-1">
                Reference No. &amp; Date
              </label>
              <input
                id="disp-ref"
                type="text"
                value={invoice.referenceNo}
                onChange={(e) => updateField('referenceNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-other" className="block text-xs text-slate-600 mb-1">
                Other References
              </label>
              <input
                id="disp-other"
                type="text"
                value={invoice.otherReferences}
                onChange={(e) => updateField('otherReferences', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-po" className="block text-xs text-slate-600 mb-1">
                Buyer&apos;s Order No.
              </label>
              <input
                id="disp-po"
                type="text"
                value={invoice.buyerOrderNo}
                onChange={(e) => updateField('buyerOrderNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-podate" className="block text-xs text-slate-600 mb-1">
                Order Dated
              </label>
              <input
                id="disp-podate"
                type="date"
                value={invoice.buyerOrderDate}
                onChange={(e) => updateField('buyerOrderDate', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-doc" className="block text-xs text-slate-600 mb-1">
                Dispatch Doc No.
              </label>
              <input
                id="disp-doc"
                type="text"
                value={invoice.dispatchDocNo}
                onChange={(e) => updateField('dispatchDocNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-dndate" className="block text-xs text-slate-600 mb-1">
                Delivery Note Date
              </label>
              <input
                id="disp-dndate"
                type="date"
                value={invoice.deliveryNoteDate}
                onChange={(e) => updateField('deliveryNoteDate', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-thru" className="block text-xs text-slate-600 mb-1">
                Dispatched Through
              </label>
              <input
                id="disp-thru"
                type="text"
                value={invoice.dispatchedThrough}
                onChange={(e) => updateField('dispatchedThrough', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-dest" className="block text-xs text-slate-600 mb-1">
                Destination
              </label>
              <input
                id="disp-dest"
                type="text"
                value={invoice.destination}
                onChange={(e) => updateField('destination', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-lr" className="block text-xs text-slate-600 mb-1">
                Bill of Lading / LR-RR No.
              </label>
              <input
                id="disp-lr"
                type="text"
                value={invoice.lrRrNo}
                onChange={(e) => updateField('lrRrNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="disp-veh" className="block text-xs text-slate-600 mb-1">
                Motor Vehicle No.
              </label>
              <input
                id="disp-veh"
                type="text"
                value={invoice.vehicleNo}
                onChange={(e) => updateField('vehicleNo', e.target.value)}
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="disp-terms" className="block text-xs text-slate-600 mb-1">
                Terms of Delivery
              </label>
              <input
                id="disp-terms"
                type="text"
                value={invoice.termsOfDelivery}
                onChange={(e) => updateField('termsOfDelivery', e.target.value)}
                placeholder="Ex-Works, Freight Paid / Door Delivery"
                className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 4: Line Items */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Items &amp; Services ({invoice.items.length})
          </h2>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Item</span>
          </button>
        </div>

        <div className="space-y-3">
          {invoice.items.map((item, idx) => {
            const lineCalc = calc.lines[idx];
            return (
              <div
                key={item.id}
                className="rounded-md border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Item #{idx + 1} · Taxable: {config.currencySymbol}{' '}
                    <span className="font-mono-num">
                      {formatMoney(lineCalc?.taxableValue ?? 0, config.numberSystem)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void removeItem(item, idx)}
                    disabled={invoice.items.length <= 1}
                    aria-label={`Remove item ${idx + 1}`}
                    className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-8">
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Description of Goods / Service
                    </label>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      placeholder="Product or service name"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      HSN / SAC Code
                    </label>
                    <input
                      type="text"
                      value={item.hsnSac}
                      onChange={(e) => updateItem(item.id, { hsnSac: e.target.value })}
                      placeholder="8501"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono-num text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Qty</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.qty}
                      onChange={(e) =>
                        updateItem(item.id, { qty: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono-num text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Unit</label>
                    <select
                      value={item.unit}
                      onChange={(e) => updateItem(item.id, { unit: e.target.value })}
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900"
                    >
                      {COMMON_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Rate ({config.currencySymbol})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.rate}
                      onChange={(e) =>
                        updateItem(item.id, { rate: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono-num text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">Disc %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={item.discountPercent}
                      onChange={(e) =>
                        updateItem(item.id, {
                          discountPercent: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono-num text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">GST %</label>
                    <select
                      value={item.gstRate}
                      onChange={(e) =>
                        updateItem(item.id, { gstRate: parseFloat(e.target.value) || 0 })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-mono-num text-slate-900"
                    >
                      {GST_RATES.map((r) => (
                        <option key={r} value={r}>
                          {r}%
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional sub-description / code / batch */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={item.subDescription}
                    onChange={(e) => updateItem(item.id, { subDescription: e.target.value })}
                    placeholder="Additional description / specs (optional)"
                    className="sm:col-span-2 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                  />
                  <input
                    type="text"
                    value={item.itemCode}
                    onChange={(e) => updateItem(item.id, { itemCode: e.target.value })}
                    placeholder="Item / Part Code"
                    className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 5: Additional Ledgers (Freight / Packing / Discount) & Summary */}
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Additional Charges &amp; Tax Summary
          </h2>
          <button
            type="button"
            onClick={addCharge}
            className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Ledger Charge</span>
          </button>
        </div>

        {invoice.additionalCharges.length > 0 && (
          <div className="space-y-2 mb-3">
            {invoice.additionalCharges.map((chg) => (
              <div key={chg.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={chg.label}
                  onChange={(e) => updateCharge(chg.id, { label: e.target.value })}
                  placeholder="Ledger name (e.g. Freight)"
                  className="col-span-5 rounded border border-slate-300 px-2.5 py-1 text-xs"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={chg.amount}
                  onChange={(e) =>
                    updateCharge(chg.id, { amount: parseFloat(e.target.value) || 0 })
                  }
                  className="col-span-3 rounded border border-slate-300 px-2 py-1 text-xs font-mono-num"
                />
                <select
                  value={chg.gstRate}
                  onChange={(e) =>
                    updateCharge(chg.id, { gstRate: parseFloat(e.target.value) || 0 })
                  }
                  className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono-num"
                >
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      GST {r}%
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void removeCharge(chg)}
                  aria-label="Remove charge"
                  className="col-span-1 flex justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div>
            <div className="text-slate-500">Taxable Value</div>
            <div className="font-mono-num font-semibold text-slate-900 text-sm mt-0.5">
              {config.currencySymbol} {formatMoney(calc.totalTaxableValue, config.numberSystem)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Total GST</div>
            <div className="font-mono-num font-semibold text-slate-900 text-sm mt-0.5">
              {config.currencySymbol} {formatMoney(calc.totalTaxAmount, config.numberSystem)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Round Off</div>
            <div className="font-mono-num font-semibold text-slate-900 text-sm mt-0.5">
              {calc.roundOffAmount >= 0 ? '+' : ''}
              {formatMoney(calc.roundOffAmount, config.numberSystem)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Grand Total</div>
            <div className="font-mono-num font-bold text-blue-700 text-base mt-0.5">
              {config.currencySymbol} {formatMoney(calc.grandTotal, config.numberSystem)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
