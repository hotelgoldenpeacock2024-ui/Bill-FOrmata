import React, { useMemo, useState } from 'react';
import {
  UtensilsCrossed,
  Package,
  Plus,
  Trash2,
  Download,
  RotateCcw,
  History,
  CheckCircle2,
} from 'lucide-react';
import { PmsBooking } from './types';
import { calculateNightsSafe, formatINR } from '../utils/gst';
import {
  computePackageBillTotals,
  generatePackageBillPDF,
  PackageBillExtraItem,
  PackageBillRecord,
  PackageBillType,
} from '../utils/packageBillPdf';
import { MoneyReceiptHotelSettings, numberToIndianWords } from '../utils/moneyReceiptPdf';

interface PackageBillViewProps {
  hotelSettings: MoneyReceiptHotelSettings;
  bookings: PmsBooking[];
  todayDate: string;
  formatDate: (d: string | Date) => string;
  getBase64Image: (url: string) => Promise<string>;
}

const HISTORY_STORAGE_KEY = 'pms_package_bills_history_v1';

function loadHistory(): PackageBillRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(list: PackageBillRecord[]) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // ignore storage errors
  }
}

function nextDayIso(iso: string, days = 1): string {
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeBillNo(pkgType: PackageBillType, dateIso: string): string {
  const compact = dateIso.replace(/-/g, '').slice(2);
  const rnd = Math.floor(100 + Math.random() * 900);
  return `${pkgType === 'stay_food' ? 'PKG' : 'FOOD'}-${compact}-${rnd}`;
}

export const PackageBillView: React.FC<PackageBillViewProps> = ({
  hotelSettings,
  bookings,
  todayDate,
  formatDate,
  getBase64Image,
}) => {
  const [packageType, setPackageType] = useState<PackageBillType>('stay_food');
  const [billDate, setBillDate] = useState<string>(todayDate);
  const [guestName, setGuestName] = useState<string>('');
  const [guestPhone, setGuestPhone] = useState<string>('');
  const [guestAddress, setGuestAddress] = useState<string>('');
  const [roomNumbers, setRoomNumbers] = useState<string>('');
  const [checkIn, setCheckIn] = useState<string>(todayDate);
  const [checkOut, setCheckOut] = useState<string>(nextDayIso(todayDate, 3));
  const [days, setDays] = useState<number>(3);
  const [persons, setPersons] = useState<number>(3);
  const [ratePerPersonPerDay, setRatePerPersonPerDay] = useState<string>('1000');
  const [packageDetails, setPackageDetails] = useState<string>('Room Stay + Breakfast, Lunch & Dinner');
  const [extras, setExtras] = useState<PackageBillExtraItem[]>([]);
  const [discount, setDiscount] = useState<string>('0');
  const [advancePaid, setAdvancePaid] = useState<string>('0');
  const [gstPercent, setGstPercent] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<PackageBillRecord[]>(() => loadHistory());

  // Unique confirmed booking groups for quick autofill
  const bookingGroups = useMemo(() => {
    const map = new Map<string, PmsBooking[]>();
    bookings.forEach((b) => {
      if (b.status !== 'confirmed') return;
      const key = b.booking_id || String(b.id);
      const arr = map.get(key) || [];
      arr.push(b);
      map.set(key, arr);
    });
    return Array.from(map.entries())
      .map(([key, rows]) => {
        const lead = rows[0];
        const roomNums = rows
          .map((r) => r.room_number)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .join(', ');
        const adults = rows.reduce((s, r) => s + (Number(r.adults) || 0), 0) || 1;
        return { key, lead, rows, roomNums, adults };
      })
      .sort((a, b) => (b.lead.check_in || '').localeCompare(a.lead.check_in || ''));
  }, [bookings]);

  const handleSwitchType = (next: PackageBillType) => {
    setPackageType(next);
    if (next === 'food_only') {
      if (packageDetails === 'Room Stay + Breakfast, Lunch & Dinner') {
        setPackageDetails('Breakfast, Lunch & Dinner');
      }
      if (ratePerPersonPerDay === '1000') setRatePerPersonPerDay('400');
    } else {
      if (packageDetails === 'Breakfast, Lunch & Dinner') {
        setPackageDetails('Room Stay + Breakfast, Lunch & Dinner');
      }
      if (ratePerPersonPerDay === '400') setRatePerPersonPerDay('1000');
    }
    setSavedNotice(null);
  };

  const handleDatesChange = (nextIn: string, nextOut: string) => {
    setCheckIn(nextIn);
    setCheckOut(nextOut);
    if (nextIn && nextOut && nextOut > nextIn) {
      setDays(calculateNightsSafe(nextIn, nextOut));
    }
  };

  const handleLoadBooking = (bookingKey: string) => {
    if (!bookingKey) return;
    const found = bookingGroups.find((g) => g.key === bookingKey);
    if (!found) return;
    const ci = String(found.lead.check_in || '').split('T')[0];
    const co = String(found.lead.check_out || '').split('T')[0];
    setGuestName(found.lead.guest_name || '');
    setGuestPhone(found.lead.guest_phone || '');
    setGuestAddress(found.lead.guest_address || '');
    setRoomNumbers(found.roomNums);
    setCheckIn(ci);
    setCheckOut(co);
    setDays(calculateNightsSafe(ci, co));
    setPersons(found.adults);
    setSavedNotice(null);
  };

  const handleAddExtra = () => {
    setExtras((prev) => [
      ...prev,
      { id: `EX-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label: '', amount: 0 },
    ]);
  };

  const handleReset = () => {
    setGuestName('');
    setGuestPhone('');
    setGuestAddress('');
    setRoomNumbers('');
    setCheckIn(todayDate);
    setCheckOut(nextDayIso(todayDate, 3));
    setDays(3);
    setPersons(3);
    setRatePerPersonPerDay(packageType === 'stay_food' ? '1000' : '400');
    setExtras([]);
    setDiscount('0');
    setAdvancePaid('0');
    setGstPercent(0);
    setNotes('');
    setSavedNotice(null);
  };

  const currentTotals = useMemo(
    () =>
      computePackageBillTotals({
        days,
        persons,
        ratePerPersonPerDay: parseFloat(ratePerPersonPerDay) || 0,
        extras,
        discount: parseFloat(discount) || 0,
        advancePaid: parseFloat(advancePaid) || 0,
        gstPercent,
      }),
    [days, persons, ratePerPersonPerDay, extras, discount, advancePaid, gstPercent]
  );

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      alert('Please enter the guest name.');
      return;
    }
    if (generating) return;

    setGenerating(true);
    setSavedNotice(null);
    const bill: PackageBillRecord = {
      id: `PB-${Date.now()}`,
      billNo: makeBillNo(packageType, billDate || todayDate),
      billDate: billDate || todayDate,
      packageType,
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim(),
      guestAddress: guestAddress.trim(),
      roomNumbers: roomNumbers.trim(),
      checkIn,
      checkOut,
      days: Math.max(1, Number(days) || 1),
      persons: Math.max(1, Number(persons) || 1),
      ratePerPersonPerDay: Math.max(0, parseFloat(ratePerPersonPerDay) || 0),
      packageDetails: packageDetails.trim(),
      extras: extras.filter((x) => x.label.trim() || Number(x.amount) > 0),
      discount: Math.max(0, parseFloat(discount) || 0),
      advancePaid: Math.max(0, parseFloat(advancePaid) || 0),
      gstPercent,
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };

    try {
      const file = await generatePackageBillPDF({
        bill,
        hotelSettings,
        formatDate,
        getBase64Image,
      });
      const nextHistory = [bill, ...history].slice(0, 25);
      setHistory(nextHistory);
      saveHistory(nextHistory);
      setSavedNotice(`Downloaded ${file}`);
    } catch (err) {
      console.error('Package bill PDF error:', err);
      alert('Failed to generate Package Bill PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRedownload = async (bill: PackageBillRecord) => {
    try {
      await generatePackageBillPDF({
        bill,
        hotelSettings,
        formatDate,
        getBase64Image,
      });
    } catch (err) {
      console.error('Re-download failed:', err);
    }
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    saveHistory(next);
  };

  const isCombo = packageType === 'stay_food';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Package Bill Generator
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Create clean A4 per-person Food Package bills or all-inclusive Stay + Food Package bills.
          </p>
        </div>

        {/* Two-Mode Switcher */}
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => handleSwitchType('food_only')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
              !isCombo ? 'bg-white text-primary shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UtensilsCrossed size={15} />
            Food Only Package
          </button>
          <button
            type="button"
            onClick={() => handleSwitchType('stay_food')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all ${
              isCombo ? 'bg-white text-primary shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package size={15} />
            Stay + Food Package
          </button>
        </div>
      </div>

      {/* Main Split Grid: Form + Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-5"
        >
          {/* Optional Quick Autofill from Active Booking */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="text-xs font-semibold text-slate-600">
              {isCombo
                ? 'Type 2: Stay + Food All-Inclusive (Per Person × Days + Room No.)'
                : 'Type 1: Food / Meal Package (Per Person × Days)'}
            </div>
            <div className="flex items-center gap-2">
              {bookingGroups.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    handleLoadBooking(e.target.value);
                    e.target.value = '';
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 outline-none focus:border-primary"
                >
                  <option value="">Fill from booking...</option>
                  {bookingGroups.slice(0, 40).map((g) => (
                    <option key={g.key} value={g.key}>
                      #{g.roomNums} · {g.lead.guest_name} ({g.adults}P)
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1"
                title="Reset form"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            </div>
          </div>

          {/* Guest Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Guest Name *
              </label>
              <input
                required
                type="text"
                placeholder="Enter guest name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-medium"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Mobile Number
              </label>
              <input
                type="text"
                placeholder="Optional phone number"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Room Number(s) {isCombo ? '*' : '(Optional)'}
              </label>
              <input
                required={isCombo}
                type="text"
                placeholder="e.g. 101, 102"
                value={roomNumbers}
                onChange={(e) => setRoomNumbers(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-mono font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Bill Date
              </label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-mono"
              />
            </div>
          </div>

          {/* Dates & Auto-Calculate Inputs */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Check-in Date
                </label>
                <input
                  required
                  type="date"
                  value={checkIn}
                  onChange={(e) => handleDatesChange(e.target.value, checkOut)}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary outline-none text-sm font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Check-out Date
                </label>
                <input
                  required
                  type="date"
                  min={checkIn || undefined}
                  value={checkOut}
                  onChange={(e) => handleDatesChange(checkIn, e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary outline-none text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Persons (কজন)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={persons}
                  onChange={(e) => setPersons(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full h-11 px-3 rounded-lg bg-white border border-slate-300 focus:border-primary outline-none text-base font-mono font-bold text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Days (কদিন)
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={days}
                  onChange={(e) => setDays(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full h-11 px-3 rounded-lg bg-white border border-slate-300 focus:border-primary outline-none text-base font-mono font-bold text-slate-900"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary">
                  Rate / Head / Day
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  step="0.01"
                  value={ratePerPersonPerDay}
                  onChange={(e) => setRatePerPersonPerDay(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-white border-2 border-primary/40 focus:border-primary outline-none text-base font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Package Includes
              </label>
              <input
                type="text"
                placeholder={isCombo ? 'e.g. Room Stay + Breakfast, Lunch & Dinner' : 'e.g. Breakfast, Lunch & Dinner'}
                value={packageDetails}
                onChange={(e) => setPackageDetails(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary outline-none text-sm"
              />
            </div>
          </div>

          {/* Extra Items (Optional) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Extra Charges (Optional)
              </label>
              <button
                type="button"
                onClick={handleAddExtra}
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <Plus size={14} /> Add item
              </button>
            </div>
            {extras.length > 0 && (
              <div className="space-y-2">
                {extras.map((item) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Item (e.g. Mineral water, Extra tea)"
                      value={item.label}
                      onChange={(e) =>
                        setExtras((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, label: e.target.value } : x))
                        )
                      }
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary outline-none text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="₹"
                      value={item.amount || ''}
                      onChange={(e) =>
                        setExtras((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, amount: parseFloat(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className="w-28 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-primary outline-none text-xs font-mono font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setExtras((prev) => prev.filter((x) => x.id !== item.id))}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      aria-label="Remove item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Discount, Advance, Optional GST */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Discount (₹)
              </label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-mono font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Advance Paid (₹)
              </label>
              <input
                type="number"
                min={0}
                value={advancePaid}
                onChange={(e) => setAdvancePaid(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-emerald-50/50 border border-emerald-200 focus:bg-white focus:border-emerald-500 outline-none text-sm font-mono font-bold text-emerald-900"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                GST (Optional)
              </label>
              <select
                value={gstPercent}
                onChange={(e) => setGstPercent(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-sm font-mono font-semibold"
              >
                <option value={0}>No GST (0%)</option>
                <option value={5}>GST 5%</option>
                <option value={12}>GST 12%</option>
                <option value={18}>GST 18%</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Guest Address (Optional)
              </label>
              <input
                type="text"
                placeholder="City / Address"
                value={guestAddress}
                onChange={(e) => setGuestAddress(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="Any special note on bill"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-xs"
              />
            </div>
          </div>

          {/* Submit */}
          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {savedNotice ? (
              <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                <CheckCircle2 size={15} /> {savedNotice}
              </p>
            ) : (
              <span className="text-xs text-slate-400">
                PDF exports in clean A4 Portrait format
              </span>
            )}
            <button
              type="submit"
              disabled={generating}
              className="h-11 px-6 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {generating ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  Generating PDF...
                </>
              ) : (
                <>
                  <Download size={16} />
                  Download A4 Package Bill
                </>
              )}
            </button>
          </div>
        </form>

        {/* Live Summary / A4 Preview Card */}
        <div className="xl:col-span-5 bg-white border-2 border-slate-200 rounded-2xl overflow-hidden shadow-xs sticky top-6">
          <div className="h-2 bg-primary w-full" />
          <div className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                  Live A4 Preview
                </p>
                <h3 className="text-base font-extrabold text-slate-900 truncate">
                  {hotelSettings.hotel_name || 'Hotel'}
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-primary-light text-primary text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                {isCombo ? 'Stay + Food' : 'Food Package'}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Guest</span>
                <span className="font-bold text-slate-900">{guestName || 'Guest Name'}</span>
              </div>
              {roomNumbers && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Rooms</span>
                  <span className="font-mono font-bold text-slate-900">{roomNumbers}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Dates</span>
                <span className="font-mono font-semibold text-slate-800">
                  {formatDate(checkIn)} → {formatDate(checkOut)}
                </span>
              </div>
            </div>

            {/* Calculation Formula Box */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-center space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
                Auto Calculation
              </p>
              <p className="text-sm sm:text-base font-mono font-extrabold text-slate-900">
                {currentTotals.persons} Person{currentTotals.persons === 1 ? '' : 's'} × {currentTotals.days} Day{currentTotals.days === 1 ? '' : 's'} × ₹{currentTotals.rate.toLocaleString('en-IN')}
              </p>
              <p className="text-xl font-mono font-black text-primary">
                = {formatINR(currentTotals.packageSubtotal, 0)}
              </p>
              {packageDetails && (
                <p className="text-[11px] text-slate-600">{packageDetails}</p>
              )}
            </div>

            {/* Breakdown */}
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Package Total</span>
                <span className="font-mono font-semibold text-slate-900">{formatINR(currentTotals.packageSubtotal)}</span>
              </div>
              {currentTotals.extrasTotal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Extra Charges</span>
                  <span className="font-mono font-semibold text-slate-900">{formatINR(currentTotals.extrasTotal)}</span>
                </div>
              )}
              {currentTotals.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Less: Discount</span>
                  <span className="font-mono font-semibold">-{formatINR(currentTotals.discount)}</span>
                </div>
              )}
              {currentTotals.gstPct > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>GST ({currentTotals.gstPct}%)</span>
                  <span className="font-mono font-semibold text-slate-900">{formatINR(currentTotals.gstAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="font-mono">{formatINR(currentTotals.grandTotal, 0)}</span>
              </div>
              {currentTotals.advancePaid > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Less: Advance Paid</span>
                  <span className="font-mono">-{formatINR(currentTotals.advancePaid, 0)}</span>
                </div>
              )}
              <div
                className={`mt-2 p-3 rounded-xl border-2 flex items-center justify-between ${
                  currentTotals.balanceDue > 0
                    ? 'bg-red-50 border-red-300 text-red-800'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
              >
                <span className="text-xs font-extrabold uppercase tracking-wide">
                  {currentTotals.balanceDue > 0 ? 'Net Payable / Due' : 'Paid in Full'}
                </span>
                <span className="text-lg font-mono font-black">
                  {formatINR(currentTotals.balanceDue, 0)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 pt-1 leading-snug">
                {numberToIndianWords(
                  currentTotals.balanceDue > 0 ? currentTotals.balanceDue : currentTotals.grandTotal
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Package Bills History (localStorage) */}
      {history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
            <History size={15} className="text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Recent Package Bills</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold bg-slate-50/50">
                  <th className="px-4 py-2.5">Bill No.</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Guest</th>
                  <th className="px-4 py-2.5">Rooms</th>
                  <th className="px-4 py-2.5">Calculation</th>
                  <th className="px-4 py-2.5 text-right">Due / Total</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => {
                  const t = computePackageBillTotals(item);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{item.billNo}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-700">
                        {item.packageType === 'stay_food' ? 'Stay + Food' : 'Food Only'}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-900">{item.guestName}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">{item.roomNumbers || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-600">
                        {item.persons}P × {item.days}D × ₹{item.ratePerPersonPerDay}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        <span className="font-bold text-slate-900">{formatINR(t.grandTotal, 0)}</span>
                        {t.balanceDue > 0 && (
                          <span className="block text-[10px] font-bold text-red-600">
                            Due {formatINR(t.balanceDue, 0)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRedownload(item)}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <Download size={12} /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistory(item.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
