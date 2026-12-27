import jsPDF from 'jspdf';

export interface HotelPolicyItem {
  number: string;
  descriptionBn: string;
  descriptionEn: string;
  icon: 'id' | 'no_pets' | 'no_food' | 'no_cancel' | 'early_checkin' | 'no_single' | 'gate' | 'pay';
  accent: 'sky' | 'pink';
  highlight?: 'pink' | 'sky';
  badgeLabel?: string;
}

// Exact 8 rules & regulations matching the Golden Peacock policy sheet
export const HOTEL_POLICIES: HotelPolicyItem[] = [
  {
    number: '01',
    descriptionBn: 'হোটেলে চেক-ইনের সময় সকল অতিথিকে আসল পরিচয়পত্র (হার্ড কপি) জমা দিতে হবে।',
    descriptionEn: 'Everyone must submit their original Identity Proof when checking into the hotel. (Hard Copy)',
    icon: 'id',
    accent: 'sky',
  },
  {
    number: '02',
    descriptionBn: 'হোটেলে কোনো পোষ্য প্রাণী রাখার অনুমতি নেই।',
    descriptionEn: 'No Pets are allowed in the hotel.',
    icon: 'no_pets',
    accent: 'pink',
  },
  {
    number: '03',
    descriptionBn: 'বাহিরের কোনো খাবার নিয়ে ভিতরে প্রবেশ নিষেধ।',
    descriptionEn: 'Outside food is not allowed in the hotel.',
    icon: 'no_food',
    accent: 'sky',
  },
  {
    number: '04',
    descriptionBn: 'কোনো ক্ষেত্রে অগ্রিম বুকিং এর টাকা ফেরত যোগ্য নয়।',
    descriptionEn: 'No Cancellation & no refund against your confirmed booking.',
    icon: 'no_cancel',
    accent: 'pink',
    highlight: 'pink',
    badgeLabel: 'IMPORTANT',
  },
  {
    number: '05',
    descriptionBn: 'সকাল ১০:৩০ এর আগে চেক-ইন করতে চাইলে অতিরিক্ত চার্জ প্রযোজ্য হবে।',
    descriptionEn: 'If you want to check in before 10:30 AM, you will have to pay an additional charge.',
    icon: 'early_checkin',
    accent: 'sky',
  },
  {
    number: '06',
    descriptionBn: 'হোটেলে একক ব্যক্তির প্রবেশ নিষেধ।',
    descriptionEn: 'Single person is not allowed in the hotel.',
    icon: 'no_single',
    accent: 'pink',
  },
  {
    number: '07',
    descriptionBn: 'মেইন গেট খোলার সময়: ভোর ৫:৩০টা  •  বন্ধের সময়: রাত ১০:৩০টা',
    descriptionEn: 'Main Gate Open Time: 5:30 a.m.   •   Main Gate Closed Time: 10:30 p.m.',
    icon: 'gate',
    accent: 'sky',
    highlight: 'sky',
    badgeLabel: 'GATE TIMINGS',
  },
  {
    number: '08',
    descriptionBn: 'হোটেলে চেক-ইনের সময় সম্পূর্ণ বকেয়া পেমেন্ট পরিশোধ করতে হবে।',
    descriptionEn: 'The amount due should be paid at the time of hotel check-in.',
    icon: 'pay',
    accent: 'pink',
    highlight: 'pink',
    badgeLabel: 'MANDATORY',
  },
];

// Single crisp A4 portrait resolution (150 DPI print-sharp ratio)
const A4_W = 1240;
const A4_H = 1754;

// Harmonized Bengali + English font pairing
const DISPLAY = '"Playfair Display", Georgia, "Times New Roman", serif';
const SANS = '"Plus Jakarta Sans", "Inter", "Segoe UI", system-ui, -apple-system, sans-serif';
const BENGALI = '"Hind Siliguri", "Noto Sans Bengali", "Kohinoor Bangla", "Nirmala UI", sans-serif';

