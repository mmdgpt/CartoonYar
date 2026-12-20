import React from 'react';
import {
  AlertCircle,
  Calculator,
  Download,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CommercialTeam,
  CommissionBaseMetric,
  CommissionBracketMode,
  CommissionCalculationMode,
  CommissionEligibleOrders,
  CommissionRuleConfig,
  CommissionSplitStrategy,
  CommissionTier,
  OrderCommercialMeta,
} from '../types/productionPlanning';
import {
  COMMISSION_BASE_OPTIONS,
  COMMISSION_BRACKET_OPTIONS,
  COMMISSION_ELIGIBLE_OPTIONS,
  COMMISSION_MODE_OPTIONS,
  COMMISSION_SPLIT_OPTIONS,
  type UnifiedCommercialOrder,
  computeCommercialAnalytics,
  exportCommercialCommissionExcel,
  formatCommercialPeriodLabel,
  formatJalaliMonthLabel,
  formatTomanFa,
  matchesCommercialDateFilter,
  validateCommissionRule,
} from '../utils/commercialManagementUtils';
import { formatNumberFa } from '../utils/planningLogic';
import { JalaliDatePicker } from './JalaliDatePicker';

interface CommercialCommissionsViewProps {
  unifiedOrders: UnifiedCommercialOrder[];
  teams: CommercialTeam[];
  rule: CommissionRuleConfig;
  onSaveRule: (nextRule: CommissionRuleConfig) => void;
  onSaveOrderMeta: (
    orderId: string,
    meta: Omit<OrderCommercialMeta, 'orderId' | 'updatedAt'>
  ) => void;
}

