import * as XLSX from 'xlsx';
import type {
  CommercialTeam,
  CommercialTeamMember,
  CommissionBaseMetric,
  CommissionBracketMode,
  CommissionCalculationMode,
  CommissionEligibleOrders,
  CommissionRuleConfig,
  CommissionSplitStrategy,
  CommissionTier,
  CompletedOrderRecord,
  OrderCommercialMetaMap,
  PlanningManagementRecord,
  ProductionPlanRecord,
} from '../types/productionPlanning.ts';
import {
  JALALI_MONTH_NAMES,
  formatNumberFa,
  getOrderTotalAreaM2,
  parseFlexibleJalaliSortKey,
  parseNumericMetric,
  toPersianDigits,
} from './planningLogic.ts';

export const COMMISSION_BASE_OPTIONS: ReadonlyArray<{
  key: CommissionBaseMetric;
  label: string;
  unitLabel: string;
  rateUnitLabel: string;
  description: string;
}> = [
  {
    key: 'amount',
    label: 'مبلغ کل سفارش (تومان)',
    unitLabel: 'تومان',
    rateUnitLabel: 'درصد (%)',
    description: 'محاسبه پورسانت به‌صورت درصدی از مبلغ ثبت‌شده هر سفارش',
  },
  {
    key: 'area_m2',
    label: 'متراژ کل ورق (مترمربع)',
    unitLabel: 'مترمربع',
    rateUnitLabel: 'تومان به ازای مترمربع',
    description: 'محاسبه بر اساس متراژ استخراج‌شده از دستور تولید',
  },
  {
    key: 'quantity',
    label: 'تیراژ / تعداد کارتن',
    unitLabel: 'عدد',
    rateUnitLabel: 'تومان به ازای هر عدد',
    description: 'محاسبه بر اساس تعداد درخواستی کارتن در سفارش',
  },
];

export const COMMISSION_MODE_OPTIONS: ReadonlyArray<{
  key: CommissionCalculationMode;
  label: string;
  description: string;
}> = [
  {
    key: 'flat',
    label: 'نرخ ثابت',
    description: 'یک درصد یا مبلغ ثابت روی تمامی سفارش‌ها',
  },
  {
    key: 'tiered',
    label: 'پله‌ای / تارگتی',
    description: 'تغییر نرخ پورسانت بر اساس عبور از پله‌های فروش یا متراژ',
  },
];

export const COMMISSION_BRACKET_OPTIONS: ReadonlyArray<{
  key: CommissionBracketMode;
  label: string;
  description: string;
}> = [
  {
    key: 'whole',
    label: 'نرخ پله برتر روی کل حجم',
    description: 'پس از رسیدن به یک پله، نرخ همان پله روی کل مقدار دوره اعمال می‌شود',
  },
  {
    key: 'progressive',
    label: 'محاسبه پلکانی (بخشی)',
    description: 'هر بخش از مقدار داخل همان پله با نرخ مربوط به خودش محاسبه می‌شود',
  },
];

export const COMMISSION_ELIGIBLE_OPTIONS: ReadonlyArray<{
  key: CommissionEligibleOrders;
  label: string;
  description: string;
}> = [
  {
    key: 'completed_only',
    label: 'فقط سفارش‌های پایان‌یافته / تحویل‌شده',
    description: 'پورسانت فقط پس از تحویل نهایی و بایگانی سفارش لحاظ می‌شود',
  },
  {
    key: 'approved_and_completed',
    label: 'تاییدشده بازرگانی + پایان‌یافته',
    description: 'سفارش‌هایی که به مرحله ارسال رسیده‌اند یا تحویل شده‌اند',
  },
  {
    key: 'all_orders',
    label: 'همه سفارش‌های ثبت‌شده',
    description: 'شامل سفارش‌های فعال در صف تولید و پایان‌یافته',
  },
];

export const COMMISSION_SPLIT_OPTIONS: ReadonlyArray<{
  key: CommissionSplitStrategy;
  label: string;
  description: string;
}> = [
  {
    key: 'team_custom_shares',
    label: 'بر اساس درصد سهم اعضای تیم',
    description: 'پورسانت کل تیم طبق درصد تعریف‌شده هر عضو در صفحه تیم‌بندی تقسیم می‌شود',
  },
  {
    key: 'equal_split',
    label: 'تقسیم مساوی بین اعضای تیم',
    description: 'پورسانت کل تیم به‌طور مساوی بین تمامی اعضای همان تیم تقسیم می‌شود',
  },
  {
    key: 'direct_rep',
    label: 'اختصاص مستقیم به کارشناس سفارش',
    description: 'پورسانت هر سفارش مستقیماً به کارشناس ثبت‌شده روی آن سفارش تعلق می‌گیرد',
  },
];

