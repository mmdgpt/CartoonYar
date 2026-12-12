import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eraser,
  Factory,
  Layers,
  Lock,
  PackageCheck,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  PlanningManagementRecord,
  ProductionPlanRecord,
  ProductionStage,
  ProductionStatusTone,
} from '../types/productionPlanning';
import {
  ACTIVE_PRODUCTION_STAGES,
  ALL_PRODUCTION_MACHINES,
  MACHINE_GROUPS,
  filterOrdersForManagement,
  formatNumberFa,
  toPersianDigits,
  validatePlanningManagementSubmission,
} from '../utils/planningLogic';

interface PlanningManagementViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  initialOrderId?: string | null;
  onConsumeInitialOrder?: () => void;
  onSaveManagementRecord: (
    order: ProductionPlanRecord,
    stage: ProductionStage,
    selectedMachines: string[]
  ) => void;
  onQuickUpdateManagementStage: (recordId: string, nextStage: ProductionStage) => void;
  onDeleteManagementRecord: (recordId: string) => void;
  onNavigateToProductionPlanning: () => void;
}

const STAGE_UI: Record<
  ProductionStage,
  {
    stepNum: string;
    activeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  'ورق سازی': {
    stepNum: '۱',
    activeClass:
      'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]',
    Icon: Layers,
  },
  'کارتن سازی': {
    stepNum: '۲',
    activeClass:
      'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-200',
    Icon: Factory,
  },
  'تاییدیه بازرگانی': {
    stepNum: '۳',
    activeClass:
      'border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-500/20 dark:text-teal-200',
    Icon: ShieldCheck,
  },
  ارسال: {
    stepNum: '۴',
    activeClass:
      'border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200',
    Icon: Truck,
  },
  پایان: {
    stepNum: '۵',
    activeClass:
      'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200',
    Icon: PackageCheck,
  },
};

const TONE_BADGE_MAP: Record<
  ProductionStatusTone,
  {
    wrapper: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  green: {
    wrapper:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
    label: 'امکان تولید دارد',
    Icon: CheckCircle2,
  },
  amber: {
    wrapper:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300',
    label: 'امکان تولید دارد (نیاز به هماهنگی)',
    Icon: AlertTriangle,
  },
  red: {
    wrapper:
      'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
    label: 'امکان تولید ندارد',
    Icon: XCircle,
  },
};

