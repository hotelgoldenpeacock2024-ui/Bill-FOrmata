import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Plus } from 'lucide-react';
import { FolioLedgerMap, PmsBooking, PmsRoom } from './types';
import { calculateNightsSafe, computeGroupFolioSummary } from '../utils/gst';

interface TapeChartProps {
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  folioLedger: FolioLedgerMap;
  todayDate: string;
  onSelectEmptyCell: (roomNumber: string, dateStr: string) => void;
  onOpenStayFolio: (booking: PmsBooking) => void;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const TapeChart: React.FC<TapeChartProps> = ({
  rooms,
  bookings,
  folioLedger,
  todayDate,
  onSelectEmptyCell,
  onOpenStayFolio,
}) => {
  const [startDate, setStartDate] = useState(addDays(todayDate, -1));
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14);
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [mobileDay, setMobileDay] = useState(todayDate);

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
    const summary = computeGroupFolioSummary(group, folio, true, 'Normal');
    if (booking.is_billed && summary.balanceDue <= 0) return { label: 'Settled', due: 0 };
    if (summary.balanceDue <= 0 && summary.grandTotal > 0) return { label: 'Paid', due: 0 };
    return { label: 'Due', due: summary.balanceDue };
  };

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

  const cellWidth = windowDays === 7 ? 120 : windowDays === 14 ? 86 : 56;

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Tape Chart</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Multi-day reservation timeline · tap a stay bar for folio & payments, or an empty cell to book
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
        </div>
      </div>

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

      {/* Desktop Multi-Day Gantt Tape Chart */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden">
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
              {sortedRooms.map((room) => {
                const rNum = String(room.room_number);
                const bars = roomBars.get(rNum) || [];

                return (
                  <div key={room.id} className="flex relative h-[54px] group">
                    {/* Sticky Room Label */}
                    <div className="w-[176px] shrink-0 px-4 border-r border-slate-200 sticky left-0 z-10 bg-white group-hover:bg-slate-50 flex flex-col justify-center transition-colors">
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
                                : 'bg-white'
                          }`}
                          title={`Book Room ${rNum} from ${d.iso}`}
                          aria-label={`Book Room ${rNum} from ${d.iso}`}
                        />
                      ))}

                      {/* Stay Bars */}
                      {bars.map(({ booking, startIdx, span, startsBefore, endsAfter }) => {
                        const leftPx = startIdx * cellWidth + 3;
                        const widthPx = span * cellWidth - 6;
                        const payState = getStayPaymentState(booking);
                        const isSettled = payState.due <= 0;
                        const nights = calculateNightsSafe(booking.check_in, booking.check_out);

                        return (
                          <button
                            key={`${booking.id}-${booking.room_number}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenStayFolio(booking);
                            }}
                            style={{ left: `${leftPx}px`, width: `${Math.max(widthPx, 36)}px` }}
                            className={`absolute top-[7px] bottom-[7px] px-2.5 flex items-center justify-between gap-2 text-left transition-all z-[5] border ${
                              startsBefore ? 'rounded-l-none' : 'rounded-l-md'
                            } ${endsAfter ? 'rounded-r-none' : 'rounded-r-md'} ${
                              booking.is_billed
                                ? 'bg-slate-800 hover:bg-slate-900 border-slate-900 text-white'
                                : isSettled
                                  ? 'bg-primary hover:bg-primary-hover border-primary text-white'
                                  : 'bg-white hover:bg-amber-50 border-amber-400 text-slate-900 shadow-xs'
                            }`}
                            title={`${booking.guest_name} · ${booking.check_in} to ${booking.check_out} (${nights}n) · ${payState.due > 0 ? `Due ₹${Math.round(payState.due)}` : payState.label}`}
                          >
                            <span className="truncate text-xs font-semibold leading-none">
                              {booking.guest_name}
                            </span>
                            {widthPx > 90 && (
                              <span
                                className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                  booking.is_billed || isSettled ? 'text-white/80' : 'text-amber-700 font-semibold'
                                }`}
                              >
                                {payState.due > 0 ? `₹${Math.round(payState.due)}` : `${nights}n`}
                              </span>
                            )}
                          </button>
                        );
                      })}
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
            <span className="w-3 h-3 rounded-xs bg-white border border-amber-400" aria-hidden="true" />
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
          <span className="text-slate-400 ml-auto hidden sm:inline">
            Showing {windowDays} days starting {startDate}
          </span>
        </div>
      </div>
    </div>
  );
};
