import React from 'react';
import {
  ArrowDownUp,
  Check,
  Download,
  History,
  Layers,
  List,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import type {
  ActivityLogActionType,
  ActivityLogEntry,
  ActivityLogSortField,
  SortDirection,
} from '../types/productionPlanning';
import {
  ACTIVITY_ACTION_LIST,
  ACTIVITY_ACTION_META,
  ACTIVITY_CATEGORY_META,
  exportActivityLogsToExcel,
  filterAndSortActivityLogs,
  groupActivityLogsByAction,
  groupActivityLogsByActor,
} from '../utils/activityLogUtils';
import { formatNumberFa } from '../utils/planningLogic';

interface ActivityLogsViewProps {
  logs: ActivityLogEntry[];
}

type DisplayMode = 'table' | 'by_action' | 'by_actor';

const SORT_FIELD_OPTIONS: ReadonlyArray<{
  key: ActivityLogSortField;
  label: string;
  ascLabel: string;
  descLabel: string;
}> = [
  {
    key: 'timestamp',
    label: 'زمان ثبت تغییر',
    ascLabel: 'قدیمی‌ترین به جدیدترین',
    descLabel: 'جدیدترین به قدیمی‌ترین',
  },
  {
    key: 'actor',
    label: 'نام انجام‌دهنده کار',
    ascLabel: 'الفبا (الف تا ی)',
    descLabel: 'الفبا (ی تا الف)',
  },
  {
    key: 'category',
    label: 'دسته‌بندی بخش',
    ascLabel: 'ترتیب بخش‌ها (صعودی)',
    descLabel: 'ترتیب بخش‌ها (نزولی)',
  },
  {
    key: 'actionType',
    label: 'نوع عملیات',
    ascLabel: 'ترتیب عملیات (صعودی)',
    descLabel: 'ترتیب عملیات (نزولی)',
  },
];

function ActivityLogTable({ entries }: { entries: ActivityLogEntry[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] text-right text-xs">
        <thead>
          <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
            <th className="py-2.5 px-2 font-bold whitespace-nowrap">ردیف</th>
            <th className="py-2.5 px-2 font-bold whitespace-nowrap">زمان دقیق</th>
            <th className="py-2.5 px-2 font-bold whitespace-nowrap">انجام‌دهنده کار</th>
            <th className="py-2.5 px-2 font-bold whitespace-nowrap">دسته‌بندی / بخش</th>
            <th className="py-2.5 px-2 font-bold whitespace-nowrap">نوع عملیات</th>
            <th className="py-2.5 px-2 font-bold">شرح تغییر و جزئیات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
          {entries.map((entry, idx) => {
            const catMeta = ACTIVITY_CATEGORY_META[entry.category];
            const actMeta = ACTIVITY_ACTION_META[entry.actionType];
            return (
              <tr
                key={entry.id}
                className="transition-colors hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40"
              >
                <td className="py-3 px-2 align-top whitespace-nowrap tabular-nums text-[#64748B] dark:text-slate-400 font-semibold">
                  {formatNumberFa(idx + 1)}
                </td>

                <td className="py-3 px-2 align-top whitespace-nowrap tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {entry.timestampFa}
                </td>

                <td className="py-3 px-2 align-top whitespace-nowrap">
                  <span className="block font-bold text-slate-900 dark:text-white">
                    {entry.actorName}
                  </span>
                  <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {entry.actorUsername}
                    <span className="mx-1 text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    {entry.actorRole === 'admin' ? 'مدیر سامانه' : 'عضو سامانه'}
                  </span>
                </td>

                <td className="py-3 px-2 align-top whitespace-nowrap">
                  <span className={`block font-bold ${catMeta?.textClass ?? 'text-slate-800 dark:text-slate-200'}`}>
                    {catMeta?.label ?? entry.category}
                  </span>
                  <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {entry.sectionLabel}
                  </span>
                </td>

                <td className="py-3 px-2 align-top whitespace-nowrap">
                  <span className={`font-bold ${actMeta?.textClass ?? 'text-slate-700 dark:text-slate-300'}`}>
                    {actMeta?.label ?? entry.actionType}
                  </span>
                </td>

                <td className="py-3 px-2 align-top">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {entry.actionTitle}
                    </span>
                    {entry.entityLabel && (
                      <span className="text-[11px] font-semibold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
                        ({entry.entityLabel})
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#475569] dark:text-slate-300">
                    {entry.description}
                  </p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityLogsView({ logs }: ActivityLogsViewProps) {
  const [selectedActionTypes, setSelectedActionTypes] = React.useState<ActivityLogActionType[]>([]);
  const [actorFilter, setActorFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [sortBy, setSortBy] = React.useState<ActivityLogSortField>('timestamp');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>('desc');
  const [displayMode, setDisplayMode] = React.useState<DisplayMode>('table');

  const actionCounts = React.useMemo(() => {
    const counts: Record<ActivityLogActionType, number> = {
      create: 0,
      update: 0,
      delete: 0,
      stage_change: 0,
      approve: 0,
      complete: 0,
      backup_restore: 0,
      auth: 0,
    };
    for (const log of logs) {
      counts[log.actionType] = (counts[log.actionType] ?? 0) + 1;
    }
    return counts;
  }, [logs]);

  const uniqueActors = React.useMemo(() => {
    const map = new Map<string, { username: string; fullName: string; count: number }>();
    for (const log of logs) {
      const existing = map.get(log.actorUsername);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(log.actorUsername, {
          username: log.actorUsername,
          fullName: log.actorName,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [logs]);

  const activeActionTypeCount = React.useMemo(
    () => Object.values(actionCounts).filter((count) => count > 0).length,
    [actionCounts]
  );

  const filteredLogs = React.useMemo(
    () =>
      filterAndSortActivityLogs(logs, {
        actionTypes: selectedActionTypes,
        actorUsername: actorFilter,
        searchQuery,
        sortBy,
        sortDirection,
      }),
    [logs, selectedActionTypes, actorFilter, searchQuery, sortBy, sortDirection]
  );

  const groupedByAction = React.useMemo(
    () => groupActivityLogsByAction(filteredLogs),
    [filteredLogs]
  );

  const groupedByActor = React.useMemo(
    () => groupActivityLogsByActor(filteredLogs),
    [filteredLogs]
  );

  const activeSortMeta =
    SORT_FIELD_OPTIONS.find((item) => item.key === sortBy) ?? SORT_FIELD_OPTIONS[0];

  const hasActiveFilters =
    selectedActionTypes.length > 0 || actorFilter !== 'all' || searchQuery.trim().length > 0;

  const handleToggleActionType = (actionType: ActivityLogActionType) => {
    setSelectedActionTypes((prev) =>
      prev.includes(actionType) ? prev.filter((item) => item !== actionType) : [...prev, actionType]
    );
  };

  const handleResetFilters = () => {
    setSelectedActionTypes([]);
    setActorFilter('all');
    setSearchQuery('');
  };

  const latestLog = logs[0] ?? null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ صفحه */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <History className="h-5 w-5 text-[#589BFF]" />
            <span>گزارش تغییرات و فعالیت‌ها</span>
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            ثبت خودکار تمامی تغییرات در کلیه بخش‌های سامانه به همراه نام انجام‌دهنده کار، دسته‌بندی موضوعی و مرتب‌سازی پیشرفته
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportActivityLogsToExcel(filteredLogs)}
          disabled={filteredLogs.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5 text-[#589BFF]" />
          <span>خروجی اکسل گزارش فعلی</span>
        </button>
      </div>

      {/* نوار ۴ کارت KPI خلاصه گزارش تغییرات */}
      <section
        aria-label="خلاصه آماری تغییرات سامانه"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            کل تغییرات ثبت‌شده
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(logs.length)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">رویداد</span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            نمایش فعلی: {formatNumberFa(filteredLogs.length)} مورد
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            کاربران ثبت‌کننده تغییر
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
            {formatNumberFa(uniqueActors.length)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">کاربر</span>
          </p>
          <p className="mt-1.5 truncate text-[11.5px] text-[#64748B] dark:text-slate-400">
            {uniqueActors[0]
              ? `بیشترین فعالیت: ${uniqueActors[0].fullName} (${formatNumberFa(uniqueActors[0].count)})`
              : 'هنوز فعالیتی ثبت نشده است'}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            انواع عملیات ثبت‌شده
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatNumberFa(activeActionTypeCount)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">
              از {formatNumberFa(ACTIVITY_ACTION_LIST.length)} عملیات
            </span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] dark:text-slate-400">
            قابل فیلتر به‌صورت تکی یا ترکیبی
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            آخرین تغییر ثبت‌شده
          </p>
          <p className="mt-1.5 truncate text-sm font-extrabold text-slate-900 dark:text-white">
            {latestLog ? latestLog.actionTitle : '—'}
          </p>
          <p className="mt-1.5 truncate text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            {latestLog ? `${latestLog.actorName} · ${latestLog.timestampFa}` : 'در انتظار ثبت تغییر'}
          </p>
        </div>
      </section>

      {/* پنل دسته‌بندی، فیلتر، جستجو و مرتب‌سازی */}
      <section
        aria-label="دسته‌بندی و مرتب‌سازی گزارش تغییرات"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        {/* ردیف ۱: انتخاب عملیات‌ها (تکی و ترکیبی) */}
        <div className="border-b border-[#F3F3F3] pb-4 dark:border-slate-800">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-[14px] font-bold text-slate-900 dark:text-white">
                فیلتر بر اساس نوع عملیات (انتخاب تکی یا ترکیبی)
              </h2>
              {selectedActionTypes.length > 0 && (
                <span className="text-xs font-semibold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
                  {formatNumberFa(selectedActionTypes.length)} عملیات انتخاب‌شده
                </span>
              )}
            </div>
            <div
              role="group"
              aria-label="حالت نمایش گزارش تغییرات"
              className="inline-flex items-center rounded-lg bg-[#F1F5F9] p-1 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setDisplayMode('table')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  displayMode === 'table'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#162033] dark:text-white'
                    : 'text-[#64748B] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>نمای جدول</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('by_action')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  displayMode === 'by_action'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#162033] dark:text-white'
                    : 'text-[#64748B] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>گروه‌بندی عملیات‌ها</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('by_actor')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  displayMode === 'by_actor'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#162033] dark:text-white'
                    : 'text-[#64748B] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>گروه‌بندی کاربران</span>
              </button>
            </div>
          </div>

          <div
            role="group"
            aria-label="انتخاب نوع عملیات برای فیلتر ترکیبی"
            className="flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              aria-pressed={selectedActionTypes.length === 0}
              onClick={() => setSelectedActionTypes([])}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                selectedActionTypes.length === 0
                  ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                  : 'border-[#E5E7EB] bg-[#FAFAFA] text-slate-700 hover:border-[#589BFF]/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <span>همه نوع عملیات‌ها</span>
              <span className="tabular-nums opacity-75">({formatNumberFa(logs.length)})</span>
            </button>

            {ACTIVITY_ACTION_LIST.map((act) => {
              const isSelected = selectedActionTypes.includes(act.key);
              const count = actionCounts[act.key] ?? 0;
              return (
                <button
                  key={act.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleToggleActionType(act.key)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                    isSelected
                      ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                      : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                      isSelected
                        ? 'border-[#589BFF] bg-[#589BFF] text-white'
                        : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-800'
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                  <span>{act.label}</span>
                  <span className="tabular-nums opacity-75">({formatNumberFa(count)})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ردیف ۲: جستجو، فیلتر کاربر و مرتب‌سازی */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="relative flex items-center lg:col-span-5">
            <Search className="pointer-events-none absolute right-3 h-4 w-4 text-[#8D9EB5]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="جستجو در گزارش تغییرات"
              placeholder="جستجو با نام کاربر، پیش‌فاکتور، کد محصول، شرح تغییر..."
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              aria-label="فیلتر بر اساس انجام‌دهنده کار"
              dir="rtl"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-right text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">همه کاربران ({formatNumberFa(uniqueActors.length)})</option>
              {uniqueActors.map((actor) => (
                <option key={actor.username} value={actor.username}>
                  {`${actor.fullName} (${actor.username}) — ${formatNumberFa(actor.count)}`}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="مرتب‌سازی بر اساس"
              dir="rtl"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ActivityLogSortField)}
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-right text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {SORT_FIELD_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  مرتب‌سازی: {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 lg:col-span-2">
            <button
              type="button"
              onClick={() => setSortDirection((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
              title="تغییر جهت مرتب‌سازی"
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-2.5 text-xs font-bold text-slate-700 hover:border-[#589BFF]/60 hover:text-[#1D4ED8] whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-[#589BFF] shrink-0" />
              <span className="truncate">
                {sortDirection === 'desc' ? activeSortMeta.descLabel : activeSortMeta.ascLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              title="پاک کردن فیلترها"
              aria-label="پاک کردن فیلترها"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* فهرست تغییرات (جدول یا نمای گروه‌بندی‌شده) */}
      <section
        aria-label="فهرست کامل تغییرات سامانه"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              تاریخچه تغییرات سامانه ({formatNumberFa(filteredLogs.length)} رویداد)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              مرتب‌شده بر اساس <strong className="text-slate-800 dark:text-slate-200">{activeSortMeta.label}</strong> ({sortDirection === 'desc' ? activeSortMeta.descLabel : activeSortMeta.ascLabel})
            </p>
          </div>
        </div>

        {logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <History className="mx-auto h-8 w-8 text-[#589BFF]" />
            <p className="mt-2.5 text-sm font-bold text-slate-800 dark:text-slate-200">
              هنوز تغییری در سامانه ثبت نشده است
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              با انجام هرگونه ثبت، ویرایش، حذف، تغییر مرحله تولید، تاییدیه سفارش یا مدیریت اعضا، جزئیات دقیق آن به همراه نام انجام‌دهنده به‌صورت خودکار در این صفحه ثبت می‌شود.
            </p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-6 py-9 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              هیچ تغییری با فیلترها یا عبارت جستجوی فعلی مطابقت ندارد.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>پاک کردن همه فیلترها</span>
            </button>
          </div>
        ) : displayMode === 'table' ? (
          <ActivityLogTable entries={filteredLogs} />
        ) : (
          <div className="space-y-6">
            {(displayMode === 'by_action' ? groupedByAction : groupedByActor).map((group) => (
              <div key={group.key} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2 dark:border-slate-800">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {group.title}
                    </h3>
                    {group.subtitle && (
                      <span className="text-xs text-[#64748B] dark:text-slate-400">
                        {group.subtitle}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
                    {formatNumberFa(group.items.length)} تغییر ثبت‌شده
                  </span>
                </div>
                <ActivityLogTable entries={group.items} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
