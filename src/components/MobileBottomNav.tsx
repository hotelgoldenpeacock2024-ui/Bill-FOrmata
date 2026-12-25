import React from 'react';
import {
  LayoutDashboard,
  GanttChartSquare,
  LayoutGrid,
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
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'tape_chart', label: 'Tape Chart', icon: GanttChartSquare },
    { id: 'grid_download', label: 'Grid & List', icon: LayoutGrid },
    { id: 'billing', label: 'Billing', icon: ReceiptText },
  ];
  const items = allItems.filter((item) => allowedViews.includes(item.id));

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[60px] pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 flex items-center justify-around px-1 shadow-[0_-2px_12px_rgba(15,23,42,0.06)]"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`relative flex flex-col items-center justify-center flex-1 min-h-[56px] gap-1 text-[11px] font-semibold transition-colors active:scale-95 touch-manipulation whitespace-nowrap ${
              active ? 'text-primary' : 'text-slate-500'
            }`}
          >
            {active && (
              <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-primary" />
            )}
            <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
            <span>{item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenMenu}
        className="flex flex-col items-center justify-center flex-1 min-h-[56px] gap-1 text-[11px] font-semibold text-slate-500 active:scale-95 touch-manipulation whitespace-nowrap"
      >
        <Menu size={20} strokeWidth={1.8} />
        <span>More</span>
      </button>
    </nav>
  );
};
