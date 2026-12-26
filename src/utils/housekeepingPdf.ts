import jsPDF from 'jspdf';

export type HousekeepingExportCategory = 'checkout' | 'bedsheet' | 'service';

export interface HousekeepingExportItem {
  category: HousekeepingExportCategory;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  departureTime: string;
  adults: number;
  children: number;
  dayNumber: number;
  totalNights: number;
  isDone?: boolean;
}

export interface HousekeepingExportData {
  hotelName: string;
  date: string;
  formattedDate: string;
  weekday: string;
  checkouts: HousekeepingExportItem[];
  bedsheets: HousekeepingExportItem[];
  services: HousekeepingExportItem[];
}

const A4_W = 1654;
const A4_H = 2339;
const OUTER_PAD = 34;
const MARGIN = 60;
const CONTENT_W = A4_W - MARGIN * 2; // 1534 px
const FONT = '"Plus Jakarta Sans", "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

interface CategoryTheme {
  id: HousekeepingExportCategory;
  title: string;
  badgeText: string;
  shortLabel: string;
  solid: string;
  dark: string;
  soft: string;
  tint: string;
  border: string;
  emptyText: string;
}

const THEMES: Record<HousekeepingExportCategory, CategoryTheme> = {
  checkout: {
    id: 'checkout',
    title: 'CHECK-OUT ROOMS',
    badgeText: 'FULL CLEANING',
    shortLabel: 'CHECK-OUT',
    solid: '#e11d48',
    dark: '#9f1239',
    soft: '#fff1f2',
    tint: '#ffe4e6',
    border: '#fb7185',
    emptyText: 'No check-out rooms scheduled',
  },
  bedsheet: {
    id: 'bedsheet',
    title: 'BED SHEET CHANGE (DAY 3+)',
    badgeText: 'SHEET & TOWELS',
    shortLabel: 'BED SHEET',
    solid: '#d97706',
    dark: '#92400e',
    soft: '#fffbeb',
    tint: '#fef3c7',
    border: '#fbbf24',
    emptyText: 'No bed sheet changes due',
  },
  service: {
    id: 'service',
    title: 'ROOM SERVICE / STAYOVER',
    badgeText: 'DAILY CLEAN',
    shortLabel: 'ROOM SERVICE',
    solid: '#059669',
    dark: '#065f46',
    soft: '#ecfdf5',
    tint: '#d1fae5',
    border: '#34d399',
    emptyText: 'No daily room service scheduled',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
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

function shortDM(iso: string): string {
  const clean = String(iso || '').split('T')[0];
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mo = months[Number(m[2]) - 1] || m[2];
  return `${m[3]} ${mo}`;
}

function formatOccupancy(item: HousekeepingExportItem): string {
  const parts: string[] = [];
  if (item.adults > 0) parts.push(`${item.adults}A`);
  if (item.children > 0) parts.push(`${item.children}C`);
  return parts.join(' ');
}

function drawRoomChipsWrapped(
  ctx: CanvasRenderingContext2D,
  roomNumbers: string[],
  x: number,
  y: number,
  maxW: number,
  maxLines: number,
  theme: CategoryTheme
): number {
  if (roomNumbers.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 18px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('None', x, y + 16);
    return 32;
  }

  const chipH = 31;
  const gapX = 7;
  const gapY = 7;
  const padX = 10;
  ctx.font = `800 19px ${FONT}`;
  let cx = x;
  let cy = y;
  let line = 1;

  for (let i = 0; i < roomNumbers.length; i++) {
    const label = roomNumbers[i];
    const chipW = Math.max(46, Math.ceil(ctx.measureText(label).width) + padX * 2);

    if (cx + chipW > x + maxW && cx > x) {
      if (line >= maxLines) {
        const remaining = roomNumbers.length - i;
        const moreText = `+${remaining}`;
        const moreW = Math.ceil(ctx.measureText(moreText).width) + padX * 2;
        if (cx + moreW <= x + maxW) {
          drawRoundedRect(ctx, cx, cy, moreW, chipH, 7);
          ctx.fillStyle = theme.dark;
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(moreText, cx + moreW / 2, cy + chipH / 2 + 1);
        }
        break;
      }
      line++;
      cx = x;
      cy += chipH + gapY;
    }

    drawRoundedRect(ctx, cx, cy, chipW, chipH, 7);
    ctx.fillStyle = theme.solid;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + chipW / 2, cy + chipH / 2 + 1);
    cx += chipW + gapX;
  }

  return line * chipH + (line - 1) * gapY;
}

interface SectionPlan {
  theme: CategoryTheme;
  items: HousekeepingExportItem[];
  cols: number;
  rows: number;
  cardH: number;
  gap: number;
  headerH: number;
  pad: number;
  emptyH: number;
  totalH: number;
}

function planSectionHeights(
  sections: { theme: CategoryTheme; items: HousekeepingExportItem[] }[],
  availableH: number
): SectionPlan[] {
  const sectionGap = 22;
  const usableH = availableH - sectionGap * (sections.length - 1);

  const tryBuild = (density: number): SectionPlan[] => {
    const headerH = density >= 3 ? 52 : density === 2 ? 58 : 66;
    const pad = density >= 3 ? 12 : density === 2 ? 16 : 18;
    const gap = density >= 3 ? 9 : density === 2 ? 11 : 13;
    const emptyH = density >= 3 ? 46 : 56;
    const targetCardH = density === 0 ? 112 : density === 1 ? 92 : density === 2 ? 76 : density === 3 ? 64 : 56;

    return sections.map(({ theme, items }) => {
      if (items.length === 0) {
        return {
          theme,
          items,
          cols: 1,
          rows: 0,
          cardH: 0,
          gap,
          headerH,
          pad,
          emptyH,
          totalH: headerH + emptyH,
        };
      }
      const cols =
        density >= 4
          ? 4
          : density >= 2
          ? items.length <= 2
            ? 2
            : 3
          : items.length === 1
          ? 2
          : items.length <= 4
          ? 2
          : 3;
      const rows = Math.ceil(items.length / cols);
      const totalH = headerH + pad * 2 + rows * targetCardH + Math.max(0, rows - 1) * gap;
      return { theme, items, cols, rows, cardH: targetCardH, gap, headerH, pad, emptyH, totalH };
    });
  };

  for (let d = 0; d <= 4; d++) {
    const plans = tryBuild(d);
    const sum = plans.reduce((s, p) => s + p.totalH, 0);
    if (sum <= usableH) return plans;
  }

  // Ultra-dense fallback: compress cardH proportionally so EVERYTHING always fits on 1 A4 page
  const plans = tryBuild(4);
  const fixedH = plans.reduce((s, p) => {
    if (p.items.length === 0) return s + p.totalH;
    return s + p.headerH + p.pad * 2 + Math.max(0, p.rows - 1) * p.gap;
  }, 0);
  const totalRows = plans.reduce((s, p) => s + p.rows, 0);
  const fittedCardH = Math.max(38, Math.floor((usableH - fixedH) / Math.max(1, totalRows)));

  return plans.map((p) => {
    if (p.items.length === 0) return p;
    return {
      ...p,
      cardH: fittedCardH,
      totalH: p.headerH + p.pad * 2 + p.rows * fittedCardH + Math.max(0, p.rows - 1) * p.gap,
    };
  });
}

export function renderHousekeepingCanvas(data: HousekeepingExportData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  // Clean crisp white A4 sheet
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Outer card frame
  drawRoundedRect(ctx, OUTER_PAD, OUTER_PAD, A4_W - OUTER_PAD * 2, A4_H - OUTER_PAD * 2, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Clip tri-color top accent stripe
  ctx.save();
  drawRoundedRect(ctx, OUTER_PAD, OUTER_PAD, A4_W - OUTER_PAD * 2, A4_H - OUTER_PAD * 2, 18);
  ctx.clip();
  const stripeW = (A4_W - OUTER_PAD * 2) / 3;
  ctx.fillStyle = THEMES.checkout.solid;
  ctx.fillRect(OUTER_PAD, OUTER_PAD, stripeW, 14);
  ctx.fillStyle = THEMES.bedsheet.solid;
  ctx.fillRect(OUTER_PAD + stripeW, OUTER_PAD, stripeW, 14);
  ctx.fillStyle = THEMES.service.solid;
  ctx.fillRect(OUTER_PAD + stripeW * 2, OUTER_PAD, stripeW + 2, 14);
  ctx.restore();

  // Header
  let y = OUTER_PAD + 38;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 38px ${FONT}`;
  ctx.fillText(truncateText(ctx, (data.hotelName || 'HOTEL').toUpperCase(), 920), MARGIN, y);

  ctx.fillStyle = '#475569';
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText('DAILY HOUSEKEEPING SHEET  •  ROOM CLEANING PLAN', MARGIN, y + 48);

  // Prominent date pill on right
  const dateBoxW = 390;
  const dateBoxH = 78;
  const dateBoxX = A4_W - MARGIN - dateBoxW;
  drawRoundedRect(ctx, dateBoxX, y - 2, dateBoxW, dateBoxH, 14);
  ctx.fillStyle = '#0f172a';
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(data.weekday.toUpperCase(), dateBoxX + dateBoxW / 2, y + 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${FONT}`;
  ctx.fillText(data.formattedDate, dateBoxX + dateBoxW / 2, y + 32);

  y += 98;

  // Color Legend Strip (3 bold KPI Summary Cards with Highlighted Room Numbers)
  const totalTasks = data.checkouts.length + data.bedsheets.length + data.services.length;
  const cardGap = 18;
  const kpiW = (CONTENT_W - cardGap * 2) / 3;
  const kpiH = 164;
  const kpiOrder: { theme: CategoryTheme; items: HousekeepingExportItem[] }[] = [
    { theme: THEMES.checkout, items: data.checkouts },
    { theme: THEMES.bedsheet, items: data.bedsheets },
    { theme: THEMES.service, items: data.services },
  ];

  kpiOrder.forEach(({ theme, items }, idx) => {
    const kx = MARGIN + idx * (kpiW + cardGap);

    drawRoundedRect(ctx, kx, y, kpiW, kpiH, 14);
    ctx.fillStyle = theme.soft;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Solid color left strip
    ctx.save();
    drawRoundedRect(ctx, kx, y, kpiW, kpiH, 14);
    ctx.clip();
    ctx.fillStyle = theme.solid;
    ctx.fillRect(kx, y, 10, kpiH);
    ctx.restore();

    // Label + Count
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = theme.dark;
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText(theme.shortLabel, kx + 24, y + 16);

    ctx.textAlign = 'right';
    ctx.fillStyle = theme.solid;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText(String(items.length), kx + kpiW - 20, y + 8);

    ctx.fillStyle = theme.dark;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(items.length === 1 ? 'ROOM' : 'ROOMS', kx + kpiW - 20, y + 54);

    // Subtle divider
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(kx + 22, y + 73);
    ctx.lineTo(kx + kpiW - 18, y + 73);
    ctx.stroke();

    // Quick Highlighted Room Number Pills
    drawRoomChipsWrapped(
      ctx,
      items.map((it) => it.roomNumber),
      kx + 22,
      y + 84,
      kpiW - 40,
      2,
      theme
    );
  });

  y += kpiH + 26;

  // Footer reservation
  const footerH = 126;
  const footerY = A4_H - OUTER_PAD - footerH;
  const availableSectionH = footerY - y - 16;

  const plans = planSectionHeights(kpiOrder, availableSectionH);

  plans.forEach((plan) => {
    const { theme, items, cols, cardH, gap, headerH, pad, emptyH, totalH } = plan;

    // Section container
    drawRoundedRect(ctx, MARGIN, y, CONTENT_W, totalH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Section solid color header band
    ctx.save();
    drawRoundedRect(ctx, MARGIN, y, CONTENT_W, totalH, 14);
    ctx.clip();
    ctx.fillStyle = theme.solid;
    ctx.fillRect(MARGIN, y, CONTENT_W, headerH);
    ctx.restore();

    // Header text
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${headerH >= 60 ? 25 : 22}px ${FONT}`;
    ctx.fillText(theme.title, MARGIN + 22, y + headerH / 2 + 1);

    // Badge on right of header
    const pillText = `${items.length} ${items.length === 1 ? 'ROOM' : 'ROOMS'}  •  ${theme.badgeText}`;
    ctx.font = `700 16px ${FONT}`;
    const pillW = Math.ceil(ctx.measureText(pillText).width) + 30;
    const pillH = Math.min(34, headerH - 18);
    drawRoundedRect(ctx, MARGIN + CONTENT_W - pillW - 18, y + (headerH - pillH) / 2, pillW, pillH, 999);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, MARGIN + CONTENT_W - pillW / 2 - 18, y + headerH / 2 + 1);

    const bodyY = y + headerH;

    if (items.length === 0) {
      ctx.fillStyle = theme.soft;
      ctx.fillRect(MARGIN + 2, bodyY, CONTENT_W - 4, emptyH - 2);
      ctx.fillStyle = '#64748b';
      ctx.font = `600 19px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(theme.emptyText, MARGIN + CONTENT_W / 2, bodyY + emptyH / 2);
    } else {
      const innerW = CONTENT_W - pad * 2;
      const cardW = (innerW - gap * (cols - 1)) / cols;
      const compact = cardH <= 68;
      const ultraCompact = cardH <= 50;

      items.forEach((item, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = MARGIN + pad + col * (cardW + gap);
        const cy = bodyY + pad + row * (cardH + gap);

        // Card background
        drawRoundedRect(ctx, cx, cy, cardW, cardH, compact ? 9 : 12);
        ctx.fillStyle = item.isDone ? '#f1f5f9' : theme.soft;
        ctx.fill();
        ctx.strokeStyle = item.isDone ? '#cbd5e1' : theme.border;
        ctx.lineWidth = item.isDone ? 1.5 : 2;
        ctx.stroke();

        // Highlighted solid Room Number Badge on the left
        const roomBoxW = ultraCompact ? 82 : compact ? 98 : 118;
        const roomBoxPad = ultraCompact ? 5 : 7;
        const rbX = cx + roomBoxPad;
        const rbY = cy + roomBoxPad;
        const rbH = cardH - roomBoxPad * 2;

        drawRoundedRect(ctx, rbX, rbY, roomBoxW, rbH, compact ? 7 : 9);
        ctx.fillStyle = item.isDone ? '#64748b' : theme.solid;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        if (!ultraCompact && rbH >= 52) {
          ctx.globalAlpha = 0.85;
          ctx.font = `700 ${compact ? 11 : 12}px ${FONT}`;
          ctx.fillText('ROOM', rbX + roomBoxW / 2, rbY + rbH * 0.27);
          ctx.globalAlpha = 1;
          ctx.font = `800 ${compact ? 26 : cardH >= 100 ? 34 : 30}px ${FONT}`;
          ctx.fillText(truncateText(ctx, item.roomNumber, roomBoxW - 10), rbX + roomBoxW / 2, rbY + rbH * 0.64);
        } else {
          ctx.font = `800 ${ultraCompact ? 21 : 24}px ${FONT}`;
          ctx.fillText(truncateText(ctx, item.roomNumber, roomBoxW - 8), rbX + roomBoxW / 2, rbY + rbH / 2 + 1);
        }

        // Manual tick box on right edge for staff pen check-off
        const tickSize = ultraCompact ? 22 : compact ? 26 : 30;
        const tickX = cx + cardW - tickSize - (compact ? 10 : 14);
        const tickY = cy + (cardH - tickSize) / 2;
        drawRoundedRect(ctx, tickX, tickY, tickSize, tickSize, 6);
        if (item.isDone) {
          ctx.fillStyle = '#059669';
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tickX + tickSize * 0.22, tickY + tickSize * 0.52);
          ctx.lineTo(tickX + tickSize * 0.44, tickY + tickSize * 0.74);
          ctx.lineTo(tickX + tickSize * 0.78, tickY + tickSize * 0.28);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = theme.dark;
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Middle details column
        const textX = rbX + roomBoxW + (compact ? 11 : 15);
        const textMaxW = Math.max(40, tickX - textX - 10);
        const occ = formatOccupancy(item);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        // Line 1: Room type + Day / Time tag
        const primaryLabel = truncateText(ctx, item.roomType || 'Room', textMaxW);
        ctx.fillStyle = item.isDone ? '#64748b' : '#0f172a';
        ctx.font = `800 ${ultraCompact ? 14 : compact ? 16 : cardH >= 100 ? 20 : 18}px ${FONT}`;

        if (ultraCompact) {
          const shortInfo =
            item.category === 'checkout'
              ? item.departureTime || 'OUT'
              : `D${item.dayNumber}${occ ? ` · ${occ}` : ''}`;
          ctx.fillText(truncateText(ctx, `${primaryLabel} (${shortInfo})`, textMaxW), textX, cy + cardH / 2 + 1);
        } else {
          ctx.fillText(primaryLabel, textX, cy + cardH * (cardH >= 100 ? 0.28 : 0.30));

          // Line 2: Category instruction + Occupancy / Date
          const noteText =
            item.category === 'checkout'
              ? `${item.departureTime ? `Dep ${item.departureTime}` : 'Check-out'}${occ ? `  •  ${occ}` : ''}`
              : item.category === 'bedsheet'
              ? `Day ${item.dayNumber} · Change Sheet${occ ? `  •  ${occ}` : ''}`
              : `Day ${item.dayNumber} · Stayover${occ ? `  •  ${occ}` : ''}`;

          ctx.fillStyle = item.isDone ? '#64748b' : theme.dark;
          ctx.font = `700 ${compact ? 13 : cardH >= 100 ? 16 : 15}px ${FONT}`;
          ctx.fillText(truncateText(ctx, noteText, textMaxW), textX, cy + cardH * (cardH >= 100 ? 0.54 : 0.64));

          // Line 3: Stay dates when room card has plenty of height
          if (cardH >= 86) {
            ctx.fillStyle = '#475569';
            ctx.font = `600 ${cardH >= 100 ? 15 : 13}px ${FONT}`;
            ctx.fillText(
              truncateText(ctx, `${shortDM(item.checkIn)} → ${shortDM(item.checkOut)}`, textMaxW),
              textX,
              cy + cardH * 0.78
            );
          }
        }
      });
    }

    y += totalH + 22;
  });

  // Footer with Total Summary + Manual Sign-off lines
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN, footerY + 6);
  ctx.lineTo(A4_W - MARGIN, footerY + 6);
  ctx.stroke();

  // Left: Total & Color Key
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(`TOTAL TASKS: ${totalTasks} ${totalTasks === 1 ? 'ROOM' : 'ROOMS'}`, MARGIN, footerY + 24);

  // Small legend dots
  const legendItems = [
    { color: THEMES.checkout.solid, label: `Check-out (${data.checkouts.length})` },
    { color: THEMES.bedsheet.solid, label: `Bed Sheet (${data.bedsheets.length})` },
    { color: THEMES.service.solid, label: `Service (${data.services.length})` },
  ];
  let lx = MARGIN;
  ctx.font = `700 17px ${FONT}`;
  ctx.textBaseline = 'middle';
  legendItems.forEach((lg) => {
    ctx.beginPath();
    ctx.arc(lx + 7, footerY + 72, 7, 0, Math.PI * 2);
    ctx.fillStyle = lg.color;
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillText(lg.label, lx + 20, footerY + 72);
    lx += ctx.measureText(lg.label).width + 44;
  });

  // Right: Manual signature boxes (blank lines — never auto-signed)
  const sigW = 240;
  const sigGap = 36;
  const sig2X = A4_W - MARGIN - sigW;
  const sig1X = sig2X - sigGap - sigW;
  const lineY = footerY + 70;

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sig1X, lineY);
  ctx.lineTo(sig1X + sigW, lineY);
  ctx.moveTo(sig2X, lineY);
  ctx.lineTo(sig2X + sigW, lineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#475569';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText('Housekeeping Staff Sign', sig1X + sigW / 2, lineY + 10);
  ctx.fillText('Supervisor Verified', sig2X + sigW / 2, lineY + 10);

  return canvas;
}

export async function downloadHousekeepingPhoto(data: HousekeepingExportData): Promise<string> {
  const canvas = renderHousekeepingCanvas(data);
  const url = canvas.toDataURL('image/png', 1.0);
  const filename = `Housekeeping_${data.date}.png`;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

export async function downloadHousekeepingPdf(data: HousekeepingExportData): Promise<string> {
  const canvas = renderHousekeepingCanvas(data);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const dataUrl = canvas.toDataURL('image/png', 0.96);
  doc.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  const filename = `Housekeeping_${data.date}.pdf`;
  doc.save(filename);
  return filename;
}

export async function buildHousekeepingShareFile(
  data: HousekeepingExportData
): Promise<{ files: File[]; summaryText: string }> {
  const canvas = renderHousekeepingCanvas(data);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  const files: File[] = [];
  if (blob) {
    files.push(new File([blob], `Housekeeping_${data.date}.png`, { type: 'image/png' }));
  }

  const fmtList = (items: HousekeepingExportItem[]) =>
    items.length > 0 ? items.map((i) => i.roomNumber).join(', ') : 'None';

  const summaryText = [
    `*${data.hotelName || 'Hotel'} — Housekeeping Sheet*`,
    `Date: ${data.formattedDate} (${data.weekday})`,
    `Check-Out (${data.checkouts.length}): ${fmtList(data.checkouts)}`,
    `Bed Sheet Day 3 (${data.bedsheets.length}): ${fmtList(data.bedsheets)}`,
    `Room Service (${data.services.length}): ${fmtList(data.services)}`,
  ].join('\n');

  return { files, summaryText };
}
