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
  FileDown,
  ImageDown,
  Share2,
  Loader2,
  Check,
} from 'lucide-react';
import { PmsBooking, PmsRoom } from './types';
import {
  HousekeepingExportData,
  HousekeepingExportItem,
  buildHousekeepingShareFile,
  downloadHousekeepingPdf,
  downloadHousekeepingPhoto,
} from '../utils/housekeepingPdf';

export type HousekeepingCategory = 'checkout' | 'service' | 'bedsheet';
export type HousekeepingStatusMap = Record<string, boolean>;

interface HousekeepingViewProps {
  hotelName?: string;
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

function formatFullDateInfo(dateStr: string): { formattedDate: string; weekday: string } {
  const d = parseLocalDate(dateStr);
  if (!d) return { formattedDate: dateStr, weekday: '' };
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = String(d.getDate()).padStart(2, '0');
  return {
    formattedDate: `${day} ${months[d.getMonth()]} ${d.getFullYear()}`,
    weekday: weekdays[d.getDay()],
  };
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
  hotelName = 'Golden Peacock',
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
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [sharingSheet, setSharingSheet] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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
      const roomType =
        b.room_type && b.room_type !== 'N/A'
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
          note: departureTime ? `Dep ${departureTime}` : 'Full Check-out Clean',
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
            note: `Day ${dayNumber} · Change Sheet & Towels`,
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
            note: `Day ${dayNumber} · Stayover Clean`,
          });
        }
      }
    });

    // Priority: checkout overrides bedsheet/service; bedsheet overrides service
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

  const dateInfo = useMemo(() => formatFullDateInfo(selectedDate), [selectedDate]);

  const buildExportData = (): HousekeepingExportData => {
    const mapItem = (item: HousekeepingItem): HousekeepingExportItem => ({
      category: item.category,
      roomNumber: item.roomNumber,
      roomType: item.roomType,
      checkIn: item.checkIn,
      checkOut: item.checkOut,
      departureTime: item.departureTime,
      adults: item.adults,
      children: item.children,
      dayNumber: item.dayNumber,
      totalNights: item.totalNights,
      isDone: Boolean(hkStatus[item.taskKey]),
    });

    return {
      hotelName: hotelName || 'Golden Peacock',
      date: selectedDate,
      formattedDate: dateInfo.formattedDate,
      weekday: dateInfo.weekday,
      checkouts: checkouts.map(mapItem),
      bedsheets: bedsheets.map(mapItem),
      services: services.map(mapItem),
    };
  };

  const flashMessage = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      await downloadHousekeepingPdf(buildExportData());
      flashMessage('A4 PDF downloaded (1 page)');
    } catch (err) {
      console.error('Housekeeping PDF error:', err);
      flashMessage('Could not create PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadPng = async () => {
    if (downloadingPng) return;
    setDownloadingPng(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      await downloadHousekeepingPhoto(buildExportData());
      flashMessage('A4 PNG photo saved');
    } catch (err) {
      console.error('Housekeeping PNG error:', err);
      flashMessage('Could not save PNG. Please try again.');
    } finally {
      setDownloadingPng(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (sharingSheet) return;
    setSharingSheet(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const exportData = buildExportData();
      const { files, summaryText } = await buildHousekeepingShareFile(exportData);

      const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
      if (files.length > 0 && nav.share && (!nav.canShare || nav.canShare({ files }))) {
        try {
          await nav.share({
            files,
            title: `Housekeeping ${exportData.formattedDate}`,
            text: summaryText,
          });
          flashMessage('Sheet photo shared');
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') return;
        }
      }

      // Desktop fallback: download PNG photo and open WhatsApp summary via anchor click
      await downloadHousekeepingPhoto(exportData);
      const waLink = document.createElement('a');
      waLink.href = `https://wa.me/?text=${encodeURIComponent(summaryText)}`;
      waLink.target = '_blank';
      waLink.rel = 'noopener noreferrer';
      document.body.appendChild(waLink);
      waLink.click();
      document.body.removeChild(waLink);
      flashMessage('Photo saved — attach it in WhatsApp to send');
    } catch (err) {
      console.error('Housekeeping share error:', err);
      flashMessage('Could not share sheet. Please try again.');
    } finally {
      setSharingSheet(false);
    }
  };

  const countDone = (items: HousekeepingItem[]) =>
    items.reduce((sum, item) => sum + (hkStatus[item.taskKey] ? 1 : 0), 0);

  const checkoutDone = countDone(checkouts);
  const bedsheetDone = countDone(bedsheets);
  const serviceDone = countDone(services);
  const totalTasks = checkouts.length + bedsheets.length + services.length;
  const totalDone = checkoutDone + bedsheetDone + serviceDone;

  // Ordered by housekeeping priority: Check-out -> Bed Sheet Day 3+ -> Room Service
  const sections: {
    id: HousekeepingCategory;
    title: string;
    shortTitle: string;
    badgeLabel: string;
    emptyText: string;
    items: HousekeepingItem[];
    done: number;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    solidBg: string;
    softBg: string;
    border: string;
    strongBorder: string;
    textDark: string;
    chipBg: string;
    dotBg: string;
    leftBar: string;
  }[] = [
    {
      id: 'checkout',
      title: 'Check-out Rooms',
      shortTitle: 'Check-out',
      badgeLabel: 'Full Cleaning',
      emptyText: 'No check-outs scheduled for this date.',
      items: checkouts,
      done: checkoutDone,
      icon: LogOut,
      solidBg: 'bg-rose-600',
      softBg: 'bg-rose-50',
      border: 'border-rose-200',
      strongBorder: 'border-rose-300',
      textDark: 'text-rose-800',
      chipBg: 'bg-rose-600 text-white',
      dotBg: 'bg-rose-600',
      leftBar: 'border-l-rose-600',
    },
    {
      id: 'bedsheet',
      title: 'Bed Sheet Change (Day 3+)',
      shortTitle: 'Bed Sheet',
      badgeLabel: 'Sheet & Towels',
      emptyText: 'No Day 3+ bed sheet changes due.',
      items: bedsheets,
      done: bedsheetDone,
      icon: BedDouble,
      solidBg: 'bg-amber-600',
      softBg: 'bg-amber-50',
      border: 'border-amber-200',
      strongBorder: 'border-amber-300',
      textDark: 'text-amber-800',
      chipBg: 'bg-amber-600 text-white',
      dotBg: 'bg-amber-600',
      leftBar: 'border-l-amber-600',
    },
    {
      id: 'service',
      title: 'Room Service / Stayover',
      shortTitle: 'Room Service',
      badgeLabel: 'Daily Clean',
      emptyText: 'No daily room service scheduled.',
      items: services,
      done: serviceDone,
      icon: Sparkles,
      solidBg: 'bg-emerald-600',
      softBg: 'bg-emerald-50',
      border: 'border-emerald-200',
      strongBorder: 'border-emerald-300',
      textDark: 'text-emerald-800',
      chipBg: 'bg-emerald-600 text-white',
      dotBg: 'bg-emerald-600',
      leftBar: 'border-l-emerald-600',
    },
  ];

  const isToday = selectedDate === todayDate;
  const densePrint = totalTasks > 16;

  return (
    <div className="space-y-4">
      {/* Screen Header & Controls (hidden in print) */}
      <div className="print:hidden flex flex-col gap-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Housekeeping Sheet
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Single-page color-coded A4 plan for check-outs, bed sheet changes &amp; room service
              {savingStatus ? ' · Saving...' : ''}
            </p>
          </div>

          {/* Date Switcher */}
          <div className="flex flex-wrap items-center gap-2">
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
                className="h-10 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                Today
              </button>
            )}
          </div>
        </div>

        {/* Export & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="inline-flex p-1 bg-slate-200/70 rounded-xl border border-slate-200 overflow-x-auto max-w-full">
            {[
              { id: 'all' as const, label: `All (${totalTasks})` },
              { id: 'checkout' as const, label: `Out (${checkouts.length})` },
              { id: 'bedsheet' as const, label: `Sheet (${bedsheets.length})` },
              { id: 'service' as const, label: `Service (${services.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  activeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              <span>A4 PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloadingPng}
              className="h-9 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {downloadingPng ? <Loader2 size={14} className="animate-spin" /> : <ImageDown size={14} />}
              <span>PNG</span>
            </button>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              disabled={sharingSheet}
              className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              {sharingSheet ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div className="inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <Check size={14} />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {/* Single-Page A4 Portrait Housekeeping Sheet (both On-Screen & Print!) */}
      <div className="hk-print-sheet bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden max-w-[920px] mx-auto print:max-w-none print:rounded-lg print:shadow-none print:border-slate-400">
        {/* Tri-color top accent stripe */}
        <div className="grid grid-cols-3 h-2 print:h-1.5">
          <div className="bg-rose-600" />
          <div className="bg-amber-600" />
          <div className="bg-emerald-600" />
        </div>

        <div className="p-4 sm:p-5 print:p-3 space-y-4 print:space-y-2.5">
          {/* Sheet Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 print:pb-2 border-b border-slate-200">
            <div className="min-w-0">
              <p className="text-lg sm:text-xl print:text-base font-extrabold tracking-tight text-slate-900 uppercase truncate">
                {hotelName || 'Golden Peacock'}
              </p>
              <p className="text-[11px] sm:text-xs font-bold tracking-wide text-slate-500 uppercase">
                Daily Housekeeping Sheet • Room Cleaning Plan
              </p>
            </div>
            <div className="inline-flex sm:flex-col items-center sm:items-end justify-between gap-1 bg-slate-900 text-white px-3.5 py-2 print:px-3 print:py-1.5 rounded-xl shrink-0">
              <span className="text-[10px] font-bold tracking-wider text-amber-400 uppercase leading-none">
                {dateInfo.weekday}
              </span>
              <span className="font-mono text-sm sm:text-base print:text-sm font-extrabold leading-tight">
                {dateInfo.formattedDate}
              </span>
            </div>
          </div>

          {/* 3 Bold Color-Coded Summary Cards with Highlighted Room Numbers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2.5 print:gap-2">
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
                  className={`text-left rounded-xl p-3 print:p-2 border-2 border-l-4 transition-all ${section.softBg} ${section.strongBorder} ${section.leftBar} ${
                    isSelected ? 'ring-2 ring-offset-1 ring-slate-900/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Icon size={14} className={`${section.textDark} shrink-0`} />
                      <span className={`text-[11px] font-extrabold uppercase tracking-wide truncate ${section.textDark}`}>
                        {section.shortTitle}
                      </span>
                    </div>
                    <span className={`font-mono text-xl print:text-lg font-black leading-none tabular-nums ${section.textDark}`}>
                      {section.items.length}
                    </span>
                  </div>

                  {/* Highlighted Room Number Chips */}
                  <div className="mt-2 pt-1.5 border-t border-black/10 flex flex-wrap gap-1 min-h-[24px]">
                    {section.items.length === 0 ? (
                      <span className="text-[11px] font-medium text-slate-400">None</span>
                    ) : (
                      section.items.map((item) => (
                        <span
                          key={item.taskKey}
                          className={`px-1.5 py-0.5 rounded font-mono text-[11px] print:text-[10px] font-extrabold leading-tight tabular-nums ${
                            hkStatus[item.taskKey]
                              ? 'bg-slate-400 text-white line-through'
                              : section.chipBg
                          }`}
                        >
                          {item.roomNumber}
                        </span>
                      ))
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Color-Coded Room Sections (Always ALL 3 visible on Print for 1-page A4!) */}
          <div className="space-y-3 print:space-y-2">
            {sections.map((section) => {
              const Icon = section.icon;
              const hiddenOnScreen = activeFilter !== 'all' && activeFilter !== section.id;
              return (
                <section
                  key={section.id}
                  className={`rounded-xl border-2 ${section.strongBorder} overflow-hidden print:block print:break-inside-avoid ${
                    hiddenOnScreen ? 'hidden' : 'block'
                  }`}
                >
                  {/* Solid Color Section Header */}
                  <div
                    className={`${section.solidBg} text-white px-3.5 py-2 print:px-3 print:py-1.5 flex items-center justify-between gap-2`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon size={15} className="shrink-0" />
                      <h2 className="text-xs sm:text-sm print:text-xs font-extrabold uppercase tracking-wide truncate">
                        {section.title}
                      </h2>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="hidden sm:inline print:inline text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/20">
                        {section.badgeLabel}
                      </span>
                      <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-white/25 tabular-nums">
                        {section.items.length} {section.items.length === 1 ? 'Rm' : 'Rms'}
                      </span>
                    </div>
                  </div>

                  {section.items.length === 0 ? (
                    <div className={`${section.softBg} px-4 py-3 print:py-2 text-center text-xs font-medium text-slate-500`}>
                      {section.emptyText}
                    </div>
                  ) : (
                    <div
                      className={`p-2.5 print:p-1.5 grid gap-2 print:gap-1.5 bg-white ${
                        densePrint
                          ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3'
                          : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-3'
                      }`}
                    >
                      {section.items.map((item) => {
                        const isDone = Boolean(hkStatus[item.taskKey]);
                        return (
                          <div
                            key={item.taskKey}
                            className={`rounded-lg border p-2 print:p-1.5 flex items-center justify-between gap-2 transition-colors ${
                              isDone
                                ? 'bg-slate-100 border-slate-200'
                                : `${section.softBg} ${section.border}`
                            }`}
                          >
                            <div className="flex items-center gap-2.5 print:gap-2 min-w-0">
                              {/* Big Highlighted Solid Room Number Box */}
                              <div
                                className={`min-w-[54px] h-11 print:min-w-[44px] print:h-9 px-2 rounded-lg flex flex-col items-center justify-center shrink-0 text-white ${
                                  isDone ? 'bg-slate-400' : section.solidBg
                                }`}
                              >
                                <span className="text-[8px] font-bold uppercase tracking-wider opacity-85 leading-none">
                                  RM
                                </span>
                                <span className="font-mono text-base print:text-sm font-black leading-tight tabular-nums">
                                  {item.roomNumber}
                                </span>
                              </div>

                              <div className="min-w-0 space-y-0.5">
                                <p
                                  className={`text-xs print:text-[11px] font-extrabold truncate leading-tight ${
                                    isDone ? 'text-slate-400 line-through' : 'text-slate-900'
                                  }`}
                                >
                                  {item.roomType}
                                </p>
                                <p
                                  className={`text-[11px] print:text-[9.5px] font-bold truncate leading-tight ${
                                    isDone ? 'text-slate-400' : section.textDark
                                  }`}
                                >
                                  {item.note}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2 text-[10px] print:text-[9px] text-slate-600 font-mono tabular-nums">
                                  <span>
                                    {formatDate(item.checkIn).slice(0, 5)}–{formatDate(item.checkOut).slice(0, 5)}
                                  </span>
                                  {(item.adults > 0 || item.children > 0) && (
                                    <span className="inline-flex items-center gap-0.5 font-sans font-semibold">
                                      <Users size={10} className="text-slate-400" />
                                      {item.adults}A{item.children > 0 ? ` ${item.children}C` : ''}
                                    </span>
                                  )}
                                  {item.category === 'checkout' && item.departureTime && (
                                    <span className="hidden sm:inline-flex items-center gap-0.5 font-sans font-semibold">
                                      <Clock size={10} className="text-slate-400" />
                                      {item.departureTime}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Print manual checkbox */}
                            <div
                              className={`hidden print:flex w-5 h-5 rounded border-2 shrink-0 items-center justify-center ${
                                isDone
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-700'
                              }`}
                            >
                              {isDone && <Check size={12} strokeWidth={3} />}
                            </div>

                            {/* Screen interactive Done toggle */}
                            <button
                              type="button"
                              onClick={() => onToggleDone(item.taskKey)}
                              className={`print:hidden h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0 ${
                                isDone
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                              }`}
                              title={isDone ? 'Mark pending' : 'Mark done'}
                            >
                              {isDone ? <CheckCircle2 size={13} /> : <Circle size={13} className="text-slate-400" />}
                              <span className="hidden sm:inline">{isDone ? 'Done' : 'Done?'}</span>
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

          {/* Sheet Footer with Color Key & Blank Manual Signature Lines */}
          <div className="pt-3 print:pt-2 border-t border-slate-300 flex flex-col sm:flex-row print:flex-row sm:items-end print:items-end justify-between gap-4 print:gap-2">
            <div className="space-y-1">
              <p className="text-xs print:text-[11px] font-extrabold text-slate-900">
                TOTAL: {totalTasks} {totalTasks === 1 ? 'ROOM' : 'ROOMS'}
                <span className="ml-2 text-slate-500 font-semibold print:hidden">
                  ({totalDone}/{totalTasks} done)
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] print:text-[9.5px] font-bold text-slate-600">
                {sections.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1">
                    <span className={`w-2.5 h-2.5 rounded-full ${s.dotBg}`} />
                    {s.shortTitle} ({s.items.length})
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-end gap-6 print:gap-5 shrink-0 pt-2">
              <div className="w-32 sm:w-36 text-center">
                <div className="border-b border-slate-500 h-6" />
                <p className="text-[10px] font-bold text-slate-600 mt-1">Staff Sign</p>
              </div>
              <div className="w-32 sm:w-36 text-center">
                <div className="border-b border-slate-500 h-6" />
                <p className="text-[10px] font-bold text-slate-600 mt-1">Supervisor Verified</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
