import React from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Download,
  Layers,
  LayoutGrid,
  List,
  Maximize2,
  RotateCcw,
  Ruler,
  Search,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import type {
  PlanningManagementRecord,
  PlanningPriorityKey,
  ProductionPlanRecord,
  ProductionStage,
  ProductionStatusTone,
  SortDirection,
} from '../types/productionPlanning';
import {
  PRODUCTION_STAGES,
  filterOrdersForManagement,
  formatNumberFa,
  getDefaultSortDirectionForPriority,
  getOrderTotalAreaM2,
  getOrderWidthCm,
  normalizeDigits,
  parseNumericMetric,
  sortOrdersByPlanningPriority,
  toPersianDigits,
} from '../utils/planningLogic';

interface PlanningDashboardViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  canAccessManagement: boolean;
  canAccessProductionPlanning: boolean;
  onOpenOrderInManagement: (orderId: string) => void;
  onNavigateToPlanningManagement: () => void;
  onNavigateToProductionPlanning: () => void;
}

type StageFilterValue = 'all' | 'unassigned' | ProductionStage;
type FeasibilityFilterValue = 'all' | ProductionStatusTone;
type DisplayMode = 'table' | 'grouped_width';

interface PriorityOption {
  key: PlanningPriorityKey;
  indexLabel: string;
  label: string;
  shortLabel: string;
  ascLabel: string;
  descLabel: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const PRIORITY_OPTIONS: readonly PriorityOption[] = [
  {
    key: 'width',
    indexLabel: '۱',
    label: 'طبق عرض',
    shortLabel: 'عرض ورق',
    ascLabel: 'کمترین عرض به بیشترین',
    descLabel: 'بیشترین عرض به کمترین',
    Icon: Ruler,
  },
  {
    key: 'order_date',
    indexLabel: '۲',
    label: 'طبق تاریخ ثبت دستور تولید توسط بازرگانی',
    shortLabel: 'تاریخ ثبت بازرگانی',
    ascLabel: 'قدیمی‌ترین ثبت به جدیدترین',
    descLabel: 'جدیدترین ثبت به قدیمی‌ترین',
    Icon: Calendar,
  },
  {
    key: 'customer_required_date',
    indexLabel: '۳',
    label: 'طبق تاریخ نیاز مشتری',
    shortLabel: 'تاریخ نیاز مشتری',
    ascLabel: 'نزدیک‌ترین موعد به دیرترین',
    descLabel: 'دیرترین موعد به نزدیک‌ترین',
    Icon: CalendarClock,
  },
  {
    key: 'total_area',
    indexLabel: '۴',
    label: 'طبق متراژ کل',
    shortLabel: 'متراژ کل',
    ascLabel: 'کمترین متراژ به بیشترین',
    descLabel: 'بیشترین متراژ به کمترین',
    Icon: Maximize2,
  },
];

const FEASIBILITY_META: Record<
  ProductionStatusTone,
  {
    label: string;
    textClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  green: {
    label: 'امکان تولید دارد',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  amber: {
    label: 'نیاز به هماهنگی',
    textClass: 'text-amber-700 dark:text-amber-400',
    Icon: AlertTriangle,
  },
  red: {
    label: 'عدم امکان تولید',
    textClass: 'text-rose-700 dark:text-rose-400',
    Icon: XCircle,
  },
};

const STAGE_LABEL_CLASS: Record<StageFilterValue, string> = {
  all: 'text-slate-700 dark:text-slate-300',
  unassigned: 'text-slate-600 dark:text-slate-400',
  'ورق سازی': 'text-[#1D4ED8] dark:text-[#93C5FD]',
  'کارتن سازی': 'text-amber-700 dark:text-amber-300',
  'تاییدیه بازرگانی': 'text-teal-700 dark:text-teal-300',
  ارسال: 'text-indigo-700 dark:text-indigo-300',
  پایان: 'text-emerald-700 dark:text-emerald-300',
};

function formatWidthLabel(width: number | null): string {
  if (width === null) return 'نامشخص';
  return `${formatNumberFa(width, 1)} سم`;
}

function formatAreaLabel(area: number | null): string {
  if (area === null) return '-';
  return formatNumberFa(area, area % 1 === 0 ? 0 : 1);
}

function getCommercialDateDisplay(order: ProductionPlanRecord): string {
  const raw = order.pdfData.headerSpecs.orderDate?.trim();
  if (raw && raw !== '-' && raw !== '—') {
    return toPersianDigits(raw.replace(/,/g, '/'));
  }
  return toPersianDigits(order.extractedAt || '-');
}

export function PlanningDashboardView({
  orders,
  managementRecords,
  canAccessManagement,
  canAccessProductionPlanning,
  onOpenOrderInManagement,
  onNavigateToPlanningManagement,
  onNavigateToProductionPlanning,
}: PlanningDashboardViewProps) {
  const [priority, setPriority] = React.useState<PlanningPriorityKey>('width');
  const [sortDirection, setSortDirection] = React.useState<SortDirection>(
    getDefaultSortDirectionForPriority('width')
  );
  const [displayMode, setDisplayMode] = React.useState<DisplayMode>('table');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [stageFilter, setStageFilter] = React.useState<StageFilterValue>('all');
  const [feasibilityFilter, setFeasibilityFilter] = React.useState<FeasibilityFilterValue>('all');
  const [widthFilter, setWidthFilter] = React.useState<string>('all');

  const managementByOrderId = React.useMemo(() => {
    const map = new Map<string, PlanningManagementRecord>();
    for (const record of managementRecords) {
      map.set(record.orderId, record);
    }
    return map;
  }, [managementRecords]);

  // Unique available sheet widths across all orders for filtering & width distribution bar
  const widthBuckets = React.useMemo(() => {
    const map = new Map<string, { key: string; widthValue: number | null; count: number; totalArea: number }>();
    for (const order of orders) {
      const w = getOrderWidthCm(order);
      const key = w !== null ? String(w) : 'unknown';
      const area = getOrderTotalAreaM2(order) ?? 0;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalArea += area;
      } else {
        map.set(key, { key, widthValue: w, count: 1, totalArea: area });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.widthValue === null) return 1;
      if (b.widthValue === null) return -1;
      return b.widthValue - a.widthValue;
    });
  }, [orders]);