export function createDefaultCommissionRule(): CommissionRuleConfig {
  return {
    calculationBase: 'amount',
    mode: 'tiered',
    bracketMode: 'whole',
    flatRate: 2.5,
    tiers: [
      { id: 'tier-1', minValue: 0, rate: 1.5 },
      { id: 'tier-2', minValue: 500_000_000, rate: 2.5 },
      { id: 'tier-3', minValue: 1_500_000_000, rate: 3.5 },
    ],
    eligibleOrders: 'completed_only',
    splitStrategy: 'team_custom_shares',
    teamLeadBonusPercent: 10,
    updatedAt: 'تنظیم پیش‌فرض',
  };
}

export function sortCommissionTiers(tiers: readonly CommissionTier[]): CommissionTier[] {
  return [...tiers].sort((a, b) => a.minValue - b.minValue);
}

export function calculateCommissionForValue(
  value: number,
  rule: CommissionRuleConfig
): { commission: number; appliedRate: number } {
  const safeValue = Number.isFinite(value) && value > 0 ? value : 0;
  if (safeValue === 0) {
    return { commission: 0, appliedRate: rule.mode === 'flat' ? Math.max(0, rule.flatRate) : 0 };
  }

  const isPercent = rule.calculationBase === 'amount';
  const toMoney = (qty: number, rate: number) =>
    isPercent ? (qty * Math.max(0, rate)) / 100 : qty * Math.max(0, rate);

  if (rule.mode === 'flat') {
    const rate = Math.max(0, rule.flatRate);
    return {
      commission: Math.round(toMoney(safeValue, rate)),
      appliedRate: rate,
    };
  }

  const sortedTiers = sortCommissionTiers(rule.tiers);
  if (sortedTiers.length === 0) {
    return { commission: 0, appliedRate: 0 };
  }

  if (rule.bracketMode === 'whole') {
    let activeTier = sortedTiers[0];
    for (const tier of sortedTiers) {
      if (safeValue >= tier.minValue) {
        activeTier = tier;
      }
    }
    const rate = Math.max(0, activeTier.rate);
    return {
      commission: Math.round(toMoney(safeValue, rate)),
      appliedRate: rate,
    };
  }

  // Progressive (marginal) bracket calculation
  let total = 0;
  let highestRate = 0;
  for (let i = 0; i < sortedTiers.length; i += 1) {
    const current = sortedTiers[i];
    const next = sortedTiers[i + 1];
    const lower = Math.max(0, current.minValue);
    if (safeValue <= lower) break;
    const upper = next ? Math.min(safeValue, next.minValue) : safeValue;
    const slice = Math.max(0, upper - lower);
    if (slice > 0) {
      const rate = Math.max(0, current.rate);
      total += toMoney(slice, rate);
      highestRate = rate;
    }
  }
  return {
    commission: Math.round(total),
    appliedRate: highestRate,
  };
}

