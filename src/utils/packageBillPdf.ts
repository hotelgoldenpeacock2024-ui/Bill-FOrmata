import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MoneyReceiptHotelSettings, numberToIndianWords } from './moneyReceiptPdf';

export type PackageBillType = 'food_only' | 'stay_food';

export interface PackageBillExtraItem {
  id: string;
  label: string;
  amount: number;
}

export interface PackageBillLineItem {
  id: string;
  label?: string;
  persons: number;
  days: number;
  ratePerPersonPerDay: number;
}

export interface PackageBillRecord {
  id: string;
  billNo: string;
  billDate: string; // YYYY-MM-DD
  packageType: PackageBillType;
  guestName: string;
  guestPhone: string;
  guestAddress: string;
  roomNumbers: string; // e.g. "101, 102"
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  days: number;
  persons: number;
  ratePerPersonPerDay: number;
  items?: PackageBillLineItem[];
  packageDetails: string; // e.g. "Breakfast, Lunch & Dinner" or "Room Stay + All Meals"
  extras: PackageBillExtraItem[];
  discount: number;
  advancePaid: number;
  gstPercent: number; // 0 by default
  notes: string;
  createdAt: string;
}

export interface GeneratePackageBillPdfOptions {
  bill: PackageBillRecord;
  hotelSettings: MoneyReceiptHotelSettings;
  formatDate: (d: string | Date) => string;
  getBase64Image: (url: string) => Promise<string>;
}

const THEME_RGB: Record<string, { rgb: [number, number, number]; lightRgb: [number, number, number] }> = {
  emerald: { rgb: [4, 120, 87], lightRgb: [236, 253, 245] },
  indigo: { rgb: [67, 56, 202], lightRgb: [238, 242, 255] },
  rose: { rgb: [190, 18, 60], lightRgb: [255, 241, 242] },
  amber: { rgb: [180, 83, 9], lightRgb: [255, 251, 235] },
  slate: { rgb: [51, 65, 85], lightRgb: [241, 245, 249] },
};

