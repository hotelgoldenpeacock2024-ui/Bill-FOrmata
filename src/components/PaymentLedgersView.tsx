import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Smartphone,
  CreditCard,
  Building2,
  Wallet,
  Download,
  Printer,
  Search,
  Calendar,
  ExternalLink,
  Layers,
  BedDouble,
  RotateCcw,
  BookmarkCheck,
} from 'lucide-react';
import { FolioLedgerMap, PmsBooking, PmsRoom } from './types';
import { getGroupAdvancePayment } from '../utils/gst';

export type LedgerPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Booking Advance';
type GroupMode = 'none' | 'date' | 'room' | 'method';
type DatePreset = 'today' | 'yesterday' | '7d' | 'month' | 'all' | 'custom';

interface PaymentLedgerRow {
  id: string;
  bookingKey: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: LedgerPaymentMethod;
  source: 'Folio Payment' | 'Advance';
  rooms: string[];
  roomsLabel: string;
  guestName: string;
  guestPhone: string;
  reference: string;
  note: string;
  checkIn: string;
  checkOut: string;
}

interface PaymentLedgersViewProps {
  rooms: PmsRoom[];
  bookings: PmsBooking[];
  folioLedger: FolioLedgerMap;
  todayDate: string;
  hotelName?: string;
  formatDate: (date: string) => string;
  onOpenFolio: (bookingKey: string) => void;
}

function normalizeIsoDate(raw?: string): string {
  if (!raw) return '';
  const str = String(raw).trim();
  const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const d = new Date(str);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftIsoDate(iso: string, days: number): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

function startOfMonthIso(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-01` : iso;
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function compareRoomNo(a: string, b: string): number {
  const na = parseInt(a.replace(/\D/g, ''), 10);
  const nb = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true });
}

const METHOD_META: Record<
  LedgerPaymentMethod,
  {
    label: string;
    short: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    accentBar: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  }
> = {
  Cash: {
    label: 'Cash',
    short: 'Cash',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-200',
    accentBar: 'bg-emerald-600',
    icon: Banknote,
  },
  UPI: {
    label: 'UPI',
    short: 'UPI',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-800',
    badgeBorder: 'border-indigo-200',
    accentBar: 'bg-indigo-600',
    icon: Smartphone,
  },
  Card: {
    label: 'Card',
    short: 'Card',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-800',
    badgeBorder: 'border-sky-200',
    accentBar: 'bg-sky-600',
    icon: CreditCard,
  },
  'Bank Transfer': {
    label: 'Bank Transfer',
    short: 'Bank',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    accentBar: 'bg-amber-600',
    icon: Building2,
  },
  'Booking Advance': {
    label: 'Booking Advance',
    short: 'Advance',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    badgeBorder: 'border-slate-300',
    accentBar: 'bg-slate-600',
    icon: BookmarkCheck,
  },
};

const ALL_METHODS: LedgerPaymentMethod[] = [
  'Cash',
  'UPI',
  'Card',
  'Bank Transfer',
  'Booking Advance',
];

function escapeCsvCell(raw: string, isPhone = false): string {
  let val = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
  if (!isPhone && /^[=+\-@\t\r]/.test(val)) {
    val = `'${val}`;
  } else if (isPhone && val && !/^[+\d\s()-]+$/.test(val) && /^[=+\-@\t\r]/.test(val)) {
    val = `'${val}`;
  }
  return `"${val.replace(/"/g, '""')}"`;
}

