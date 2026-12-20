import React from 'react';
import {
  ArrowLeft,
  Calculator,
  Download,
  LayoutDashboard,
  RotateCcw,
  TrendingUp,
  UsersRound,
} from 'lucide-react';
import type {
  CommercialTeam,
  CommissionRuleConfig,
} from '../types/productionPlanning';
import type {
  UnifiedCommercialOrder,
} from '../utils/commercialManagementUtils';
import {
  COMMISSION_BASE_OPTIONS,
  COMMISSION_ELIGIBLE_OPTIONS,
  computeCommercialAnalytics,
  exportCommercialCommissionExcel,
  formatCommercialPeriodLabel,
  formatJalaliMonthLabel,
  formatTomanFa,
  matchesCommercialDateFilter,
} from '../utils/commercialManagementUtils';
import { formatNumberFa } from '../utils/planningLogic';
import { JalaliDatePicker } from './JalaliDatePicker';

interface CommercialManagementDashboardViewProps {
  unifiedOrders: UnifiedCommercialOrder[];
  teams: CommercialTeam[];
  rule: CommissionRuleConfig;
  canAccessTeams: boolean;
  canAccessCommissions: boolean;
  onNavigateToTeams: () => void;
  onNavigateToCommissions: () => void;
}

export function CommercialManagementDashboardView({
  unifiedOrders,
  teams,
  rule,
  canAccessTeams,
  canAccessCommissions,
  onNavigateToTeams,
  onNavigateToCommissions,
}: CommercialManagementDashboardViewProps) {
  const [monthFilter, setMonthFilter] = React.useState<string>('all');
  const [teamFilter, setTeamFilter] = React.useState<string>('all');
  const [dateFrom, setDateFrom] = React.useState<string>('');
  const [dateTo, setDateTo] = React.useState<string>('');
  const [hoveredStageKey, setHoveredStageKey] = React.useState<string | null>(null);

  const hasCustomDateRange = dateFrom.trim() !== '' || dateTo.trim() !== '';

  const analytics = React.useMemo(
    () =>
      computeCommercialAnalytics({
        unifiedOrders,
        teams,
        rule,
        monthFilter,
        teamFilter,
        dateFrom,
        dateTo,
      }),
    [unifiedOrders, teams, rule, monthFilter, teamFilter, dateFrom, dateTo]
  );

  const periodFilteredOrders = React.useMemo(() => {
    return unifiedOrders.filter((ord) => {
      if (!matchesCommercialDateFilter(ord, { monthFilter, dateFrom, dateTo })) return false;
      if (teamFilter !== 'all' && ord.teamId !== teamFilter) return false;
      return true;
    });
  }, [unifiedOrders, monthFilter, teamFilter, dateFrom, dateTo]);

  const baseMeta =
    COMMISSION_BASE_OPTIONS.find((item) => item.key === rule.calculationBase) ??
    COMMISSION_BASE_OPTIONS[0];
  const eligibleMeta =
    COMMISSION_ELIGIBLE_OPTIONS.find((item) => item.key === rule.eligibleOrders) ??
    COMMISSION_ELIGIBLE_OPTIONS[0];

  const maxTeamCommission = React.useMemo(
    () =>
      Math.max(
        1,
        ...analytics.teamSummaries.map((t) => Math.max(t.teamTotalCommissionToman, t.totalAmountToman > 0 ? 1 : 0))
      ),
    [analytics.teamSummaries]
  );

  const maxTeamArea = React.useMemo(
    () => Math.max(1, ...analytics.teamSummaries.map((t) => t.totalAreaM2)),
    [analytics.teamSummaries]
  );

  const funnelStages = [
    {
      key: 'queued',
      label: 'ثبت‌شده در بازرگانی',
      count: analytics.queuedCount,
      color: '#94A3B8',
      swatchClass: 'bg-slate-400 dark:bg-slate-500',
    },
    {
      key: 'in_production',
      label: 'در حال تولید / تاییدیه',
      count: analytics.inProductionCount,
      color: '#F59E0B',
      swatchClass: 'bg-amber-500 dark:bg-amber-400',
    },
    {
      key: 'shipping',
      label: 'تاییدشده / در مرحله ارسال',
      count: analytics.approvedOrLaterCount,
      color: '#589BFF',
      swatchClass: 'bg-[#589BFF]',
    },
    {
      key: 'completed',
      label: 'تحویل و پایان‌یافته',
      count: analytics.completedOrdersCount,
      color: '#10B981',
      swatchClass: 'bg-emerald-500 dark:bg-emerald-400',
    },
  ];

  const donutRadius = 62;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = React.useMemo(() => {
    if (analytics.totalOrdersCount <= 0) return [];
    let offsetRatio = 0;
    return funnelStages
      .filter((s) => s.count > 0)
      .map((stage) => {
        const ratio = stage.count / analytics.totalOrdersCount;
        const dashLength = ratio * donutCircumference;
        const dashOffset = -offsetRatio * donutCircumference;
        offsetRatio += ratio;
        return {
          ...stage,
          pct: Math.round(ratio * 100),
          dashLength,
          dashOffset,
        };
      });
  }, [
    analytics.totalOrdersCount,
    analytics.queuedCount,
    analytics.inProductionCount,
    analytics.approvedOrLaterCount,
    analytics.completedOrdersCount,
    donutCircumference,
  ]);

  const activeHoveredStage = hoveredStageKey
    ? funnelStages.find((s) => s.key === hoveredStageKey) ?? null
    : null;

  const hasActiveFilters = monthFilter !== 'all' || teamFilter !== 'all' || hasCustomDateRange;
  const periodLabel = formatCommercialPeriodLabel({ monthFilter, dateFrom, dateTo });

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <LayoutDashboard className="h-5 w-5 text-[#589BFF]" />
            <span>داشبورد اختصاصی مدیریت بازرگانی</span>
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            پایش لحظه‌ای عملکرد تیم‌های بازرگانی، حجم فروش، متراژ، وضعیت سفارش‌ها و جمع پورسانت‌ها بر اساس{' '}
            <strong className="text-slate-800 dark:text-slate-200">{baseMeta.label}</strong>
            {' · '}
            {eligibleMeta.label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAccessTeams && (
            <button
              type="button"
              onClick={onNavigateToTeams}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#589BFF]/60 hover:text-[#1D4ED8] whitespace-nowrap dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200"
            >
              <UsersRound className="h-3.5 w-3.5 text-[#589BFF]" />
              <span>تیم‌بندی بازرگانی</span>
            </button>
          )}
          {canAccessCommissions && (
            <button
              type="button"
              onClick={onNavigateToCommissions}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#589BFF]/60 hover:text-[#1D4ED8] whitespace-nowrap dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200"
            >
              <Calculator className="h-3.5 w-3.5 text-[#589BFF]" />
              <span>تنظیم پورسانت</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              exportCommercialCommissionExcel({
                analytics,
                orders: periodFilteredOrders,
                rule,
                periodLabel,
              })
            }
            disabled={periodFilteredOrders.length === 0 && analytics.teamSummaries.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#589BFF] px-3.5 text-xs font-bold text-white hover:bg-[#4288F5] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>خروجی اکسل گزارش</span>
          </button>
        </div>
      </div>

      {/* نوار فیلتر دوره، بازه تاریخی و تیم */}
      <section
        aria-label="فیلترهای داشبورد مدیریت بازرگانی"
        className="space-y-3 rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <JalaliDatePicker
              id="comm-dash-date-from"
              label="از تاریخ (تقویم شمسی)"
              value={dateFrom}
              onChange={(val) => {
                setDateFrom(val);
                if (val.trim()) setMonthFilter('all');
              }}
              required={false}
              placeholder="۱۴۰۵/۰۸/۰۱"
            />

            <JalaliDatePicker
              id="comm-dash-date-to"
              label="تا تاریخ (تقویم شمسی)"
              value={dateTo}
              onChange={(val) => {
                setDateTo(val);
                if (val.trim()) setMonthFilter('all');
              }}
              required={false}
              placeholder="۱۴۰۵/۰۹/۳۰"
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="comm-dash-month"
                className="text-[12.5px] font-semibold text-slate-700 whitespace-nowrap dark:text-slate-200"
              >
                انتخاب سریع ماه
              </label>
              <select
                id="comm-dash-month"
                value={hasCustomDateRange ? 'all' : monthFilter}
                disabled={hasCustomDateRange}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  setDateFrom('');
                  setDateTo('');
                }}
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">همه ماه‌ها و دوره‌ها</option>
                {analytics.availableMonthKeys.map((key) => (
                  <option key={key} value={key}>
                    {formatJalaliMonthLabel(key)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="comm-dash-team"
                className="text-[12.5px] font-semibold text-slate-700 whitespace-nowrap dark:text-slate-200"
              >
                تیم بازرگانی
              </label>
              <select
                id="comm-dash-team"
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">همه تیم‌ها ({formatNumberFa(teams.length)})</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setMonthFilter('all');
                setTeamFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-[#E5E7EB] px-3 text-xs font-bold text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>بازنشانی</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F3F3] pt-2.5 text-xs text-[#64748B] tabular-nums dark:border-slate-800 dark:text-slate-400">
          <span>
            بازه محاسبه: <strong className="text-slate-800 dark:text-slate-200">{periodLabel}</strong>
          </span>
          <span>
            تیم‌های فعال: {formatNumberFa(teams.filter((t) => t.isActive).length)}
            {' · '}
            سفارش‌های منتسب به تیم: {formatNumberFa(analytics.assignedOrdersCount)}
            {' · '}
            بدون تیم: {formatNumberFa(analytics.unassignedOrdersCount)}
          </span>
        </div>
      </section>

      {/* ۴ کارت شاخص کلیدی (KPI) */}
      <section
        aria-label="شاخص‌های کلیدی فروش و پورسانت"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            ارزش کل سفارش‌های ثبت‌شده
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(Math.round(analytics.totalAmountToman))}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">تومان</span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            واجد پورسانت: {formatTomanFa(analytics.eligibleAmountToman)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            مجموع پورسانت محاسبه‌شده
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
            {formatNumberFa(Math.round(analytics.totalCommissionToman))}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">تومان</span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            روش: {rule.mode === 'flat' ? 'نرخ ثابت' : 'پله‌ای'}
            {' · '}
            {formatNumberFa(analytics.eligibleOrdersCount)} سفارش واجد شرایط
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            حجم و متراژ کل فروش
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatNumberFa(Math.round(analytics.totalAreaM2))}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">مترمربع</span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            کل تیراژ: {formatNumberFa(Math.round(analytics.totalQuantity))} عدد کارتن
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            تعداد سفارش‌های دوره
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(analytics.totalOrdersCount)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">سفارش</span>
          </p>
          <p className="mt-1.5 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            تحویل‌شده: {formatNumberFa(analytics.completedOrdersCount)}
            {' · '}
            در جریان: {formatNumberFa(analytics.totalOrdersCount - analytics.completedOrdersCount)}
          </p>
        </div>
      </section>

      {/* مقایسه تیم‌ها + قیف وضعیت سفارش‌ها */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
        <section
          aria-label="مقایسه عملکرد تیم‌های بازرگانی"
          className="flex flex-col rounded-xl border border-[#EEEEEE] bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#162033]"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                <TrendingUp className="h-4 w-4 text-[#589BFF]" />
                <span>عملکرد و پورسانت تیم‌های بازرگانی</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                مقایسه فروش، متراژ، نرخ پورسانت اعمال‌شده و سهم نهایی هر تیم در بازه انتخابی
              </p>
            </div>
            {canAccessCommissions && analytics.unassignedOrdersCount > 0 && (
              <button
                type="button"
                onClick={onNavigateToCommissions}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11.5px] font-bold text-amber-800 hover:bg-amber-100 whitespace-nowrap dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
              >
                <span>{formatNumberFa(analytics.unassignedOrdersCount)} سفارش بدون تیم</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {analytics.teamSummaries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <UsersRound className="h-8 w-8 text-[#589BFF]" />
              <p className="mt-2.5 text-sm font-bold text-slate-800 dark:text-slate-200">
                هنوز تیم بازرگانی تعریف نشده است
              </p>
              <p className="mt-1 max-w-md text-xs text-[#64748B] dark:text-slate-400">
                برای محاسبه خودکار پورسانت و مشاهده نمودار مقایسه تیم‌ها، ابتدا تیم‌های بازرگانی و اعضای آن‌ها را تعریف کنید.
              </p>
              {canAccessTeams && (
                <button
                  type="button"
                  onClick={onNavigateToTeams}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white hover:bg-[#4288F5]"
                >
                  <UsersRound className="h-3.5 w-3.5" />
                  <span>ساخت اولین تیم بازرگانی</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-right text-xs">
                <thead>
                  <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 px-2 font-bold">تیم بازرگانی</th>
                    <th className="py-2.5 px-2 font-bold">سرپرست</th>
                    <th className="py-2.5 px-2 font-bold text-center">سفارش (واجد / کل)</th>
                    <th className="py-2.5 px-2 font-bold">متراژ (مترمربع)</th>
                    <th className="py-2.5 px-2 font-bold">نرخ اعمال‌شده</th>
                    <th className="py-2.5 px-2 font-bold">پورسانت کل تیم</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                  {analytics.teamSummaries.map((team) => {
                    const widthPct =
                      team.teamTotalCommissionToman > 0
                        ? Math.max(6, Math.round((team.teamTotalCommissionToman / maxTeamCommission) * 100))
                        : Math.round((team.totalAreaM2 / maxTeamArea) * 35);
                    return (
                      <tr
                        key={team.teamId}
                        className="hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-2 min-w-[160px]">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {team.teamName}
                          </div>
                          <div className="text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                            {formatNumberFa(team.memberCount)} عضو
                            {' · '}
                            {team.isActive ? 'فعال' : 'غیرفعال'}
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-[#589BFF]"
                              style={{ width: `${Math.min(100, widthPct)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-300">
                          {team.leadName}
                        </td>
                        <td className="py-3 px-2 text-center whitespace-nowrap tabular-nums font-bold text-slate-800 dark:text-slate-200">
                          {formatNumberFa(team.eligibleOrdersCount)} / {formatNumberFa(team.totalOrdersCount)}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                          {formatNumberFa(Math.round(team.totalAreaM2))}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {rule.calculationBase === 'amount'
                            ? `${formatNumberFa(team.appliedRate, 2)}٪`
                            : `${formatNumberFa(team.appliedRate)} تومان`}
                        </td>
                        <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                          <span className="block font-extrabold text-[#1D4ED8] dark:text-[#93C5FD]">
                            {formatTomanFa(team.teamTotalCommissionToman)}
                          </span>
                          {team.leadBonusToman > 0 && (
                            <span className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                              شامل {formatTomanFa(team.leadBonusToman)} پاداش سرپرست
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* نمودار دایره‌ای توزیع مراحل سفارش‌ها */}
        <section
          aria-label="نمودار دایره‌ای وضعیت سفارش‌های بازرگانی"
          className="flex flex-col rounded-xl border border-[#EEEEEE] bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#162033]"
        >
          <div className="mb-4 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              توزیع مراحل سفارش‌ها
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              نمودار دایره‌ای وضعیت سفارش‌ها در دوره {periodLabel}
            </p>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            <div className="relative h-[176px] w-[176px] shrink-0">
              <svg
                viewBox="0 0 160 160"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="نمودار دایره‌ای توزیع مراحل سفارش‌ها"
              >
                <circle
                  cx="80"
                  cy="80"
                  r={donutRadius}
                  fill="none"
                  className="stroke-slate-100 dark:stroke-slate-800"
                  strokeWidth="22"
                />
                {donutSegments.map((seg) => {
                  const isHighlighted = hoveredStageKey === seg.key;
                  const isDimmed = hoveredStageKey !== null && !isHighlighted;
                  return (
                    <circle
                      key={seg.key}
                      cx="80"
                      cy="80"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isHighlighted ? 26 : 22}
                      strokeDasharray={`${seg.dashLength} ${donutCircumference}`}
                      strokeDashoffset={seg.dashOffset}
                      className="cursor-pointer transition-all duration-200"
                      style={{ opacity: isDimmed ? 0.35 : 1 }}
                      onMouseEnter={() => setHoveredStageKey(seg.key)}
                      onMouseLeave={() => setHoveredStageKey(null)}
                      onFocus={() => setHoveredStageKey(seg.key)}
                      onBlur={() => setHoveredStageKey(null)}
                      tabIndex={0}
                      aria-label={`${seg.label}: ${formatNumberFa(seg.count)} سفارش (${formatNumberFa(seg.pct)}٪)`}
                    />
                  );
                })}
              </svg>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                {activeHoveredStage ? (
                  <>
                    <span className="text-[22px] font-extrabold leading-tight tabular-nums text-slate-900 dark:text-white">
                      {formatNumberFa(activeHoveredStage.count)}
                    </span>
                    <span className="mt-0.5 text-[10.5px] font-semibold leading-tight text-[#64748B] dark:text-slate-400">
                      {activeHoveredStage.label}
                    </span>
                    <span className="mt-0.5 text-[11px] font-bold tabular-nums text-[#1D4ED8] dark:text-[#93C5FD]">
                      {analytics.totalOrdersCount > 0
                        ? `${formatNumberFa(Math.round((activeHoveredStage.count / analytics.totalOrdersCount) * 100))}٪`
                        : '۰٪'}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[24px] font-extrabold leading-tight tabular-nums text-slate-900 dark:text-white">
                      {formatNumberFa(analytics.totalOrdersCount)}
                    </span>
                    <span className="mt-0.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      {analytics.totalOrdersCount > 0 ? 'کل سفارش‌ها' : 'بدون سفارش'}
                    </span>
                  </>
                )}
              </div>
            </div>

            <ul className="w-full space-y-2 text-xs">
              {funnelStages.map((stage) => {
                const pct =
                  analytics.totalOrdersCount > 0
                    ? Math.round((stage.count / analytics.totalOrdersCount) * 100)
                    : 0;
                const isActive = hoveredStageKey === stage.key;
                return (
                  <li key={stage.key}>
                    <button
                      type="button"
                      onMouseEnter={() => setHoveredStageKey(stage.key)}
                      onMouseLeave={() => setHoveredStageKey(null)}
                      onFocus={() => setHoveredStageKey(stage.key)}
                      onBlur={() => setHoveredStageKey(null)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-right transition-colors ${
                        isActive
                          ? 'bg-[#EEF5FF] dark:bg-[#589BFF]/15'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${stage.swatchClass}`}
                          aria-hidden="true"
                        />
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                          {stage.label}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[#64748B] dark:text-slate-400">
                        <strong className="text-slate-900 dark:text-white">
                          {formatNumberFa(stage.count)}
                        </strong>{' '}
                        ({formatNumberFa(pct)}٪)
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>

      {/* جدول رتبه‌بندی اعضا و کارشناسان */}
      <section
        aria-label="رتبه‌بندی اعضای تیم‌های بازرگانی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              رتبه‌بندی کارشناسان و سهم پورسانت اعضا ({formatNumberFa(analytics.memberLeaderboard.length)} نفر)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              محاسبه‌شده طبق استراتژی تقسیم فعلی و سفارش‌های واجد شرایط دوره
            </p>
          </div>
        </div>

        {analytics.memberLeaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-6 py-8 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            پس از افزودن اعضا به تیم‌های بازرگانی و ثبت سفارش، جدول سهم پورسانت و رتبه‌بندی هر فرد در اینجا نمایش داده می‌شود.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-2 font-bold">رتبه</th>
                  <th className="py-2.5 px-2 font-bold">نام کارشناس / عضو</th>
                  <th className="py-2.5 px-2 font-bold">تیم / نقش</th>
                  <th className="py-2.5 px-2 font-bold text-center">سفارش مستقیم</th>
                  <th className="py-2.5 px-2 font-bold">فروش مستقیم</th>
                  <th className="py-2.5 px-2 font-bold text-center">سهم موثر</th>
                  <th className="py-2.5 px-2 font-bold">پورسانت پایه</th>
                  <th className="py-2.5 px-2 font-bold">پاداش سرپرست</th>
                  <th className="py-2.5 px-2 font-bold">جمع دریافتی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {analytics.memberLeaderboard.map((member, idx) => {
                  const isMultiTeam = member.teamBreakdown.length > 1;
                  return (
                    <tr
                      key={member.memberId}
                      className="hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums font-bold text-[#64748B] dark:text-slate-400">
                        {formatNumberFa(idx + 1)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {member.fullName}
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {member.username && (
                            <span className="font-mono">{member.username}</span>
                          )}
                          {member.username && isMultiTeam && ' · '}
                          {isMultiTeam && `تجمیع ${formatNumberFa(member.teamCount)} تیم`}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {isMultiTeam ? (
                          <div className="space-y-0.5">
                            {member.teamBreakdown.map((b) => (
                              <div key={`${member.memberId}-${b.teamId}`} className="text-[11.5px]">
                                {b.teamName}
                                <span className="mx-1 text-slate-300 dark:text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className={b.role === 'lead' ? 'font-bold text-[#1D4ED8] dark:text-[#93C5FD]' : ''}>
                                  {b.role === 'lead' ? 'سرپرست' : 'عضو'}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <>
                            {member.teamName}
                            <span className="mx-1 text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className={member.role === 'lead' ? 'font-bold text-[#1D4ED8] dark:text-[#93C5FD]' : ''}>
                              {member.role === 'lead' ? 'سرپرست' : 'عضو'}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {formatNumberFa(member.directOrdersCount)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                        {formatTomanFa(member.directSalesToman)}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {isMultiTeam ? (
                          <div className="space-y-0.5">
                            {member.teamBreakdown.map((b) => (
                              <div key={`${member.memberId}-${b.teamId}-share`} className="text-[11.5px]">
                                {formatNumberFa(b.effectiveSharePercent, 1)}٪
                              </div>
                            ))}
                          </div>
                        ) : (
                          `${formatNumberFa(member.effectiveSharePercent, 1)}٪`
                        )}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                        {formatTomanFa(member.baseCommissionToman)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-emerald-700 dark:text-emerald-400">
                        {member.leadBonusToman > 0 ? formatTomanFa(member.leadBonusToman) : '—'}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums font-extrabold text-[#1D4ED8] dark:text-[#93C5FD]">
                        {formatTomanFa(member.totalCommissionToman)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
