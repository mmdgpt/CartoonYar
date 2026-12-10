import React from 'react';
import {
  Briefcase,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  SlidersHorizontal,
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
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  activePage,
  onSelectPage,
  plannedCount,
  managementCount,
}: SidebarProps) {
  const [commercialOpen, setCommercialOpen] = React.useState(true);
  const [planningOpen, setPlanningOpen] = React.useState(true);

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

      {/* Navigation: "بازرگانی" -> "برنامه ریزی تولید" & "برنامه ریزی" -> "مدیریت برنامه ریزی" */}
      <nav aria-label="منوی اصلی" className="flex-1 overflow-y-auto px-3 py-5 space-y-4">
        {/* دسته‌بندی اول: بازرگانی */}
        <div>
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setCommercialOpen((prev) => !prev)}
              aria-expanded={commercialOpen}
              className="mb-2 flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[14px] font-bold text-slate-800 bg-[#FAFAFA] hover:bg-[#EEF5FF]/70 dark:bg-slate-800/60 dark:text-white dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2.5">
                <Briefcase className="h-[18px] w-[18px] text-[#589BFF] shrink-0" />
                <span>بازرگانی</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#8D9EB5] transition-transform duration-200 ${
                  commercialOpen ? 'rotate-0' : 'rotate-90'
                }`}
              />
            </button>
          ) : (
            <div
              className="mb-2 flex justify-center py-2 text-[#589BFF]"
              title="بازرگانی"
              aria-hidden="true"
            >
              <Briefcase className="h-5 w-5" />
            </div>
          )}

          {(commercialOpen || collapsed) && (
            <ul className={`space-y-1 ${collapsed ? '' : 'pr-2'}`}>
              <li>
                <button
                  type="button"
                  onClick={() => handleSelect('production_planning')}
                  aria-current={activePage === 'production_planning' ? 'page' : undefined}
                  title={collapsed ? 'برنامه ریزی تولید' : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors ${
                    activePage === 'production_planning'
                      ? 'bg-[#EEF5FF] text-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]'
                      : 'text-slate-600 hover:bg-[#FAFAFA] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  } ${collapsed ? 'justify-center px-2' : ''}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CalendarClock className="h-[17px] w-[17px] shrink-0" />
                    {!collapsed && <span className="truncate">برنامه ریزی تولید</span>}
                  </span>
                  {!collapsed && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        activePage === 'production_planning'
                          ? 'text-[#589BFF] dark:text-[#7BB1FF]'
                          : 'text-[#8D9EB5]'
                      }`}
                    >
                      {formatNumberFa(plannedCount)}
                    </span>
                  )}
                </button>
              </li>
            </ul>
          )}
        </div>

        {/* دسته‌بندی دوم: برنامه ریزی */}
        <div>
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setPlanningOpen((prev) => !prev)}
              aria-expanded={planningOpen}
              className="mb-2 flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[14px] font-bold text-slate-800 bg-[#FAFAFA] hover:bg-[#EEF5FF]/70 dark:bg-slate-800/60 dark:text-white dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2.5">
                <ClipboardList className="h-[18px] w-[18px] text-[#589BFF] shrink-0" />
                <span>برنامه ریزی</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#8D9EB5] transition-transform duration-200 ${
                  planningOpen ? 'rotate-0' : 'rotate-90'
                }`}
              />
            </button>
          ) : (
            <div
              className="mb-2 flex justify-center py-2 text-[#589BFF]"
              title="برنامه ریزی"
              aria-hidden="true"
            >
              <ClipboardList className="h-5 w-5" />
            </div>
          )}

          {(planningOpen || collapsed) && (
            <ul className={`space-y-1 ${collapsed ? '' : 'pr-2'}`}>
              <li>
                <button
                  type="button"
                  onClick={() => handleSelect('planning_management')}
                  aria-current={activePage === 'planning_management' ? 'page' : undefined}
                  title={collapsed ? 'مدیریت برنامه ریزی' : undefined}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors ${
                    activePage === 'planning_management'
                      ? 'bg-[#EEF5FF] text-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]'
                      : 'text-slate-600 hover:bg-[#FAFAFA] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  } ${collapsed ? 'justify-center px-2' : ''}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <SlidersHorizontal className="h-[17px] w-[17px] shrink-0" />
                    {!collapsed && <span className="truncate">مدیریت برنامه ریزی</span>}
                  </span>
                  {!collapsed && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        activePage === 'planning_management'
                          ? 'text-[#589BFF] dark:text-[#7BB1FF]'
                          : 'text-[#8D9EB5]'
                      }`}
                    >
                      {formatNumberFa(managementCount)}
                    </span>
                  )}
                </button>
              </li>
            </ul>
          )}
        </div>
      </nav>

      {!collapsed && (
        <div className="border-t border-[#F3F3F3] dark:border-slate-800 px-5 py-3.5 text-[11.5px] text-[#8D9EB5] dark:text-slate-500">
          واحد بازرگانی و برنامه‌ریزی تولید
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
