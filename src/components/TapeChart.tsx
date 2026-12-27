import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Plus,
  Loader2,
  Check,
  AlertCircle,
  GripVertical,
  Wrench,
  X,
} from 'lucide-react';
import { FolioLedgerMap, PmsBooking, PmsRoom, RoomMaintenanceBlock } from './types';
import { calculateNightsSafe, computeGroupFolioSummary } from '../utils/gst';

export interface TapeChartReschedulePayload {
  booking: PmsBooking;
  newCheckIn: string;
  newCheckOut: string;
  newRoomId: number;
  newRoomNumber: string;
}

interface TapeChartProps {
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  folioLedger: FolioLedgerMap;
  todayDate: string;
  maintenanceBlocks?: RoomMaintenanceBlock[];
  onAddMaintenanceBlock?: (block: Omit<RoomMaintenanceBlock, 'id' | 'created_at'>) => Promise<void>;
  onRemoveMaintenanceBlock?: (id: string) => Promise<void>;
  onSelectEmptyCell: (roomNumber: string, dateStr: string) => void;
  onOpenStayFolio: (booking: PmsBooking) => void;
  onRescheduleBooking?: (payload: TapeChartReschedulePayload) => Promise<{ success: boolean; error?: string }>;
}

type DragMode = 'move' | 'resize-left' | 'resize-right';

interface ActiveDragState {
  booking: PmsBooking;
  mode: DragMode;
  origRowIdx: number;
  startX: number;
  startY: number;
  didMove: boolean;
  previewCheckIn: string;
  previewCheckOut: string;
  previewRowIdx: number;
  hasConflict: boolean;
  conflictLabel: string;
}

const ROW_HEIGHT = 54;

