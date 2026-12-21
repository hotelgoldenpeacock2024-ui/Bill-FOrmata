import jsPDF from 'jspdf';
import { FolioLedgerMap, PmsBooking, PmsRoom } from '../components/types';
import { calculateNightsSafe, computeGroupFolioSummary } from './gst';

export type GridRoomStatus =
  | 'vacant'
  | 'check_in'
  | 'plus_1_day'
  | 'plus_2_day_bs'
  | 'plus_3_day'
  | 'plus_4_day_bs'
  | 'check_out'
  | 'turnover'
  | 'placeholder';

export interface GridBuildOptions {
  showPricing?: boolean;
  showPhone?: boolean;
  padTo30?: boolean;
}

export interface GridStaySnapshot {
  booking: PmsBooking;
  guestName: string;
  phone: string;
  adults: number;
  children: number;
  plan: string;
  planLabel: string;
  checkIn: string;
  checkOut: string;
  departureTime: string;
  checkInTime: string;
  dayOffset: number;
  dayNumber: number;
  totalNights: number;
  isBedsheetDay: boolean;
  nightlyRate: number;
  balanceDue: number;
  grandTotal: number;
  isPaid: boolean;
  isBilled: boolean;
  acType: string;
  geyserType: string;
}

export interface GridRoomCell {
  slotIndex: number;
  room: PmsRoom | null;
  roomNumber: string;
  roomType: string;
  roomTypeShort: string;
  acType: string;
  geyserType: string;
  price: number;
  status: GridRoomStatus;
  statusLabel: string;
  stay: GridStaySnapshot | null;
  departingStay: GridStaySnapshot | null;
  arrivingStay: GridStaySnapshot | null;
}

export interface DailyFloorSection {
  floorKey: string;
  floorTitle: string;
  subtitle: string;
  roomRows: (GridRoomCell | null)[][];
}

export interface DailyGridSummary {
  totalRooms: number;
  occupied: number;
  checkIns: number;
  plus1Day: number;
  plus2DayBs: number;
  plus3Day: number;
  plus4DayBs: number;
  checkOuts: number;
  turnovers: number;
  vacant: number;
  occupancyPct: number;
  bedsheetCount: number;
}

export interface DailyRoomGrid {
  date: string;
  formattedDate: string;
  weekday: string;
  floors: DailyFloorSection[];
  allCells: GridRoomCell[];
  summary: DailyGridSummary;
}

export interface GridPdfMeta {
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  generatedBy?: string;
}

type Rgb = [number, number, number];

export interface StatusStyleMeta {
  label: string;
  shortLabel: string;
  headerHex: string;
  bgHex: string;
  accentHex: string;
  borderHex: string;
  textHex: string;
  headerRgb: Rgb;
  bgRgb: Rgb;
  accentRgb: Rgb;
  borderRgb: Rgb;
  textRgb: Rgb;
  isBedsheetChange?: boolean;
}