  // Stage breakdown across all orders
  const stageBreakdown = React.useMemo(() => {
    const counts: Record<Exclude<StageFilterValue, 'all'>, { count: number; totalArea: number }> = {
      unassigned: { count: 0, totalArea: 0 },
      'ورق سازی': { count: 0, totalArea: 0 },
      'کارتن سازی': { count: 0, totalArea: 0 },
      'تاییدیه بازرگانی': { count: 0, totalArea: 0 },
      ارسال: { count: 0, totalArea: 0 },
      پایان: { count: 0, totalArea: 0 },
    };
    for (const order of orders) {
      const mgmt = managementByOrderId.get(order.id);
      const key: Exclude<StageFilterValue, 'all'> = mgmt ? mgmt.stage : 'unassigned';
      counts[key].count += 1;
      counts[key].totalArea += getOrderTotalAreaM2(order) ?? 0;
    }
    return counts;
  }, [orders, managementByOrderId]);

  // Apply search + stage + feasibility + width filters, then sort by selected priority
  const prioritizedOrders = React.useMemo(() => {
    const queryNormalized = normalizeDigits(searchQuery).trim().toLowerCase();
    const baseSearched = queryNormalized
      ? orders.filter((order) => {
          if (filterOrdersForManagement([order], searchQuery).length > 0) return true;
          const w = getOrderWidthCm(order);
          const flute = normalizeDigits(order.pdfData.sheetSpecs.fluteType).toLowerCase();
          const comp = normalizeDigits(order.pdfData.sheetSpecs.sheetComposition).toLowerCase();
          return (
            (w !== null && String(w).includes(queryNormalized)) ||
            flute.includes(queryNormalized) ||
            comp.includes(queryNormalized)
          );
        })
      : orders;

    const filtered = baseSearched.filter((order) => {
      const mgmt = managementByOrderId.get(order.id);
      if (stageFilter === 'unassigned' && mgmt) return false;
      if (stageFilter !== 'all' && stageFilter !== 'unassigned' && mgmt?.stage !== stageFilter) {
        return false;
      }

      if (feasibilityFilter !== 'all' && order.statusTone !== feasibilityFilter) {
        return false;
      }

      if (widthFilter !== 'all') {
        const w = getOrderWidthCm(order);
        const wKey = w !== null ? String(w) : 'unknown';
        if (wKey !== widthFilter) return false;
      }

      return true;
    });

    return sortOrdersByPlanningPriority(filtered, priority, sortDirection);
  }, [
    orders,
    searchQuery,
    stageFilter,
    feasibilityFilter,
    widthFilter,
    managementByOrderId,
    priority,
    sortDirection,
  ]);