function addDays(dateStr: string, days: number): string {
  const clean = String(dateStr || '').split('T')[0];
  const d = new Date(`${clean}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortDateLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export const TapeChart: React.FC<TapeChartProps> = ({
  rooms,
  bookings,
  folioLedger,
  todayDate,
  maintenanceBlocks = [],
  onAddMaintenanceBlock,
  onRemoveMaintenanceBlock,
  onSelectEmptyCell,
  onOpenStayFolio,
  onRescheduleBooking,
}) => {
  const [startDate, setStartDate] = useState(addDays(todayDate, -1));
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14);
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [onlyDueFilter, setOnlyDueFilter] = useState(false);
  const [mobileDay, setMobileDay] = useState(todayDate);

  // Quick Room Maintenance block form state
  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintRoomId, setMaintRoomId] = useState<string>('');
  const [maintStart, setMaintStart] = useState(todayDate);
  const [maintEnd, setMaintEnd] = useState(addDays(todayDate, 2));
  const [maintReason, setMaintReason] = useState('AC Repair');
  const [savingMaint, setSavingMaint] = useState(false);

  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const dragRef = useRef<ActiveDragState | null>(null);
  const suppressClickRef = useRef<boolean>(false);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const days = useMemo(() => {
    const arr: { iso: string; dayShort: string; dateNum: number; monthShort: string; isWeekend: boolean; isToday: boolean }[] = [];
    for (let i = 0; i < windowDays; i++) {
      const iso = addDays(startDate, i);
      const d = new Date(`${iso}T00:00:00`);
      arr.push({
        iso,
        dayShort: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        dateNum: d.getDate(),
        monthShort: d.toLocaleDateString('en-IN', { month: 'short' }),
        isWeekend: d.getDay() === 0 || d.getDay() === 6,
        isToday: iso === todayDate,
      });
    }
    return arr;
  }, [startDate, windowDays, todayDate]);

  const endDate = useMemo(() => addDays(startDate, windowDays), [startDate, windowDays]);

  const floors = useMemo(() => {
    const set = new Set<string>();
    rooms.forEach((r) => {
      const num = String(r.room_number || '').trim();
      set.add(num.length >= 3 ? num[0] : 'G');
    });
    return Array.from(set).sort();
  }, [rooms]);

  const sortedRooms = useMemo(() => {
    return [...rooms]
      .filter((r) => {
        if (floorFilter === 'all') return true;
        const num = String(r.room_number || '').trim();
        return (num.length >= 3 ? num[0] : 'G') === floorFilter;
      })
      .sort((a, b) => String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }));
  }, [rooms, floorFilter]);

  const confirmedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed'),
    [bookings]
  );

  // Index bookings by booking_id for accurate group balance computation
  const bookingsByGroup = useMemo(() => {
    const map = new Map<string, PmsBooking[]>();
    confirmedBookings.forEach((b) => {
      const key = b.booking_id || String(b.id);
      const list = map.get(key) || [];
      list.push(b);
      map.set(key, list);
    });
    return map;
  }, [confirmedBookings]);

  const getStayPaymentState = (booking: PmsBooking) => {
    const key = booking.booking_id || String(booking.id);
    const group = bookingsByGroup.get(key) || [booking];
    const folio = folioLedger[key];
    const summary = computeGroupFolioSummary(group, folio, 'Normal');
    if (booking.is_billed && summary.balanceDue <= 0) return { label: 'Settled', due: 0 };
    if (summary.balanceDue <= 0 && summary.grandTotal > 0) return { label: 'Paid', due: 0 };
    return { label: 'Due', due: summary.balanceDue };
  };

  const dueSummary = useMemo(() => {
    const seenGroups = new Set<string>();
    let count = 0;
    let totalDue = 0;
    confirmedBookings.forEach((b) => {
      if (b.check_out <= startDate || b.check_in >= endDate) return;
      const key = b.booking_id || String(b.id);
      if (seenGroups.has(key)) return;
      seenGroups.add(key);
      const group = bookingsByGroup.get(key) || [b];
      const folio = folioLedger[key];
      const summary = computeGroupFolioSummary(group, folio, 'Normal');
      if (summary.balanceDue > 0) {
        count += 1;
        totalDue += summary.balanceDue;
      }
    });
    return { count, totalDue: Math.round(totalDue) };
  }, [confirmedBookings, bookingsByGroup, folioLedger, startDate, endDate]);

  const checkConflict = useCallback(
    (excludeId: number, targetRoom: PmsRoom, checkIn: string, checkOut: string): { hasConflict: boolean; label: string } => {
      const maintConflict = maintenanceBlocks.find((m) => {
        const sameRoom =
          Number(m.room_id) === Number(targetRoom.id) ||
          String(m.room_number) === String(targetRoom.room_number);
        if (!sameRoom) return false;
        return m.start_date < checkOut && m.end_date > checkIn;
      });
      if (maintConflict) {
        return {
          hasConflict: true,
          label: `Blocked: ${maintConflict.reason || 'Maintenance'}`,
        };
      }
      const conflict = confirmedBookings.find((b) => {
        if (b.id === excludeId) return false;
        const sameRoom =
          Number(b.room_id) === Number(targetRoom.id) ||
          String(b.room_number) === String(targetRoom.room_number);
        if (!sameRoom) return false;
        return b.check_in < checkOut && b.check_out > checkIn;
      });
      if (!conflict) return { hasConflict: false, label: '' };
      return {
        hasConflict: true,
        label: `Conflict: ${conflict.guest_name} (${shortDateLabel(conflict.check_in)}–${shortDateLabel(conflict.check_out)})`,
      };
    },
    [confirmedBookings]
  );

  const cellWidth = windowDays === 7 ? 120 : windowDays === 14 ? 86 : 56;

  // Pointer drag listeners (handles left-resize, right-resize, and full-bar move cleanly!)
  const startDrag = useCallback(
    (e: React.PointerEvent, booking: PmsBooking, rowIdx: number, mode: DragMode) => {
      if (!onRescheduleBooking || savingId !== null) return;
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();

      const origIn = String(booking.check_in || '').split('T')[0];
      const origOut = String(booking.check_out || '').split('T')[0];

      const initial: ActiveDragState = {
        booking,
        mode,
        origRowIdx: rowIdx,
        startX: e.clientX,
        startY: e.clientY,
        didMove: false,
        previewCheckIn: origIn,
        previewCheckOut: origOut,
        previewRowIdx: rowIdx,
        hasConflict: false,
        conflictLabel: '',
      };
      dragRef.current = initial;
      setDragState(initial);
    },
    [onRescheduleBooking, savingId]
  );

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;

      const dx = e.clientX - cur.startX;
      const dy = e.clientY - cur.startY;
      const movedEnough = cur.didMove || Math.abs(dx) > 5 || Math.abs(dy) > 5;
      if (!movedEnough) return;

      const dayDelta = Math.round(dx / cellWidth);
      const origIn = String(cur.booking.check_in || '').split('T')[0];
      const origOut = String(cur.booking.check_out || '').split('T')[0];

      let nextIn = origIn;
      let nextOut = origOut;
      let nextRowIdx = cur.origRowIdx;

      if (cur.mode === 'resize-right') {
        const candidateOut = addDays(origOut, dayDelta);
        const minOut = addDays(origIn, 1);
        nextOut = candidateOut >= minOut ? candidateOut : minOut;
      } else if (cur.mode === 'resize-left') {
        const candidateIn = addDays(origIn, dayDelta);
        const maxIn = addDays(origOut, -1);
        nextIn = candidateIn <= maxIn ? candidateIn : maxIn;
      } else {
        nextIn = addDays(origIn, dayDelta);
        nextOut = addDays(origOut, dayDelta);
        const rowDelta = Math.round(dy / ROW_HEIGHT);
        nextRowIdx = Math.max(0, Math.min(sortedRooms.length - 1, cur.origRowIdx + rowDelta));
      }

      const targetRoom = sortedRooms[nextRowIdx];
      const { hasConflict, label } = targetRoom
        ? checkConflict(cur.booking.id, targetRoom, nextIn, nextOut)
        : { hasConflict: true, label: 'Invalid room' };

      const updated: ActiveDragState = {
        ...cur,
        didMove: true,
        previewCheckIn: nextIn,
        previewCheckOut: nextOut,
        previewRowIdx: nextRowIdx,
        hasConflict,
        conflictLabel: label,
      };
      dragRef.current = updated;
      setDragState(updated);
    };

    const handleUp = async () => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (!cur || !cur.didMove) return;

      // Prevent the subsequent click event from opening the folio drawer
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 150);

      const origIn = String(cur.booking.check_in || '').split('T')[0];
      const origOut = String(cur.booking.check_out || '').split('T')[0];
      const targetRoom = sortedRooms[cur.previewRowIdx];
      if (!targetRoom) return;

      const changed =
        cur.previewCheckIn !== origIn ||
        cur.previewCheckOut !== origOut ||
        Number(targetRoom.id) !== Number(cur.booking.room_id);

      if (!changed) return;

      if (cur.hasConflict) {
        showNotice('error', cur.conflictLabel || 'Dates overlap another booking on this room.');
        return;
      }

      if (!onRescheduleBooking) return;

      setSavingId(cur.booking.id);
      try {
        const res = await onRescheduleBooking({
          booking: cur.booking,
          newCheckIn: cur.previewCheckIn,
          newCheckOut: cur.previewCheckOut,
          newRoomId: targetRoom.id,
          newRoomNumber: String(targetRoom.room_number),
        });
        if (res.success) {
          const n = calculateNightsSafe(cur.previewCheckIn, cur.previewCheckOut);
          showNotice(
            'success',
            `Updated ${cur.booking.guest_name}: Rm #${targetRoom.room_number} · ${shortDateLabel(cur.previewCheckIn)} → ${shortDateLabel(cur.previewCheckOut)} (${n}n)`
          );
        } else {
          showNotice('error', res.error || 'Could not update booking.');
        }
      } catch (err: any) {
        showNotice('error', err?.message || 'Could not update booking.');
      } finally {
        setSavingId(null);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragState !== null, cellWidth, sortedRooms, checkConflict, onRescheduleBooking, showNotice]);

  // Precompute room bars inside the visible window
  const roomBars = useMemo(() => {
    const map = new Map<string, { booking: PmsBooking; startIdx: number; span: number; startsBefore: boolean; endsAfter: boolean }[]>();
    sortedRooms.forEach((room) => {
      const rNum = String(room.room_number);
      const stays = confirmedBookings
        .filter((b) => String(b.room_number) === rNum && b.check_in < endDate && b.check_out > startDate)
        .map((b) => {
          const clampedStart = b.check_in < startDate ? startDate : b.check_in;
          const clampedEnd = b.check_out > endDate ? endDate : b.check_out;
          const startIdx = days.findIndex((d) => d.iso === clampedStart);
          const span = Math.max(
            1,
            Math.round(
              (new Date(`${clampedEnd}T00:00:00`).getTime() - new Date(`${clampedStart}T00:00:00`).getTime()) /
                86400000
            )
          );
          return {
            booking: b,
            startIdx: Math.max(0, startIdx),
            span,
            startsBefore: b.check_in < startDate,
            endsAfter: b.check_out > endDate,
          };
        })
        .sort((a, b) => a.startIdx - b.startIdx);
      map.set(rNum, stays);
    });
    return map;
  }, [sortedRooms, confirmedBookings, startDate, endDate, days]);

  const monthHeading = useMemo(() => {
    const first = new Date(`${startDate}T00:00:00`);
    const last = new Date(`${addDays(startDate, windowDays - 1)}T00:00:00`);
    const fLabel = first.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const lLabel = last.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    return fLabel === lLabel ? fLabel : `${first.toLocaleDateString('en-IN', { month: 'short' })} – ${lLabel}`;
  }, [startDate, windowDays]);

  // Mobile single-day occupancy view
  const mobileRoomStatus = useMemo(() => {
    return sortedRooms.map((room) => {
      const rNum = String(room.room_number);
      const stay = confirmedBookings.find(
        (b) => String(b.room_number) === rNum && b.check_in <= mobileDay && b.check_out > mobileDay
      );
      return { room, stay };
    });
  }, [sortedRooms, confirmedBookings, mobileDay]);

  const computeBarGeometry = (checkIn: string, checkOut: string) => {
    if (checkOut <= startDate || checkIn >= endDate) return null;
    const clampedStart = checkIn < startDate ? startDate : checkIn;
    const clampedEnd = checkOut > endDate ? endDate : checkOut;
    const startIdx = Math.max(0, days.findIndex((d) => d.iso === clampedStart));
    const span = Math.max(
      1,
      Math.round(
        (new Date(`${clampedEnd}T00:00:00`).getTime() - new Date(`${clampedStart}T00:00:00`).getTime()) /
          86400000
      )
    );
    return {
      leftPx: startIdx * cellWidth + 3,
      widthPx: Math.max(span * cellWidth - 6, 36),
      startsBefore: checkIn < startDate,
      endsAfter: checkOut > endDate,
    };
  };

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Tape Chart</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Drag bar edges to extend/shorten dates, drag a bar to move rooms, or tap for folio &amp; payments
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date navigation */}
          <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden h-9">
            <button
              onClick={() => setStartDate(addDays(startDate, -7))}
              className="h-full px-2.5 hover:bg-slate-50 text-slate-600 transition-colors"
              aria-label="Previous week"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => {
                setStartDate(addDays(todayDate, -1));
                setMobileDay(todayDate);
              }}
              className="h-full px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 border-x border-slate-200 whitespace-nowrap"
            >
              Today · {monthHeading}
            </button>
            <button
              onClick={() => setStartDate(addDays(startDate, 7))}
              className="h-full px-2.5 hover:bg-slate-50 text-slate-600 transition-colors"
              aria-label="Next week"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Window range (desktop) */}
          <div className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([7, 14, 30] as const).map((n) => (
              <button
                key={n}
                onClick={() => setWindowDays(n)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  windowDays === n ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {n}d
              </button>
            ))}
          </div>

          {/* Floor filter */}
          {floors.length > 1 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar">
              <button
                onClick={() => setFloorFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  floorFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
              {floors.map((fl) => (
                <button
                  key={fl}
                  onClick={() => setFloorFilter(fl)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    floorFilter === fl ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fl === 'G' ? 'G' : `F${fl}`}
                </button>
              ))}
            </div>
          )}

          {/* Unpaid Balance Highlight Toggle */}
          <button
            type="button"
            onClick={() => setOnlyDueFilter((v) => !v)}
            className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              onlyDueFilter
                ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                : dueSummary.count > 0
                  ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="Highlight stays with unpaid balance"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                onlyDueFilter ? 'bg-white' : dueSummary.count > 0 ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
            <span>
              {dueSummary.count > 0
                ? `${dueSummary.count} Due · ₹${dueSummary.totalDue.toLocaleString('en-IN')}`
                : 'All Paid'}
            </span>
          </button>

          {/* Block Room Maintenance Button */}
          {onAddMaintenanceBlock && (
            <button
              type="button"
              onClick={() => {
                if (!maintRoomId && sortedRooms[0]) setMaintRoomId(String(sortedRooms[0].id));
                setShowMaintForm((v) => !v);
              }}
              className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                showMaintForm
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Wrench size={13} />
              <span>Block Room</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Room Maintenance Block Form */}
      {showMaintForm && onAddMaintenanceBlock && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const room = rooms.find((r) => String(r.id) === maintRoomId) || sortedRooms[0];
            if (!room || !maintStart || !maintEnd || maintEnd <= maintStart) {
              showNotice('error', 'Choose a room and ensure end date is after start date.');
              return;
            }
            setSavingMaint(true);
            try {
              await onAddMaintenanceBlock({
                room_id: room.id,
                room_number: String(room.room_number),
                start_date: maintStart,
                end_date: maintEnd,
                reason: maintReason.trim() || 'Maintenance',
              });
              showNotice('success', `Blocked Room #${room.room_number} (${shortDateLabel(maintStart)} – ${shortDateLabel(maintEnd)})`);
              setShowMaintForm(false);
            } catch {
              showNotice('error', 'Could not save maintenance block.');
            } finally {
              setSavingMaint(false);
            }
          }}
          className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-end gap-3"
        >
          <div className="space-y-1 min-w-[140px]">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Room</label>
            <select
              value={maintRoomId}
              onChange={(e) => setMaintRoomId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold outline-none focus:border-primary"
            >
              {sortedRooms.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  Room {r.room_number} — {r.type}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">From</label>
            <input
              type="date"
              required
              value={maintStart}
              onChange={(e) => setMaintStart(e.target.value)}
              className="h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-mono outline-none focus:border-primary"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Until (Check-out)</label>
            <input
              type="date"
              required
              value={maintEnd}
              onChange={(e) => setMaintEnd(e.target.value)}
              className="h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-mono outline-none focus:border-primary"
            />
          </div>
          <div className="space-y-1 flex-1 min-w-[180px]">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Reason</label>
            <input
              type="text"
              value={maintReason}
              onChange={(e) => setMaintReason(e.target.value)}
              placeholder="AC Repair, Painting, Deep Clean..."
              className="w-full h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs outline-none focus:border-primary"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={savingMaint}
              className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Wrench size={13} />
              {savingMaint ? 'Saving...' : 'Block Dates'}
            </button>
            <button
              type="button"
              onClick={() => setShowMaintForm(false)}
              className="h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              aria-label="Close maintenance form"
            >
              <X size={14} />
            </button>
          </div>
          <div className="w-full flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-bold text-slate-400">Quick:</span>
            {['AC Repair', 'Plumbing', 'Deep Clean', 'Painting', 'Out of Order'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMaintReason(preset)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                  maintReason === preset
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </form>
      )}

      {/* Live drag feedback / save status banner */}
      {(notice || savingId !== null) && (
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border ${
            savingId !== null
              ? 'bg-sky-50 border-sky-200 text-sky-800'
              : notice?.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {savingId !== null ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              <span>Saving booking schedule change...</span>
            </>
          ) : notice?.type === 'success' ? (
            <>
              <Check size={14} />
              <span>{notice.text}</span>
            </>
          ) : (
            <>
              <AlertCircle size={14} />
              <span>{notice?.text}</span>
            </>
          )}
        </div>
      )}

      {/* Mobile Day-Stepped Room Timeline */}
      <div className="md:hidden space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2">
          <button
            onClick={() => setMobileDay(addDays(mobileDay, -1))}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Previous day"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex items-center gap-2">
            <CalendarDays size={15} className="text-primary" />
            <input
              type="date"
              value={mobileDay}
              onChange={(e) => setMobileDay(e.target.value)}
              className="text-sm font-mono font-semibold text-slate-900 bg-transparent outline-none tabular-nums"
            />
          </div>
          <button
            onClick={() => setMobileDay(addDays(mobileDay, 1))}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Next day"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="space-y-2">
          {mobileRoomStatus.map(({ room, stay }) => {
            if (!stay) {
              return (
                <button
                  key={room.id}
                  onClick={() => onSelectEmptyCell(String(room.room_number), mobileDay)}
                  className="w-full text-left bg-white border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3 active:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        Room {room.room_number}
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700">Vacant</span>
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{room.type}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0">
                    <Plus size={14} /> Book
                  </span>
                </button>
              );
            }
            const payState = getStayPaymentState(stay);
            return (
              <button
                key={room.id}
                onClick={() => onOpenStayFolio(stay)}
                className="w-full text-left bg-slate-50 border border-slate-300 rounded-xl p-3.5 flex items-center justify-between gap-3 active:bg-slate-100"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      Room {room.room_number}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        payState.due > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {payState.due > 0 ? `Due ₹${Math.round(payState.due).toLocaleString('en-IN')}` : payState.label}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 truncate mt-0.5">{stay.guest_name}</p>
                  <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                    {stay.check_in} → {stay.check_out} ({calculateNightsSafe(stay.check_in, stay.check_out)}n)
                  </p>
                </div>
                <span className="text-xs font-medium text-primary shrink-0">Folio</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Multi-Day Interactive Gantt Tape Chart */}
      <div className={`hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden ${dragState?.didMove ? 'select-none' : ''}`}>
        <div className="overflow-x-auto pms-scroll">
          <div style={{ minWidth: `${176 + windowDays * cellWidth}px` }}>
            {/* Calendar Header Row */}
            <div className="flex border-b border-slate-200 bg-slate-50 sticky top-0 z-10">
              <div className="w-[176px] shrink-0 px-4 py-3 border-r border-slate-200 sticky left-0 z-20 bg-slate-50 flex items-end">
                <span className="text-xs font-semibold text-slate-600">Room ({sortedRooms.length})</span>
              </div>
              <div className="flex flex-1">
                {days.map((d) => (
                  <div
                    key={d.iso}
                    style={{ width: `${cellWidth}px` }}
                    className={`shrink-0 py-2.5 text-center border-r border-slate-200/70 last:border-r-0 ${
                      d.isToday
                        ? 'bg-primary-light/80'
                        : d.isWeekend
                          ? 'bg-slate-100/70'
                          : ''
                    }`}
                  >
                    <p
                      className={`text-[10px] font-medium ${
                        d.isToday ? 'text-primary font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {d.dayShort}
                    </p>
                    <p
                      className={`text-sm font-mono font-semibold tabular-nums leading-tight mt-0.5 ${
                        d.isToday ? 'text-primary' : 'text-slate-900'
                      }`}
                    >
                      {d.dateNum}
                    </p>
                    {d.dateNum === 1 || d.iso === startDate ? (
                      <p className="text-[9px] text-slate-400 font-medium">{d.monthShort}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            {/* Room Rows */}
            <div className="divide-y divide-slate-200">
              {sortedRooms.map((room, rowIdx) => {
                const rNum = String(room.room_number);
                const bars = roomBars.get(rNum) || [];
                const isDropTargetRow = Boolean(dragState?.didMove && dragState.previewRowIdx === rowIdx);
                const previewGeom =
                  isDropTargetRow && dragState
                    ? computeBarGeometry(dragState.previewCheckIn, dragState.previewCheckOut)
                    : null;

                return (
                  <div
                    key={room.id}
                    style={{ height: `${ROW_HEIGHT}px` }}
                    className={`flex relative group ${isDropTargetRow ? 'bg-sky-50/40' : ''}`}
                  >
                    {/* Sticky Room Label */}
                    <div
                      className={`w-[176px] shrink-0 px-4 border-r border-slate-200 sticky left-0 z-10 flex flex-col justify-center transition-colors ${
                        isDropTargetRow
                          ? 'bg-sky-50 text-sky-900'
                          : 'bg-white group-hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {rNum}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          ₹{Number(room.price || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500 truncate">
                        {room.type.replace('Double Bed Room', 'Double').replace('Four Bed ', '4-Bed ')}
                      </span>
                    </div>

                    {/* Grid Day Cells + Overlaid Stay Bars */}
                    <div className="flex flex-1 relative">
                      {days.map((d) => (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => onSelectEmptyCell(rNum, d.iso)}
                          style={{ width: `${cellWidth}px` }}
                          className={`shrink-0 h-full border-r border-slate-100 last:border-r-0 transition-colors hover:bg-primary-light/60 ${
                            d.isToday
                              ? 'bg-primary-light/25'
                              : d.isWeekend
                                ? 'bg-slate-50/60'
                                : 'bg-white/70'
                          }`}
                          title={`Book Room ${rNum} from ${d.iso}`}
                          aria-label={`Book Room ${rNum} from ${d.iso}`}
                        />
                      ))}

                      {/* Room Maintenance / Out-of-Order Blocks */}
                      {maintenanceBlocks
                        .filter(
                          (m) =>
                            (Number(m.room_id) === Number(room.id) || String(m.room_number) === rNum) &&
                            m.end_date > startDate &&
                            m.start_date < endDate
                        )
                        .map((block) => {
                          const geom = computeBarGeometry(block.start_date, block.end_date);
                          if (!geom) return null;
                          return (
                            <div
                              key={block.id}
                              style={{
                                left: `${geom.leftPx}px`,
                                width: `${geom.widthPx}px`,
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, rgba(190,18,60,0.08) 0px, rgba(190,18,60,0.08) 6px, rgba(255,241,242,0.95) 6px, rgba(255,241,242,0.95) 12px)',
                              }}
                              className={`absolute top-[7px] bottom-[7px] px-2 flex items-center justify-between gap-1.5 border border-dashed border-rose-400 text-rose-800 z-[4] ${
                                geom.startsBefore ? 'rounded-l-none' : 'rounded-l-md'
                              } ${geom.endsAfter ? 'rounded-r-none' : 'rounded-r-md'}`}
                              title={`Maintenance: ${block.reason} (${block.start_date} to ${block.end_date})`}
                            >
                              <div className="flex items-center gap-1 min-w-0">
                                <Wrench size={11} className="shrink-0 text-rose-600" />
                                <span className="truncate text-[10px] font-bold">
                                  {block.reason || 'Out of Order'}
                                </span>
                              </div>
                              {onRemoveMaintenanceBlock && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRemoveMaintenanceBlock(block.id);
                                  }}
                                  className="p-0.5 rounded hover:bg-rose-200/70 text-rose-700 shrink-0"
                                  title="Remove maintenance block"
                                >
                                  <X size={11} />
                                </button>
                              )}
                            </div>
                          );
                        })}

                      {/* Stay Bars */}
                      {bars.map(({ booking, startIdx, span, startsBefore, endsAfter }) => {
                        const leftPx = startIdx * cellWidth + 3;
                        const widthPx = span * cellWidth - 6;
                        const payState = getStayPaymentState(booking);
                        const isSettled = payState.due <= 0;
                        const hasDue = payState.due > 0;
                        const nights = calculateNightsSafe(booking.check_in, booking.check_out);
                        const isBeingDragged = Boolean(dragState?.didMove && dragState.booking.id === booking.id);
                        const isSavingThis = savingId === booking.id;
                        const dimmedByFilter = onlyDueFilter && !hasDue;

                        return (
                          <div
                            key={`${booking.id}-${booking.room_number}`}
                            onPointerDown={(e) => startDrag(e, booking, rowIdx, 'move')}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (suppressClickRef.current) return;
                              onOpenStayFolio(booking);
                            }}
                            style={{ left: `${leftPx}px`, width: `${Math.max(widthPx, 36)}px` }}
                            className={`group/bar absolute top-[7px] bottom-[7px] px-2.5 flex items-center justify-between gap-1.5 text-left transition-all z-[5] border ${
                              onRescheduleBooking ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                            } ${
                              isBeingDragged
                                ? 'opacity-35 scale-[0.99]'
                                : dimmedByFilter
                                  ? 'opacity-20'
                                  : 'opacity-100'
                            } ${
                              startsBefore ? 'rounded-l-none' : 'rounded-l-md'
                            } ${endsAfter ? 'rounded-r-none' : 'rounded-r-md'} ${
                              booking.is_billed
                                ? 'bg-slate-800 hover:bg-slate-900 border-slate-900 text-white'
                                : isSettled
                                  ? 'bg-primary hover:bg-primary-hover border-primary text-white'
                                  : 'bg-amber-50 hover:bg-amber-100 border-amber-400 border-l-4 border-l-rose-500 text-slate-900 shadow-xs'
                            }`}
                            title={`${booking.guest_name} · ${booking.check_in} to ${booking.check_out} (${nights}n)${hasDue ? ` · Balance Due ₹${Math.round(payState.due).toLocaleString('en-IN')}` : ' · Paid'} · Drag edges to extend/shorten, drag bar to move room`}
                          >
                            {/* Left resize handle (change check-in date) */}
                            {onRescheduleBooking && !startsBefore && (
                              <div
                                onPointerDown={(e) => startDrag(e, booking, rowIdx, 'resize-left')}
                                onClick={(e) => e.stopPropagation()}
                                title="Drag to change check-in date"
                                className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center opacity-0 group-hover/bar:opacity-100 transition-opacity z-10"
                              >
                                <span
                                  className={`w-1 h-4 rounded-full ${
                                    booking.is_billed || isSettled ? 'bg-white/80' : 'bg-rose-600/80'
                                  }`}
                                />
                              </div>
                            )}

                            <div className="flex items-center gap-1 min-w-0 flex-1 pl-0.5">
                              {isSavingThis ? (
                                <Loader2 size={12} className="animate-spin shrink-0 opacity-80" />
                              ) : onRescheduleBooking ? (
                                <GripVertical
                                  size={12}
                                  className="shrink-0 opacity-0 group-hover/bar:opacity-50 transition-opacity -ml-1"
                                />
                              ) : null}
                              <span className="truncate text-xs font-semibold leading-none">
                                {booking.guest_name}
                              </span>
                            </div>

                            {hasDue ? (
                              widthPx > 82 ? (
                                <span className="text-[10px] font-mono font-bold tabular-nums shrink-0 px-1.5 py-0.5 rounded bg-rose-600 text-white leading-none">
                                  Due ₹{Math.round(payState.due).toLocaleString('en-IN')}
                                </span>
                              ) : (
                                <span
                                  className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                                  title={`Due ₹${Math.round(payState.due)}`}
                                />
                              )
                            ) : widthPx > 84 ? (
                              <span className="text-[10px] font-mono tabular-nums shrink-0 pr-0.5 text-white/85 inline-flex items-center gap-0.5">
                                <Check size={10} />
                                {nights}n
                              </span>
                            ) : null}

                            {/* Right resize handle (extend / shorten check-out date) */}
                            {onRescheduleBooking && !endsAfter && (
                              <div
                                onPointerDown={(e) => startDrag(e, booking, rowIdx, 'resize-right')}
                                onClick={(e) => e.stopPropagation()}
                                title="Drag to extend or shorten check-out date"
                                className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center opacity-0 group-hover/bar:opacity-100 transition-opacity z-10"
                              >
                                <span
                                  className={`w-1 h-4 rounded-full ${
                                    booking.is_billed || isSettled ? 'bg-white/80' : 'bg-amber-600/80'
                                  }`}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {/* Live Ghost Preview Bar while dragging/resizing */}
                      {isDropTargetRow && dragState && previewGeom && (
                        <div
                          style={{ left: `${previewGeom.leftPx}px`, width: `${previewGeom.widthPx}px` }}
                          className={`absolute top-[6px] bottom-[6px] rounded-md border-2 border-dashed z-20 pointer-events-none flex items-center justify-center px-2 shadow-md ${
                            dragState.hasConflict
                              ? 'bg-rose-500/20 border-rose-600 text-rose-900'
                              : 'bg-sky-500/20 border-sky-600 text-sky-900'
                          }`}
                        >
                          <span className="text-[10px] font-bold truncate">
                            {dragState.booking.guest_name}
                          </span>
                          {/* Floating info pill above preview bar */}
                          <div
                            className={`absolute -top-7 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shadow-md ${
                              dragState.hasConflict ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
                            }`}
                          >
                            {dragState.hasConflict
                              ? dragState.conflictLabel
                              : `Rm #${rNum} · ${shortDateLabel(dragState.previewCheckIn)} → ${shortDateLabel(dragState.previewCheckOut)} (${calculateNightsSafe(dragState.previewCheckIn, dragState.previewCheckOut)}n)`}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {sortedRooms.length === 0 && (
                <div className="py-12 text-center text-sm text-slate-500">
                  No rooms match this filter.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Unboxed Legend */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex flex-wrap items-center gap-6 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-amber-50 border border-amber-400 border-l-2 border-l-rose-500" aria-hidden="true" />
            Balance Due
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-primary" aria-hidden="true" />
            Paid (Unbilled)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-slate-800" aria-hidden="true" />
            Invoiced
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-xs bg-rose-50 border border-dashed border-rose-400" aria-hidden="true" />
            Maintenance Block
          </span>
          <span className="text-slate-500 font-medium hidden sm:inline">
            Tip: Hover any bar edge to drag &amp; resize dates, or drag center to move room
          </span>
          <span className="text-slate-400 ml-auto hidden lg:inline">
            Showing {windowDays} days starting {startDate}
          </span>
        </div>
      </div>
    </div>
  );
};
