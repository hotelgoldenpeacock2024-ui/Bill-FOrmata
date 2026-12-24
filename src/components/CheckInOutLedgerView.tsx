import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  ImageDown,
  Printer,
} from 'lucide-react';
import { FolioLedgerMap, PmsBooking, PmsRoom } from './types';
import { formatShortDM, shiftIsoDate } from '../utils/gridPdf';
import {
  buildCheckInOutLedger,
  downloadCheckInOutPdf,
  downloadCheckInOutPhotos,
  LedgerKind,
} from '../utils/checkInOutLedger';

interface CheckInOutLedgerViewProps {
  kind: LedgerKind;
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  folioLedger: FolioLedgerMap;
  todayDate: string;
  selectedDate: string;
  onChangeDate: (next: string) => void;
  onOpenStayFolio: (booking: PmsBooking) => void;
}

export const CheckInOutLedgerView: React.FC<CheckInOutLedgerViewProps> = ({
  kind,
  hotelName,
  hotelAddress,
  hotelPhone,
  rooms,
  bookings,
  folioLedger,
  todayDate,
  selectedDate,
  onChangeDate,
  onOpenStayFolio,
}) => {
  const [downloadingPhoto, setDownloadingPhoto] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [lastSavedMsg, setLastSavedMsg] = useState<string | null>(null);

  const isCheckIn = kind === 'checkin';

  const ledger = useMemo(
    () => buildCheckInOutLedger(kind, selectedDate, rooms, bookings, folioLedger),
    [kind, selectedDate, rooms, bookings, folioLedger]
  );

  const meta = useMemo(
    () => ({ hotelName, hotelAddress, hotelPhone }),
    [hotelName, hotelAddress, hotelPhone]
  );

  const handleDownloadPhoto = async () => {
    if (downloadingPhoto) return;
    setDownloadingPhoto(true);
    setLastSavedMsg(null);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const files = await downloadCheckInOutPhotos(ledger, meta);
      setLastSavedMsg(
        files.length === 1
          ? `Saved photo ${files[0]}`
          : `Saved ${files.length} A4 photos`
      );
    } catch (err) {
      console.error('Photo export failed:', err);
      alert('Failed to download ledger photo. Please try again.');
    } finally {
      setDownloadingPhoto(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    setLastSavedMsg(null);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const file = await downloadCheckInOutPdf(ledger, meta);
      setLastSavedMsg(`Saved A4 PDF ${file}`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to download A4 PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const presets = [
    { label: 'Yesterday', date: shiftIsoDate(todayDate, -1) },
    { label: 'Today', date: todayDate },
    { label: 'Tomorrow', date: shiftIsoDate(todayDate, 1) },
  ];

  const accent = isCheckIn
    ? {
        topBar: 'bg-[#be185d]',
        headBg: 'bg-[#be185d]',
        softBg: 'bg-[#fdf2f8]',
        softBorder: 'border-[#f9a8d4]',
        labelText: 'text-[#be185d]',
        btnBg: 'bg-[#be185d] hover:bg-[#9d174d]',
        title: 'CHECK-IN LIST',
        emptyText: 'No check-ins on this date.',
      }
    : {
        topBar: 'bg-[#c2410c]',
        headBg: 'bg-[#c2410c]',
        softBg: 'bg-[#fff7ed]',
        softBorder: 'border-[#fdba74]',
        labelText: 'text-[#c2410c]',
        btnBg: 'bg-[#c2410c] hover:bg-[#9a3412]',
        title: 'CHECK-OUT LIST',
        emptyText: 'No check-outs on this date.',
      };

  return (
    <div className="space-y-3">
      {/* Compact Controls Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onChangeDate(shiftIsoDate(selectedDate, -1));
                setLastSavedMsg(null);
              }}
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
              aria-label="Previous day"
            >
              <ChevronLeft size={15} />
            </button>
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-primary">
              <CalendarDays size={14} className="text-slate-400 shrink-0" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeDate(e.target.value);
                    setLastSavedMsg(null);
                  }
                }}
                className="bg-transparent text-xs font-mono font-semibold text-slate-900 outline-none tabular-nums"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onChangeDate(shiftIsoDate(selectedDate, 1));
                setLastSavedMsg(null);
              }}
              className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
              aria-label="Next day"
            >
              <ChevronRight size={15} />
            </button>

            <div className="flex items-center gap-1 ml-1">
              {presets.map((p) => {
                const active = selectedDate === p.date;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      onChangeDate(p.date);
                      setLastSavedMsg(null);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      active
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
            <button
              type="button"
              onClick={() => window.print()}
              className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Printer size={14} />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="h-8 px-3 rounded-lg border border-slate-900 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {downloadingPdf ? (
                <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
              ) : (
                <Download size={14} />
              )}
              A4 PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadPhoto}
              disabled={downloadingPhoto}
              className={`h-8 px-3.5 rounded-lg ${accent.btnBg} disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs`}
            >
              {downloadingPhoto ? (
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <ImageDown size={15} />
              )}
              Download Photo (PNG)
            </button>
          </div>
        </div>

        {lastSavedMsg && (
          <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
            <FileDown size={13} /> {lastSavedMsg}
          </p>
        )}
      </section>

      {/* Compact Standard A4 Table Sheet */}
      <div className="mx-auto max-w-[780px] bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden print:max-w-none print:border-0 print:shadow-none print:rounded-none">
        <div className={`h-1.5 w-full ${accent.topBar}`} />

        <div className="p-4 sm:p-5 space-y-3">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 uppercase tracking-tight truncate">
                {hotelName || 'Hotel'}
              </h3>
              <p className={`text-xs font-extrabold uppercase tracking-wider ${accent.labelText}`}>
                {accent.title}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm sm:text-base font-extrabold font-mono text-slate-900 leading-tight">
                {ledger.formattedDate}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                {ledger.weekday}
              </p>
            </div>
          </div>

          {/* One-line Summary Bar */}
          <div className={`px-3 py-1.5 rounded-md border ${accent.softBorder} ${accent.softBg} flex flex-wrap items-center justify-between gap-2 text-xs font-bold`}>
            <span className="text-slate-800">
              Total Rooms: {ledger.totalRooms} · Bookings: {ledger.totalBookings}
            </span>
            <span className={ledger.totalDue > 0 ? 'text-red-700 font-mono' : 'text-emerald-700 font-mono'}>
              Total Due: ₹{Math.round(ledger.totalDue).toLocaleString('en-IN')}
            </span>
          </div>

          {/* Standard Compact Table */}
          <div className="overflow-x-auto border border-slate-300 rounded-md">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className={`${accent.headBg} text-white text-[11px] font-extrabold uppercase tracking-wide`}>
                  <th className="py-2 px-2 text-center w-9">#</th>
                  <th className="py-2 px-2.5 border-l border-white/20 w-32">Room No.</th>
                  <th className="py-2 px-2.5 border-l border-white/20">Guest Name</th>
                  <th className="py-2 px-2.5 border-l border-white/20 text-center w-32">Mobile</th>
                  <th className="py-2 px-2.5 border-l border-white/20 text-center w-36">Dates</th>
                  <th className="py-2 px-2.5 border-l border-white/20 text-right w-28">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {ledger.entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-medium">
                      {accent.emptyText}
                    </td>
                  </tr>
                ) : (
                  ledger.entries.map((entry, idx) => (
                    <tr
                      key={entry.key}
                      onClick={() => onOpenStayFolio(entry.leadBooking)}
                      className={`cursor-pointer hover:bg-slate-100/80 transition-colors ${
                        idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'
                      }`}
                    >
                      <td className="py-1.5 px-2 text-center font-semibold text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2.5 border-l border-slate-200 font-mono font-extrabold text-slate-900">
                        {entry.roomNumbersText}
                      </td>
                      <td className="py-1.5 px-2.5 border-l border-slate-200 font-bold text-slate-900 truncate max-w-[180px]">
                        {entry.guestName}
                      </td>
                      <td className="py-1.5 px-2.5 border-l border-slate-200 text-center font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                        {entry.phone || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="py-1.5 px-2.5 border-l border-slate-200 text-center font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {formatShortDM(entry.checkIn)} – {formatShortDM(entry.checkOut)} ({entry.nights}N)
                      </td>
                      <td className="py-1.5 px-2.5 border-l border-slate-200 text-right font-mono tabular-nums whitespace-nowrap">
                        {entry.balanceDue > 0 ? (
                          <span className="font-extrabold text-red-700">
                            ₹{Math.round(entry.balanceDue).toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="font-bold text-emerald-700">PAID</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {ledger.entries.length > 0 && (
                <tfoot>
                  <tr className={`${accent.softBg} border-t-2 border-slate-400 text-xs font-extrabold`}>
                    <td colSpan={5} className="py-2 px-3 text-slate-900">
                      TOTAL: {ledger.totalRooms} Room{ledger.totalRooms === 1 ? '' : 's'} · {ledger.totalBookings} Booking{ledger.totalBookings === 1 ? '' : 's'}
                    </td>
                    <td className={`py-2 px-2.5 text-right font-mono tabular-nums ${ledger.totalDue > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      ₹{Math.round(ledger.totalDue).toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <p className="text-[10px] text-slate-400 text-center print:hidden">
            Compact standard A4 sheet (up to 30 bookings per page) · Click any row to open Folio
          </p>
        </div>
      </div>
    </div>
  );
};
