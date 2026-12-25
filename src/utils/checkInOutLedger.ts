import jsPDF from 'jspdf';
import { FolioLedgerMap, PmsBooking, PmsRoom } from '../components/types';
import { calculateNightsSafe, computeGroupFolioSummary } from './gst';
import { formatShortDM } from './gridPdf';

export type LedgerKind = 'checkin' | 'checkout';

export interface LedgerRoomDetail {
  id: number;
  roomId: number;
  roomNumber: string;
  roomType: string;
  acType: string;
  geyserType: string;
  nightlyRate: number;
}

export interface LedgerBookingEntry {
  key: string;
  bookingId: string;
  leadBooking: PmsBooking;
  guestName: string;
  phone: string;
  planLabel: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  timeLabel: string;
  rooms: LedgerRoomDetail[];
  roomNumbersText: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
}

export interface DailyLedgerData {
  kind: LedgerKind;
  date: string;
  formattedDate: string;
  weekday: string;
  entries: LedgerBookingEntry[];
  totalRooms: number;
  totalBookings: number;
  totalAdults: number;
  totalChildren: number;
  totalDue: number;
  totalAmount: number;
}

export interface LedgerMeta {
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
}

function formatFullDate(iso: string): { formattedDate: string; weekday: string } {
  const d = new Date(`${iso.split('T')[0]}T00:00:00`);
  if (isNaN(d.getTime())) return { formattedDate: iso, weekday: '' };
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = String(d.getDate()).padStart(2, '0');
  return {
    formattedDate: `${day} ${months[d.getMonth()]} ${d.getFullYear()}`,
    weekday: weekdays[d.getDay()],
  };
}

function normalizeDate(d?: string): string {
  return String(d || '').split('T')[0];
}

export function buildCheckInOutLedger(
  kind: LedgerKind,
  dateIso: string,
  rooms: PmsRoom[],
  bookings: PmsBooking[],
  folioLedger: FolioLedgerMap
): DailyLedgerData {
  const target = normalizeDate(dateIso);
  const roomById = new Map<number, PmsRoom>();
  rooms.forEach((r) => roomById.set(r.id, r));

  const matching = bookings.filter((b) => {
    if (b.status !== 'confirmed') return false;
    const d = kind === 'checkin' ? normalizeDate(b.check_in) : normalizeDate(b.check_out);
    return d === target;
  });

  const grouped = new Map<string, PmsBooking[]>();
  matching.forEach((b) => {
    const key = b.booking_id || String(b.id);
    const list = grouped.get(key) || [];
    list.push(b);
    grouped.set(key, list);
  });

  const entries: LedgerBookingEntry[] = [];
  grouped.forEach((groupRows, key) => {
    const sortedRooms = [...groupRows].sort((a, b) =>
      String(a.room_number || '').localeCompare(String(b.room_number || ''), undefined, { numeric: true })
    );
    const lead = sortedRooms[0];
    const folio = folioLedger[key];
    const summary = computeGroupFolioSummary(sortedRooms, folio, 'Normal');
    const nights = calculateNightsSafe(lead.check_in, lead.check_out);

    const roomDetails: LedgerRoomDetail[] = sortedRooms.map((b) => {
      const rm = roomById.get(b.room_id);
      return {
        id: b.id,
        roomId: b.room_id,
        roomNumber: String(b.room_number || rm?.room_number || '—'),
        roomType: String(b.room_type || rm?.type || 'Room'),
        acType: b.ac_type || rm?.ac_type || 'Non-AC',
        geyserType: b.geyser_type || rm?.geyser_type || 'Non Geyser',
        nightlyRate: Number(b.room_price) || Number(rm?.price) || 0,
      };
    });

    const totalAdults = sortedRooms.reduce((s, b) => s + (Number(b.adults) || 0), 0);
    const totalChildren = sortedRooms.reduce((s, b) => s + (Number(b.children) || 0), 0);

    entries.push({
      key,
      bookingId: lead.booking_id || String(lead.id),
      leadBooking: lead,
      guestName: String(lead.guest_name || 'Guest').trim(),
      phone: String(lead.guest_phone || '').trim(),
      planLabel: String(lead.plan || 'Only Room').trim(),
      checkIn: normalizeDate(lead.check_in),
      checkOut: normalizeDate(lead.check_out),
      nights,
      adults: totalAdults || 1,
      children: totalChildren,
      timeLabel:
        kind === 'checkin'
          ? lead.check_in_time || '10:30 AM'
          : lead.departure_time || lead.check_out_time || '09:30 AM',
      rooms: roomDetails,
      roomNumbersText: roomDetails.map((r) => r.roomNumber).join(', '),
      totalAmount: summary.grandTotal,
      paidAmount: summary.totalPaid,
      balanceDue: summary.balanceDue,
    });
  });

  entries.sort((a, b) =>
    (a.rooms[0]?.roomNumber || '').localeCompare(b.rooms[0]?.roomNumber || '', undefined, { numeric: true })
  );

  const { formattedDate, weekday } = formatFullDate(target);
  return {
    kind,
    date: target,
    formattedDate,
    weekday,
    entries,
    totalRooms: entries.reduce((s, e) => s + e.rooms.length, 0),
    totalBookings: entries.length,
    totalAdults: entries.reduce((s, e) => s + e.adults, 0),
    totalChildren: entries.reduce((s, e) => s + e.children, 0),
    totalDue: entries.reduce((s, e) => s + e.balanceDue, 0),
    totalAmount: entries.reduce((s, e) => s + e.totalAmount, 0),
  };
}