export const PaymentLedgersView: React.FC<PaymentLedgersViewProps> = ({
  rooms,
  bookings,
  folioLedger,
  todayDate,
  hotelName = 'Golden Peacock',
  formatDate,
  onOpenFolio,
}) => {
  const [datePreset, setDatePreset] = useState<DatePreset>('month');
  const [fromDate, setFromDate] = useState<string>(startOfMonthIso(todayDate));
  const [toDate, setToDate] = useState<string>(todayDate);
  const [methodFilter, setMethodFilter] = useState<'all' | LedgerPaymentMethod>('all');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [groupMode, setGroupMode] = useState<GroupMode>('date');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const applyPreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === 'today') {
      setFromDate(todayDate);
      setToDate(todayDate);
    } else if (preset === 'yesterday') {
      const y = shiftIsoDate(todayDate, -1);
      setFromDate(y);
      setToDate(y);
    } else if (preset === '7d') {
      setFromDate(shiftIsoDate(todayDate, -6));
      setToDate(todayDate);
    } else if (preset === 'month') {
      setFromDate(startOfMonthIso(todayDate));
      setToDate(todayDate);
    } else if (preset === 'all') {
      setFromDate('');
      setToDate('');
    }
  };

  // Build unified payment ledger from BOTH Stay Folio payments AND initial Booking Advances (zero double count)
  const allEntries = useMemo<PaymentLedgerRow[]>(() => {
    const groupedBookings = new Map<string, PmsBooking[]>();
    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      const key = b.booking_id || String(b.id);
      const list = groupedBookings.get(key) || [];
      list.push(b);
      groupedBookings.set(key, list);
    });

    const rows: PaymentLedgerRow[] = [];
    const processedKeys = new Set<string>();

    groupedBookings.forEach((group, key) => {
      processedKeys.add(key);
      const sortedGroup = [...group].sort((a, b) =>
        compareRoomNo(String(a.room_number || ''), String(b.room_number || ''))
      );
      const lead = sortedGroup[0];
      const uniqueRooms = Array.from(
        new Set(
          sortedGroup
            .map((b) => String(b.room_number || '').trim())
            .filter((r) => r && r !== 'N/A')
        )
      ).sort(compareRoomNo);
      const roomsLabel = uniqueRooms.length > 0 ? uniqueRooms.map((r) => `#${r}`).join(', ') : '—';
      const checkIn = normalizeIsoDate(lead.check_in);
      const checkOut = normalizeIsoDate(lead.check_out);

      // 1. Logged Folio Payments (exact date + method)
      const folio = folioLedger[key];
      if (folio?.payments?.length) {
        folio.payments.forEach((p) => {
          const amt = Number(p.amount) || 0;
          if (amt <= 0) return;
          const validMethod: LedgerPaymentMethod =
            p.method === 'Cash' ||
            p.method === 'UPI' ||
            p.method === 'Card' ||
            p.method === 'Bank Transfer'
              ? p.method
              : 'Cash';
          rows.push({
            id: `folio:${key}:${p.id}`,
            bookingKey: key,
            date: normalizeIsoDate(p.date) || checkIn || todayDate,
            amount: amt,
            method: validMethod,
            source: 'Folio Payment',
            rooms: uniqueRooms,
            roomsLabel,
            guestName: String(lead.guest_name || 'Guest').trim(),
            guestPhone: String(lead.guest_phone || '').trim(),
            reference: String(p.reference || '').trim(),
            note: String(p.note || '').trim(),
            checkIn,
            checkOut,
          });
        });
      }

      // 2. Booking Advance recorded on the reservation (method not set until moved into folio)
      const advance = getGroupAdvancePayment(sortedGroup);
      if (advance > 0) {
        rows.push({
          id: `adv:${key}`,
          bookingKey: key,
          date: checkIn || todayDate,
          amount: advance,
          method: 'Booking Advance',
          source: 'Advance',
          rooms: uniqueRooms,
          roomsLabel,
          guestName: String(lead.guest_name || 'Guest').trim(),
          guestPhone: String(lead.guest_phone || '').trim(),
          reference: key,
          note: 'Advance recorded at booking (check-in date)',
          checkIn,
          checkOut,
        });
      }
    });

    // Edge case: folio entries whose booking key isn't in active groupedBookings
    Object.entries(folioLedger).forEach(([key, folio]) => {
      if (processedKeys.has(key) || !folio?.payments?.length) return;
      folio.payments.forEach((p) => {
        const amt = Number(p.amount) || 0;
        if (amt <= 0) return;
        const validMethod: LedgerPaymentMethod =
          p.method === 'Cash' ||
          p.method === 'UPI' ||
          p.method === 'Card' ||
          p.method === 'Bank Transfer'
            ? p.method
            : 'Cash';
        rows.push({
          id: `orphan:${key}:${p.id}`,
          bookingKey: key,
          date: normalizeIsoDate(p.date) || todayDate,
          amount: amt,
          method: validMethod,
          source: 'Folio Payment',
          rooms: [],
          roomsLabel: '—',
          guestName: `Booking ${key}`,
          guestPhone: '',
          reference: String(p.reference || '').trim(),
          note: String(p.note || '').trim(),
          checkIn: '',
          checkOut: '',
        });
      });
    });

    return rows.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.roomsLabel.localeCompare(b.roomsLabel, undefined, { numeric: true });
    });
  }, [bookings, folioLedger, todayDate]);

  const availableRooms = useMemo(() => {
    const set = new Set<string>();
    rooms.forEach((r) => {
      const rn = String(r.room_number || '').trim();
      if (rn) set.add(rn);
    });
    allEntries.forEach((e) => e.rooms.forEach((rn) => set.add(rn)));
    return Array.from(set).sort(compareRoomNo);
  }, [rooms, allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((row) => {
      if (fromDate && row.date < fromDate) return false;
      if (toDate && row.date > toDate) return false;
      if (methodFilter !== 'all' && row.method !== methodFilter) return false;
      if (roomFilter !== 'all' && !row.rooms.includes(roomFilter)) return false;
      if (q) {
        const hay = [
          row.guestName,
          row.guestPhone,
          row.roomsLabel,
          row.bookingKey,
          row.method,
          row.reference,
          row.note,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, fromDate, toDate, methodFilter, roomFilter, searchQuery]);

  const summary = useMemo(() => {
    const byMethod: Record<LedgerPaymentMethod, { total: number; count: number }> = {
      Cash: { total: 0, count: 0 },
      UPI: { total: 0, count: 0 },
      Card: { total: 0, count: 0 },
      'Bank Transfer': { total: 0, count: 0 },
      'Booking Advance': { total: 0, count: 0 },
    };
    let grandTotal = 0;
    filteredEntries.forEach((r) => {
      grandTotal += r.amount;
      byMethod[r.method].total += r.amount;
      byMethod[r.method].count += 1;
    });
    return { grandTotal, count: filteredEntries.length, byMethod };
  }, [filteredEntries]);

  // Grouped view data
  const groupedSections = useMemo(() => {
    if (groupMode === 'none') return [];

    const map = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        total: number;
        rows: PaymentLedgerRow[];
        methodTotals: Partial<Record<LedgerPaymentMethod, number>>;
      }
    >();

    const addToGroup = (key: string, title: string, subtitle: string, row: PaymentLedgerRow) => {
      const existing = map.get(key) || {
        key,
        title,
        subtitle,
        total: 0,
        rows: [],
        methodTotals: {},
      };
      existing.total += row.amount;
      existing.rows.push(row);
      existing.methodTotals[row.method] = (existing.methodTotals[row.method] || 0) + row.amount;
      map.set(key, existing);
    };

    filteredEntries.forEach((row) => {
      if (groupMode === 'date') {
        addToGroup(
          row.date || 'unknown',
          row.date ? formatDate(row.date) : 'No Date',
          row.date === todayDate ? 'Today' : '',
          row
        );
      } else if (groupMode === 'method') {
        addToGroup(row.method, row.method, '', row);
      } else if (groupMode === 'room') {
        if (row.rooms.length === 0) {
          addToGroup('unassigned', 'Unassigned', 'No room linked', row);
        } else if (roomFilter !== 'all') {
          addToGroup(roomFilter, `Room #${roomFilter}`, row.rooms.length > 1 ? 'Includes multi-room bookings' : '', row);
        } else {
          const groupKey = row.rooms.join(',');
          const label =
            row.rooms.length === 1
              ? `Room #${row.rooms[0]}`
              : `Rooms ${row.rooms.map((r) => `#${r}`).join(', ')}`;
          addToGroup(groupKey, label, row.rooms.length > 1 ? 'Group booking payment' : '', row);
        }
      }
    });

    const list = Array.from(map.values());
    if (groupMode === 'date') {
      list.sort((a, b) => b.key.localeCompare(a.key));
    } else if (groupMode === 'room') {
      list.sort((a, b) => compareRoomNo(a.key.split(',')[0] || '', b.key.split(',')[0] || ''));
    } else if (groupMode === 'method') {
      list.sort((a, b) => ALL_METHODS.indexOf(a.key as LedgerPaymentMethod) - ALL_METHODS.indexOf(b.key as LedgerPaymentMethod));
    }
    return list;
  }, [filteredEntries, groupMode, formatDate, todayDate, roomFilter]);

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) return;
    const header = [
      'Date',
      'Room(s)',
      'Guest Name',
      'Mobile',
      'Booking ID',
      'Payment Method',
      'Amount (Rs.)',
      'Reference / Txn',
      'Source',
      'Note',
    ]
      .map((h) => `"${h}"`)
      .join(',');

    const lines = filteredEntries.map((r) =>
      [
        escapeCsvCell(r.date ? formatDate(r.date) : ''),
        escapeCsvCell(r.roomsLabel),
        escapeCsvCell(r.guestName),
        escapeCsvCell(r.guestPhone, true),
        escapeCsvCell(r.bookingKey),
        escapeCsvCell(r.method),
        escapeCsvCell(String(Math.round(r.amount))),
        escapeCsvCell(r.reference),
        escapeCsvCell(r.source),
        escapeCsvCell(r.note),
      ].join(',')
    );

    const csv = `\uFEFF${[header, ...lines].join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Payment_Ledger_${fromDate || 'All'}_to_${toDate || 'All'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    applyPreset('month');
    setMethodFilter('all');
    setRoomFilter('all');
    setSearchQuery('');
  };

  const renderMethodBadge = (method: LedgerPaymentMethod) => {
    const meta = METHOD_META[method];
    const Icon = meta.icon;
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
      >
        <Icon size={12} />
        {meta.short}
      </span>
    );
  };

  const renderTableRows = (rows: PaymentLedgerRow[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <th className="px-4 py-2.5 whitespace-nowrap">Date</th>
            <th className="px-4 py-2.5 whitespace-nowrap">Room(s)</th>
            <th className="px-4 py-2.5 whitespace-nowrap">Guest</th>
            <th className="px-4 py-2.5 whitespace-nowrap">Method</th>
            <th className="px-4 py-2.5 whitespace-nowrap">Ref / Note</th>
            <th className="px-4 py-2.5 text-right whitespace-nowrap">Amount</th>
            <th className="px-4 py-2.5 text-right whitespace-nowrap print:hidden">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-xs">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
              <td className="px-4 py-3 font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                {row.date ? formatDate(row.date) : '—'}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <div className="flex flex-wrap gap-1">
                  {row.rooms.length > 0 ? (
                    row.rooms.map((rn) => (
                      <span
                        key={rn}
                        className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[11px] font-bold tabular-nums"
                      >
                        #{rn}
                      </span>
                    ))
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </div>
              </td>
              <td className="px-4 py-3 min-w-[140px]">
                <p className="font-bold text-slate-900 truncate max-w-[190px]">{row.guestName}</p>
                {row.guestPhone && (
                  <p className="text-[11px] font-mono text-slate-500">{row.guestPhone}</p>
                )}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">{renderMethodBadge(row.method)}</td>
              <td className="px-4 py-3 min-w-[130px] max-w-[240px]">
                {row.reference && (
                  <p className="font-mono text-[11px] font-semibold text-slate-700 truncate">
                    {row.reference}
                  </p>
                )}
                {row.note && (
                  <p className="text-[11px] text-slate-500 truncate">{row.note}</p>
                )}
                {!row.reference && !row.note && <span className="text-slate-300">—</span>}
              </td>
              <td className="px-4 py-3 text-right font-mono font-extrabold text-sm text-emerald-700 whitespace-nowrap tabular-nums">
                {formatInr(row.amount)}
              </td>
              <td className="px-4 py-3 text-right whitespace-nowrap print:hidden">
                <button
                  type="button"
                  onClick={() => onOpenFolio(row.bookingKey)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors"
                  title="Open booking folio to view or add payment"
                >
                  <ExternalLink size={12} />
                  Folio
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const rangeLabel =
    fromDate && toDate
      ? fromDate === toDate
        ? formatDate(fromDate)
        : `${formatDate(fromDate)} – ${formatDate(toDate)}`
      : fromDate
      ? `From ${formatDate(fromDate)}`
      : toDate
      ? `Until ${formatDate(toDate)}`
      : 'All Dates';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Payment Ledgers
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track which room paid on which date and by which payment method
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
            className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Printer size={14} />
            <span>Print Ledger</span>
          </button>
        </div>
      </div>

      {/* Print-only Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-2 mb-3">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-lg font-extrabold uppercase text-slate-900">{hotelName}</h2>
            <p className="text-xs font-bold text-slate-600 uppercase">Payment Ledger Report</p>
          </div>
          <div className="text-right text-xs font-mono text-slate-700">
            <p className="font-bold">{rangeLabel}</p>
            <p>
              Method: {methodFilter === 'all' ? 'All' : methodFilter} · Room:{' '}
              {roomFilter === 'all' ? 'All' : `#${roomFilter}`}
            </p>
          </div>
        </div>
      </div>

      {/* Summary KPI Cards (Clickable method filters) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 print:grid-cols-6 print:gap-2">
        <button
          type="button"
          onClick={() => setMethodFilter('all')}
          className={`text-left rounded-xl p-3.5 border transition-all bg-slate-900 text-white ${
            methodFilter === 'all' ? 'ring-2 ring-offset-1 ring-slate-900/30 border-slate-900' : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
              Total Received
            </span>
            <Wallet size={14} className="text-emerald-400 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-extrabold tabular-nums">
            {formatInr(summary.grandTotal)}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">{summary.count} entries</p>
        </button>

        {ALL_METHODS.map((method) => {
          const meta = METHOD_META[method];
          const Icon = meta.icon;
          const bucket = summary.byMethod[method];
          const active = methodFilter === method;
          return (
            <button
              key={method}
              type="button"
              onClick={() => setMethodFilter((prev) => (prev === method ? 'all' : method))}
              className={`text-left rounded-xl p-3.5 border transition-all bg-white overflow-hidden relative ${
                active
                  ? `${meta.badgeBorder} ring-2 ring-offset-1 ring-slate-900/15 shadow-sm`
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className={`h-1 inset-x-0 top-0 absolute ${meta.accentBar}`} />
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-bold uppercase tracking-wide truncate ${meta.badgeText}`}>
                  {meta.short}
                </span>
                <Icon size={14} className={`${meta.badgeText} shrink-0`} />
              </div>
              <p className="mt-1.5 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                {formatInr(bucket.total)}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {bucket.count} {bucket.count === 1 ? 'payment' : 'payments'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters & Group-By Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Quick Date Presets */}
          <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-xl border border-slate-200 gap-0.5">
            {[
              { id: 'today' as DatePreset, label: 'Today' },
              { id: 'yesterday' as DatePreset, label: 'Yesterday' },
              { id: '7d' as DatePreset, label: '7 Days' },
              { id: 'month' as DatePreset, label: 'This Month' },
              { id: 'all' as DatePreset, label: 'All Time' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                  datePreset === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Group By Toggle */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1">
              <Layers size={12} />
              Group:
            </span>
            <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 gap-0.5">
              {[
                { id: 'date' as GroupMode, label: 'By Date' },
                { id: 'room' as GroupMode, label: 'By Room' },
                { id: 'method' as GroupMode, label: 'By Method' },
                { id: 'none' as GroupMode, label: 'All Rows' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupMode(g.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    groupMode === g.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Custom Dates, Room Filter, Search & Reset */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-3 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 h-10">
            <Calendar size={14} className="text-slate-400 shrink-0" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setDatePreset('custom');
              }}
              className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none"
              aria-label="From date"
            />
          </div>

          <div className="lg:col-span-3 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 h-10">
            <Calendar size={14} className="text-slate-400 shrink-0" />
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setDatePreset('custom');
              }}
              className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none"
              aria-label="To date"
            />
          </div>

          <div className="lg:col-span-2 flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 h-10">
            <BedDouble size={14} className="text-slate-400 shrink-0" />
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="w-full bg-transparent text-xs font-semibold text-slate-800 outline-none"
              aria-label="Filter by room"
            >
              <option value="all">All Rooms</option>
              {availableRooms.map((rn) => (
                <option key={rn} value={rn}>
                  Room #{rn}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guest, room, txn ref..."
              className="w-full h-10 pl-8 pr-3 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary text-xs outline-none"
            />
          </div>

          <div className="lg:col-span-1">
            <button
              type="button"
              onClick={resetFilters}
              className="w-full h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center justify-center gap-1"
              title="Reset filters"
            >
              <RotateCcw size={13} />
              <span className="lg:hidden">Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ledger Content */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 px-6 py-14 text-center space-y-2">
          <Wallet size={32} className="mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">No payments found for this filter</p>
          <p className="text-xs text-slate-500">
            Try switching the date range to <strong>All Time</strong> or logging payments inside any booking&apos;s Stay Folio.
          </p>
        </div>
      ) : groupMode === 'none' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              All Payments · {rangeLabel}
            </p>
            <p className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
              {formatInr(summary.grandTotal)}
            </p>
          </div>
          {renderTableRows(filteredEntries)}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map((group) => (
            <section
              key={group.key}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs print:break-inside-avoid"
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900">{group.title}</h2>
                  {group.subtitle && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      · {group.subtitle}
                    </span>
                  )}
                  <span className="text-[11px] font-mono font-semibold text-slate-500">
                    ({group.rows.length} {group.rows.length === 1 ? 'entry' : 'entries'})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {groupMode !== 'method' &&
                    ALL_METHODS.filter((m) => (group.methodTotals[m] || 0) > 0).map((m) => {
                      const meta = METHOD_META[m];
                      return (
                        <span
                          key={m}
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${meta.badgeBg} ${meta.badgeText} ${meta.badgeBorder}`}
                        >
                          {meta.short}: {formatInr(group.methodTotals[m] || 0)}
                        </span>
                      );
                    })}
                  <span className="font-mono text-sm font-extrabold text-slate-900 bg-white border border-slate-200 px-2.5 py-0.5 rounded-lg tabular-nums">
                    {formatInr(group.total)}
                  </span>
                </div>
              </div>
              {renderTableRows(group.rows)}
            </section>
          ))}
        </div>
      )}

      {/* Helpful footnote about Booking Advances */}
      {summary.byMethod['Booking Advance'].count > 0 && (
        <p className="text-[11px] text-slate-500 px-1 print:hidden">
          Note: <strong>Booking Advance</strong> rows show advance amounts entered on the booking form (grouped on check-in date). Open any booking&apos;s <strong>Folio</strong> button to record additional Cash / UPI / Card / Bank Transfer payments with exact dates and transaction references.
        </p>
      )}
    </div>
  );
};
