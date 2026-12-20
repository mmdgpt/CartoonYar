import type { ReactNode } from 'react';
import { LogOut, Menu, Moon, Sun } from 'lucide-react';
import type { ActiveMenuPage, AuthUser } from '../types/productionPlanning';
import { BRAND_LOGO_URL } from '../utils/planningLogic';

interface TopBarProps {
  onToggleSidebar: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activePage: ActiveMenuPage;
  currentUser: AuthUser;
  onLogout: () => void;
  cloudSyncNode?: ReactNode;
}

const PAGE_META: Record<
  ActiveMenuPage,
  { categoryLabel: string; pageLabel: string }
> = {
  member_management: {
    categoryLabel: 'مدیر سامانه',
    pageLabel: 'مدیریت اعضا',
  },
  system_backup: {
    categoryLabel: 'مدیر سامانه',
    pageLabel: 'پشتیبان‌گیری از اطلاعات',
  },
  activity_logs: {
    categoryLabel: 'مدیر سامانه',
    pageLabel: 'گزارش تغییرات و فعالیت‌ها',
  },
  commercial_dashboard: {
    categoryLabel: 'مدیریت بازرگانی',
    pageLabel: 'داشبورد اختصاصی',
  },
  commercial_teams: {
    categoryLabel: 'مدیریت بازرگانی',
    pageLabel: 'تیم‌بندی بازرگانی',
  },
  commercial_commissions: {
    categoryLabel: 'مدیریت بازرگانی',
    pageLabel: 'قوانین و محاسبه پورسانت',
  },
  production_planning: {
    categoryLabel: 'بازرگانی',
    pageLabel: 'برنامه ریزی تولید',
  },
  order_approval: {
    categoryLabel: 'بازرگانی',
    pageLabel: 'تاییدیه سفارش',
  },
  completed_orders: {
    categoryLabel: 'بازرگانی',
    pageLabel: 'سفارشات پایان یافته',
  },
  planning_dashboard: {
    categoryLabel: 'برنامه ریزی',
    pageLabel: 'داشبورد اختصاصی',
  },
  planning_management: {
    categoryLabel: 'برنامه ریزی',
    pageLabel: 'مدیریت برنامه ریزی',
  },
  sheet_management: {
    categoryLabel: 'ورق سازی',
    pageLabel: 'مدیریت ورق سازی',
  },
  carton_management: {
    categoryLabel: 'کارتن سازی',
    pageLabel: 'مدیریت کارتن سازی',
  },
  shipping_management: {
    categoryLabel: 'ارسال',
    pageLabel: 'مدیریت ارسال',
  },
};

export function TopBar({
  onToggleSidebar,
  darkMode,
  onToggleDarkMode,
  activePage,
  currentUser,
  onLogout,
  cloudSyncNode,
}: TopBarProps) {
  const { categoryLabel, pageLabel } = PAGE_META[activePage];

  return (
    <header className="sticky top-0 z-30 flex h-[74px] w-full items-center justify-between gap-4 border-b border-[#F3F3F3] bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#162033]">
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="تغییر نمایش منو"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="مسیر صفحه" className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-[#8D9EB5] whitespace-nowrap">
            {categoryLabel}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <span className="font-bold text-slate-900 dark:text-white truncate">{pageLabel}</span>
        </nav>
      </div>

      <div className="flex items-center shrink-0 divide-x divide-x-reverse divide-[#F0F0F0] dark:divide-slate-800">
        {cloudSyncNode && <div className="pl-2 sm:pl-3">{cloudSyncNode}</div>}

        <div className="px-2 sm:px-3">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
          >
            {darkMode ? <Sun className="h-[19px] w-[19px]" /> : <Moon className="h-[19px] w-[19px]" />}
          </button>
        </div>

        <div className="flex items-center gap-2.5 px-2.5 sm:px-3">
          <div className="hidden sm:block text-left">
            <p className="text-[13px] font-bold text-slate-800 dark:text-slate-100 leading-tight whitespace-nowrap">
              {currentUser.fullName}
            </p>
            <p className="text-[11px] text-[#8D9EB5] whitespace-nowrap">
              {currentUser.role === 'admin' ? 'مدیر سامانه' : currentUser.username}
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#DCEBFF] bg-white p-0.5 dark:border-slate-700">
            <img
              src={BRAND_LOGO_URL}
              alt="کارتن محمد"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        <div className="pr-2 sm:pr-3">
          <button
            type="button"
            onClick={onLogout}
            aria-label="خروج از سامانه"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition-colors dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>
        </div>
      </div>
    </header>
  );
}
