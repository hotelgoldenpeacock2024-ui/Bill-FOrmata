import React, { useMemo, useState } from 'react';
import { X, Plus, Trash2, Printer, FileText, CreditCard, Receipt, Settings } from 'lucide-react';
import {
  ChargeCategory,
  FolioCharge,
  FolioPayment,
  PaymentMethod,
  PmsBooking,
  StayFolio,
} from './types';
import { calculateNightsSafe, computeGroupFolioSummary, formatINR } from '../utils/gst';

interface StayFolioDrawerProps {
  groupBookings: PmsBooking[];
  folio?: StayFolio;
  formatDate: (d: string | Date) => string;
  saving?: boolean;
  onClose: () => void;
  onSaveFolio: (bookingKey: string, nextFolio: StayFolio) => Promise<void>;
  onGenerateNormalBill: (leadBooking: PmsBooking, group: PmsBooking[], folio?: StayFolio) => void;
  onGenerateGstBill: (leadBooking: PmsBooking, group: PmsBooking[], folio?: StayFolio) => void;
  onGenerateMoneyReceipt: (
    leadBooking: PmsBooking,
    group: PmsBooking[],
    folio: StayFolio | undefined,
    mode: 'GST' | 'Normal'
  ) => void;
  onEditGuest: (booking: PmsBooking) => void;
}

const CHARGE_CATEGORIES: ChargeCategory[] = [
  'Room Service',
  'Laundry',
  'Extra Bed',
  'Early Check-in',
  'Late Check-out',
  'Parking',
  'Transport',
  'Other',
];

const PAYMENT_METHODS: PaymentMethod[] = ['UPI', 'Cash', 'Card', 'Bank Transfer'];