export const GRID_STATUS_META: Record<GridRoomStatus, StatusStyleMeta> = {
  vacant: {
    label: 'Available',
    shortLabel: 'AVAILABLE',
    headerHex: '#64748b',
    bgHex: '#ffffff',
    accentHex: '#f8fafc',
    borderHex: '#cbd5e1',
    textHex: '#0f172a',
    headerRgb: [100, 116, 139],
    bgRgb: [255, 255, 255],
    accentRgb: [248, 250, 252],
    borderRgb: [203, 213, 225],
    textRgb: [15, 23, 42],
  },
  check_in: {
    label: 'Check-in Day',
    shortLabel: 'CHECK-IN',
    headerHex: '#ec4899',
    bgHex: '#fdf2f8',
    accentHex: '#fce7f3',
    borderHex: '#f472b6',
    textHex: '#9d174d',
    headerRgb: [236, 72, 153],
    bgRgb: [253, 242, 248],
    accentRgb: [252, 231, 243],
    borderRgb: [244, 114, 182],
    textRgb: [157, 23, 77],
  },
  plus_1_day: {
    label: '+1 Day Stay',
    shortLabel: '+1D STAY',
    headerHex: '#ef4444',
    bgHex: '#fef2f2',
    accentHex: '#fee2e2',
    borderHex: '#f87171',
    textHex: '#991b1b',
    headerRgb: [239, 68, 68],
    bgRgb: [254, 242, 242],
    accentRgb: [254, 226, 226],
    borderRgb: [248, 113, 113],
    textRgb: [153, 27, 27],
  },
  plus_2_day_bs: {
    label: '+2 Days Stay (Bedsheet Change)',
    shortLabel: '+2D BS CHANGE',
    headerHex: '#eab308',
    bgHex: '#fefce8',
    accentHex: '#fef9c3',
    borderHex: '#facc15',
    textHex: '#854d0e',
    headerRgb: [234, 179, 8],
    bgRgb: [254, 252, 232],
    accentRgb: [254, 249, 195],
    borderRgb: [250, 204, 21],
    textRgb: [133, 77, 14],
    isBedsheetChange: true,
  },
  plus_3_day: {
    label: '+3 Days Stay',
    shortLabel: '+3D STAY',
    headerHex: '#ef4444',
    bgHex: '#fef2f2',
    accentHex: '#fee2e2',
    borderHex: '#f87171',
    textHex: '#991b1b',
    headerRgb: [239, 68, 68],
    bgRgb: [254, 242, 242],
    accentRgb: [254, 226, 226],
    borderRgb: [248, 113, 113],
    textRgb: [153, 27, 27],
  },
  plus_4_day_bs: {
    label: '+4 Days Stay (Bedsheet Change)',
    shortLabel: '+4D BS CHANGE',
    headerHex: '#dc2626',
    bgHex: '#fef2f2',
    accentHex: '#fee2e2',
    borderHex: '#ef4444',
    textHex: '#7f1d1d',
    headerRgb: [220, 38, 38],
    bgRgb: [254, 242, 242],
    accentRgb: [254, 226, 226],
    borderRgb: [239, 68, 68],
    textRgb: [127, 29, 29],
    isBedsheetChange: true,
  },
  check_out: {
    label: 'Check-Out Today',
    shortLabel: 'CHECK-OUT',
    headerHex: '#ea580c',
    bgHex: '#fff7ed',
    accentHex: '#ffedd5',
    borderHex: '#fdba74',
    textHex: '#7c2d12',
    headerRgb: [234, 88, 12],
    bgRgb: [255, 247, 237],
    accentRgb: [255, 237, 213],
    borderRgb: [253, 186, 116],
    textRgb: [124, 45, 18],
  },
  turnover: {
    label: 'Turnover (Out + In)',
    shortLabel: 'OUT + IN',
    headerHex: '#8b5cf6',
    bgHex: '#f5f3ff',
    accentHex: '#ede9fe',
    borderHex: '#c4b5fd',
    textHex: '#5b21b6',
    headerRgb: [139, 92, 246],
    bgRgb: [245, 243, 255],
    accentRgb: [237, 233, 254],
    borderRgb: [196, 181, 253],
    textRgb: [91, 33, 182],
  },
  placeholder: {
    label: 'Unassigned',
    shortLabel: 'SLOT',
    headerHex: '#94a3b8',
    bgHex: '#f8fafc',
    accentHex: '#f1f5f9',
    borderHex: '#cbd5e1',
    textHex: '#64748b',
    headerRgb: [148, 163, 184],
    bgRgb: [248, 250, 252],
    accentRgb: [241, 245, 249],
    borderRgb: [203, 213, 225],
    textRgb: [100, 116, 139],
  },
};