export function CommercialCommissionsView({
  unifiedOrders,
  teams,
  rule,
  onSaveRule,
  onSaveOrderMeta,
}: CommercialCommissionsViewProps) {
  const [draftRule, setDraftRule] = React.useState<CommissionRuleConfig>(() => ({
    ...rule,
    tiers: rule.tiers.map((t) => ({ ...t })),
  }));
  const [ruleErrors, setRuleErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    setDraftRule({
      ...rule,
      tiers: rule.tiers.map((t) => ({ ...t })),
    });
  }, [rule]);

  const [monthFilter, setMonthFilter] = React.useState<string>('all');
  const [dateFrom, setDateFrom] = React.useState<string>('');
  const [dateTo, setDateTo] = React.useState<string>('');
  const [assignmentFilter, setAssignmentFilter] = React.useState<'all' | 'assigned' | 'unassigned'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const hasCustomDateRange = dateFrom.trim() !== '' || dateTo.trim() !== '';

  // Draft values per order row for smooth editing without noisy log spam on every keystroke
  const [editingOrderId, setEditingOrderId] = React.useState<string | null>(null);
  const [rowTeamId, setRowTeamId] = React.useState('');
  const [rowRepMemberId, setRowRepMemberId] = React.useState('');
  const [rowAmount, setRowAmount] = React.useState('');
  const [rowNotes, setRowNotes] = React.useState('');

  const analytics = React.useMemo(
    () =>
      computeCommercialAnalytics({
        unifiedOrders,
        teams,
        rule,
        monthFilter,
        dateFrom,
        dateTo,
      }),
    [unifiedOrders, teams, rule, monthFilter, dateFrom, dateTo]
  );

  const filteredOrders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedOrders.filter((ord) => {
      if (!matchesCommercialDateFilter(ord, { monthFilter, dateFrom, dateTo })) return false;
      if (assignmentFilter === 'assigned' && !ord.teamId) return false;
      if (assignmentFilter === 'unassigned' && ord.teamId) return false;
      if (q) {
        const hay = `${ord.proformaNumber} ${ord.productCode} ${ord.customerName} ${ord.cartonName} ${ord.teamName} ${ord.repName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [unifiedOrders, monthFilter, dateFrom, dateTo, assignmentFilter, searchQuery]);

  const activeBaseMeta =
    COMMISSION_BASE_OPTIONS.find((item) => item.key === draftRule.calculationBase) ??
    COMMISSION_BASE_OPTIONS[0];

  const handleAddTier = () => {
    const maxMin = draftRule.tiers.reduce((m, t) => Math.max(m, t.minValue), 0);
    const step =
      draftRule.calculationBase === 'amount'
        ? 500_000_000
        : draftRule.calculationBase === 'area_m2'
          ? 2000
          : 5000;
    const nextTier: CommissionTier = {
      id: `tier-${Date.now()}`,
      minValue: draftRule.tiers.length === 0 ? 0 : maxMin + step,
      rate: draftRule.calculationBase === 'amount' ? 2 : 1000,
    };
    setDraftRule((prev) => ({ ...prev, tiers: [...prev.tiers, nextTier] }));
    setRuleErrors([]);
  };

  const handleUpdateTier = (tierId: string, field: 'minValue' | 'rate', raw: string) => {
    const num = Number(raw);
    setDraftRule((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) =>
        t.id === tierId ? { ...t, [field]: Number.isFinite(num) ? num : 0 } : t
      ),
    }));
    setRuleErrors([]);
  };

  const handleRemoveTier = (tierId: string) => {
    setDraftRule((prev) => ({
      ...prev,
      tiers: prev.tiers.filter((t) => t.id !== tierId),
    }));
    setRuleErrors([]);
  };

  const handleSubmitRule = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCommissionRule(draftRule);
    if (errors.length > 0) {
      setRuleErrors(errors);
      return;
    }
    onSaveRule({
      ...draftRule,
      tiers: [...draftRule.tiers].sort((a, b) => a.minValue - b.minValue),
    });
  };

  const startEditOrderRow = (order: UnifiedCommercialOrder) => {
    setEditingOrderId(order.orderId);
    setRowTeamId(order.teamId);
    setRowRepMemberId(order.repMemberId);
    setRowAmount(order.amountToman > 0 ? String(Math.round(order.amountToman)) : '');
    setRowNotes(order.notes);
  };

  const saveEditOrderRow = (order: UnifiedCommercialOrder) => {
    const selectedTeam = teams.find((t) => t.id === rowTeamId);
    const selectedRep = selectedTeam?.members.find((m) => m.id === rowRepMemberId);
    const parsedAmount = Number(rowAmount.replace(/[,٬\s]/g, ''));
    onSaveOrderMeta(order.orderId, {
      teamId: rowTeamId,
      repMemberId: selectedRep?.id,
      repName: selectedRep?.fullName,
      orderAmountToman: Number.isFinite(parsedAmount) && parsedAmount > 0 ? Math.round(parsedAmount) : 0,
      notes: rowNotes.trim() || undefined,
    });
    setEditingOrderId(null);
  };

  const activeRowTeam = teams.find((t) => t.id === rowTeamId);
  const periodLabel = formatCommercialPeriodLabel({ monthFilter, dateFrom, dateTo });

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Calculator className="h-5 w-5 text-[#589BFF]" />
            <span>قوانین و محاسبه پورسانت</span>
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            تعیین مبنا و پله‌های پورسانت، انتساب سفارش‌ها به تیم و کارشناس، ثبت مبلغ سفارش و دریافت خروجی اکسل
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            exportCommercialCommissionExcel({
              analytics,
              orders: filteredOrders,
              rule,
              periodLabel,
            })
          }
          disabled={filteredOrders.length === 0 && analytics.teamSummaries.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#589BFF] px-3.5 text-xs font-bold text-white hover:bg-[#4288F5] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>خروجی اکسل پورسانت ({periodLabel})</span>
        </button>
      </div>

      {/* بخش ۱: تنظیمات فرمول پورسانت */}
      <form
        onSubmit={handleSubmitRule}
        noValidate
        aria-label="فرم تنظیم قوانین پورسانت"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              ۱. تنظیم فرمول و قوانین محاسبه پورسانت
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              آخرین ذخیره: {rule.updatedAt}
            </p>
          </div>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white hover:bg-[#4288F5]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>ذخیره قوانین پورسانت</span>
          </button>
        </div>

        {ruleErrors.length > 0 && (
          <div
            role="alert"
            className="mb-4 space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {ruleErrors.map((err, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rule-base" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              مبنای محاسبه
            </label>
            <select
              id="rule-base"
              value={draftRule.calculationBase}
              onChange={(e) => {
                setDraftRule((prev) => ({
                  ...prev,
                  calculationBase: e.target.value as CommissionBaseMetric,
                }));
                setRuleErrors([]);
              }}
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {COMMISSION_BASE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="rule-mode" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              روش محاسبه
            </label>
            <select
              id="rule-mode"
              value={draftRule.mode}
              onChange={(e) => {
                setDraftRule((prev) => ({
                  ...prev,
                  mode: e.target.value as CommissionCalculationMode,
                }));
                setRuleErrors([]);
              }}
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {COMMISSION_MODE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="rule-eligible" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              سفارش‌های مشمول پورسانت
            </label>
            <select
              id="rule-eligible"
              value={draftRule.eligibleOrders}
              onChange={(e) =>
                setDraftRule((prev) => ({
                  ...prev,
                  eligibleOrders: e.target.value as CommissionEligibleOrders,
                }))
              }
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {COMMISSION_ELIGIBLE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="rule-split" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              نحوه تقسیم بین اعضای تیم
            </label>
            <select
              id="rule-split"
              value={draftRule.splitStrategy}
              onChange={(e) =>
                setDraftRule((prev) => ({
                  ...prev,
                  splitStrategy: e.target.value as CommissionSplitStrategy,
                }))
              }
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {COMMISSION_SPLIT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          {draftRule.mode === 'flat' ? (
            <div className="flex flex-col gap-1.5 md:col-span-4">
              <label htmlFor="rule-flat-rate" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                نرخ ثابت ({activeBaseMeta.rateUnitLabel})
              </label>
              <input
                id="rule-flat-rate"
                type="number"
                min={0}
                step="any"
                value={draftRule.flatRate}
                onChange={(e) =>
                  setDraftRule((prev) => ({
                    ...prev,
                    flatRate: Number.isFinite(Number(e.target.value)) ? Number(e.target.value) : 0,
                  }))
                }
                className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold tabular-nums text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          ) : (
            <div className="md:col-span-8 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    پله‌های پورسانت ({activeBaseMeta.rateUnitLabel})
                  </span>
                  <select
                    aria-label="حالت اعمال پله"
                    value={draftRule.bracketMode}
                    onChange={(e) =>
                      setDraftRule((prev) => ({
                        ...prev,
                        bracketMode: e.target.value as CommissionBracketMode,
                      }))
                    }
                    className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11.5px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {COMMISSION_BRACKET_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleAddTier}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 text-[11.5px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/40 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>افزودن پله جدید</span>
                </button>
              </div>

              <div className="space-y-2">
                {draftRule.tiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center"
                  >
                    <span className="text-xs font-bold text-[#64748B] sm:col-span-2 tabular-nums dark:text-slate-400">
                      پله {formatNumberFa(idx + 1)}
                    </span>
                    <div className="flex items-center gap-1.5 sm:col-span-5">
                      <span className="text-[11px] text-[#64748B] whitespace-nowrap">از:</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={tier.minValue}
                        onChange={(e) => handleUpdateTier(tier.id, 'minValue', e.target.value)}
                        aria-label={`حد پایین پله ${idx + 1}`}
                        className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-bold tabular-nums text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                        {activeBaseMeta.unitLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 sm:col-span-4">
                      <span className="text-[11px] text-[#64748B] whitespace-nowrap">نرخ:</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={tier.rate}
                        onChange={(e) => handleUpdateTier(tier.id, 'rate', e.target.value)}
                        aria-label={`نرخ پله ${idx + 1}`}
                        className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-bold tabular-nums text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                        {draftRule.calculationBase === 'amount' ? '٪' : 'تومان'}
                      </span>
                    </div>
                    <div className="sm:col-span-1 text-left">
                      <button
                        type="button"
                        onClick={() => handleRemoveTier(tier.id)}
                        disabled={draftRule.tiers.length <= 1}
                        aria-label={`حذف پله ${idx + 1}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-rose-200 text-rose-500 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-500/30 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5 md:col-span-4">
            <label htmlFor="rule-lead-bonus" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              پاداش اضافه سرپرست تیم (درصد روی پورسانت کل تیم)
            </label>
            <input
              id="rule-lead-bonus"
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={draftRule.teamLeadBonusPercent}
              onChange={(e) =>
                setDraftRule((prev) => ({
                  ...prev,
                  teamLeadBonusPercent: Number.isFinite(Number(e.target.value))
                    ? Number(e.target.value)
                    : 0,
                }))
              }
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold tabular-nums text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              برای غیرفعال کردن پاداش سرپرستی عدد ۰ وارد کنید.
            </p>
          </div>
        </div>
      </form>

      {/* بخش ۲: انتساب سفارش‌ها به تیم، کارشناس و مبلغ */}
      <section
        aria-label="انتساب سفارش‌ها به تیم‌های بازرگانی و ثبت مبلغ"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 space-y-3 border-b border-[#F3F3F3] pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                ۲. انتساب سفارش‌ها و ثبت مبلغ ({formatNumberFa(filteredOrders.length)} سفارش)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                روی «ویرایش / انتساب» هر سفارش بزنید تا تیم بازرگانی، کارشناس فروش و مبلغ سفارش را ثبت کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#8D9EB5]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو مشتری، پیش‌فاکتور..."
                  className="h-9 w-52 rounded-lg border border-[#E5E7EB] bg-white pr-8 pl-2.5 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                aria-label="فیلتر ماه"
                value={hasCustomDateRange ? 'all' : monthFilter}
                disabled={hasCustomDateRange}
                onChange={(e) => {
                  setMonthFilter(e.target.value);
                  setDateFrom('');
                  setDateTo('');
                }}
                className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">همه دوره‌ها</option>
                {analytics.availableMonthKeys.map((key) => (
                  <option key={key} value={key}>
                    {formatJalaliMonthLabel(key)}
                  </option>
                ))}
              </select>

              <select
                aria-label="فیلتر وضعیت انتساب تیم"
                value={assignmentFilter}
                onChange={(e) =>
                  setAssignmentFilter(e.target.value as 'all' | 'assigned' | 'unassigned')
                }
                className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="all">همه سفارش‌ها</option>
                <option value="assigned">منتسب به تیم</option>
                <option value="unassigned">بدون تیم</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#F3F3F3] bg-[#FAFAFA] p-3 dark:border-slate-800 dark:bg-slate-900/40">
            <div className="w-full sm:w-52">
              <JalaliDatePicker
                id="comm-calc-date-from"
                label="محاسبه از تاریخ"
                value={dateFrom}
                onChange={(val) => {
                  setDateFrom(val);
                  if (val.trim()) setMonthFilter('all');
                }}
                required={false}
                placeholder="۱۴۰۵/۰۸/۰۱"
              />
            </div>
            <div className="w-full sm:w-52">
              <JalaliDatePicker
                id="comm-calc-date-to"
                label="تا تاریخ"
                value={dateTo}
                onChange={(val) => {
                  setDateTo(val);
                  if (val.trim()) setMonthFilter('all');
                }}
                required={false}
                placeholder="۱۴۰۵/۰۹/۳۰"
              />
            </div>
            {hasCustomDateRange && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>پاک کردن بازه</span>
              </button>
            )}
            <p className="text-[11.5px] text-[#64748B] sm:mr-auto dark:text-slate-400">
              بازه فعال: <strong className="text-slate-800 dark:text-slate-200">{periodLabel}</strong>
            </p>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-6 py-9 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            سفارشی برای نمایش با فیلتر فعلی یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-2 font-bold">سفارش / مشتری</th>
                  <th className="py-2.5 px-2 font-bold">وضعیت</th>
                  <th className="py-2.5 px-2 font-bold">متراژ / تیراژ</th>
                  <th className="py-2.5 px-2 font-bold">تیم بازرگانی</th>
                  <th className="py-2.5 px-2 font-bold">کارشناس فروش</th>
                  <th className="py-2.5 px-2 font-bold">مبلغ سفارش (تومان)</th>
                  <th className="py-2.5 px-2 font-bold">برآورد پورسانت</th>
                  <th className="py-2.5 px-2 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredOrders.map((order) => {
                  const isEditing = editingOrderId === order.orderId;
                  return (
                    <tr
                      key={order.orderId}
                      className={
                        isEditing
                          ? 'bg-[#EEF5FF]/60 dark:bg-[#589BFF]/10'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-3 px-2 min-w-[180px]">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {order.customerName}
                        </span>
                        <span className="text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                          پیش‌فاکتور {order.proformaNumber}
                          {' · '}
                          کد {order.productCode}
                        </span>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`block font-bold ${
                            order.isCompleted
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : order.isApprovedOrLater
                                ? 'text-[#1D4ED8] dark:text-[#93C5FD]'
                                : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {order.statusLabel}
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {order.isEligible ? 'مشمول پورسانت' : 'هنوز مشمول نیست'}
                        </span>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-slate-700 dark:text-slate-300">
                        <span className="block font-semibold">
                          {formatNumberFa(Math.round(order.areaM2))} م²
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {formatNumberFa(Math.round(order.quantity))} عدد
                        </span>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap">
                        {isEditing ? (
                          <select
                            value={rowTeamId}
                            onChange={(e) => {
                              setRowTeamId(e.target.value);
                              setRowRepMemberId('');
                            }}
                            aria-label="انتخاب تیم برای سفارش"
                            className="h-8 w-40 rounded-lg border border-[#589BFF] bg-white px-2 text-xs font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">بدون تیم</option>
                            {teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={
                              order.teamId
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {order.teamName}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap">
                        {isEditing ? (
                          <select
                            value={rowRepMemberId}
                            onChange={(e) => setRowRepMemberId(e.target.value)}
                            disabled={!activeRowTeam}
                            aria-label="انتخاب کارشناس فروش"
                            className="h-8 w-36 rounded-lg border border-[#589BFF] bg-white px-2 text-xs font-semibold text-slate-800 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value="">انتخاب کارشناس...</option>
                            {(activeRowTeam?.members ?? []).map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-700 dark:text-slate-300">{order.repName}</span>
                        )}
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={rowAmount}
                            onChange={(e) => setRowAmount(e.target.value)}
                            placeholder="مثلاً 250000000"
                            aria-label="مبلغ سفارش به تومان"
                            className="h-8 w-36 rounded-lg border border-[#589BFF] bg-white px-2.5 text-xs font-bold tabular-nums text-slate-800 dark:bg-slate-900 dark:text-slate-100"
                          />
                        ) : (
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {order.amountToman > 0 ? formatTomanFa(order.amountToman) : 'ثبت نشده'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap tabular-nums font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
                        {order.isEligible ? formatTomanFa(order.estimatedOrderCommission) : '—'}
                      </td>

                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEditOrderRow(order)}
                              className="inline-flex h-7 items-center rounded-md bg-[#589BFF] px-2.5 text-[11px] font-bold text-white hover:bg-[#4288F5]"
                            >
                              ذخیره
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOrderId(null)}
                              className="inline-flex h-7 items-center rounded-md border border-[#E5E7EB] bg-white px-2 text-[11px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              لغو
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditOrderRow(order)}
                            className="inline-flex h-7 items-center rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                          >
                            ویرایش / انتساب
                          </button>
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

      {/* بخش ۳: گزارش پورسانت نهایی اعضا */}
      <section
        aria-label="خلاصه پورسانت نهایی اعضا"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
            ۳. گزارش پورسانت محاسبه‌شده تیم‌ها و اعضا ({periodLabel})
          </h2>
          <span className="text-sm font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
            جمع کل: {formatTomanFa(analytics.totalCommissionToman)}
          </span>
        </div>

        {analytics.memberLeaderboard.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-6 py-8 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            پس از تعریف تیم‌ها در بخش «تیم‌بندی بازرگانی» و انتساب سفارش‌ها، جزئیات پورسانت هر عضو اینجا محاسبه می‌شود.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-2 font-bold">نام عضو</th>
                  <th className="py-2.5 px-2 font-bold">تیم / نقش</th>
                  <th className="py-2.5 px-2 font-bold text-center">سفارش مستقیم</th>
                  <th className="py-2.5 px-2 font-bold">مبلغ مستقیم</th>
                  <th className="py-2.5 px-2 font-bold text-center">سهم موثر</th>
                  <th className="py-2.5 px-2 font-bold">پورسانت پایه</th>
                  <th className="py-2.5 px-2 font-bold">پاداش سرپرستی</th>
                  <th className="py-2.5 px-2 font-bold">پورسانت نهایی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {analytics.memberLeaderboard.map((member) => {
                  const isMultiTeam = member.teamBreakdown.length > 1;
                  return (
                    <tr
                      key={member.memberId}
                      className="hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {member.fullName}
                        </span>
                        {isMultiTeam && (
                          <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                            تجمیع {formatNumberFa(member.teamCount)} تیم
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {isMultiTeam ? (
                          <div className="space-y-0.5">
                            {member.teamBreakdown.map((b) => (
                              <div key={`${member.memberId}-${b.teamId}`} className="text-[11.5px]">
                                {b.teamName}
                                {' · '}
                                <span className={b.role === 'lead' ? 'font-bold text-[#1D4ED8] dark:text-[#93C5FD]' : ''}>
                                  {b.role === 'lead' ? 'سرپرست' : 'عضو'}
                                </span>
                                <span className="mr-1.5 text-[10.5px] text-[#64748B] tabular-nums dark:text-slate-400">
                                  ({formatTomanFa(b.totalCommissionToman)})
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <>
                            {member.teamName}
                            {' · '}
                            {member.role === 'lead' ? 'سرپرست' : 'عضو'}
                          </>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap tabular-nums">
                        {formatNumberFa(member.directOrdersCount)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        {formatTomanFa(member.directSalesToman)}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap tabular-nums font-semibold">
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
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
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
