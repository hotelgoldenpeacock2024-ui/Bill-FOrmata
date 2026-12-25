import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PmsBooking, StayFolio } from '../components/types';
import {
  calculateNightsSafe,
  computeGroupFolioSummary,
  getGstSlabRate,
  isInterStateGst,
} from './gst';

export interface MoneyReceiptHotelSettings {
  hotel_name: string;
  hotel_address: string;
  contact_info: string;
  logo_url?: string;
  theme?: string;
  gst_number?: string;
  state_code?: string;
}

export interface GenerateMoneyReceiptOptions {
  leadBooking: PmsBooking;
  groupBookings: PmsBooking[];
  folio?: StayFolio;
  mode: 'GST' | 'Normal';
  hotelSettings: MoneyReceiptHotelSettings;
  roomAcTypes?: Record<number, string>;
  roomGeyserTypes?: Record<number, string>;
  formatDate: (d: string | Date) => string;
  getBase64Image: (url: string) => Promise<string>;
  receiptDate?: string | Date;
}

const THEME_HEX: Record<string, { primary: string; rgb: [number, number, number]; lightRgb: [number, number, number] }> = {
  emerald: { primary: '#047857', rgb: [4, 120, 87], lightRgb: [236, 253, 245] },
  indigo: { primary: '#4338ca', rgb: [67, 56, 202], lightRgb: [238, 242, 255] },
  rose: { primary: '#be123c', rgb: [190, 18, 60], lightRgb: [255, 241, 242] },
  amber: { primary: '#b45309', rgb: [180, 83, 9], lightRgb: [255, 251, 235] },
  slate: { primary: '#334155', rgb: [51, 65, 85], lightRgb: [241, 245, 249] },
};

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return `${TENS[ten]}${one > 0 ? ` ${ONES[one]}` : ''}`;
}

