import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  ImageDown,
  Printer,
  Share2,
} from 'lucide-react';
import { FolioLedgerMap, PmsBooking, PmsRoom } from './types';
import { formatShortDM, shiftIsoDate } from '../utils/gridPdf';
import {
  buildCheckInOutLedger,
  buildCombinedLedgerShareFile,
  buildSingleLedgerShareFile,
  DailyLedgerData,
  downloadCheckInOutPdf,
  downloadCheckInOutPhotos,
  downloadCombinedCheckInOutPdf,
  downloadCombinedCheckInOutPhotos,
  LedgerKind,
} from '../utils/checkInOutLedger';

export type LedgerViewMode = 'both' | LedgerKind;

interface CheckInOutLedgerViewProps {
  kind: LedgerViewMode;
  onChangeKind?: (next: LedgerViewMode) => void;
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

const LedgerTableSection: React.FC<{
  title: string;
  emptyText: string;
  ledger: DailyLedgerData;
  accent: {
    headBg: string;
    softBg: string;
    softBorder: string;
    labelText: string;
  };
  onOpenStayFolio: (booking: PmsBooking) => void;
  showSectionBanner: boolean;
}> = ({ title, emptyText, ledger, accent, onOpenStayFolio, showSectionBanner }) => (
  <div className="overflow-x-auto border border-slate-300 rounded-md">
    {showSectionBanner && (
      <div
        className={`px-3 py-1.5 ${accent.softBg} border-b ${accent.softBorder} flex items-center justify-between gap-2`}
      >
        <span className={`text-[11px] font-extrabold uppercase tracking-wider ${accent.labelText}`}>
          {title}
        </span>
        <span className="text-[11px] font-bold text-slate-700 tabular-nums">
          {ledger.totalBookings} Booking{ledger.totalBookings === 1 ? '' : 's'} · {ledger.totalRooms}{' '}
          Room{ledger.totalRooms === 1 ? '' : 's'}
        </span>
      </div>
    )}
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className={`${accent.headBg} text-white text-[10.5px] font-extrabold uppercase tracking-wide`}>
          <th className="py-1.5 px-2 text-center w-8">#</th>
          <th className="py-1.5 px-2 border-l border-white/20 w-28">Room No.</th>
          <th className="py-1.5 px-2 border-l border-white/20">Guest Name</th>
          <th className="py-1.5 px-2 border-l border-white/20">Room Type & Amenities</th>
          <th className="py-1.5 px-2 border-l border-white/20 text-center w-28">Mobile</th>
          <th className="py-1.5 px-2 border-l border-white/20 text-center w-32">Dates</th>
          <th className="py-1.5 px-2 border-l border-white/20 text-right w-24">Due</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200 text-[11.5px]">
        {ledger.entries.length === 0 ? (
          <tr>
            <td colSpan={7} className="py-4 text-center text-slate-500 font-medium">
              {emptyText}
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
              <td className="py-1 px-2 text-center font-semibold text-slate-500 tabular-nums">
                {idx + 1}
              </td>
              <td className="py-1 px-2 border-l border-slate-200 font-mono font-extrabold text-slate-900">
                {entry.roomNumbersText}
              </td>
              <td className="py-1 px-2 border-l border-slate-200 font-bold text-slate-900 truncate max-w-[170px]">
                {entry.guestName}
              </td>
              <td className="py-1 px-2 border-l border-slate-200 text-slate-700 font-medium truncate max-w-[180px]">
                {entry.roomTypesWithAmenitiesText}
              </td>
              <td className="py-1 px-2 border-l border-slate-200 text-center font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                {entry.phone || <span className="text-slate-400">—</span>}
              </td>
              <td className="py-1 px-2 border-l border-slate-200 text-center font-mono font-semibold text-slate-700 whitespace-nowrap">
                {formatShortDM(entry.checkIn)} – {formatShortDM(entry.checkOut)} ({entry.nights}N)
              </td>
              <td className="py-1 px-2 border-l border-slate-200 text-right font-mono tabular-nums whitespace-nowrap">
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
          <tr className={`${accent.softBg} border-t-2 border-slate-300 text-[11px] font-extrabold`}>
            <td colSpan={6} className="py-1.5 px-2.5 text-slate-900">
              {showSectionBanner ? 'SUBTOTAL' : 'TOTAL'}: {ledger.totalRooms} Room
              {ledger.totalRooms === 1 ? '' : 's'} · {ledger.totalBookings} Booking
              {ledger.totalBookings === 1 ? '' : 's'}
            </td>
            <td
              className={`py-1.5 px-2 text-right font-mono tabular-nums ${
                ledger.totalDue > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              ₹{Math.round(ledger.totalDue).toLocaleString('en-IN')}
            </td>
          </tr>
        </tfoot>
      )}
    </table>
  </div>
);

export const CheckInOutLedgerView: React.FC<CheckInOutLedgerViewProps> = ({
  kind,
  onChangeKind,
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
  const [sharingPhoto, setSharingPhoto] = useState(false);
  const [lastSavedMsg, setLastSavedMsg] = useState<string | null>(null);

  const isBoth = kind === 'both';
  const isCheckIn = kind === 'checkin';

  const checkInLedger = useMemo(
    () => buildCheckInOutLedger('checkin', selectedDate, rooms, bookings, folioLedger),
    [selectedDate, rooms, bookings, folioLedger]
  );

  const checkOutLedger = useMemo(
    () => buildCheckInOutLedger('checkout', selectedDate, rooms, bookings, folioLedger),
    [selectedDate, rooms, bookings, folioLedger]
  );

  const activeLedger = isCheckIn ? checkInLedger : checkOutLedger;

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
      const files = isBoth
        ? await downloadCombinedCheckInOutPhotos(checkInLedger, checkOutLedger, meta)
        : await downloadCheckInOutPhotos(activeLedger, meta);
      setLastSavedMsg(
        files.length === 1 ? `Saved photo ${files[0]}` : `Saved ${files.length} A4 photos`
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
      const file = isBoth
        ? await downloadCombinedCheckInOutPdf(checkInLedger, checkOutLedger, meta)
        : await downloadCheckInOutPdf(activeLedger, meta);
      setLastSavedMsg(`Saved A4 PDF ${file}`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to download A4 PDF. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (sharingPhoto) return;
    setSharingPhoto(true);
    setLastSavedMsg(null);
    await new Promise((r) => setTimeout(r, 25));
    try {
      const { files, summaryText } = isBoth
        ? await buildCombinedLedgerShareFile(checkInLedger, checkOutLedger, meta)
        : await buildSingleLedgerShareFile(activeLedger, meta);

      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (files.length > 0 && nav.share && (!nav.canShare || nav.canShare({ files }))) {
        try {
          await nav.share({
            files,
            title: isBoth ? 'Check-In & Check-Out List' : isCheckIn ? 'Check-In List' : 'Check-Out List',
            text: summaryText,
          });
          setLastSavedMsg('Shared sheet photo successfully');
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === 'AbortError') return;
          // Fall through to desktop fallback if share sheet is unsupported
        }
      }

      // Desktop fallback: download PNG photo and open WhatsApp summary
      if (isBoth) {
        await downloadCombinedCheckInOutPhotos(checkInLedger, checkOutLedger, meta);
      } else {
        await downloadCheckInOutPhotos(activeLedger, meta);
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(summaryText)}`, '_blank', 'noopener,noreferrer');
      setLastSavedMsg('Photo saved — attach it in WhatsApp to send');
    } catch (err) {
      console.error('Share failed:', err);
      alert('Failed to prepare sheet photo for sharing. Please try again.');
    } finally {
      setSharingPhoto(false);
    }
  };

  const presets = [
    { label: 'Yesterday', date: shiftIsoDate(todayDate, -1) },
    { label: 'Today', date: todayDate },
    { label: 'Tomorrow', date: shiftIsoDate(todayDate, 1) },
  ];

  const checkInAccent = {
    headBg: 'bg-[#be185d]',
    softBg: 'bg-[#fdf2f8]',
    softBorder: 'border-[#f9a8d4]',
    labelText: 'text-[#be185d]',
  };

  const checkOutAccent = {
    headBg: 'bg-[#c2410c]',
    softBg: 'bg-[#fff7ed]',
    softBorder: 'border-[#fdba74]',
    labelText: 'text-[#c2410c]',
  };

  const combinedDue = checkInLedger.totalDue + checkOutLedger.totalDue;

  const btnBg = isBoth
    ? 'bg-slate-900 hover:bg-slate-800'
    : isCheckIn
    ? 'bg-[#be185d] hover:bg-[#9d174d]'
    : 'bg-[#c2410c] hover:bg-[#9a3412]';

  return (
    <div className="space-y-3">
      {/* Compact Controls Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 print:hidden">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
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

            {onChangeKind && (
              <div className="flex items-center gap-1 ml-1 pl-2 border-l border-slate-200">
                {(
                  [
                    { id: 'both', label: 'Both (1 Page)' },
                    { id: 'checkin', label: `In (${checkInLedger.totalBookings})` },
                    { id: 'checkout', label: `Out (${checkOutLedger.totalBookings})` },
                  ] as Array<{ id: LedgerViewMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeKind(opt.id);
                      setLastSavedMsg(null);
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      kind === opt.id
                        ? opt.id === 'checkin'
                          ? 'bg-[#be185d] text-white'
                          : opt.id === 'checkout'
                          ? 'bg-[#c2410c] text-white'
                          : 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Printer size={14} />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="min-h-[40px] sm:min-h-[34px] px-3 rounded-lg border border-slate-900 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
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
              className={`min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg ${btnBg} disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs`}
            >
              {downloadingPhoto ? (
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <ImageDown size={15} />
              )}
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              disabled={sharingPhoto}
              className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg bg-[#16a34a] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              {sharingPhoto ? (
                <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <Share2 size={14} />
              )}
              WhatsApp Share
            </button>
          </div>
        </div>

        {lastSavedMsg && (
          <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
            <FileDown size={13} /> {lastSavedMsg}
          </p>
        )}
      </section>

      {/* Single Compact Standard A4 Table Sheet */}
      <div className="mx-auto max-w-[820px] bg-white border border-slate-300 rounded-lg shadow-sm overflow-hidden print:max-w-none print:border-0 print:shadow-none print:rounded-none">
        {isBoth ? (
          <div className="h-1.5 w-full flex">
            <div className="w-1/2 bg-[#be185d]" />
            <div className="w-1/2 bg-[#c2410c]" />
          </div>
        ) : (
          <div className={`h-1.5 w-full ${isCheckIn ? 'bg-[#be185d]' : 'bg-[#c2410c]'}`} />
        )}

        <div className="p-4 sm:p-5 space-y-3">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 uppercase tracking-tight truncate">
                {hotelName || 'Hotel'}
              </h3>
              <p
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  isBoth
                    ? 'text-slate-700'
                    : isCheckIn
                    ? 'text-[#be185d]'
                    : 'text-[#c2410c]'
                }`}
              >
                {isBoth
                  ? 'CHECK-IN & CHECK-OUT LIST'
                  : isCheckIn
                  ? 'CHECK-IN LIST'
                  : 'CHECK-OUT LIST'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-sm sm:text-base font-extrabold font-mono text-slate-900 leading-tight">
                {checkInLedger.formattedDate}
              </p>
              <p className="text-[11px] font-semibold text-slate-500 uppercase">
                {checkInLedger.weekday}
              </p>
            </div>
          </div>

          {/* Summary Strip */}
          {isBoth ? (
            <div className="px-3 py-1.5 rounded-md border border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[#be185d] tabular-nums">
                  IN: {checkInLedger.totalBookings} ({checkInLedger.totalRooms} Rm)
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-[#c2410c] tabular-nums">
                  OUT: {checkOutLedger.totalBookings} ({checkOutLedger.totalRooms} Rm)
                </span>
              </div>
              <span className={combinedDue > 0 ? 'text-red-700 font-mono' : 'text-emerald-700 font-mono'}>
                Total Due: ₹{Math.round(combinedDue).toLocaleString('en-IN')}
              </span>
            </div>
          ) : (
            <div
              className={`px-3 py-1.5 rounded-md border ${
                isCheckIn
                  ? `${checkInAccent.softBorder} ${checkInAccent.softBg}`
                  : `${checkOutAccent.softBorder} ${checkOutAccent.softBg}`
              } flex flex-wrap items-center justify-between gap-2 text-xs font-bold`}
            >
              <span className="text-slate-800">
                Total Rooms: {activeLedger.totalRooms} · Bookings: {activeLedger.totalBookings}
              </span>
              <span
                className={
                  activeLedger.totalDue > 0 ? 'text-red-700 font-mono' : 'text-emerald-700 font-mono'
                }
              >
                Total Due: ₹{Math.round(activeLedger.totalDue).toLocaleString('en-IN')}
              </span>
            </div>
          )}

          {/* Table(s) */}
          {isBoth ? (
            <div className="space-y-3">
              <LedgerTableSection
                title="CHECK-IN LIST"
                emptyText="No check-ins on this date."
                ledger={checkInLedger}
                accent={checkInAccent}
                onOpenStayFolio={onOpenStayFolio}
                showSectionBanner
              />
              <LedgerTableSection
                title="CHECK-OUT LIST"
                emptyText="No check-outs on this date."
                ledger={checkOutLedger}
                accent={checkOutAccent}
                onOpenStayFolio={onOpenStayFolio}
                showSectionBanner
              />
            </div>
          ) : (
            <LedgerTableSection
              title={isCheckIn ? 'CHECK-IN LIST' : 'CHECK-OUT LIST'}
              emptyText={isCheckIn ? 'No check-ins on this date.' : 'No check-outs on this date.'}
              ledger={activeLedger}
              accent={isCheckIn ? checkInAccent : checkOutAccent}
              onOpenStayFolio={onOpenStayFolio}
              showSectionBanner={false}
            />
          )}

          <p className="text-[10px] text-slate-400 text-center print:hidden">
            {isBoth
              ? 'Check-Ins & Check-Outs combined on 1 single A4 page (auto-scales to fit) · Click any row to open Folio'
              : 'Compact standard A4 sheet (up to 30 bookings per page) · Click any row to open Folio'}
          </p>
        </div>
      </div>
    </div>
  );
};
