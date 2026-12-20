import React from 'react';
import {
  Archive,
  Briefcase,
  Calculator,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Cog,
  DatabaseBackup,
  Factory,
  FileCheck2,
  History,
  Layers,
  LayoutDashboard,
  PackageCheck,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Truck,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import type { ActiveMenuPage, AuthUser } from '../types/productionPlanning';
import { BRAND_LOGO_URL, formatNumberFa, hasPagePermission } from '../utils/planningLogic';

interface SidebarProps {
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activePage: ActiveMenuPage;
  onSelectPage: (page: ActiveMenuPage) => void;
  currentUser: AuthUser;
  unreadCounts: Record<ActiveMenuPage, number>;
}

interface SidebarSubItem {
  page: ActiveMenuPage;
  itemLabel: string;
  ItemIcon: React.ComponentType<{ className?: string }>;
  unreadCount: number;
}

interface SidebarCategory {
  id: string;
  label: string;
  CategoryIcon: React.ComponentType<{ className?: string }>;
  items: SidebarSubItem[];
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  activePage,
  onSelectPage,
  currentUser,
  unreadCounts,
}: SidebarProps) {
  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>({
    admin: true,
    commercial_mgmt: true,
    commercial: true,
    planning: true,
    sheet: true,
    carton: true,
    shipping: true,
  });

  const allCategories: SidebarCategory[] = [
    {
      id: 'admin',
      label: 'مدیر سامانه',
      CategoryIcon: ShieldCheck,
      items: [
        {
          page: 'member_management',
          itemLabel: 'مدیریت اعضا',
          ItemIcon: Users,
          unreadCount: unreadCounts.member_management,
        },
        {
          page: 'system_backup',
          itemLabel: 'پشتیبان‌گیری از اطلاعات',
          ItemIcon: DatabaseBackup,
          unreadCount: unreadCounts.system_backup,
        },
        {
          page: 'activity_logs',
          itemLabel: 'گزارش تغییرات و فعالیت‌ها',
          ItemIcon: History,
          unreadCount: unreadCounts.activity_logs,
        },
      ],
    },
    {
      id: 'commercial_mgmt',
      label: 'مدیریت بازرگانی',
      CategoryIcon: TrendingUp,
      items: [
        {
          page: 'commercial_dashboard',
          itemLabel: 'داشبورد اختصاصی',
          ItemIcon: LayoutDashboard,
          unreadCount: unreadCounts.commercial_dashboard,
        },
        {
          page: 'commercial_teams',
          itemLabel: 'تیم‌بندی بازرگانی',
          ItemIcon: UsersRound,
          unreadCount: unreadCounts.commercial_teams,
        },
        {
          page: 'commercial_commissions',
          itemLabel: 'قوانین و محاسبه پورسانت',
          ItemIcon: Calculator,
          unreadCount: unreadCounts.commercial_commissions,
        },
      ],
    },
    {
      id: 'commercial',
      label: 'بازرگانی',
      CategoryIcon: Briefcase,
      items: [
        {
          page: 'production_planning',
          itemLabel: 'برنامه ریزی تولید',
          ItemIcon: CalendarClock,
          unreadCount: unreadCounts.production_planning,
        },
        {
          page: 'order_approval',
          itemLabel: 'تاییدیه سفارش',
          ItemIcon: FileCheck2,
          unreadCount: unreadCounts.order_approval,
        },
        {
          page: 'completed_orders',
          itemLabel: 'سفارشات پایان یافته',
          ItemIcon: Archive,
          unreadCount: unreadCounts.completed_orders,
        },
      ],
    },
    {
      id: 'planning',
      label: 'برنامه ریزی',
      CategoryIcon: ClipboardList,
      items: [
        {
          page: 'planning_dashboard',
          itemLabel: 'داشبورد اختصاصی',
          ItemIcon: LayoutDashboard,
          unreadCount: unreadCounts.planning_dashboard,
        },
        {
          page: 'planning_management',
          itemLabel: 'مدیریت برنامه ریزی',
          ItemIcon: SlidersHorizontal,
          unreadCount: unreadCounts.planning_management,
        },
      ],
    },
    {
      id: 'sheet',
      label: 'ورق سازی',
      CategoryIcon: Layers,
      items: [
        {
          page: 'sheet_management',
          itemLabel: 'مدیریت ورق سازی',
          ItemIcon: ClipboardCheck,
          unreadCount: unreadCounts.sheet_management,
        },
      ],
    },
    {
      id: 'carton',
      label: 'کارتن سازی',
      CategoryIcon: Factory,
      items: [
        {
          page: 'carton_management',
          itemLabel: 'مدیریت کارتن سازی',
          ItemIcon: Cog,
          unreadCount: unreadCounts.carton_management,
        },
      ],
    },
    {
      id: 'shipping',
      label: 'ارسال',
      CategoryIcon: Truck,
      items: [
        {
          page: 'shipping_management',
          itemLabel: 'مدیریت ارسال',
          ItemIcon: PackageCheck,
          unreadCount: unreadCounts.shipping_management,
        },
      ],
    },
  ];

  const categories = allCategories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => hasPagePermission(currentUser, item.page)),
    }))
    .filter((cat) => cat.items.length > 0);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelect = (page: ActiveMenuPage) => {
    onSelectPage(page);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#162033] border-l border-[#EEEEEE] dark:border-slate-800">
      {/* Brand Header with Attached Logo */}
      <div className="flex h-[74px] shrink-0 items-center justify-between border-b border-[#F3F3F3] dark:border-slate-800 px-4">
        <div className="flex items-center gap-2.5 text-right min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E5E7EB] bg-white p-0.5 shadow-xs dark:border-slate-700">
            <img
              src={BRAND_LOGO_URL}
              alt="لوگو کارتن محمد"
              className="h-full w-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="block text-[17px] font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap leading-tight">
                کارتن محمد
              </span>
              <span className="block text-[10.5px] font-semibold text-[#8D9EB5] whitespace-nowrap">
                سامانه برنامه‌ریزی و تولید
              </span>
            </div>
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
          const CatIcon = cat.CategoryIcon;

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
                  {cat.items.map((item) => {
                    const isActive = activePage === item.page;
                    const SubIcon = item.ItemIcon;
                    return (
                      <li key={item.page}>
                        <button
                          type="button"
                          onClick={() => handleSelect(item.page)}
                          aria-current={isActive ? 'page' : undefined}
                          title={collapsed ? item.itemLabel : undefined}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                            isActive
                              ? 'bg-[#EEF5FF] text-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]'
                              : 'text-slate-600 hover:bg-[#FAFAFA] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                          } ${collapsed ? 'justify-center px-2' : ''}`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <SubIcon className="h-[16px] w-[16px] shrink-0" />
                            {!collapsed && <span className="truncate">{item.itemLabel}</span>}
                          </span>
                          {!collapsed && item.unreadCount > 0 && (
                            <span
                              aria-label={`${formatNumberFa(item.unreadCount)} مورد جدید دیده‌نشده`}
                              className="inline-flex min-w-[22px] items-center justify-center rounded-md bg-[#EEF5FF] px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-[#1D4ED8] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                            >
                              {formatNumberFa(item.unreadCount)}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="border-t border-[#F3F3F3] dark:border-slate-800 px-5 py-3 text-[11.5px] text-[#8D9EB5] dark:text-slate-500">
          کارتن محمد — واحد طراحی و تولید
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
