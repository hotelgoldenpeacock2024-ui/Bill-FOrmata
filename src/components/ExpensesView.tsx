import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  FileText,
  ChevronLeft,
  ChevronRight,
  Zap,
  Shirt,
  ShoppingBasket,
  Carrot,
  Flame,
  Sparkles,
  Droplets,
  Users,
  Wrench,
  Wifi,
  Fuel,
  Printer,
  Car,
  Megaphone,
  Landmark,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  Calendar,
  Store,
  Wallet,
  TrendingUp,
  TrendingDown,
  X,
  BarChart3,
  List,
  CalendarDays,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  ExpenseCategory,
  ExpenseItem,
  ExpensePaymentMethod,
  PmsBill,
  PmsBooking,
  StaffRole,
} from './types';
import { formatINR } from '../utils/gst';

export const EXPENSE_CATEGORIES: {
  id: ExpenseCategory;
  label: string;
  badgeClass: string;
  barClass: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'Electricity Bill', label: 'Electricity Bill', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200', barClass: 'bg-amber-500', icon: Zap },
  { id: 'Laundry', label: 'Laundry', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200', barClass: 'bg-sky-500', icon: Shirt },
  { id: 'Groceries & Kitchen', label: 'Groceries & Kitchen', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200', barClass: 'bg-orange-500', icon: ShoppingBasket },
  { id: 'Vegetables & Milk', label: 'Vegetables & Milk', badgeClass: 'bg-lime-50 text-lime-800 border-lime-200', barClass: 'bg-lime-600', icon: Carrot },
  { id: 'Gas Cylinder / LPG', label: 'Gas Cylinder / LPG', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200', barClass: 'bg-rose-500', icon: Flame },
  { id: 'Housekeeping & Cleaning', label: 'Housekeeping & Cleaning', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200', barClass: 'bg-teal-500', icon: Sparkles },
  { id: 'Guest Toiletries & Amenities', label: 'Guest Toiletries & Amenities', badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200', barClass: 'bg-cyan-500', icon: PackageCheck },
  { id: 'Water & Drinking Water', label: 'Water & Drinking Water', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200', barClass: 'bg-blue-500', icon: Droplets },
  { id: 'Staff Salary & Advance', label: 'Staff Salary & Advance', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200', barClass: 'bg-indigo-500', icon: Users },
  { id: 'Maintenance & Repairs', label: 'Maintenance & Repairs', badgeClass: 'bg-slate-100 text-slate-800 border-slate-300', barClass: 'bg-slate-600', icon: Wrench },
  { id: 'Internet / Wi-Fi & Cable', label: 'Internet / Wi-Fi & Cable', badgeClass: 'bg-violet-50 text-violet-800 border-violet-200', barClass: 'bg-violet-500', icon: Wifi },
  { id: 'Diesel / Generator Fuel', label: 'Diesel / Generator Fuel', badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200', barClass: 'bg-yellow-600', icon: Fuel },
  { id: 'Stationery & Printing', label: 'Stationery & Printing', badgeClass: 'bg-stone-100 text-stone-700 border-stone-300', barClass: 'bg-stone-500', icon: Printer },
  { id: 'Transport & Conveyance', label: 'Transport & Conveyance', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200', barClass: 'bg-emerald-500', icon: Car },
  { id: 'Marketing & OTA Commission', label: 'Marketing & OTA Commission', badgeClass: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200', barClass: 'bg-fuchsia-500', icon: Megaphone },
  { id: 'Taxes, License & Insurance', label: 'Taxes, License & Insurance', badgeClass: 'bg-red-50 text-red-800 border-red-200', barClass: 'bg-red-500', icon: Landmark },
  { id: 'Other', label: 'Other', badgeClass: 'bg-gray-100 text-gray-700 border-gray-200', barClass: 'bg-gray-500', icon: MoreHorizontal },
];

const PAYMENT_METHODS: ExpensePaymentMethod[] = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'Card',
  'Credit (Due)',
];

const CATEGORY_MAP = new Map(EXPENSE_CATEGORIES.map((c) => [c.id, c]));

const getTodayISO = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getYesterdayISO = () => {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDMY = (dateStr: string) => {
  if (!dateStr) return '—';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return dateStr;
};

const formatMonthLabel = (monthStr: string) => {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1)
  );
};

const shiftMonth = (monthStr: string, delta: number) => {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

const calcNights = (checkIn: string, checkOut: string) => {
  const d1 = new Date(`${checkIn}T00:00:00`);
  const d2 = new Date(`${checkOut}T00:00:00`);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 1;
  return Math.max(1, Math.round((d2.getTime() - d1.getTime()) / 86400000));
};

interface ExpensesViewProps {
  expenses: ExpenseItem[];
  bookings: PmsBooking[];
  bills: PmsBill[];
  hotelName: string;
  hotelAddress?: string;
  hotelPhone?: string;
  userRole: StaffRole;
  onAddExpense: (payload: Omit<ExpenseItem, 'id' | 'created_at' | 'created_by' | 'updated_at'>) => Promise<{ success: boolean; error?: string }>;
  onUpdateExpense: (id: string, payload: Partial<ExpenseItem>) => Promise<{ success: boolean; error?: string }>;
  onDeleteExpense: (id: string) => Promise<{ success: boolean; error?: string }>;
}

interface ExpenseFormState {
  date: string;
  category: ExpenseCategory;
  item_name: string;
  vendor: string;
  quantity: string;
  amount: string;
  payment_method: ExpensePaymentMethod;
  payment_status: 'Paid' | 'Pending';
  bill_number: string;
  notes: string;
}

const emptyForm = (defaultDate: string, defaultCategory: ExpenseCategory = 'Groceries & Kitchen'): ExpenseFormState => ({
  date: defaultDate,
  category: defaultCategory,
  item_name: '',
  vendor: '',
  quantity: '',
  amount: '',
  payment_method: 'Cash',
  payment_status: 'Paid',
  bill_number: '',
  notes: '',
});

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  bookings,
  bills,
  hotelName,
  hotelAddress,
  hotelPhone,
  userRole,
  onAddExpense,
  onUpdateExpense,
  onDeleteExpense,
}) => {
  const todayISO = getTodayISO();
  const [selectedMonth, setSelectedMonth] = useState(todayISO.slice(0, 7));
  const [activeTab, setActiveTab] = useState<'daily' | 'categories' | 'days'>('daily');
  const [dateFilter, setDateFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Paid' | 'Pending'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(() => emptyForm(todayISO));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canDelete = userRole === 'MANAGING_DIRECTOR';

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  // All expenses in selected month
  const monthExpenses = useMemo(
    () => expenses.filter((e) => String(e.date || '').startsWith(selectedMonth)),
    [expenses, selectedMonth]
  );

  // Filtered list for Daily Log
  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthExpenses.filter((e) => {
      if (dateFilter && e.date !== dateFilter) return false;
      if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && e.payment_status !== statusFilter) return false;
      if (q) {
        const hay = `${e.item_name} ${e.vendor} ${e.category} ${e.bill_number || ''} ${e.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthExpenses, dateFilter, categoryFilter, statusFilter, searchQuery]);

  // Group filtered items by date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, { date: string; total: number; pending: number; items: ExpenseItem[] }>();
    filteredExpenses.forEach((e) => {
      const existing = map.get(e.date) || { date: e.date, total: 0, pending: 0, items: [] };
      existing.total += Number(e.amount) || 0;
      if (e.payment_status === 'Pending') existing.pending += Number(e.amount) || 0;
      existing.items.push(e);
      map.set(e.date, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredExpenses]);

  // Monthly KPI totals
  const todayTotal = useMemo(
    () => expenses.filter((e) => e.date === todayISO).reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [expenses, todayISO]
  );
  const todayCount = useMemo(
    () => expenses.filter((e) => e.date === todayISO).length,
    [expenses, todayISO]
  );
  const monthTotal = useMemo(
    () => monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [monthExpenses]
  );
  const monthPending = useMemo(
    () => monthExpenses.filter((e) => e.payment_status === 'Pending').reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [monthExpenses]
  );
  const monthPendingCount = useMemo(
    () => monthExpenses.filter((e) => e.payment_status === 'Pending').length,
    [monthExpenses]
  );

  // Estimate monthly hotel revenue (confirmed bookings checking in this month, preferring bills if present)
  const monthRevenue = useMemo(() => {
    const billSum = bills
      .filter((b) => String(b.created_at || b.check_in || '').startsWith(selectedMonth))
      .reduce((s, b) => s + (Number(b.total_amount) || 0), 0);
    if (billSum > 0) return billSum;
    return bookings
      .filter((b) => b.status === 'confirmed' && String(b.check_in || '').startsWith(selectedMonth))
      .reduce((s, b) => s + (Number(b.room_price) || 0) * calcNights(b.check_in, b.check_out), 0);
  }, [bills, bookings, selectedMonth]);

  const monthNetBalance = monthRevenue - monthTotal;
  const activeDaysCount = useMemo(
    () => new Set(monthExpenses.map((e) => e.date)).size,
    [monthExpenses]
  );

  // Category breakdown
  const categoryBreakdown = useMemo(() => {
    const map = new Map<ExpenseCategory, { category: ExpenseCategory; total: number; paid: number; pending: number; count: number }>();
    monthExpenses.forEach((e) => {
      const cat = (CATEGORY_MAP.has(e.category) ? e.category : 'Other') as ExpenseCategory;
      const entry = map.get(cat) || { category: cat, total: 0, paid: 0, pending: 0, count: 0 };
      const amt = Number(e.amount) || 0;
      entry.total += amt;
      entry.count += 1;
      if (e.payment_status === 'Pending') entry.pending += amt;
      else entry.paid += amt;
      map.set(cat, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [monthExpenses]);

  // Payment method breakdown
  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { method: string; total: number; count: number }>();
    monthExpenses.forEach((e) => {
      const m = e.payment_method || 'Cash';
      const entry = map.get(m) || { method: m, total: 0, count: 0 };
      entry.total += Number(e.amount) || 0;
      entry.count += 1;
      map.set(m, entry);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [monthExpenses]);

  // Day-by-day summary
  const daySummary = useMemo(() => {
    const map = new Map<string, { date: string; total: number; count: number; cats: Map<string, number> }>();
    monthExpenses.forEach((e) => {
      const entry = map.get(e.date) || { date: e.date, total: 0, count: 0, cats: new Map() };
      const amt = Number(e.amount) || 0;
      entry.total += amt;
      entry.count += 1;
      entry.cats.set(e.category, (entry.cats.get(e.category) || 0) + amt);
      map.set(e.date, entry);
    });
    return Array.from(map.values())
      .map((d) => {
        let topCat = '—';
        let topAmt = -1;
        d.cats.forEach((amt, cat) => {
          if (amt > topAmt) {
            topAmt = amt;
            topCat = cat;
          }
        });
        return { date: d.date, total: d.total, count: d.count, topCat };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [monthExpenses]);

  const openAddModal = (presetCategory?: ExpenseCategory) => {
    setEditingId(null);
    setFormError('');
    const defaultDate = dateFilter || (todayISO.startsWith(selectedMonth) ? todayISO : `${selectedMonth}-01`);
    setForm(emptyForm(defaultDate, presetCategory || 'Groceries & Kitchen'));
    setModalOpen(true);
  };

  const openEditModal = (item: ExpenseItem) => {
    setEditingId(item.id);
    setFormError('');
    setForm({
      date: item.date,
      category: item.category,
      item_name: item.item_name,
      vendor: item.vendor || '',
      quantity: item.quantity || '',
      amount: String(item.amount),
      payment_method: item.payment_method,
      payment_status: item.payment_status,
      bill_number: item.bill_number || '',
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const amt = parseFloat(form.amount);
    if (!form.item_name.trim()) {
      setFormError('Please enter what was purchased or expense description.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date: form.date,
        category: form.category,
        item_name: form.item_name.trim(),
        vendor: form.vendor.trim(),
        quantity: form.quantity.trim(),
        amount: amt,
        payment_method: form.payment_method,
        payment_status: form.payment_status,
        bill_number: form.bill_number.trim(),
        notes: form.notes.trim(),
      };
      const res = editingId
        ? await onUpdateExpense(editingId, payload)
        : await onAddExpense(payload);
      if (res.success) {
        setModalOpen(false);
        setSelectedMonth(form.date.slice(0, 7));
        showToast('success', editingId ? 'Expense updated successfully.' : 'Expense added successfully.');
      } else {
        setFormError(res.error || 'Could not save expense. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (item: ExpenseItem) => {
    const nextStatus = item.payment_status === 'Paid' ? 'Pending' : 'Paid';
    const res = await onUpdateExpense(item.id, { payment_status: nextStatus });
    if (res.success) {
      showToast('success', `Marked "${item.item_name}" as ${nextStatus}.`);
    } else {
      showToast('error', res.error || 'Failed to update payment status.');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await onDeleteExpense(id);
    setConfirmDeleteId(null);
    if (res.success) {
      showToast('success', 'Expense deleted.');
    } else {
      showToast('error', res.error || 'Failed to delete expense.');
    }
  };

  const handleExportExcel = () => {
    const rows = monthExpenses.map((e, i) => ({
      'SL': i + 1,
      'Date': formatDMY(e.date),
      'Category': e.category,
      'Item / Description': e.item_name,
      'Vendor / Shop': e.vendor || '-',
      'Quantity': e.quantity || '-',
      'Payment Method': e.payment_method,
      'Status': e.payment_status,
      'Bill / Receipt No': e.bill_number || '-',
      'Amount (Rs)': Number(e.amount) || 0,
      'Notes': e.notes || '',
    }));
    const catRows = categoryBreakdown.map((c) => ({
      'Category': c.category,
      'Entries': c.count,
      'Paid (Rs)': c.paid,
      'Pending (Rs)': c.pending,
      'Total (Rs)': c.total,
    }));
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Message: 'No expenses for this month' }]);
    const ws2 = XLSX.utils.json_to_sheet(catRows.length ? catRows : [{ Message: 'No data' }]);
    XLSX.utils.book_append_sheet(wb, ws1, 'Daily Expenses');
    XLSX.utils.book_append_sheet(wb, ws2, 'Category Summary');
    XLSX.writeFile(wb, `${hotelName.replace(/\s+/g, '_')}_Expenses_${selectedMonth}.xlsx`);
  };

  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFillColor(18, 24, 33);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelName || 'Hotel Golden Peacock', 14, 12);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Monthly Expense Report — ${formatMonthLabel(selectedMonth)}${hotelPhone ? `  |  Ph: ${hotelPhone}` : ''}`,
      14,
      19
    );
    if (hotelAddress) {
      doc.text(hotelAddress.slice(0, 95), 14, 24);
    }

    // Summary line
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Expense: Rs. ${Math.round(monthTotal).toLocaleString('en-IN')}`, 14, 38);
    doc.text(`Paid: Rs. ${Math.round(monthTotal - monthPending).toLocaleString('en-IN')}`, 78, 38);
    doc.text(`Pending: Rs. ${Math.round(monthPending).toLocaleString('en-IN')}`, 132, 38);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Entries: ${monthExpenses.length}  |  Active Days: ${activeDaysCount}  |  Month Revenue: Rs. ${Math.round(monthRevenue).toLocaleString('en-IN')}  |  Net Balance: Rs. ${Math.round(monthNetBalance).toLocaleString('en-IN')}`, 14, 44);

    // Category summary table
    autoTable(doc, {
      startY: 49,
      head: [['Category', 'Entries', 'Paid (Rs)', 'Pending (Rs)', 'Total (Rs)', '% Share']],
      body: categoryBreakdown.map((c) => [
        c.category,
        String(c.count),
        Math.round(c.paid).toLocaleString('en-IN'),
        Math.round(c.pending).toLocaleString('en-IN'),
        Math.round(c.total).toLocaleString('en-IN'),
        `${monthTotal > 0 ? ((c.total / monthTotal) * 100).toFixed(1) : '0.0'}%`,
      ]),
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [18, 24, 33], textColor: [255, 255, 255] },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
    });

    const nextY = ((doc as any).lastAutoTable?.finalY || 70) + 8;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('Itemized Daily Purchase Log', 14, nextY);

    autoTable(doc, {
      startY: nextY + 3,
      head: [['Date', 'Category', 'Item / Description', 'Vendor / Shop', 'Mode', 'Status', 'Amount (Rs)']],
      body: monthExpenses.map((e) => [
        formatDMY(e.date),
        e.category,
        `${e.item_name}${e.quantity ? ` (${e.quantity})` : ''}`,
        e.vendor || '-',
        e.payment_method,
        e.payment_status,
        Math.round(Number(e.amount) || 0).toLocaleString('en-IN'),
      ]),
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255] },
      columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
    });

    doc.save(`${(hotelName || 'Hotel').replace(/\s+/g, '_')}_Expense_Report_${selectedMonth}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Feedback banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 hover:bg-black/5 rounded-lg">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Expenses &amp; Daily Ledger</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Track daily hotel purchases, electricity, laundry, groceries, salaries, and monthly totals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Month Switcher */}
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonth(m, -1));
                setDateFilter('');
              }}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              title="Previous Month"
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value);
                  setDateFilter('');
                }
              }}
              className="px-2 py-1 text-xs sm:text-sm font-semibold text-slate-900 bg-transparent outline-none cursor-pointer"
            />
            <button
              type="button"
              onClick={() => {
                setSelectedMonth((m) => shiftMonth(m, 1));
                setDateFilter('');
              }}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              title="Next Month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Download size={15} />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <FileText size={15} />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="h-10 px-4 rounded-xl bg-primary text-white text-xs sm:text-sm font-semibold hover:bg-primary-hover transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Plus size={16} />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Today&apos;s Expense</span>
            <Calendar size={15} className="text-primary" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(todayTotal, 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {todayCount} {todayCount === 1 ? 'entry' : 'entries'} today ({formatDMY(todayISO)})
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>{formatMonthLabel(selectedMonth)}</span>
            <Wallet size={15} className="text-rose-600" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatINR(monthTotal, 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {monthExpenses.length} entries · {activeDaysCount} active {activeDaysCount === 1 ? 'day' : 'days'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Pending / Credit Due</span>
            <Clock size={15} className="text-amber-600" />
          </div>
          <p className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${monthPending > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {formatINR(monthPending, 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {monthPendingCount} unpaid {monthPendingCount === 1 ? 'bill' : 'bills'} this month
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Month Net Balance</span>
            {monthNetBalance >= 0 ? (
              <TrendingUp size={15} className="text-emerald-600" />
            ) : (
              <TrendingDown size={15} className="text-rose-600" />
            )}
          </div>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums ${
              monthNetBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatINR(monthNetBalance, 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Revenue {formatINR(monthRevenue, 0)} − Exp.
          </p>
        </div>
      </div>

      {/* Quick Category Shortcut Chips */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 sm:p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          Quick Add Essential Hotel Expense
        </p>
        <div className="flex flex-wrap gap-2">
          {(
            [
              'Electricity Bill',
              'Laundry',
              'Groceries & Kitchen',
              'Vegetables & Milk',
              'Gas Cylinder / LPG',
              'Housekeeping & Cleaning',
              'Guest Toiletries & Amenities',
              'Water & Drinking Water',
              'Staff Salary & Advance',
              'Maintenance & Repairs',
              'Internet / Wi-Fi & Cable',
              'Diesel / Generator Fuel',
            ] as ExpenseCategory[]
          ).map((cat) => {
            const meta = CATEGORY_MAP.get(cat)!;
            const Icon = meta.icon;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => openAddModal(cat)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all hover:shadow-sm ${meta.badgeClass}`}
              >
                <Icon size={13} />
                <span>{cat}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'daily' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List size={14} /> Daily Log
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'categories' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 size={14} /> Category Summary
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('days')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'days' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays size={14} /> Day-by-Day
            </button>
          </div>

          {activeTab === 'daily' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search item, shop, bill no..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 text-xs outline-none focus:border-primary"
                />
              </div>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-primary"
                title="Filter by specific date"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(todayISO.slice(0, 7));
                  setDateFilter(dateFilter === todayISO ? '' : todayISO);
                }}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                  dateFilter === todayISO ? 'bg-primary text-white border-primary' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  const y = getYesterdayISO();
                  setSelectedMonth(y.slice(0, 7));
                  setDateFilter(dateFilter === y ? '' : y);
                }}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                  dateFilter === getYesterdayISO() ? 'bg-primary text-white border-primary' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Yesterday
              </button>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-primary bg-white"
              >
                <option value="ALL">All Categories</option>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="h-9 px-2.5 rounded-lg border border-slate-200 text-xs outline-none focus:border-primary bg-white"
              >
                <option value="ALL">All Status</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
              </select>
            </div>
          )}
        </div>

        {/* Tab 1: Daily Log */}
        {activeTab === 'daily' && (
          <div className="divide-y divide-slate-200">
            {groupedByDate.length === 0 ? (
              <div className="py-16 px-6 text-center">
                <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                  <Wallet size={26} />
                </div>
                <p className="font-semibold text-slate-700">No expenses recorded for this selection</p>
                <p className="text-xs text-slate-500 mt-1">
                  Click &quot;Add Expense&quot; or any category shortcut above to record daily purchases.
                </p>
                <button
                  type="button"
                  onClick={() => openAddModal()}
                  className="mt-4 h-9 px-4 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover inline-flex items-center gap-1.5"
                >
                  <Plus size={14} /> Add First Expense
                </button>
              </div>
            ) : (
              groupedByDate.map((group) => (
                <div key={group.date}>
                  <div className="px-4 sm:px-6 py-2.5 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar size={14} className="text-slate-500" />
                      <span className="text-xs font-bold text-slate-800">{formatDMY(group.date)}</span>
                      {group.date === todayISO && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          Today
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500">
                        · {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      {group.pending > 0 && (
                        <span className="text-amber-700 font-semibold">
                          Due: {formatINR(group.pending, 0)}
                        </span>
                      )}
                      <span className="font-bold text-slate-900">
                        Day Total: {formatINR(group.total, 0)}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {group.items.map((item) => {
                      const meta = CATEGORY_MAP.get(item.category) || CATEGORY_MAP.get('Other')!;
                      const Icon = meta.icon;
                      return (
                        <div
                          key={item.id}
                          className="px-4 sm:px-6 py-3.5 hover:bg-slate-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className={`w-9 h-9 rounded-lg border shrink-0 flex items-center justify-center ${meta.badgeClass}`}>
                              <Icon size={16} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-slate-900">{item.item_name}</p>
                                {item.quantity && (
                                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {item.quantity}
                                  </span>
                                )}
                                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                                  {item.category}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1">
                                  <Store size={12} className="text-slate-400" />
                                  {item.vendor || 'Not specified'}
                                </span>
                                <span>{item.payment_method}</span>
                                {item.bill_number && <span>Bill: {item.bill_number}</span>}
                                {item.notes && <span className="italic text-slate-400 truncate max-w-[260px]">{item.notes}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(item)}
                              title="Click to toggle Paid / Pending"
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                item.payment_status === 'Paid'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                              }`}
                            >
                              {item.payment_status === 'Paid' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                              {item.payment_status}
                            </button>

                            <p className="text-sm sm:text-base font-bold font-mono tabular-nums text-slate-900 min-w-[82px] text-right">
                              {formatINR(item.amount, 0)}
                            </p>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-primary hover:bg-slate-100 transition-colors"
                                title="Edit"
                              >
                                <Pencil size={14} />
                              </button>
                              {canDelete && (
                                confirmDeleteId === item.id ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(item.id)}
                                      className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold hover:bg-rose-700"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-1.5 py-1 rounded bg-slate-200 text-slate-700 text-[10px] font-semibold"
                                    >
                                      No
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                                    title="Delete"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Tab 2: Monthly Category Summary */}
        {activeTab === 'categories' && (
          <div className="p-4 sm:p-6 grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Category-Wise Monthly Spend ({formatMonthLabel(selectedMonth)})
                </h3>
                <span className="text-xs font-mono font-bold text-slate-700">
                  Total: {formatINR(monthTotal, 0)}
                </span>
              </div>

              {categoryBreakdown.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">No expenses in this month yet.</p>
              ) : (
                <div className="space-y-3">
                  {categoryBreakdown.map((c) => {
                    const meta = CATEGORY_MAP.get(c.category) || CATEGORY_MAP.get('Other')!;
                    const Icon = meta.icon;
                    const pct = monthTotal > 0 ? (c.total / monthTotal) * 100 : 0;
                    return (
                      <div key={c.category} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.badgeClass}`}>
                              <Icon size={15} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">{c.category}</p>
                              <p className="text-[11px] text-slate-500">
                                {c.count} {c.count === 1 ? 'entry' : 'entries'}
                                {c.pending > 0 ? ` · Pending: ${formatINR(c.pending, 0)}` : ' · Fully paid'}
                              </p>
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <p className="text-sm font-bold text-slate-900">{formatINR(c.total, 0)}</p>
                            <p className="text-[11px] text-slate-500">{pct.toFixed(1)}%</p>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-slate-200/80 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${meta.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Payment Mode Split</h4>
                {paymentBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500">No payments yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {paymentBreakdown.map((p) => (
                      <div key={p.method} className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-slate-800">{p.method}</p>
                          <p className="text-[10px] text-slate-500">{p.count} {p.count === 1 ? 'entry' : 'entries'}</p>
                        </div>
                        <p className="font-mono font-bold text-slate-900">{formatINR(p.total, 0)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 text-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Profit &amp; Expense Snapshot</h4>
                <div className="flex justify-between">
                  <span className="text-slate-600">Monthly Revenue</span>
                  <span className="font-mono font-bold text-emerald-700">{formatINR(monthRevenue, 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Monthly Expenses</span>
                  <span className="font-mono font-bold text-rose-700">{formatINR(monthTotal, 0)}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-sm">
                  <span className="text-slate-900">Net Balance</span>
                  <span className={`font-mono ${monthNetBalance >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatINR(monthNetBalance, 0)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Day-by-Day Summary */}
        {activeTab === 'days' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Purchases</th>
                  <th className="px-6 py-3">Top Category</th>
                  <th className="px-6 py-3 text-right">Day Total</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {daySummary.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-slate-500 text-sm">
                      No expense days recorded in {formatMonthLabel(selectedMonth)}.
                    </td>
                  </tr>
                ) : (
                  daySummary.map((d) => (
                    <tr key={d.date} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3.5 font-semibold text-slate-900">{formatDMY(d.date)}</td>
                      <td className="px-6 py-3.5 text-slate-600">{d.count} {d.count === 1 ? 'item' : 'items'}</td>
                      <td className="px-6 py-3.5 text-slate-700">{d.topCat}</td>
                      <td className="px-6 py-3.5 text-right font-mono font-bold text-slate-900">{formatINR(d.total, 0)}</td>
                      <td className="px-6 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDateFilter(d.date);
                            setActiveTab('daily');
                          }}
                          className="text-xs font-semibold text-primary hover:underline"
                        >
                          View Items
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]" onClick={() => setModalOpen(false)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 bg-[#121821] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-lg font-bold">{editingId ? 'Edit Expense Entry' : 'Add Hotel Expense'}</h3>
                <p className="text-xs text-slate-300">Record daily purchase, shop name, and payment status</p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Date *</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  What Was Bought / Description *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Monthly electricity bill, Bedsheet wash, Milk & Bread"
                  value={form.item_name}
                  onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Shop / Vendor / Where Bought
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Shree Laundry, Local Bazar"
                    value={form.vendor}
                    onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Quantity / Units (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 5 kg, 40 pcs, 2 cylinders"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Amount (Rs.) *</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="0"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm font-bold font-mono outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Payment Mode</label>
                  <select
                    value={form.payment_method}
                    onChange={(e) => {
                      const nextMethod = e.target.value as ExpensePaymentMethod;
                      setForm({
                        ...form,
                        payment_method: nextMethod,
                        payment_status: nextMethod === 'Credit (Due)' ? 'Pending' : form.payment_status,
                      });
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary bg-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Status</label>
                  <select
                    value={form.payment_status}
                    onChange={(e) => setForm({ ...form, payment_status: e.target.value as 'Paid' | 'Pending' })}
                    className="w-full h-11 px-3 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary bg-white"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending (Due)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Bill / Receipt No. (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. INV-402"
                    value={form.bill_number}
                    onChange={(e) => setForm({ ...form, bill_number: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Notes (Optional)</label>
                  <input
                    type="text"
                    placeholder="Extra remark..."
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-11 px-5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-11 px-6 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-hover disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
