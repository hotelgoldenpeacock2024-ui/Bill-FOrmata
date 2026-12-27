import React from 'react';
import {
  LayoutDashboard,
  GanttChartSquare,
  CalendarRange,
  CalendarCheck2,
  Users,
  BedDouble,
  ReceiptText,
  FileSpreadsheet,
  Settings,
  MessageSquareText,
  Hotel,
  X,
  LogOut,
  ShieldCheck,
  Sparkles,
  LayoutGrid,
  Wallet,
  Package,
  Landmark,
  Star,
} from 'lucide-react';
import { ActiveView, ROLE_ALLOWED_VIEWS, StaffUser } from './types';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  hotelName: string;
  logoUrl?: string;
  isLive: boolean;
  isConnected: boolean;
  isNetlify: boolean;
  currentUser: StaffUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: {
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  hotelName,
  logoUrl,
  isLive,
  isConnected,
  isNetlify,
  currentUser,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const allowedViews = ROLE_ALLOWED_VIEWS[currentUser.role] || [];

  const allNavGroups: NavGroup[] = [
    {
      label: currentUser.role === 'HOUSE_KEEPING' ? 'Housekeeping' : 'Operations',
      items: [
        { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
        { id: 'housekeeping', label: 'Housekeeping', icon: Sparkles },
        { id: 'tape_chart', label: 'Tape Chart', icon: GanttChartSquare },
        { id: 'grid_download', label: 'GRID Download', icon: LayoutGrid },
        { id: 'availability', label: 'Availability', icon: CalendarRange },
        { id: 'bookings', label: 'Reservations', icon: CalendarCheck2 },
        { id: 'ai_chatbot', label: 'Quick Desk', icon: MessageSquareText },
      ],
    },
    {
      label: 'Property',
      items: [
        { id: 'profiles', label: 'Guest Directory', icon: Users },
        { id: 'ask_review', label: 'Ask For Review', icon: Star },
        { id: 'inventory', label: 'Room Inventory', icon: BedDouble },
      ],
    },
    {
      label: 'Finance & Admin',
      items: [
        { id: 'expenses', label: 'Expenses', icon: Wallet },
        { id: 'billing', label: 'Billing Desk', icon: ReceiptText },
        { id: 'package_bill', label: 'Package Bill', icon: Package },
        { id: 'all_bills', label: 'Invoices & Reports', icon: FileSpreadsheet },
        { id: 'payment_ledgers', label: 'Payment Ledgers', icon: Landmark },
        { id: 'settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const navGroups = allNavGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => allowedViews.includes(item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const todayFormatted = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const connectionLabel = isLive ? 'Live sync' : isConnected ? (isNetlify ? 'Cloud sync' : 'Connected') : 'Offline';

  const handleSelect = (view: ActiveView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#121821] text-slate-200 select-none">
      {/* Property Wordmark */}
      <div className="h-[68px] px-5 flex items-center justify-between border-b border-white/[0.08] shrink-0">
        <button
          onClick={() => handleSelect(allowedViews[0] || 'dashboard')}
          className="flex items-center gap-3 text-left min-w-0 group"
        >
          <div className="w-9 h-9 rounded-lg bg-[#b48a3e]/15 border border-[#b48a3e]/30 flex items-center justify-center text-[#d8b46a] overflow-hidden shrink-0">
            {logoUrl ? (
              <img src={logoUrl} alt={hotelName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <Hotel size={18} strokeWidth={1.75} />
            )}
          </div>
          <span className="font-serif text-[21px] font-semibold tracking-tight text-white truncate whitespace-nowrap">
            {hotelName || 'Golden Peacock'}
          </span>
        </button>

        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto pms-scroll-dark px-3 py-5 space-y-6">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 mb-2 text-[11px] font-medium tracking-wide text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-primary text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        size={17}
                        strokeWidth={isActive ? 2 : 1.75}
                        className={isActive ? 'text-white shrink-0' : 'text-slate-400 shrink-0'}
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Property Footer (Role + Sign out + Install prompt + connection status + date) */}
      <div className="px-5 py-4 border-t border-white/[0.08] shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck size={14} className="text-[#d8b46a] shrink-0" />
            <span className="text-xs font-medium text-slate-200 truncate">{currentUser.label}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onLogout();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            title="Sign out / Switch user"
          >
            <LogOut size={12} />
            <span>Sign out</span>
          </button>
        </div>
        <PWAInstallButton />
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-2 font-medium">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isLive ? 'bg-emerald-400' : isConnected ? 'bg-sky-400' : 'bg-rose-400'
              }`}
              aria-hidden="true"
            />
            {connectionLabel}
          </span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">{todayFormatted}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[256px] shrink-0 h-screen sticky top-0 border-r border-slate-900/10 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[272px] max-w-[82vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
