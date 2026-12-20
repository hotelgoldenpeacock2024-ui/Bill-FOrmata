import React from 'react';
import {
  LayoutDashboard,
  GanttChartSquare,
  CalendarCheck2,
  ReceiptText,
  Menu,
} from 'lucide-react';
import { ActiveView } from './types';

interface MobileBottomNavProps {
  activeView: ActiveView;
  allowedViews: ActiveView[];
  onNavigate: (view: ActiveView) => void;
  onOpenMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  allowedViews,
  onNavigate,
  onOpenMenu,
}) => {
  const allItems: {
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'tape_chart', label: 'Tape Chart', icon: GanttChartSquare },
    { id: 'bookings', label: 'Bookings', icon: CalendarCheck2 },
    { id: 'billing', label: 'Billing', icon: ReceiptText },
  ];
  const items = allItems.filter((item) => allowedViews.includes(item.id));

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 flex items-center justify-around px-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`flex flex-col items-center justify-center flex-1 h-full gap-0.5 text-[10px] font-medium transition-colors whitespace-nowrap ${
              active ? 'text-primary' : 'text-slate-500'
            }`}
          >
            <Icon size={18} strokeWidth={active ? 2.1 : 1.75} />
            <span>{item.label}</span>
          </button>
        );
      })}
      <button
        onClick={onOpenMenu}
        className="flex flex-col items-center justify-center flex-1 h-full gap-0.5 text-[10px] font-medium text-slate-500 whitespace-nowrap"
      >
        <Menu size={18} strokeWidth={1.75} />
        <span>More</span>
      </button>
    </nav>
  );
};
