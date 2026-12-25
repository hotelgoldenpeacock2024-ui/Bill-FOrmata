import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  FileText,
  IndianRupee,
  LogIn,
  LogOut,
  Plus,
  Download,
  Sparkles,
  GanttChartSquare,
  ReceiptText,
  CalendarCheck2,
  MessageSquareText,
  LayoutGrid,
  BellRing,
  MessageCircle,
  Wallet,
} from 'lucide-react';
import { ActiveView, FolioLedgerMap, PmsBill, PmsBooking, PmsRoom } from './types';
import { HOTEL_LOBBY_IMAGE } from './RoomImage';
import { determineStayStage, GRID_STATUS_META } from '../utils/gridPdf';
import { computeGroupFolioSummary } from '../utils/gst';

interface OverviewDashboardProps {
  hotelName: string;
  hotelAddress: string;
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  bills: PmsBill[];
  folioLedger?: FolioLedgerMap;
  todayDate: string;
  formatDate: (d: string | Date) => string;
  onNavigate: (view: ActiveView) => void;
  onQuickBookRoom: (roomNumber: string, checkInDate: string) => void;
  onOpenManualBill: () => void;
  onDownloadBill: (bill: PmsBill) => void;
  onInspectGuestBooking: (guestName: string) => void;
  onOpenStayFolio?: (booking: PmsBooking) => void;
}

