import { FolioCharge, PmsBooking, StayFolio } from '../components/types';

export function getGstSlabRate(nightlyRate: number): number {
  const rate = Number(nightlyRate) || 0;
  if (rate >= 7500) return 0.18;
  if (rate >= 1000) return 0.05;
  return 0;
}

export function calculateNightsSafe(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1;
  const start = new Date(`${checkIn.split('T')[0]}T00:00:00`);
  const end = new Date(`${checkOut.split('T')[0]}T00:00:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Math.max(1, diff);
}

export function isInterStateGst(guestGst?: string, hotelStateCode = '19'): boolean {
  const cleaned = (guestGst || '').trim();
  if (cleaned.length < 2) return false;
  const guestCode = cleaned.slice(0, 2);
  if (!/^\d{2}$/.test(guestCode)) return false;
  return guestCode !== (hotelStateCode || '19').trim().padStart(2, '0');
}

export function formatINR(amount: number, decimals = 2): string {
  const val = Number(amount) || 0;
  return `₹${val.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function computeExtraChargesTotals(charges: FolioCharge[] = [], billType: 'GST' | 'Normal' = 'GST') {
  let subtotal = 0;
  let gst = 0;
  charges.forEach((c) => {
    const qty = Number(c.qty) || 0;
    const unit = Number(c.unit_price) || 0;
    const lineTotal = qty * unit;
    subtotal += lineTotal;
    if (billType === 'GST') {
      gst += lineTotal * ((Number(c.gst_rate) || 0) / 100);
    }
  });
  return { subtotal, gst, total: subtotal + gst };
}

/**
 * Computes the true single advance payment for a group booking.
 * - New bookings store advance on the first room row only (e.g. [1000, 0, 0] -> 1000).
 * - Legacy bookings duplicated the same advance on every room row (e.g. [1000, 1000, 1000] -> 1000).
 * - Distinct per-room advances (e.g. [500, 700] -> 1200) are summed normally.
 */
export function getGroupAdvancePayment(groupBookings: { advance_payment?: number }[]): number {
  if (!groupBookings || groupBookings.length === 0) return 0;
  if (groupBookings.length === 1) return Number(groupBookings[0].advance_payment) || 0;

  const positive = groupBookings
    .map((b) => Number(b.advance_payment) || 0)
    .filter((v) => v > 0);

  if (positive.length === 0) return 0;
  if (
    positive.length === groupBookings.length &&
    positive.every((v) => v === positive[0])
  ) {
    return positive[0];
  }
  return positive.reduce((sum, v) => sum + v, 0);
}

export function computeGroupFolioSummary(
  groupBookings: PmsBooking[],
  folio?: StayFolio,
  billType: 'GST' | 'Normal' = 'GST'
) {
  let roomSubtotal = 0;
  let roomGst = 0;

  groupBookings.forEach((b) => {
    const nights = calculateNightsSafe(b.check_in, b.check_out);
    const rate = Number(b.room_price) || 0;
    const lineSub = rate * nights;
    roomSubtotal += lineSub;
    if (billType === 'GST') {
      roomGst += lineSub * getGstSlabRate(rate);
    }
  });

  const extra = computeExtraChargesTotals(folio?.charges || [], billType);
  const initialAdvance = getGroupAdvancePayment(groupBookings);
  const ledgerPaid = (folio?.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const totalPaid = initialAdvance + ledgerPaid;

  const grossBeforeRound = roomSubtotal + roomGst + extra.subtotal + extra.gst;
  const grandTotal = Math.round(grossBeforeRound);
  const roundOff = grandTotal - grossBeforeRound;
  const balanceDue = Math.max(0, grandTotal - totalPaid);

  return {
    roomSubtotal,
    roomGst,
    extraSubtotal: extra.subtotal,
    extraGst: extra.gst,
    totalGst: roomGst + extra.gst,
    roundOff,
    grandTotal,
    initialAdvance,
    ledgerPaid,
    totalPaid,
    balanceDue,
  };
}