function parseIsoDate(dateStr: string): Date {
  const clean = String(dateStr || '').split('T')[0];
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  return new Date();
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(dateStr: string, days: number): string {
  const d = parseIsoDate(dateStr);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function diffIsoDays(startStr: string, endStr: string): number {
  const s = parseIsoDate(startStr);
  const e = parseIsoDate(endStr);
  return Math.round((e.getTime() - s.getTime()) / 86400000);
}

export function enumerateDateRange(fromDate: string, toDate: string, maxDays = 62): string[] {
  if (!fromDate || !toDate) return [];
  let start = fromDate.split('T')[0];
  let end = toDate.split('T')[0];
  if (end < start) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  const total = Math.min(maxDays, Math.max(1, diffIsoDays(start, end) + 1));
  const out: string[] = [];
  for (let i = 0; i < total; i++) {
    out.push(shiftIsoDate(start, i));
  }
  return out;
}

export function formatPlanLabel(plan?: string): string {
  const p = String(plan || 'EP').trim().toUpperCase();
  if (p === 'EP' || p === 'ONLY ROOM') return 'Only Room';
  if (p === 'CP' || p === 'BREAKFAST' || p === 'ROOM WITH BREAKFAST') return 'Room with Breakfast';
  if (p === 'MAP') return 'MAP Package';
  if (p === 'AP') return 'AP Package';
  return p;
}

export function shortenRoomType(type?: string): string {
  const raw = String(type || 'Room').trim();
  return raw
    .replace(/Double Bed Room \(Balcony\)/i, 'DBL BALC')
    .replace(/Double Bed Room/i, 'DBL')
    .replace(/Four Bed Deluxe Room/i, '4-BED DLX')
    .replace(/Four Bed Standard Room/i, '4-BED STD')
    .replace(/Four Bed/i, '4-BED')
    .replace(/Deluxe Room/i, 'DLX')
    .replace(/Standard Room/i, 'STD')
    .replace(/Family Suite/i, 'SUITE')
    .slice(0, 11);
}

export function formatShortDM(iso: string): string {
  const clean = String(iso || '').split('T')[0];
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean;
  return `${m[3]}/${m[2]}`;
}

export function formatPrettyDate(iso: string): { formattedDate: string; weekday: string } {
  const d = parseIsoDate(iso);
  return {
    formattedDate: new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d),
    weekday: new Intl.DateTimeFormat('en-IN', { weekday: 'long' }).format(d),
  };
}

export function determineStayStage(checkIn: string, targetDate: string, checkOut: string): {
  status: GridRoomStatus;
  dayOffset: number;
  dayNumber: number;
  isBedsheetDay: boolean;
} {
  const dayOffset = diffIsoDays(checkIn, targetDate);
  const dayNumber = Math.max(1, dayOffset + 1);

  if (targetDate === checkIn || dayOffset === 0) {
    return { status: 'check_in', dayOffset, dayNumber, isBedsheetDay: false };
  }
  if (dayOffset === 1) {
    return { status: 'plus_1_day', dayOffset, dayNumber, isBedsheetDay: false };
  }
  if (dayOffset === 2) {
    return { status: 'plus_2_day_bs', dayOffset, dayNumber, isBedsheetDay: true };
  }
  if (dayOffset === 3) {
    return { status: 'plus_3_day', dayOffset, dayNumber, isBedsheetDay: false };
  }
  // +4 days stay or longer (red colour for bedsheet change)
  const isBs = dayOffset % 2 === 0 || dayOffset % 3 === 2;
  return { status: 'plus_4_day_bs', dayOffset, dayNumber, isBedsheetDay: isBs };
}

function sanitizePdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/→/g, '->')
    .replace(/[•·]/g, '|')
    .replace(/–|—/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trim()}.`;
}

export function buildDailyRoomGrid(
  rooms: PmsRoom[],
  bookings: PmsBooking[],
  folioLedger: FolioLedgerMap,
  targetDate: string,
  options: GridBuildOptions = {}
): DailyRoomGrid {
  const date = targetDate.split('T')[0];
  const confirmed = bookings.filter((b) => b.status === 'confirmed');

  const groupMap = new Map<string, PmsBooking[]>();
  confirmed.forEach((b) => {
    const key = b.booking_id || String(b.id);
    const list = groupMap.get(key) || [];
    list.push(b);
    groupMap.set(key, list);
  });

  const roomsByNum = new Map<string, PmsRoom>();
  rooms.forEach((r) => {
    roomsByNum.set(String(r.room_number || '').trim(), r);
  });

  const makeSnapshot = (b: PmsBooking): GridStaySnapshot => {
    const ci = String(b.check_in || '').split('T')[0];
    const co = String(b.check_out || '').split('T')[0];
    const totalNights = calculateNightsSafe(ci, co);
    const { dayOffset, dayNumber, isBedsheetDay } = determineStayStage(ci, date, co);
    const key = b.booking_id || String(b.id);
    const group = groupMap.get(key) || [b];
    const summary = computeGroupFolioSummary(group, folioLedger[key], 'Normal');

    return {
      booking: b,
      guestName: String(b.guest_name || 'Guest').trim(),
      phone: String(b.guest_phone || '').trim(),
      adults: Number(b.adults) || 1,
      children: Number(b.children) || 0,
      plan: String(b.plan || 'EP').trim().toUpperCase(),
      planLabel: formatPlanLabel(b.plan),
      checkIn: ci,
      checkOut: co,
      departureTime: String(b.departure_time || b.check_out_time || '09:00 AM').trim(),
      checkInTime: String(b.check_in_time || '10:30 AM').trim(),
      dayOffset,
      dayNumber,
      totalNights,
      isBedsheetDay,
      nightlyRate: Number(b.room_price) || 0,
      balanceDue: Math.max(0, Math.round(summary.balanceDue)),
      grandTotal: Math.max(0, Math.round(summary.grandTotal)),
      isPaid: summary.balanceDue <= 0 && summary.grandTotal > 0,
      isBilled: Boolean(b.is_billed),
      acType: String(b.ac_type || (b as any).rooms?.ac_type || '').trim() || 'Non-AC',
      geyserType: String(b.geyser_type || '').trim() || 'Non Geyser',
    };
  };

  const buildCellForRoomNumber = (rNum: string, slotIndex: number): GridRoomCell => {
    const room = roomsByNum.get(rNum) || null;
    const matching = confirmed.filter((b) => String(b.room_number || '').trim() === rNum);

    const arriving = matching.find((b) => String(b.check_in || '').split('T')[0] === date) || null;
    const departing = matching.find((b) => String(b.check_out || '').split('T')[0] === date) || null;
    const staying =
      matching.find((b) => {
        const ci = String(b.check_in || '').split('T')[0];
        const co = String(b.check_out || '').split('T')[0];
        return ci < date && co > date;
      }) || null;

    let status: GridRoomStatus = 'vacant';
    let stay: GridStaySnapshot | null = null;
    let departingStay: GridStaySnapshot | null = null;
    let arrivingStay: GridStaySnapshot | null = null;

    if (departing && arriving && departing.id !== arriving.id) {
      status = 'turnover';
      departingStay = makeSnapshot(departing);
      arrivingStay = makeSnapshot(arriving);
      stay = arrivingStay;
    } else if (arriving) {
      status = 'check_in';
      stay = makeSnapshot(arriving);
    } else if (staying) {
      const ci = String(staying.check_in || '').split('T')[0];
      const co = String(staying.check_out || '').split('T')[0];
      const stage = determineStayStage(ci, date, co);
      status = stage.status;
      stay = makeSnapshot(staying);
    } else if (departing) {
      status = 'check_out';
      stay = makeSnapshot(departing);
    } else {
      status = room ? 'vacant' : 'placeholder';
    }

    const roomType = room?.type || (rNum.startsWith('3') ? 'Four Bed Deluxe Room' : 'Double Bed Room');
    const acType = room?.ac_type || stay?.acType || 'Non-AC';
    const geyserType = room?.geyser_type || stay?.geyserType || 'Non Geyser';
    const price = room?.price || stay?.nightlyRate || 0;

    return {
      slotIndex,
      room,
      roomNumber: rNum,
      roomType,
      roomTypeShort: shortenRoomType(roomType),
      acType,
      geyserType,
      price,
      status,
      statusLabel: GRID_STATUS_META[status]?.label || 'Available',
      stay,
      departingStay,
      arrivingStay,
    };
  };

  // 1. Ground Floor: 101 to 108 in one line (8 columns)
  const gLine1Nums = ['101', '102', '103', '104', '105', '106', '107', '108'];
  const gLine1: (GridRoomCell | null)[] = gLine1Nums.map((num, i) => buildCellForRoomNumber(num, i));
  const groundRows: (GridRoomCell | null)[][] = [gLine1];

  // 2. First Floor:
  // Line 1: 201, 203, 204, 205, 206, 208 (202 and 207 removed)
  const fLine1Nums = ['201', '203', '204', '205', '206', '208'];
  const fLine1: (GridRoomCell | null)[] = fLine1Nums.map((num, i) => buildCellForRoomNumber(num, 8 + i));
  while (fLine1.length < 8) fLine1.push(null);

  // Line 2: under it: 210, 211
  const fLine2Nums = ['210', '211'];
  const fLine2: (GridRoomCell | null)[] = fLine2Nums.map((num, i) => buildCellForRoomNumber(num, 16 + i));
  while (fLine2.length < 8) fLine2.push(null);

  const firstFloorRows: (GridRoomCell | null)[][] = [fLine1, fLine2];

  // 3. Second Floor:
  // Line 1: 301 to 308 (308 shifted up here)
  const sLine1Nums = ['301', '302', '303', '304', '305', '306', '307', '308'];
  const sLine1: (GridRoomCell | null)[] = sLine1Nums.map((num, i) => buildCellForRoomNumber(num, 24 + i));
  while (sLine1.length < 8) sLine1.push(null);

  // Line 2: rest of 300s under it (309, 310, 311, 312, 313...)
  const all300s = Array.from(roomsByNum.keys()).filter((num) => num.startsWith('3'));
  const sLine2Nums =
    all300s.length > 0
      ? all300s.filter((num) => !sLine1Nums.includes(num)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      : ['309', '310', '311', '312', '313'];

  const sLine2: (GridRoomCell | null)[] = sLine2Nums.map((num, i) =>
    buildCellForRoomNumber(num, 32 + i)
  );
  while (sLine2.length < 8) sLine2.push(null);

  const secondFloorRows: (GridRoomCell | null)[][] = [sLine1, sLine2];

  // Floor sections list
  const floors: DailyFloorSection[] = [
    {
      floorKey: 'ground',
      floorTitle: 'GROUND FLOOR',
      subtitle: 'Rooms 101 – 108',
      roomRows: groundRows,
    },
    {
      floorKey: 'first',
      floorTitle: 'FIRST FLOOR',
      subtitle: 'Rooms 201, 203, 204, 205, 206, 208  |  Line 2: 210, 211',
      roomRows: firstFloorRows,
    },
    {
      floorKey: 'second',
      floorTitle: 'SECOND FLOOR',
      subtitle: 'Rooms 301 – 308  |  Line 2: 309 – 313...',
      roomRows: secondFloorRows,
    },
  ];

  // Flatten all valid cells for summary
  const allCells: GridRoomCell[] = [];
  floors.forEach((fl) => {
    fl.roomRows.forEach((row) => {
      row.forEach((cell) => {
        if (cell && cell.status !== 'placeholder') {
          allCells.push(cell);
        }
      });
    });
  });

  let occupied = 0;
  let checkIns = 0;
  let plus1Day = 0;
  let plus2DayBs = 0;
  let plus3Day = 0;
  let plus4DayBs = 0;
  let checkOuts = 0;
  let turnovers = 0;
  let vacant = 0;
  let bedsheetCount = 0;

  allCells.forEach((c) => {
    switch (c.status) {
      case 'check_in':
        checkIns += 1;
        occupied += 1;
        break;
      case 'plus_1_day':
        plus1Day += 1;
        occupied += 1;
        break;
      case 'plus_2_day_bs':
        plus2DayBs += 1;
        occupied += 1;
        bedsheetCount += 1;
        break;
      case 'plus_3_day':
        plus3Day += 1;
        occupied += 1;
        break;
      case 'plus_4_day_bs':
        plus4DayBs += 1;
        occupied += 1;
        bedsheetCount += 1;
        break;
      case 'check_out':
        checkOuts += 1;
        break;
      case 'turnover':
        turnovers += 1;
        occupied += 1;
        break;
      case 'vacant':
        vacant += 1;
        break;
    }
  });

  const totalRooms = allCells.length;
  const occupancyPct = totalRooms > 0 ? Math.round((occupied / totalRooms) * 100) : 0;
  const { formattedDate, weekday } = formatPrettyDate(date);

  return {
    date,
    formattedDate,
    weekday,
    floors,
    allCells,
    summary: {
      totalRooms,
      occupied,
      checkIns,
      plus1Day,
      plus2DayBs,
      plus3Day,
      plus4DayBs,
      checkOuts,
      turnovers,
      vacant,
      occupancyPct,
      bedsheetCount,
    },
  };
}

function drawRoundedRect(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillRgb?: Rgb,
  strokeRgb?: Rgb,
  lineWidth = 0.25
) {
  if (fillRgb) doc.setFillColor(fillRgb[0], fillRgb[1], fillRgb[2]);
  if (strokeRgb) {
    doc.setDrawColor(strokeRgb[0], strokeRgb[1], strokeRgb[2]);
    doc.setLineWidth(lineWidth);
  }
  const style = fillRgb && strokeRgb ? 'FD' : fillRgb ? 'F' : 'S';
  doc.roundedRect(x, y, w, h, r, r, style);
}

function drawGridHeader(
  doc: jsPDF,
  grid: DailyRoomGrid,
  meta: GridPdfMeta,
  pageNum: number,
  totalPages: number,
  marginX: number,
  contentW: number
) {
  const headerY = 5.0;
  const headerH = 15.0;

  drawRoundedRect(doc, marginX, headerY, contentW, headerH, 1.8, [18, 28, 45]);
  doc.setFillColor(212, 168, 79);
  doc.rect(marginX + 1.2, headerY + headerH - 1.2, contentW - 2.4, 1.2, 'F');
  doc.setFillColor(212, 168, 79);
  doc.rect(marginX + 3.0, headerY + 2.8, 1.2, headerH - 6.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  const hotelTitle = sanitizePdfText(meta.hotelName || 'Golden Peacock Hotel').toUpperCase();
  doc.text(truncateText(hotelTitle, 40), marginX + 6.8, headerY + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(226, 200, 140);
  doc.text('FLOOR-WISE ROOM CHART  |  A4 LANDSCAPE OPERATIONS GRID', marginX + 6.8, headerY + 10.2);

  if (meta.hotelAddress || meta.hotelPhone) {
    doc.setFontSize(5.4);
    doc.setTextColor(186, 198, 214);
    const contact = sanitizePdfText([meta.hotelAddress, meta.hotelPhone].filter(Boolean).join('  |  '));
    doc.text(truncateText(contact, 95), marginX + 6.8, headerY + 13.1);
  }

  const dateBoxW = 68;
  const dateBoxH = 10.8;
  const dateBoxX = marginX + contentW - dateBoxW - 2.5;
  const dateBoxY = headerY + 1.8;
  drawRoundedRect(doc, dateBoxX, dateBoxY, dateBoxW, dateBoxH, 1.4, [255, 251, 235], [212, 168, 79], 0.4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(146, 64, 14);
  doc.text(`DATE  |  PAGE ${pageNum} OF ${totalPages}`, dateBoxX + dateBoxW / 2, dateBoxY + 3.0, {
    align: 'center',
  });

  doc.setFontSize(9.8);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(grid.formattedDate), dateBoxX + dateBoxW / 2, dateBoxY + 6.9, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(71, 85, 105);
  doc.text(sanitizePdfText(grid.weekday).toUpperCase(), dateBoxX + dateBoxW / 2, dateBoxY + 9.6, {
    align: 'center',
  });
}

function drawKpiStrip(
  doc: jsPDF,
  summary: DailyGridSummary,
  marginX: number,
  contentW: number,
  y: number
) {
  const pills: { label: string; value: string; bg: Rgb; border: Rgb; valColor: Rgb; accent: Rgb }[] = [
    {
      label: 'TOTAL ROOMS',
      value: String(summary.totalRooms),
      bg: [248, 250, 252],
      border: [203, 213, 225],
      valColor: [15, 23, 42],
      accent: [71, 85, 105],
    },
    {
      label: 'AVAILABLE',
      value: String(summary.vacant),
      bg: [255, 255, 255],
      border: [203, 213, 225],
      valColor: [15, 23, 42],
      accent: [100, 116, 139],
    },
    {
      label: 'CHECK-IN (PINK)',
      value: String(summary.checkIns),
      bg: [253, 242, 248],
      border: [244, 114, 182],
      valColor: [157, 23, 77],
      accent: [236, 72, 153],
    },
    {
      label: '+1D STAY (RED)',
      value: String(summary.plus1Day),
      bg: [254, 242, 242],
      border: [248, 113, 113],
      valColor: [153, 27, 27],
      accent: [239, 68, 68],
    },
    {
      label: '+2D BS (YELLOW)',
      value: String(summary.plus2DayBs),
      bg: [254, 252, 232],
      border: [250, 204, 21],
      valColor: [133, 77, 14],
      accent: [234, 179, 8],
    },
    {
      label: '+3D STAY (RED)',
      value: String(summary.plus3Day),
      bg: [254, 242, 242],
      border: [248, 113, 113],
      valColor: [153, 27, 27],
      accent: [239, 68, 68],
    },
    {
      label: '+4D BS (RED)',
      value: String(summary.plus4DayBs),
      bg: [254, 242, 242],
      border: [239, 68, 68],
      valColor: [127, 29, 29],
      accent: [220, 38, 38],
    },
    {
      label: 'CHECK-OUT',
      value: String(summary.checkOuts),
      bg: [255, 247, 237],
      border: [253, 186, 116],
      valColor: [154, 52, 18],
      accent: [234, 88, 12],
    },
  ];

  const gap = 1.8;
  const h = 8.2;
  const pillW = (contentW - gap * (pills.length - 1)) / pills.length;

  pills.forEach((pill, i) => {
    const px = marginX + i * (pillW + gap);
    drawRoundedRect(doc, px, y, pillW, h, 1.1, pill.bg, pill.border, 0.25);
    doc.setFillColor(pill.accent[0], pill.accent[1], pill.accent[2]);
    doc.rect(px, y + 0.8, 1.2, h - 1.6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.4);
    doc.setTextColor(71, 85, 105);
    doc.text(pill.label, px + 2.4, y + 2.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(pill.valColor[0], pill.valColor[1], pill.valColor[2]);
    doc.text(pill.value, px + 2.4, y + 6.8);
  });
}

function drawRoomCard(
  doc: jsPDF,
  cell: GridRoomCell,
  x: number,
  y: number,
  w: number,
  h: number,
  options: GridBuildOptions
) {
  const { showPricing = true } = options;
  const style = GRID_STATUS_META[cell.status];
  const headerH = 5.2;

  // Base card
  drawRoundedRect(doc, x, y, w, h, 1.2, style.bgRgb, style.borderRgb, 0.35);

  // Colored top header bar
  doc.setFillColor(style.headerRgb[0], style.headerRgb[1], style.headerRgb[2]);
  doc.roundedRect(x, y, w, headerH, 1.2, 1.2, 'F');
  doc.rect(x, y + headerH - 1.4, w, 1.4, 'F');

  // Room Number
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(cell.roomNumber), x + 1.8, y + headerH - 1.5);

  // Status Tag
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.3);
  const badgeText = style.shortLabel;
  const badgeW = doc.getTextWidth(badgeText) + 2.4;
  const badgeX = x + w - badgeW - 1.3;
  const badgeY = y + 0.9;
  drawRoundedRect(doc, badgeX, badgeY, badgeW, headerH - 1.8, 0.7, [255, 255, 255]);
  doc.setTextColor(style.headerRgb[0], style.headerRgb[1], style.headerRgb[2]);
  doc.text(badgeText, badgeX + badgeW / 2, badgeY + (headerH - 1.8) / 2 + 1.0, { align: 'center' });

  // Body area
  const bodyTop = y + headerH + 0.8;
  const footerH = 4.2;
  const footerY = y + h - footerH;

  if (cell.status === 'vacant') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text('AVAILABLE', x + w / 2, bodyTop + (footerY - bodyTop) * 0.45, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.8);
    doc.setTextColor(100, 116, 139);
    const tags = [cell.acType, cell.geyserType].filter(Boolean).join(' | ');
    doc.text(truncateText(sanitizePdfText(tags), 24), x + w / 2, bodyTop + (footerY - bodyTop) * 0.76, {
      align: 'center',
    });

    doc.setFillColor(style.accentRgb[0], style.accentRgb[1], style.accentRgb[2]);
    doc.rect(x + 0.2, footerY, w - 0.4, footerH - 0.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.7);
    doc.setTextColor(51, 65, 85);
    const rateText = showPricing && cell.price > 0 ? `Rs. ${cell.price.toLocaleString('en-IN')}/n` : 'READY TO SELL';
    doc.text(rateText, x + w / 2, footerY + footerH - 1.3, { align: 'center' });
    return;
  }

  if (cell.status === 'turnover' && cell.departingStay && cell.arrivingStay) {
    const midY = bodyTop + (footerY - bodyTop) / 2;
    doc.setFillColor(255, 237, 213);
    doc.rect(x + 0.3, bodyTop, w - 0.6, midY - bodyTop - 0.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.5);
    doc.setTextColor(194, 65, 12);
    doc.text('OUT', x + 1.5, bodyTop + 2.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    doc.setTextColor(15, 23, 42);
    doc.text(truncateText(sanitizePdfText(cell.departingStay.guestName), 16), x + 6.2, bodyTop + 2.6);

    doc.setFillColor(252, 231, 243);
    doc.rect(x + 0.3, midY + 0.2, w - 0.6, footerY - midY - 0.4, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.5);
    doc.setTextColor(219, 39, 119);
    doc.text('IN', x + 1.5, midY + 2.7);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.3);
    doc.setTextColor(15, 23, 42);
    doc.text(truncateText(sanitizePdfText(cell.arrivingStay.guestName), 16), x + 5.5, midY + 2.8);

    doc.setFillColor(style.accentRgb[0], style.accentRgb[1], style.accentRgb[2]);
    doc.rect(x + 0.2, footerY, w - 0.4, footerH - 0.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.4);
    doc.setTextColor(91, 33, 182);
    doc.text('TURNOVER', x + w / 2, footerY + footerH - 1.3, { align: 'center' });
    return;
  }

  const stay = cell.stay;
  if (!stay) return;

  // USER SPEC: Only Show:
  // 1. Guest Name
  // 2. AC OR NON AC
  // 3. GEYSER OR NON GEYSER
  // 4. ROOM RATE
  // 5. PACKAGE/ ONLY ROOM/ROOM WITH BREAKFAST

  // Line 1: Guest Name (bold)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  const nameLines = doc.splitTextToSize(sanitizePdfText(stay.guestName), w - 3.5).slice(0, 2);
  doc.text(nameLines, x + 1.8, bodyTop + 2.8);

  const afterNameY = bodyTop + (nameLines.length > 1 ? 7.6 : 5.8);

  // Line 2: AC OR NON AC | GEYSER OR NON GEYSER
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.setTextColor(style.textRgb[0], style.textRgb[1], style.textRgb[2]);
  const amenitiesLine = [stay.acType, stay.geyserType].filter(Boolean).join(' | ');
  doc.text(truncateText(sanitizePdfText(amenitiesLine), 26), x + 1.8, afterNameY + 0.5);

  // Line 3: Package / Only Room / Room with Breakfast
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.8);
  doc.setTextColor(51, 65, 85);
  doc.text(truncateText(sanitizePdfText(stay.planLabel), 26), x + 1.8, afterNameY + 4.2);

  // Bottom Footer Bar: ROOM RATE
  doc.setFillColor(style.accentRgb[0], style.accentRgb[1], style.accentRgb[2]);
  doc.rect(x + 0.2, footerY, w - 0.4, footerH - 0.2, 'F');

  if (showPricing) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.0);
    doc.setTextColor(15, 23, 42);
    doc.text(`Rate: Rs. ${stay.nightlyRate.toLocaleString('en-IN')}`, x + 1.8, footerY + footerH - 1.3);

    const dueText = stay.balanceDue > 0 ? `DUE ₹${stay.balanceDue.toLocaleString('en-IN')}` : stay.isBilled ? 'BILLED' : 'PAID';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.4);
    doc.setTextColor(
      stay.balanceDue > 0 ? 185 : 4,
      stay.balanceDue > 0 ? 28 : 120,
      stay.balanceDue > 0 ? 28 : 87
    );
    doc.text(truncateText(dueText, 12), x + w - 1.8, footerY + footerH - 1.3, { align: 'right' });
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.6);
    doc.setTextColor(style.textRgb[0], style.textRgb[1], style.textRgb[2]);
    doc.text(truncateText(style.shortLabel, 18), x + w / 2, footerY + footerH - 1.3, { align: 'center' });
  }
}

function drawFloorHeading(
  doc: jsPDF,
  title: string,
  subtitle: string,
  x: number,
  y: number,
  w: number
) {
  const h = 4.8;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.roundedRect(x, y, w, h, 0.8, 0.8, 'FD');

  doc.setFillColor(15, 23, 42);
  doc.rect(x, y + 0.6, 1.4, h - 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(15, 23, 42);
  doc.text(title, x + 3.0, y + 3.3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.0);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, x + doc.getTextWidth(title) + 5.5, y + 3.3);
}

function drawLegendAndFooter(
  doc: jsPDF,
  grid: DailyRoomGrid,
  meta: GridPdfMeta,
  pageNum: number,
  totalPages: number,
  marginX: number,
  contentW: number
) {
  const legendY = 195.2;

  drawRoundedRect(doc, marginX, legendY, contentW, 4.8, 0.8, [248, 250, 252], [226, 232, 240], 0.2);

  const legendItems: { label: string; headerRgb: Rgb }[] = [
    { label: 'Available (White)', headerRgb: GRID_STATUS_META.vacant.headerRgb },
    { label: 'Check-in (Pink)', headerRgb: GRID_STATUS_META.check_in.headerRgb },
    { label: '+1D Stay (Red)', headerRgb: GRID_STATUS_META.plus_1_day.headerRgb },
    { label: '+2D BS Change (Yellow)', headerRgb: GRID_STATUS_META.plus_2_day_bs.headerRgb },
    { label: '+3D Stay (Red)', headerRgb: GRID_STATUS_META.plus_3_day.headerRgb },
    { label: '+4D BS Change (Red)', headerRgb: GRID_STATUS_META.plus_4_day_bs.headerRgb },
    { label: 'Check-Out (Orange)', headerRgb: GRID_STATUS_META.check_out.headerRgb },
  ];

  let cursorX = marginX + 3.0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.9);
  legendItems.forEach((item) => {
    doc.setFillColor(item.headerRgb[0], item.headerRgb[1], item.headerRgb[2]);
    doc.roundedRect(cursorX, legendY + 1.3, 3.0, 2.2, 0.4, 0.4, 'F');
    doc.setTextColor(51, 65, 85);
    doc.text(item.label, cursorX + 4.0, legendY + 3.0);
    cursorX += doc.getTextWidth(item.label) + 7.5;
  });

  if (grid.summary.bedsheetCount > 0) {
    doc.setTextColor(180, 83, 9);
    doc.text(`Bed Sheet Changes: ${grid.summary.bedsheetCount}`, marginX + contentW - 2.5, legendY + 3.0, {
      align: 'right',
    });
  }

  const footerY = 204.0;
  const nowStr = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    sanitizePdfText(`Printed: ${nowStr}${meta.generatedBy ? `  |  Staff: ${meta.generatedBy}` : ''}`),
    marginX + 1,
    footerY
  );

  doc.text(
    'Front Office: ____________________       Manager / MD: ____________________',
    marginX + contentW - 24,
    footerY,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text(`Page ${pageNum}/${totalPages}`, marginX + contentW - 1, footerY, { align: 'right' });
}

export function generateRoomGridPdf(
  grids: DailyRoomGrid[],
  meta: GridPdfMeta,
  options: GridBuildOptions = {}
): string {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 297;
  const marginX = 5.5;
  const contentW = pageW - marginX * 2; // 286 mm

  const cols = 8;
  const gapX = 1.8;
  const cardW = (contentW - gapX * (cols - 1)) / cols;
  const cardH = 25.4;

  grids.forEach((grid, idx) => {
    if (idx > 0) {
      doc.addPage('a4', 'landscape');
    }

    drawGridHeader(doc, grid, meta, idx + 1, grids.length, marginX, contentW);
    drawKpiStrip(doc, grid.summary, marginX, contentW, 22.0);

    let currentY = 32.2;

    grid.floors.forEach((floor) => {
      drawFloorHeading(doc, floor.floorTitle, floor.subtitle, marginX, currentY, contentW);
      currentY += 5.6;

      floor.roomRows.forEach((row) => {
        row.forEach((cell, colIdx) => {
          if (cell) {
            const cx = marginX + colIdx * (cardW + gapX);
            drawRoomCard(doc, cell, cx, currentY, cardW, cardH, options);
          }
        });
        currentY += cardH + 2.0;
      });

      currentY += 1.0;
    });

    drawLegendAndFooter(doc, grid, meta, idx + 1, grids.length, marginX, contentW);
  });

  const cleanHotel = sanitizePdfText(meta.hotelName || 'Golden-Peacock')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const firstDate = grids[0]?.date || 'grid';
  const lastDate = grids[grids.length - 1]?.date || firstDate;
  const fileName =
    grids.length === 1
      ? `${cleanHotel}-Floorwise-30-Room-Grid-${firstDate}.pdf`
      : `${cleanHotel}-Floorwise-30-Room-Grid-${firstDate}-to-${lastDate}.pdf`;

  doc.save(fileName);
  return fileName;
}
