import React, { useMemo, useState } from 'react';
import {
  Star,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  CheckCircle2,
  Clock,
  Send,
  Copy,
  Check,
  Settings2,
  Save,
  RotateCcw,
  BedDouble,
  Phone,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { PmsBooking } from './types';

export type ReviewStatusMap = Record<string, string>; // key -> ISO timestamp when sent

export const DEFAULT_GOOGLE_REVIEW_URL = 'https://g.page/r/CbaAqHdWLgkwEBM/review';

export const DEFAULT_REVIEW_TEMPLATE = `Hello {guest_name},

Thank you for staying with us at *{hotel_name}* (Room {rooms}, Check-out: {check_out}). We truly hope you had a comfortable and pleasant stay!

If you enjoyed your experience, please take 30 seconds to share your feedback and rate us here:
{review_link}

We look forward to welcoming you again soon.
Warm regards,
*{hotel_name}*`;

interface AskForReviewViewProps {
  hotelName: string;
  bookings: PmsBooking[];
  todayDate: string;
  formatDate: (date: string) => string;
  reviewUrl: string;
  reviewTemplate: string;
  reviewStatus: ReviewStatusMap;
  savingReviewSettings: boolean;
  onSaveReviewSettings: (nextUrl: string, nextTemplate: string) => Promise<boolean>;
  onSetReviewSent: (reviewKey: string, sent: boolean) => void;
}

interface CheckoutGuestGroup {
  reviewKey: string;
  bookingId: string;
  guestName: string;
  phoneRaw: string;
  whatsappNumber: string;
  rooms: string[];
  roomsText: string;
  checkIn: string;
  checkOut: string;
  departureTime: string;
  nights: number;
  adults: number;
  children: number;
}

function parseIsoDate(dateStr: string): Date | null {
  const clean = String(dateStr || '').split('T')[0];
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function shiftDateIso(dateStr: string, days: number): string {
  const d = parseIsoDate(dateStr) || new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

function calcNights(checkIn: string, checkOut: string): number {
  const s = parseIsoDate(checkIn);
  const e = parseIsoDate(checkOut);
  if (!s || !e) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)));
}

function formatPhoneForWa(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return '';
}

function compareRoomNo(a: string, b: string): number {
  const na = parseInt(a.replace(/\D/g, ''), 10);
  const nb = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true });
}

function formatSentTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'Sent';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function buildReviewMessage(
  template: string,
  params: {
    guestName: string;
    hotelName: string;
    rooms: string;
    checkOutFormatted: string;
    reviewLink: string;
  }
): string {
  const base = (template || DEFAULT_REVIEW_TEMPLATE).trim();
  const linkText = params.reviewLink.trim() || '(Reply to share your feedback)';
  return base
    .replace(/\{guest_name\}/gi, params.guestName || 'Guest')
    .replace(/\{hotel_name\}/gi, params.hotelName || 'our hotel')
    .replace(/\{rooms\}/gi, params.rooms || '—')
    .replace(/\{check_out\}/gi, params.checkOutFormatted || '')
    .replace(/\{review_link\}/gi, linkText);
}

