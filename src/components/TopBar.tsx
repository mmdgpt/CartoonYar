import { Menu, Moon, Sun } from 'lucide-react';
import type { ActiveMenuPage } from '../types/productionPlanning';

interface TopBarProps {
  onToggleSidebar: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  activePage: ActiveMenuPage;
}

const PAGE_META: Record<
  ActiveMenuPage,
  { categoryLabel: string; pageLabel: string; initials: string }
> = {
  production_planning: {
    categoryLabel: 'بازرگانی',
    pageLabel: 'برنامه ریزی تولید',
    initials: 'بت',
  },
  planning_management: {
    categoryLabel: 'برنامه ریزی',
    pageLabel: 'مدیریت برنامه ریزی',
    initials: 'مب',
  },
  sheet_management: {
    categoryLabel: 'ورق سازی',
    pageLabel: 'مدیریت ورق سازی',
    initials: 'وس',
  },
  carton_management: {
    categoryLabel: 'کارتن سازی',
    pageLabel: 'مدیریت کارتن سازی',
    initials: 'کس',
  },
  shipping_management: {
    categoryLabel: 'ارسال',
    pageLabel: 'مدیریت ارسال',
    initials: 'ار',
  },
};

export function TopBar({
  onToggleSidebar,
  darkMode,
  onToggleDarkMode,
  activePage,
}: TopBarProps) {
  const { categoryLabel, pageLabel, initials } = PAGE_META[activePage];

  return (
    <header className="sticky top-0 z-30 flex h-[68px] w-full items-center justify-between gap-4 border-b border-[#F3F3F3] bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-[#162033]">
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
        <div className="pl-2 sm:pl-3">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
          >
            {darkMode ? <Sun className="h-[19px] w-[19px]" /> : <Moon className="h-[19px] w-[19px]" />}
          </button>
        </div>

        <div className="flex items-center gap-2.5 pr-2 sm:pr-3">
          <div className="hidden sm:block text-left">
            <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 leading-tight whitespace-nowrap">
              {categoryLabel}
            </p>
            <p className="text-[11px] text-[#8D9EB5] whitespace-nowrap">{pageLabel}</p>
          </div>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF5FF] text-[13px] font-bold text-[#589BFF] dark:bg-[#589BFF]/20 dark:text-[#7BB1FF]"
            aria-hidden="true"
          >
            {initials}
          </div>
        </div>
      </div>
    </header>
  );
}