function ReadOnlySpecBox({
  label,
  value,
  colSpan = '',
  highlight = false,
}: {
  label: string;
  value: string;
  colSpan?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-1 ${colSpan}`}>
      <span
        className={`text-[11.5px] font-medium ${
          highlight
            ? 'font-bold text-[#2563EB] dark:text-[#7BB1FF]'
            : 'text-[#64748B] dark:text-slate-400'
        }`}
      >
        {label}
      </span>
      <input
        type="text"
        value={toPersianDigits(value)}
        readOnly
        disabled
        aria-label={label}
        className={`h-9 w-full rounded-lg px-2.5 text-[12.5px] tabular-nums ${
          highlight
            ? 'border-2 border-[#589BFF] bg-[#EEF5FF] font-extrabold text-[#1D4ED8] cursor-not-allowed dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-white'
            : 'readonly-field font-semibold'
        }`}
      />
    </div>
  );
}

function formatPaperCombinationSummary(order: ProductionPlanRecord): string {
  const comp = order.pdfData.sheetSpecs.sheetComposition;
  const activeLayers = order.pdfData.sheetSpecs.layersTable
    .filter((l) => l.paperDescription && l.paperDescription !== '-')
    .map((l) => `${l.slotLabel}: ${l.paperDescription}`)
    .join(' | ');
  if (activeLayers && comp && comp !== '-') {
    return `${comp} — ${activeLayers}`;
  }
  return activeLayers || comp || '-';
}

export function PlanningManagementView({
  orders,
  managementRecords,
  initialOrderId,
  onConsumeInitialOrder,
  onSaveManagementRecord,
  onQuickUpdateManagementStage,
  onDeleteManagementRecord,
  onNavigateToProductionPlanning,
}: PlanningManagementViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedOrderId, setSelectedOrderId] = React.useState('');
  const [selectedStage, setSelectedStage] = React.useState<ProductionStage | ''>('');
  const [selectedMachines, setSelectedMachines] = React.useState<string[]>([]);
  const [editingRecordId, setEditingRecordId] = React.useState<string | null>(null);
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  const filteredOrders = React.useMemo(
    () => filterOrdersForManagement(orders, searchQuery),
    [orders, searchQuery]
  );

  const selectedOrder = React.useMemo(
    () => orders.find((o) => o.id === selectedOrderId) ?? null,
    [orders, selectedOrderId]
  );

  const handleSelectOrder = React.useCallback(
    (nextOrderId: string) => {
      setSelectedOrderId(nextOrderId);
      setValidationErrors([]);

      if (!nextOrderId) {
        setSelectedStage('');
        setSelectedMachines([]);
        setEditingRecordId(null);
        return;
      }

      const existing = managementRecords.find((r) => r.orderId === nextOrderId);
      if (existing) {
        setSelectedStage(existing.stage);
        setSelectedMachines(existing.selectedMachines);
        setEditingRecordId(existing.id);
      } else {
        setSelectedStage('');
        setSelectedMachines([]);
        setEditingRecordId(null);
      }
    },
    [managementRecords]
  );

  React.useEffect(() => {
    if (!initialOrderId) return;
    if (orders.some((o) => o.id === initialOrderId)) {
      setSearchQuery('');
      handleSelectOrder(initialOrderId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    onConsumeInitialOrder?.();
  }, [initialOrderId, orders, handleSelectOrder, onConsumeInitialOrder]);

  const handleToggleMachine = (machine: string) => {
    setValidationErrors([]);
    setSelectedMachines((prev) =>
      prev.includes(machine) ? prev.filter((item) => item !== machine) : [...prev, machine]
    );
  };

  const handleClearSelections = () => {
    setSelectedMachines([]);
    setValidationErrors([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validatePlanningManagementSubmission(
      selectedOrderId,
      selectedStage,
      selectedMachines
    );
    if (errors.length > 0 || !selectedOrder || !selectedStage) {
      setValidationErrors(
        errors.length > 0
          ? errors
          : ['انتخاب یکی از سفارش‌های ثبت‌شده در «برنامه ریزی تولید» الزامی است.']
      );
      return;
    }

    setValidationErrors([]);
    onSaveManagementRecord(selectedOrder, selectedStage, selectedMachines);
    setSelectedOrderId('');
    setSelectedStage('');
    setSelectedMachines([]);
    setEditingRecordId(null);
    setSearchQuery('');
  };

  const handleEditRecord = (record: PlanningManagementRecord) => {
    setSearchQuery('');
    setSelectedOrderId(record.orderId);
    setSelectedStage(record.stage);
    setSelectedMachines(record.selectedMachines);
    setEditingRecordId(record.id);
    setValidationErrors([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setSelectedOrderId('');
    setSelectedStage('');
    setSelectedMachines([]);
    setEditingRecordId(null);
    setValidationErrors([]);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* عنوان صفحه */}
      <div>
        <h1 className="text-[20px] font-extrabold text-slate-900 dark:text-white">
          مدیریت برنامه ریزی
        </h1>
        <p className="mt-1 text-xs text-[#8D9EB5]">
          انتخاب سفارش ثبت‌شده در «برنامه ریزی تولید»، تعیین موقعیت تولید و تخصیص ایستگاه‌ها و خطوط تولید (۱۸ گانه)
        </p>
      </div>

      {/* فرم مدیریت برنامه ریزی */}
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* انتخاب سفارش و نمایش مشخصات (فقط قابل نمایش / Read-Only) */}
        <section
          aria-label="انتخاب سفارش و نمایش مشخصات"
          className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                <ClipboardList className="h-4 w-4 text-[#589BFF]" />
                <span>انتخاب سفارش ثبت‌شده و مشخصات کلیدی</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#8D9EB5]">
                جستجو بر اساس شماره پیش‌فاکتور، کد محصول، نام مشتری یا نام کارتن و انتخاب سفارش از لیست
              </p>
            </div>

            {editingRecordId && (
              <div className="flex items-center gap-2">
                <span className="rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 py-1 text-xs font-bold text-[#2563EB] dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]">
                  در حال ویرایش ایستگاه‌های سفارش
                </span>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="rounded-md border border-[#EEEEEE] px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  انصراف
                </button>
              </div>
            )}
          </div>

          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-7 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                هنوز هیچ سفارشی در بخش «برنامه ریزی تولید» ثبت نشده است.
              </p>
              <button
                type="button"
                onClick={onNavigateToProductionPlanning}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5]"
              >
                <span>رفتن به صفحه «برنامه ریزی تولید»</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* جستجو و لیست انتخابی */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="management-order-search"
                    className="text-[12.5px] font-bold text-slate-800 dark:text-slate-200"
                  >
                    جستجوی سفارش
                  </label>
                  <div className="relative flex items-center">
                    <Search className="pointer-events-none absolute right-3 h-4 w-4 text-[#8D9EB5]" />
                    <input
                      id="management-order-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="جستجو با شماره پیش‌فاکتور، کد محصول، مشتری یا نام کارتن..."
                      className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="management-order-select"
                    className="text-[12.5px] font-bold text-slate-800 dark:text-slate-200"
                  >
                    انتخاب سفارش ثبت‌شده <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="management-order-select"
                    dir="rtl"
                    value={selectedOrderId}
                    onChange={(e) => handleSelectOrder(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-right text-[13px] font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">
                      — یکی از سفارش‌های ثبت‌شده را انتخاب کنید ({formatNumberFa(filteredOrders.length)} مورد) —
                    </option>
                    {filteredOrders.map((order) => {
                      const h = order.pdfData.headerSpecs;
                      return (
                        <option key={order.id} value={order.id}>
                          {`پیش‌فاکتور ${toPersianDigits(h.proformaNumber)} | کد ${toPersianDigits(h.productCode)} | ${h.customerName} — ${h.cartonName}`}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* خلاصه مشخصات کلیدی سفارش انتخاب‌شده (Read-Only) */}
              {selectedOrder && (
                <div
                  aria-label="خلاصه مشخصات کلیدی سفارش (فقط قابل مشاهده)"
                  className="rounded-xl border border-[#DCEBFF] bg-[#FAFCFF] p-4 dark:border-slate-700 dark:bg-slate-900/50"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E6EEF8] pb-2.5 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A5F] dark:text-[#93C5FD]">
                      <Lock className="h-3.5 w-3.5 text-[#589BFF]" />
                      <span>مشخصات کلیدی سفارش (فقط قابل نمایش)</span>
                    </span>

                    {(() => {
                      const badge = TONE_BADGE_MAP[selectedOrder.statusTone];
                      const BadgeIcon = badge.Icon;
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold ${badge.wrapper}`}
                        >
                          <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {badge.label} — {selectedOrder.subOption}
                          </span>
                        </span>
                      );
                    })()}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <ReadOnlySpecBox
                      label="کد محصول"
                      value={selectedOrder.pdfData.headerSpecs.productCode}
                      highlight
                    />
                    <ReadOnlySpecBox
                      label="شماره پیش‌فاکتور"
                      value={selectedOrder.pdfData.headerSpecs.proformaNumber}
                      highlight
                    />
                    <ReadOnlySpecBox
                      label="نام مشتری"
                      value={selectedOrder.pdfData.headerSpecs.customerName}
                    />
                    <ReadOnlySpecBox
                      label="تاریخ نیاز مشتری"
                      value={selectedOrder.customerRequiredDate}
                    />

                    <ReadOnlySpecBox
                      label="نام کارتن"
                      value={selectedOrder.pdfData.headerSpecs.cartonName}
                      colSpan="sm:col-span-2"
                    />
                    <ReadOnlySpecBox
                      label="تیراژ"
                      value={selectedOrder.pdfData.headerSpecs.requestedQty}
                    />
                    <ReadOnlySpecBox
                      label="تعداد ورق"
                      value={selectedOrder.pdfData.sheetSpecs.sheetCount}
                    />

                    <ReadOnlySpecBox
                      label="ابعاد ورق (طول × عرض)"
                      value={`${selectedOrder.pdfData.sheetSpecs.sheetLengthCm} × ${selectedOrder.pdfData.sheetSpecs.sheetWidthCm}`}
                    />
                    <ReadOnlySpecBox
                      label="وضعیت امکان تولید"
                      value={`${TONE_BADGE_MAP[selectedOrder.statusTone].label} (${selectedOrder.subOption})`}
                    />
                    <ReadOnlySpecBox
                      label="ترکیب کاغذ"
                      value={formatPaperCombinationSummary(selectedOrder)}
                      colSpan="sm:col-span-2"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* پنل مراحل مدیریت برنامه‌ریزی */}
        <section
          aria-label="مراحل مدیریت برنامه ریزی"
          className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
        >
          {validationErrors.length > 0 && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>لطفاً موارد اجباری زیر را تکمیل کنید:</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pr-5">
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* مرحله اول: موقعیت تولید */}
          <fieldset className="mb-6 rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
            <legend className="sr-only">مرحله اول: موقعیت تولید</legend>
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#589BFF] text-xs font-bold text-white">
                ۱
              </span>
              <span className="text-[14px] font-bold text-slate-900 dark:text-white">
                مرحله اول: موقعیت تولید <span className="text-rose-500">*</span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ACTIVE_PRODUCTION_STAGES.map((stage) => {
                const isSelected = selectedStage === stage;
                const ui = STAGE_UI[stage];
                const StageIcon = ui.Icon;
                return (
                  <label
                    key={stage}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border-2 px-4 py-3 transition-colors ${
                      isSelected
                        ? ui.activeClass
                        : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="management-production-stage"
                        value={stage}
                        checked={isSelected}
                        onChange={() => {
                          setSelectedStage(stage);
                          setValidationErrors([]);
                        }}
                        className="h-4 w-4 accent-[#589BFF]"
                      />
                      <div>
                        <span className="block text-[11px] opacity-75">مرحله {ui.stepNum}</span>
                        <span className="text-[13.5px] font-bold">{stage}</span>
                      </div>
                    </div>
                    <StageIcon className="h-5 w-5 shrink-0 opacity-85" />
                  </label>
                );
              })}
            </div>
            <p className="mt-2.5 text-[11px] text-[#64748B] dark:text-slate-400">
              پایان یافتن سفارش فقط پس از تکمیل تمام فیلدهای اجباری واحد «ارسال» ثبت می‌شود و سفارش به بخش «سفارشات پایان یافته» بازرگانی منتقل خواهد شد.
            </p>
          </fieldset>

          {/* مرحله دوم: لیست ۱۸ گانه چک‌باکس‌های خطوط و دستگاه‌های تولید */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
            <div>
              <h2 className="flex items-center gap-2 text-[14.5px] font-bold text-slate-900 dark:text-white">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#589BFF] text-xs font-bold text-white">
                  ۲
                </span>
                <SlidersHorizontal className="h-4 w-4 text-[#589BFF]" />
                <span>
                  مرحله دوم: انتخاب خطوط و دستگاه‌های تولید (۱۸ گانه) <span className="text-rose-500">*</span>
                </span>
              </h2>
              <p className="mt-0.5 text-xs text-[#8D9EB5]">
                حداقل یک ایستگاه یا دستگاه تولید را برای اجرای این سفارش انتخاب کنید.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                aria-live="polite"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 text-xs font-extrabold text-[#1D4ED8] tabular-nums dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
              >
                <span>موارد انتخاب‌شده:</span>
                <span>
                  {formatNumberFa(selectedMachines.length)} از {formatNumberFa(ALL_PRODUCTION_MACHINES.length)}
                </span>
              </span>

              <button
                type="button"
                onClick={handleClearSelections}
                disabled={selectedMachines.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 disabled:pointer-events-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/30 dark:hover:text-rose-300 transition-colors"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>پاک کردن انتخاب‌ها</span>
              </button>
            </div>
          </div>

          {/* ۴ گروه منطقی */}
          <div className="space-y-5">
            {MACHINE_GROUPS.map((group) => {
              const selectedInGroup = group.machines.filter((m) =>
                selectedMachines.includes(m)
              ).length;

              return (
                <fieldset
                  key={group.id}
                  className="rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40"
                >
                  <legend className="sr-only">{group.title}</legend>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[#589BFF]" />
                      <span className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                        {group.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#64748B] tabular-nums dark:text-slate-400">
                      {formatNumberFa(selectedInGroup)} / {formatNumberFa(group.machines.length)} انتخاب‌شده
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {group.machines.map((machine) => {
                      const checked = selectedMachines.includes(machine);
                      return (
                        <label
                          key={machine}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-4 py-3.5 transition-all select-none ${
                            checked
                              ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] shadow-xs ring-2 ring-[#589BFF]/15 dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-white'
                              : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleMachine(machine)}
                              className="h-4 w-4 rounded accent-[#589BFF] shrink-0"
                            />
                            <span className="text-[13.5px] font-bold truncate">{machine}</span>
                          </div>
                          {checked && (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#589BFF] text-white">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
            <p className="text-xs text-[#8D9EB5]">
              انتخاب سفارش، موقعیت تولید و حداقل یک ایستگاه از ۱۸ گزینه بالا برای ثبت الزامی است.
            </p>

            <button
              type="submit"
              className="flex h-10 items-center gap-2 rounded-lg bg-[#589BFF] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
            >
              <Save className="h-4 w-4" />
              <span>
                {editingRecordId ? 'به‌روزرسانی مدیریت برنامه ریزی' : 'ثبت مدیریت برنامه ریزی'}
              </span>
            </button>
          </div>
        </section>
      </form>

      {/* جدول پیگیری مدیریت برنامه ریزی */}
      <section
        aria-label="جدول پیگیری مدیریت برنامه ریزی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              لیست سفارش‌های برنامه‌ریزی‌شده، موقعیت و ایستگاه‌های تولید ({formatNumberFa(managementRecords.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              موقعیت تولید و تمامی خطوط و دستگاه‌های تیک‌خورده هر سفارش به همراه امکان تغییر سریع موقعیت و ویرایش مجدد نمایش داده می‌شود.
            </p>
          </div>
        </div>

        {managementRecords.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-7 text-center text-xs text-[#8D9EB5] dark:border-slate-700 dark:bg-slate-900/40">
            هنوز ایستگاهی برای سفارش‌ها ثبت نشده است. سفارش مورد نظر را انتخاب کرده، موقعیت تولید و خطوط تولید را مشخص کنید و روی «ثبت مدیریت برنامه ریزی» کلیک کنید.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold">تیراژ / تاریخ نیاز</th>
                  <th className="py-2.5 px-2 font-semibold">موقعیت تولید</th>
                  <th className="py-2.5 px-2 font-semibold">ایستگاه‌ها و دستگاه‌های انتخاب‌شده</th>
                  <th className="py-2.5 px-2 font-semibold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {managementRecords.map((record) => {
                  const linkedOrder =
                    orders.find((o) => o.id === record.orderId) ?? record.orderSnapshot;
                  const h = linkedOrder.pdfData.headerSpecs;
                  const s = linkedOrder.pdfData.sheetSpecs;
                  const isActive = record.id === editingRecordId;

                  return (
                    <tr
                      key={record.id}
                      onClick={() => handleEditRecord(record)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#EEF5FF]/70 dark:bg-[#589BFF]/10'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-2 whitespace-nowrap align-top">
                        <span className="block font-bold text-[#589BFF] tabular-nums">
                          {toPersianDigits(h.proformaNumber)} ({h.proformaType})
                        </span>
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          کد: {toPersianDigits(h.productCode)}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {h.customerName}
                        </span>
                        <span className="block max-w-[200px] truncate font-medium text-slate-700 dark:text-slate-200">
                          {h.cartonName}
                        </span>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap align-top tabular-nums">
                        <span className="block font-semibold text-slate-800 dark:text-slate-200">
                          تیراژ: {toPersianDigits(h.requestedQty)} | ورق: {toPersianDigits(s.sheetCount)}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          نیاز مشتری: {toPersianDigits(linkedOrder.customerRequiredDate)}
                        </span>
                      </td>

                      <td
                        className="py-3 px-2 whitespace-nowrap align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`موقعیت تولید سفارش ${h.productCode}`}
                          dir="rtl"
                          value={record.stage}
                          onChange={(e) => {
                            const nextStage = e.target.value as ProductionStage;
                            onQuickUpdateManagementStage(record.id, nextStage);
                            if (editingRecordId === record.id) {
                              setSelectedStage(nextStage);
                            }
                          }}
                          className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-2 text-right text-xs font-bold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {ACTIVE_PRODUCTION_STAGES.map((stage) => (
                            <option key={stage} value={stage}>
                              {stage}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-wrap gap-1.5 max-w-[440px]">
                          {record.selectedMachines.map((machine) => (
                            <span
                              key={machine}
                              className="inline-flex items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                            >
                              <Check className="h-3 w-3 shrink-0" />
                              <span>{machine}</span>
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="py-3 px-2 text-center whitespace-nowrap align-top">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditRecord(record);
                            }}
                            aria-label={`ویرایش ایستگاه‌های ${h.productCode}`}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 text-[11px] font-bold text-[#589BFF] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>ویرایش</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (editingRecordId === record.id) {
                                handleCancelEdit();
                              }
                              onDeleteManagementRecord(record.id);
                            }}
                            aria-label={`حذف ایستگاه‌های ${h.productCode}`}
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 text-rose-500 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
