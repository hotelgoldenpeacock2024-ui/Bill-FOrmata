import React, { useMemo, useState } from 'react';
import {
  LogOut,
  Sparkles,
  BedDouble,
  CheckCircle2,
  Circle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Printer,
  Clock,
  Users,
} from 'lucide-react';
import { PmsBooking, PmsRoom } from './types';

export type HousekeepingCategory = 'checkout' | 'service' | 'bedsheet';
export type HousekeepingStatusMap = Record<string, boolean>;

interface HousekeepingViewProps {
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  todayDate: string;
  formatDate: (date: string) => string;
  hkStatus: HousekeepingStatusMap;
  savingStatus: boolean;
  onToggleDone: (taskKey: string) => void;
}

interface HousekeepingItem {
  taskKey: string;
  category: HousekeepingCategory;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  departureTime: string;
  adults: number;
  children: number;
  dayNumber: number;
  totalNights: number;
  note: string;
}

function parseLocalDate(dateStr: string): Date | null {
  const clean = String(dateStr || '').split('T')[0];
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function diffDays(startStr: string, endStr: string): number {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  if (!s || !e) return 0;
  return Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
}

function shiftDate(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr) || new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function compareRoomNumbers(a: string, b: string): number {
  const na = parseInt(a.replace(/\D/g, ''), 10);
  const nb = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b);
}