function fmtRs(val: number, decimals = 2): string {
  const n = Number(val) || 0;
  return `Rs. ${n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function getEffectivePackageItems(
  bill: Pick<PackageBillRecord, 'days' | 'persons' | 'ratePerPersonPerDay' | 'items'>
): PackageBillLineItem[] {
  if (Array.isArray(bill.items) && bill.items.length > 0) {
    return bill.items.map((row, idx) => ({
      id: row.id || `PKG-ROW-${idx + 1}`,
      label: row.label ? String(row.label).trim() : '',
      persons: Math.max(1, Number(row.persons) || 1),
      days: Math.max(1, Number(row.days) || 1),
      ratePerPersonPerDay: Math.max(0, Number(row.ratePerPersonPerDay) || 0),
    }));
  }
  return [
    {
      id: 'PKG-ROW-1',
      label: '',
      persons: Math.max(1, Number(bill.persons) || 1),
      days: Math.max(1, Number(bill.days) || 1),
      ratePerPersonPerDay: Math.max(0, Number(bill.ratePerPersonPerDay) || 0),
    },
  ];
}

export function computePackageBillTotals(bill: Pick<
  PackageBillRecord,
  'days' | 'persons' | 'ratePerPersonPerDay' | 'items' | 'extras' | 'discount' | 'advancePaid' | 'gstPercent'
>) {
  const effectiveItems = getEffectivePackageItems(bill).map((item) => ({
    ...item,
    subtotal: item.persons * item.days * item.ratePerPersonPerDay,
  }));
  const packageSubtotal = effectiveItems.reduce((sum, item) => sum + item.subtotal, 0);
  const totalPersons = effectiveItems.reduce((sum, item) => sum + item.persons, 0);
  const maxDays = effectiveItems.reduce((m, item) => Math.max(m, item.days), 1);
  const first = effectiveItems[0];
  const extrasTotal = (bill.extras || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const discount = Math.max(0, Number(bill.discount) || 0);
  const taxableSubtotal = Math.max(0, packageSubtotal + extrasTotal - discount);
  const gstPct = Math.max(0, Number(bill.gstPercent) || 0);
  const gstAmount = taxableSubtotal * (gstPct / 100);
  const grandTotal = Math.round(taxableSubtotal + gstAmount);
  const roundOff = grandTotal - (taxableSubtotal + gstAmount);
  const advancePaid = Math.max(0, Number(bill.advancePaid) || 0);
  const balanceDue = Math.max(0, grandTotal - advancePaid);

  return {
    days: maxDays,
    persons: totalPersons,
    rate: first?.ratePerPersonPerDay || 0,
    lineItems: effectiveItems,
    packageSubtotal,
    extrasTotal,
    discount,
    taxableSubtotal,
    gstPct,
    gstAmount,
    roundOff,
    grandTotal,
    advancePaid,
    balanceDue,
  };
}

export async function generatePackageBillPDF({
  bill,
  hotelSettings,
  formatDate,
  getBase64Image,
}: GeneratePackageBillPdfOptions): Promise<string> {
  const isCombo = bill.packageType === 'stay_food';
  const theme = THEME_RGB[hotelSettings.theme || 'emerald'] || THEME_RGB.emerald;
  const totals = computePackageBillTotals(bill);

  // Load images safely
  let logoBase64 = '';
  if (hotelSettings.logo_url) {
    try {
      logoBase64 = await getBase64Image(hotelSettings.logo_url);
    } catch {
      // Ignore logo failure
    }
  }
  // No auto-signature or UPI QR code on package bills

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Frame
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.rect(margin - 3, margin - 3, contentW + 6, pageH - (margin - 3) * 2);

  // Top Accent Bar
  doc.setFillColor(...theme.rgb);
  doc.rect(margin - 3, margin - 3, contentW + 6, 3.5, 'F');

  // Header
  let y = 18;
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', margin, y, 22, 22);
    } catch {
      // ignore
    }
  }

  const textX = logoBase64 ? margin + 26 : margin;
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text((hotelSettings.hotel_name || 'HOTEL').toUpperCase(), textX, y + 6);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  const addrLines = doc.splitTextToSize(hotelSettings.hotel_address || '', 92);
  doc.text(addrLines, textX, y + 11.5);
  const afterAddrY = y + 11.5 + Math.max(1, addrLines.length) * 3.8;
  const contactLine = [
    hotelSettings.contact_info ? `Ph: ${hotelSettings.contact_info}` : '',
    totals.gstPct > 0 && hotelSettings.gst_number ? `GSTIN: ${hotelSettings.gst_number}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(contactLine, textX, afterAddrY);
  }

  // Right Title Badge
  const badgeW = 58;
  const badgeX = pageW - margin - badgeW;
  doc.setFillColor(...theme.lightRgb);
  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.45);
  doc.roundedRect(badgeX, y, badgeW, 19, 2, 2, 'FD');

  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(isCombo ? 'PACKAGE BILL' : 'FOOD PACKAGE BILL', badgeX + badgeW / 2, y + 7.2, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(7.2);
  doc.text(isCombo ? 'STAY + MEAL ALL-INCLUSIVE' : 'MEAL / FOOD PER PERSON', badgeX + badgeW / 2, y + 12.2, { align: 'center' });

  doc.setTextColor(totals.balanceDue <= 0 ? 4 : 185, totals.balanceDue <= 0 ? 120 : 28, totals.balanceDue <= 0 ? 87 : 28);
  doc.setFontSize(6.8);
  doc.text(totals.balanceDue <= 0 ? 'PAID IN FULL' : 'BALANCE PAYABLE', badgeX + badgeW / 2, y + 16.5, { align: 'center' });

  y = Math.max(y + 25, afterAddrY + 5.5);

  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.55);
  doc.line(margin, y, pageW - margin, y);
  y += 5.5;

  // Info Boxes
  const gap = 4;
  const leftW = 92;
  const rightW = contentW - leftW - gap;
  const leftRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Guest', value: bill.guestName || '-', bold: true },
  ];
  if (bill.guestPhone) leftRows.push({ label: 'Mobile', value: bill.guestPhone, bold: true });
  if (bill.guestAddress) leftRows.push({ label: 'Address', value: bill.guestAddress });

  const isMultiRow = totals.lineItems.length > 1;
  const rightRows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Bill No.', value: bill.billNo, bold: true },
    { label: 'Bill Date', value: formatDate(bill.billDate) },
    { label: 'Stay Dates', value: `${formatDate(bill.checkIn)} to ${formatDate(bill.checkOut)}`, bold: true },
    {
      label: 'Summary',
      value: isMultiRow
        ? `${totals.lineItems.length} Package Rows  •  ${totals.persons} Total Persons`
        : `${totals.days} ${totals.days === 1 ? 'Day' : 'Days'}  •  ${totals.persons} ${totals.persons === 1 ? 'Person' : 'Persons'}`,
    },
  ];
  if (bill.roomNumbers.trim()) {
    rightRows.push({ label: 'Room No.', value: bill.roomNumbers.trim(), bold: true });
  }

  const calcBoxH = (rows: typeof leftRows, w: number, lw: number) => {
    doc.setFontSize(8.3);
    let h = 9.5;
    rows.forEach((r) => {
      const lines = doc.splitTextToSize(r.value, w - lw - 6);
      h += Math.max(1, lines.length) * 4.4;
    });
    return h + 2.5;
  };
  const boxH = Math.max(calcBoxH(leftRows, leftW, 18), calcBoxH(rightRows, rightW, 22));

  // Left Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, leftW, boxH, 1.5, 1.5, 'FD');
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, leftW, 6.2, 'F');
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('BILL TO / GUEST DETAILS', margin + 3, y + 4.3);

  let ly = y + 10.8;
  leftRows.forEach((r) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(`${r.label}:`, margin + 3, ly);
    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.4);
    const lines = doc.splitTextToSize(r.value, leftW - 22);
    doc.text(lines, margin + 18, ly);
    ly += Math.max(1, lines.length) * 4.4;
  });

  // Right Box
  const rx = margin + leftW + gap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rx, y, rightW, boxH, 1.5, 1.5, 'FD');
  doc.setFillColor(241, 245, 249);
  doc.rect(rx, y, rightW, 6.2, 'F');
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('PACKAGE SUMMARY', rx + 3, y + 4.3);

  let ry = y + 10.8;
  rightRows.forEach((r) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(`${r.label}:`, rx + 3, ry);
    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.4);
    const lines = doc.splitTextToSize(r.value, rightW - 26);
    doc.text(lines, rx + 22, ry);
    ry += Math.max(1, lines.length) * 4.4;
  });

  y += boxH + 7;

  // Main Line-Item Table (supports multiple Person/Days/Rate rows)
  const baseTitle = isCombo
    ? `Stay & Food Package${bill.roomNumbers.trim() ? ` (Rooms: ${bill.roomNumbers.trim()})` : ''}`
    : `Food / Meal Package`;

  const tableRows: string[][] = totals.lineItems.map((row, idx) => {
    const labelPart = row.label ? `${baseTitle} — ${row.label}` : baseTitle;
    const desc =
      idx === 0 && bill.packageDetails?.trim()
        ? `${labelPart}\nIncludes: ${bill.packageDetails.trim()}`
        : labelPart;
    return [
      String(idx + 1),
      desc,
      `${row.persons} ${row.persons === 1 ? 'Person' : 'Persons'}`,
      `${row.days} ${row.days === 1 ? 'Day' : 'Days'}`,
      fmtRs(row.ratePerPersonPerDay, 0),
      fmtRs(row.subtotal, 2),
    ];
  });

  const extraStartIndex = tableRows.length;
  (bill.extras || []).forEach((item, idx) => {
    if (!item.label.trim() && !(Number(item.amount) > 0)) return;
    tableRows.push([
      String(extraStartIndex + idx + 1),
      item.label.trim() || 'Extra Item',
      '—',
      '—',
      '—',
      fmtRs(Number(item.amount) || 0, 2),
    ]);
  });

  autoTable(doc, {
    startY: y,
    head: [['#', 'Package Description', 'Persons', 'Days', 'Rate / Head / Day', 'Amount']],
    body: tableRows,
    theme: 'grid',
    margin: { left: margin, right: margin },
    headStyles: {
      fillColor: theme.rgb,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.3,
      cellPadding: 3.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [15, 23, 42],
      cellPadding: 3.8,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 78, fontStyle: 'bold' },
      2: { cellWidth: 20, halign: 'center' },
      3: { cellWidth: 18, halign: 'center' },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc as any).lastAutoTable.finalY + 7;

  // Transparent Formula Highlight Box
  const formulaStr =
    totals.lineItems.length === 1
      ? `Calculation:  ${totals.lineItems[0].persons} Person${totals.lineItems[0].persons === 1 ? '' : 's'}  ×  ${totals.lineItems[0].days} Day${totals.lineItems[0].days === 1 ? '' : 's'}  ×  ${fmtRs(totals.lineItems[0].ratePerPersonPerDay, 0)}  =  ${fmtRs(totals.packageSubtotal, 0)}`
      : `Calculation:  ${totals.lineItems
          .map((r) => `(${r.persons}P × ${r.days}D × ${fmtRs(r.ratePerPersonPerDay, 0)} = ${fmtRs(r.subtotal, 0)})`)
          .join('  +  ')}  =  ${fmtRs(totals.packageSubtotal, 0)}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  const formulaLines = doc.splitTextToSize(formulaStr, contentW - 10);
  const formulaBoxH = Math.max(10, 4.5 + formulaLines.length * 4.2);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, formulaBoxH, 1.5, 1.5, 'FD');
  doc.setTextColor(51, 65, 85);
  doc.text(formulaLines, margin + contentW / 2, y + 6, { align: 'center' });
  y += formulaBoxH + 6;

  // Two-column Bottom: QR Left + Totals Card Right
  const leftQrW = 86;
  const rightTotW = contentW - leftQrW - 6;
  const rightTotX = margin + leftQrW + 6;
  const sectionY = y;

  if (totals.balanceDue > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, sectionY, leftQrW, 24, 1.5, 1.5, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text('PAYMENT DETAILS', margin + 4, sectionY + 8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text('Mode: [ ] Cash  [ ] UPI  [ ] Card  [ ] Bank', margin + 4, sectionY + 14.5);
    doc.text('Ref / Txn No.: ______________________', margin + 4, sectionY + 20.5);
  } else {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(margin, sectionY, leftQrW, 24, 1.5, 1.5, 'FD');
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('PAID IN FULL', margin + leftQrW / 2, sectionY + 10.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    doc.text('Thank you for your payment!', margin + leftQrW / 2, sectionY + 16.5, { align: 'center' });
  }

  // Right Totals Card
  const sRows: Array<{ label: string; value: string; bold?: boolean; color?: [number, number, number]; div?: boolean }> = [
    { label: 'Package Total', value: fmtRs(totals.packageSubtotal, 2) },
  ];
  if (totals.extrasTotal > 0) {
    sRows.push({ label: 'Extra Charges', value: fmtRs(totals.extrasTotal, 2) });
  }
  if (totals.discount > 0) {
    sRows.push({ label: 'Less: Discount', value: `- ${fmtRs(totals.discount, 2)}`, color: [4, 120, 87] });
  }
  if (totals.gstPct > 0) {
    sRows.push({ label: `GST (${totals.gstPct}%)`, value: fmtRs(totals.gstAmount, 2) });
  }
  if (Math.abs(totals.roundOff) > 0.004) {
    sRows.push({ label: 'Round Off', value: `${totals.roundOff >= 0 ? '+' : ''}${fmtRs(totals.roundOff, 2)}` });
  }
  sRows.push({ label: 'Grand Total', value: fmtRs(totals.grandTotal, 2), bold: true, div: true, color: [15, 23, 42] });
  if (totals.advancePaid > 0) {
    sRows.push({ label: 'Less: Advance Paid', value: `- ${fmtRs(totals.advancePaid, 2)}`, color: [4, 120, 87] });
  }

  const cardH = 8 + sRows.length * 5.6 + 15;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightTotX, sectionY, rightTotW, cardH, 1.5, 1.5, 'FD');

  let cy = sectionY + 8.5;
  sRows.forEach((r) => {
    if (r.div) {
      doc.setDrawColor(203, 213, 225);
      doc.line(rightTotX + 3, cy - 3.6, rightTotX + rightTotW - 3, cy - 3.6);
      cy += 1;
    }
    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setFontSize(r.bold ? 8.8 : 8.2);
    doc.setTextColor(...(r.color || [71, 85, 105]));
    doc.text(r.label, rightTotX + 4, cy);
    doc.setTextColor(...(r.color || [15, 23, 42]));
    doc.text(r.value, rightTotX + rightTotW - 4, cy, { align: 'right' });
    cy += 5.6;
  });

  const dueY = sectionY + cardH - 12.5;
  if (totals.balanceDue > 0) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
  } else {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(4, 120, 87);
  }
  doc.setLineWidth(0.5);
  doc.roundedRect(rightTotX + 2.5, dueY, rightTotW - 5, 10, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  if (totals.balanceDue > 0) {
    doc.setTextColor(153, 27, 27);
    doc.text('NET PAYABLE / DUE:', rightTotX + 5.5, dueY + 6.4);
    doc.setFontSize(11);
    doc.text(fmtRs(totals.balanceDue, 0), rightTotX + rightTotW - 5.5, dueY + 6.6, { align: 'right' });
  } else {
    doc.setTextColor(4, 120, 87);
    doc.text('BALANCE DUE:', rightTotX + 5.5, dueY + 6.4);
    doc.setFontSize(10.5);
    doc.text('Rs. 0 (PAID)', rightTotX + rightTotW - 5.5, dueY + 6.6, { align: 'right' });
  }

  y = Math.max(sectionY + 24, sectionY + cardH) + 7;

  // Amount in Words
  const wordsAmt = totals.balanceDue > 0 ? totals.balanceDue : totals.grandTotal;
  const wordsText = `${totals.balanceDue > 0 ? 'AMOUNT DUE IN WORDS:' : 'TOTAL IN WORDS:'}  ${numberToIndianWords(wordsAmt)}`;
  const wordsLines = doc.splitTextToSize(wordsText, contentW - 8);
  const wBoxH = Math.max(10, 4 + wordsLines.length * 4.5);
  doc.setFillColor(...theme.lightRgb);
  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, wBoxH, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(15, 23, 42);
  doc.text(wordsLines, margin + 4, y + 6.2);
  y += wBoxH + 6;

  // Optional Notes
  if (bill.notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(`Note: ${bill.notes.trim()}`, contentW);
    doc.text(noteLines, margin, y + 2);
  }

  // Signatures
  const sigY = pageH - 32;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(margin + 4, sigY, margin + 62, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.setTextColor(30, 41, 59);
  doc.text('Guest Signature', margin + 33, sigY + 4.8, { align: 'center' });

  // Blank line for manual signature only
  doc.line(pageW - margin - 62, sigY, pageW - margin - 4, sigY);
  doc.text('Authorized Signatory', pageW - margin - 33, sigY + 4.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${hotelSettings.hotel_name || 'Hotel'}`, pageW - margin - 33, sigY + 8.6, { align: 'center' });

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, pageH - 16, pageW - margin, pageH - 16);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Computer-generated ${isCombo ? 'Stay & Food Package Bill' : 'Food Package Bill'}  •  ${hotelSettings.hotel_name || 'Hotel'}`,
    pageW / 2,
    pageH - 11.5,
    { align: 'center' }
  );

  const safeGuest = (bill.guestName || 'Guest').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const filename = `${isCombo ? 'Package_Bill' : 'Food_Package_Bill'}_${safeGuest}_${bill.billNo}.pdf`;
  doc.save(filename);
  return filename;
}
