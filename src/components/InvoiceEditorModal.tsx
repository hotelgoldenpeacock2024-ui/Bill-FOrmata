import React, { useMemo, useState } from 'react';
import { X, Plus, Trash2, Lock, Unlock, Save, Download } from 'lucide-react';
import { PmsBill } from './types';
import { calculateNightsSafe, formatINR, getGstSlabRate, isInterStateGst } from '../utils/gst';

interface EditableRoomLine {
  room_number: string;
  room_type: string;
  room_price: number;
  ac_type?: string;
  geyser_type?: string;
}

interface InvoiceEditorModalProps {
  bill: PmsBill;
  hotelStateCode: string;
  onClose: () => void;
  onSave: (updatedBill: PmsBill, downloadAfter: boolean) => Promise<void>;
}

export const InvoiceEditorModal: React.FC<InvoiceEditorModalProps> = ({
  bill,
  hotelStateCode,
  onClose,
  onSave,
}) => {
  const initialRooms: EditableRoomLine[] = useMemo(() => {
    try {
      const parsed = JSON.parse(bill.rooms_data || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((r: any) => ({
          room_number: String(r.room_number || ''),
          room_type: String(r.room_type || 'Double Bed Room'),
          room_price: Number(r.room_price) || 0,
          ac_type: r.ac_type || 'Non-AC',
          geyser_type: r.geyser_type || 'Non Geyser',
        }));
      }
    } catch {
      // Fallback below
    }
    return [{ room_number: '', room_type: 'Double Bed Room', room_price: Number(bill.base_price) || 0, ac_type: 'Non-AC', geyser_type: 'Non Geyser' }];
  }, [bill]);

  const [invoiceId, setInvoiceId] = useState(bill.invoice_id || '');
  const [unlockInvoiceId, setUnlockInvoiceId] = useState(false);
  const [billType, setBillType] = useState<'GST' | 'Normal'>(bill.bill_type === 'GST' ? 'GST' : 'Normal');
  const [guestName, setGuestName] = useState(bill.guest_name || '');
  const [guestPhone, setGuestPhone] = useState(bill.guest_phone || '');
  const [guestEmail, setGuestEmail] = useState(bill.guest_email || '');
  const [guestAddress, setGuestAddress] = useState(bill.guest_address || '');
  const [guestGst, setGuestGst] = useState(bill.guest_gst || '');
  const [companyName, setCompanyName] = useState(bill.company_name || '');
  const [companyAddress, setCompanyAddress] = useState(bill.company_address || '');
  const [checkIn, setCheckIn] = useState((bill.check_in || '').split('T')[0]);
  const [checkOut, setCheckOut] = useState((bill.check_out || '').split('T')[0]);
  const [billDate, setBillDate] = useState((bill.created_at || bill.check_in || '').split('T')[0]);
  const [rooms, setRooms] = useState<EditableRoomLine[]>(initialRooms);
  const [saving, setSaving] = useState(false);

  const nights = calculateNightsSafe(checkIn, checkOut);
  const interState = isInterStateGst(guestGst, hotelStateCode);

  const calc = useMemo(() => {
    let basePrice = 0;
    let totalGst = 0;

    rooms.forEach((r) => {
      const rate = Number(r.room_price) || 0;
      const lineSub = rate * nights;
      basePrice += lineSub;
      if (billType === 'GST') {
        totalGst += lineSub * getGstSlabRate(rate);
      }
    });

    const rawTotal = basePrice + totalGst;
    const grandTotal = Math.round(rawTotal);
    const roundOff = grandTotal - rawTotal;

    const cgst = interState ? 0 : totalGst / 2;
    const sgst = interState ? 0 : totalGst / 2;
    const igst = interState ? totalGst : 0;

    return { basePrice, totalGst, cgst, sgst, igst, roundOff, grandTotal };
  }, [rooms, nights, billType, interState]);

  const updateRoom = (idx: number, patch: Partial<EditableRoomLine>) => {
    setRooms((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleSubmit = async (downloadAfter: boolean) => {
    if (!guestName.trim() || !invoiceId.trim()) return;
    setSaving(true);
    try {
      const updatedBill: PmsBill = {
        ...bill,
        invoice_id: invoiceId.trim(),
        bill_type: billType,
        guest_name: guestName.trim(),
        guest_phone: guestPhone.trim(),
        guest_email: guestEmail.trim(),
        guest_address: guestAddress.trim(),
        guest_gst: guestGst.trim().toUpperCase(),
        company_name: companyName.trim(),
        company_address: companyAddress.trim(),
        check_in: checkIn,
        check_out: checkOut,
        created_at: billDate ? new Date(`${billDate}T12:00:00Z`).toISOString() : bill.created_at,
        rooms_data: JSON.stringify(rooms),
        base_price: calc.basePrice,
        gst_amount: Number(calc.totalGst.toFixed(2)),
        dsda_charge: 0,
        total_amount: calc.grandTotal,
      };
      await onSave(updatedBill, downloadAfter);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-3xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden z-10">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Edit Invoice</h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
              {bill.invoice_id} · automatic per-room Indian GST slab recalculation
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            aria-label="Close invoice editor"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto pms-scroll px-5 sm:px-6 py-5 space-y-5">
          {/* Invoice ID + Bill Type + Bill Date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-600">Invoice Number</label>
                <button
                  type="button"
                  onClick={() => setUnlockInvoiceId((v) => !v)}
                  className="text-[11px] font-medium text-slate-500 hover:text-primary inline-flex items-center gap-1"
                >
                  {unlockInvoiceId ? <Unlock size={11} /> : <Lock size={11} />}
                  {unlockInvoiceId ? 'Unlocked' : 'Locked'}
                </button>
              </div>
              <input
                type="text"
                value={invoiceId}
                disabled={!unlockInvoiceId}
                onChange={(e) => setInvoiceId(e.target.value)}
                className={`w-full h-10 px-3 rounded-lg border font-mono text-sm outline-none ${
                  unlockInvoiceId
                    ? 'border-amber-400 bg-amber-50/40 text-slate-900'
                    : 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bill Type</label>
              <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg h-10">
                {(['GST', 'Normal'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBillType(t)}
                    className={`text-xs font-semibold rounded-md transition-colors ${
                      billType === t ? 'bg-white text-primary shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {t} Bill
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Invoice Date</label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Guest & Company */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Guest Name</label>
              <input
                type="text"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Phone</label>
              <input
                type="text"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Guest GSTIN (optional)</label>
              <input
                type="text"
                value={guestGst}
                onChange={(e) => setGuestGst(e.target.value.toUpperCase())}
                placeholder="e.g. 19ABCDE1234F1Z5"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm uppercase outline-none focus:border-primary"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Guest Address</label>
              <input
                type="text"
                value={guestAddress}
                onChange={(e) => setGuestAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Company Name (optional)</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Company Address (optional)</label>
              <input
                type="text"
                value={companyAddress}
                onChange={(e) => setCompanyAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Stay Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Check-in Date</label>
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Check-out Date ({nights}n)</label>
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm outline-none focus:border-primary"
              />
            </div>
          </div>

          {/* Room Line Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Room Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setRooms((prev) => [
                    ...prev,
                    { room_number: '', room_type: 'Double Bed Room', room_price: 0, ac_type: 'Non-AC', geyser_type: 'Non Geyser' },
                  ])
                }
                className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
              >
                <Plus size={13} /> Add Room Line
              </button>
            </div>

            <div className="space-y-2.5">
              {rooms.map((r, idx) => {
                const slab = getGstSlabRate(r.room_price);
                return (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        placeholder="Room #"
                        value={r.room_number}
                        onChange={(e) => updateRoom(idx, { room_number: e.target.value })}
                        className="col-span-4 sm:col-span-2 h-9 px-2.5 rounded-md border border-slate-200 bg-white font-mono text-xs outline-none focus:border-primary"
                      />
                      <input
                        type="text"
                        placeholder="Room Type"
                        value={r.room_type}
                        onChange={(e) => updateRoom(idx, { room_type: e.target.value })}
                        className="col-span-8 sm:col-span-4 h-9 px-2.5 rounded-md border border-slate-200 bg-white text-xs outline-none focus:border-primary"
                      />
                      <input
                        type="number"
                        min="0"
                        placeholder="Rate/night"
                        value={r.room_price}
                        onChange={(e) => updateRoom(idx, { room_price: parseFloat(e.target.value) || 0 })}
                        className="col-span-6 sm:col-span-3 h-9 px-2.5 rounded-md border border-slate-200 bg-white font-mono text-xs outline-none focus:border-primary"
                      />
                      <div className="col-span-6 sm:col-span-3 flex items-center justify-end gap-2">
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {billType === 'GST' ? `${Math.round(slab * 100)}% GST` : 'No GST'}
                        </span>
                        {rooms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRooms((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            aria-label="Remove room line"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* AC and Geyser selectors */}
                    <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/60 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">AC:</span>
                        <select
                          value={r.ac_type || 'Non-AC'}
                          onChange={(e) => updateRoom(idx, { ac_type: e.target.value })}
                          className="h-7 px-2 rounded border border-slate-200 bg-white text-xs font-medium outline-none focus:border-primary"
                        >
                          <option value="AC">AC</option>
                          <option value="Non-AC">Non-AC</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">Geyser:</span>
                        <select
                          value={r.geyser_type || 'Non Geyser'}
                          onChange={(e) => updateRoom(idx, { geyser_type: e.target.value })}
                          className="h-7 px-2 rounded border border-slate-200 bg-white text-xs font-medium outline-none focus:border-primary"
                        >
                          <option value="Geyser">Geyser</option>
                          <option value="Non Geyser">Non Geyser</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Tax Breakdown Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Room Value ({nights} {nights === 1 ? 'night' : 'nights'})</span>
              <span className="font-mono tabular-nums text-slate-900">{formatINR(calc.basePrice)}</span>
            </div>
            {billType === 'GST' && !interState && (
              <>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>CGST</span>
                  <span className="font-mono tabular-nums">{formatINR(calc.cgst)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>SGST</span>
                  <span className="font-mono tabular-nums">{formatINR(calc.sgst)}</span>
                </div>
              </>
            )}
            {billType === 'GST' && interState && (
              <div className="flex justify-between text-xs text-slate-600">
                <span>IGST (Inter-state)</span>
                <span className="font-mono tabular-nums">{formatINR(calc.igst)}</span>
              </div>
            )}
            {Math.abs(calc.roundOff) > 0.004 && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>Round Off</span>
                <span className="font-mono tabular-nums">{calc.roundOff >= 0 ? '+' : ''}{calc.roundOff.toFixed(2)}</span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold text-base text-slate-900">
              <span>Updated Grand Total</span>
              <span className="font-mono tabular-nums">{formatINR(calc.grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="h-10 px-4 rounded-lg border border-primary/30 bg-primary-light text-primary text-xs font-semibold hover:bg-primary/10 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(true)}
            className="h-10 px-4 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download size={14} />
            {saving ? 'Saving...' : 'Save & Download PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};
