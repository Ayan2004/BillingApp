import { jsPDF } from 'jspdf';
import type {
  CompanyProfile,
  Invoice,
  PrintConfig,
} from '../types/billing';
import {
  computeInvoiceTotals,
  formatMoney,
  formatTallyDate,
} from './calculations';

function sanitizeCurrencySymbolForPdf(symbol: string): string {
  // jsPDF standard Helvetica font does not embed the ₹ Unicode glyph (U+20B9) reliably;
  // use "Rs." in standard PDF Helvetica when symbol is ₹, otherwise keep ASCII symbols.
  if (!symbol || symbol === '₹') return 'Rs.';
  if (symbol === '€') return 'EUR';
  if (symbol === '£') return 'GBP';
  return symbol;
}

export function generateTallyA4Pdf(
  invoice: Invoice,
  company: CompanyProfile,
  config: PrintConfig
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = Math.max(6, Math.min(14, config.paperMarginMm || 8));
  const contentWidth = pageWidth - margin * 2;
  const bottomLimit = pageHeight - margin - 10;

  const baseFont =
    config.fontSizeScale === 'compact'
      ? 7.5
      : config.fontSizeScale === 'large'
        ? 9
        : 8.2;

  const calc = computeInvoiceTotals(invoice, company.stateCode, config);
  const curr = sanitizeCurrencySymbolForPdf(config.currencySymbol);

  const drawText = (
    text: string,
    x: number,
    y: number,
    options?: {
      bold?: boolean;
      italic?: boolean;
      size?: number;
      align?: 'left' | 'center' | 'right';
      maxWidth?: number;
    }
  ) => {
    const style =
      options?.bold && options?.italic
        ? 'bolditalic'
        : options?.bold
          ? 'bold'
          : options?.italic
            ? 'italic'
            : 'normal';
    doc.setFont('helvetica', style);
    doc.setFontSize(options?.size ?? baseFont);
    doc.text(text, x, y, {
      align: options?.align ?? 'left',
      maxWidth: options?.maxWidth,
    });
  };

  const splitLines = (text: string, maxWidth: number, size = baseFont): string[] => {
    if (!text) return [];
    doc.setFontSize(size);
    const out: string[] = [];
    for (const para of text.split('\n')) {
      const wrapped = doc.splitTextToSize(para, maxWidth) as string[];
      if (wrapped.length === 0) out.push('');
      else out.push(...wrapped);
    }
    return out;
  };

  const lineH = (size = baseFont) => size * 0.42;

  // Draw top header bar (Title + Copy Label)
  let y = margin + 4;
  drawText(config.invoiceTitle || 'TAX INVOICE', pageWidth / 2, y, {
    bold: true,
    size: baseFont + 3,
    align: 'center',
  });
  if (config.showCopyLabel && config.copyLabel) {
    drawText(`(${config.copyLabel})`, pageWidth - margin, y, {
      italic: true,
      size: baseFont - 0.8,
      align: 'right',
    });
  }
  y += 2.5;

  // Optional e-Invoice IRN strip
  if (config.showEInvoiceIrn && (invoice.irn || invoice.ackNo || invoice.eWayBillNo)) {
    const irnTop = y;
    doc.setDrawColor(0);
    doc.setLineWidth(0.25);
    const irnLines: string[] = [];
    if (invoice.irn) irnLines.push(`IRN: ${invoice.irn}`);
    const metaParts: string[] = [];
    if (invoice.ackNo) metaParts.push(`Ack No.: ${invoice.ackNo}`);
    if (invoice.ackDate) metaParts.push(`Ack Date: ${formatTallyDate(invoice.ackDate)}`);
    if (invoice.eWayBillNo) metaParts.push(`e-Way Bill No.: ${invoice.eWayBillNo}`);
    if (metaParts.length > 0) irnLines.push(metaParts.join('   |   '));

    const irnH = Math.max(6, irnLines.length * 3.8 + 2);
    doc.rect(margin, irnTop, contentWidth, irnH);
    let iy = irnTop + 3.5;
    for (const line of irnLines) {
      drawText(line, margin + 1.5, iy, { size: baseFont - 1 });
      iy += 3.6;
    }
    y = irnTop + irnH;
  }

  const boxTop = y;
  const leftWidth = contentWidth * 0.5;
  const rightWidth = contentWidth - leftWidth;
  const rightX = margin + leftWidth;

  // Build Left Column Blocks (Seller, Consignee, Buyer)
  const pad = 1.8;
  const textMaxW = leftWidth - pad * 2;

  // 1. Seller height measurement
  const logoReserve =
    config.showCompanyLogo && company.logoDataUrl ? 16 : 0;
  const sellerHeaderMaxW = textMaxW - logoReserve;
  const sellerNameLines = splitLines(company.name, sellerHeaderMaxW, baseFont + 0.8);
  const sellerExtraLines: string[] = [];
  if (config.showCompanyAddress && company.address) {
    sellerExtraLines.push(...splitLines(company.address, sellerHeaderMaxW, baseFont - 0.3));
  }
  if (config.showCompanyGstin && company.gstin) {
    sellerExtraLines.push(`GSTIN/UIN: ${company.gstin}`);
  }
  if (config.showCompanyState && company.state) {
    sellerExtraLines.push(
      `State Name : ${company.state}, Code : ${company.stateCode}`
    );
  }
  if (config.showCompanyCin && company.cin) {
    sellerExtraLines.push(`CIN: ${company.cin}`);
  }
  if (config.showCompanyContact) {
    const contactParts = [
      company.phone ? `Ph: ${company.phone}` : '',
      company.email ? `E-Mail: ${company.email}` : '',
    ].filter(Boolean);
    if (contactParts.length > 0) {
      sellerExtraLines.push(...splitLines(contactParts.join(' | '), textMaxW, baseFont - 0.4));
    }
  }

  const sellerBlockH = Math.max(
    logoReserve ? 18 : 10,
    sellerNameLines.length * lineH(baseFont + 0.8) +
      sellerExtraLines.length * lineH(baseFont - 0.3) +
      4
  );

  // 2. Consignee (Ship to)
  const consName = invoice.consigneeSameAsBuyer
    ? invoice.buyerName
    : invoice.consigneeName || invoice.buyerName;
  const consAddr = invoice.consigneeSameAsBuyer
    ? invoice.buyerAddress
    : invoice.consigneeAddress || invoice.buyerAddress;
  const consGstin = invoice.consigneeSameAsBuyer
    ? invoice.buyerGstin
    : invoice.consigneeGstin || invoice.buyerGstin;
  const consState = invoice.consigneeSameAsBuyer
    ? invoice.buyerState
    : invoice.consigneeState || invoice.buyerState;
  const consCode = invoice.consigneeSameAsBuyer
    ? invoice.buyerStateCode
    : invoice.consigneeStateCode || invoice.buyerStateCode;

  const consigneeLines: string[] = [];
  if (config.showConsignee) {
    if (consName) consigneeLines.push(...splitLines(consName, textMaxW, baseFont));
    if (consAddr) consigneeLines.push(...splitLines(consAddr, textMaxW, baseFont - 0.3));
    if (config.showBuyerGstin && consGstin) consigneeLines.push(`GSTIN/UIN : ${consGstin}`);
    if (config.showBuyerState && consState) {
      consigneeLines.push(`State Name : ${consState}, Code : ${consCode}`);
    }
  }
  const consigneeBlockH = config.showConsignee
    ? Math.max(14, consigneeLines.length * lineH(baseFont - 0.2) + 6.5)
    : 0;

  // 3. Buyer (Bill to)
  const buyerLines: string[] = [];
  if (invoice.buyerName) buyerLines.push(...splitLines(invoice.buyerName, textMaxW, baseFont));
  if (invoice.buyerAddress) buyerLines.push(...splitLines(invoice.buyerAddress, textMaxW, baseFont - 0.3));
  if (config.showBuyerGstin && invoice.buyerGstin) {
    buyerLines.push(`GSTIN/UIN : ${invoice.buyerGstin}`);
  }
  if (config.showBuyerState && invoice.buyerState) {
    buyerLines.push(`State Name : ${invoice.buyerState}, Code : ${invoice.buyerStateCode}`);
  }
  if (config.showPlaceOfSupply && invoice.placeOfSupply) {
    buyerLines.push(`Place of Supply : ${invoice.placeOfSupply}`);
  }
  const buyerBlockH = Math.max(15, buyerLines.length * lineH(baseFont - 0.2) + 6.5);

  const leftTotalH = sellerBlockH + consigneeBlockH + buyerBlockH;

  // Build Right Column Metadata Grid rows
  interface MetaPair {
    lLabel: string;
    lVal: string;
    rLabel: string;
    rVal: string;
  }
  const metaPairs: MetaPair[] = [
    {
      lLabel: 'Invoice No.',
      lVal: invoice.voucherNo || '',
      rLabel: 'Dated',
      rVal: formatTallyDate(invoice.voucherDate),
    },
  ];
  if (config.showDeliveryNote || config.showPaymentTerms) {
    metaPairs.push({
      lLabel: config.showDeliveryNote ? 'Delivery Note' : '',
      lVal: config.showDeliveryNote ? invoice.deliveryNote : '',
      rLabel: config.showPaymentTerms ? 'Mode/Terms of Payment' : '',
      rVal: config.showPaymentTerms ? invoice.paymentTerms : '',
    });
  }
  if (config.showReferenceNo || config.showOtherReferences) {
    metaPairs.push({
      lLabel: config.showReferenceNo ? 'Reference No. & Date.' : '',
      lVal: config.showReferenceNo ? invoice.referenceNo : '',
      rLabel: config.showOtherReferences ? 'Other References' : '',
      rVal: config.showOtherReferences ? invoice.otherReferences : '',
    });
  }
  if (config.showBuyerOrder) {
    metaPairs.push({
      lLabel: "Buyer's Order No.",
      lVal: invoice.buyerOrderNo,
      rLabel: 'Dated',
      rVal: formatTallyDate(invoice.buyerOrderDate),
    });
  }
  if (config.showDispatchDoc) {
    metaPairs.push({
      lLabel: 'Dispatch Doc No.',
      lVal: invoice.dispatchDocNo,
      rLabel: 'Delivery Note Date',
      rVal: formatTallyDate(invoice.deliveryNoteDate),
    });
  }
  if (config.showDispatchedThrough || config.showDestination) {
    metaPairs.push({
      lLabel: config.showDispatchedThrough ? 'Dispatched through' : '',
      lVal: config.showDispatchedThrough ? invoice.dispatchedThrough : '',
      rLabel: config.showDestination ? 'Destination' : '',
      rVal: config.showDestination ? invoice.destination : '',
    });
  }
  if (config.showLrRrNo || config.showVehicleNo) {
    metaPairs.push({
      lLabel: config.showLrRrNo ? 'Bill of Lading/LR-RR No.' : '',
      lVal: config.showLrRrNo ? invoice.lrRrNo : '',
      rLabel: config.showVehicleNo ? 'Motor Vehicle No.' : '',
      rVal: config.showVehicleNo ? invoice.vehicleNo : '',
    });
  }

  const termsLines = config.showTermsOfDelivery
    ? splitLines(invoice.termsOfDelivery || '', rightWidth - pad * 2, baseFont - 0.3)
    : [];
  const termsH = config.showTermsOfDelivery ? Math.max(10, termsLines.length * 3.4 + 5.5) : 0;

  const rowMinH = 7.8;
  const metaRowsH = metaPairs.length * rowMinH;
  const headerTotalH = Math.max(leftTotalH, metaRowsH + termsH);

  // Draw Header Outer Split Box
  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.rect(margin, boxTop, contentWidth, headerTotalH);
  doc.line(rightX, boxTop, rightX, boxTop + headerTotalH);

  // Render Left Side Content
  let curLeftY = boxTop;
  // Seller
  if (config.showCompanyLogo && company.logoDataUrl) {
    try {
      doc.addImage(company.logoDataUrl, margin + pad, curLeftY + 1.5, 13, 13);
    } catch {
      // ignore invalid image
    }
  }
  let sy = curLeftY + 3.6;
  const sx = margin + pad + logoReserve;
  for (const l of sellerNameLines) {
    drawText(l, sx, sy, { bold: true, size: baseFont + 0.6 });
    sy += lineH(baseFont + 0.6);
  }
  for (const l of sellerExtraLines) {
    drawText(l, sx, sy, { size: baseFont - 0.4 });
    sy += lineH(baseFont - 0.3);
  }
  curLeftY += sellerBlockH;

  // Consignee
  if (config.showConsignee) {
    doc.line(margin, curLeftY, rightX, curLeftY);
    drawText('Consignee (Ship to)', margin + pad, curLeftY + 3.2, { size: baseFont - 0.8 });
    let cy = curLeftY + 6.4;
    if (consName) {
      for (const l of splitLines(consName, textMaxW, baseFont)) {
        drawText(l, margin + pad, cy, { bold: true, size: baseFont });
        cy += lineH(baseFont);
      }
      const rest = consigneeLines.slice(splitLines(consName, textMaxW, baseFont).length);
      for (const l of rest) {
        drawText(l, margin + pad, cy, { size: baseFont - 0.4 });
        cy += lineH(baseFont - 0.3);
      }
    }
    curLeftY += consigneeBlockH;
  }

  // Buyer
  doc.line(margin, curLeftY, rightX, curLeftY);
  drawText('Buyer (Bill to)', margin + pad, curLeftY + 3.2, { size: baseFont - 0.8 });
  let by = curLeftY + 6.4;
  if (invoice.buyerName) {
    const bNameLines = splitLines(invoice.buyerName, textMaxW, baseFont);
    for (const l of bNameLines) {
      drawText(l, margin + pad, by, { bold: true, size: baseFont });
      by += lineH(baseFont);
    }
    const rest = buyerLines.slice(bNameLines.length);
    for (const l of rest) {
      drawText(l, margin + pad, by, { size: baseFont - 0.4 });
      by += lineH(baseFont - 0.3);
    }
  }

  // Render Right Side Metadata Grid
  const halfRightW = rightWidth / 2;
  const effectiveRowH =
    metaPairs.length > 0
      ? Math.max(rowMinH, (headerTotalH - termsH) / metaPairs.length)
      : 0;
  let curRightY = boxTop;
  for (let i = 0; i < metaPairs.length; i++) {
    const pair = metaPairs[i];
    if (i > 0) {
      doc.line(rightX, curRightY, rightX + rightWidth, curRightY);
    }
    doc.line(rightX + halfRightW, curRightY, rightX + halfRightW, curRightY + effectiveRowH);

    if (pair.lLabel) {
      drawText(pair.lLabel, rightX + pad, curRightY + 3.1, { size: baseFont - 0.9 });
      drawText(pair.lVal || '', rightX + pad, curRightY + 6.5, {
        bold: true,
        size: baseFont - 0.2,
        maxWidth: halfRightW - pad * 2,
      });
    }
    if (pair.rLabel) {
      drawText(pair.rLabel, rightX + halfRightW + pad, curRightY + 3.1, {
        size: baseFont - 0.9,
      });
      drawText(pair.rVal || '', rightX + halfRightW + pad, curRightY + 6.5, {
        bold: true,
        size: baseFont - 0.2,
        maxWidth: halfRightW - pad * 2,
      });
    }
    curRightY += effectiveRowH;
  }

  if (config.showTermsOfDelivery) {
    doc.line(rightX, curRightY, rightX + rightWidth, curRightY);
    drawText('Terms of Delivery', rightX + pad, curRightY + 3.2, { size: baseFont - 0.9 });
    let ty = curRightY + 6.5;
    for (const tl of termsLines) {
      drawText(tl, rightX + pad, ty, { bold: true, size: baseFont - 0.3 });
      ty += 3.4;
    }
  }

  // === LINE ITEMS TABLE ===
  y = boxTop + headerTotalH;

  interface ColDef {
    key: string;
    label: string;
    width: number;
    align: 'left' | 'center' | 'right';
  }

  // Fixed widths for optional columns, Description takes remaining width
  const cols: ColDef[] = [];
  if (config.showSlNo) cols.push({ key: 'sl', label: 'Sl\nNo.', width: 8, align: 'center' });
  cols.push({ key: 'desc', label: 'Description of Goods', width: 0, align: 'left' });
  if (config.showHsnColumn) cols.push({ key: 'hsn', label: 'HSN/SAC', width: 17, align: 'center' });
  if (config.showGstRateColumn) cols.push({ key: 'gst', label: 'GST\nRate', width: 11, align: 'right' });
  if (config.showAltQtyColumn) cols.push({ key: 'altQty', label: 'Alt.\nQty', width: 15, align: 'right' });
  cols.push({ key: 'qty', label: 'Quantity', width: 19, align: 'right' });
  if (config.showRatePerUnit) cols.push({ key: 'rate', label: 'Rate', width: 20, align: 'right' });
  if (config.showPerColumn) cols.push({ key: 'per', label: 'per', width: 10, align: 'center' });
  if (config.showDiscountColumn) cols.push({ key: 'disc', label: 'Disc. %', width: 12, align: 'right' });
  cols.push({ key: 'amt', label: 'Amount', width: 26, align: 'right' });

  const usedWidth = cols.reduce((s, c) => s + c.width, 0);
  const descCol = cols.find((c) => c.key === 'desc')!;
  descCol.width = contentWidth - usedWidth;

  const colPositions: { col: ColDef; x: number }[] = [];
  let cx = margin;
  for (const col of cols) {
    colPositions.push({ col, x: cx });
    cx += col.width;
  }

  const drawTableHeader = (startY: number): number => {
    const headerH = 8.5;
    doc.rect(margin, startY, contentWidth, headerH);
    for (let i = 0; i < colPositions.length; i++) {
      const { col, x } = colPositions[i];
      if (i > 0) doc.line(x, startY, x, startY + headerH);
      const lines = col.label.split('\n');
      if (lines.length === 1) {
        const tx =
          col.align === 'center'
            ? x + col.width / 2
            : col.align === 'right'
              ? x + col.width - 1.5
              : x + 1.5;
        drawText(lines[0], tx, startY + 5.2, { size: baseFont - 0.4, align: col.align });
      } else {
        const tx =
          col.align === 'center'
            ? x + col.width / 2
            : col.align === 'right'
              ? x + col.width - 1.5
              : x + 1.5;
        drawText(lines[0], tx, startY + 3.5, { size: baseFont - 0.6, align: col.align });
        drawText(lines[1], tx, startY + 6.9, { size: baseFont - 0.6, align: col.align });
      }
    }
    return startY + headerH;
  };

  let tableBodyStartY = drawTableHeader(y);
  let curTableY = tableBodyStartY + 1.5;

  const drawVerticalRules = (fromY: number, toY: number) => {
    doc.rect(margin, fromY, contentWidth, toY - fromY);
    for (let i = 1; i < colPositions.length; i++) {
      doc.line(colPositions[i].x, fromY, colPositions[i].x, toY);
    }
  };

  // Render Items (with multi-page break if needed)
  for (let idx = 0; idx < calc.lines.length; idx++) {
    const l = calc.lines[idx];
    const itemTitle =
      config.showItemCode && l.item.itemCode
        ? `[${l.item.itemCode}] ${l.item.description}`
        : l.item.description || 'Item';
    const descLines = splitLines(itemTitle, descCol.width - 3, baseFont);
    const subLines =
      config.showSubDescription && l.item.subDescription
        ? splitLines(l.item.subDescription, descCol.width - 5, baseFont - 0.8)
        : [];
    const batchLines =
      config.showBatchNo && l.item.batchNo
        ? [`Batch: ${l.item.batchNo}`]
        : [];

    const rowHeight = Math.max(
      5.5,
      descLines.length * 3.6 + subLines.length * 3.1 + batchLines.length * 3.1 + 1.6
    );

    if (curTableY + rowHeight > bottomLimit - 15) {
      drawVerticalRules(tableBodyStartY, curTableY + 1);
      doc.addPage();
      y = margin + 4;
      drawText(`${config.invoiceTitle || 'TAX INVOICE'} (Continued)`, pageWidth / 2, y, {
        bold: true,
        size: baseFont + 1,
        align: 'center',
      });
      drawText(`Invoice No: ${invoice.voucherNo}`, pageWidth - margin, y, {
        size: baseFont - 0.5,
        align: 'right',
      });
      y += 3;
      tableBodyStartY = drawTableHeader(y);
      curTableY = tableBodyStartY + 1.5;
    }

    let dy = curTableY + 3.2;
    for (const cp of colPositions) {
      const { col, x } = cp;
      if (col.key === 'sl') {
        drawText(String(idx + 1), x + col.width / 2, dy, {
          size: baseFont - 0.3,
          align: 'center',
        });
      } else if (col.key === 'desc') {
        let ly = dy;
        for (const dl of descLines) {
          drawText(dl, x + 1.5, ly, { bold: true, size: baseFont });
          ly += 3.6;
        }
        for (const sl of subLines) {
          drawText(sl, x + 3, ly, { italic: true, size: baseFont - 0.8 });
          ly += 3.1;
        }
        for (const bl of batchLines) {
          drawText(bl, x + 3, ly, { size: baseFont - 0.9 });
          ly += 3.1;
        }
      } else if (col.key === 'hsn') {
        drawText(l.item.hsnSac || '', x + col.width / 2, dy, {
          size: baseFont - 0.4,
          align: 'center',
        });
      } else if (col.key === 'gst') {
        drawText(`${l.item.gstRate}%`, x + col.width - 1.5, dy, {
          size: baseFont - 0.4,
          align: 'right',
        });
      } else if (col.key === 'altQty') {
        drawText(l.item.altQty || '', x + col.width - 1.5, dy, {
          size: baseFont - 0.5,
          align: 'right',
        });
      } else if (col.key === 'qty') {
        drawText(`${l.item.qty} ${l.item.unit}`, x + col.width - 1.5, dy, {
          bold: true,
          size: baseFont - 0.2,
          align: 'right',
        });
      } else if (col.key === 'rate') {
        drawText(formatMoney(l.item.rate, config.numberSystem), x + col.width - 1.5, dy, {
          size: baseFont - 0.2,
          align: 'right',
        });
      } else if (col.key === 'per') {
        drawText(l.item.unit || '', x + col.width / 2, dy, {
          size: baseFont - 0.4,
          align: 'center',
        });
      } else if (col.key === 'disc') {
        drawText(
          l.item.discountPercent > 0 ? `${l.item.discountPercent}%` : '',
          x + col.width - 1.5,
          dy,
          { size: baseFont - 0.4, align: 'right' }
        );
      } else if (col.key === 'amt') {
        drawText(formatMoney(l.taxableValue, config.numberSystem), x + col.width - 1.5, dy, {
          bold: true,
          size: baseFont - 0.1,
          align: 'right',
        });
      }
    }

    curTableY += rowHeight;
  }

  // Additional Charges & Tax Ledger Rows inside table body
  const descColPos = colPositions.find((c) => c.col.key === 'desc')!;
  const amtColPos = colPositions.find((c) => c.col.key === 'amt')!;

  if (invoice.additionalCharges.length > 0 || calc.taxLedgerRows.length > 0 || calc.roundOffAmount !== 0) {
    curTableY += 2;
    for (const ch of invoice.additionalCharges) {
      const signed = ch.isDeduction ? -Math.abs(ch.amount) : Math.abs(ch.amount);
      drawText(ch.label, descColPos.x + descColPos.col.width - 2, curTableY + 3, {
        bold: true,
        italic: true,
        size: baseFont - 0.2,
        align: 'right',
      });
      drawText(
        formatMoney(signed, config.numberSystem),
        amtColPos.x + amtColPos.col.width - 1.5,
        curTableY + 3,
        { bold: true, size: baseFont - 0.2, align: 'right' }
      );
      curTableY += 4.3;
    }

    for (const tr of calc.taxLedgerRows) {
      drawText(tr.label, descColPos.x + descColPos.col.width - 2, curTableY + 3, {
        bold: true,
        italic: true,
        size: baseFont - 0.2,
        align: 'right',
      });
      drawText(
        formatMoney(tr.amount, config.numberSystem),
        amtColPos.x + amtColPos.col.width - 1.5,
        curTableY + 3,
        { bold: true, size: baseFont - 0.2, align: 'right' }
      );
      curTableY += 4.3;
    }

    if (calc.roundOffAmount !== 0) {
      const signStr = calc.roundOffAmount < 0 ? '(-)' : '(+)';
      drawText(`Round Off ${signStr}`, descColPos.x + descColPos.col.width - 2, curTableY + 3, {
        italic: true,
        size: baseFont - 0.3,
        align: 'right',
      });
      drawText(
        formatMoney(calc.roundOffAmount, config.numberSystem),
        amtColPos.x + amtColPos.col.width - 1.5,
        curTableY + 3,
        { size: baseFont - 0.3, align: 'right' }
      );
      curTableY += 4.3;
    }
  }

  // Estimate remaining footer height to stretch vertical lines cleanly on A4
  const hsnH =
    config.showHsnSummaryTable && calc.hsnSummary.length > 0
      ? 9 + calc.hsnSummary.length * 4.5 + 5 + (config.showTaxAmountInWords ? 6 : 0)
      : 0;
  const wordsH = config.showAmountInWords ? 10.5 : 0;
  const footerBoxH = 38;
  const totalRowH = 6.5;
  const totalBottomNeeded = totalRowH + wordsH + hsnH + footerBoxH + 10;

  let tableEndY = curTableY + 2;
  if (config.extendVerticalLines && pageHeight - margin - totalBottomNeeded > tableEndY) {
    tableEndY = pageHeight - margin - totalBottomNeeded;
  }

  if (tableEndY + totalRowH > bottomLimit) {
    drawVerticalRules(tableBodyStartY, curTableY + 2);
    doc.addPage();
    tableBodyStartY = margin + 4;
    tableEndY = tableBodyStartY + 10;
  }

  drawVerticalRules(tableBodyStartY, tableEndY);

  // Total Row
  doc.rect(margin, tableEndY, contentWidth, totalRowH);
  for (let i = 1; i < colPositions.length; i++) {
    doc.line(colPositions[i].x, tableEndY, colPositions[i].x, tableEndY + totalRowH);
  }
  drawText('Total', descColPos.x + descColPos.col.width - 2, tableEndY + 4.4, {
    bold: true,
    size: baseFont,
    align: 'right',
  });
  const qtyColPos = colPositions.find((c) => c.col.key === 'qty');
  if (qtyColPos && calc.qtyTotals.length > 0) {
    const qtyLabel = calc.qtyTotals.map((q) => `${q.qty} ${q.unit}`).join(', ');
    drawText(qtyLabel, qtyColPos.x + qtyColPos.col.width - 1.5, tableEndY + 4.4, {
      bold: true,
      size: baseFont - 0.4,
      align: 'right',
      maxWidth: qtyColPos.col.width - 2,
    });
  }
  drawText(
    `${curr} ${formatMoney(calc.grandTotal, config.numberSystem)}`,
    amtColPos.x + amtColPos.col.width - 1.5,
    tableEndY + 4.4,
    { bold: true, size: baseFont + 0.3, align: 'right' }
  );

  y = tableEndY + totalRowH;

  // Amount Chargeable in words
  if (config.showAmountInWords) {
    const wordsLines = splitLines(calc.amountInWords, contentWidth - 24, baseFont);
    const wH = Math.max(9.5, 5 + wordsLines.length * 3.7);
    if (y + wH > bottomLimit) {
      doc.addPage();
      y = margin + 4;
    }
    doc.rect(margin, y, contentWidth, wH);
    drawText('Amount Chargeable (in words)', margin + 1.8, y + 3.4, { size: baseFont - 0.7 });
    drawText('E. & O.E', pageWidth - margin - 1.8, y + 3.4, {
      italic: true,
      size: baseFont - 0.7,
      align: 'right',
    });
    let wy = y + 7.2;
    for (const wl of wordsLines) {
      drawText(wl, margin + 1.8, wy, { bold: true, size: baseFont });
      wy += 3.7;
    }
    y += wH;
  }

  // HSN/SAC Tax Analysis Table
  if (config.showHsnSummaryTable && calc.hsnSummary.length > 0) {
    const isInter = calc.resolvedTaxMode === 'inter';
    const rowH = 4.4;
    const headerH = 8.5;
    const taxWordsH = config.showTaxAmountInWords ? 5.5 : 0;
    const neededH = headerH + calc.hsnSummary.length * rowH + 5 + taxWordsH;
    if (y + neededH > bottomLimit) {
      doc.addPage();
      y = margin + 4;
    }

    const hsnCols = isInter
      ? [
          { key: 'hsn', w: contentWidth * 0.25 },
          { key: 'taxable', w: contentWidth * 0.25 },
          { key: 'igstRate', w: contentWidth * 0.12 },
          { key: 'igstAmt', w: contentWidth * 0.19 },
          { key: 'total', w: contentWidth * 0.19 },
        ]
      : [
          { key: 'hsn', w: contentWidth * 0.18 },
          { key: 'taxable', w: contentWidth * 0.2 },
          { key: 'cgstRate', w: contentWidth * 0.09 },
          { key: 'cgstAmt', w: contentWidth * 0.12 },
          { key: 'sgstRate', w: contentWidth * 0.09 },
          { key: 'sgstAmt', w: contentWidth * 0.12 },
          { key: 'total', w: contentWidth * 0.2 },
        ];

    // Header box
    doc.rect(margin, y, contentWidth, headerH);
    let hx = margin;
    const hPositions: number[] = [];
    for (const c of hsnCols) {
      hPositions.push(hx);
      hx += c.w;
    }

    if (isInter) {
      doc.line(hPositions[1], y, hPositions[1], y + headerH);
      doc.line(hPositions[2], y, hPositions[2], y + headerH);
      doc.line(hPositions[4], y, hPositions[4], y + headerH);
      doc.line(hPositions[2], y + 4.2, hPositions[4], y + 4.2);
      doc.line(hPositions[3], y + 4.2, hPositions[3], y + headerH);

      drawText('HSN/SAC', hPositions[0] + hsnCols[0].w / 2, y + 5.2, {
        size: baseFont - 0.6,
        align: 'center',
      });
      drawText('Taxable Value', hPositions[1] + hsnCols[1].w - 1.5, y + 5.2, {
        size: baseFont - 0.6,
        align: 'right',
      });
      drawText(
        'IGST',
        hPositions[2] + (hsnCols[2].w + hsnCols[3].w) / 2,
        y + 3,
        { size: baseFont - 0.7, align: 'center' }
      );
      drawText('Rate', hPositions[2] + hsnCols[2].w / 2, y + 7.2, {
        size: baseFont - 0.8,
        align: 'center',
      });
      drawText('Amount', hPositions[3] + hsnCols[3].w - 1.5, y + 7.2, {
        size: baseFont - 0.8,
        align: 'right',
      });
      drawText('Total Tax Amount', hPositions[4] + hsnCols[4].w - 1.5, y + 5.2, {
        size: baseFont - 0.6,
        align: 'right',
      });
    } else {
      doc.line(hPositions[1], y, hPositions[1], y + headerH);
      doc.line(hPositions[2], y, hPositions[2], y + headerH);
      doc.line(hPositions[4], y, hPositions[4], y + headerH);
      doc.line(hPositions[6], y, hPositions[6], y + headerH);
      doc.line(hPositions[2], y + 4.2, hPositions[6], y + 4.2);
      doc.line(hPositions[3], y + 4.2, hPositions[3], y + headerH);
      doc.line(hPositions[5], y + 4.2, hPositions[5], y + headerH);

      drawText('HSN/SAC', hPositions[0] + hsnCols[0].w / 2, y + 5.2, {
        size: baseFont - 0.6,
        align: 'center',
      });
      drawText('Taxable Value', hPositions[1] + hsnCols[1].w - 1.5, y + 5.2, {
        size: baseFont - 0.6,
        align: 'right',
      });
      drawText(
        'CGST',
        hPositions[2] + (hsnCols[2].w + hsnCols[3].w) / 2,
        y + 3,
        { size: baseFont - 0.7, align: 'center' }
      );
      drawText('Rate', hPositions[2] + hsnCols[2].w / 2, y + 7.2, {
        size: baseFont - 0.8,
        align: 'center',
      });
      drawText('Amount', hPositions[3] + hsnCols[3].w - 1.5, y + 7.2, {
        size: baseFont - 0.8,
        align: 'right',
      });
      drawText(
        'SGST/UTGST',
        hPositions[4] + (hsnCols[4].w + hsnCols[5].w) / 2,
        y + 3,
        { size: baseFont - 0.7, align: 'center' }
      );
      drawText('Rate', hPositions[4] + hsnCols[4].w / 2, y + 7.2, {
        size: baseFont - 0.8,
        align: 'center',
      });
      drawText('Amount', hPositions[5] + hsnCols[5].w - 1.5, y + 7.2, {
        size: baseFont - 0.8,
        align: 'right',
      });
      drawText('Total Tax Amount', hPositions[6] + hsnCols[6].w - 1.5, y + 5.2, {
        size: baseFont - 0.6,
        align: 'right',
      });
    }

    y += headerH;

    for (const row of calc.hsnSummary) {
      doc.rect(margin, y, contentWidth, rowH);
      for (let i = 1; i < hPositions.length; i++) {
        doc.line(hPositions[i], y, hPositions[i], y + rowH);
      }
      drawText(row.hsnSac, hPositions[0] + 1.5, y + 3.1, { size: baseFont - 0.6 });
      drawText(
        formatMoney(row.taxableValue, config.numberSystem),
        hPositions[1] + hsnCols[1].w - 1.5,
        y + 3.1,
        { size: baseFont - 0.6, align: 'right' }
      );
      if (isInter) {
        drawText(`${row.igstRate}%`, hPositions[2] + hsnCols[2].w / 2, y + 3.1, {
          size: baseFont - 0.6,
          align: 'center',
        });
        drawText(
          formatMoney(row.igstAmount, config.numberSystem),
          hPositions[3] + hsnCols[3].w - 1.5,
          y + 3.1,
          { size: baseFont - 0.6, align: 'right' }
        );
        drawText(
          formatMoney(row.totalTaxAmount, config.numberSystem),
          hPositions[4] + hsnCols[4].w - 1.5,
          y + 3.1,
          { size: baseFont - 0.6, align: 'right' }
        );
      } else {
        drawText(`${row.cgstRate}%`, hPositions[2] + hsnCols[2].w / 2, y + 3.1, {
          size: baseFont - 0.6,
          align: 'center',
        });
        drawText(
          formatMoney(row.cgstAmount, config.numberSystem),
          hPositions[3] + hsnCols[3].w - 1.5,
          y + 3.1,
          { size: baseFont - 0.6, align: 'right' }
        );
        drawText(`${row.sgstRate}%`, hPositions[4] + hsnCols[4].w / 2, y + 3.1, {
          size: baseFont - 0.6,
          align: 'center',
        });
        drawText(
          formatMoney(row.sgstAmount, config.numberSystem),
          hPositions[5] + hsnCols[5].w - 1.5,
          y + 3.1,
          { size: baseFont - 0.6, align: 'right' }
        );
        drawText(
          formatMoney(row.totalTaxAmount, config.numberSystem),
          hPositions[6] + hsnCols[6].w - 1.5,
          y + 3.1,
          { size: baseFont - 0.6, align: 'right' }
        );
      }
      y += rowH;
    }

    // HSN Total Row
    doc.rect(margin, y, contentWidth, 5);
    for (let i = 1; i < hPositions.length; i++) {
      doc.line(hPositions[i], y, hPositions[i], y + 5);
    }
    drawText('Total', hPositions[0] + hsnCols[0].w - 1.5, y + 3.5, {
      bold: true,
      size: baseFont - 0.5,
      align: 'right',
    });
    drawText(
      formatMoney(calc.totalTaxableValue, config.numberSystem),
      hPositions[1] + hsnCols[1].w - 1.5,
      y + 3.5,
      { bold: true, size: baseFont - 0.5, align: 'right' }
    );
    if (isInter) {
      drawText(
        formatMoney(calc.totalIgst, config.numberSystem),
        hPositions[3] + hsnCols[3].w - 1.5,
        y + 3.5,
        { bold: true, size: baseFont - 0.5, align: 'right' }
      );
      drawText(
        formatMoney(calc.totalTaxAmount, config.numberSystem),
        hPositions[4] + hsnCols[4].w - 1.5,
        y + 3.5,
        { bold: true, size: baseFont - 0.5, align: 'right' }
      );
    } else {
      drawText(
        formatMoney(calc.totalCgst, config.numberSystem),
        hPositions[3] + hsnCols[3].w - 1.5,
        y + 3.5,
        { bold: true, size: baseFont - 0.5, align: 'right' }
      );
      drawText(
        formatMoney(calc.totalSgst, config.numberSystem),
        hPositions[5] + hsnCols[5].w - 1.5,
        y + 3.5,
        { bold: true, size: baseFont - 0.5, align: 'right' }
      );
      drawText(
        formatMoney(calc.totalTaxAmount, config.numberSystem),
        hPositions[6] + hsnCols[6].w - 1.5,
        y + 3.5,
        { bold: true, size: baseFont - 0.5, align: 'right' }
      );
    }
    y += 5;

    if (config.showTaxAmountInWords) {
      doc.rect(margin, y, contentWidth, 5.5);
      drawText(
        `Tax Amount (in words) : ${calc.taxAmountInWords}`,
        margin + 1.8,
        y + 3.8,
        { bold: true, size: baseFont - 0.5, maxWidth: contentWidth - 4 }
      );
      y += 5.5;
    }
  }

  // === FOOTER SPLIT SECTION ===
  const declLines =
    config.showDeclaration && company.declaration
      ? splitLines(company.declaration, contentWidth * 0.55 - 4, baseFont - 0.7)
      : [];
  const bankLines: string[] = [];
  if (config.showBankDetails) {
    if (company.bankName) bankLines.push(`Bank Name : ${company.bankName}`);
    if (company.accountNo) bankLines.push(`A/c No. : ${company.accountNo}`);
    if (company.branch || company.ifsc) {
      bankLines.push(`Branch & IFS Code : ${company.branch}${company.ifsc ? ' & ' + company.ifsc : ''}`);
    }
    if (config.showUpiDetails && company.upiId) {
      bankLines.push(`UPI ID : ${company.upiId}`);
    }
  }

  const leftFooterLines =
    (config.showCompanyPan && company.pan ? 4.5 : 0) +
    (bankLines.length > 0 ? 4.5 + bankLines.length * 3.3 : 0) +
    (declLines.length > 0 ? 4.5 + declLines.length * 3.2 : 0) +
    (config.showCustomerSeal ? 12 : 0) +
    4;
  const fH = Math.max(30, leftFooterLines);

  if (y + fH > bottomLimit) {
    doc.addPage();
    y = margin + 4;
  }

  const fSplitX = margin + contentWidth * 0.56;
  doc.rect(margin, y, contentWidth, fH);
  doc.line(fSplitX, y, fSplitX, y + fH);

  let fy = y + 3.8;
  if (config.showCompanyPan && company.pan) {
    drawText(`Company's PAN : `, margin + 1.8, fy, { size: baseFont - 0.5 });
    drawText(company.pan, margin + 27, fy, { bold: true, size: baseFont - 0.5 });
    fy += 4.3;
  }

  if (bankLines.length > 0) {
    drawText("Company's Bank Details", margin + 1.8, fy, {
      bold: true,
      size: baseFont - 0.5,
    });
    fy += 3.5;
    for (const bl of bankLines) {
      drawText(bl, margin + 1.8, fy, { size: baseFont - 0.6 });
      fy += 3.3;
    }
    fy += 1;
  }

  if (declLines.length > 0) {
    drawText('Declaration', margin + 1.8, fy, { bold: true, size: baseFont - 0.6 });
    fy += 3.3;
    for (const dl of declLines) {
      drawText(dl, margin + 1.8, fy, { size: baseFont - 0.7 });
      fy += 3.2;
    }
  }

  if (config.showCustomerSeal) {
    drawText("Customer's Seal and Signature", margin + 1.8, y + fH - 2.5, {
      size: baseFont - 0.7,
    });
  }

  // Right Signatory Box
  if (config.showSignatoryBox) {
    drawText(`for ${company.name}`, pageWidth - margin - 2, y + 4.2, {
      bold: true,
      size: baseFont - 0.3,
      align: 'right',
      maxWidth: contentWidth * 0.42,
    });

    if (config.showSignatureImage && company.signatureDataUrl) {
      try {
        doc.addImage(
          company.signatureDataUrl,
          pageWidth - margin - 30,
          y + 8,
          26,
          12
        );
      } catch {
        // ignore invalid signature image
      }
    }

    drawText(company.signatoryLabel || 'Authorised Signatory', pageWidth - margin - 2, y + fH - 2.8, {
      size: baseFont - 0.4,
      align: 'right',
    });
  }

  y += fH + 4;
  if (config.showJurisdiction && company.jurisdiction) {
    drawText(
      `SUBJECT TO ${company.jurisdiction.toUpperCase()} JURISDICTION`,
      pageWidth / 2,
      y,
      { bold: true, size: baseFont - 0.7, align: 'center' }
    );
    y += 3.5;
  }
  if (config.showComputerGeneratedNote) {
    drawText('This is a Computer Generated Invoice', pageWidth / 2, y, {
      size: baseFont - 0.9,
      align: 'center',
    });
  }

  const safeVoucher = (invoice.voucherNo || 'Invoice').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeBuyer = (invoice.buyerName || 'Customer').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
  doc.save(`${safeVoucher}_${safeBuyer}.pdf`);
}
