import type { CompanyProfile, Invoice, PrintConfig } from '../types/billing';
import {
  computeInvoiceTotals,
  formatMoney,
  formatTallyDate,
} from '../utils/calculations';

interface TallyInvoicePreviewProps {
  invoice: Invoice;
  company: CompanyProfile;
  config: PrintConfig;
  zoomPercent: number;
}

export function TallyInvoicePreview({
  invoice,
  company,
  config,
  zoomPercent,
}: TallyInvoicePreviewProps) {
  const calc = computeInvoiceTotals(invoice, company.stateCode, config);
  const marginMm = Math.max(6, Math.min(14, config.paperMarginMm || 8));

  const fontSizePx =
    config.fontSizeScale === 'compact'
      ? 10.5
      : config.fontSizeScale === 'large'
        ? 12.2
        : 11.3;

  const consigneeName = invoice.consigneeSameAsBuyer
    ? invoice.buyerName
    : invoice.consigneeName || invoice.buyerName;
  const consigneeAddress = invoice.consigneeSameAsBuyer
    ? invoice.buyerAddress
    : invoice.consigneeAddress || invoice.buyerAddress;
  const consigneeGstin = invoice.consigneeSameAsBuyer
    ? invoice.buyerGstin
    : invoice.consigneeGstin || invoice.buyerGstin;
  const consigneeState = invoice.consigneeSameAsBuyer
    ? invoice.buyerState
    : invoice.consigneeState || invoice.buyerState;
  const consigneeStateCode = invoice.consigneeSameAsBuyer
    ? invoice.buyerStateCode
    : invoice.consigneeStateCode || invoice.buyerStateCode;

  const metaRows: {
    lLabel: string;
    lVal: string;
    rLabel: string;
    rVal: string;
  }[] = [
    {
      lLabel: 'Invoice No.',
      lVal: invoice.voucherNo,
      rLabel: 'Dated',
      rVal: formatTallyDate(invoice.voucherDate),
    },
  ];

  if (config.showDeliveryNote || config.showPaymentTerms) {
    metaRows.push({
      lLabel: config.showDeliveryNote ? 'Delivery Note' : '',
      lVal: config.showDeliveryNote ? invoice.deliveryNote : '',
      rLabel: config.showPaymentTerms ? 'Mode/Terms of Payment' : '',
      rVal: config.showPaymentTerms ? invoice.paymentTerms : '',
    });
  }
  if (config.showReferenceNo || config.showOtherReferences) {
    metaRows.push({
      lLabel: config.showReferenceNo ? 'Reference No. & Date.' : '',
      lVal: config.showReferenceNo ? invoice.referenceNo : '',
      rLabel: config.showOtherReferences ? 'Other References' : '',
      rVal: config.showOtherReferences ? invoice.otherReferences : '',
    });
  }
  if (config.showBuyerOrder) {
    metaRows.push({
      lLabel: "Buyer's Order No.",
      lVal: invoice.buyerOrderNo,
      rLabel: 'Dated',
      rVal: formatTallyDate(invoice.buyerOrderDate),
    });
  }
  if (config.showDispatchDoc) {
    metaRows.push({
      lLabel: 'Dispatch Doc No.',
      lVal: invoice.dispatchDocNo,
      rLabel: 'Delivery Note Date',
      rVal: formatTallyDate(invoice.deliveryNoteDate),
    });
  }
  if (config.showDispatchedThrough || config.showDestination) {
    metaRows.push({
      lLabel: config.showDispatchedThrough ? 'Dispatched through' : '',
      lVal: config.showDispatchedThrough ? invoice.dispatchedThrough : '',
      rLabel: config.showDestination ? 'Destination' : '',
      rVal: config.showDestination ? invoice.destination : '',
    });
  }
  if (config.showLrRrNo || config.showVehicleNo) {
    metaRows.push({
      lLabel: config.showLrRrNo ? 'Bill of Lading/LR-RR No.' : '',
      lVal: config.showLrRrNo ? invoice.lrRrNo : '',
      rLabel: config.showVehicleNo ? 'Motor Vehicle No.' : '',
      rVal: config.showVehicleNo ? invoice.vehicleNo : '',
    });
  }

  const colCount =
    (config.showSlNo ? 1 : 0) +
    1 + // Description
    (config.showHsnColumn ? 1 : 0) +
    (config.showGstRateColumn ? 1 : 0) +
    (config.showAltQtyColumn ? 1 : 0) +
    1 + // Quantity
    (config.showRatePerUnit ? 1 : 0) +
    (config.showPerColumn ? 1 : 0) +
    (config.showDiscountColumn ? 1 : 0) +
    1; // Amount

  const isInter = calc.resolvedTaxMode === 'inter';
  const scale = zoomPercent / 100;

  return (
    <div className="print-only-container flex justify-center overflow-x-auto pb-4">
      <div
        data-testid="tally-a4-sheet"
        className="tally-sheet bg-white shadow-md border border-slate-300 shrink-0"
        style={{
          width: '210mm',
          minHeight: '297mm',
          padding: `${marginMm}mm`,
          fontSize: `${fontSizePx}px`,
          lineHeight: 1.32,
          transform: scale !== 1 ? `scale(${scale})` : undefined,
          transformOrigin: 'top center',
          marginBottom: scale < 1 ? `-${(1 - scale) * 297}mm` : undefined,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Title + Copy Label */}
        <div className="relative flex items-baseline justify-center pb-1">
          <h1
            className="font-bold tracking-wide text-black"
            style={{ fontSize: `${fontSizePx + 4}px` }}
          >
            {config.invoiceTitle || 'TAX INVOICE'}
          </h1>
          {config.showCopyLabel && config.copyLabel && (
            <span
              className="absolute right-0 italic text-black"
              style={{ fontSize: `${fontSizePx - 1}px` }}
            >
              ({config.copyLabel})
            </span>
          )}
        </div>

        {/* Optional e-Invoice IRN Strip */}
        {config.showEInvoiceIrn &&
          (invoice.irn || invoice.ackNo || invoice.eWayBillNo) && (
            <div className="border border-b-0 border-black px-2 py-1 text-[0.9em]">
              {invoice.irn && (
                <div>
                  <span className="font-semibold">IRN : </span>
                  <span className="font-mono break-all">{invoice.irn}</span>
                </div>
              )}
              {(invoice.ackNo || invoice.ackDate || invoice.eWayBillNo) && (
                <div className="flex flex-wrap gap-x-6">
                  {invoice.ackNo && (
                    <span>
                      Ack No. : <strong>{invoice.ackNo}</strong>
                    </span>
                  )}
                  {invoice.ackDate && (
                    <span>
                      Ack Date : <strong>{formatTallyDate(invoice.ackDate)}</strong>
                    </span>
                  )}
                  {invoice.eWayBillNo && (
                    <span>
                      e-Way Bill No. : <strong>{invoice.eWayBillNo}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

        {/* Main Outer Border Frame */}
        <div className="flex-1 flex flex-col border border-black">
          {/* Header Split: Seller/Consignee/Buyer (Left) | Voucher & Dispatch Metadata (Right) */}
          <div className="grid grid-cols-2 border-b border-black">
            {/* Left Side */}
            <div className="border-r border-black flex flex-col">
              {/* Seller Company Block */}
              <div className="p-1.5 flex items-start gap-2.5">
                {config.showCompanyLogo && company.logoDataUrl && (
                  <img
                    src={company.logoDataUrl}
                    alt={`${company.name} logo`}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-[1.06em] leading-tight">
                    {company.name}
                  </div>
                  {config.showCompanyAddress && company.address && (
                    <div className="whitespace-pre-line text-[0.94em] mt-0.5">
                      {company.address}
                    </div>
                  )}
                  {config.showCompanyGstin && company.gstin && (
                    <div className="text-[0.94em] mt-0.5">
                      GSTIN/UIN: <span className="font-semibold">{company.gstin}</span>
                    </div>
                  )}
                  {config.showCompanyState && company.state && (
                    <div className="text-[0.94em]">
                      State Name : {company.state}, Code : {company.stateCode}
                    </div>
                  )}
                  {config.showCompanyCin && company.cin && (
                    <div className="text-[0.92em]">CIN: {company.cin}</div>
                  )}
                  {config.showCompanyContact && (company.phone || company.email) && (
                    <div className="text-[0.92em]">
                      {company.phone && <span>Contact : {company.phone}</span>}
                      {company.phone && company.email && <span> · </span>}
                      {company.email && <span>E-Mail : {company.email}</span>}
                    </div>
                  )}
                </div>
              </div>

              {/* Consignee (Ship to) */}
              {config.showConsignee && (
                <div className="border-t border-black p-1.5">
                  <div className="text-[0.88em] text-black">Consignee (Ship to)</div>
                  <div className="font-bold mt-0.5">
                    {consigneeName || '—'}
                  </div>
                  {consigneeAddress && (
                    <div className="whitespace-pre-line text-[0.94em]">
                      {consigneeAddress}
                    </div>
                  )}
                  {config.showBuyerGstin && consigneeGstin && (
                    <div className="text-[0.94em]">
                      GSTIN/UIN : {consigneeGstin}
                    </div>
                  )}
                  {config.showBuyerState && consigneeState && (
                    <div className="text-[0.94em]">
                      State Name : {consigneeState}, Code : {consigneeStateCode}
                    </div>
                  )}
                </div>
              )}

              {/* Buyer (Bill to) */}
              <div className="border-t border-black p-1.5 flex-1">
                <div className="text-[0.88em] text-black">Buyer (Bill to)</div>
                <div className="font-bold mt-0.5">
                  {invoice.buyerName || 'Cash / Walk-in Customer'}
                </div>
                {invoice.buyerAddress && (
                  <div className="whitespace-pre-line text-[0.94em]">
                    {invoice.buyerAddress}
                  </div>
                )}
                {config.showBuyerGstin && invoice.buyerGstin && (
                  <div className="text-[0.94em]">
                    GSTIN/UIN : {invoice.buyerGstin}
                  </div>
                )}
                {config.showBuyerState && invoice.buyerState && (
                  <div className="text-[0.94em]">
                    State Name : {invoice.buyerState}, Code : {invoice.buyerStateCode}
                  </div>
                )}
                {config.showPlaceOfSupply && invoice.placeOfSupply && (
                  <div className="text-[0.94em]">
                    Place of Supply : {invoice.placeOfSupply}
                  </div>
                )}
              </div>
            </div>

            {/* Right Side Voucher Metadata Grid */}
            <div className="flex flex-col">
              {metaRows.map((row, i) => (
                <div
                  key={`${row.lLabel}-${row.rLabel}-${i}`}
                  className={`grid grid-cols-2 ${i > 0 ? 'border-t border-black' : ''}`}
                >
                  <div className="border-r border-black px-1.5 py-1 min-h-[30px]">
                    {row.lLabel && (
                      <div className="text-[0.85em] leading-tight">{row.lLabel}</div>
                    )}
                    <div className="font-bold text-[0.96em] min-h-[14px] break-words">
                      {row.lVal}
                    </div>
                  </div>
                  <div className="px-1.5 py-1 min-h-[30px]">
                    {row.rLabel && (
                      <div className="text-[0.85em] leading-tight">{row.rLabel}</div>
                    )}
                    <div className="font-bold text-[0.96em] min-h-[14px] break-words">
                      {row.rVal}
                    </div>
                  </div>
                </div>
              ))}

              {config.showTermsOfDelivery && (
                <div className="border-t border-black px-1.5 py-1 flex-1 min-h-[42px]">
                  <div className="text-[0.85em]">Terms of Delivery</div>
                  <div className="font-bold text-[0.95em] whitespace-pre-line mt-0.5">
                    {invoice.termsOfDelivery}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table (flex-1 stretches vertical column borders down to Total row like TallyPrime!) */}
          <div className="flex-1 flex flex-col">
            <table
              className="w-full border-collapse flex-1"
              style={{ height: config.extendVerticalLines ? '100%' : 'auto' }}
            >
              <thead>
                <tr className="border-b border-black">
                  {config.showSlNo && (
                    <th className="border-r border-black px-1 py-1 text-center font-normal w-[30px]">
                      Sl<br />No.
                    </th>
                  )}
                  <th className="border-r border-black px-1.5 py-1 text-left font-normal">
                    Description of Goods
                  </th>
                  {config.showHsnColumn && (
                    <th className="border-r border-black px-1.5 py-1 text-center font-normal w-[66px]">
                      HSN/SAC
                    </th>
                  )}
                  {config.showGstRateColumn && (
                    <th className="border-r border-black px-1 py-1 text-right font-normal w-[42px]">
                      GST<br />Rate
                    </th>
                  )}
                  {config.showAltQtyColumn && (
                    <th className="border-r border-black px-1 py-1 text-right font-normal w-[58px]">
                      Alt.<br />Qty
                    </th>
                  )}
                  <th className="border-r border-black px-1.5 py-1 text-right font-normal w-[70px]">
                    Quantity
                  </th>
                  {config.showRatePerUnit && (
                    <th className="border-r border-black px-1.5 py-1 text-right font-normal w-[76px]">
                      Rate
                    </th>
                  )}
                  {config.showPerColumn && (
                    <th className="border-r border-black px-1 py-1 text-center font-normal w-[36px]">
                      per
                    </th>
                  )}
                  {config.showDiscountColumn && (
                    <th className="border-r border-black px-1 py-1 text-right font-normal w-[46px]">
                      Disc. %
                    </th>
                  )}
                  <th className="px-1.5 py-1 text-right font-normal w-[96px]">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {calc.lines.map((line, index) => (
                  <tr key={line.item.id} className="align-top">
                    {config.showSlNo && (
                      <td className="border-r border-black px-1 py-1 text-center">
                        {index + 1}
                      </td>
                    )}
                    <td className="border-r border-black px-1.5 py-1">
                      <div className="font-bold">
                        {config.showItemCode && line.item.itemCode
                          ? `[${line.item.itemCode}] `
                          : ''}
                        {line.item.description || '—'}
                      </div>
                      {config.showSubDescription && line.item.subDescription && (
                        <div className="pl-2 italic text-[0.9em]">
                          {line.item.subDescription}
                        </div>
                      )}
                      {config.showBatchNo && line.item.batchNo && (
                        <div className="pl-2 text-[0.88em]">
                          Batch: {line.item.batchNo}
                        </div>
                      )}
                    </td>
                    {config.showHsnColumn && (
                      <td className="border-r border-black px-1.5 py-1 text-center">
                        {line.item.hsnSac}
                      </td>
                    )}
                    {config.showGstRateColumn && (
                      <td className="border-r border-black px-1 py-1 text-right">
                        {line.item.gstRate}%
                      </td>
                    )}
                    {config.showAltQtyColumn && (
                      <td className="border-r border-black px-1 py-1 text-right">
                        {line.item.altQty}
                      </td>
                    )}
                    <td className="border-r border-black px-1.5 py-1 text-right font-bold whitespace-nowrap">
                      {line.item.qty} {line.item.unit}
                    </td>
                    {config.showRatePerUnit && (
                      <td className="border-r border-black px-1.5 py-1 text-right whitespace-nowrap">
                        {formatMoney(line.item.rate, config.numberSystem)}
                      </td>
                    )}
                    {config.showPerColumn && (
                      <td className="border-r border-black px-1 py-1 text-center">
                        {line.item.unit}
                      </td>
                    )}
                    {config.showDiscountColumn && (
                      <td className="border-r border-black px-1 py-1 text-right">
                        {line.item.discountPercent > 0
                          ? `${line.item.discountPercent}%`
                          : ''}
                      </td>
                    )}
                    <td className="px-1.5 py-1 text-right font-bold whitespace-nowrap">
                      {formatMoney(line.taxableValue, config.numberSystem)}
                    </td>
                  </tr>
                ))}

                {/* Additional Charges inside table body */}
                {invoice.additionalCharges.map((chg) => {
                  const signed = chg.isDeduction
                    ? -Math.abs(chg.amount)
                    : Math.abs(chg.amount);
                  return (
                    <tr key={chg.id} className="align-top">
                      {config.showSlNo && <td className="border-r border-black px-1 py-0.5" />}
                      <td className="border-r border-black px-1.5 py-0.5 text-right font-bold italic">
                        {chg.label}
                      </td>
                      {config.showHsnColumn && <td className="border-r border-black" />}
                      {config.showGstRateColumn && <td className="border-r border-black" />}
                      {config.showAltQtyColumn && <td className="border-r border-black" />}
                      <td className="border-r border-black" />
                      {config.showRatePerUnit && <td className="border-r border-black" />}
                      {config.showPerColumn && <td className="border-r border-black" />}
                      {config.showDiscountColumn && <td className="border-r border-black" />}
                      <td className="px-1.5 py-0.5 text-right font-bold whitespace-nowrap">
                        {formatMoney(signed, config.numberSystem)}
                      </td>
                    </tr>
                  );
                })}

                {/* Tax Ledger Rows (CGST / SGST / IGST) */}
                {calc.taxLedgerRows.map((taxRow) => (
                  <tr key={taxRow.label} className="align-top">
                    {config.showSlNo && <td className="border-r border-black px-1 py-0.5" />}
                    <td className="border-r border-black px-1.5 py-0.5 text-right font-bold italic">
                      {taxRow.label}
                    </td>
                    {config.showHsnColumn && <td className="border-r border-black" />}
                    {config.showGstRateColumn && <td className="border-r border-black" />}
                    {config.showAltQtyColumn && <td className="border-r border-black" />}
                    <td className="border-r border-black" />
                    {config.showRatePerUnit && <td className="border-r border-black" />}
                    {config.showPerColumn && <td className="border-r border-black" />}
                    {config.showDiscountColumn && <td className="border-r border-black" />}
                    <td className="px-1.5 py-0.5 text-right font-bold whitespace-nowrap">
                      {formatMoney(taxRow.amount, config.numberSystem)}
                    </td>
                  </tr>
                ))}

                {/* Round Off Row */}
                {calc.roundOffAmount !== 0 && (
                  <tr className="align-top">
                    {config.showSlNo && <td className="border-r border-black px-1 py-0.5" />}
                    <td className="border-r border-black px-1.5 py-0.5 text-right italic">
                      Round Off {calc.roundOffAmount < 0 ? '(-)' : '(+)'}
                    </td>
                    {config.showHsnColumn && <td className="border-r border-black" />}
                    {config.showGstRateColumn && <td className="border-r border-black" />}
                    {config.showAltQtyColumn && <td className="border-r border-black" />}
                    <td className="border-r border-black" />
                    {config.showRatePerUnit && <td className="border-r border-black" />}
                    {config.showPerColumn && <td className="border-r border-black" />}
                    {config.showDiscountColumn && <td className="border-r border-black" />}
                    <td className="px-1.5 py-0.5 text-right whitespace-nowrap">
                      {formatMoney(calc.roundOffAmount, config.numberSystem)}
                    </td>
                  </tr>
                )}

                {/* Filler Spacer Row so Tally vertical lines reach cleanly to the Total row */}
                {config.extendVerticalLines && (
                  <tr style={{ height: '100%' }}>
                    {Array.from({ length: colCount }).map((_, idx) => (
                      <td
                        key={idx}
                        className={
                          idx < colCount - 1
                            ? 'border-r border-black min-h-[24px]'
                            : 'min-h-[24px]'
                        }
                      >
                        &nbsp;
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t border-b border-black">
                  {config.showSlNo && <td className="border-r border-black px-1 py-1" />}
                  <td className="border-r border-black px-1.5 py-1 text-right font-bold">
                    Total
                  </td>
                  {config.showHsnColumn && <td className="border-r border-black" />}
                  {config.showGstRateColumn && <td className="border-r border-black" />}
                  {config.showAltQtyColumn && <td className="border-r border-black" />}
                  <td className="border-r border-black px-1.5 py-1 text-right font-bold whitespace-nowrap">
                    {calc.qtyTotals.map((q) => `${q.qty} ${q.unit}`).join(', ')}
                  </td>
                  {config.showRatePerUnit && <td className="border-r border-black" />}
                  {config.showPerColumn && <td className="border-r border-black" />}
                  {config.showDiscountColumn && <td className="border-r border-black" />}
                  <td className="px-1.5 py-1 text-right font-bold text-[1.06em] whitespace-nowrap">
                    {config.currencySymbol} {formatMoney(calc.grandTotal, config.numberSystem)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Amount Chargeable (in words) */}
          {config.showAmountInWords && (
            <div className="border-b border-black px-1.5 py-1">
              <div className="flex items-center justify-between text-[0.9em]">
                <span>Amount Chargeable (in words)</span>
                <span className="italic">E. &amp; O.E</span>
              </div>
              <div className="font-bold mt-0.5">{calc.amountInWords}</div>
            </div>
          )}

          {/* HSN / SAC Tax Analysis Table */}
          {config.showHsnSummaryTable && calc.hsnSummary.length > 0 && (
            <div className="border-b border-black">
              <table className="w-full border-collapse text-[0.9em]">
                <thead>
                  <tr className="border-b border-black">
                    <th
                      rowSpan={2}
                      className="border-r border-black px-1.5 py-0.5 text-center font-normal"
                    >
                      HSN/SAC
                    </th>
                    <th
                      rowSpan={2}
                      className="border-r border-black px-1.5 py-0.5 text-right font-normal"
                    >
                      Taxable<br />Value
                    </th>
                    {isInter ? (
                      <th
                        colSpan={2}
                        className="border-r border-b border-black px-1.5 py-0.5 text-center font-normal"
                      >
                        IGST
                      </th>
                    ) : (
                      <>
                        <th
                          colSpan={2}
                          className="border-r border-b border-black px-1.5 py-0.5 text-center font-normal"
                        >
                          CGST
                        </th>
                        <th
                          colSpan={2}
                          className="border-r border-b border-black px-1.5 py-0.5 text-center font-normal"
                        >
                          SGST/UTGST
                        </th>
                      </>
                    )}
                    <th
                      rowSpan={2}
                      className="px-1.5 py-0.5 text-right font-normal"
                    >
                      Total<br />Tax Amount
                    </th>
                  </tr>
                  <tr className="border-b border-black">
                    {isInter ? (
                      <>
                        <th className="border-r border-black px-1 py-0.5 text-center font-normal">
                          Rate
                        </th>
                        <th className="border-r border-black px-1.5 py-0.5 text-right font-normal">
                          Amount
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="border-r border-black px-1 py-0.5 text-center font-normal">
                          Rate
                        </th>
                        <th className="border-r border-black px-1.5 py-0.5 text-right font-normal">
                          Amount
                        </th>
                        <th className="border-r border-black px-1 py-0.5 text-center font-normal">
                          Rate
                        </th>
                        <th className="border-r border-black px-1.5 py-0.5 text-right font-normal">
                          Amount
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {calc.hsnSummary.map((row) => (
                    <tr key={`${row.hsnSac}-${row.cgstRate}-${row.igstRate}`} className="border-b border-black">
                      <td className="border-r border-black px-1.5 py-0.5">
                        {row.hsnSac}
                      </td>
                      <td className="border-r border-black px-1.5 py-0.5 text-right">
                        {formatMoney(row.taxableValue, config.numberSystem)}
                      </td>
                      {isInter ? (
                        <>
                          <td className="border-r border-black px-1 py-0.5 text-center">
                            {row.igstRate}%
                          </td>
                          <td className="border-r border-black px-1.5 py-0.5 text-right">
                            {formatMoney(row.igstAmount, config.numberSystem)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="border-r border-black px-1 py-0.5 text-center">
                            {row.cgstRate}%
                          </td>
                          <td className="border-r border-black px-1.5 py-0.5 text-right">
                            {formatMoney(row.cgstAmount, config.numberSystem)}
                          </td>
                          <td className="border-r border-black px-1 py-0.5 text-center">
                            {row.sgstRate}%
                          </td>
                          <td className="border-r border-black px-1.5 py-0.5 text-right">
                            {formatMoney(row.sgstAmount, config.numberSystem)}
                          </td>
                        </>
                      )}
                      <td className="px-1.5 py-0.5 text-right">
                        {formatMoney(row.totalTaxAmount, config.numberSystem)}
                      </td>
                    </tr>
                  ))}
                  <tr className="font-bold">
                    <td className="border-r border-black px-1.5 py-0.5 text-right">
                      Total
                    </td>
                    <td className="border-r border-black px-1.5 py-0.5 text-right">
                      {formatMoney(calc.totalTaxableValue, config.numberSystem)}
                    </td>
                    {isInter ? (
                      <>
                        <td className="border-r border-black" />
                        <td className="border-r border-black px-1.5 py-0.5 text-right">
                          {formatMoney(calc.totalIgst, config.numberSystem)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border-r border-black" />
                        <td className="border-r border-black px-1.5 py-0.5 text-right">
                          {formatMoney(calc.totalCgst, config.numberSystem)}
                        </td>
                        <td className="border-r border-black" />
                        <td className="border-r border-black px-1.5 py-0.5 text-right">
                          {formatMoney(calc.totalSgst, config.numberSystem)}
                        </td>
                      </>
                    )}
                    <td className="px-1.5 py-0.5 text-right">
                      {formatMoney(calc.totalTaxAmount, config.numberSystem)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {config.showTaxAmountInWords && (
                <div className="border-t border-black px-1.5 py-1 text-[0.92em]">
                  Tax Amount (in words) :{' '}
                  <span className="font-bold">{calc.taxAmountInWords}</span>
                </div>
              )}
            </div>
          )}

          {/* Footer Split: PAN / Bank / Declaration / Customer Seal (Left) | Signatory (Right) */}
          <div className="grid grid-cols-12">
            <div className="col-span-7 border-r border-black p-1.5 flex flex-col justify-between gap-1.5">
              <div className="space-y-1 text-[0.9em]">
                {config.showCompanyPan && company.pan && (
                  <div>
                    Company&apos;s PAN : <span className="font-bold">{company.pan}</span>
                  </div>
                )}

                {config.showBankDetails && (
                  <div>
                    <div className="font-bold underline">Company&apos;s Bank Details</div>
                    {company.bankName && <div>Bank Name : {company.bankName}</div>}
                    {company.accountNo && <div>A/c No. : {company.accountNo}</div>}
                    {(company.branch || company.ifsc) && (
                      <div>
                        Branch &amp; IFS Code : {company.branch}
                        {company.ifsc ? ` & ${company.ifsc}` : ''}
                      </div>
                    )}
                    {config.showUpiDetails && company.upiId && (
                      <div>UPI ID : {company.upiId}</div>
                    )}
                  </div>
                )}

                {config.showDeclaration && company.declaration && (
                  <div className="pt-0.5">
                    <div className="font-bold underline">Declaration</div>
                    <div className="text-[0.94em] leading-snug">
                      {company.declaration}
                    </div>
                  </div>
                )}
              </div>

              {config.showCustomerSeal && (
                <div className="pt-4 text-[0.88em]">
                  Customer&apos;s Seal and Signature
                </div>
              )}
            </div>

            <div className="col-span-5 p-1.5 flex flex-col justify-between text-right min-h-[104px]">
              {config.showSignatoryBox ? (
                <>
                  <div className="font-bold text-[0.95em]">
                    for {company.name}
                  </div>
                  <div className="my-1 flex justify-end">
                    {config.showSignatureImage && company.signatureDataUrl && (
                      <img
                        src={company.signatureDataUrl}
                        alt="Authorised signature"
                        referrerPolicy="no-referrer"
                        className="h-11 max-w-[140px] object-contain"
                      />
                    )}
                  </div>
                  <div className="text-[0.92em]">
                    {company.signatoryLabel || 'Authorised Signatory'}
                  </div>
                </>
              ) : (
                <div />
              )}
            </div>
          </div>
        </div>

        {/* Bottom Legal Notes */}
        {(config.showJurisdiction || config.showComputerGeneratedNote) && (
          <div className="pt-1.5 text-center leading-tight">
            {config.showJurisdiction && company.jurisdiction && (
              <div className="font-bold text-[0.86em]">
                SUBJECT TO {company.jurisdiction.toUpperCase()} JURISDICTION
              </div>
            )}
            {config.showComputerGeneratedNote && (
              <div className="text-[0.84em] mt-0.5">
                This is a Computer Generated Invoice
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