// Cool White + Black, Pink & Sky Blue palette
const THEME = {
  bgOuter: '#F4F8FC',        // Cool ice-white backdrop
  bgCard: '#FFFFFF',         // Pure crisp paper white
  black: '#0B0F19',          // Deep obsidian black ink
  slateInk: '#1E293B',       // Crisp dark slate-black body ink
  mutedInk: '#64748B',       // Subtle cool grey caption ink
  border: '#DCE7F3',         // Cool pale slate-blue hairline
  divider: '#E2EBF4',        // Clean row divider

  // Sky Blue family
  sky: '#0EA5E9',
  skyDeep: '#0284C7',
  skyInk: '#0369A1',
  skySoft: '#E0F2FE',
  skyTint: '#F0F9FF',
  skyBorder: '#BAE6FD',

  // Pink family
  pink: '#EC4899',
  pinkDeep: '#DB2777',
  pinkInk: '#BE185D',
  pinkSoft: '#FCE7F3',
  pinkTint: '#FDF2F8',
  pinkBorder: '#F9A8D4',
};

/**
 * Ensures Bengali & English webfonts are ready before drawing to Canvas.
 */
export async function ensurePolicyFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.allSettled([
      document.fonts.load('700 26px "Hind Siliguri"'),
      document.fonts.load('600 26px "Hind Siliguri"'),
      document.fonts.load('700 26px "Noto Sans Bengali"'),
      document.fonts.load('700 22px "Plus Jakarta Sans"'),
      document.fonts.load('600 22px "Plus Jakarta Sans"'),
      document.fonts.load('800 84px "Playfair Display"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Ignore font API errors and proceed with fallbacks
  }
}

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

function drawPolicyIcon(
  ctx: CanvasRenderingContext2D,
  kind: HotelPolicyItem['icon'],
  cx: number,
  cy: number,
  color: string,
  badgeBg: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'id': {
      drawRoundRect(ctx, cx - 24, cy - 16, 48, 32, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 11, cy - 3.5, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 11, cy + 9.5, 7, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 6.5);
      ctx.lineTo(cx + 17, cy - 6.5);
      ctx.moveTo(cx + 2, cy + 0.5);
      ctx.lineTo(cx + 17, cy + 0.5);
      ctx.moveTo(cx + 2, cy + 7.5);
      ctx.lineTo(cx + 12, cy + 7.5);
      ctx.stroke();
      break;
    }
    case 'no_pets': {
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, 9.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const toes: [number, number, number][] = [
        [-12, -3, 3.8],
        [-4.5, -11.5, 3.8],
        [4.5, -11.5, 3.8],
        [12, -3, 3.8],
      ];
      toes.forEach(([dx, dy, r]) => {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        ctx.fill();
      });
      // Knockout slash in badge bg color so slash separates cleanly
      ctx.strokeStyle = badgeBg;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(cx - 21, cy - 21);
      ctx.lineTo(cx + 21, cy + 21);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 21, cy - 21);
      ctx.lineTo(cx + 21, cy + 21);
      ctx.stroke();
      break;
    }
    case 'no_food': {
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
      drawRoundRect(ctx, cx - 14, cy + 2, 16, 8, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 6, cy + 1, 8, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 7);
      ctx.lineTo(cx + 13, cy - 7);
      ctx.lineTo(cx + 11.5, cy + 10);
      ctx.lineTo(cx + 6.5, cy + 10);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 9, cy - 7);
      ctx.lineTo(cx + 11.5, cy - 13.5);
      ctx.stroke();
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(cx - 15.5, cy - 15.5);
      ctx.lineTo(cx + 15.5, cy + 15.5);
      ctx.stroke();
      break;
    }
    case 'no_cancel': {
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.moveTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.stroke();
      break;
    }
    case 'early_checkin': {
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 13);
      ctx.lineTo(cx - 7, cy - 20);
      ctx.lineTo(cx + 17, cy - 20);
      ctx.lineTo(cx + 17, cy + 20);
      ctx.lineTo(cx - 7, cy + 20);
      ctx.lineTo(cx - 7, cy + 13);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy);
      ctx.lineTo(cx + 7, cy);
      ctx.moveTo(cx - 1, cy - 7.5);
      ctx.lineTo(cx + 7.5, cy);
      ctx.lineTo(cx - 1, cy + 7.5);
      ctx.stroke();
      break;
    }
    case 'no_single': {
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 5, 0, Math.PI * 2);
      ctx.fill();
      drawRoundRect(ctx, cx - 6.5, cy - 2.5, 13, 14, 3.5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy + 10.5);
      ctx.lineTo(cx - 3, cy + 18.5);
      ctx.moveTo(cx + 3, cy + 10.5);
      ctx.lineTo(cx + 3, cy + 18.5);
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 15.5, cy - 15.5);
      ctx.lineTo(cx + 15.5, cy + 15.5);
      ctx.stroke();
      break;
    }
    case 'gate': {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy + 20);
      ctx.lineTo(cx - 20, cy - 16);
      ctx.lineTo(cx + 20, cy - 16);
      ctx.lineTo(cx + 20, cy + 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 20, cy - 16);
      ctx.lineTo(cx - 5.5, cy - 10);
      ctx.lineTo(cx - 5.5, cy + 14.5);
      ctx.lineTo(cx - 20, cy + 20);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 20, cy - 16);
      ctx.lineTo(cx + 5.5, cy - 10);
      ctx.lineTo(cx + 5.5, cy + 14.5);
      ctx.lineTo(cx + 20, cy + 20);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy + 20);
      ctx.lineTo(cx + 24, cy + 20);
      ctx.stroke();
      break;
    }
    case 'pay': {
      drawRoundRect(ctx, cx - 14, cy - 21, 28, 42, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 2, 10.5, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `800 8.5px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAY', cx, cy - 1.5);
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy + 13.5);
      ctx.lineTo(cx + 4.5, cy + 13.5);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxW: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawTrackedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  tracking: number
) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = widths.reduce((sum, w) => sum + w, 0) + tracking * Math.max(0, chars.length - 1);
  let x = cx - totalW / 2;
  ctx.textAlign = 'left';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, x, y);
    x += widths[idx] + tracking;
  });
}

function formatBrandTitle(hotelName?: string): string {
  const clean = (hotelName && hotelName !== 'LuxeStay' ? hotelName : 'Golden Peacock')
    .replace(/^HOTEL\s+/i, '')
    .trim();
  return (clean || 'Golden Peacock').toUpperCase();
}

/**
 * Renders the single-page A4 Golden Peacock Rules & Regulations sheet
 * in a cool white background with crisp black, pink & sky-blue palette
 * and harmonized Hind Siliguri (Bengali) + Plus Jakarta Sans / Playfair Display (English) fonts.
 */
export function renderHotelPoliciesCanvas(
  hotelName?: string,
  hotelPhone?: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d')!;

  const cx = A4_W / 2;

  // 1. Cool ice-white A4 background with ultra-soft sky-blue & blush-pink ambient washes
  ctx.fillStyle = THEME.bgOuter;
  ctx.fillRect(0, 0, A4_W, A4_H);

  const skyWash = ctx.createRadialGradient(160, 120, 40, 160, 120, 680);
  skyWash.addColorStop(0, 'rgba(14, 165, 233, 0.12)');
  skyWash.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = skyWash;
  ctx.fillRect(0, 0, A4_W, A4_H);

  const pinkWash = ctx.createRadialGradient(A4_W - 140, A4_H - 180, 40, A4_W - 140, A4_H - 180, 700);
  pinkWash.addColorStop(0, 'rgba(236, 72, 153, 0.10)');
  pinkWash.addColorStop(1, 'rgba(236, 72, 153, 0)');
  ctx.fillStyle = pinkWash;
  ctx.fillRect(0, 0, A4_W, A4_H);

  // 2. Crisp pure-white elevated A4 card surface
  const cardX = 44;
  const cardY = 44;
  const cardW = A4_W - 88;
  const cardH = A4_H - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(11, 15, 25, 0.06)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = THEME.bgCard;
  ctx.fill();
  ctx.restore();

  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.strokeStyle = THEME.border;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Clip top gradient accent bar to card corners
  ctx.save();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();
  const topGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  topGrad.addColorStop(0, THEME.sky);
  topGrad.addColorStop(0.5, THEME.black);
  topGrad.addColorStop(1, THEME.pink);
  ctx.fillStyle = topGrad;
  ctx.fillRect(cardX, cardY, cardW, 14);
  ctx.restore();

  // 3. Editorial Header Section
  let headerY = cardY + 54;

  // Eyebrow micro-label
  ctx.fillStyle = THEME.skyDeep;
  ctx.font = `700 17px ${SANS}`;
  ctx.textBaseline = 'middle';
  drawTrackedCenteredText(ctx, 'WELCOME TO', cx, headerY + 8, 6);
  headerY += 32;

  // Display Brand Name in obsidian black Playfair Display
  const brandTitle = formatBrandTitle(hotelName);
  ctx.fillStyle = THEME.black;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `900 72px ${DISPLAY}`;
  ctx.fillText(brandTitle, cx, headerY);
  headerY += 86;

  // Subtle decorative pink / black / sky diamond divider
  const lineHalf = 220;
  ctx.strokeStyle = THEME.skyBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - lineHalf, headerY);
  ctx.lineTo(cx - 24, headerY);
  ctx.stroke();

  ctx.strokeStyle = THEME.pinkBorder;
  ctx.beginPath();
  ctx.moveTo(cx + 24, headerY);
  ctx.lineTo(cx + lineHalf, headerY);
  ctx.stroke();

  ctx.fillStyle = THEME.pink;
  ctx.beginPath();
  ctx.moveTo(cx, headerY - 7);
  ctx.lineTo(cx + 7, headerY);
  ctx.lineTo(cx, headerY + 7);
  ctx.lineTo(cx - 7, headerY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = THEME.sky;
  ctx.beginPath();
  ctx.arc(cx - 24, headerY, 3.5, 0, Math.PI * 2);
  ctx.arc(cx + 24, headerY, 3.5, 0, Math.PI * 2);
  ctx.fill();

  headerY += 26;

  // Sharp Black RULES & REGULATIONS Pill Banner
  const bannerW = 680;
  const bannerH = 58;
  const bannerX = cx - bannerW / 2;
  drawRoundRect(ctx, bannerX, headerY, bannerW, bannerH, 12);
  ctx.fillStyle = THEME.black;
  ctx.fill();

  // Thin sky-blue left dot & pink right dot inside banner
  ctx.fillStyle = THEME.sky;
  ctx.beginPath();
  ctx.arc(bannerX + 26, headerY + bannerH / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = THEME.pink;
  ctx.beginPath();
  ctx.arc(bannerX + bannerW - 26, headerY + bannerH / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 25px ${SANS}`;
  ctx.textBaseline = 'middle';
  drawTrackedCenteredText(ctx, 'RULES & REGULATIONS', cx, headerY + bannerH / 2 + 1, 6.2);
  headerY += bannerH + 22;

  // Harmonized Bengali subtitle in deep pink
  ctx.fillStyle = THEME.pinkDeep;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 26px ${BENGALI}`;
  ctx.fillText('হোটেলের নিয়মাবলী ও গুরুত্বপূর্ণ শর্তাবলী', cx, headerY);
  headerY += 48;

  // Hairline gradient divider below header
  const subGrad = ctx.createLinearGradient(cardX + 56, headerY, cardX + cardW - 56, headerY);
  subGrad.addColorStop(0, THEME.sky);
  subGrad.addColorStop(0.5, THEME.border);
  subGrad.addColorStop(1, THEME.pink);
  ctx.strokeStyle = subGrad;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 56, headerY);
  ctx.lineTo(cardX + cardW - 56, headerY);
  ctx.stroke();

  // 4. Policy Rows — balanced to fill exactly ONE crisp A4 portrait page
  const listTop = headerY + 22;
  const footerH = 92;
  const listBottom = cardY + cardH - footerH - 18;
  const totalListH = listBottom - listTop;
  const rowGap = 12;
  const rowH = Math.floor((totalListH - rowGap * (HOTEL_POLICIES.length - 1)) / HOTEL_POLICIES.length);

  const rowX = cardX + 54;
  const rowW = cardW - 108;
  const badgeRadius = 40;
  const badgeCx = rowX + 26 + badgeRadius;
  const textX = badgeCx + badgeRadius + 28;

  HOTEL_POLICIES.forEach((policy, idx) => {
    const ry = listTop + idx * (rowH + rowGap);
    const rowCy = ry + rowH / 2;
    const isPink = policy.accent === 'pink';
    const iconColor = isPink ? THEME.pinkInk : THEME.skyInk;
    const iconRing = isPink ? THEME.pink : THEME.sky;
    const iconBg = isPink ? THEME.pinkSoft : THEME.skySoft;

    // Semantic card styling for highlighted rows vs crisp white clean rows
    if (policy.highlight === 'pink') {
      drawRoundRect(ctx, rowX, ry, rowW, rowH, 16);
      ctx.fillStyle = THEME.pinkTint;
      ctx.fill();
      ctx.strokeStyle = THEME.pinkBorder;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Bold left vertical pink accent bar
      drawRoundRect(ctx, rowX, ry + 14, 7, rowH - 28, 3.5);
      ctx.fillStyle = THEME.pink;
      ctx.fill();
    } else if (policy.highlight === 'sky') {
      drawRoundRect(ctx, rowX, ry, rowW, rowH, 16);
      ctx.fillStyle = THEME.skyTint;
      ctx.fill();
      ctx.strokeStyle = THEME.skyBorder;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Bold left vertical sky-blue accent bar
      drawRoundRect(ctx, rowX, ry + 14, 7, rowH - 28, 3.5);
      ctx.fillStyle = THEME.sky;
      ctx.fill();
    } else {
      // Pure white subtle card feel with clean bottom divider
      drawRoundRect(ctx, rowX, ry, rowW, rowH, 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#EEF3F9';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Icon circle badge
    ctx.save();
    ctx.fillStyle = iconBg;
    ctx.beginPath();
    ctx.arc(badgeCx, rowCy, badgeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = iconRing;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    drawPolicyIcon(ctx, policy.icon, badgeCx, rowCy, iconColor, iconBg);

    // Optional crisp badge label on top right (IMPORTANT / MANDATORY / GATE TIMINGS)
    let rightInset = 24;
    if (policy.badgeLabel) {
      ctx.font = `800 12.5px ${SANS}`;
      const labelW = ctx.measureText(policy.badgeLabel).width + 22;
      const labelH = 26;
      const lx = rowX + rowW - labelW - 18;
      const ly = ry + 14;
      drawRoundRect(ctx, lx, ly, labelW, labelH, 6);
      ctx.fillStyle = policy.highlight === 'pink' ? THEME.pinkDeep : THEME.skyDeep;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(policy.badgeLabel, lx + labelW / 2, ly + labelH / 2 + 0.5);
      rightInset = labelW + 30;
    }

    // Reserve clean width for Bengali + English text block (extra breathing room on tagged rows)
    const maxTextW = rowX + rowW - textX - rightInset;
    const bnFontSize = 25.5;
    const enFontSize = 21;

    ctx.font = `700 ${bnFontSize}px ${BENGALI}`;
    const bnLines = wrapTextLines(ctx, policy.descriptionBn, maxTextW).slice(0, 2);

    ctx.font = `600 ${enFontSize}px ${SANS}`;
    const enLines = wrapTextLines(ctx, policy.descriptionEn, rowX + rowW - textX - 24).slice(0, 2);

    // Extra vertical clearance so Bengali ascenders/descenders (কার/ফলা) look sharp and airy
    const numPillH = 24;
    const bnLineH = 36;
    const enLineH = 29;
    const gapNumToBn = 7;
    const gapBnToEn = 6;
    const blockH = numPillH + gapNumToBn + bnLines.length * bnLineH + gapBnToEn + enLines.length * enLineH;
    let ty = rowCy - blockH / 2;

    // Tiny crisp policy index pill (01–08)
    const pillW = 42;
    drawRoundRect(ctx, textX, ty, pillW, numPillH, 6);
    ctx.fillStyle = THEME.black;
    ctx.fill();
    ctx.fillStyle = isPink ? '#FBCFE8' : '#BAE6FD';
    ctx.font = `800 13.5px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(policy.number, textX + pillW / 2, ty + numPillH / 2 + 0.5);

    // Subtle colored label beside rule number
    ctx.textAlign = 'left';
    ctx.fillStyle = isPink ? THEME.pinkDeep : THEME.skyDeep;
    ctx.font = `700 12.5px ${SANS}`;
    ctx.fillText(isPink ? 'POLICY RULE' : 'GUEST GUIDELINE', textX + pillW + 12, ty + numPillH / 2 + 0.5);
    ty += numPillH + gapNumToBn;

    // Bengali text — rich obsidian black (or deep pink for critical policies)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = policy.highlight === 'pink' ? THEME.pinkInk : THEME.black;
    ctx.font = `700 ${bnFontSize}px ${BENGALI}`;
    bnLines.forEach((line) => {
      ctx.fillText(line, textX, ty);
      ty += bnLineH;
    });

    ty += gapBnToEn;

    // English text directly beneath — crisp slate-black Plus Jakarta Sans
    ctx.fillStyle = THEME.slateInk;
    ctx.font = `600 ${enFontSize}px ${SANS}`;
    enLines.forEach((line) => {
      ctx.fillText(line, textX, ty);
      ty += enLineH;
    });
  });

  // 5. Sleek Black Footer Bar with Sky-Blue & Pink accents
  const footerX = cardX + 54;
  const footerY = cardY + cardH - footerH;
  const footerW = cardW - 108;
  drawRoundRect(ctx, footerX, footerY, footerW, 64, 14);
  ctx.fillStyle = THEME.black;
  ctx.fill();

  // Accent bar line right on top edge of footer
  const footGrad = ctx.createLinearGradient(footerX, footerY, footerX + footerW, footerY);
  footGrad.addColorStop(0, THEME.sky);
  footGrad.addColorStop(1, THEME.pink);
  ctx.fillStyle = footGrad;
  ctx.fillRect(footerX + 18, footerY, footerW - 36, 4);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (hotelPhone) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 18.5px ${BENGALI}`;
    ctx.fillText(
      `আপনার সহযোগিতার জন্য ধন্যবাদ  •  Thank you for your cooperation`,
      cx,
      footerY + 24
    );
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 15.5px ${SANS}`;
    ctx.fillText(`Front Desk: ${hotelPhone}`, cx, footerY + 47);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 19.5px ${BENGALI}`;
    ctx.fillText(
      `আপনার সহযোগিতার জন্য ধন্যবাদ  •  Thank you for your cooperation`,
      cx,
      footerY + 34
    );
  }

  return canvas;
}

/**
 * Append the single crisp A4 portrait Hotel Policies page to booking confirmation PDFs ONLY.
 */
export function appendHotelPoliciesPageToPdf(
  doc: jsPDF,
  hotelName?: string,
  hotelPhone?: string
): void {
  const canvas = renderHotelPoliciesCanvas(hotelName, hotelPhone);
  doc.addPage([210, 297], 'portrait');
  doc.addImage(canvas.toDataURL('image/png', 0.96), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
}

/**
 * Download standalone A4 Hotel Policies PDF (waits for Bengali & English fonts to load).
 */
export async function downloadHotelPoliciesPdf(
  hotelName?: string,
  hotelPhone?: string
): Promise<string> {
  await ensurePolicyFontsLoaded();
  const canvas = renderHotelPoliciesCanvas(hotelName, hotelPhone);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [210, 297] });
  doc.addImage(canvas.toDataURL('image/png', 0.96), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  const slug = (hotelName || 'Hotel').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Hotel';
  const filename = `${slug}_Rules_and_Regulations.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Download standalone A4 Hotel Policies PNG image (waits for Bengali & English fonts to load).
 */
export async function downloadHotelPoliciesPng(
  hotelName?: string,
  hotelPhone?: string
): Promise<string> {
  await ensurePolicyFontsLoaded();
  const canvas = renderHotelPoliciesCanvas(hotelName, hotelPhone);
  const slug = (hotelName || 'Hotel').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Hotel';
  const filename = `${slug}_Rules_and_Regulations.png`;
  const url = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return filename;
}

/**
 * Bilingual WhatsApp text matching the exact 8 rules & regulations.
 */
export function buildHotelPoliciesWhatsAppText(): string {
  const lines = [
    `*GOLDEN PEACOCK — RULES & REGULATIONS*`,
    ...HOTEL_POLICIES.map(
      (p) => `${p.number}. ${p.descriptionBn}\n    ${p.descriptionEn}`
    ),
  ];
  return lines.join('\n');
}