export const HousekeepingView: React.FC<HousekeepingViewProps> = ({
  rooms,
  bookings,
  todayDate,
  formatDate,
  hkStatus,
  savingStatus,
  onToggleDone,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [activeFilter, setActiveFilter] = useState<'all' | HousekeepingCategory>('all');

  const roomTypeByNumber = useMemo(() => {
    const map = new Map<string, string>();
    rooms.forEach((r) => map.set(String(r.room_number), r.type));
    return map;
  }, [rooms]);

  const { checkouts, bedsheets, services } = useMemo(() => {
    const checkoutMap = new Map<string, HousekeepingItem>();
    const bedsheetMap = new Map<string, HousekeepingItem>();
    const serviceMap = new Map<string, HousekeepingItem>();

    bookings.forEach((b) => {
      if (b.status !== 'confirmed') return;
      const checkInStr = String(b.check_in || '').split('T')[0];
      const checkOutStr = String(b.check_out || '').split('T')[0];
      if (!checkInStr || !checkOutStr) return;

      const roomNum = String(b.room_number || '').trim();
      if (!roomNum || roomNum === 'N/A') return;

      const totalNights = Math.max(1, diffDays(checkInStr, checkOutStr));
      const roomType = b.room_type && b.room_type !== 'N/A'
        ? b.room_type
        : roomTypeByNumber.get(roomNum) || 'Room';
      const departureTime = b.departure_time || b.check_out_time || '';

      // 1. Check-out rooms on selectedDate
      if (checkOutStr === selectedDate) {
        const taskKey = `${selectedDate}:checkout:${roomNum}`;
        checkoutMap.set(roomNum, {
          taskKey,
          category: 'checkout',
          roomNumber: roomNum,
          roomType,
          checkIn: checkInStr,
          checkOut: checkOutStr,
          departureTime,
          adults: Number(b.adults) || 0,
          children: Number(b.children) || 0,
          dayNumber: totalNights + 1,
          totalNights,
          note: departureTime ? `Check-out · ${departureTime}` : 'Check-out cleaning',
        });
        return;
      }

      // 2. Active stay-over rooms (checked in before selectedDate, checking out after selectedDate)
      if (checkInStr < selectedDate && selectedDate < checkOutStr) {
        const dayNumber = diffDays(checkInStr, selectedDate) + 1;
        // Day 3 (and every 3rd day: Day 3, 6, 9, ...) requires bed sheet change
        if (dayNumber >= 3 && dayNumber % 3 === 0) {
          const taskKey = `${selectedDate}:bedsheet:${roomNum}`;
          bedsheetMap.set(roomNum, {
            taskKey,
            category: 'bedsheet',
            roomNumber: roomNum,
            roomType,
            checkIn: checkInStr,
            checkOut: checkOutStr,
            departureTime,
            adults: Number(b.adults) || 0,
            children: Number(b.children) || 0,
            dayNumber,
            totalNights,
            note: `Day ${dayNumber} of stay · Change bed sheet & towels`,
          });
        } else {
          const taskKey = `${selectedDate}:service:${roomNum}`;
          serviceMap.set(roomNum, {
            taskKey,
            category: 'service',
            roomNumber: roomNum,
            roomType,
            checkIn: checkInStr,
            checkOut: checkOutStr,
            departureTime,
            adults: Number(b.adults) || 0,
            children: Number(b.children) || 0,
            dayNumber,
            totalNights,
            note: `Day ${dayNumber} of stay · Daily room service`,
          });
        }
      }
    });

    // Avoid listing a room in service/bedsheet if it's already checking out today
    checkoutMap.forEach((_val, roomNum) => {
      serviceMap.delete(roomNum);
      bedsheetMap.delete(roomNum);
    });
    bedsheetMap.forEach((_val, roomNum) => {
      serviceMap.delete(roomNum);
    });

    const sortItems = (m: Map<string, HousekeepingItem>) =>
      Array.from(m.values()).sort((a, b) => compareRoomNumbers(a.roomNumber, b.roomNumber));

    return {
      checkouts: sortItems(checkoutMap),
      bedsheets: sortItems(bedsheetMap),
      services: sortItems(serviceMap),
    };
  }, [bookings, roomTypeByNumber, selectedDate]);

  const countDone = (items: HousekeepingItem[]) =>
    items.reduce((sum, item) => sum + (hkStatus[item.taskKey] ? 1 : 0), 0);

  const checkoutDone = countDone(checkouts);
  const serviceDone = countDone(services);
  const bedsheetDone = countDone(bedsheets);

  const sections: {
    id: HousekeepingCategory;
    title: string;
    subtitle: string;
    emptyText: string;
    items: HousekeepingItem[];
    done: number;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    accentText: string;
    accentBg: string;
    accentBorder: string;
  }[] = [
    {
      id: 'checkout',
      title: 'Check-out Rooms',
      subtitle: 'Full departure cleaning and room reset',
      emptyText: 'No room check-outs scheduled for this date.',
      items: checkouts,
      done: checkoutDone,
      icon: LogOut,
      accentText: 'text-rose-700',
      accentBg: 'bg-rose-50',
      accentBorder: 'border-rose-200',
    },
    {
      id: 'service',
      title: 'Room Service',
      subtitle: 'Daily cleaning for active stay-over rooms',
      emptyText: 'No daily room service rooms scheduled for this date.',
      items: services,
      done: serviceDone,
      icon: Sparkles,
      accentText: 'text-emerald-700',
      accentBg: 'bg-emerald-50',
      accentBorder: 'border-emerald-200',
    },
    {
      id: 'bedsheet',
      title: 'Bed Sheet Change (Day 3)',
      subtitle: 'Stay-over rooms on Day 3 (and every 3rd day) of booking',
      emptyText: 'No Day 3 bed sheet changes due on this date.',
      items: bedsheets,
      done: bedsheetDone,
      icon: BedDouble,
      accentText: 'text-amber-800',
      accentBg: 'bg-amber-50',
      accentBorder: 'border-amber-200',
    },
  ];

  const visibleSections =
    activeFilter === 'all'
      ? sections
      : sections.filter((section) => section.id === activeFilter);

  const isToday = selectedDate === todayDate;

  return (
    <div className="space-y-6">
      {/* Header + Date Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Housekeeping Room List
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Check-outs, daily room service, and Day 3 bed sheet changes
            {savingStatus ? ' · Saving...' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl h-10 px-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Previous day"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="flex items-center gap-1.5 px-2">
              <Calendar size={14} className="text-slate-400 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="text-xs font-semibold text-slate-800 bg-transparent outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Next day"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayDate)}
              className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              Today
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Printer size={14} />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* 3 Summary Cards (Clickable filters) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {sections.map((section) => {
          const Icon = section.icon;
          const isSelected = activeFilter === section.id;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() =>
                setActiveFilter((prev) => (prev === section.id ? 'all' : section.id))
              }
              className={`text-left bg-white rounded-xl p-5 border transition-all ${
                isSelected
                  ? `${section.accentBorder} ring-2 ring-offset-1 ring-primary/20 shadow-sm`
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`w-9 h-9 rounded-lg ${section.accentBg} ${section.accentText} flex items-center justify-center shrink-0`}
                >
                  <Icon size={18} />
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {section.done}/{section.items.length} done
                </span>
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900">{section.title}</p>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <p className="font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                  {section.items.length}
                </p>
                <span className="text-xs text-slate-500">
                  {section.items.length === 1 ? 'room' : 'rooms'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl border border-slate-200 overflow-x-auto max-w-full">
          {[
            { id: 'all' as const, label: 'All Lists' },
            { id: 'checkout' as const, label: `Check-out (${checkouts.length})` },
            { id: 'service' as const, label: `Service (${services.length})` },
            { id: 'bedsheet' as const, label: `Bed Sheet Day 3 (${bedsheets.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                activeFilter === tab.id
                  ? 'bg-white text-primary shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs font-mono text-slate-500 tabular-nums">
          Schedule for {formatDate(selectedDate)}
        </p>
      </div>

      {/* Room Lists */}
      <div className="space-y-6">
        {visibleSections.map((section) => {
          const Icon = section.icon;
          return (
            <section
              key={section.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg ${section.accentBg} ${section.accentText} flex items-center justify-center shrink-0`}
                  >
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 truncate">
                      {section.title}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">{section.subtitle}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums shrink-0">
                  {section.done}/{section.items.length}
                </span>
              </div>

              {section.items.length === 0 ? (
                <div className="px-6 py-8 text-center text-sm text-slate-400">
                  {section.emptyText}
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {section.items.map((item) => {
                    const isDone = Boolean(hkStatus[item.taskKey]);
                    return (
                      <div
                        key={item.taskKey}
                        className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          isDone ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-4 min-w-0">
                          <div
                            className={`w-16 h-12 rounded-lg border flex flex-col items-center justify-center shrink-0 ${
                              isDone
                                ? 'bg-slate-100 border-slate-200 text-slate-400'
                                : `${section.accentBg} ${section.accentBorder} ${section.accentText}`
                            }`}
                          >
                            <span className="text-[10px] font-medium leading-none opacity-80">
                              Room
                            </span>
                            <span className="font-mono text-lg font-bold leading-tight tabular-nums">
                              {item.roomNumber}
                            </span>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                              <p
                                className={`text-sm font-semibold ${
                                  isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {item.roomType}
                              </p>
                              <span
                                className={`text-[11px] font-medium ${
                                  isDone ? 'text-slate-400' : section.accentText
                                }`}
                              >
                                {item.note}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                              <span>
                                {formatDate(item.checkIn)} – {formatDate(item.checkOut)}
                              </span>
                              {(item.adults > 0 || item.children > 0) && (
                                <span className="inline-flex items-center gap-1 font-sans">
                                  <Users size={12} className="text-slate-400" />
                                  {item.adults}A{item.children > 0 ? ` ${item.children}C` : ''}
                                </span>
                              )}
                              {item.category === 'checkout' && item.departureTime && (
                                <span className="inline-flex items-center gap-1 font-sans">
                                  <Clock size={12} className="text-slate-400" />
                                  {item.departureTime}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleDone(item.taskKey)}
                          className={`print:hidden h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0 sm:w-auto w-full ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {isDone ? (
                            <>
                              <CheckCircle2 size={15} />
                              Done
                            </>
                          ) : (
                            <>
                              <Circle size={15} className="text-slate-400" />
                              Mark Done
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};