// ==========================================
// COMPACT STANDARD A4 PORTRAIT TABLE RENDERER
// (1654 x 2339 px — fits ~30 rows cleanly on 1 A4 page!)
// ==========================================

const A4_W = 1654;
const A4_H = 2339;
const MARGIN = 64;
const CONTENT_W = A4_W - MARGIN * 2; // 1526 px
const FONT_FAMILY = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
const ROWS_PER_PAGE = 30;

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 0 && ctx.measureText(`${out}…`).width > maxW) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}…`;
}

function paginateRows(entries: LedgerBookingEntry[]): LedgerBookingEntry[][] {
  if (entries.length === 0) return [[]];
  const pages: LedgerBookingEntry[][] = [];
  for (let i = 0; i < entries.length; i += ROWS_PER_PAGE) {
    pages.push(entries.slice(i, i + ROWS_PER_PAGE));
  }
  return pages;
}

function renderLedgerPageCanvas(
  ledger: DailyLedgerData,
  pageEntries: LedgerBookingEntry[],
  startIndex: number,
  pageNum: number,
  totalPages: number,
  meta: LedgerMeta
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  const isCheckIn = ledger.kind === 'checkin';
  const accent = isCheckIn
    ? { primary: '#be185d', soft: '#fdf2f8', border: '#f9a8d4', title: "CHECK-IN LIST" }
    : { primary: '#c2410c', soft: '#fff7ed', border: '#fdba74', title: "CHECK-OUT LIST" };

  // White A4 background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Subtle clean border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, A4_W - 56, A4_H - 56);

  // Compact Top Accent Bar
  ctx.fillStyle = accent.primary;
  ctx.fillRect(28, 28, A4_W - 56, 10);

  // Compact Header (single neat row)
  let y = 72;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 34px ${FONT_FAMILY}`;
  ctx.fillText(truncateText(ctx, (meta.hotelName || 'HOTEL').toUpperCase(), 960), MARGIN, y);

  ctx.fillStyle = accent.primary;
  ctx.font = `800 26px ${FONT_FAMILY}`;
  ctx.fillText(accent.title, MARGIN, y + 44);

  // Date on right
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 28px ${FONT_FAMILY}`;
  ctx.fillText(ledger.formattedDate, A4_W - MARGIN, y + 2);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 21px ${FONT_FAMILY}`;
  ctx.fillText(
    `${ledger.weekday}${totalPages > 1 ? `  •  Page ${pageNum}/${totalPages}` : ''}`,
    A4_W - MARGIN,
    y + 40
  );

  y += 96;

  // Compact single-line summary bar
  ctx.fillStyle = accent.soft;
  ctx.fillRect(MARGIN, y, CONTENT_W, 54);
  ctx.strokeStyle = accent.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(MARGIN, y, CONTENT_W, 54);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = `700 22px ${FONT_FAMILY}`;
  ctx.fillText(
    `Total Rooms: ${ledger.totalRooms}     •     Bookings: ${ledger.totalBookings}`,
    MARGIN + 22,
    y + 27
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = ledger.totalDue > 0 ? '#b91c1c' : '#047857';
  ctx.font = `800 23px ${FONT_FAMILY}`;
  ctx.fillText(
    `Total Due: ₹${Math.round(ledger.totalDue).toLocaleString('en-IN')}`,
    A4_W - MARGIN - 22,
    y + 27
  );

  y += 74;

  // Column definitions (total = 1526px)
  const cols = [
    { key: 'idx', label: '#', x: MARGIN, w: 64, align: 'center' as const },
    { key: 'rooms', label: 'ROOM NO.', x: MARGIN + 64, w: 230, align: 'left' as const },
    { key: 'guest', label: 'GUEST NAME', x: MARGIN + 294, w: 362, align: 'left' as const },
    { key: 'phone', label: 'MOBILE NO.', x: MARGIN + 656, w: 276, align: 'center' as const },
    { key: 'dates', label: 'BOOKING DATES', x: MARGIN + 932, w: 344, align: 'center' as const },
    { key: 'due', label: 'DUE AMOUNT', x: MARGIN + 1276, w: 250, align: 'right' as const },
  ];

  // Table Header
  const headH = 56;
  ctx.fillStyle = accent.primary;
  ctx.fillRect(MARGIN, y, CONTENT_W, headH);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  cols.forEach((col) => {
    ctx.textAlign = col.align;
    const tx =
      col.align === 'center' ? col.x + col.w / 2 : col.align === 'right' ? col.x + col.w - 18 : col.x + 18;
    ctx.fillText(col.label, tx, y + headH / 2);
  });

  y += headH;

  if (pageEntries.length === 0) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(MARGIN, y, CONTENT_W, 180);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN, y, CONTENT_W, 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#64748b';
    ctx.font = `700 26px ${FONT_FAMILY}`;
    ctx.fillText(
      isCheckIn ? 'No check-ins on this date.' : 'No check-outs on this date.',
      A4_W / 2,
      y + 90
    );
  } else {
    const rowH = 62;
    pageEntries.forEach((entry, idx) => {
      const serial = startIndex + idx + 1;
      const isAlt = idx % 2 === 1;

      ctx.fillStyle = isAlt ? '#f8fafc' : '#ffffff';
      ctx.fillRect(MARGIN, y, CONTENT_W, rowH);

      // Horizontal border
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y + rowH);
      ctx.lineTo(MARGIN + CONTENT_W, y + rowH);
      ctx.stroke();

      // Subtle vertical borders
      cols.forEach((col, cIdx) => {
        if (cIdx > 0) {
          ctx.beginPath();
          ctx.moveTo(col.x, y);
          ctx.lineTo(col.x, y + rowH);
          ctx.stroke();
        }
      });

      ctx.textBaseline = 'middle';
      const cy = y + rowH / 2;

      // #
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = `700 22px ${FONT_FAMILY}`;
      ctx.fillText(String(serial), cols[0].x + cols[0].w / 2, cy);

      // Rooms
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 23px ${FONT_FAMILY}`;
      ctx.fillText(truncateText(ctx, entry.roomNumbersText, cols[1].w - 30), cols[1].x + 18, cy);

      // Guest Name
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 22px ${FONT_FAMILY}`;
      ctx.fillText(truncateText(ctx, entry.guestName, cols[2].w - 28), cols[2].x + 16, cy);

      // Mobile Number
      ctx.textAlign = 'center';
      ctx.fillStyle = entry.phone ? '#334155' : '#94a3b8';
      ctx.font = `700 21px ${FONT_FAMILY}`;
      ctx.fillText(truncateText(ctx, entry.phone || '—', cols[3].w - 20), cols[3].x + cols[3].w / 2, cy);

      // Dates
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1e293b';
      ctx.font = `700 21px ${FONT_FAMILY}`;
      const dateStr = `${formatShortDM(entry.checkIn)} – ${formatShortDM(entry.checkOut)} (${entry.nights}N)`;
      ctx.fillText(dateStr, cols[4].x + cols[4].w / 2, cy);

      // Due Amount
      ctx.textAlign = 'right';
      if (entry.balanceDue > 0) {
        ctx.fillStyle = '#b91c1c';
        ctx.font = `900 23px ${FONT_FAMILY}`;
        ctx.fillText(`₹${Math.round(entry.balanceDue).toLocaleString('en-IN')}`, cols[5].x + cols[5].w - 16, cy);
      } else {
        ctx.fillStyle = '#047857';
        ctx.font = `800 21px ${FONT_FAMILY}`;
        ctx.fillText('PAID', cols[5].x + cols[5].w - 16, cy);
      }

      y += rowH;
    });

    // Outer table border
    const tableH = headH + pageEntries.length * rowH;
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(MARGIN, y - tableH, CONTENT_W, tableH);

    // Compact Totals Row on last page
    if (pageNum === totalPages) {
      const totH = 62;
      ctx.fillStyle = accent.soft;
      ctx.fillRect(MARGIN, y, CONTENT_W, totH);
      ctx.strokeStyle = accent.primary;
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN, y, CONTENT_W, totH);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 22px ${FONT_FAMILY}`;
      ctx.fillText(
        `TOTAL: ${ledger.totalRooms} Room${ledger.totalRooms === 1 ? '' : 's'}  •  ${ledger.totalBookings} Booking${ledger.totalBookings === 1 ? '' : 's'}`,
        MARGIN + 18,
        y + totH / 2
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = ledger.totalDue > 0 ? '#b91c1c' : '#047857';
      ctx.font = `900 25px ${FONT_FAMILY}`;
      ctx.fillText(
        `₹${Math.round(ledger.totalDue).toLocaleString('en-IN')}`,
        MARGIN + CONTENT_W - 18,
        y + totH / 2
      );
    }
  }

  // Footer
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN, A4_H - 80);
  ctx.lineTo(A4_W - MARGIN, A4_H - 80);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = `600 18px ${FONT_FAMILY}`;
  ctx.fillText(
    `${meta.hotelName || 'Hotel'}  •  ${isCheckIn ? 'Check-In List' : 'Check-Out List'} (${ledger.formattedDate})`,
    MARGIN,
    A4_H - 54
  );

  ctx.textAlign = 'right';
  const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  ctx.fillText(`Page ${pageNum} of ${totalPages}  •  ${nowStr}`, A4_W - MARGIN, A4_H - 54);

  return canvas;
}

export async function downloadCheckInOutPhotos(ledger: DailyLedgerData, meta: LedgerMeta): Promise<string[]> {
  const pages = paginateRows(ledger.entries);
  const savedFiles: string[] = [];
  const label = ledger.kind === 'checkin' ? 'CheckIns' : 'CheckOuts';

  let runningIndex = 0;
  for (let i = 0; i < pages.length; i++) {
    const canvas = renderLedgerPageCanvas(ledger, pages[i], runningIndex, i + 1, pages.length, meta);
    runningIndex += pages[i].length;
    const dataUrl = canvas.toDataURL('image/png', 1.0);
    const filename =
      pages.length === 1
        ? `Todays_${label}_${ledger.date}.png`
        : `Todays_${label}_${ledger.date}_Page_${i + 1}.png`;

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    savedFiles.push(filename);

    if (i < pages.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return savedFiles;
}

export async function downloadCheckInOutPdf(ledger: DailyLedgerData, meta: LedgerMeta): Promise<string> {
  const pages = paginateRows(ledger.entries);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const label = ledger.kind === 'checkin' ? 'CheckIns' : 'CheckOuts';

  let runningIndex = 0;
  for (let i = 0; i < pages.length; i++) {
    if (i > 0) doc.addPage();
    const canvas = renderLedgerPageCanvas(ledger, pages[i], runningIndex, i + 1, pages.length, meta);
    runningIndex += pages[i].length;
    const dataUrl = canvas.toDataURL('image/png', 0.96);
    doc.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  }

  const filename = `Todays_${label}_${ledger.date}.pdf`;
  doc.save(filename);
  return filename;
}

// ==========================================
// COMBINED SINGLE-PAGE A4 CHECK-IN + CHECK-OUT
// (Both sections fit together on 1 A4 Portrait page!)
// ==========================================

function renderCombinedLedgerPageCanvas(
  checkInLedger: DailyLedgerData,
  checkOutLedger: DailyLedgerData,
  inSlice: LedgerBookingEntry[],
  outSlice: LedgerBookingEntry[],
  inStartIdx: number,
  outStartIdx: number,
  showInHeader: boolean,
  showOutHeader: boolean,
  showInTotals: boolean,
  showOutTotals: boolean,
  pageNum: number,
  totalPages: number,
  meta: LedgerMeta,
  rowH: number,
  headH: number,
  sectionGap: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  // White A4 background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Clean outer border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, A4_W - 56, A4_H - 56);

  // Split top accent bar (Pink Check-In | Orange Check-Out)
  const halfInner = (A4_W - 56) / 2;
  ctx.fillStyle = '#be185d';
  ctx.fillRect(28, 28, halfInner, 10);
  ctx.fillStyle = '#c2410c';
  ctx.fillRect(28 + halfInner, 28, halfInner, 10);

  // Compact Header
  let y = 62;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 32px ${FONT_FAMILY}`;
  ctx.fillText(truncateText(ctx, (meta.hotelName || 'HOTEL').toUpperCase(), 960), MARGIN, y);

  ctx.fillStyle = '#334155';
  ctx.font = `800 22px ${FONT_FAMILY}`;
  ctx.fillText('CHECK-IN & CHECK-OUT LIST', MARGIN, y + 40);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 26px ${FONT_FAMILY}`;
  ctx.fillText(checkInLedger.formattedDate, A4_W - MARGIN, y + 2);
  ctx.fillStyle = '#64748b';
  ctx.font = `600 19px ${FONT_FAMILY}`;
  ctx.fillText(
    `${checkInLedger.weekday}${totalPages > 1 ? `  •  Page ${pageNum}/${totalPages}` : ''}`,
    A4_W - MARGIN,
    y + 36
  );

  y += 82;

  // Unified summary bar showing both counts & due amounts
  const sumH = 54;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(MARGIN, y, CONTENT_W, sumH);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(MARGIN, y, CONTENT_W, sumH);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 20px ${FONT_FAMILY}`;

  ctx.fillStyle = '#be185d';
  const inText = `IN: ${checkInLedger.totalBookings} (${checkInLedger.totalRooms} Rm)`;
  ctx.fillText(inText, MARGIN + 20, y + sumH / 2);

  const inW = ctx.measureText(inText).width;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('   |   ', MARGIN + 20 + inW, y + sumH / 2);
  const sepW = ctx.measureText('   |   ').width;

  ctx.fillStyle = '#c2410c';
  ctx.fillText(
    `OUT: ${checkOutLedger.totalBookings} (${checkOutLedger.totalRooms} Rm)`,
    MARGIN + 20 + inW + sepW,
    y + sumH / 2
  );

  ctx.textAlign = 'right';
  const combinedDue = checkInLedger.totalDue + checkOutLedger.totalDue;
  ctx.fillStyle = combinedDue > 0 ? '#b91c1c' : '#047857';
  ctx.font = `800 21px ${FONT_FAMILY}`;
  ctx.fillText(
    `Total Due: ₹${Math.round(combinedDue).toLocaleString('en-IN')}`,
    A4_W - MARGIN - 20,
    y + sumH / 2
  );

  y += sumH + 22;

  // Same compact column layout with Mobile No. after Guest Name (total = 1526px)
  const cols = [
    { key: 'idx', label: '#', x: MARGIN, w: 64, align: 'center' as const },
    { key: 'rooms', label: 'ROOM NO.', x: MARGIN + 64, w: 230, align: 'left' as const },
    { key: 'guest', label: 'GUEST NAME', x: MARGIN + 294, w: 362, align: 'left' as const },
    { key: 'phone', label: 'MOBILE NO.', x: MARGIN + 656, w: 276, align: 'center' as const },
    { key: 'dates', label: 'BOOKING DATES', x: MARGIN + 932, w: 344, align: 'center' as const },
    { key: 'due', label: 'DUE AMOUNT', x: MARGIN + 1276, w: 250, align: 'right' as const },
  ];

  const isTight = rowH <= 44;
  const isUltraTight = rowH <= 36;
  const headFontPx = isUltraTight ? 16 : isTight ? 18 : 20;
  const bodyFontPx = isUltraTight ? 16 : isTight ? 18 : 20;
  const bannerH = isUltraTight ? 36 : isTight ? 40 : 44;
  const totH = isUltraTight ? 38 : isTight ? 42 : 48;

  const drawSection = (
    title: string,
    emptyLabel: string,
    ledger: DailyLedgerData,
    slice: LedgerBookingEntry[],
    startIdx: number,
    showHeader: boolean,
    showTotals: boolean,
    accent: { primary: string; soft: string; border: string }
  ) => {
    if (!showHeader && slice.length === 0) return;

    const sectionTop = y;

    if (showHeader) {
      // Colored section title strip
      ctx.fillStyle = accent.soft;
      ctx.fillRect(MARGIN, y, CONTENT_W, bannerH);
      ctx.strokeStyle = accent.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(MARGIN, y, CONTENT_W, bannerH);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = accent.primary;
      ctx.font = `900 ${headFontPx + 1}px ${FONT_FAMILY}`;
      ctx.fillText(title, MARGIN + 18, y + bannerH / 2);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = `700 ${headFontPx - 1}px ${FONT_FAMILY}`;
      ctx.fillText(
        `${ledger.totalBookings} Booking${ledger.totalBookings === 1 ? '' : 's'}  •  ${ledger.totalRooms} Room${ledger.totalRooms === 1 ? '' : 's'}`,
        MARGIN + CONTENT_W - 18,
        y + bannerH / 2
      );
      y += bannerH;
    }

    // Table column header
    ctx.fillStyle = accent.primary;
    ctx.fillRect(MARGIN, y, CONTENT_W, headH);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${headFontPx}px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    cols.forEach((col) => {
      ctx.textAlign = col.align;
      const tx =
        col.align === 'center' ? col.x + col.w / 2 : col.align === 'right' ? col.x + col.w - 16 : col.x + 16;
      ctx.fillText(col.label, tx, y + headH / 2);
    });
    y += headH;

    if (slice.length === 0) {
      const emptyH = Math.max(rowH + 10, 56);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(MARGIN, y, CONTENT_W, emptyH);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#64748b';
      ctx.font = `600 ${bodyFontPx}px ${FONT_FAMILY}`;
      ctx.fillText(emptyLabel, A4_W / 2, y + emptyH / 2);
      y += emptyH;
    } else {
      slice.forEach((entry, idx) => {
        const serial = startIdx + idx + 1;
        ctx.fillStyle = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
        ctx.fillRect(MARGIN, y, CONTENT_W, rowH);

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(MARGIN, y + rowH);
        ctx.lineTo(MARGIN + CONTENT_W, y + rowH);
        ctx.stroke();

        cols.forEach((col, cIdx) => {
          if (cIdx > 0) {
            ctx.beginPath();
            ctx.moveTo(col.x, y);
            ctx.lineTo(col.x, y + rowH);
            ctx.stroke();
          }
        });

        ctx.textBaseline = 'middle';
        const cy = y + rowH / 2;

        // #
        ctx.textAlign = 'center';
        ctx.fillStyle = '#475569';
        ctx.font = `700 ${bodyFontPx}px ${FONT_FAMILY}`;
        ctx.fillText(String(serial), cols[0].x + cols[0].w / 2, cy);

        // Room No.
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${bodyFontPx + 1}px ${FONT_FAMILY}`;
        ctx.fillText(truncateText(ctx, entry.roomNumbersText, cols[1].w - 26), cols[1].x + 14, cy);

        // Guest Name
        ctx.fillStyle = '#0f172a';
        ctx.font = `800 ${bodyFontPx}px ${FONT_FAMILY}`;
        ctx.fillText(truncateText(ctx, entry.guestName, cols[2].w - 26), cols[2].x + 14, cy);

        // Mobile Number
        ctx.textAlign = 'center';
        ctx.fillStyle = entry.phone ? '#334155' : '#94a3b8';
        ctx.font = `700 ${bodyFontPx - 1}px ${FONT_FAMILY}`;
        ctx.fillText(truncateText(ctx, entry.phone || '—', cols[3].w - 18), cols[3].x + cols[3].w / 2, cy);

        // Booking Dates
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1e293b';
        ctx.font = `700 ${bodyFontPx - 1}px ${FONT_FAMILY}`;
        const dateStr = `${formatShortDM(entry.checkIn)} – ${formatShortDM(entry.checkOut)} (${entry.nights}N)`;
        ctx.fillText(dateStr, cols[4].x + cols[4].w / 2, cy);

        // Due Amount
        ctx.textAlign = 'right';
        if (entry.balanceDue > 0) {
          ctx.fillStyle = '#b91c1c';
          ctx.font = `900 ${bodyFontPx + 1}px ${FONT_FAMILY}`;
          ctx.fillText(`₹${Math.round(entry.balanceDue).toLocaleString('en-IN')}`, cols[5].x + cols[5].w - 14, cy);
        } else {
          ctx.fillStyle = '#047857';
          ctx.font = `800 ${bodyFontPx - 1}px ${FONT_FAMILY}`;
          ctx.fillText('PAID', cols[5].x + cols[5].w - 14, cy);
        }

        y += rowH;
      });
    }

    if (showTotals && ledger.entries.length > 0) {
      ctx.fillStyle = accent.soft;
      ctx.fillRect(MARGIN, y, CONTENT_W, totH);
      ctx.strokeStyle = accent.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(MARGIN, y, CONTENT_W, totH);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${bodyFontPx}px ${FONT_FAMILY}`;
      ctx.fillText(
        `SUBTOTAL: ${ledger.totalRooms} Room${ledger.totalRooms === 1 ? '' : 's'}  •  ${ledger.totalBookings} Booking${ledger.totalBookings === 1 ? '' : 's'}`,
        MARGIN + 16,
        y + totH / 2
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = ledger.totalDue > 0 ? '#b91c1c' : '#047857';
      ctx.font = `900 ${bodyFontPx + 1}px ${FONT_FAMILY}`;
      ctx.fillText(
        `₹${Math.round(ledger.totalDue).toLocaleString('en-IN')}`,
        MARGIN + CONTENT_W - 16,
        y + totH / 2
      );
      y += totH;
    }

    // Crisp outer frame around section
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.strokeRect(MARGIN, sectionTop, CONTENT_W, y - sectionTop);

    y += sectionGap;
  };

  drawSection(
    'CHECK-IN LIST',
    'No check-ins on this date.',
    checkInLedger,
    inSlice,
    inStartIdx,
    showInHeader,
    showInTotals,
    { primary: '#be185d', soft: '#fdf2f8', border: '#f9a8d4' }
  );

  drawSection(
    'CHECK-OUT LIST',
    'No check-outs on this date.',
    checkOutLedger,
    outSlice,
    outStartIdx,
    showOutHeader,
    showOutTotals,
    { primary: '#c2410c', soft: '#fff7ed', border: '#fdba74' }
  );

  // Footer
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(MARGIN, A4_H - 76);
  ctx.lineTo(A4_W - MARGIN, A4_H - 76);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = `600 18px ${FONT_FAMILY}`;
  ctx.fillText(
    `${meta.hotelName || 'Hotel'}  •  Check-In & Check-Out (${checkInLedger.formattedDate})`,
    MARGIN,
    A4_H - 52
  );

  ctx.textAlign = 'right';
  const nowStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  ctx.fillText(`Page ${pageNum} of ${totalPages}  •  ${nowStr}`, A4_W - MARGIN, A4_H - 52);

  return canvas;
}

function buildCombinedCanvases(
  checkInLedger: DailyLedgerData,
  checkOutLedger: DailyLedgerData,
  meta: LedgerMeta
): HTMLCanvasElement[] {
  const inRows = checkInLedger.entries;
  const outRows = checkOutLedger.entries;
  const totalRows = Math.max(1, inRows.length) + Math.max(1, outRows.length);

  // Dynamically scale row height so BOTH Check-Ins & Check-Outs stay on 1 single A4 page!
  // Available vertical body height ≈ 2339 - 62 - 82 - 76 (header + summary) - 86 (footer) = ~2033px
  // Fixed chrome for 2 sections (banners + headers + totals + gap) ≈ 2*(44+44+48) + 28 = ~300px
  // So single page comfortably fits up to ~46 total rows!
  if (totalRows <= 46) {
    let rowH = 54;
    let headH = 48;
    let sectionGap = 32;
    if (totalRows > 36) {
      rowH = 35;
      headH = 36;
      sectionGap = 18;
    } else if (totalRows > 28) {
      rowH = 42;
      headH = 40;
      sectionGap = 22;
    } else if (totalRows > 20) {
      rowH = 48;
      headH = 44;
      sectionGap = 26;
    }
    return [
      renderCombinedLedgerPageCanvas(
        checkInLedger,
        checkOutLedger,
        inRows,
        outRows,
        0,
        0,
        true,
        true,
        true,
        true,
        1,
        1,
        meta,
        rowH,
        headH,
        sectionGap
      ),
    ];
  }

  // Rare overflow (>46 total bookings on a single day): paginate cleanly
  const perPage = 42;
  const combinedQueue: Array<{ kind: 'in' | 'out'; entry: LedgerBookingEntry; idx: number }> = [
    ...inRows.map((entry, idx) => ({ kind: 'in' as const, entry, idx })),
    ...outRows.map((entry, idx) => ({ kind: 'out' as const, entry, idx })),
  ];
  const chunks: typeof combinedQueue[] = [];
  for (let i = 0; i < combinedQueue.length; i += perPage) {
    chunks.push(combinedQueue.slice(i, i + perPage));
  }

  return chunks.map((chunk, pageIdx) => {
    const inItems = chunk.filter((c) => c.kind === 'in');
    const outItems = chunk.filter((c) => c.kind === 'out');
    const hasIn = inItems.length > 0;
    const hasOut = outItems.length > 0;
    const isLastIn = hasIn && inItems[inItems.length - 1].idx === inRows.length - 1;
    const isLastOut = hasOut && outItems[outItems.length - 1].idx === outRows.length - 1;
    return renderCombinedLedgerPageCanvas(
      checkInLedger,
      checkOutLedger,
      inItems.map((c) => c.entry),
      outItems.map((c) => c.entry),
      hasIn ? inItems[0].idx : 0,
      hasOut ? outItems[0].idx : 0,
      hasIn,
      hasOut,
      isLastIn,
      isLastOut,
      pageIdx + 1,
      chunks.length,
      meta,
      36,
      36,
      18
    );
  });
}

export async function downloadCombinedCheckInOutPhotos(
  checkInLedger: DailyLedgerData,
  checkOutLedger: DailyLedgerData,
  meta: LedgerMeta
): Promise<string[]> {
  const canvases = buildCombinedCanvases(checkInLedger, checkOutLedger, meta);
  const savedFiles: string[] = [];

  for (let i = 0; i < canvases.length; i++) {
    const dataUrl = canvases[i].toDataURL('image/png', 1.0);
    const filename =
      canvases.length === 1
        ? `CheckIn_CheckOut_${checkInLedger.date}.png`
        : `CheckIn_CheckOut_${checkInLedger.date}_Page_${i + 1}.png`;

    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    savedFiles.push(filename);

    if (i < canvases.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return savedFiles;
}

export async function downloadCombinedCheckInOutPdf(
  checkInLedger: DailyLedgerData,
  checkOutLedger: DailyLedgerData,
  meta: LedgerMeta
): Promise<string> {
  const canvases = buildCombinedCanvases(checkInLedger, checkOutLedger, meta);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  for (let i = 0; i < canvases.length; i++) {
    if (i > 0) doc.addPage();
    const dataUrl = canvases[i].toDataURL('image/png', 0.96);
    doc.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  }

  const filename = `CheckIn_CheckOut_${checkInLedger.date}.pdf`;
  doc.save(filename);
  return filename;
}

export async function buildCombinedLedgerShareFile(
  checkInLedger: DailyLedgerData,
  checkOutLedger: DailyLedgerData,
  meta: LedgerMeta
): Promise<{ files: File[]; summaryText: string }> {
  const canvases = buildCombinedCanvases(checkInLedger, checkOutLedger, meta);
  const files: File[] = [];

  for (let i = 0; i < canvases.length; i++) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvases[i].toBlob((b) => resolve(b), 'image/png', 1.0)
    );
    if (!blob) continue;
    const filename =
      canvases.length === 1
        ? `CheckIn_CheckOut_${checkInLedger.date}.png`
        : `CheckIn_CheckOut_${checkInLedger.date}_Page_${i + 1}.png`;
    files.push(new File([blob], filename, { type: 'image/png' }));
  }

  const combinedDue = Math.round(checkInLedger.totalDue + checkOutLedger.totalDue);
  const summaryText = [
    `*${meta.hotelName || 'Hotel'} — Check-In & Check-Out*`,
    `Date: ${checkInLedger.formattedDate} (${checkInLedger.weekday})`,
    `Check-Ins: ${checkInLedger.totalBookings} (${checkInLedger.totalRooms} Rm)`,
    `Check-Outs: ${checkOutLedger.totalBookings} (${checkOutLedger.totalRooms} Rm)`,
    `Total Pending Due: Rs. ${combinedDue.toLocaleString('en-IN')}`,
  ].join('\n');

  return { files, summaryText };
}

export async function buildSingleLedgerShareFile(
  ledger: DailyLedgerData,
  meta: LedgerMeta
): Promise<{ files: File[]; summaryText: string }> {
  const pages = paginateRows(ledger.entries);
  const label = ledger.kind === 'checkin' ? 'CheckIns' : 'CheckOuts';
  const files: File[] = [];

  let runningIndex = 0;
  for (let i = 0; i < pages.length; i++) {
    const canvas = renderLedgerPageCanvas(ledger, pages[i], runningIndex, i + 1, pages.length, meta);
    runningIndex += pages[i].length;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
    );
    if (!blob) continue;
    const filename =
      pages.length === 1
        ? `Todays_${label}_${ledger.date}.png`
        : `Todays_${label}_${ledger.date}_Page_${i + 1}.png`;
    files.push(new File([blob], filename, { type: 'image/png' }));
  }

  const title = ledger.kind === 'checkin' ? 'Check-In List' : 'Check-Out List';
  const summaryText = [
    `*${meta.hotelName || 'Hotel'} — ${title}*`,
    `Date: ${ledger.formattedDate} (${ledger.weekday})`,
    `Total: ${ledger.totalBookings} Bookings (${ledger.totalRooms} Rm)`,
    `Total Pending Due: Rs. ${Math.round(ledger.totalDue).toLocaleString('en-IN')}`,
  ].join('\n');

  return { files, summaryText };
}