type RackFilter = 'all' | 'available' | 'occupied' | 'departing';

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  hotelName,
  hotelAddress,
  rooms,
  bookings,
  bills,
  folioLedger = {},
  todayDate,
  formatDate,
  onNavigate,
  onQuickBookRoom,
  onOpenManualBill,
  onDownloadBill,
  onInspectGuestBooking,
  onOpenStayFolio,
}) => {
  const [rackDate, setRackDate] = useState(todayDate);
  const [rackFilter, setRackFilter] = useState<RackFilter>('all');
  const [selectedFloor, setSelectedFloor] = useState<string>('all');
  const [bannerError, setBannerError] = useState(false);

  const currentMonthPrefix = rackDate.slice(0, 7);

  // Active confirmed stays on rackDate
  const activeStaysMap = useMemo(() => {
    const map = new Map<string, PmsBooking>();
    bookings.forEach((b) => {
      if (b.status !== 'confirmed') return;
      if (b.check_in <= rackDate && b.check_out > rackDate) {
        map.set(String(b.room_number), b);
      }
    });
    return map;
  }, [bookings, rackDate]);

  // Departures scheduled on rackDate
  const departuresList = useMemo(() => {
    return bookings
      .filter((b) => b.status === 'confirmed' && b.check_out === rackDate)
      .sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
  }, [bookings, rackDate]);

  const departuresRoomSet = useMemo(
    () => new Set(departuresList.map((b) => String(b.room_number))),
    [departuresList]
  );

  // Auto-detect checkout-day bookings with pending dues
  const pendingCheckoutDues = useMemo(() => {
    const grouped = new Map<string, PmsBooking[]>();
    departuresList.forEach((b) => {
      const key = b.booking_id || String(b.id);
      const list = grouped.get(key) || [];
      list.push(b);
      grouped.set(key, list);
    });
    const dueItems: {
      key: string;
      leadBooking: PmsBooking;
      guestName: string;
      phone: string;
      roomNumbersText: string;
      balanceDue: number;
    }[] = [];
    grouped.forEach((groupRows, key) => {
      const sorted = [...groupRows].sort((a, b) =>
        String(a.room_number || '').localeCompare(String(b.room_number || ''), undefined, { numeric: true })
      );
      const lead = sorted[0];
      const summary = computeGroupFolioSummary(sorted, folioLedger[key], 'Normal');
      if (summary.balanceDue > 0.5) {
        dueItems.push({
          key,
          leadBooking: lead,
          guestName: String(lead.guest_name || 'Guest').trim(),
          phone: String(lead.guest_phone || '').trim(),
          roomNumbersText: sorted.map((r) => r.room_number).join(', '),
          balanceDue: Math.round(summary.balanceDue),
        });
      }
    });
    return dueItems.sort((a, b) =>
      a.roomNumbersText.localeCompare(b.roomNumbersText, undefined, { numeric: true })
    );
  }, [departuresList, folioLedger]);

  const totalPendingCheckoutDue = useMemo(
    () => pendingCheckoutDues.reduce((sum, item) => sum + item.balanceDue, 0),
    [pendingCheckoutDues]
  );

  const buildDueReminderWhatsAppUrl = (item: {
    guestName: string;
    phone: string;
    roomNumbersText: string;
    balanceDue: number;
  }) => {
    const digits = item.phone.replace(/\D/g, '');
    const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
    const message = [
      `Namaste ${item.guestName},`,
      `Gentle reminder from ${hotelName || 'our hotel'} regarding your check-out on ${formatDate(rackDate)}.`,
      `Room No.: ${item.roomNumbersText}`,
      `Pending Balance Due: Rs. ${item.balanceDue.toLocaleString('en-IN')}`,
      `Kindly settle the balance at reception during check-out. Thank you for staying with us!`,
    ].join('\n');
    return normalizedPhone
      ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
  };

  // Arrivals scheduled on rackDate
  const arrivalsList = useMemo(() => {
    return bookings
      .filter((b) => b.status === 'confirmed' && b.check_in === rackDate)
      .sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));
  }, [bookings, rackDate]);

  // Metrics
  const totalRooms = rooms.length;
  const occupiedRoomsCount = useMemo(() => {
    return rooms.filter((r) => activeStaysMap.has(String(r.room_number))).length;
  }, [rooms, activeStaysMap]);

  const availableRoomsCount = Math.max(0, totalRooms - occupiedRoomsCount);
  const occupancyPct = totalRooms > 0 ? Math.round((occupiedRoomsCount / totalRooms) * 100) : 0;

  const monthFinancials = useMemo(() => {
    const monthBills = bills.filter((b) => (b.check_in || '').startsWith(currentMonthPrefix));
    const revenue = monthBills.reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0);
    const gst = monthBills.reduce((sum, b) => sum + (Number(b.gst_amount) || 0), 0);
    return { revenue, gst, count: monthBills.length };
  }, [bills, currentMonthPrefix]);

  const pendingBillingCount = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed' && !b.is_billed).length,
    [bookings]
  );

  // Extract floors from room numbers (e.g. 101 -> "1", 205 -> "2", 310 -> "3")
  const floors = useMemo(() => {
    const set = new Set<string>();
    rooms.forEach((r) => {
      const num = String(r.room_number || '').trim();
      const floorDigit = num.length >= 3 ? num[0] : 'G';
      set.add(floorDigit);
    });
    return Array.from(set).sort();
  }, [rooms]);

  const sortedRooms = useMemo(() => {
    return [...rooms]
      .filter((r) => {
        const num = String(r.room_number || '').trim();
        const floorDigit = num.length >= 3 ? num[0] : 'G';
        if (selectedFloor !== 'all' && floorDigit !== selectedFloor) return false;
        const isOccupied = activeStaysMap.has(num);
        if (rackFilter === 'available') return !isOccupied;
        if (rackFilter === 'occupied') return isOccupied;
        return true;
      })
      .sort((a, b) => String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }));
  }, [rooms, selectedFloor, rackFilter, activeStaysMap]);

  const recentBills = useMemo(() => {
    return [...bills]
      .sort((a, b) => new Date(b.created_at || b.check_in).getTime() - new Date(a.created_at || a.check_in).getTime())
      .slice(0, 6);
  }, [bills]);

  const selectedDateLabel = useMemo(() => {
    const parsed = new Date(`${rackDate}T00:00:00`);
    if (isNaN(parsed.getTime())) return rackDate;
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(parsed);
  }, [rackDate]);

  const monthLabel = useMemo(() => {
    const parsed = new Date(`${currentMonthPrefix}-01T00:00:00`);
    if (isNaN(parsed.getTime())) return currentMonthPrefix;
    return new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(parsed);
  }, [currentMonthPrefix]);

  const inHouseMovements = useMemo(() => {
    const combined: { type: 'Arrival' | 'Departure'; booking: PmsBooking }[] = [];
    arrivalsList.forEach((b) => combined.push({ type: 'Arrival', booking: b }));
    departuresList.forEach((b) => combined.push({ type: 'Departure', booking: b }));
    return combined;
  }, [arrivalsList, departuresList]);

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className="space-y-6">
      {/* Architectural Property Header Banner */}
      <section className="relative overflow-hidden rounded-xl border border-slate-200 bg-[#121821]">
        {!bannerError && (
          <img
            src={HOTEL_LOBBY_IMAGE}
            alt={`${hotelName} reception lobby`}
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0e141d]/95 via-[#0e141d]/78 to-[#0e141d]/45"
          aria-hidden="true"
        />

        <div className="relative px-6 py-7 md:px-8 md:py-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#e0c182] mb-2">
              {selectedDateLabel}
              {hotelAddress ? ` · ${hotelAddress}` : ''}
            </p>
            <h1 className="font-serif text-3xl md:text-[38px] font-semibold leading-[1.1] text-white tracking-tight text-balance">
              {greeting}, Front Desk
            </h1>
            <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
              {totalRooms > 0
                ? `${occupiedRoomsCount} of ${totalRooms} rooms occupied today (${availableRoomsCount} ready to sell). ${arrivalsList.length} arrivals and ${departuresList.length} departures scheduled.`
                : `Welcome to ${hotelName || 'Golden Peacock'}. Add your room inventory to begin tracking live occupancy.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onOpenManualBill}
              className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2"
            >
              <FileText size={16} strokeWidth={1.75} />
              Manual Bill
            </button>
            <button
              onClick={() => onNavigate('availability')}
              className="px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 shadow-sm"
            >
              <Plus size={16} strokeWidth={2} />
              New Reservation
            </button>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Hairline KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 md:p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Occupancy Rate</span>
            <BedDouble size={15} className="text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-[28px] leading-none font-semibold text-slate-900 tabular-nums">
              {occupancyPct}%
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {occupiedRoomsCount}/{totalRooms} rooms
            </span>
          </div>
          <div className="mt-3.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, occupancyPct)}%` }}
            />
          </div>
        </div>

        <div className="p-5 md:p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Check-ins ({rackDate === todayDate ? 'Today' : formatDate(rackDate)})</span>
            <LogIn size={15} className="text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-[28px] leading-none font-semibold text-slate-900 tabular-nums">
              {arrivalsList.length}
            </span>
            <span className="text-xs text-slate-500">
              {arrivalsList.length === 1 ? 'room arriving' : 'rooms arriving'}
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Default check-in 10:30 AM
          </p>
        </div>

        <div className="p-5 md:p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Check-outs ({rackDate === todayDate ? 'Today' : formatDate(rackDate)})</span>
            <LogOut size={15} className="text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-[28px] leading-none font-semibold text-slate-900 tabular-nums">
              {departuresList.length}
            </span>
            <span className="text-xs text-slate-500">
              {pendingBillingCount > 0 ? `${pendingBillingCount} unbilled stays` : 'all stays billed'}
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Default check-out 09:30 AM
          </p>
        </div>

        <div className="p-5 md:p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Revenue ({monthLabel})</span>
            <IndianRupee size={15} className="text-slate-400" strokeWidth={1.75} />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-mono text-[26px] leading-none font-semibold text-slate-900 tabular-nums truncate">
              ₹{Math.round(monthFinancials.revenue).toLocaleString('en-IN')}
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500 font-mono tabular-nums">
            {monthFinancials.count} invoices · GST ₹{Math.round(monthFinancials.gst).toLocaleString('en-IN')}
          </p>
        </div>
      </section>

      {/* Auto-Reminder: Pending Dues on Check-Out Day */}
      {pendingCheckoutDues.length > 0 && (
        <section
          aria-label="Checkout pending dues reminder"
          className="bg-amber-50/90 border-2 border-amber-300 rounded-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                <BellRing size={19} strokeWidth={2} />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                  {pendingCheckoutDues.length} Check-out{pendingCheckoutDues.length === 1 ? '' : 's'} with Pending Due{' '}
                  {rackDate === todayDate ? 'Today' : `on ${formatDate(rackDate)}`}
                </h2>
                <p className="text-xs text-amber-900/80 mt-0.5">
                  Collect balance at reception before departure or send a quick WhatsApp reminder.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0 pl-13 sm:pl-0">
              <div className="text-left sm:text-right">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Total Pending
                </span>
                <span className="font-mono text-lg sm:text-xl font-black text-red-700 tabular-nums">
                  ₹{totalPendingCheckoutDue.toLocaleString('en-IN')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('grid_download')}
                className="min-h-[40px] px-3 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-xs font-bold text-slate-900 transition-colors whitespace-nowrap"
              >
                A4 List
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingCheckoutDues.map((item) => (
              <div
                key={item.key}
                className="bg-white border border-amber-200 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black bg-slate-900 text-white px-1.5 py-0.5 rounded">
                      Rm {item.roomNumbersText}
                    </span>
                    <span className="text-sm font-bold text-slate-900 truncate">
                      {item.guestName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 mt-1 text-xs">
                    <span className="font-mono font-extrabold text-red-700 tabular-nums">
                      Due ₹{item.balanceDue.toLocaleString('en-IN')}
                    </span>
                    {item.phone && (
                      <span className="font-mono text-slate-500 tabular-nums">{item.phone}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenStayFolio) {
                        onOpenStayFolio(item.leadBooking);
                      } else {
                        onInspectGuestBooking(item.guestName);
                      }
                    }}
                    className="flex-1 sm:flex-none min-h-[40px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Wallet size={14} />
                    <span>Collect</span>
                  </button>
                  <a
                    href={buildDueReminderWhatsAppUrl(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none min-h-[40px] px-3 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle size={14} />
                    <span>Remind</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Easy One-Tap Quick Actions */}
      <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Housekeeping', sub: 'Check-out & Day 3', view: 'housekeeping' as ActiveView, icon: Sparkles, color: 'text-amber-700 bg-amber-50' },
          { label: 'Tape Chart', sub: 'Room calendar', view: 'tape_chart' as ActiveView, icon: GanttChartSquare, color: 'text-indigo-700 bg-indigo-50' },
          { label: 'GRID Download', sub: 'A4 30-room PDF', view: 'grid_download' as ActiveView, icon: LayoutGrid, color: 'text-purple-700 bg-purple-50' },
          { label: 'GST Billing', sub: `${pendingBillingCount} pending`, view: 'billing' as ActiveView, icon: ReceiptText, color: 'text-emerald-700 bg-emerald-50' },
          { label: 'Reservations', sub: 'All bookings', view: 'bookings' as ActiveView, icon: CalendarCheck2, color: 'text-sky-700 bg-sky-50' },
          { label: 'Quick Desk', sub: 'Fast booking', view: 'ai_chatbot' as ActiveView, icon: MessageSquareText, color: 'text-rose-700 bg-rose-50' },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.view}
              type="button"
              onClick={() => onNavigate(action.view)}
              className="group bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl px-4 py-3.5 text-left transition-all flex items-center gap-3 shadow-2xs"
            >
              <span className={`w-9 h-9 rounded-lg ${action.color} flex items-center justify-center shrink-0 transition-transform group-hover:scale-105`}>
                <Icon size={17} strokeWidth={1.85} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{action.label}</p>
                <p className="text-[11px] text-slate-500 truncate">{action.sub}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Interactive Live Room Rack / Floor Board */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-base font-semibold text-slate-900">Room Rack</h2>
              <button
                onClick={() => onNavigate('tape_chart')}
                className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1"
              >
                Open Tape Chart
                <ArrowRight size={12} />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Live occupancy status by floor · click any available room to reserve
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Date selector */}
            <div className="flex items-center gap-2 h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg">
              <CalendarDays size={14} className="text-slate-400 shrink-0" />
              <input
                type="date"
                value={rackDate}
                onChange={(e) => setRackDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-medium text-slate-800 outline-none tabular-nums"
                aria-label="Room rack date"
              />
            </div>

            {/* Floor selector */}
            {floors.length > 1 && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  onClick={() => setSelectedFloor('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedFloor === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Floors
                </button>
                {floors.map((fl) => (
                  <button
                    key={fl}
                    onClick={() => setSelectedFloor(fl)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      selectedFloor === fl
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {fl === 'G' ? 'Ground' : `Floor ${fl}`}
                  </button>
                ))}
              </div>
            )}

            {/* Status filter */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([
                { id: 'all', label: `All (${totalRooms})` },
                { id: 'available', label: `Vacant (${availableRoomsCount})` },
                { id: 'occupied', label: `Occupied (${occupiedRoomsCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setRackFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    rackFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-6">
          {sortedRooms.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No rooms match this filter</p>
              <p className="text-xs text-slate-500 mt-1">
                {totalRooms === 0
                  ? 'Add rooms under Room Inventory to populate your live rack.'
                  : 'Try switching floors or selecting All statuses.'}
              </p>
              {totalRooms === 0 && (
                <button
                  onClick={() => onNavigate('inventory')}
                  className="mt-4 px-4 py-2 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary-hover transition-colors"
                >
                  Go to Room Inventory
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {sortedRooms.map((room) => {
                const roomNum = String(room.room_number);
                const stay = activeStaysMap.get(roomNum);
                const isDeparting = departuresRoomSet.has(roomNum);
                const isOccupied = Boolean(stay);

                const shortType = room.type
                  .replace('Double Bed Room (Balcony)', 'Double Balcony')
                  .replace('Double Bed Room', 'Double Room')
                  .replace('Four Bed Deluxe Room', 'Four Bed Deluxe')
                  .replace('Four Bed Standard Room', 'Four Bed Std');

                // Determine exact stay stage color
                let cardBg = 'bg-white border-slate-300 hover:border-slate-400';
                let headerBg = '#64748b';
                let statusBadge = 'Available';
                let badgeClass = 'bg-slate-100 text-slate-700';

                if (stay) {
                  const stage = determineStayStage(stay.check_in, rackDate, stay.check_out);
                  const meta = GRID_STATUS_META[stage.status];
                  headerBg = meta.headerHex;

                  if (stage.status === 'check_in') {
                    cardBg = 'bg-pink-50 border-pink-300 text-pink-950 hover:border-pink-400';
                    statusBadge = 'Check-in (Pink)';
                    badgeClass = 'bg-pink-500 text-white font-bold';
                  } else if (stage.status === 'plus_1_day') {
                    cardBg = 'bg-red-50 border-red-300 text-red-950 hover:border-red-400';
                    statusBadge = '+1D Stay (Red)';
                    badgeClass = 'bg-red-500 text-white font-bold';
                  } else if (stage.status === 'plus_2_day_bs') {
                    cardBg = 'bg-yellow-50 border-yellow-400 text-yellow-950 hover:border-yellow-500 shadow-2xs';
                    statusBadge = '+2D BS Change (Yellow)';
                    badgeClass = 'bg-amber-500 text-white font-bold';
                  } else if (stage.status === 'plus_3_day') {
                    cardBg = 'bg-red-50 border-red-300 text-red-950 hover:border-red-400';
                    statusBadge = '+3D Stay (Red)';
                    badgeClass = 'bg-red-500 text-white font-bold';
                  } else if (stage.status === 'plus_4_day_bs') {
                    cardBg = 'bg-red-50 border-red-400 text-red-950 hover:border-red-500 shadow-2xs';
                    statusBadge = '+4D BS (Red)';
                    badgeClass = 'bg-red-700 text-white font-bold';
                  }
                }

                return (
                  <button
                    key={room.id}
                    onClick={() => {
                      if (stay) {
                        onInspectGuestBooking(stay.guest_name);
                      } else {
                        onQuickBookRoom(roomNum, rackDate);
                      }
                    }}
                    className={`group text-left p-3 rounded-lg border transition-all duration-150 flex flex-col justify-between min-h-[108px] overflow-hidden ${cardBg}`}
                  >
                    <div className="flex items-start justify-between gap-1.5 w-full">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                          {roomNum}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 truncate uppercase">
                          {shortType.split(' ')[0]}
                        </span>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded tracking-tight shrink-0 uppercase leading-none ${badgeClass}`}>
                        {statusBadge}
                      </span>
                    </div>

                    <div className="mt-2 min-w-0">
                      {stay ? (
                        <>
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {stay.guest_name}
                          </p>
                          <p className="text-[10px] text-slate-600 font-mono tabular-nums mt-0.5 truncate">
                            {stay.check_in} → {stay.check_out}
                          </p>
                          <div className="flex items-center gap-1 mt-1 text-[9px] text-slate-500">
                            <span className="px-1 py-0.2 rounded bg-white/70 border border-slate-200">
                              {(stay as any).ac_type || room.ac_type || 'Non-AC'}
                            </span>
                            <span className="px-1 py-0.2 rounded bg-white/70 border border-slate-200">
                              {(stay as any).geyser_type || room.geyser_type || 'Non Geyser'}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-slate-600 truncate">{shortType}</p>
                          <div className="flex items-center justify-between gap-1 mt-1 text-[10px] font-mono tabular-nums">
                            <span className="text-slate-500">{room.ac_type || 'Non-AC'}</span>
                            <span className="font-semibold text-slate-800">
                              ₹{Number(room.price || 0).toLocaleString('en-IN')}/n
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Color Legend for Room Rack */}
          <div className="mt-5 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold text-slate-700">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs border border-slate-300 bg-white" />
                Available (White)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-pink-500" />
                Check-in Day (Pink)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-red-500" />
                +1D Stay (Red)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-amber-500" />
                +2D Bedsheet Change (Yellow)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-red-500" />
                +3D Stay (Red)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 rounded-xs bg-red-700" />
                +4D Bedsheet Change (Red)
              </span>

            </div>
          </div>
        </div>
      </section>

      {/* Lower Split: Today's Arrivals & Departures + Recent Invoices */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Arrivals & Departures Manifest */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Arrivals & Departures</h2>
              <p className="text-xs text-slate-500 mt-0.5">Scheduled guest movement for {formatDate(rackDate)}</p>
            </div>
            <button
              onClick={() => onNavigate('bookings')}
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              View all reservations
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            {inHouseMovements.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">No arrivals or departures on {formatDate(rackDate)}</p>
                <p className="text-xs text-slate-500 mt-1">Select another date on the Room Rack to inspect scheduled stays.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                    <th className="px-6 py-2.5">Movement</th>
                    <th className="px-4 py-2.5">Guest</th>
                    <th className="px-4 py-2.5">Room</th>
                    <th className="px-4 py-2.5">Stay</th>
                    <th className="px-6 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {inHouseMovements.slice(0, 8).map(({ type, booking }) => (
                    <tr key={`${type}-${booking.id}`} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-6 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            type === 'Arrival' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 truncate max-w-[180px]">{booking.guest_name}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">{booking.guest_phone}</p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {booking.room_number}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600 font-mono tabular-nums">
                        {formatDate(booking.check_in)} – {formatDate(booking.check_out)}
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => onInspectGuestBooking(booking.guest_name)}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Recent Invoices */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Invoices</h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest issued guest folios</p>
            </div>
            <button
              onClick={() => onNavigate('all_bills')}
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              All invoices
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {recentBills.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">No invoices issued yet</p>
                <p className="text-xs text-slate-500 mt-1">Generate a guest bill from Billing Desk or Manual Bill.</p>
              </div>
            ) : (
              recentBills.map((bill) => (
                <div
                  key={bill.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{bill.guest_name}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5 truncate">
                      {bill.invoice_id} · {bill.bill_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      ₹{Number(bill.total_amount || 0).toLocaleString('en-IN')}
                    </span>
                    <button
                      onClick={() => onDownloadBill(bill)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-100 transition-colors"
                      title={`Download ${bill.invoice_id}`}
                    >
                      <Download size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
