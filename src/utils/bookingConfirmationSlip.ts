import jsPDF from 'jspdf';
import { PmsBooking, StayFolio } from '../components/types';
import {
  calculateNightsSafe,
  computeGroupFolioSummary,
  getFloorLabelFromRoomNumber,
} from './gst';
import {
  appendHotelPoliciesPageToPdf,
  buildHotelPoliciesWhatsAppText,
  ensurePolicyFontsLoaded,
  renderHotelPoliciesCanvas,
} from './hotelPolicies';

export interface SlipRoomSummaryRow {
  roomType: string;
  floor?: string;
  acType: string;
  count: number;
  nightlyRate: number;
  nights: number;
  lineTotal: number;
}

export interface BookingConfirmationSlipData {
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  bookingId: string;
  guestName: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  checkInFormatted: string;
  checkOutFormatted: string;
  checkInTime: string;
  departureTime: string;
  nights: number;
  adults: number;
  children: number;
  planLabel: string;
  rooms: SlipRoomSummaryRow[];
  extraTotal: number;
  totalAmount: number;
  advancePaid: number;
  checkInPaid?: number;
  isCheckInFullPayment?: boolean;
  balanceDue: number;
  theme?: string;
}

const SLIP_W = 1080;
const PAD = 56;
const CONTENT_W = SLIP_W - PAD * 2; // 968 px
const FONT = '"Plus Jakarta Sans", "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

// Cool White & Blue Hospitality Palette
const BLUE = {
  outerBg: '#eef6ff',
  cardBg: '#ffffff',
  headerStart: '#0b4a8b',
  headerEnd: '#1d6fd6',
  royal: '#1d4ed8',
  navy: '#0f2f57',
  skySoft: '#f0f7ff',
  skyTint: '#e0f0ff',
  skyBorder: '#bfdbfe',
  skyBorderStrong: '#93c5fd',
  skyText: '#0369a1',
  slateText: '#475569',
  divider: '#dbeafe',
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 0 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return out ? `${out.trim()}…` : '';
}