export const StayFolioDrawer: React.FC<StayFolioDrawerProps> = ({
  groupBookings,
  folio,
  formatDate,
  saving = false,
  onClose,
  onSaveFolio,
  onGenerateNormalBill,
  onGenerateGstBill,
  onGenerateMoneyReceipt,
  onEditGuest,
}) => {
  const lead = groupBookings[0];
  const bookingKey = lead?.booking_id || String(lead?.id || '');
  const charges = folio?.charges || [];
  const payments = folio?.payments || [];

  const [tab, setTab] = useState<'summary' | 'charges' | 'payments'>('summary');
  const [billPreviewMode, setBillPreviewMode] = useState<'GST' | 'Normal'>('GST');

  // Add charge form
  const [chargeCategory, setChargeCategory] = useState<ChargeCategory>('Room Service');
  const [chargeDesc, setChargeDesc] = useState('');
  const [chargeQty, setChargeQty] = useState('1');
  const [chargePrice, setChargePrice] = useState('');
  const [chargeGstRate, setChargeGstRate] = useState<0 | 5 | 12 | 18>(5);

  // Add payment form
  const todayIso = new Date().toISOString().split('T')[0];
  const [payDate, setPayDate] = useState(todayIso);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');

  const summary = useMemo(
    () => computeGroupFolioSummary(groupBookings, folio, billPreviewMode),
    [groupBookings, folio, billPreviewMode]
  );

  if (!lead) return null;

  const handleAddCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    const unit = parseFloat(chargePrice);
    const qty = parseFloat(chargeQty) || 1;
    if (isNaN(unit) || unit <= 0) return;

    const newCharge: FolioCharge = {
      id: `CHG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: chargeCategory,
      description: chargeDesc.trim() || chargeCategory,
      qty,
      unit_price: unit,
      gst_rate: chargeGstRate,
      date: todayIso,
    };

    const nextFolio: StayFolio = {
      booking_id: bookingKey,
      charges: [...charges, newCharge],
      payments,
      updated_at: new Date().toISOString(),
    };
    await onSaveFolio(bookingKey, nextFolio);
    setChargeDesc('');
    setChargeQty('1');
    setChargePrice('');
  };

  const handleDeleteCharge = async (id: string) => {
    const nextFolio: StayFolio = {
      booking_id: bookingKey,
      charges: charges.filter((c) => c.id !== id),
      payments,
      updated_at: new Date().toISOString(),
    };
    await onSaveFolio(bookingKey, nextFolio);
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(payAmount);
    if (isNaN(amt) || amt <= 0) return;

    const newPayment: FolioPayment = {
      id: `PAY-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: payDate || todayIso,
      amount: amt,
      method: payMethod,
      reference: payRef.trim() || undefined,
      note: payNote.trim() || undefined,
    };

    const nextFolio: StayFolio = {
      booking_id: bookingKey,
      charges,
      payments: [...payments, newPayment],
      updated_at: new Date().toISOString(),
    };
    await onSaveFolio(bookingKey, nextFolio);
    setPayAmount('');
    setPayRef('');
    setPayNote('');
  };

  const handleDeletePayment = async (id: string) => {
    const nextFolio: StayFolio = {
      booking_id: bookingKey,
      charges,
      payments: payments.filter((p) => p.id !== id),
      updated_at: new Date().toISOString(),
    };
    await onSaveFolio(bookingKey, nextFolio);
  };

  const roomNumbersLabel = groupBookings.map((b) => `#${b.room_number}`).join(', ');

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-xl bg-white h-full shadow-2xl flex flex-col z-10 border-l border-slate-200">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-semibold text-slate-900 truncate">{lead.guest_name}</h2>
              <span
                className={`text-xs font-medium ${
                  summary.balanceDue <= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {summary.balanceDue <= 0 ? '· Settled' : '· Balance due'}
              </span>
            </div>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5 truncate">
              Rooms {roomNumbersLabel} · {formatDate(lead.check_in)} – {formatDate(lead.check_out)}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => onEditGuest(lead)}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Edit guest contact details"
            >
              <Settings size={16} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Close folio drawer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Balance Strip */}
        <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">Grand Total</p>
            <p className="font-mono text-sm sm:text-base font-semibold text-slate-900 tabular-nums mt-0.5">
              {formatINR(summary.grandTotal, 0)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">Paid</p>
            <p className="font-mono text-sm sm:text-base font-semibold text-emerald-700 tabular-nums mt-0.5">
              {formatINR(summary.totalPaid, 0)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">Balance Due</p>
            <p
              className={`font-mono text-sm sm:text-base font-semibold tabular-nums mt-0.5 ${
                summary.balanceDue > 0 ? 'text-rose-600' : 'text-slate-700'
              }`}
            >
              {formatINR(summary.balanceDue, 0)}
            </p>
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 sm:px-6 pt-3 pb-2 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'summary', label: 'Summary' },
              { id: 'charges', label: `Extras (${charges.length})` },
              { id: 'payments', label: `Payments (${payments.length})` },
            ] as const).map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(['GST', 'Normal'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setBillPreviewMode(m)}
                className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors ${
                  billPreviewMode === m ? 'bg-white text-primary shadow-xs' : 'text-slate-500'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pms-scroll px-5 sm:px-6 py-5 space-y-5">
          {tab === 'summary' && (
            <>
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500">Room Charges</h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {groupBookings.map((b) => {
                    const nights = calculateNightsSafe(b.check_in, b.check_out);
                    const total = (Number(b.room_price) || 0) * nights;
                    return (
                      <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                        <div>
                          <p className="text-sm font-medium text-slate-900">
                            Room {b.room_number} · {b.room_type}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatINR(Number(b.room_price) || 0, 0)} × {nights} {nights === 1 ? 'night' : 'nights'} · {b.plan}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                            {b.ac_type || 'Non-AC'} · {b.geyser_type || 'Non Geyser'}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatINR(total)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Financial Breakdown */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Room subtotal</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatINR(summary.roomSubtotal)}</span>
                </div>
                {charges.length > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Extra charges ({charges.length} items)</span>
                    <span className="font-mono tabular-nums text-slate-900">{formatINR(summary.extraSubtotal)}</span>
                  </div>
                )}
                {billPreviewMode === 'GST' && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Room GST</span>
                      <span className="font-mono tabular-nums text-slate-900">{formatINR(summary.roomGst)}</span>
                    </div>
                    {summary.extraGst > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Extra charges GST</span>
                        <span className="font-mono tabular-nums text-slate-900">{formatINR(summary.extraGst)}</span>
                      </div>
                    )}
                  </>
                )}
                {Math.abs(summary.roundOff) > 0.004 && (
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Round off</span>
                    <span className="font-mono tabular-nums">
                      {summary.roundOff >= 0 ? '+' : ''}
                      {summary.roundOff.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200 flex justify-between font-semibold text-slate-900">
                  <span>Grand Total ({billPreviewMode})</span>
                  <span className="font-mono tabular-nums">{formatINR(summary.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-emerald-700">
                  <span>Advance paid at booking</span>
                  <span className="font-mono tabular-nums">-{formatINR(summary.initialAdvance)}</span>
                </div>
                {summary.ledgerPaid > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Ledger payments ({payments.length})</span>
                    <span className="font-mono tabular-nums">-{formatINR(summary.ledgerPaid)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-dashed border-slate-200 flex justify-between font-semibold">
                  <span>Balance Due</span>
                  <span className={`font-mono tabular-nums ${summary.balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {formatINR(summary.balanceDue)}
                  </span>
                </div>
              </div>

              <div className="text-xs text-slate-500 space-y-1">
                <p>Guest Phone: <span className="font-mono text-slate-700">{lead.guest_phone || '—'}</span></p>
                {lead.guest_email && <p>Email: <span className="text-slate-700">{lead.guest_email}</span></p>}
                {lead.guest_gst && <p>GSTIN: <span className="font-mono text-slate-700">{lead.guest_gst}</span></p>}
              </div>
            </>
          )}

          {tab === 'charges' && (
            <>
              <form onSubmit={handleAddCharge} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Receipt size={14} className="text-primary" />
                  Add Extra Charge
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={chargeCategory}
                    onChange={(e) => setChargeCategory(e.target.value as ChargeCategory)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
                  >
                    {CHARGE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <select
                    value={chargeGstRate}
                    onChange={(e) => setChargeGstRate(Number(e.target.value) as 0 | 5 | 12 | 18)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary"
                  >
                    <option value={0}>GST 0%</option>
                    <option value={5}>GST 5%</option>
                    <option value={12}>GST 12%</option>
                    <option value={18}>GST 18%</option>
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Description (e.g. Dinner for 2, Airport pickup)"
                  value={chargeDesc}
                  onChange={(e) => setChargeDesc(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
                />
                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    placeholder="Qty"
                    value={chargeQty}
                    onChange={(e) => setChargeQty(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary"
                  />
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    placeholder="Rate (₹)"
                    value={chargePrice}
                    onChange={(e) => setChargePrice(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary col-span-2"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-10 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Plus size={15} />
                  {saving ? 'Saving...' : 'Add Charge to Folio'}
                </button>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {charges.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No extra charges recorded yet.
                  </p>
                ) : (
                  charges.map((c) => {
                    const sub = c.qty * c.unit_price;
                    return (
                      <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{c.description}</p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {c.category} · {c.qty} × ₹{c.unit_price} · GST {c.gst_rate}%
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatINR(sub)}
                          </span>
                          <button
                            onClick={() => handleDeleteCharge(c.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Remove charge"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {tab === 'payments' && (
            <>
              <form onSubmit={handleAddPayment} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <CreditCard size={14} className="text-primary" />
                    Record Payment
                  </p>
                  {summary.balanceDue > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayAmount(String(summary.balanceDue))}
                      className="text-[11px] font-semibold text-primary hover:underline"
                    >
                      Fill due ({formatINR(summary.balanceDue, 0)})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary"
                  />
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    placeholder="Amount (₹)"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary"
                  />
                  <input
                    type="text"
                    placeholder="Txn / UPI Ref"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono outline-none focus:border-primary"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Note (optional)"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-10 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <Plus size={15} />
                  {saving ? 'Recording...' : 'Record Payment'}
                </button>
              </form>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {summary.initialAdvance > 0 && (
                  <div className="px-4 py-3 flex items-center justify-between gap-3 bg-emerald-50/40">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Booking Advance</p>
                      <p className="text-xs text-slate-500">Captured when reservation was created</p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      {formatINR(summary.initialAdvance)}
                    </span>
                  </div>
                )}

                {payments.length === 0 && summary.initialAdvance === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    No payments logged yet.
                  </p>
                ) : (
                  payments.map((p) => (
                    <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3 bg-white">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">
                          {p.method} {p.reference ? `· ${p.reference}` : ''}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                          {formatDate(p.date)}{p.note ? ` · ${p.note}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                          {formatINR(p.amount)}
                        </span>
                        <button
                          onClick={() => handleDeletePayment(p.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete payment entry"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Billing Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white space-y-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onGenerateNormalBill(lead, groupBookings, folio)}
              className="flex-1 h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Printer size={15} />
              Normal Bill
            </button>
            <button
              onClick={() => onGenerateGstBill(lead, groupBookings, folio)}
              className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <FileText size={15} />
              GST Bill
            </button>
          </div>
          <button
            onClick={() => onGenerateMoneyReceipt(lead, groupBookings, folio, billPreviewMode)}
            className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Receipt size={15} />
            Money Receipt ({billPreviewMode})
            {summary.balanceDue > 0 ? ` · Due ${formatINR(summary.balanceDue, 0)}` : ' · Paid'}
          </button>
        </div>
      </div>
    </div>
  );
};
