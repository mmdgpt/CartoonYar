import React from 'react';
import {
  Briefcase,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Cog,
  Factory,
  Layers,
  PackageCheck,
  SlidersHorizontal,
  Truck,
  X,
} from 'lucide-react';
import type { ActiveMenuPage } from '../types/productionPlanning';
import { formatNumberFa } from '../utils/planningLogic';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activePage: ActiveMenuPage;
  onSelectPage: (page: ActiveMenuPage) => void;
  plannedCount: number;
  managementCount: number;
  sheetCount: number;
  cartonCount: number;
  shippingCount: number;
}

interface SidebarCategory {
  id: string;
  label: string;
  CategoryIcon: React.ComponentType<{ className?: string }>;
  page: ActiveMenuPage;
  itemLabel: string;
  ItemIcon: React.ComponentType<{ className?: string }>;
  count: number;
  accentClass?: string;
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  activePage,
  onSelectPage,
  plannedCount,
  managementCount,
  sheetCount,
  cartonCount,
  shippingCount,
}: SidebarProps) {
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({
    commercial: true,
    planning: true,
    sheet: true,
    carton: true,
    shipping: true,
  });

  const categories: SidebarCategory[] = [
    {
      id: 'commercial',
      label: 'بازرگانی',
      CategoryIcon: Briefcase,
      page: 'production_planning',
      itemLabel: 'برنامه ریزی تولید',
      ItemIcon: CalendarClock,
      count: plannedCount,
    },
    {
      id: 'planning',
      label: 'برنامه ریزی',
      CategoryIcon: ClipboardList,
      page: 'planning_management',
      itemLabel: 'مدیریت برنامه ریزی',
      ItemIcon: SlidersHorizontal,
      count: managementCount,
    },
    {
      id: 'sheet',
      label: 'ورق سازی',
      CategoryIcon: Layers,
      page: 'sheet_management',
      itemLabel: 'مدیریت ورق سازی',
      ItemIcon: ClipboardCheck,
      count: sheetCount,
    },
    {
      id: 'carton',
      label: 'کارتن سازی',
      CategoryIcon: Factory,
      page: 'carton_management',
      itemLabel: 'مدیریت کارتن سازی',
      ItemIcon: Cog,
      count: cartonCount,
    },
    {
      id: 'shipping',
      label: 'ارسال',
      CategoryIcon: Truck,
      page: 'shipping_management',
      itemLabel: 'مدیریت ارسال',
      ItemIcon: PackageCheck,
      count: shippingCount,
    },
  ];

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelect = (page: ActiveMenuPage) => {
    onSelectPage(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#162033] border-l border-[#EEEEEE] dark:border-slate-800">
      {/* Brand Header */}
      <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-[#F3F3F3] dark:border-slate-800 px-5">
        <div className="flex items-center gap-2.5 text-right">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EEF5FF] dark:bg-[#589BFF]/15 text-[#589BFF]">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path
                d="M12 2.75L20.5 7.5V16.5L12 21.25L3.5 16.5V7.5L12 2.75Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M12 12L20.5 7.5M12 12V21.25M12 12L3.5 7.5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M7.75 5.125L16.25 9.875"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </span>
          {!collapsed && (
            <span className="text-[19px] font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              کارتن‌یار
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="بستن منو"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Categories */}
      <nav aria-label="منوی اصلی" className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
        {categories.map((cat) => {
          const isOpen = openGroups[cat.id] ?? true;
          const isActive = activePage === cat.page;
          const CatIcon = cat.CategoryIcon;
          const SubIcon = cat.ItemIcon;

          return (
            <div key={cat.id}>
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(cat.id)}
                  aria-expanded={isOpen}
                  className="mb-1.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-bold text-slate-800 bg-[#FAFAFA] hover:bg-[#EEF5FF]/70 dark:bg-slate-800/60 dark:text-white dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2.5">
                    <CatIcon className="h-[17px] w-[17px] text-[#589BFF] shrink-0" />
                    <span>{cat.label}</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#8D9EB5] transition-transform duration-200 ${
                      isOpen ? 'rotate-0' : 'rotate-90'
                    }`}
                  />
                </button>
              ) : (
                <div
                  className="mb-1 flex justify-center py-1.5 text-[#589BFF]"
                  title={cat.label}
                  aria-hidden="true"
                >
                  <CatIcon className="h-4 w-4" />
                </div>
              )}

              {(isOpen || collapsed) && (
                <ul className={`space-y-1 ${collapsed ? '' : 'pr-2'}`}>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleSelect(cat.page)}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? cat.itemLabel : undefined}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-[#EEF5FF] text-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]'
                          : 'text-slate-600 hover:bg-[#FAFAFA] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                      } ${collapsed ? 'justify-center px-2' : ''}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <SubIcon className="h-[16px] w-[16px] shrink-0" />
                        {!collapsed && <span className="truncate">{cat.itemLabel}</span>}
                      </span>
                      {!collapsed && (
                        <span
                          className={`inline-flex min-w-[22px] items-center justify-center rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                            isActive
                              ? 'bg-[#589BFF] text-white'
                              : cat.count > 0
                                ? 'bg-[#EEF5FF] text-[#1D4ED8] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]'
                                : 'text-[#8D9EB5]'
                          }`}
                        >
                          {formatNumberFa(cat.count)}
                        </span>
                      )}
                    </button>
                  </li>
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="border-t border-[#F3F3F3] dark:border-slate-800 px-5 py-3 text-[11.5px] text-[#8D9EB5] dark:text-slate-500">
          سامانه جامع تولید و ارسال کارتن
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