function formatRs(val: number): string {
  return `Rs. ${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

export function formatPhoneForWhatsAppLink(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

export function formatTime12Hour(raw?: string | null, fallback = '09:30 AM'): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return fallback;
  const ampmMatch = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    const h = Math.min(12, Math.max(1, parseInt(ampmMatch[1], 10)));
    const m = ampmMatch[2];
    return `${String(h).padStart(2, '0')}:${m} ${ampmMatch[3].toUpperCase()}`;
  }
  const h24Match = cleaned.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (h24Match) {
    const h24 = parseInt(h24Match[1], 10);
    const m = h24Match[2];
    if (h24 >= 0 && h24 <= 23) {
      const period = h24 >= 12 ? 'PM' : 'AM';
      const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
      return `${String(h12).padStart(2, '0')}:${m} ${period}`;
    }
  }
  return cleaned || fallback;
}

/**
 * Group rooms by Room Type + AC + Rate so the guest confirmation slip shows
 * room categories & counts ONLY (no room numbers locked before arrival).
 */
export function buildSlipDataFromBookings(params: {
  groupBookings: PmsBooking[];
  folio?: StayFolio;
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  theme?: string;
  formatDate: (d: string) => string;
}): BookingConfirmationSlipData {
  const { groupBookings, folio, hotelName, hotelAddress, hotelPhone, theme, formatDate } = params;
  const lead = groupBookings[0];
  const nights = calculateNightsSafe(lead.check_in, lead.check_out);
  const summary = computeGroupFolioSummary(groupBookings, folio, 'Normal');

  const bucketMap = new Map<string, SlipRoomSummaryRow>();
  groupBookings.forEach((b) => {
    const rType = String(b.room_type || 'Room').trim();
    const floor = getFloorLabelFromRoomNumber(b.room_number);
    const ac = String(b.ac_type || 'Non-AC').trim();
    const rate = Number(b.room_price) || 0;
    const rn = calculateNightsSafe(b.check_in, b.check_out);
    const key = `${rType}|${floor}|${ac}|${rate}|${rn}`;
    const existing = bucketMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.lineTotal += rate * rn;
    } else {
      bucketMap.set(key, {
        roomType: rType,
        floor,
        acType: ac,
        count: 1,
        nightlyRate: rate,
        nights: rn,
        lineTotal: rate * rn,
      });
    }
  });

  const adults = groupBookings.reduce((s, b) => s + (Number(b.adults) || 0), 0) || 1;
  const children = groupBookings.reduce((s, b) => s + (Number(b.children) || 0), 0);

  return {
    hotelName: hotelName || 'Golden Peacock',
    hotelAddress,
    hotelPhone,
    bookingId: lead.booking_id || String(lead.id),
    guestName: String(lead.guest_name || 'Guest').trim(),
    guestPhone: String(lead.guest_phone || '').trim(),
    checkIn: String(lead.check_in || '').split('T')[0],
    checkOut: String(lead.check_out || '').split('T')[0],
    checkInFormatted: formatDate(lead.check_in),
    checkOutFormatted: formatDate(lead.check_out),
    checkInTime: formatTime12Hour(lead.check_in_time, '10:30 AM'),
    departureTime: formatTime12Hour(lead.departure_time || lead.check_out_time, '09:30 AM'),
    nights,
    adults,
    children,
    planLabel: String(lead.plan || 'Only Room').trim(),
    rooms: Array.from(bucketMap.values()),
    extraTotal: Math.round(summary.extraSubtotal),
    totalAmount: Math.round(summary.grandTotal),
    advancePaid: Math.round(summary.advancePaid),
    checkInPaid: Math.round(summary.checkInPaid),
    isCheckInFullPayment: summary.isCheckInFullPayment,
    balanceDue: Math.round(summary.balanceDue),
    theme,
  };
}

export function buildBookingSlipWhatsAppText(data: BookingConfirmationSlipData): string {
  const totalRooms = data.rooms.reduce((s, r) => s + r.count, 0);
  const roomLines = data.rooms
    .map(
      (r) =>
        `• ${r.count} × ${r.roomType}${r.floor ? ` (${r.floor})` : ''} [${r.acType}] — ${formatRs(r.nightlyRate)}/n × ${r.nights}N = ${formatRs(r.lineTotal)}`
    )
    .join('\n');

  const checkInPaid = Math.round(Number(data.checkInPaid) || 0);
  const paymentLines: string[] = [];
  if (data.advancePaid > 0) {
    paymentLines.push(`Advance Paid: ${formatRs(data.advancePaid)}`);
  }
  if (checkInPaid > 0) {
    paymentLines.push(
      data.balanceDue <= 0
        ? `Check-In Full Payment: ${formatRs(checkInPaid)}`
        : `Check-In Payment Paid: ${formatRs(checkInPaid)}`
    );
  }
  if (paymentLines.length === 0) {
    paymentLines.push(`Advance Paid: ${formatRs(0)}`);
  }

  const lines = [
    `*${(data.hotelName || 'HOTEL').toUpperCase()}*`,
    `Booking Confirmation Slip`,
    `━━━━━━━━━━━━━━━━━━`,
    `Booking ID: *${data.bookingId}*`,
    `Guest: *${data.guestName}*`,
    data.guestPhone ? `Mobile: ${data.guestPhone}` : '',
    `Check-In: *${data.checkInFormatted}* (${formatTime12Hour(data.checkInTime, '10:30 AM')})`,
    `Check-Out: *${data.checkOutFormatted}* (${formatTime12Hour(data.departureTime, '09:30 AM')})`,
    `Stay: ${data.nights} Night${data.nights > 1 ? 's' : ''} • ${totalRooms} Room${totalRooms > 1 ? 's' : ''}`,
    `Guests: ${data.adults} Adult${data.adults > 1 ? 's' : ''}${data.children > 0 ? `, ${data.children} Child` : ''}`,
    `Plan: ${data.planLabel}`,
    ``,
    `*Room Summary*`,
    roomLines,
    data.extraTotal > 0 ? `• Extras / Package Add-ons: ${formatRs(data.extraTotal)}` : '',
    `━━━━━━━━━━━━━━━━━━`,
    `Total Amount: *${formatRs(data.totalAmount)}*`,
    ...paymentLines,
    data.balanceDue > 0
      ? `Balance Due on Check-In: *${formatRs(data.balanceDue)}*`
      : data.isCheckInFullPayment
      ? `Status: *CHECK-IN FULL PAYMENT (SETTLED)*`
      : `Status: *FULLY PAID*`,
    ``,
    `Thank you for choosing ${data.hotelName}! We look forward to hosting you.`,
    data.hotelPhone ? `Contact: ${data.hotelPhone}` : '',
    ``,
    buildHotelPoliciesWhatsAppText(),
  ].filter(Boolean);

  return lines.join('\n');
}

export function renderBookingSlipCanvas(data: BookingConfirmationSlipData): HTMLCanvasElement {
  const totalRooms = data.rooms.reduce((s, r) => s + r.count, 0);
  const roomRowsH = Math.max(1, data.rooms.length) * 68;
  const extraRowH = data.extraTotal > 0 ? 54 : 0;
  const checkInPaidVal = Math.round(Number(data.checkInPaid) || 0);
  const hasBothPayLines = data.advancePaid > 0 && checkInPaidVal > 0;
  const slipH = Math.max(1340, 1100 + roomRowsH + extraRowH + (hasBothPayLines ? 44 : 0));

  const canvas = document.createElement('canvas');
  canvas.width = SLIP_W;
  canvas.height = slipH;
  const ctx = canvas.getContext('2d')!;

  // Cool Ice-Blue Outer Mat
  const bgGrad = ctx.createLinearGradient(0, 0, 0, slipH);
  bgGrad.addColorStop(0, '#e6f2ff');
  bgGrad.addColorStop(1, '#f4f9ff');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, SLIP_W, slipH);

  // Main Crisp White Card
  const cardX = 28;
  const cardY = 28;
  const cardW = SLIP_W - 56;
  const cardH = slipH - 56;

  // Soft blue drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(29, 78, 216, 0.12)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = BLUE.cardBg;
  ctx.fill();
  ctx.restore();

  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = BLUE.skyBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Clip Cool Ocean-Blue Gradient Header
  ctx.save();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.clip();

  const headerH = 264;
  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, BLUE.headerStart);
  headerGrad.addColorStop(1, BLUE.headerEnd);
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Subtle decorative translucent light-blue arcs in header
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.arc(cardX + cardW - 40, cardY + 30, 170, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cardX + 60, cardY + headerH + 20, 150, 0, Math.PI * 2);
  ctx.fill();

  // Crisp bright sky-blue bottom ribbon
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(cardX, cardY + headerH - 6, cardW, 6);
  ctx.restore();

  // Crisp White Confirmed Pill inside Header
  const badgeW = 310;
  const badgeH = 44;
  drawRoundRect(ctx, SLIP_W / 2 - badgeW / 2, cardY + 34, badgeW, badgeH, 999);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 18px ${FONT}`;
  ctx.fillText('✓   BOOKING CONFIRMED', SLIP_W / 2, cardY + 34 + badgeH / 2 + 1);

  // Hotel Name
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(truncateText(ctx, (data.hotelName || 'HOTEL').toUpperCase(), CONTENT_W - 40), SLIP_W / 2, cardY + 128);

  // Hotel Address / Phone
  if (data.hotelAddress) {
    ctx.fillStyle = 'rgba(240, 249, 255, 0.9)';
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(truncateText(ctx, data.hotelAddress, CONTENT_W - 60), SLIP_W / 2, cardY + 180);
  }
  if (data.hotelPhone) {
    ctx.fillStyle = '#e0f2fe';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`Helpline: ${data.hotelPhone}`, SLIP_W / 2, cardY + 220);
  }

  let y = cardY + headerH + 38;

  // Guest & Booking ID Card (crisp white + sky-blue border + blue left accent)
  drawRoundRect(ctx, PAD, y, CONTENT_W, 130, 20);
  ctx.fillStyle = BLUE.skySoft;
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  drawRoundRect(ctx, PAD, y, CONTENT_W, 130, 20);
  ctx.clip();
  ctx.fillStyle = BLUE.royal;
  ctx.fillRect(PAD, y, 8, 130);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = BLUE.skyText;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText('GUEST NAME', PAD + 32, y + 22);
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(truncateText(ctx, data.guestName, 560), PAD + 32, y + 47);
  ctx.fillStyle = BLUE.slateText;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText(data.guestPhone || '—', PAD + 32, y + 91);

  // Right: Booking ID
  ctx.textAlign = 'right';
  ctx.fillStyle = BLUE.skyText;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText('BOOKING ID', PAD + CONTENT_W - 30, y + 22);
  ctx.fillStyle = BLUE.royal;
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText(truncateText(ctx, data.bookingId, 320), PAD + CONTENT_W - 30, y + 47);
  ctx.fillStyle = BLUE.navy;
  ctx.font = `700 18px ${FONT}`;
  ctx.fillText(
    `${totalRooms} ${totalRooms === 1 ? 'Room' : 'Rooms'}  •  ${data.adults}A${data.children > 0 ? ` ${data.children}C` : ''}`,
    PAD + CONTENT_W - 30,
    y + 91
  );

  y += 158;

  // Check-In / Nights / Check-Out Cards (cool white & blue)
  const boxW = (CONTENT_W - 180) / 2;
  const dateCardH = 132;

  // Check-In
  const displayCheckInTime = formatTime12Hour(data.checkInTime, '10:30 AM');
  const displayCheckOutTime = formatTime12Hour(data.departureTime, '09:30 AM');

  drawRoundRect(ctx, PAD, y, boxW, dateCardH, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorderStrong;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = BLUE.royal;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText('CHECK-IN', PAD + 26, y + 18);
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(data.checkInFormatted, PAD + 26, y + 44);
  drawRoundRect(ctx, PAD + 26, y + 88, 134, 28, 8);
  ctx.fillStyle = BLUE.skyTint;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = BLUE.royal;
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText(displayCheckInTime, PAD + 26 + 67, y + 102);

  // Center Nights Pill (Royal Blue)
  const midX = PAD + boxW + 90;
  drawRoundRect(ctx, midX - 68, y + 36, 136, 60, 999);
  ctx.fillStyle = BLUE.royal;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText(`${data.nights} ${data.nights === 1 ? 'NIGHT' : 'NIGHTS'}`, midX, y + 66);

  // Check-Out
  const coX = PAD + boxW + 180;
  drawRoundRect(ctx, coX, y, boxW, dateCardH, 18);
  ctx.fillStyle = BLUE.skySoft;
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorderStrong;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = BLUE.royal;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText('CHECK-OUT', coX + 26, y + 18);
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(data.checkOutFormatted, coX + 26, y + 44);
  drawRoundRect(ctx, coX + 26, y + 88, 134, 28, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = BLUE.royal;
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText(displayCheckOutTime, coX + 26 + 67, y + 102);

  y += dateCardH + 26;

  // Plan Strip
  drawRoundRect(ctx, PAD, y, CONTENT_W, 56, 14);
  ctx.fillStyle = BLUE.skyTint;
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText(`MEAL PLAN / PACKAGE:  ${truncateText(ctx, data.planLabel.toUpperCase(), CONTENT_W - 280)}`, PAD + 26, y + 28);

  y += 82;

  // Room Category Summary Table (NO room numbers — preserves reception flexibility!)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText('ROOM SUMMARY (ROOM NUMBERS ASSIGNED AT CHECK-IN)', PAD, y);
  y += 34;

  const tableH = 50 + roomRowsH + extraRowH;
  drawRoundRect(ctx, PAD, y, CONTENT_W, tableH, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  drawRoundRect(ctx, PAD, y, CONTENT_W, tableH, 16);
  ctx.clip();
  ctx.fillStyle = BLUE.royal;
  ctx.fillRect(PAD, y, CONTENT_W, 50);
  ctx.restore();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('ROOM TYPE & AMENITIES', PAD + 24, y + 25);
  ctx.textAlign = 'center';
  ctx.fillText('QTY', PAD + 620, y + 25);
  ctx.fillText('RATE / NIGHT', PAD + 745, y + 25);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', PAD + CONTENT_W - 24, y + 25);

  let ry = y + 50;
  data.rooms.forEach((rm, idx) => {
    if (idx % 2 === 1) {
      ctx.fillStyle = BLUE.skySoft;
      ctx.fillRect(PAD + 1, ry, CONTENT_W - 2, 68);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = BLUE.navy;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(truncateText(ctx, rm.roomType, 520), PAD + 24, ry + 26);
    ctx.fillStyle = BLUE.slateText;
    ctx.font = `600 16px ${FONT}`;
    const metaParts = [
      rm.floor ? rm.floor : '',
      rm.acType,
      `${rm.nights} ${rm.nights === 1 ? 'Night' : 'Nights'}`,
    ].filter(Boolean);
    ctx.fillText(metaParts.join('  •  '), PAD + 24, ry + 50);

    ctx.textAlign = 'center';
    ctx.fillStyle = BLUE.royal;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(String(rm.count), PAD + 620, ry + 34);

    ctx.fillStyle = BLUE.slateText;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(formatRs(rm.nightlyRate), PAD + 745, ry + 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = BLUE.navy;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText(formatRs(rm.lineTotal), PAD + CONTENT_W - 24, ry + 34);

    ry += 68;
  });

  if (data.extraTotal > 0) {
    ctx.strokeStyle = BLUE.divider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, ry);
    ctx.lineTo(PAD + CONTENT_W, ry);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = BLUE.navy;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Extra / Food Package Add-ons', PAD + 24, ry + 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = BLUE.navy;
    ctx.font = `800 21px ${FONT}`;
    ctx.fillText(formatRs(data.extraTotal), PAD + CONTENT_W - 24, ry + 27);
  }

  y += tableH + 34;

  // Payment Summary Box (Cool Ice-Blue Card)
  const payLineCount =
    data.advancePaid > 0 && checkInPaidVal > 0 ? 2 : 1;
  const payH = 152 + payLineCount * 44;
  drawRoundRect(ctx, PAD, y, CONTENT_W, payH, 20);
  ctx.fillStyle = BLUE.skySoft;
  ctx.fill();
  ctx.strokeStyle = BLUE.skyBorderStrong;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = BLUE.slateText;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText('Total Booking Amount', PAD + 30, y + 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = BLUE.navy;
  ctx.font = `800 28px ${FONT}`;
  ctx.fillText(formatRs(data.totalAmount), PAD + CONTENT_W - 30, y + 40);

  let py = y + 84;
  if (data.advancePaid > 0 || checkInPaidVal === 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = BLUE.skyText;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Advance Paid', PAD + 30, py);
    ctx.textAlign = 'right';
    ctx.fillStyle = BLUE.skyText;
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(`- ${formatRs(data.advancePaid)}`, PAD + CONTENT_W - 30, py);
    py += 44;
  }
  if (checkInPaidVal > 0) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#047857';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(data.balanceDue <= 0 ? 'Check-In Full Payment' : 'Check-In Payment', PAD + 30, py);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#047857';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(`- ${formatRs(checkInPaidVal)}`, PAD + CONTENT_W - 30, py);
    py += 44;
  }

  // Highlighted Due Bar
  const dueY = py - 8;
  drawRoundRect(ctx, PAD + 20, dueY, CONTENT_W - 40, 58, 14);
  if (data.balanceDue > 0) {
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = BLUE.royal;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = BLUE.royal;
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('BALANCE DUE ON CHECK-IN', PAD + 44, dueY + 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = BLUE.navy;
    ctx.font = `800 29px ${FONT}`;
    ctx.fillText(formatRs(data.balanceDue), PAD + CONTENT_W - 44, dueY + 29);
  } else {
    ctx.fillStyle = BLUE.royal;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 23px ${FONT}`;
    ctx.fillText(
      data.isCheckInFullPayment
        ? 'CHECK-IN FULL PAYMENT — SETTLED'
        : 'FULLY PAID — NO BALANCE DUE',
      SLIP_W / 2,
      dueY + 29
    );
  }

  // Footer Hospitality Note (no auto-signature, no UPI QR)
  const footerY = cardY + cardH - 110;
  ctx.strokeStyle = BLUE.divider;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, footerY);
  ctx.lineTo(PAD + CONTENT_W, footerY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = BLUE.navy;
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText(`Thank you for choosing ${data.hotelName}! We look forward to hosting you.`, SLIP_W / 2, footerY + 24);
  ctx.fillStyle = BLUE.skyText;
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText('Please carry a valid government photo ID during check-in.', SLIP_W / 2, footerY + 58);

  return canvas;
}

function safeFileSlug(data: BookingConfirmationSlipData): string {
  const g = data.guestName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Guest';
  const id = data.bookingId.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Booking';
  return `Booking_Slip_${g}_${id}`;
}

export async function downloadBookingSlipPng(data: BookingConfirmationSlipData): Promise<string> {
  const canvas = renderBookingSlipCanvas(data);
  const url = canvas.toDataURL('image/png', 1.0);
  const filename = `${safeFileSlug(data)}.png`;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

export async function downloadBookingSlipPdf(data: BookingConfirmationSlipData): Promise<string> {
  await ensurePolicyFontsLoaded();
  const canvas = renderBookingSlipCanvas(data);
  const ratio = canvas.height / canvas.width;
  const pdfW = 148;
  const pdfH = Math.round(pdfW * ratio);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [pdfW, pdfH] });
  doc.addImage(canvas.toDataURL('image/png', 0.96), 'PNG', 0, 0, pdfW, pdfH, undefined, 'FAST');
  appendHotelPoliciesPageToPdf(doc, data.hotelName, data.hotelPhone);
  const filename = `${safeFileSlug(data)}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * One-tap WhatsApp share: uses Web Share API with Slip PNG + A4 cool white Hotel Policies PNG on mobile,
 * otherwise downloads both images and opens the guest's WhatsApp chat directly.
 */
export async function shareBookingSlipOnWhatsApp(
  data: BookingConfirmationSlipData
): Promise<'shared' | 'downloaded_and_opened'> {
  await ensurePolicyFontsLoaded();
  const slipCanvas = renderBookingSlipCanvas(data);
  const policiesCanvas = renderHotelPoliciesCanvas(data.hotelName, data.hotelPhone);
  const summaryText = buildBookingSlipWhatsAppText(data);
  const waNum = formatPhoneForWhatsAppLink(data.guestPhone);

  const [slipBlob, policiesBlob] = await Promise.all([
    new Promise<Blob | null>((resolve) => slipCanvas.toBlob((b) => resolve(b), 'image/png', 1.0)),
    new Promise<Blob | null>((resolve) => policiesCanvas.toBlob((b) => resolve(b), 'image/png', 1.0)),
  ]);

  const slipFile = slipBlob
    ? new File([slipBlob], `${safeFileSlug(data)}.png`, { type: 'image/png' })
    : null;
  const policiesFile = policiesBlob
    ? new File([policiesBlob], `Hotel_Policies_${data.bookingId || 'Rules'}.png`, { type: 'image/png' })
    : null;
  const filesToShare = [slipFile, policiesFile].filter((f): f is File => Boolean(f));

  const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
  if (filesToShare.length > 0 && nav.share && (!nav.canShare || nav.canShare({ files: filesToShare }))) {
    try {
      await nav.share({
        files: filesToShare,
        title: `Booking Confirmation & Policies - ${data.hotelName}`,
        text: summaryText,
      });
      return 'shared';
    } catch (err: any) {
      if (err?.name === 'AbortError') return 'shared';
    }
  }

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const dl = document.createElement('a');
    dl.href = url;
    dl.download = filename;
    document.body.appendChild(dl);
    dl.click();
    document.body.removeChild(dl);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (slipBlob) {
    triggerDownload(slipBlob, `${safeFileSlug(data)}.png`);
  }
  if (policiesBlob) {
    setTimeout(() => {
      triggerDownload(policiesBlob, `Hotel_Policies_${data.bookingId || 'Rules'}.png`);
    }, 250);
  }

  const waUrl = waNum
    ? `https://wa.me/${waNum}?text=${encodeURIComponent(summaryText)}`
    : `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
  const a = document.createElement('a');
  a.href = waUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return 'downloaded_and_opened';
}