export const AskForReviewView: React.FC<AskForReviewViewProps> = ({
  hotelName,
  bookings,
  todayDate,
  formatDate,
  reviewUrl,
  reviewTemplate,
  reviewStatus,
  savingReviewSettings,
  onSaveReviewSettings,
  onSetReviewSent,
}) => {
  const effectiveReviewUrl = (reviewUrl || '').trim() || DEFAULT_GOOGLE_REVIEW_URL;
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'sent'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [draftUrl, setDraftUrl] = useState<string>(effectiveReviewUrl);
  const [draftTemplate, setDraftTemplate] = useState<string>(
    reviewTemplate || DEFAULT_REVIEW_TEMPLATE
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const flashFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  // Group all confirmed check-outs on selectedDate by booking_id so multi-room guests get ONE message
  const checkoutGuests = useMemo<CheckoutGuestGroup[]>(() => {
    const grouped = new Map<string, PmsBooking[]>();
    bookings.forEach((b) => {
      if (b.status !== 'confirmed') return;
      const coDate = String(b.check_out || '').split('T')[0];
      if (coDate !== selectedDate) return;
      const bKey = b.booking_id || String(b.id);
      const list = grouped.get(bKey) || [];
      list.push(b);
      grouped.set(bKey, list);
    });

    const result: CheckoutGuestGroup[] = [];
    grouped.forEach((rows, bookingId) => {
      const sorted = [...rows].sort((a, b) =>
        compareRoomNo(String(a.room_number || ''), String(b.room_number || ''))
      );
      const lead = sorted[0];
      const uniqueRooms = Array.from(
        new Set(
          sorted
            .map((r) => String(r.room_number || '').trim())
            .filter((rn) => rn && rn !== 'N/A')
        )
      ).sort(compareRoomNo);
      const phoneRaw = String(lead.guest_phone || '').trim();
      const checkIn = String(lead.check_in || '').split('T')[0];
      const checkOut = String(lead.check_out || '').split('T')[0];

      result.push({
        reviewKey: `${selectedDate}:${bookingId}`,
        bookingId,
        guestName: String(lead.guest_name || 'Guest').trim(),
        phoneRaw,
        whatsappNumber: formatPhoneForWa(phoneRaw),
        rooms: uniqueRooms,
        roomsText: uniqueRooms.length > 0 ? uniqueRooms.map((r) => `#${r}`).join(', ') : '—',
        checkIn,
        checkOut,
        departureTime: lead.departure_time || lead.check_out_time || '09:30 AM',
        nights: calcNights(checkIn, checkOut),
        adults: sorted.reduce((s, r) => s + (Number(r.adults) || 0), 0) || 1,
        children: sorted.reduce((s, r) => s + (Number(r.children) || 0), 0),
      });
    });

    return result.sort((a, b) => compareRoomNo(a.rooms[0] || '', b.rooms[0] || ''));
  }, [bookings, selectedDate]);

  const counts = useMemo(() => {
    const sent = checkoutGuests.filter((g) => Boolean(reviewStatus[g.reviewKey])).length;
    return { total: checkoutGuests.length, sent, pending: checkoutGuests.length - sent };
  }, [checkoutGuests, reviewStatus]);

  const filteredGuests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return checkoutGuests.filter((g) => {
      const isSent = Boolean(reviewStatus[g.reviewKey]);
      if (statusFilter === 'pending' && isSent) return false;
      if (statusFilter === 'sent' && !isSent) return false;
      if (q) {
        const hay = `${g.guestName} ${g.phoneRaw} ${g.roomsText} ${g.bookingId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [checkoutGuests, reviewStatus, statusFilter, searchQuery]);

  const handleSaveTemplate = async () => {
    const cleanUrl = draftUrl.trim();
    const cleanTemplate = draftTemplate.trim() || DEFAULT_REVIEW_TEMPLATE;
    const ok = await onSaveReviewSettings(cleanUrl, cleanTemplate);
    if (ok) {
      setDraftUrl(cleanUrl);
      setDraftTemplate(cleanTemplate);
      flashFeedback('Review link & message saved!');
      setShowSetup(false);
    } else {
      flashFeedback('Could not save settings. Please try again.');
    }
  };

  const getMessageForGuest = (guest: CheckoutGuestGroup) =>
    buildReviewMessage(reviewTemplate || DEFAULT_REVIEW_TEMPLATE, {
      guestName: guest.guestName,
      hotelName: hotelName || 'Golden Peacock',
      rooms: guest.roomsText,
      checkOutFormatted: formatDate(guest.checkOut),
      reviewLink: effectiveReviewUrl,
    });

  const handleAskWhatsApp = (guest: CheckoutGuestGroup) => {
    if (!guest.whatsappNumber) return;
    const msg = getMessageForGuest(guest);
    const url = `https://wa.me/${guest.whatsappNumber}?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onSetReviewSent(guest.reviewKey, true);
    flashFeedback(`Opened WhatsApp for ${guest.guestName} and marked Sent`);
  };

  const handleCopyMessage = async (guest: CheckoutGuestGroup) => {
    try {
      await navigator.clipboard.writeText(getMessageForGuest(guest));
      setCopiedKey(guest.reviewKey);
      setTimeout(() => setCopiedKey((prev) => (prev === guest.reviewKey ? null : prev)), 2000);
    } catch {
      flashFeedback('Could not copy message');
    }
  };

  const previewSample = checkoutGuests[0];
  const previewMessage = buildReviewMessage(draftTemplate || DEFAULT_REVIEW_TEMPLATE, {
    guestName: previewSample?.guestName || 'Rahul Sharma',
    hotelName: hotelName || 'Golden Peacock',
    rooms: previewSample?.roomsText || '#101',
    checkOutFormatted: formatDate(previewSample?.checkOut || selectedDate),
    reviewLink: draftUrl.trim() || DEFAULT_GOOGLE_REVIEW_URL,
  });

  const isToday = selectedDate === todayDate;
  const presets = [
    { label: 'Yesterday', date: shiftDateIso(todayDate, -1) },
    { label: 'Today', date: todayDate },
    { label: 'Tomorrow', date: shiftDateIso(todayDate, 1) },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <Star size={26} className="text-amber-500 fill-amber-400 shrink-0" />
            <span>Ask For Review</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Send a one-tap WhatsApp review request to check-out day guests
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Date Picker */}
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl h-10 px-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSelectedDate(shiftDateIso(selectedDate, -1))}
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
              onClick={() => setSelectedDate(shiftDateIso(selectedDate, 1))}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Next day"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftUrl(effectiveReviewUrl);
              setDraftTemplate(reviewTemplate || DEFAULT_REVIEW_TEMPLATE);
              setShowSetup((v) => !v);
            }}
            className={`h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs ${
              showSetup
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Settings2 size={14} />
            <span>{showSetup ? 'Hide Setup' : 'Review Link & Message'}</span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <Check size={14} />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Active Review Link indicator */}
      {!showSetup && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Star size={14} className="text-amber-500 fill-amber-400 shrink-0" />
            <span className="font-semibold shrink-0">Review Link:</span>
            <a
              href={effectiveReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-sky-700 hover:underline truncate"
            >
              {effectiveReviewUrl}
            </a>
          </div>
          <a
            href={effectiveReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-800 hover:text-sky-950 shrink-0"
          >
            <ExternalLink size={12} />
            Open Link
          </a>
        </div>
      )}

      {/* Collapsible Review Link & Template Setup Panel */}
      {showSetup && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Google Review Link &amp; WhatsApp Message</h2>
              <p className="text-xs text-slate-500">Saved once and synced across all reception devices</p>
            </div>
            <button
              type="button"
              onClick={() => setDraftTemplate(DEFAULT_REVIEW_TEMPLATE)}
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100"
            >
              <RotateCcw size={12} />
              Reset Text
            </button>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Google / TripAdvisor Review Link
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                    placeholder={DEFAULT_GOOGLE_REVIEW_URL}
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary text-xs outline-none font-mono"
                  />
                  {draftUrl.trim() && (
                    <a
                      href={draftUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 shrink-0"
                      title="Open review link"
                    >
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  WhatsApp Message Template
                </label>
                <textarea
                  rows={7}
                  value={draftTemplate}
                  onChange={(e) => setDraftTemplate(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary text-xs leading-relaxed outline-none resize-y"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['{guest_name}', '{hotel_name}', '{rooms}', '{check_out}', '{review_link}'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setDraftTemplate((prev) => `${prev}${prev.endsWith(' ') || prev.endsWith('\n') ? '' : ' '}${tag}`)}
                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                WhatsApp Message Preview
              </p>
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-sans min-h-[190px]">
                {previewMessage}
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSetup(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  disabled={savingReviewSettings}
                  className="h-10 px-5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Save size={14} />
                  <span>{savingReviewSettings ? 'Saving...' : 'Save Review Setup'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white rounded-xl p-4 border transition-all ${
            statusFilter === 'all' ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Check-Outs
          </p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {counts.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            {isToday ? 'Today' : formatDate(selectedDate)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className={`text-left bg-white rounded-xl p-4 border transition-all ${
            statusFilter === 'pending' ? 'border-amber-500 ring-2 ring-amber-500/20' : 'border-amber-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
              Pending
            </p>
            <Clock size={14} className="text-amber-500 shrink-0" />
          </div>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-amber-700 tabular-nums">
            {counts.pending}
          </p>
          <p className="text-[11px] text-amber-700/80 mt-0.5">To ask</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('sent')}
          className={`text-left bg-white rounded-xl p-4 border transition-all ${
            statusFilter === 'sent' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-emerald-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
              Sent
            </p>
            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
          </div>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums">
            {counts.sent}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">Asked</p>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 bg-slate-200/70 rounded-xl border border-slate-200">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setSelectedDate(p.date)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  selectedDate === p.date
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative sm:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search guest, mobile, room..."
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-white border border-slate-200 focus:border-primary text-xs outline-none shadow-xs"
          />
        </div>
      </div>

      {/* Checkout-Day Guests List */}
      {filteredGuests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 px-6 py-14 text-center space-y-2">
          <Star size={32} className="mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            {checkoutGuests.length === 0
              ? `No check-outs scheduled for ${formatDate(selectedDate)}`
              : 'No guests match this filter'}
          </p>
          <p className="text-xs text-slate-500">
            Try switching to <strong>Yesterday</strong> or picking another check-out date above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredGuests.map((guest) => {
            const sentAt = reviewStatus[guest.reviewKey];
            const isSent = Boolean(sentAt);
            const isCopied = copiedKey === guest.reviewKey;

            return (
              <div
                key={guest.reviewKey}
                className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all ${
                  isSent
                    ? 'border-emerald-200 bg-emerald-50/20'
                    : 'border-slate-200 hover:border-slate-300 shadow-xs'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  {/* Room badge */}
                  <div
                    className={`min-w-[68px] h-14 px-2.5 rounded-xl flex flex-col items-center justify-center shrink-0 text-white ${
                      isSent ? 'bg-emerald-600' : 'bg-slate-900'
                    }`}
                  >
                    <span className="text-[9px] font-bold uppercase tracking-wider opacity-80 leading-none flex items-center gap-0.5">
                      <BedDouble size={10} />
                      {guest.rooms.length > 1 ? 'Rooms' : 'Room'}
                    </span>
                    <span className="font-mono text-sm font-extrabold leading-tight mt-0.5 text-center">
                      {guest.rooms.length > 0 ? guest.rooms.join(', ') : '—'}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {guest.guestName}
                      </h3>
                      {isSent ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                          <CheckCircle2 size={12} />
                          Sent {formatSentTime(sentAt)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                          <Clock size={12} />
                          Pending
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold">
                        <Phone size={12} className="text-slate-400" />
                        {guest.phoneRaw || 'No mobile number'}
                      </span>
                      <span className="font-mono">
                        {formatDate(guest.checkIn)} → {formatDate(guest.checkOut)} ({guest.nights}N)
                      </span>
                      <span className="text-slate-500">Dep: {guest.departureTime}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleAskWhatsApp(guest)}
                    disabled={!guest.whatsappNumber}
                    className={`h-10 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-xs flex-1 sm:flex-initial disabled:opacity-50 disabled:cursor-not-allowed ${
                      isSent
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                    title={
                      guest.whatsappNumber
                        ? 'Open WhatsApp with review request message'
                        : 'Add a valid mobile number to send on WhatsApp'
                    }
                  >
                    <Send size={14} />
                    <span>{isSent ? 'Resend WhatsApp' : 'Ask on WhatsApp'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyMessage(guest)}
                    className="h-10 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors"
                    title="Copy review request message"
                  >
                    {isCopied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                    <span>{isCopied ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetReviewSent(guest.reviewKey, !isSent)}
                    className="h-10 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 transition-colors"
                    title={isSent ? 'Mark as pending again' : 'Mark review request as sent'}
                  >
                    <CheckCircle2 size={14} className={isSent ? 'text-emerald-600' : 'text-slate-400'} />
                    <span>{isSent ? 'Undo' : 'Mark Sent'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
