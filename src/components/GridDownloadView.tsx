import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  Printer,
  Check,
  Phone,
  IndianRupee,
  Sparkles,
  FileDown,
  Layers,
  LogIn,
  LogOut,
} from 'lucide-react';
import { CheckInOutLedgerView } from './CheckInOutLedgerView';
import { FolioLedgerMap, PmsBooking, PmsRoom } from './types';
import {
  buildDailyRoomGrid,
  diffIsoDays,
  enumerateDateRange,
  formatShortDM,
  generateRoomGridPdf,
  GRID_STATUS_META,
  GridRoomCell,
  shiftIsoDate,
} from '../utils/gridPdf';

interface GridDownloadViewProps {
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  generatedBy?: string;
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  folioLedger: FolioLedgerMap;
  todayDate: string;
  onOpenStayFolio: (booking: PmsBooking) => void;
  onQuickBookRoom: (roomNumber: string, checkInDate: string) => void;
}

const MAX_EXPORT_DAYS = 62;

function endOfMonthIso(dateStr: string): string {
  const [y, m] = dateStr.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export const GridDownloadView: React.FC<GridDownloadViewProps> = ({
  hotelName,
  hotelAddress,
  hotelPhone,
  generatedBy,
  rooms,
  bookings,
  folioLedger,
  todayDate,
  onOpenStayFolio,
  onQuickBookRoom,
}) => {
  const [subTab, setSubTab] = useState<'grid' | 'checkins' | 'checkouts'>('grid');
  const [checkInDate, setCheckInDate] = useState<string>(todayDate);
  const [checkOutDate, setCheckOutDate] = useState<string>(todayDate);

  const [fromDate, setFromDate] = useState<string>(todayDate);
  const [toDate, setToDate] = useState<string>(shiftIsoDate(todayDate, 2));
  const [previewDate, setPreviewDate] = useState<string>(todayDate);

  const [showPricing, setShowPricing] = useState<boolean>(true);
  const [showPhone, setShowPhone] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [lastSavedFile, setLastSavedFile] = useState<string | null>(null);

  const checkInsCount = useMemo(() => {
    const keys = new Set<string>();
    bookings.forEach((b) => {
      if (b.status === 'confirmed' && String(b.check_in || '').split('T')[0] === checkInDate) {
        keys.add(b.booking_id || String(b.id));
      }
    });
    return keys.size;
  }, [bookings, checkInDate]);

  const checkOutsCount = useMemo(() => {
    const keys = new Set<string>();
    bookings.forEach((b) => {
      if (b.status === 'confirmed' && String(b.check_out || '').split('T')[0] === checkOutDate) {
        keys.add(b.booking_id || String(b.id));
      }
    });
    return keys.size;
  }, [bookings, checkOutDate]);

  const rawRangeCount = useMemo(() => {
    if (!fromDate || !toDate) return 0;
    const start = fromDate <= toDate ? fromDate : toDate;
    const end = fromDate <= toDate ? toDate : fromDate;
    return Math.max(1, diffIsoDays(start, end) + 1);
  }, [fromDate, toDate]);

  const dateList = useMemo(
    () => enumerateDateRange(fromDate, toDate, MAX_EXPORT_DAYS),
    [fromDate, toDate]
  );

  const activePreviewDate = useMemo(() => {
    if (dateList.length === 0) return todayDate;
    return dateList.includes(previewDate) ? previewDate : dateList[0];
  }, [dateList, previewDate, todayDate]);

  const previewIndex = useMemo(
    () => Math.max(0, dateList.indexOf(activePreviewDate)),
    [dateList, activePreviewDate]
  );

  const gridOptions = useMemo(
    () => ({ showPricing, showPhone }),
    [showPricing, showPhone]
  );

  const activeGrid = useMemo(
    () => buildDailyRoomGrid(rooms, bookings, folioLedger, activePreviewDate, gridOptions),
    [rooms, bookings, folioLedger, activePreviewDate, gridOptions]
  );

  const applyPreset = (start: string, end: string) => {
    setFromDate(start);
    setToDate(end);
    setPreviewDate(start);
    setLastSavedFile(null);
  };

  const handleFromChange = (val: string) => {
    setFromDate(val);
    if (val && toDate && val > toDate) {
      setToDate(val);
    }
    if (val) setPreviewDate(val);
    setLastSavedFile(null);
  };

  const handleToChange = (val: string) => {
    setToDate(val);
    if (val && fromDate && val < fromDate) {
      setFromDate(val);
      setPreviewDate(val);
    }
    setLastSavedFile(null);
  };

  const handleDownloadPdf = async () => {
    if (dateList.length === 0 || downloading) return;
    setDownloading(true);
    setLastSavedFile(null);
    await new Promise((r) => setTimeout(r, 40));
    try {
      const grids = dateList.map((d) =>
        buildDailyRoomGrid(rooms, bookings, folioLedger, d, gridOptions)
      );
      const saved = generateRoomGridPdf(
        grids,
        { hotelName, hotelAddress, hotelPhone, generatedBy },
        gridOptions
      );
      setLastSavedFile(saved);
    } finally {
      setDownloading(false);
    }
  };

  const handleCellClick = (cell: GridRoomCell) => {
    if (cell.status === 'vacant') {
      onQuickBookRoom(cell.roomNumber, activePreviewDate);
    } else if (cell.arrivingStay) {
      onOpenStayFolio(cell.arrivingStay.booking);
    } else if (cell.stay) {
      onOpenStayFolio(cell.stay.booking);
    }
  };

  const presets = [
    { label: 'Today', start: todayDate, end: todayDate },
    { label: '3 Days', start: todayDate, end: shiftIsoDate(todayDate, 2) },
    { label: '7 Days', start: todayDate, end: shiftIsoDate(todayDate, 6) },
    { label: '14 Days', start: todayDate, end: shiftIsoDate(todayDate, 13) },
    { label: 'This Month', start: `${todayDate.slice(0, 7)}-01`, end: endOfMonthIso(todayDate) },
  ];

  const kpiCards = [
    { label: 'Total Rooms', value: String(activeGrid.summary.totalRooms), accent: 'border-l-slate-700 bg-slate-50 text-slate-900' },
    { label: 'Available (White)', value: String(activeGrid.summary.vacant), accent: 'border-l-slate-400 bg-white text-slate-800' },
    { label: 'Check-In (Pink)', value: String(activeGrid.summary.checkIns), accent: 'border-l-pink-500 bg-pink-50 text-pink-900' },
    { label: '+1D Stay (Red)', value: String(activeGrid.summary.plus1Day), accent: 'border-l-red-500 bg-red-50 text-red-900' },
    { label: '+2D BS Change (Yellow)', value: String(activeGrid.summary.plus2DayBs), accent: 'border-l-amber-500 bg-amber-50 text-amber-900' },
    { label: '+3D Stay (Red)', value: String(activeGrid.summary.plus3Day), accent: 'border-l-red-500 bg-red-50 text-red-900' },
    { label: '+4D BS Change (Red)', value: String(activeGrid.summary.plus4DayBs), accent: 'border-l-red-700 bg-red-50 text-red-900' },
  ];

  return (
    <div className="space-y-5">
      {/* Mode Switcher: Floor Grid | Today's Check-Ins | Today's Check-Outs */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white border border-slate-200 rounded-xl w-fit print:hidden">
        <button
          type="button"
          onClick={() => setSubTab('grid')}
          className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            subTab === 'grid'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <LayoutGrid size={15} />
          <span>Floor Grid</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('checkins')}
          className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            subTab === 'checkins'
              ? 'bg-[#be185d] text-white shadow-xs'
              : 'text-slate-600 hover:bg-pink-50 hover:text-[#9d174d]'
          }`}
        >
          <LogIn size={15} />
          <span>Today&apos;s Check-Ins</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold leading-none ${
              subTab === 'checkins' ? 'bg-white/25 text-white' : 'bg-pink-100 text-[#9d174d]'
            }`}
          >
            {checkInsCount}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('checkouts')}
          className={`h-9 px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            subTab === 'checkouts'
              ? 'bg-[#c2410c] text-white shadow-xs'
              : 'text-slate-600 hover:bg-orange-50 hover:text-[#9a3412]'
          }`}
        >
          <LogOut size={15} />
          <span>Today&apos;s Check-Outs</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold leading-none ${
              subTab === 'checkouts' ? 'bg-white/25 text-white' : 'bg-orange-100 text-[#9a3412]'
            }`}
          >
            {checkOutsCount}
          </span>
        </button>
      </div>

      {subTab === 'checkins' ? (
        <CheckInOutLedgerView
          kind="checkin"
          hotelName={hotelName}
          hotelAddress={hotelAddress}
          hotelPhone={hotelPhone}
          rooms={rooms}
          bookings={bookings}
          folioLedger={folioLedger}
          todayDate={todayDate}
          selectedDate={checkInDate}
          onChangeDate={setCheckInDate}
          onOpenStayFolio={onOpenStayFolio}
        />
      ) : subTab === 'checkouts' ? (
        <CheckInOutLedgerView
          kind="checkout"
          hotelName={hotelName}
          hotelAddress={hotelAddress}
          hotelPhone={hotelPhone}
          rooms={rooms}
          bookings={bookings}
          folioLedger={folioLedger}
          todayDate={todayDate}
          selectedDate={checkOutDate}
          onChangeDate={setCheckOutDate}
          onOpenStayFolio={onOpenStayFolio}
        />
      ) : (
      <>
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0">
              <LayoutGrid size={19} strokeWidth={1.9} />
            </span>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Floor-Wise 30-Room GRID Download
              </h2>
              <p className="text-sm text-slate-500">
                Ground Floor · First Floor · Second Floor · A4 Landscape 1 page per date
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Printer size={16} />
            <span>Print Sheet</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading || dateList.length === 0}
            className="h-10 px-5 rounded-lg bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition-colors"
          >
            {downloading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                <span>Building Landscape PDF...</span>
              </>
            ) : (
              <>
                <Download size={16} />
                <span>
                  Download PDF ({dateList.length} {dateList.length === 1 ? 'Page' : 'Pages'})
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Date Range & Options Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                From Date
              </span>
              <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus-within:border-primary focus-within:bg-white transition-colors">
                <CalendarDays size={15} className="text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => handleFromChange(e.target.value)}
                  className="bg-transparent text-sm font-mono font-medium text-slate-900 outline-none tabular-nums"
                />
              </div>
            </label>

            <span className="hidden sm:inline-block pb-2.5 text-slate-400 font-medium">to</span>

            <label className="block">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                To Date
              </span>
              <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 focus-within:border-primary focus-within:bg-white transition-colors">
                <CalendarDays size={15} className="text-slate-400 shrink-0" />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => handleToChange(e.target.value)}
                  className="bg-transparent text-sm font-mono font-medium text-slate-900 outline-none tabular-nums"
                />
              </div>
            </label>

            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
              {presets.map((p) => {
                const isSelected = fromDate === p.start && toDate === p.end;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyPreset(p.start, p.end)}
                    className={`h-9 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { active: showPricing, toggle: () => setShowPricing((v) => !v), label: 'Pricing & Due', icon: IndianRupee },
              { active: showPhone, toggle: () => setShowPhone((v) => !v), label: 'Guest Phone', icon: Phone },
            ].map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={opt.toggle}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    opt.active
                      ? 'bg-primary-light border-primary/30 text-primary-text'
                      : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.active ? <Check size={13} /> : <Icon size={13} />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {(rawRangeCount > MAX_EXPORT_DAYS || lastSavedFile) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            {rawRangeCount > MAX_EXPORT_DAYS && (
              <p className="text-amber-700 font-medium">
                Date range capped at {MAX_EXPORT_DAYS} A4 landscape pages per PDF download.
              </p>
            )}
            {lastSavedFile && (
              <p className="text-emerald-700 font-medium inline-flex items-center gap-1.5 ml-auto">
                <FileDown size={14} />
                Downloaded <span className="font-mono">{lastSavedFile}</span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={previewIndex <= 0}
            onClick={() => setPreviewDate(dateList[Math.max(0, previewIndex - 1)])}
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-700"
            aria-label="Previous date"
          >
            <ChevronLeft size={16} />
          </button>
          <select
            value={activePreviewDate}
            onChange={(e) => setPreviewDate(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-sm font-mono font-semibold text-slate-900 outline-none focus:border-primary"
            aria-label="Preview date"
          >
            {dateList.map((d, i) => (
              <option key={d} value={d}>
                Page {i + 1}: {d}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={previewIndex >= dateList.length - 1}
            onClick={() => setPreviewDate(dateList[Math.min(dateList.length - 1, previewIndex + 1)])}
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-700"
            aria-label="Next date"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <p className="text-xs text-slate-500 font-medium">
          Showing <span className="text-slate-900 font-semibold">Page {previewIndex + 1} of {dateList.length}</span> · A4 Landscape Floor-Wise Grid
        </p>
      </div>

      {/* Live Colorful A4 Landscape Sheet */}
      <div className="bg-white border border-slate-300 rounded-xl shadow-md overflow-hidden pms-grid-print-sheet print:border-0 print:shadow-none print:rounded-none">
        {/* Navy & Gold Header */}
        <div className="bg-gradient-to-r from-[#121c2d] via-[#1a2942] to-[#121c2d] text-white px-4 sm:px-5 py-3 border-b-4 border-[#d4a84f] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-1 self-stretch bg-[#d4a84f] rounded-full shrink-0" />
            <div className="min-w-0">
              <h3 className="font-serif text-xl sm:text-2xl font-bold tracking-wide text-white leading-tight truncate uppercase">
                {hotelName || 'Golden Peacock Hotel'}
              </h3>
              <p className="text-[11px] font-semibold tracking-wider text-[#e2c88c] uppercase mt-0.5">
                30-Room Floor-Wise Chart · Landscape Operations Grid
              </p>
              {(hotelAddress || hotelPhone) && (
                <p className="text-[10px] text-slate-300 truncate mt-0.5">
                  {[hotelAddress, hotelPhone].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="bg-amber-50 text-slate-900 border-2 border-[#d4a84f] rounded-lg px-4 py-1.5 text-center shrink-0">
            <p className="text-[9px] font-bold tracking-wider text-amber-800 uppercase">
              Date · Page {previewIndex + 1} of {dateList.length}
            </p>
            <p className="font-mono text-base sm:text-lg font-bold leading-tight text-slate-900">
              {activeGrid.formattedDate}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
              {activeGrid.weekday}
            </p>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="p-3 sm:p-4 space-y-4 bg-slate-50/40 print:bg-white">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
            {kpiCards.map((kpi) => (
              <div
                key={kpi.label}
                className={`rounded-md border border-slate-200 border-l-4 px-2 py-1.5 ${kpi.accent}`}
              >
                <p className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 leading-none">
                  {kpi.label}
                </p>
                <p className="font-mono text-sm font-bold leading-tight mt-1 tabular-nums">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          {/* Floor-Wise Room Rows */}
          <div className="space-y-4">
            {activeGrid.floors.map((floor) => (
              <div key={floor.floorKey} className="space-y-2">
                {/* Floor Header Bar */}
                <div className="bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-slate-800" />
                    <span className="font-bold text-xs uppercase tracking-wider text-slate-900">
                      {floor.floorTitle}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-600 uppercase">
                    8 Columns Across
                  </span>
                </div>

                {/* Rows inside this floor */}
                <div className="space-y-2">
                  {floor.roomRows.map((row, rowIdx) => (
                    <div
                      key={`${floor.floorKey}-row-${rowIdx}`}
                      className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2"
                    >
                      {row.map((cell, colIdx) => {
                        if (!cell) {
                          return (
                            <div
                              key={`empty-${floor.floorKey}-${rowIdx}-${colIdx}`}
                              className="hidden lg:block min-h-[104px] rounded-lg border border-dashed border-slate-200 bg-slate-50/50"
                            />
                          );
                        }

                        const style = GRID_STATUS_META[cell.status];
                        const isVacant = cell.status === 'vacant';

                        return (
                          <button
                            key={`${cell.roomNumber}-${rowIdx}-${colIdx}`}
                            type="button"
                            onClick={() => handleCellClick(cell)}
                            style={{
                              backgroundColor: style.bgHex,
                              borderColor: style.borderHex,
                            }}
                            className="text-left rounded-lg border overflow-hidden flex flex-col justify-between min-h-[108px] transition-transform hover:-translate-y-0.5 hover:shadow-sm print:hover:translate-y-0"
                          >
                            {/* Colored Top Header */}
                            <div
                              style={{ backgroundColor: style.headerHex }}
                              className="px-2 py-1 text-white flex items-center justify-between gap-1"
                            >
                              <div className="flex items-baseline gap-1 min-w-0">
                                <span className="font-mono text-sm font-bold leading-none">
                                  {cell.roomNumber}
                                </span>
                                <span className="text-[9px] font-medium text-white/85 truncate uppercase">
                                  {cell.roomTypeShort}
                                </span>
                              </div>
                              <span
                                style={{ color: style.headerHex }}
                                className="bg-white rounded px-1 py-0.5 text-[8px] font-extrabold leading-none tracking-tight shrink-0"
                              >
                                {style.shortLabel}
                              </span>
                            </div>

                            {/* Card Body */}
                            {isVacant ? (
                              <div className="flex-1 flex flex-col justify-between">
                                <div className="flex-1 flex flex-col items-center justify-center p-2 text-center">
                                  <span className="text-[11px] font-extrabold tracking-wide text-slate-800">
                                    AVAILABLE
                                  </span>
                                  <div className="flex flex-wrap items-center justify-center gap-1 mt-1 text-[9.5px]">
                                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-black text-black">{cell.acType}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-black text-black">{cell.geyserType}</span>
                                  </div>
                                </div>
                                <div
                                  style={{ backgroundColor: style.accentHex }}
                                  className="px-2 py-1 text-center text-[9.5px] font-bold text-slate-700 font-mono tabular-nums border-t border-slate-200"
                                >
                                  READY TO SELL
                                </div>
                              </div>
                            ) : cell.status === 'turnover' && cell.departingStay && cell.arrivingStay ? (
                              <div className="flex-1 flex flex-col justify-between">
                                <div className="flex-1 flex flex-col">
                                  <div className="px-2 py-0.5 bg-orange-100/90 border-b border-orange-200">
                                    <p className="text-[9.5px] truncate leading-tight">
                                      <span className="font-extrabold text-orange-700 mr-1">OUT</span>
                                      <span className="font-bold text-slate-900">
                                        {cell.departingStay.guestName}
                                      </span>
                                    </p>
                                    <p className="text-[8.5px] text-orange-800 font-mono">
                                      Dep {cell.departingStay.departureTime}
                                    </p>
                                  </div>
                                  <div className="px-2 py-0.5 bg-pink-100/90 flex-1">
                                    <p className="text-[9.5px] truncate leading-tight">
                                      <span className="font-extrabold text-pink-700 mr-1">IN</span>
                                      <span className="font-bold text-slate-900">
                                        {cell.arrivingStay.guestName}
                                      </span>
                                    </p>
                                    <p className="text-[8.5px] text-pink-800 font-mono truncate">
                                      {cell.arrivingStay.adults}A · {cell.arrivingStay.plan} · {formatShortDM(cell.arrivingStay.checkIn)}→{formatShortDM(cell.arrivingStay.checkOut)}
                                    </p>
                                  </div>
                                </div>
                                <div
                                  style={{ backgroundColor: style.accentHex }}
                                  className="px-2 py-0.5 text-center text-[9px] font-bold text-purple-900 uppercase"
                                >
                                  Turnover (Out + In)
                                </div>
                              </div>
                              ) : cell.stay ? (
                              <div className="flex-1 flex flex-col justify-between">
                                <div className="p-2 space-y-1.5">
                                  {/* Guest Name */}
                                  <p className="text-sm font-black text-slate-900 leading-snug line-clamp-1">
                                    {cell.stay.guestName}
                                  </p>
                                  {/* Mobile Number under name in black colour */}
                                  {cell.stay.phone ? (
                                    <p className="text-xs font-mono font-black text-black tracking-wide leading-none">
                                      {cell.stay.phone}
                                    </p>
                                  ) : null}

                                  {/* AC AND NON AC | GEYSER AND NON GEYSER (BOLD FORMAT) */}
                                  <div className="flex items-center gap-1.5 text-[10px] uppercase font-black text-black">
                                    <span className="px-1.5 py-0.5 rounded bg-white border-2 border-slate-400 font-black text-black tracking-wide">
                                      {cell.acType}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-white border-2 border-slate-400 font-black text-black tracking-wide">
                                      {cell.geyserType}
                                    </span>
                                  </div>

                                  {/* FOOD PACKAGE (BOLD FORMAT) */}
                                  <div className="text-[11px] font-black uppercase text-black tracking-wide bg-amber-100/90 border border-amber-400/90 rounded px-1.5 py-0.5 inline-block">
                                    {cell.stay.planLabel || cell.stay.plan}
                                  </div>
                                </div>

                                <div
                                  style={{ backgroundColor: style.accentHex }}
                                  className="px-2 py-1 text-center text-[10px] font-mono tabular-nums border-t border-slate-200"
                                >
                                  {showPricing ? (
                                    <span className="text-black font-black block text-center w-full">
                                      Rate: ₹{cell.stay.nightlyRate.toLocaleString('en-IN')}/night
                                    </span>
                                  ) : (
                                    <span
                                      style={{ color: style.textHex }}
                                      className="w-full text-center font-black uppercase text-[9px]"
                                    >
                                      {style.shortLabel}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Color Legend */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-700">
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
            {activeGrid.summary.bedsheetCount > 0 && (
              <span className="text-amber-800 font-bold">
                Bed Sheet Changes: {activeGrid.summary.bedsheetCount}
              </span>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500 text-center print:hidden">
        Each date exports as a crisp <strong>A4 Landscape (1 Date per Page)</strong> with Ground Floor, First Floor, and Second Floor.
      </p>
      </>
      )}
    </div>
  );
};