export function extractJalaliMonthKey(dateRaw: string | null | undefined): string | null {
  const key = parseFlexibleJalaliSortKey(dateRaw);
  if (key === null) return null;
  const year = Math.floor(key / 10000);
  const month = Math.floor((key % 10000) / 100);
  if (year < 1300 || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatJalaliMonthLabel(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const monthName = JALALI_MONTH_NAMES[month - 1];
  if (!monthName || !Number.isFinite(year)) return monthKey;
  return `${monthName} ${toPersianDigits(year)}`;
}

export function matchesCommercialDateFilter(
  order: Pick<UnifiedCommercialOrder, 'orderDate' | 'monthKey'>,
  params: {
    monthFilter?: string;
    dateFrom?: string;
    dateTo?: string;
  }
): boolean {
  const fromKey = params.dateFrom ? parseFlexibleJalaliSortKey(params.dateFrom) : null;
  const toKey = params.dateTo ? parseFlexibleJalaliSortKey(params.dateTo) : null;

  if (fromKey !== null || toKey !== null) {
    const orderKey = parseFlexibleJalaliSortKey(order.orderDate);
    if (orderKey === null) return false;
    if (fromKey !== null && toKey !== null) {
      const minKey = Math.min(fromKey, toKey);
      const maxKey = Math.max(fromKey, toKey);
      return orderKey >= minKey && orderKey <= maxKey;
    }
    if (fromKey !== null) return orderKey >= fromKey;
    if (toKey !== null) return orderKey <= toKey;
  }

  if (params.monthFilter && params.monthFilter !== 'all') {
    return order.monthKey === params.monthFilter;
  }

  return true;
}

export function formatCommercialPeriodLabel(params: {
  monthFilter?: string;
  dateFrom?: string;
  dateTo?: string;
}): string {
  const cleanFrom = params.dateFrom?.trim() || '';
  const cleanTo = params.dateTo?.trim() || '';
  const hasValidFrom = cleanFrom !== '' && parseFlexibleJalaliSortKey(cleanFrom) !== null;
  const hasValidTo = cleanTo !== '' && parseFlexibleJalaliSortKey(cleanTo) !== null;

  if (hasValidFrom && hasValidTo) {
    return `از ${toPersianDigits(cleanFrom)} تا ${toPersianDigits(cleanTo)}`;
  }
  if (hasValidFrom) {
    return `از ${toPersianDigits(cleanFrom)} به بعد`;
  }
  if (hasValidTo) {
    return `تا ${toPersianDigits(cleanTo)}`;
  }
  if (params.monthFilter && params.monthFilter !== 'all') {
    return formatJalaliMonthLabel(params.monthFilter);
  }
  return 'همه دوره‌ها';
}

export type UnifiedOrderStatusKind =
  | 'completed'
  | 'shipping'
  | 'approval'
  | 'in_production'
  | 'queued';

export interface UnifiedCommercialOrder {
  orderId: string;
  proformaNumber: string;
  productCode: string;
  customerName: string;
  cartonName: string;
  orderDate: string;
  monthKey: string | null;
  areaM2: number;
  quantity: number;
  statusKind: UnifiedOrderStatusKind;
  statusLabel: string;
  isCompleted: boolean;
  isApprovedOrLater: boolean;
  teamId: string;
  teamName: string;
  repMemberId: string;
  repName: string;
  amountToman: number;
  notes: string;
  baseMetricValue: number;
  estimatedOrderCommission: number;
  isEligible: boolean;
}

export function isOrderEligibleForCommission(
  isCompleted: boolean,
  isApprovedOrLater: boolean,
  eligibleRule: CommissionEligibleOrders
): boolean {
  if (eligibleRule === 'completed_only') return isCompleted;
  if (eligibleRule === 'approved_and_completed') return isCompleted || isApprovedOrLater;
  return true;
}

export function getMetricValueForOrder(
  order: { amountToman: number; areaM2: number; quantity: number },
  base: CommissionBaseMetric
): number {
  if (base === 'amount') return order.amountToman;
  if (base === 'area_m2') return order.areaM2;
  return order.quantity;
}

export function buildUnifiedCommercialOrders(params: {
  records: readonly ProductionPlanRecord[];
  managementRecords: readonly PlanningManagementRecord[];
  completedOrders: readonly CompletedOrderRecord[];
  teams: readonly CommercialTeam[];
  metaMap: OrderCommercialMetaMap;
  rule: CommissionRuleConfig;
}): UnifiedCommercialOrder[] {
  const mgmtByOrderId = new Map<string, PlanningManagementRecord>();
  for (const m of params.managementRecords) {
    mgmtByOrderId.set(m.orderId, m);
  }
  const teamById = new Map<string, CommercialTeam>();
  for (const t of params.teams) {
    teamById.set(t.id, t);
  }

  const out: UnifiedCommercialOrder[] = [];
  const seenIds = new Set<string>();

  const pushOrder = (
    order: ProductionPlanRecord,
    isCompleted: boolean,
    fallbackDate?: string
  ) => {
    if (seenIds.has(order.id)) return;
    seenIds.add(order.id);

    const mgmt = mgmtByOrderId.get(order.id);
    const meta = params.metaMap[order.id];
    const team = meta?.teamId ? teamById.get(meta.teamId) : undefined;
    const repMember =
      team && meta?.repMemberId
        ? team.members.find((m) => m.id === meta.repMemberId)
        : undefined;

    let statusKind: UnifiedOrderStatusKind = 'queued';
    let statusLabel = 'ثبت‌شده در بازرگانی';
    let isApprovedOrLater = false;

    if (isCompleted) {
      statusKind = 'completed';
      statusLabel = 'تحویل و پایان‌یافته';
      isApprovedOrLater = true;
    } else if (mgmt) {
      if (mgmt.stage === 'ارسال') {
        statusKind = 'shipping';
        statusLabel = 'تاییدشده / در مرحله ارسال';
        isApprovedOrLater = true;
      } else if (mgmt.stage === 'تاییدیه بازرگانی') {
        statusKind = 'approval';
        statusLabel = 'در انتظار تاییدیه بازرگانی';
      } else {
        statusKind = 'in_production';
        statusLabel = `در حال تولید (${mgmt.stage})`;
      }
    }

    const h = order.pdfData.headerSpecs;
    const areaM2 = getOrderTotalAreaM2(order) ?? 0;
    const quantity = parseNumericMetric(h.requestedQty) ?? 0;
    const amountToman =
      meta && Number.isFinite(meta.orderAmountToman) && meta.orderAmountToman > 0
        ? meta.orderAmountToman
        : 0;
    const orderDate = (fallbackDate || h.orderDate || order.extractedAt || '').trim();
    const monthKey = extractJalaliMonthKey(orderDate) ?? extractJalaliMonthKey(h.orderDate);

    const baseMetricValue = getMetricValueForOrder(
      { amountToman, areaM2, quantity },
      params.rule.calculationBase
    );
    const { commission: estimatedOrderCommission } = calculateCommissionForValue(
      baseMetricValue,
      params.rule
    );

    const isEligible = isOrderEligibleForCommission(
      isCompleted,
      isApprovedOrLater,
      params.rule.eligibleOrders
    );

    out.push({
      orderId: order.id,
      proformaNumber: h.proformaNumber || '-',
      productCode: h.productCode || '-',
      customerName: h.customerName || 'مشتری ثبت‌نشده',
      cartonName: h.cartonName || '-',
      orderDate: orderDate || '-',
      monthKey,
      areaM2,
      quantity,
      statusKind,
      statusLabel,
      isCompleted,
      isApprovedOrLater,
      teamId: meta?.teamId ?? '',
      teamName: team?.name ?? (meta?.teamId ? 'تیم حذف‌شده' : 'تخصیص‌نیافته'),
      repMemberId: meta?.repMemberId ?? '',
      repName: repMember?.fullName ?? meta?.repName ?? '-',
      amountToman,
      notes: meta?.notes ?? '',
      baseMetricValue,
      estimatedOrderCommission,
      isEligible,
    });
  };

  for (const r of params.records) {
    pushOrder(r, false);
  }
  for (const c of params.completedOrders) {
    pushOrder(c.order, true, c.unitExecution.shipping?.dispatchDate || c.completedAt);
  }

  return out;
}

export interface MemberTeamBreakdown {
  teamId: string;
  teamName: string;
  role: 'lead' | 'member';
  sharePercent: number;
  effectiveSharePercent: number;
  directOrdersCount: number;
  directSalesToman: number;
  directAreaM2: number;
  baseCommissionToman: number;
  leadBonusToman: number;
  totalCommissionToman: number;
}

export interface MemberPayoutSummary {
  memberId: string;
  userId?: string;
  fullName: string;
  username?: string;
  role: 'lead' | 'member';
  teamId: string;
  teamName: string;
  teamCount: number;
  teamBreakdown: MemberTeamBreakdown[];
  sharePercent: number;
  effectiveSharePercent: number;
  directOrdersCount: number;
  directSalesToman: number;
  directAreaM2: number;
  baseCommissionToman: number;
  leadBonusToman: number;
  totalCommissionToman: number;
}

export interface TeamCommissionSummary {
  teamId: string;
  teamName: string;
  isActive: boolean;
  memberCount: number;
  leadName: string;
  totalOrdersCount: number;
  eligibleOrdersCount: number;
  totalAmountToman: number;
  totalAreaM2: number;
  totalQuantity: number;
  baseMetricValue: number;
  appliedRate: number;
  teamBaseCommissionToman: number;
  leadBonusToman: number;
  teamTotalCommissionToman: number;
  memberPayouts: MemberPayoutSummary[];
}

export interface CommercialAnalyticsSummary {
  totalOrdersCount: number;
  completedOrdersCount: number;
  approvedOrLaterCount: number;
  inProductionCount: number;
  queuedCount: number;
  eligibleOrdersCount: number;
  assignedOrdersCount: number;
  unassignedOrdersCount: number;
  totalAmountToman: number;
  totalAreaM2: number;
  totalQuantity: number;
  totalCommissionToman: number;
  eligibleAmountToman: number;
  eligibleAreaM2: number;
  eligibleQuantity: number;
  teamSummaries: TeamCommissionSummary[];
  memberLeaderboard: MemberPayoutSummary[];
  availableMonthKeys: string[];
}

export function computeCommercialAnalytics(params: {
  unifiedOrders: readonly UnifiedCommercialOrder[];
  teams: readonly CommercialTeam[];
  rule: CommissionRuleConfig;
  monthFilter?: string; // 'all' | 'YYYY-MM'
  teamFilter?: string; // 'all' | teamId
  dateFrom?: string; // Jalali YYYY/MM/DD
  dateTo?: string; // Jalali YYYY/MM/DD
}): CommercialAnalyticsSummary {
  const availableMonthsSet = new Set<string>();
  for (const ord of params.unifiedOrders) {
    if (ord.monthKey) availableMonthsSet.add(ord.monthKey);
  }
  const availableMonthKeys = Array.from(availableMonthsSet).sort((a, b) => b.localeCompare(a));

  const monthFiltered = params.unifiedOrders.filter((ord) =>
    matchesCommercialDateFilter(ord, {
      monthFilter: params.monthFilter,
      dateFrom: params.dateFrom,
      dateTo: params.dateTo,
    })
  );

  const filtered =
    params.teamFilter && params.teamFilter !== 'all'
      ? monthFiltered.filter((ord) => ord.teamId === params.teamFilter)
      : monthFiltered;

  let completedOrdersCount = 0;
  let approvedOrLaterCount = 0;
  let inProductionCount = 0;
  let queuedCount = 0;
  let eligibleOrdersCount = 0;
  let assignedOrdersCount = 0;
  let totalAmountToman = 0;
  let totalAreaM2 = 0;
  let totalQuantity = 0;
  let eligibleAmountToman = 0;
  let eligibleAreaM2 = 0;
  let eligibleQuantity = 0;

  for (const ord of filtered) {
    if (ord.statusKind === 'completed') completedOrdersCount += 1;
    else if (ord.statusKind === 'shipping') approvedOrLaterCount += 1;
    else if (ord.statusKind === 'in_production' || ord.statusKind === 'approval')
      inProductionCount += 1;
    else queuedCount += 1;

    if (ord.teamId) assignedOrdersCount += 1;
    totalAmountToman += ord.amountToman;
    totalAreaM2 += ord.areaM2;
    totalQuantity += ord.quantity;

    if (ord.isEligible) {
      eligibleOrdersCount += 1;
      eligibleAmountToman += ord.amountToman;
      eligibleAreaM2 += ord.areaM2;
      eligibleQuantity += ord.quantity;
    }
  }

  const targetTeams =
    params.teamFilter && params.teamFilter !== 'all'
      ? params.teams.filter((t) => t.id === params.teamFilter)
      : params.teams;

  const teamSummaries: TeamCommissionSummary[] = targetTeams.map((team) => {
    const teamAllOrders = monthFiltered.filter((ord) => ord.teamId === team.id);
    const teamEligibleOrders = teamAllOrders.filter((ord) => ord.isEligible);

    const teamTotalAmount = teamEligibleOrders.reduce((s, o) => s + o.amountToman, 0);
    const teamTotalArea = teamEligibleOrders.reduce((s, o) => s + o.areaM2, 0);
    const teamTotalQty = teamEligibleOrders.reduce((s, o) => s + o.quantity, 0);
    const baseMetricValue = getMetricValueForOrder(
      {
        amountToman: teamTotalAmount,
        areaM2: teamTotalArea,
        quantity: teamTotalQty,
      },
      params.rule.calculationBase
    );

    const { commission: teamBaseCommissionToman, appliedRate } = calculateCommissionForValue(
      baseMetricValue,
      params.rule
    );

    const leadMember = team.members.find((m) => m.role === 'lead');
    const leadBonusToman =
      leadMember && params.rule.teamLeadBonusPercent > 0
        ? Math.round((teamBaseCommissionToman * params.rule.teamLeadBonusPercent) / 100)
        : 0;

    const memberCount = team.members.length;
    const totalCustomShares = team.members.reduce((s, m) => s + Math.max(0, m.sharePercent), 0);

    const memberPayouts: MemberPayoutSummary[] = team.members.map((member) => {
      const directOrders = teamEligibleOrders.filter(
        (ord) =>
          (ord.repMemberId && ord.repMemberId === member.id) ||
          (!ord.repMemberId && ord.repName === member.fullName)
      );
      const directSalesToman = directOrders.reduce((s, o) => s + o.amountToman, 0);
      const directAreaM2 = directOrders.reduce((s, o) => s + o.areaM2, 0);
      const directQty = directOrders.reduce((s, o) => s + o.quantity, 0);

      let effectiveSharePercent = 0;
      let baseCommissionToman = 0;

      if (params.rule.splitStrategy === 'equal_split') {
        effectiveSharePercent = memberCount > 0 ? 100 / memberCount : 0;
        baseCommissionToman =
          memberCount > 0 ? Math.round(teamBaseCommissionToman / memberCount) : 0;
      } else if (params.rule.splitStrategy === 'direct_rep') {
        const memberMetric = getMetricValueForOrder(
          {
            amountToman: directSalesToman,
            areaM2: directAreaM2,
            quantity: directQty,
          },
          params.rule.calculationBase
        );
        const calc = calculateCommissionForValue(memberMetric, params.rule);
        baseCommissionToman = calc.commission;
        effectiveSharePercent =
          teamBaseCommissionToman > 0 ? (calc.commission / teamBaseCommissionToman) * 100 : 0;
      } else {
        // team_custom_shares
        effectiveSharePercent =
          totalCustomShares > 0 ? (Math.max(0, member.sharePercent) / totalCustomShares) * 100 : 0;
        baseCommissionToman =
          totalCustomShares > 0
            ? Math.round((teamBaseCommissionToman * Math.max(0, member.sharePercent)) / totalCustomShares)
            : 0;
      }

      const memberLeadBonus = member.role === 'lead' ? leadBonusToman : 0;
      const roundedEffectiveShare = Math.round(effectiveSharePercent * 10) / 10;
      const breakdownItem: MemberTeamBreakdown = {
        teamId: team.id,
        teamName: team.name,
        role: member.role,
        sharePercent: member.sharePercent,
        effectiveSharePercent: roundedEffectiveShare,
        directOrdersCount: directOrders.length,
        directSalesToman,
        directAreaM2,
        baseCommissionToman,
        leadBonusToman: memberLeadBonus,
        totalCommissionToman: baseCommissionToman + memberLeadBonus,
      };
      return {
        memberId: member.id,
        userId: member.userId,
        fullName: member.fullName,
        username: member.username,
        role: member.role,
        teamId: team.id,
        teamName: team.name,
        teamCount: 1,
        teamBreakdown: [breakdownItem],
        sharePercent: member.sharePercent,
        effectiveSharePercent: roundedEffectiveShare,
        directOrdersCount: directOrders.length,
        directSalesToman,
        directAreaM2,
        baseCommissionToman,
        leadBonusToman: memberLeadBonus,
        totalCommissionToman: baseCommissionToman + memberLeadBonus,
      };
    });

    const teamTotalCommissionToman =
      params.rule.splitStrategy === 'direct_rep'
        ? memberPayouts.reduce((s, p) => s + p.totalCommissionToman, 0)
        : teamBaseCommissionToman + leadBonusToman;

    return {
      teamId: team.id,
      teamName: team.name,
      isActive: team.isActive,
      memberCount,
      leadName: leadMember?.fullName ?? 'تعیین‌نشده',
      totalOrdersCount: teamAllOrders.length,
      eligibleOrdersCount: teamEligibleOrders.length,
      totalAmountToman: teamTotalAmount,
      totalAreaM2: teamTotalArea,
      totalQuantity: teamTotalQty,
      baseMetricValue,
      appliedRate,
      teamBaseCommissionToman,
      leadBonusToman,
      teamTotalCommissionToman,
      memberPayouts: memberPayouts.sort((a, b) => b.totalCommissionToman - a.totalCommissionToman),
    };
  });

  teamSummaries.sort((a, b) => b.teamTotalCommissionToman - a.teamTotalCommissionToman);

  // Consolidate members who appear in multiple teams into a single summary row
  const normalizePersonName = (raw: string): string =>
    raw
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/\u200c/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const getCanonicalPersonKey = (m: MemberPayoutSummary): string => {
    if (m.userId && m.userId.trim()) return `user:${m.userId.trim()}`;
    if (m.username && m.username.trim()) return `username:${m.username.trim().toLowerCase()}`;
    return `name:${normalizePersonName(m.fullName)}`;
  };

  const aggregatedMap = new Map<string, MemberPayoutSummary>();
  for (const team of teamSummaries) {
    for (const payout of team.memberPayouts) {
      const key = getCanonicalPersonKey(payout);
      const existing = aggregatedMap.get(key);
      if (!existing) {
        aggregatedMap.set(key, {
          ...payout,
          memberId: key,
          teamBreakdown: [...payout.teamBreakdown],
        });
      } else {
        const mergedBreakdown = [...existing.teamBreakdown, ...payout.teamBreakdown];
        const totalDirectOrders = existing.directOrdersCount + payout.directOrdersCount;
        const totalDirectSales = existing.directSalesToman + payout.directSalesToman;
        const totalDirectArea = existing.directAreaM2 + payout.directAreaM2;
        const totalBase = existing.baseCommissionToman + payout.baseCommissionToman;
        const totalBonus = existing.leadBonusToman + payout.leadBonusToman;
        const totalCommission = existing.totalCommissionToman + payout.totalCommissionToman;
        const uniqueTeamIds = Array.from(new Set(mergedBreakdown.map((b) => b.teamId)));
        const uniqueTeamNames = Array.from(new Set(mergedBreakdown.map((b) => b.teamName)));

        aggregatedMap.set(key, {
          ...existing,
          username: existing.username ?? payout.username,
          role: existing.role === 'lead' || payout.role === 'lead' ? 'lead' : 'member',
          teamId: uniqueTeamIds.join(','),
          teamName: uniqueTeamNames.join('، '),
          teamCount: mergedBreakdown.length,
          teamBreakdown: mergedBreakdown,
          sharePercent: existing.sharePercent + payout.sharePercent,
          effectiveSharePercent: existing.effectiveSharePercent,
          directOrdersCount: totalDirectOrders,
          directSalesToman: totalDirectSales,
          directAreaM2: totalDirectArea,
          baseCommissionToman: totalBase,
          leadBonusToman: totalBonus,
          totalCommissionToman: totalCommission,
        });
      }
    }
  }

  const memberLeaderboard = Array.from(aggregatedMap.values()).sort(
    (a, b) => b.totalCommissionToman - a.totalCommissionToman || b.directSalesToman - a.directSalesToman
  );

  const totalCommissionToman = teamSummaries.reduce(
    (sum, t) => sum + t.teamTotalCommissionToman,
    0
  );

  return {
    totalOrdersCount: filtered.length,
    completedOrdersCount,
    approvedOrLaterCount,
    inProductionCount,
    queuedCount,
    eligibleOrdersCount,
    assignedOrdersCount,
    unassignedOrdersCount: filtered.length - assignedOrdersCount,
    totalAmountToman,
    totalAreaM2,
    totalQuantity,
    totalCommissionToman,
    eligibleAmountToman,
    eligibleAreaM2,
    eligibleQuantity,
    teamSummaries,
    memberLeaderboard,
    availableMonthKeys,
  };
}

export function normalizeSharesEqually(
  members: readonly CommercialTeamMember[]
): CommercialTeamMember[] {
  if (members.length === 0) return [];
  const baseShare = Math.floor((100 / members.length) * 10) / 10;
  const remainder = Math.round((100 - baseShare * members.length) * 10) / 10;
  return members.map((m, idx) => ({
    ...m,
    sharePercent: idx === 0 ? Math.round((baseShare + remainder) * 10) / 10 : baseShare,
  }));
}

export function validateCommercialTeam(input: {
  name: string;
  members: readonly CommercialTeamMember[];
}): string[] {
  const errors: string[] = [];
  if (!input.name.trim()) {
    errors.push('وارد کردن نام تیم بازرگانی الزامی است.');
  }
  if (input.members.length === 0) {
    errors.push('حداقل یک عضو برای تیم بازرگانی اضافه کنید.');
  }
  const hasInvalidShare = input.members.some(
    (m) => !Number.isFinite(m.sharePercent) || m.sharePercent < 0 || m.sharePercent > 100
  );
  if (hasInvalidShare) {
    errors.push('درصد سهم هر عضو باید عددی بین ۰ تا ۱۰۰ باشد.');
  }
  const totalShare = input.members.reduce((sum, m) => sum + (Number.isFinite(m.sharePercent) ? m.sharePercent : 0), 0);
  if (input.members.length > 0 && Math.abs(totalShare - 100) > 0.5) {
    errors.push(
      `مجموع درصد سهم اعضای تیم باید ۱۰۰٪ باشد (مجموع فعلی: ${formatNumberFa(totalShare, 1)}٪).`
    );
  }
  return errors;
}

export function validateCommissionRule(rule: CommissionRuleConfig): string[] {
  const errors: string[] = [];
  if (rule.mode === 'flat') {
    if (!Number.isFinite(rule.flatRate) || rule.flatRate < 0) {
      errors.push('نرخ پورسانت ثابت باید عددی غیرمنفی باشد.');
    }
    if (rule.calculationBase === 'amount' && rule.flatRate > 100) {
      errors.push('درصد پورسانت نمی‌تواند بیشتر از ۱۰۰٪ باشد.');
    }
  } else {
    if (rule.tiers.length === 0) {
      errors.push('در حالت پله‌ای حداقل یک پله پورسانت تعریف کنید.');
    }
    for (const tier of rule.tiers) {
      if (!Number.isFinite(tier.minValue) || tier.minValue < 0) {
        errors.push('حد پایین تمامی پله‌ها باید عددی غیرمنفی باشد.');
        break;
      }
      if (!Number.isFinite(tier.rate) || tier.rate < 0) {
        errors.push('نرخ پورسانت تمامی پله‌ها باید عددی غیرمنفی باشد.');
        break;
      }
      if (rule.calculationBase === 'amount' && tier.rate > 100) {
        errors.push('درصد پورسانت پله‌ها نمی‌تواند بیشتر از ۱۰۰٪ باشد.');
        break;
      }
    }
  }
  if (
    !Number.isFinite(rule.teamLeadBonusPercent) ||
    rule.teamLeadBonusPercent < 0 ||
    rule.teamLeadBonusPercent > 100
  ) {
    errors.push('درصد پاداش سرپرست تیم باید بین ۰ تا ۱۰۰ باشد.');
  }
  return errors;
}

export function formatTomanFa(value: number): string {
  return `${formatNumberFa(Math.round(Number.isFinite(value) ? value : 0))} تومان`;
}

export function isValidCommercialTeam(item: unknown): item is CommercialTeam {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.name === 'string' &&
    Array.isArray(r.members) &&
    typeof r.isActive === 'boolean'
  );
}

export function isValidCommissionRule(item: unknown): item is CommissionRuleConfig {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const r = item as Record<string, unknown>;
  return (
    (r.calculationBase === 'amount' ||
      r.calculationBase === 'area_m2' ||
      r.calculationBase === 'quantity') &&
    (r.mode === 'flat' || r.mode === 'tiered') &&
    Array.isArray(r.tiers) &&
    typeof r.flatRate === 'number'
  );
}

export function exportCommercialCommissionExcel(params: {
  analytics: CommercialAnalyticsSummary;
  orders: readonly UnifiedCommercialOrder[];
  rule: CommissionRuleConfig;
  periodLabel: string;
}): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: خلاصه پورسانت تیم‌ها
  const teamRows = params.analytics.teamSummaries.map((t, idx) => ({
    ردیف: idx + 1,
    'نام تیم': t.teamName,
    سرپرست: t.leadName,
    وضعیت: t.isActive ? 'فعال' : 'غیرفعال',
    'تعداد اعضا': t.memberCount,
    'کل سفارش‌ها': t.totalOrdersCount,
    'سفارش‌های واجد پورسانت': t.eligibleOrdersCount,
    'مبلغ واجد پورسانت (تومان)': Math.round(t.totalAmountToman),
    'متراژ واجد پورسانت (مترمربع)': Math.round(t.totalAreaM2),
    'تیراژ واجد پورسانت': Math.round(t.totalQuantity),
    'نرخ/پله اعمال‌شده':
      params.rule.calculationBase === 'amount' ? `${t.appliedRate}%` : `${t.appliedRate} تومان`,
    'پورسانت پایه تیم (تومان)': t.teamBaseCommissionToman,
    'پاداش سرپرست (تومان)': t.leadBonusToman,
    'پورسانت کل تیم (تومان)': t.teamTotalCommissionToman,
  }));
  const wsTeams = XLSX.utils.json_to_sheet(
    teamRows.length > 0 ? teamRows : [{ پیام: 'تیمی تعریف نشده است' }]
  );
  wsTeams['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsTeams, 'پورسانت تیم‌ها');

  // Sheet 2: پورسانت اعضا و کارشناسان (تجمیعی در صورت عضویت در چند تیم)
  const memberRows = params.analytics.memberLeaderboard.map((m, idx) => ({
    ردیف: idx + 1,
    'نام عضو': m.fullName,
    'نام کاربری': m.username ?? '-',
    'تعداد تیم‌ها': m.teamCount,
    'تیم‌ها و نقش‌ها':
      m.teamBreakdown.length > 1
        ? m.teamBreakdown
            .map((b) => `${b.teamName} (${b.role === 'lead' ? 'سرپرست' : 'عضو'} - ${b.effectiveSharePercent}%)`)
            .join('، ')
        : `${m.teamName} (${m.role === 'lead' ? 'سرپرست' : 'عضو'})`,
    'درصد سهم موثر':
      m.teamBreakdown.length > 1
        ? m.teamBreakdown.map((b) => `${b.teamName}: ${b.effectiveSharePercent}%`).join(' | ')
        : `${m.effectiveSharePercent}%`,
    'سفارش‌های مستقیم': m.directOrdersCount,
    'فروش مستقیم (تومان)': Math.round(m.directSalesToman),
    'پورسانت پایه (تومان)': m.baseCommissionToman,
    'پاداش سرپرستی (تومان)': m.leadBonusToman,
    'پورسانت نهایی (تومان)': m.totalCommissionToman,
  }));
  const wsMembers = XLSX.utils.json_to_sheet(
    memberRows.length > 0 ? memberRows : [{ پیام: 'عضوی برای محاسبه یافت نشد' }]
  );
  wsMembers['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsMembers, 'پورسانت اعضا');

  // Sheet 3: جزئیات سفارش‌ها
  const orderRows = params.orders.map((o, idx) => ({
    ردیف: idx + 1,
    'دوره گزارش': params.periodLabel,
    'شماره پیش‌فاکتور': o.proformaNumber,
    'کد محصول': o.productCode,
    'نام مشتری': o.customerName,
    'وضعیت سفارش': o.statusLabel,
    'تیم بازرگانی': o.teamName,
    'کارشناس فروش': o.repName,
    'مبلغ سفارش (تومان)': Math.round(o.amountToman),
    'متراژ (مترمربع)': Math.round(o.areaM2),
    تیراژ: Math.round(o.quantity),
    'مشمول پورسانت': o.isEligible ? 'بله' : 'خیر',
    'برآورد پورسانت سفارش (تومان)': o.isEligible ? o.estimatedOrderCommission : 0,
    'تاریخ سفارش': o.orderDate,
  }));
  const wsOrders = XLSX.utils.json_to_sheet(
    orderRows.length > 0 ? orderRows : [{ پیام: 'سفارشی یافت نشد' }]
  );
  wsOrders['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsOrders, 'سفارش‌های بازرگانی');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `kartonyar-commercial-commissions-${stamp}.xlsx`);
}