function threeDigitsToWords(n: number): string {
  const hundred = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

export function numberToIndianWords(amount: number): string {
  const rounded = Math.round((Number(amount) || 0) * 100) / 100;
  if (rounded <= 0) return 'Rupees Zero Only';

  let rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  const parts: string[] = [];
  const crore = Math.floor(rupees / 10000000);
  rupees %= 10000000;
  const lakh = Math.floor(rupees / 100000);
  rupees %= 100000;
  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;

  if (crore > 0) parts.push(`${threeDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rupees > 0) parts.push(threeDigitsToWords(rupees));

  let result = `Rupees ${parts.join(' ')}`;
  if (paise > 0) {
    result += ` and ${twoDigitsToWords(paise)} Paise`;
  }
  return `${result} Only`;
}

function fmtRs(amount: number, decimals = 2): string {
  const val = Number(amount) || 0;
  return `Rs. ${val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function buildReceiptNumber(booking: PmsBooking, date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const suffix = String(booking.booking_id || booking.id || '0000')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(-5)
    .toUpperCase()
    .padStart(4, '0');
  return `MR-${y}${m}${d}-${suffix}`;
}

export async function generateMoneyReceiptPDF({
  leadBooking,
  groupBookings,
  folio,
  mode,
  hotelSettings,
  roomAcTypes = {},
  roomGeyserTypes = {},
  formatDate,
  getBase64Image,
  receiptDate,
}: GenerateMoneyReceiptOptions): Promise<void> {
  const activeGroup = groupBookings.length > 0 ? groupBookings : [leadBooking];
  const theme = THEME_HEX[hotelSettings.theme || 'emerald'] || THEME_HEX.emerald;
  const issueDate = receiptDate ? new Date(receiptDate) : new Date();
  const receiptNo = buildReceiptNumber(leadBooking, isNaN(issueDate.getTime()) ? new Date() : issueDate);

  const summary = computeGroupFolioSummary(activeGroup, folio, mode);
  const nights = calculateNightsSafe(leadBooking.check_in, leadBooking.check_out);
  const totalRooms = activeGroup.length;
  const roomNumbersList = activeGroup.map((b) => `#${b.room_number}`).join(', ');
  const guestGST = ((leadBooking as any).guest_gst || '').trim();
  const interState = mode === 'GST' && isInterStateGst(guestGST, hotelSettings.state_code || '19');

  // Compute detailed CGST / SGST / IGST breakdown by slab for rooms
  const roomSlabMap = new Map<number, { taxable: number; tax: number }>();
  if (mode === 'GST') {
    activeGroup.forEach((b) => {
      const n = calculateNightsSafe(b.check_in, b.check_out);
      const rate = Number(b.room_price) || 0;
      const slab = getGstSlabRate(rate);
      if (slab > 0) {
        const sub = rate * n;
        const prev = roomSlabMap.get(slab) || { taxable: 0, tax: 0 };
        roomSlabMap.set(slab, { taxable: prev.taxable + sub, tax: prev.tax + sub * slab });
      }
    });
  }

  // Preload logo only (no auto-signature or UPI QR code)
  let logoBase64 = '';
  if (hotelSettings.logo_url) {
    try {
      logoBase64 = await getBase64Image(hotelSettings.logo_url);
    } catch (err) {
      console.error('Failed to load logo for Money Receipt:', err);
    }
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2; // 186mm

  const drawPageFrame = () => {
    // Outer subtle slate border
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(margin - 3, margin - 3, contentW + 6, pageH - (margin - 3) * 2);

    // Top theme accent bar
    doc.setFillColor(...theme.rgb);
    doc.rect(margin - 3, margin - 3, contentW + 6, 3.2, 'F');
  };

  drawPageFrame();

  // ---- HEADER ----
  let y = 16;
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', margin, y, 22, 22);
    } catch {
      // Ignore image format issues safely
    }
  }

  const hotelTextX = logoBase64 ? margin + 26 : margin;
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text((hotelSettings.hotel_name || 'HOTEL').toUpperCase(), hotelTextX, y + 6);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  const addrLines = doc.splitTextToSize(hotelSettings.hotel_address || '', 95);
  doc.text(addrLines, hotelTextX, y + 11.2);
  const afterAddrY = y + 11.2 + Math.max(1, addrLines.length) * 3.8;
  const contactLine = [
    hotelSettings.contact_info ? `Ph: ${hotelSettings.contact_info}` : '',
    hotelSettings.gst_number ? `GSTIN: ${hotelSettings.gst_number}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(contactLine, hotelTextX, afterAddrY);
  }

  // Right-side Title Badge
  const badgeW = 54;
  const badgeX = pageW - margin - badgeW;
  doc.setFillColor(...theme.lightRgb);
  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.4);
  doc.roundedRect(badgeX, y, badgeW, 18, 2, 2, 'FD');

  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('MONEY RECEIPT', badgeX + badgeW / 2, y + 7.2, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    mode === 'GST' ? 'WITH GST BREAKDOWN' : 'STANDARD / NON-GST',
    badgeX + badgeW / 2,
    y + 12,
    { align: 'center' }
  );

  const statusText =
    summary.balanceDue <= 0
      ? 'FULLY SETTLED'
      : summary.totalPaid > 0
      ? 'DUE PAYMENT PENDING'
      : 'PAYMENT DUE';
  doc.setTextColor(summary.balanceDue <= 0 ? 4 : 185, summary.balanceDue <= 0 ? 120 : 28, summary.balanceDue <= 0 ? 87 : 28);
  doc.setFontSize(6.6);
  doc.text(statusText, badgeX + badgeW / 2, y + 16, { align: 'center' });

  y = Math.max(y + 24, afterAddrY + 5);

  // Divider line
  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  // ---- METADATA & GUEST INFO BOXES ----
  const boxGap = 4;
  const leftBoxW = 94;
  const rightBoxW = contentW - leftBoxW - boxGap;
  const leftBoxX = margin;
  const rightBoxX = margin + leftBoxW + boxGap;

  // Build left lines first to compute exact dynamic height
  const leftMetaLines: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Name', value: leadBooking.guest_name || '-', bold: true },
  ];
  const compName = (leadBooking as any).company_name;
  const compAddr = (leadBooking as any).company_address;
  if (compName) leftMetaLines.push({ label: 'Company', value: compName, bold: true });
  if (compAddr) leftMetaLines.push({ label: 'Co. Addr', value: compAddr });
  leftMetaLines.push({ label: 'Mobile', value: leadBooking.guest_phone || '-', bold: true });
  if (leadBooking.guest_email) leftMetaLines.push({ label: 'Email', value: leadBooking.guest_email });
  if ((leadBooking as any).guest_address) leftMetaLines.push({ label: 'Address', value: (leadBooking as any).guest_address });
  if (guestGST) leftMetaLines.push({ label: 'GSTIN', value: guestGST, bold: true });

  const rightMetaLines: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Receipt No.', value: receiptNo, bold: true },
    { label: 'Date', value: formatDate(isNaN(issueDate.getTime()) ? new Date() : issueDate) },
    { label: 'Booking ID', value: leadBooking.booking_id || String(leadBooking.id) },
    { label: 'Stay Dates', value: `${formatDate(leadBooking.check_in)} to ${formatDate(leadBooking.check_out)}` },
    { label: 'Rooms', value: `${totalRooms} ${totalRooms === 1 ? 'Room' : 'Rooms'} (${roomNumbersList})`, bold: true },
    { label: 'Duration', value: `${nights} ${nights === 1 ? 'Night' : 'Nights'}` },
  ];

  // Measure height needed
  const measureRowsHeight = (rows: Array<{ label: string; value: string }>, width: number, labelW: number) => {
    doc.setFontSize(8.2);
    let h = 9;
    rows.forEach((r) => {
      const wrapped = doc.splitTextToSize(r.value, width - labelW - 6);
      h += Math.max(1, wrapped.length) * 4.1;
    });
    return h + 2.5;
  };

  const boxH = Math.max(
    measureRowsHeight(leftMetaLines, leftBoxW, 20),
    measureRowsHeight(rightMetaLines, rightBoxW, 23)
  );

  // Draw Left Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftBoxX, y, leftBoxW, boxH, 1.5, 1.5, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.rect(leftBoxX, y, leftBoxW, 6.2, 'F');
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('RECEIVED FROM / GUEST DETAILS', leftBoxX + 3, y + 4.3);

  let ly = y + 10.5;
  leftMetaLines.forEach((r) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(`${r.label}:`, leftBoxX + 3, ly);

    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.2);
    const wrapped = doc.splitTextToSize(r.value, leftBoxW - 23);
    doc.text(wrapped, leftBoxX + 20, ly);
    ly += Math.max(1, wrapped.length) * 4.1;
  });

  // Draw Right Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightBoxX, y, rightBoxW, boxH, 1.5, 1.5, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.rect(rightBoxX, y, rightBoxW, 6.2, 'F');
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('RECEIPT & STAY SUMMARY', rightBoxX + 3, y + 4.3);

  let ry = y + 10.5;
  rightMetaLines.forEach((r) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(`${r.label}:`, rightBoxX + 3, ry);

    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.2);
    const wrapped = doc.splitTextToSize(r.value, rightBoxW - 27);
    doc.text(wrapped, rightBoxX + 24, ry);
    ry += Math.max(1, wrapped.length) * 4.1;
  });

  y += boxH + 5;

  // ---- ROOM BREAKDOWN TABLE ----
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `ACCOMMODATION DETAILS (${totalRooms} ${totalRooms === 1 ? 'ROOM' : 'ROOMS'})`,
    margin,
    y + 2.5
  );

  const roomBody = activeGroup.map((b, idx) => {
    const n = calculateNightsSafe(b.check_in, b.check_out);
    const rate = Number(b.room_price) || 0;
    const total = rate * n;
    const acLabel = (b as any).ac_type || roomAcTypes[b.room_id] || (b as any).rooms?.ac_type || 'Non-AC';
    const geyserLabel = (b as any).geyser_type || roomGeyserTypes[b.room_id] || (b as any).rooms?.geyser_type || 'Non Geyser';
    const planLabel = (b.plan || 'Room Only').trim();
    const gstSlab = mode === 'GST' ? `${Math.round(getGstSlabRate(rate) * 100)}%` : '—';

    return [
      String(idx + 1),
      `#${b.room_number}`,
      `${b.room_type}\n${acLabel.toUpperCase()}  •  ${geyserLabel.toUpperCase()}  •  ${planLabel.toUpperCase()}`,
      `${n} ${n === 1 ? 'Night' : 'Nights'}`,
      fmtRs(rate, 0),
      ...(mode === 'GST' ? [gstSlab] : []),
      fmtRs(total, 2),
    ];
  });

  const roomHead =
    mode === 'GST'
      ? [['#', 'Room No.', 'Room Type, Amenities & Food Package', 'Stay', 'Rate/Night', 'GST', 'Amount']]
      : [['#', 'Room No.', 'Room Type, Amenities & Food Package', 'Stay', 'Rate/Night', 'Amount']];

  autoTable(doc, {
    startY: y + 4.5,
    head: roomHead,
    body: roomBody,
    theme: 'grid',
    margin: { left: margin, right: margin },
    headStyles: {
      fillColor: theme.rgb,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 3,
      halign: 'left',
    },
    bodyStyles: {
      fontSize: 8.1,
      textColor: [15, 23, 42],
      cellPadding: 3,
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles:
      mode === 'GST'
        ? {
            0: { cellWidth: 8, halign: 'center' },
            1: { cellWidth: 19, fontStyle: 'bold', halign: 'center' },
            2: { cellWidth: 74, fontStyle: 'bold' },
            3: { cellWidth: 18, halign: 'center' },
            4: { cellWidth: 23, halign: 'right' },
            5: { cellWidth: 14, halign: 'center' },
            6: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
          }
        : {
            0: { cellWidth: 8, halign: 'center' },
            1: { cellWidth: 20, fontStyle: 'bold', halign: 'center' },
            2: { cellWidth: 86, fontStyle: 'bold' },
            3: { cellWidth: 20, halign: 'center' },
            4: { cellWidth: 24, halign: 'right' },
            5: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
          },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) drawPageFrame();
    },
  });

  y = (doc as any).lastAutoTable.finalY + 4;

  // ---- EXTRA CHARGES TABLE (if any) ----
  const extraCharges = folio?.charges || [];
  if (extraCharges.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    doc.text('EXTRA / ADDITIONAL CHARGES', margin, y + 2.5);

    const extraBody = extraCharges.map((c, idx) => {
      const lineSub = (Number(c.qty) || 0) * (Number(c.unit_price) || 0);
      const gstAmt = mode === 'GST' ? lineSub * ((Number(c.gst_rate) || 0) / 100) : 0;
      return [
        String(idx + 1),
        `${c.category}: ${c.description}`,
        String(c.qty),
        fmtRs(c.unit_price, 0),
        ...(mode === 'GST' ? [`${c.gst_rate}% (${fmtRs(gstAmt, 2)})`] : []),
        fmtRs(lineSub + gstAmt, 2),
      ];
    });

    const extraHead =
      mode === 'GST'
        ? [['#', 'Category & Description', 'Qty', 'Rate', 'GST', 'Total']]
        : [['#', 'Category & Description', 'Qty', 'Rate', 'Total']];

    autoTable(doc, {
      startY: y + 4.5,
      head: extraHead,
      body: extraBody,
      theme: 'grid',
      margin: { left: margin, right: margin },
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
        cellPadding: 2.5,
      },
      bodyStyles: {
        fontSize: 7.9,
        textColor: [15, 23, 42],
        cellPadding: 2.5,
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
      },
      columnStyles:
        mode === 'GST'
          ? {
              0: { cellWidth: 8, halign: 'center' },
              1: { cellWidth: 82 },
              2: { cellWidth: 12, halign: 'center' },
              3: { cellWidth: 22, halign: 'right' },
              4: { cellWidth: 32, halign: 'right' },
              5: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
            }
          : {
              0: { cellWidth: 8, halign: 'center' },
              1: { cellWidth: 108 },
              2: { cellWidth: 14, halign: 'center' },
              3: { cellWidth: 26, halign: 'right' },
              4: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
            },
    });

    y = (doc as any).lastAutoTable.finalY + 5;
  }

  // Ensure enough vertical room for Settlement Section + Words + Signatures (~96mm)
  if (y > pageH - 102) {
    doc.addPage();
    drawPageFrame();
    y = 20;
  }

  // ---- TWO-COLUMN SETTLEMENT SECTION ----
  const settleLeftW = 94;
  const settleRightW = contentW - settleLeftW - 4;
  const settleLeftX = margin;
  const settleRightX = margin + settleLeftW + 4;
  const settleStartY = y;

  // LEFT: Previous Payments Log + QR / Payment Mode Box
  let leftY = settleStartY;
  const ledgerPayments = folio?.payments || [];
  const hasPreviousPayments = summary.initialAdvance > 0 || ledgerPayments.length > 0;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);

  const payItems: Array<{ label: string; detail: string; amount: string }> = [];
  if (summary.initialAdvance > 0) {
    payItems.push({
      label: 'Booking Advance',
      detail: 'Paid at reservation',
      amount: fmtRs(summary.initialAdvance, 2),
    });
  }
  ledgerPayments.forEach((p) => {
    payItems.push({
      label: `${p.method}${p.reference ? ` (${p.reference})` : ''}`,
      detail: formatDate(p.date),
      amount: fmtRs(p.amount, 2),
    });
  });

  const payLogH = hasPreviousPayments ? 10 + Math.min(payItems.length, 5) * 4.8 + 2 : 16;
  doc.roundedRect(settleLeftX, leftY, settleLeftW, payLogH, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...theme.rgb);
  doc.text('PAYMENTS ALREADY RECEIVED', settleLeftX + 3, leftY + 5);

  if (!hasPreviousPayments) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text('No advance or prior payments recorded.', settleLeftX + 3, leftY + 11.2);
  } else {
    let py = leftY + 9.8;
    const shown = payItems.slice(0, 5);
    shown.forEach((item) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.7);
      doc.setTextColor(30, 41, 59);
      doc.text(doc.splitTextToSize(`${item.label} · ${item.detail}`, settleLeftW - 30)[0], settleLeftX + 3, py);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(4, 120, 87);
      doc.text(item.amount, settleLeftX + settleLeftW - 3, py, { align: 'right' });
      py += 4.8;
    });
    if (payItems.length > 5) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(`+ ${payItems.length - 5} more payment entries in folio`, settleLeftX + 3, py);
    }
  }

  leftY += payLogH + 3.5;

  // Payment Mode Collection Box (without UPI QR)
  const qrBoxH = 26;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(settleLeftX, leftY, settleLeftW, qrBoxH, 1.5, 1.5, 'FD');

  if (summary.balanceDue > 0) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.9);
    doc.text('PAYMENT COLLECTION DETAILS', settleLeftX + 4, leftY + 7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.setFontSize(7.6);
    doc.text('Mode:  [ ] Cash   [ ] UPI   [ ] Card   [ ] Bank', settleLeftX + 4, leftY + 14);
    doc.text('Ref / Txn No.: ________________________________', settleLeftX + 4, leftY + 21);
  } else {
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('ACCOUNT FULLY SETTLED', settleLeftX + 4, leftY + 9);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(71, 85, 105);
    doc.text('All room and extra charges have been paid in full.', settleLeftX + 4, leftY + 16);
    doc.text('Mode:  [ ] Cash   [ ] UPI   [ ] Card   [ ] Bank', settleLeftX + 4, leftY + 22);
  }

  leftY += qrBoxH;

  // RIGHT: Calculation Summary Card
  const summaryRows: Array<{ label: string; value: string; color?: [number, number, number]; bold?: boolean; dividerBefore?: boolean }> = [
    { label: 'Room Charges Subtotal', value: fmtRs(summary.roomSubtotal, 2) },
  ];

  if (summary.extraSubtotal > 0) {
    summaryRows.push({ label: 'Extra Charges Subtotal', value: fmtRs(summary.extraSubtotal, 2) });
  }

  if (mode === 'GST') {
    if (roomSlabMap.size > 0) {
      roomSlabMap.forEach((data, slab) => {
        const pct = Math.round(slab * 100);
        if (interState) {
          summaryRows.push({ label: `IGST (${pct}%) on Room`, value: fmtRs(data.tax, 2) });
        } else {
          const halfPct = pct / 2;
          summaryRows.push({ label: `CGST (${halfPct}%) on Room`, value: fmtRs(data.tax / 2, 2) });
          summaryRows.push({ label: `SGST (${halfPct}%) on Room`, value: fmtRs(data.tax / 2, 2) });
        }
      });
    } else if (summary.roomGst > 0) {
      summaryRows.push({ label: 'Room GST', value: fmtRs(summary.roomGst, 2) });
    }
    if (summary.extraGst > 0) {
      summaryRows.push({ label: 'GST on Extra Charges', value: fmtRs(summary.extraGst, 2) });
    }
  }

  if (Math.abs(summary.roundOff) > 0.004) {
    summaryRows.push({
      label: 'Round Off',
      value: `${summary.roundOff >= 0 ? '+' : ''}${fmtRs(summary.roundOff, 2)}`,
    });
  }

  summaryRows.push({
    label: mode === 'GST' ? 'Grand Total (Incl. GST)' : 'Grand Total',
    value: fmtRs(summary.grandTotal, 2),
    bold: true,
    dividerBefore: true,
    color: [15, 23, 42],
  });

  if (summary.initialAdvance > 0) {
    summaryRows.push({
      label: 'Less: Booking Advance',
      value: `- ${fmtRs(summary.initialAdvance, 2)}`,
      color: [4, 120, 87],
    });
  }
  if (summary.ledgerPaid > 0) {
    summaryRows.push({
      label: 'Less: Folio Payments',
      value: `- ${fmtRs(summary.ledgerPaid, 2)}`,
      color: [4, 120, 87],
    });
  }

  const rightCardBodyH = 8 + summaryRows.length * 5.2 + 15;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(settleRightX, settleStartY, settleRightW, rightCardBodyH, 1.5, 1.5, 'FD');

  doc.setFillColor(241, 245, 249);
  doc.rect(settleRightX, settleStartY, settleRightW, 6.2, 'F');
  doc.setTextColor(...theme.rgb);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('BILL & DUE CALCULATION', settleRightX + 3.5, settleStartY + 4.3);

  let cy = settleStartY + 11;
  summaryRows.forEach((row) => {
    if (row.dividerBefore) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(settleRightX + 3, cy - 3.6, settleRightX + settleRightW - 3, cy - 3.6);
      cy += 1;
    }
    doc.setFont('helvetica', row.bold ? 'bold' : 'normal');
    doc.setFontSize(row.bold ? 8.5 : 8);
    doc.setTextColor(...(row.color || [71, 85, 105]));
    doc.text(row.label, settleRightX + 3.5, cy);
    doc.setTextColor(...(row.color || [15, 23, 42]));
    doc.text(row.value, settleRightX + settleRightW - 3.5, cy, { align: 'right' });
    cy += 5.2;
  });

  // Highlighted DUE AMOUNT / PAYABLE NOW bar
  const dueBoxY = settleStartY + rightCardBodyH - 12.5;
  if (summary.balanceDue > 0) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
  } else {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(4, 120, 87);
  }
  doc.setLineWidth(0.5);
  doc.roundedRect(settleRightX + 2.5, dueBoxY, settleRightW - 5, 10, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  if (summary.balanceDue > 0) {
    doc.setTextColor(153, 27, 27);
    doc.text('NET DUE TO COLLECT:', settleRightX + 5.5, dueBoxY + 6.4);
    doc.setFontSize(11);
    doc.text(fmtRs(summary.balanceDue, 0), settleRightX + settleRightW - 5.5, dueBoxY + 6.6, { align: 'right' });
  } else {
    doc.setTextColor(4, 120, 87);
    doc.text('BALANCE DUE:', settleRightX + 5.5, dueBoxY + 6.4);
    doc.setFontSize(10.5);
    doc.text('Rs. 0 (PAID)', settleRightX + settleRightW - 5.5, dueBoxY + 6.6, { align: 'right' });
  }

  y = Math.max(leftY, settleStartY + rightCardBodyH) + 5;

  // ---- AMOUNT IN WORDS STRIP ----
  const wordsTarget = summary.balanceDue > 0 ? summary.balanceDue : summary.grandTotal;
  const wordsLabel = summary.balanceDue > 0 ? 'AMOUNT DUE IN WORDS:' : 'TOTAL AMOUNT IN WORDS:';
  const wordsText = numberToIndianWords(wordsTarget);
  const wordsLines = doc.splitTextToSize(`${wordsLabel}  ${wordsText}`, contentW - 8);
  const wordsBoxH = Math.max(9.5, 4 + wordsLines.length * 4.5);

  doc.setFillColor(...theme.lightRgb);
  doc.setDrawColor(...theme.rgb);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, wordsBoxH, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(wordsLines, margin + 4, y + 6.1);

  y += wordsBoxH + 5;

  // ---- ACKNOWLEDGMENT NOTE ----
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  const ack =
    summary.balanceDue > 0
      ? `Received with thanks from ${leadBooking.guest_name} the due balance payment towards room accommodation (${roomNumbersList}) and stay services listed above. Please retain this receipt for your records.`
      : `Received with thanks from ${leadBooking.guest_name} the full settlement payment towards room accommodation (${roomNumbersList}) and stay services listed above. No further balance is due.`;
  const ackLines = doc.splitTextToSize(ack, contentW);
  doc.text(ackLines, margin, y + 2);

  // ---- GUEST COPY SIGNATURES (compact, leaves bottom strip for tear-off Office Copy) ----
  const sigBaseY = y + 18;

  // Left: Guest Signature
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(margin + 4, sigBaseY, margin + 62, sigBaseY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Guest / Payer Signature', margin + 33, sigBaseY + 4.1, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Date: ${formatDate(isNaN(issueDate.getTime()) ? new Date() : issueDate)}`, margin + 33, sigBaseY + 7.5, { align: 'center' });

  // Right: Authorized Signatory (blank line for manual signature only)
  doc.line(pageW - margin - 62, sigBaseY, pageW - margin - 4, sigBaseY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Authorized Signatory', pageW - margin - 33, sigBaseY + 4.1, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${hotelSettings.hotel_name || 'Hotel'}`, pageW - margin - 33, sigBaseY + 7.5, { align: 'center' });

  // Guest Copy mini footer
  const guestFooterY = sigBaseY + 11.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `GUEST COPY  •  Computer-generated Money Receipt  •  ${hotelSettings.hotel_name || 'Hotel'}${
      hotelSettings.contact_info ? `  •  ${hotelSettings.contact_info}` : ''
    }`,
    pageW / 2,
    guestFooterY,
    { align: 'center' }
  );

  // ---- TEAR-OFF CUT LINE + COMPACT OFFICE COPY (FOR CASH / UPI ACCOUNTS) ----
  const slipHeight = 49;
  let cutY = Math.max(guestFooterY + 6, pageH - slipHeight - 16);
  if (cutY + slipHeight + 10 > pageH) {
    doc.addPage();
    drawPageFrame();
    cutY = 20;
  }

  // Dashed cut line spanning across full width
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.45);
  doc.setLineDashPattern([3, 2], 0);
  doc.line(margin - 3, cutY, pageW - margin + 3, cutY);
  doc.setLineDashPattern([], 0);

  // Small drawn scissor mark on left side of cut line
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.35);
  doc.circle(margin + 2.2, cutY - 1.3, 1.0);
  doc.circle(margin + 2.2, cutY + 1.3, 1.0);
  doc.line(margin + 3.1, cutY - 0.9, margin + 6.6, cutY + 1.1);
  doc.line(margin + 3.1, cutY + 0.9, margin + 6.6, cutY - 1.1);

  // Centered Cut Here pill
  const cutLabel = 'CUT HERE  —  OFFICE COPY (CASH / UPI ACCOUNTS SLIP)';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  const cutLabelW = doc.getTextWidth(cutLabel) + 6;
  doc.setFillColor(255, 255, 255);
  doc.rect((pageW - cutLabelW) / 2, cutY - 2.6, cutLabelW, 5.2, 'F');
  doc.setTextColor(71, 85, 105);
  doc.text(cutLabel, pageW / 2, cutY + 0.9, { align: 'center' });

  // Bottom Office Copy Box
  const slipY = cutY + 4.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, slipY, contentW, slipHeight, 1.5, 1.5, 'FD');

  // Office Copy Header Band
  doc.setFillColor(...theme.rgb);
  doc.rect(margin, slipY, contentW, 6.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(
    `OFFICE COPY  •  ${(hotelSettings.hotel_name || 'HOTEL').toUpperCase()}`,
    margin + 3.5,
    slipY + 4.6
  );
  doc.setFontSize(7.2);
  doc.text(
    `Receipt: ${receiptNo}  |  Date: ${formatDate(isNaN(issueDate.getTime()) ? new Date() : issueDate)}  |  ${mode === 'GST' ? 'GST' : 'NON-GST'}`,
    pageW - margin - 3.5,
    slipY + 4.6,
    { align: 'right' }
  );

  // Inner 2-column split inside Office Copy
  const slipMidX = margin + 101;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(slipMidX, slipY + 8.5, slipMidX, slipY + slipHeight - 9.5);

  // Left: Compact summary of Guest, Room, Dates, Amenities/Plan
  const slipLeftLines: Array<[string, string]> = [
    ['Guest', `${leadBooking.guest_name || '-'}${leadBooking.guest_phone ? `  (${leadBooking.guest_phone})` : ''}`],
    ['Rooms', `${totalRooms} Rm: ${roomNumbersList}  |  ID: ${leadBooking.booking_id || leadBooking.id}`],
    ['Dates', `${formatDate(leadBooking.check_in)} to ${formatDate(leadBooking.check_out)} (${nights}N)`],
    [
      'Plan',
      `${(leadBooking.plan || 'Only Room')}  •  ${activeGroup
        .map((b) => (b as any).ac_type || roomAcTypes[b.room_id] || 'Non-AC')
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .join('/')}`,
    ],
  ];
  let sly = slipY + 12.2;
  slipLeftLines.forEach(([lbl, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(`${lbl}:`, margin + 3.5, sly);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    const trimmed = doc.splitTextToSize(val, 80)[0] || val;
    doc.text(trimmed, margin + 16.5, sly);
    sly += 5.4;
  });

  // Right: Amount Summary + Cash / UPI / Card Accounting Checkboxes
  const sx = slipMidX + 3.5;
  const sRightEdge = pageW - margin - 3.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Grand Total:', sx, slipY + 12.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(fmtRs(summary.grandTotal, 0), sRightEdge, slipY + 12.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Prior Paid:', sx, slipY + 17.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text(fmtRs(summary.totalPaid, 0), sRightEdge, slipY + 17.2, { align: 'right' });

  // Highlighted Due / Settled line
  doc.setFillColor(summary.balanceDue > 0 ? 254 : 236, summary.balanceDue > 0 ? 242 : 253, summary.balanceDue > 0 ? 242 : 245);
  doc.setDrawColor(summary.balanceDue > 0 ? 220 : 4, summary.balanceDue > 0 ? 38 : 120, summary.balanceDue > 0 ? 38 : 87);
  doc.setLineWidth(0.35);
  doc.roundedRect(sx, slipY + 19.6, sRightEdge - sx, 6.2, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(summary.balanceDue > 0 ? 153 : 4, summary.balanceDue > 0 ? 27 : 120, summary.balanceDue > 0 ? 27 : 87);
  doc.text(summary.balanceDue > 0 ? 'DUE AMOUNT:' : 'STATUS:', sx + 2, slipY + 23.8);
  doc.text(
    summary.balanceDue > 0 ? fmtRs(summary.balanceDue, 0) : 'PAID IN FULL',
    sRightEdge - 2,
    slipY + 23.8,
    { align: 'right' }
  );

  // Payment Mode Accounting Checkboxes (Cash / UPI / Card)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(30, 41, 59);
  doc.text('Payment Mode:  [ ] Cash   [ ] UPI   [ ] Card / Bank', sx, slipY + 30.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Cash Rs._________   UPI Rs._________   Txn:___________', sx, slipY + 35.8);

  // Bottom bar inside Office Copy: Received By & Guest Sign
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(margin + 2.5, slipY + slipHeight - 8.5, pageW - margin - 2.5, slipY + slipHeight - 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.setTextColor(51, 65, 85);
  doc.text('Received By (Staff): _______________________', margin + 3.5, slipY + slipHeight - 3.2);
  doc.text('Time: ______________', pageW / 2 - 4, slipY + slipHeight - 3.2);
  doc.text('Guest Sign: ______________________', pageW - margin - 3.5, slipY + slipHeight - 3.2, { align: 'right' });

  // Download PDF
  const safeGuest = (leadBooking.guest_name || 'Guest').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  doc.save(`Money_Receipt_${safeGuest}_${receiptNo}.pdf`);
}