  // Grouped view buckets preserving the active priority order inside each width group
  const groupedByWidth = React.useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        widthValue: number | null;
        totalArea: number;
        totalSheets: number;
        items: Array<{ order: ProductionPlanRecord; rank: number }>;
      }
    >();

    prioritizedOrders.forEach((order, idx) => {
      const w = getOrderWidthCm(order);
      const key = w !== null ? String(w) : 'unknown';
      const area = getOrderTotalAreaM2(order) ?? 0;
      const sheets = parseNumericMetric(order.pdfData.sheetSpecs.sheetCount) ?? 0;
      const existing = groups.get(key);
      if (existing) {
        existing.totalArea += area;
        existing.totalSheets += sheets;
        existing.items.push({ order, rank: idx + 1 });
      } else {
        groups.set(key, {
          key,
          widthValue: w,
          totalArea: area,
          totalSheets: sheets,
          items: [{ order, rank: idx + 1 }],
        });
      }
    });

    return Array.from(groups.values()).sort((a, b) => {
      if (a.widthValue === null) return 1;
      if (b.widthValue === null) return -1;
      return sortDirection === 'asc'
        ? a.widthValue - b.widthValue
        : b.widthValue - a.widthValue;
    });
  }, [prioritizedOrders, sortDirection]);

  // Summary KPIs calculated over the filtered prioritized queue
  const summaryStats = React.useMemo(() => {
    let totalArea = 0;
    let totalSheets = 0;
    let greenCount = 0;
    let amberCount = 0;
    let redCount = 0;
    let unassignedCount = 0;
    let inProgressCount = 0;
    let doneCount = 0;

    for (const order of prioritizedOrders) {
      totalArea += getOrderTotalAreaM2(order) ?? 0;
      totalSheets += parseNumericMetric(order.pdfData.sheetSpecs.sheetCount) ?? 0;
      if (order.statusTone === 'green') greenCount += 1;
      else if (order.statusTone === 'amber') amberCount += 1;
      else redCount += 1;

      const mgmt = managementByOrderId.get(order.id);
      if (!mgmt) unassignedCount += 1;
      else if (mgmt.stage === 'پایان') doneCount += 1;
      else inProgressCount += 1;
    }

    const topWidthBucket = [...widthBuckets]
      .filter((b) => b.widthValue !== null)
      .sort((a, b) => b.totalArea - a.totalArea)[0];

    return {
      totalArea,
      totalSheets,
      greenCount,
      amberCount,
      redCount,
      unassignedCount,
      inProgressCount,
      doneCount,
      uniqueWidthsCount: widthBuckets.filter((b) => b.widthValue !== null).length,
      topWidthLabel: topWidthBucket ? formatWidthLabel(topWidthBucket.widthValue) : '-',
    };
  }, [prioritizedOrders, managementByOrderId, widthBuckets]);

  const activePriorityMeta =
    PRIORITY_OPTIONS.find((item) => item.key === priority) ?? PRIORITY_OPTIONS[0];

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    stageFilter !== 'all' ||
    feasibilityFilter !== 'all' ||
    widthFilter !== 'all';

  const handleSelectPriority = (next: PlanningPriorityKey) => {
    if (next === priority) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setPriority(next);
      setSortDirection(getDefaultSortDirectionForPriority(next));
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStageFilter('all');
    setFeasibilityFilter('all');
    setWidthFilter('all');
  };

  const handleExportExcel = () => {
    if (prioritizedOrders.length === 0) return;
    const rows = prioritizedOrders.map((order, idx) => {
      const h = order.pdfData.headerSpecs;
      const s = order.pdfData.sheetSpecs;
      const mgmt = managementByOrderId.get(order.id);
      const w = getOrderWidthCm(order);
      const area = getOrderTotalAreaM2(order);
      return {
        'اولویت': idx + 1,
        'شماره پیش‌فاکتور': h.proformaNumber,
        'کد محصول': h.productCode,
        'نام مشتری': h.customerName,
        'نام کارتن': h.cartonName,
        'عرض ورق (سانتی‌متر)': w ?? '-',
        'ابعاد ورق (طول×عرض)': `${s.sheetLengthCm} × ${s.sheetWidthCm}`,
        'فلوت / ترکیب': `${s.fluteType} / ${s.sheetComposition}`,
        'تاریخ ثبت دستور تولید (بازرگانی)': getCommercialDateDisplay(order),
        'تاریخ نیاز مشتری': order.customerRequiredDate || '-',
        'متراژ کل (مترمربع)': area ?? '-',
        'تعداد ورق': s.sheetCount,
        'تیراژ': h.requestedQty,
        'وضعیت امکان تولید': `${FEASIBILITY_META[order.statusTone].label} (${order.subOption})`,
        'موقعیت تولید': mgmt ? mgmt.stage : 'در انتظار تخصیص',
        'ایستگاه‌های انتخاب‌شده': mgmt ? mgmt.selectedMachines.join('، ') : '-',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'داشبورد برنامه ریزی');
    XLSX.writeFile(workbook, `planning-dashboard-${priority}.xlsx`);
  };

  const maxWidthArea = Math.max(
    1,
    ...widthBuckets.filter((b) => b.widthValue !== null).map((b) => b.totalArea)
  );
  const totalOrdersCount = Math.max(1, orders.length);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ صفحه */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-extrabold text-slate-900 dark:text-white">
            داشبورد اختصاصی برنامه ریزی
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            اولویت‌بندی منظم سفارش‌های بازرگانی بر اساس عرض، تاریخ ثبت، تاریخ نیاز مشتری و متراژ کل — با کلیک روی هر سفارش به مدیریت برنامه ریزی منتقل شوید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={prioritizedOrders.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5 text-[#589BFF]" />
            <span>خروجی اکسل صف فعلی</span>
          </button>

          {canAccessManagement && (
            <button
              type="button"
              onClick={onNavigateToPlanningManagement}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#589BFF] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#4288F5] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>مدیریت برنامه ریزی</span>
            </button>
          )}
        </div>
      </div>

      {/* نوار ۴ کارت KPI خلاصه وضعیت صف تولید */}
      <section
        aria-label="شاخص‌های کلیدی برنامه‌ریزی"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            سفارش‌های صف فعلی
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(prioritizedOrders.length)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">
              از {formatNumberFa(orders.length)} سفارش
            </span>
          </p>
          <p className="mt-2 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            <span>در انتظار تخصیص: {formatNumberFa(summaryStats.unassignedCount)}</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>در جریان: {formatNumberFa(summaryStats.inProgressCount)}</span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span>پایان: {formatNumberFa(summaryStats.doneCount)}</span>
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            مجموع متراژ کل
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(summaryStats.totalArea, summaryStats.totalArea % 1 === 0 ? 0 : 1)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">مترمربع</span>
          </p>
          <p className="mt-2 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            جمع تعداد ورق: {formatNumberFa(summaryStats.totalSheets)} برگ
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            آماده تولید (امکان تولید)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatNumberFa(summaryStats.greenCount)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">سفارش آماده</span>
          </p>
          <p className="mt-2 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            <span className="text-amber-700 dark:text-amber-400">
              نیاز به هماهنگی: {formatNumberFa(summaryStats.amberCount)}
            </span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-rose-700 dark:text-rose-400">
              توقف: {formatNumberFa(summaryStats.redCount)}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            تنوع عرض ورق (تجمیع خط ورق)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(summaryStats.uniqueWidthsCount)}
            <span className="mr-1.5 text-xs font-medium text-[#8D9EB5]">عرض یکتا</span>
          </p>
          <p className="mt-2 text-[11.5px] text-[#64748B] tabular-nums dark:text-slate-400">
            بیشترین حجم متراژ در عرض: <strong className="text-slate-800 dark:text-slate-200">{summaryStats.topWidthLabel}</strong>
          </p>
        </div>
      </section>

      {/* پنل اولویت‌بندی ۴گانه و فیلترهای عملیاتی */}
      <section
        aria-label="اولویت‌بندی و فیلتر سفارش‌ها"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        {/* ردیف ۱: انتخاب دسته اولویت‌بندی */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-4 dark:border-slate-800">
          <div className="space-y-1">
            <h2 className="text-[14.5px] font-bold text-slate-900 dark:text-white">
              دسته‌های اولویت‌بندی سفارش‌ها
            </h2>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
              معیار فعال: <strong className="text-[#1D4ED8] dark:text-[#93C5FD]">{activePriorityMeta.label}</strong> ({sortDirection === 'asc' ? activePriorityMeta.ascLabel : activePriorityMeta.descLabel})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-bold text-slate-700 hover:border-[#589BFF]/60 hover:text-[#1D4ED8] whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowDownUp className="h-3.5 w-3.5 text-[#589BFF]" />
              <span>
                {sortDirection === 'asc' ? activePriorityMeta.ascLabel : activePriorityMeta.descLabel}
              </span>
            </button>

            <div
              role="group"
              aria-label="حالت نمایش"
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
                onClick={() => setDisplayMode('grouped_width')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  displayMode === 'grouped_width'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#162033] dark:text-white'
                    : 'text-[#64748B] hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>گروه‌بندی عرض</span>
              </button>
            </div>
          </div>
        </div>

        {/* دکمه‌های ۴ دسته اولویت‌بندی */}
        <div
          role="tablist"
          aria-label="معیارهای اولویت‌بندی"
          className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {PRIORITY_OPTIONS.map((option) => {
            const isActive = priority === option.key;
            const Icon = option.Icon;
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectPriority(option.key)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-right transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF] ${
                  isActive
                    ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                    : 'border-[#E5E7EB] bg-[#FAFAFA] text-slate-700 hover:border-[#589BFF]/40 hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums ${
                      isActive
                        ? 'bg-[#589BFF] text-white'
                        : 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {option.indexLabel}
                  </span>
                  <span className="truncate text-xs font-bold">{option.label}</span>
                </span>
                <Icon className="h-4 w-4 shrink-0 opacity-80" />
              </button>
            );
          })}
        </div>

        {/* ردیف ۲: جستجو و فیلترهای سریع */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-2 lg:grid-cols-12 dark:border-slate-800">
          <div className="relative flex items-center lg:col-span-5">
            <Search className="pointer-events-none absolute right-3 h-4 w-4 text-[#8D9EB5]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="جستجوی سفارش در داشبورد"
              placeholder="جستجو با پیش‌فاکتور، کد محصول، مشتری، نام کارتن، عرض یا فلوت..."
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="فیلتر بر اساس عرض ورق"
              dir="rtl"
              value={widthFilter}
              onChange={(e) => setWidthFilter(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-right text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">همه عرض‌ها ({formatNumberFa(orders.length)})</option>
              {widthBuckets.map((bucket) => (
                <option key={bucket.key} value={bucket.key}>
                  {`${formatWidthLabel(bucket.widthValue)} (${formatNumberFa(bucket.count)} سفارش)`}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="فیلتر بر اساس موقعیت تولید"
              dir="rtl"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value as StageFilterValue)}
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-right text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">همه مراحل تولید</option>
              <option value="unassigned">
                در انتظار تخصیص ({formatNumberFa(stageBreakdown.unassigned.count)})
              </option>
              {PRODUCTION_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {`${stage} (${formatNumberFa(stageBreakdown[stage].count)})`}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              aria-label="فیلتر بر اساس وضعیت امکان تولید"
              dir="rtl"
              value={feasibilityFilter}
              onChange={(e) => setFeasibilityFilter(e.target.value as FeasibilityFilterValue)}
              className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-right text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">همه وضعیت‌های تولید</option>
              <option value="green">امکان تولید دارد</option>
              <option value="amber">نیاز به هماهنگی</option>
              <option value="red">عدم امکان تولید</option>
            </select>
          </div>

          <div className="flex items-center justify-end lg:col-span-1">
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              title="پاک کردن فیلترها"
              className="inline-flex h-10 w-full items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-bold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="lg:hidden">پاک کردن فیلترها</span>
            </button>
          </div>
        </div>
      </section>

      {/* تحلیل سریع توزیع عرض ورق و مراحل صف تولید (فقط زمانی که سفارشی وجود دارد) */}
      {orders.length > 0 && (
        <section
          aria-label="تحلیل توزیع عرض و مراحل تولید"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-stretch"
        >
          {/* توزیع بر اساس عرض ورق */}
          <div className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                تجمع سفارش‌ها بر اساس عرض ورق
              </h3>
              <span className="text-[11px] text-[#8D9EB5]">
                کلیک روی هر عرض برای فیلتر فوری
              </span>
            </div>

            {widthBuckets.filter((b) => b.widthValue !== null).length === 0 ? (
              <p className="text-xs text-[#8D9EB5]">عرض ورقی برای نمایش ثبت نشده است.</p>
            ) : (
              <div className="space-y-2">
                {widthBuckets
                  .filter((b) => b.widthValue !== null)
                  .slice(0, 6)
                  .map((bucket) => {
                    const isSelected = widthFilter === bucket.key;
                    const pct = Math.max(8, Math.round((bucket.totalArea / maxWidthArea) * 100));
                    return (
                      <button
                        key={bucket.key}
                        type="button"
                        onClick={() =>
                          setWidthFilter((prev) => (prev === bucket.key ? 'all' : bucket.key))
                        }
                        className={`w-full rounded-lg px-2.5 py-2 text-right transition-colors ${
                          isSelected
                            ? 'bg-[#EEF5FF] dark:bg-[#589BFF]/15'
                            : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                          <span
                            className={`font-bold ${
                              isSelected
                                ? 'text-[#1D4ED8] dark:text-[#93C5FD]'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            عرض {formatWidthLabel(bucket.widthValue)}
                          </span>
                          <span className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                            {formatNumberFa(bucket.count)} سفارش · {formatAreaLabel(bucket.totalArea)} مترمربع
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isSelected ? 'bg-[#1D4ED8] dark:bg-[#7BB1FF]' : 'bg-[#589BFF]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          {/* تفکیک مراحل اجرایی صف تولید */}
          <div className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                توزیع سفارش‌ها در مراحل تولید
              </h3>
              <span className="text-[11px] text-[#8D9EB5]">
                کلیک روی هر مرحله برای فیلتر
              </span>
            </div>

            <div className="space-y-2">
              {(
                [
                  { key: 'unassigned', label: 'در انتظار تخصیص (برنامه‌ریزی‌نشده)', barClass: 'bg-slate-400' },
                  { key: 'ورق سازی', label: 'ورق سازی', barClass: 'bg-[#589BFF]' },
                  { key: 'کارتن سازی', label: 'کارتن سازی', barClass: 'bg-amber-500' },
                  { key: 'تاییدیه بازرگانی', label: 'تاییدیه بازرگانی', barClass: 'bg-teal-500' },
                  { key: 'ارسال', label: 'ارسال', barClass: 'bg-indigo-500' },
                  { key: 'پایان', label: 'پایان', barClass: 'bg-emerald-500' },
                ] as const
              ).map((item) => {
                const stat = stageBreakdown[item.key];
                const isSelected = stageFilter === item.key;
                const pct = Math.round((stat.count / totalOrdersCount) * 100);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() =>
                      setStageFilter((prev) => (prev === item.key ? 'all' : item.key))
                    }
                    className={`w-full rounded-lg px-2.5 py-2 text-right transition-colors ${
                      isSelected
                        ? 'bg-[#EEF5FF] dark:bg-[#589BFF]/15'
                        : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span
                        className={`font-bold ${
                          isSelected
                            ? 'text-[#1D4ED8] dark:text-[#93C5FD]'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                        {formatNumberFa(stat.count)} سفارش ({formatNumberFa(pct)}٪) ·{' '}
                        {formatAreaLabel(stat.totalArea)} مترمربع
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${item.barClass}`}
                        style={{ width: `${stat.count > 0 ? Math.max(6, pct) : 0}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* جدول اصلی یا نمای گروه‌بندی‌شده بر اساس عرض */}
      <section
        aria-label="لیست سفارش‌های اولویت‌بندی‌شده"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              صف اولویت‌بندی‌شده سفارش‌ها ({formatNumberFa(prioritizedOrders.length)} مورد)
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              روی هر سفارش کلیک کنید تا مستقیماً همان سفارش در صفحه «مدیریت برنامه ریزی» برای تخصیص ایستگاه‌ها و موقعیت تولید باز شود.
            </p>
          </div>
        </div>

        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <Layers className="h-8 w-8 text-[#589BFF]" />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                هنوز سفارشی در بخش بازرگانی ثبت نشده است
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                پس از ثبت دستور تولید در بخش «بازرگانی / برنامه ریزی تولید»، سفارش‌ها به صورت خودکار و اولویت‌بندی‌شده در این داشبورد نمایش داده می‌شوند.
              </p>
            </div>
            {canAccessProductionPlanning && (
              <button
                type="button"
                onClick={onNavigateToProductionPlanning}
                className="mt-1 inline-flex h-9 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#4288F5]"
              >
                <span>رفتن به «برنامه ریزی تولید»</span>
              </button>
            )}
          </div>
        ) : prioritizedOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-6 py-9 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              هیچ سفارشی با فیلترهای فعلی مطابقت ندارد.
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-2 font-bold whitespace-nowrap">اولویت</th>
                  <th className="py-2.5 px-2 font-bold whitespace-nowrap">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-bold">مشتری و کارتن</th>
                  <th
                    className={`py-2.5 px-2 font-bold whitespace-nowrap ${
                      priority === 'width'
                        ? 'bg-[#EEF5FF]/70 text-[#1D4ED8] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                        : ''
                    }`}
                  >
                    عرض ورق
                  </th>
                  <th
                    className={`py-2.5 px-2 font-bold whitespace-nowrap ${
                      priority === 'order_date'
                        ? 'bg-[#EEF5FF]/70 text-[#1D4ED8] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                        : ''
                    }`}
                  >
                    تاریخ ثبت بازرگانی
                  </th>
                  <th
                    className={`py-2.5 px-2 font-bold whitespace-nowrap ${
                      priority === 'customer_required_date'
                        ? 'bg-[#EEF5FF]/70 text-[#1D4ED8] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                        : ''
                    }`}
                  >
                    تاریخ نیاز مشتری
                  </th>
                  <th
                    className={`py-2.5 px-2 font-bold whitespace-nowrap ${
                      priority === 'total_area'
                        ? 'bg-[#EEF5FF]/70 text-[#1D4ED8] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]'
                        : ''
                    }`}
                  >
                    متراژ کل (مترمربع)
                  </th>
                  <th className="py-2.5 px-2 font-bold whitespace-nowrap">وضعیت و موقعیت</th>
                  <th className="py-2.5 px-2 font-bold text-left whitespace-nowrap">ورود به مدیریت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {prioritizedOrders.map((order, idx) => {
                  const h = order.pdfData.headerSpecs;
                  const s = order.pdfData.sheetSpecs;
                  const mgmt = managementByOrderId.get(order.id);
                  const widthCm = getOrderWidthCm(order);
                  const totalArea = getOrderTotalAreaM2(order);
                  const feasibility = FEASIBILITY_META[order.statusTone];
                  const FeasIcon = feasibility.Icon;
                  const stageKey: StageFilterValue = mgmt ? mgmt.stage : 'unassigned';

                  return (
                    <tr
                      key={order.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`باز کردن سفارش ${h.proformaNumber} در مدیریت برنامه ریزی`}
                      onClick={() => onOpenOrderInManagement(order.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenOrderInManagement(order.id);
                        }
                      }}
                      className="group cursor-pointer transition-colors hover:bg-[#F5F9FF] focus-visible:bg-[#EEF5FF] focus-visible:outline-none dark:hover:bg-slate-800/60"
                    >
                      <td className="py-3 px-2 align-middle whitespace-nowrap tabular-nums">
                        <span className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-[#F1F5F9] px-1.5 text-[11px] font-extrabold text-slate-700 group-hover:bg-[#589BFF] group-hover:text-white dark:bg-slate-800 dark:text-slate-300">
                          {formatNumberFa(idx + 1)}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle whitespace-nowrap tabular-nums">
                        <span className="block font-extrabold text-[#1D4ED8] dark:text-[#7BB1FF]">
                          {toPersianDigits(h.proformaNumber)}
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          کد: {toPersianDigits(h.productCode)}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {h.customerName}
                        </span>
                        <span className="block max-w-[260px] truncate text-[11.5px] text-slate-700 dark:text-slate-300">
                          {h.cartonName}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#8D9EB5] tabular-nums">
                          {`فلوت ${toPersianDigits(s.fluteType)} · ${toPersianDigits(s.layerCount)} · تیراژ ${toPersianDigits(h.requestedQty)}`}
                        </span>
                      </td>

                      <td
                        className={`py-3 px-2 align-middle whitespace-nowrap tabular-nums ${
                          priority === 'width'
                            ? 'bg-[#EEF5FF]/50 font-extrabold text-[#1D4ED8] dark:bg-[#589BFF]/10 dark:text-[#93C5FD]'
                            : 'font-bold text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span className="block">{formatWidthLabel(widthCm)}</span>
                        <span className="text-[11px] font-normal text-[#8D9EB5]">
                          {toPersianDigits(s.sheetLengthCm)} × {toPersianDigits(s.sheetWidthCm)}
                        </span>
                      </td>

                      <td
                        className={`py-3 px-2 align-middle whitespace-nowrap tabular-nums ${
                          priority === 'order_date'
                            ? 'bg-[#EEF5FF]/50 font-extrabold text-[#1D4ED8] dark:bg-[#589BFF]/10 dark:text-[#93C5FD]'
                            : 'font-semibold text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {getCommercialDateDisplay(order)}
                      </td>

                      <td
                        className={`py-3 px-2 align-middle whitespace-nowrap tabular-nums ${
                          priority === 'customer_required_date'
                            ? 'bg-[#EEF5FF]/50 font-extrabold text-[#1D4ED8] dark:bg-[#589BFF]/10 dark:text-[#93C5FD]'
                            : 'font-semibold text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {toPersianDigits(order.customerRequiredDate || h.formRequiredDate || '-')}
                      </td>

                      <td
                        className={`py-3 px-2 align-middle whitespace-nowrap tabular-nums ${
                          priority === 'total_area'
                            ? 'bg-[#EEF5FF]/50 font-extrabold text-[#1D4ED8] dark:bg-[#589BFF]/10 dark:text-[#93C5FD]'
                            : 'font-bold text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span className="block">{formatAreaLabel(totalArea)}</span>
                        <span className="text-[11px] font-normal text-[#8D9EB5]">
                          ورق: {toPersianDigits(s.sheetCount)}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-middle whitespace-nowrap">
                        <div className={`flex items-center gap-1 text-[11.5px] font-bold ${feasibility.textClass}`}>
                          <FeasIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>{order.subOption}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                          <span className={`font-bold ${STAGE_LABEL_CLASS[stageKey]}`}>
                            {mgmt ? mgmt.stage : 'در انتظار تخصیص'}
                          </span>
                          {mgmt && mgmt.selectedMachines.length > 0 && (
                            <>
                              <span className="mx-1 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {formatNumberFa(mgmt.selectedMachines.length)} ایستگاه
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-2 align-middle text-left whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#589BFF] group-hover:text-[#1D4ED8] dark:text-[#7BB1FF]">
                          <span>برنامه‌ریزی</span>
                          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* نمای گروه‌بندی‌شده بر اساس عرض ورق */
          <div className="divide-y divide-[#EEEEEE] dark:divide-slate-800">
            {groupedByWidth.map((group) => (
              <div key={group.key} className="py-4 first:pt-0 last:pb-0">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 tabular-nums dark:text-white">
                    <Ruler className="h-4 w-4 text-[#589BFF]" />
                    <span>عرض {formatWidthLabel(group.widthValue)}</span>
                  </div>
                  <div className="text-xs text-[#64748B] tabular-nums dark:text-slate-400">
                    <span>{formatNumberFa(group.items.length)} سفارش</span>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span>متراژ گروه: {formatAreaLabel(group.totalArea)} مترمربع</span>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                    <span>جمع ورق: {formatNumberFa(group.totalSheets)}</span>
                  </div>
                </div>

                <div className="divide-y divide-[#F3F3F3] border-t border-[#F3F3F3] dark:divide-slate-800 dark:border-slate-800">
                  {group.items.map(({ order, rank }) => {
                    const h = order.pdfData.headerSpecs;
                    const mgmt = managementByOrderId.get(order.id);
                    const totalArea = getOrderTotalAreaM2(order);
                    const feasibility = FEASIBILITY_META[order.statusTone];
                    const FeasIcon = feasibility.Icon;
                    const stageKey: StageFilterValue = mgmt ? mgmt.stage : 'unassigned';

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => onOpenOrderInManagement(order.id)}
                        className="group flex w-full flex-wrap items-center justify-between gap-3 px-2 py-3 text-right transition-colors hover:bg-[#F5F9FF] dark:hover:bg-slate-800/50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-md bg-[#F1F5F9] px-1.5 text-[11px] font-extrabold text-slate-700 tabular-nums group-hover:bg-[#589BFF] group-hover:text-white dark:bg-slate-800 dark:text-slate-300">
                            {formatNumberFa(rank)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#7BB1FF]">
                                پیش‌فاکتور {toPersianDigits(h.proformaNumber)}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="font-bold text-slate-900 dark:text-white">
                                {h.customerName}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span className="truncate text-slate-600 dark:text-slate-300">
                                {h.cartonName}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                              <span>ثبت بازرگانی: {getCommercialDateDisplay(order)}</span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span>نیاز مشتری: {toPersianDigits(order.customerRequiredDate || '-')}</span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                              <span>متراژ کل: {formatAreaLabel(totalArea)} مترمربع</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-xs shrink-0">
                          <span className={`inline-flex items-center gap-1 font-bold ${feasibility.textClass}`}>
                            <FeasIcon className="h-3.5 w-3.5" />
                            <span>{order.subOption}</span>
                          </span>
                          <span className={`font-bold ${STAGE_LABEL_CLASS[stageKey]}`}>
                            {mgmt ? mgmt.stage : 'در انتظار تخصیص'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-bold text-[#589BFF] group-hover:text-[#1D4ED8] dark:text-[#7BB1FF]">
                            <span>مدیریت</span>
                            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
