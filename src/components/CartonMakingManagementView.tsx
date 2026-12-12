import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  Cog,
  Factory,
  Lock,
  Save,
  Search,
} from 'lucide-react';
import type {
  CartonUnitExecution,
  CartonWorkStatus,
  DualOptionState,
  PlanningManagementRecord,
  ProductionPlanRecord,
  UnitExecutionMap,
} from '../types/productionPlanning';
import {
  CARTON_WORK_STATUSES,
  filterOrdersForManagement,
  formatNumberFa,
  getMachinesForUnit,
  getRecordsForUnitStage,
  toPersianDigits,
  validateCartonExecution,
} from '../utils/planningLogic';
import { UnitDualIndicatorRow, UnitReadOnlyField } from './UnitFieldPrimitives';

interface CartonMakingManagementViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  onSaveCartonExecution: (
    record: PlanningManagementRecord,
    execution: Omit<CartonUnitExecution, 'updatedAt'>,
    advanceToShipping?: boolean
  ) => void;
  onNavigateToPlanningManagement: () => void;
}

const CARTON_STATUS_BADGE: Record<CartonWorkStatus, string> = {
  'در انتظار تبدیل':
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'در حال چاپ و تبدیل':
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
  'کارتن‌سازی تکمیل شد':
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
};

export function CartonMakingManagementView({
  orders,
  managementRecords,
  unitExecutions,
  onSaveCartonExecution,
  onNavigateToPlanningManagement,
}: CartonMakingManagementViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRecordId, setSelectedRecordId] = React.useState<string>('');

  const cartonRecords = React.useMemo(
    () => getRecordsForUnitStage(managementRecords, 'کارتن سازی'),
    [managementRecords]
  );

  const enrichedRecords = React.useMemo(() => {
    return cartonRecords.map((record) => {
      const linkedOrder = orders.find((o) => o.id === record.orderId) ?? record.orderSnapshot;
      return { record, linkedOrder, pdfData: linkedOrder.pdfData };
    });
  }, [cartonRecords, orders]);

  const filteredRecords = React.useMemo(
    () => filterOrdersForManagement(enrichedRecords, searchQuery),
    [enrichedRecords, searchQuery]
  );

  React.useEffect(() => {
    if (filteredRecords.length === 0) {
      setSelectedRecordId('');
      return;
    }
    const stillExists = filteredRecords.some((item) => item.record.id === selectedRecordId);
    if (!stillExists) {
      setSelectedRecordId(filteredRecords[0].record.id);
    }
  }, [filteredRecords, selectedRecordId]);

  const activeEntry = React.useMemo(
    () => filteredRecords.find((item) => item.record.id === selectedRecordId) ?? null,
    [filteredRecords, selectedRecordId]
  );

  const [status, setStatus] = React.useState<CartonWorkStatus>('در انتظار تبدیل');
  const [completedMachines, setCompletedMachines] = React.useState<string[]>([]);
  const [producedCartonCount, setProducedCartonCount] = React.useState('');
  const [packedPalletCount, setPackedPalletCount] = React.useState('');
  const [supervisorName, setSupervisorName] = React.useState('');
  const [unitNotes, setUnitNotes] = React.useState('');
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!activeEntry) return;
    const saved = unitExecutions[activeEntry.record.orderId]?.carton;
    setStatus(saved?.status ?? 'در انتظار تبدیل');
    setCompletedMachines(saved?.completedMachines ?? []);
    setProducedCartonCount(saved?.producedCartonCount ?? '');
    setPackedPalletCount(saved?.packedPalletCount ?? '');
    setSupervisorName(saved?.supervisorName ?? '');
    setUnitNotes(saved?.unitNotes ?? '');
    setValidationErrors([]);
  }, [activeEntry, unitExecutions]);

  const statusCounts = React.useMemo(() => {
    let running = 0;
    let done = 0;
    for (const item of cartonRecords) {
      const st = unitExecutions[item.orderId]?.carton?.status ?? 'در انتظار تبدیل';
      if (st === 'کارتن‌سازی تکمیل شد') done += 1;
      else if (st === 'در حال چاپ و تبدیل') running += 1;
    }
    return { running, done };
  }, [cartonRecords, unitExecutions]);

  const toggleCompletedMachine = (machine: string) => {
    setValidationErrors([]);
    setCompletedMachines((prev) =>
      prev.includes(machine) ? prev.filter((item) => item !== machine) : [...prev, machine]
    );
  };

  const handleSave = (
    e: React.FormEvent,
    requiredStations: readonly string[],
    advanceToShipping = false
  ) => {
    e.preventDefault();
    if (!activeEntry) return;

    const payload: Omit<CartonUnitExecution, 'updatedAt'> = {
      status: advanceToShipping ? 'کارتن‌سازی تکمیل شد' : status,
      completedMachines,
      producedCartonCount: producedCartonCount.trim(),
      packedPalletCount: packedPalletCount.trim(),
      supervisorName: supervisorName.trim(),
      unitNotes: unitNotes.trim(),
    };

    const errors = validateCartonExecution(payload, requiredStations, advanceToShipping);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    onSaveCartonExecution(activeEntry.record, payload, advanceToShipping);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* عنوان صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Factory className="h-5 w-5 text-[#589BFF]" />
            <span>مدیریت کارتن سازی</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            سفارش‌های ارجاع‌شده به واحد تبدیل و کارتن‌سازی، مشخصات کلیشه و قالب و پیگیری ایستگاه‌های تخصیص‌داده‌شده
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 py-1.5 font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
            کل در صف کارتن‌سازی: {formatNumberFa(cartonRecords.length)}
          </span>
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
            در حال چاپ و تبدیل: {formatNumberFa(statusCounts.running)}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
            تکمیل‌شده: {formatNumberFa(statusCounts.done)}
          </span>
        </div>
      </div>

      {/* جدول سفارش‌های فعال در واحد کارتن‌سازی */}
      <section
        aria-label="سفارش‌های ارسالی به واحد کارتن سازی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              سفارش‌های فعال در واحد کارتن سازی ({formatNumberFa(filteredRecords.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              برای مشاهده مشخصات کلیشه، قالب، عملیات تبدیل و تیک زدن ایستگاه‌های تکمیل‌شده روی سفارش کلیک کنید.
            </p>
          </div>

          {cartonRecords.length > 0 && (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#8D9EB5]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو با پیش‌فاکتور، کد، مشتری..."
                className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          )}
        </div>

        {cartonRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              در حال حاضر هیچ سفارشی از «مدیریت برنامه ریزی» یا «ورق سازی» در مرحله «کارتن سازی» قرار ندارد.
            </p>
            <button
              type="button"
              onClick={onNavigateToPlanningManagement}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5]"
            >
              <span>رفتن به «مدیریت برنامه ریزی»</span>
            </button>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCEBFF] p-6 text-center text-xs text-[#8D9EB5]">
            سفارشی با عبارت جستجو‌شده در واحد کارتن‌سازی پیدا نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold">تیراژ / قالب</th>
                  <th className="py-2.5 px-2 font-semibold">ایستگاه‌های تبدیل و پیشرفت</th>
                  <th className="py-2.5 px-2 font-semibold">وضعیت کارتن‌سازی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredRecords.map(({ record, linkedOrder }) => {
                  const h = linkedOrder.pdfData.headerSpecs;
                  const c = linkedOrder.pdfData.conversionSpecs;
                  const unitMachines = getMachinesForUnit(record.selectedMachines, 'carton');
                  const machinesToShow = unitMachines.length > 0 ? unitMachines : record.selectedMachines;
                  const savedCarton = unitExecutions[record.orderId]?.carton;
                  const doneCount = machinesToShow.filter((m) =>
                    savedCarton?.completedMachines?.includes(m)
                  ).length;
                  const rowStatus: CartonWorkStatus = savedCarton?.status ?? 'در انتظار تبدیل';
                  const isActive = record.id === selectedRecordId;

                  return (
                    <tr
                      key={record.id}
                      onClick={() => setSelectedRecordId(record.id)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#EEF5FF]/80 dark:bg-[#589BFF]/15'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="block font-bold text-[#589BFF] tabular-nums">
                          {toPersianDigits(h.proformaNumber)} ({h.proformaType})
                        </span>
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                          کد: {toPersianDigits(h.productCode)}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {h.customerName}
                        </span>
                        <span className="block max-w-[190px] truncate text-slate-600 dark:text-slate-300">
                          {h.cartonName}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-bold text-slate-800 dark:text-slate-200">
                          تیراژ: {toPersianDigits(h.requestedQty)}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          قالب: {toPersianDigits(c.dieCode)} ({c.dieType})
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap items-center gap-1 max-w-[290px]">
                          {machinesToShow.map((m) => {
                            const isDone = savedCarton?.completedMachines?.includes(m);
                            return (
                              <span
                                key={m}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                                  isDone
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200'
                                    : 'border-[#DCEBFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]'
                                }`}
                              >
                                {isDone && <Check className="h-3 w-3" />}
                                <span>{m}</span>
                              </span>
                            );
                          })}
                          <span className="text-[11px] font-semibold text-[#64748B] tabular-nums mr-1">
                            ({formatNumberFa(doneCount)}/{formatNumberFa(machinesToShow.length)})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-bold ${CARTON_STATUS_BADGE[rowStatus]}`}
                        >
                          {rowStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* جزئیات فنی واحد تبدیل + فرم مدیریت کارتن‌سازی */}
      {activeEntry && (() => {
        const { record, linkedOrder } = activeEntry;
        const h = linkedOrder.pdfData.headerSpecs;
        const s = linkedOrder.pdfData.sheetSpecs;
        const c = linkedOrder.pdfData.conversionSpecs;
        const p = linkedOrder.pdfData.packagingAndFooter;
        const ops = c.operationStates;
        const sheetReport = unitExecutions[record.orderId]?.sheet;

        const printState: DualOptionState = ops ? ops.print : c.hasPrint ? 'first' : 'second';
        const glueState: DualOptionState = ops
          ? ops.glueOrStaple
          : c.glueOrStaple === '-'
            ? 'none'
            : c.glueOrStaple === 'منگنه'
              ? 'second'
              : 'first';
        const mohammadLogoState: DualOptionState = ops
          ? ops.mohammadLogo
          : c.hasMohammadLogo
            ? 'first'
            : 'second';
        const standardMarkState: DualOptionState = ops
          ? ops.standardMark
          : c.hasStandardMark
            ? 'first'
            : 'second';
        const handleState: DualOptionState = ops ? ops.handle : c.hasHandle ? 'first' : 'second';
        const punchState: DualOptionState = ops ? ops.punch : c.hasPunch ? 'first' : 'second';

        const conversionMachines = getMachinesForUnit(record.selectedMachines, 'carton');
        const stationChecklist =
          conversionMachines.length > 0 ? conversionMachines : record.selectedMachines;

        return (
          <div className="space-y-5">
            {/* مشخصات اختصاصی واحد تبدیل و بسته‌بندی (Read-Only) */}
            <section
              aria-label="اطلاعات فنی ارسال‌شده به واحد کارتن سازی"
              className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <Cog className="h-4 w-4 text-[#589BFF]" />
                  <span>
                    اطلاعات مورد نیاز واحد کارتن‌سازی و تبدیل — پیش‌فاکتور {toPersianDigits(h.proformaNumber)} ({h.customerName})
                  </span>
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-3 w-3 text-[#589BFF]" />
                  <span>ارسال‌شده از برنامه‌ریزی (فقط قابل مشاهده)</span>
                </span>
              </div>

              {c.newClicheWarning.trim() !== '' && (
                <div
                  role="note"
                  className="mb-4 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{toPersianDigits(c.newClicheWarning)}</span>
                </div>
              )}

              {/* مشخصات پایه سفارش و ابعاد */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <UnitReadOnlyField label="کد محصول" value={h.productCode} highlight />
                <UnitReadOnlyField label="شماره پیش‌فاکتور" value={h.proformaNumber} highlight />
                <UnitReadOnlyField label="نام کارتن" value={h.cartonName} colSpan="sm:col-span-2" />
                <UnitReadOnlyField label="تیراژ درخواست" value={h.requestedQty} />
                <UnitReadOnlyField label="تعداد ورق" value={s.sheetCount} />
                <UnitReadOnlyField label="ابعاد ورق (طول × عرض)" value={`${s.sheetLengthCm} × ${s.sheetWidthCm}`} />
                <UnitReadOnlyField label="تاریخ نیاز مشتری" value={linkedOrder.customerRequiredDate} />
                <UnitReadOnlyField label="کد قالب" value={c.dieCode} highlight />
                <UnitReadOnlyField label="نوع قالب" value={c.dieType} />
                <UnitReadOnlyField label="تعداد در بسته" value={p.unitsPerPack} />
                <UnitReadOnlyField label="پالت کشی" value={p.hasPalletizing ? 'دارد' : 'ندارد'} />
              </div>

              {sheetReport && (sheetReport.producedSheetCount || sheetReport.unitNotes) && (
                <div className="mt-4 rounded-lg border border-[#DCEBFF] bg-[#F8FBFF] px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200">
                  <span className="font-bold text-[#1D4ED8] dark:text-[#93C5FD]">گزارش تحویل واحد ورق‌سازی: </span>
                  {sheetReport.producedSheetCount && (
                    <span className="ml-3">ورق تولیدشده: <strong>{toPersianDigits(sheetReport.producedSheetCount)}</strong></span>
                  )}
                  {sheetReport.wasteSheetCount && (
                    <span className="ml-3">ضایعات: <strong>{toPersianDigits(sheetReport.wasteSheetCount)}</strong></span>
                  )}
                  {sheetReport.unitNotes && <span>— {sheetReport.unitNotes}</span>}
                </div>
              )}

              {/* جداول کلیشه لت اول و لت دوم */}
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F3F3F3] pt-4 xl:grid-cols-2 dark:border-slate-800">
                <div>
                  <h3 className="mb-2 text-xs font-bold text-[#589BFF]">جدول کد کلیشه و رنگ لت اول</h3>
                  <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
                    <table className="w-full text-center text-xs tabular-nums">
                      <thead>
                        <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                          <th className="py-2 px-2 text-right font-semibold">عنوان</th>
                          {c.clicheColumns.map((col) => (
                            <th key={col.columnNumber} className="py-2 px-2 font-semibold">
                              ستون {toPersianDigits(col.columnNumber)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                        <tr className="bg-white dark:bg-[#162033]">
                          <td className="py-2 px-2 text-right font-bold">کد کلیشه</td>
                          {c.clicheColumns.map((col) => (
                            <td key={col.columnNumber} className="py-2 px-2 font-bold">
                              {toPersianDigits(col.clicheCode)}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-white dark:bg-[#162033]">
                          <td className="py-2 px-2 text-right font-bold">رنگ</td>
                          {c.clicheColumns.map((col) => (
                            <td key={col.columnNumber} className="py-2 px-2 font-semibold text-[#1D4ED8] dark:text-[#7BB1FF]">
                              {toPersianDigits(col.colorName)}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-xs font-bold text-[#589BFF]">جدول کلیشه لت دوم و رنگ</h3>
                  <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
                    <table className="w-full text-center text-xs tabular-nums">
                      <thead>
                        <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                          <th className="py-2 px-2 text-right font-semibold">عنوان</th>
                          {c.secondLathColumns.map((col) => (
                            <th key={col.columnNumber} className="py-2 px-2 font-semibold">
                              ستون {toPersianDigits(col.columnNumber)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                        <tr className="bg-white dark:bg-[#162033]">
                          <td className="py-2 px-2 text-right font-bold">کلیشه لت دوم</td>
                          {c.secondLathColumns.map((col) => (
                            <td key={col.columnNumber} className="py-2 px-2 font-bold">
                              {toPersianDigits(col.clicheCode)}
                            </td>
                          ))}
                        </tr>
                        <tr className="bg-white dark:bg-[#162033]">
                          <td className="py-2 px-2 text-right font-bold">رنگ</td>
                          {c.secondLathColumns.map((col) => (
                            <td key={col.columnNumber} className="py-2 px-2 font-semibold text-[#1D4ED8] dark:text-[#7BB1FF]">
                              {toPersianDigits(col.colorName)}
                            </td>
                          ))}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* جدول ۶ گانه عملیات تبدیل */}
              <div className="mt-4 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                <h3 className="mb-2 text-xs font-bold text-[#589BFF]">وضعیت عملیات تبدیل (۶ گانه)</h3>
                <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
                  <table className="w-full min-w-[440px] text-right text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                        <th className="py-2 px-3 font-semibold">عنوان عملیات</th>
                        <th className="py-2 px-3 text-center font-semibold">حالت اول</th>
                        <th className="py-2 px-3 text-center font-semibold">حالت دوم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                      <UnitDualIndicatorRow label="چاپ" firstOptionLabel="دارد" secondOptionLabel="ندارد" activeState={printState} />
                      <UnitDualIndicatorRow label="لب چسب" firstOptionLabel="لب چسب" secondOptionLabel="منگنه" activeState={glueState} />
                      <UnitDualIndicatorRow label="لوگو کارتن محمد" firstOptionLabel="دارد" secondOptionLabel="ندارد" activeState={mohammadLogoState} />
                      <UnitDualIndicatorRow label="آرم استاندارد" firstOptionLabel="دارد" secondOptionLabel="ندارد" activeState={standardMarkState} />
                      <UnitDualIndicatorRow label="دسته" firstOptionLabel="دارد" secondOptionLabel="ندارد" activeState={handleState} />
                      <UnitDualIndicatorRow label="پانچ" firstOptionLabel="دارد" secondOptionLabel="ندارد" activeState={punchState} />
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* پنل مدیریت اجرای کارتن‌سازی */}
            <form
              onSubmit={(e) => handleSave(e, stationChecklist, false)}
              noValidate
              aria-label="پنل مدیریت اجرای کارتن سازی"
              className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <Factory className="h-4 w-4 text-[#589BFF]" />
                  <span>ثبت پیشرفت ایستگاه‌ها و گزارش واحد کارتن سازی</span>
                </h2>
                {unitExecutions[record.orderId]?.carton?.updatedAt && (
                  <span className="text-[11px] text-[#8D9EB5]">
                    آخرین ثبت: {unitExecutions[record.orderId]?.carton?.updatedAt}
                  </span>
                )}
              </div>

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>تکمیل تمامی مراحل و فیلدهای اجباری زیر برای تایید الزامی است:</span>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pr-5">
                    {validationErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* چک‌لیست تعاملی دستگاه‌های تخصیص‌داده‌شده */}
              <div className="mb-5 rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    ایستگاه‌های تخصیص‌داده‌شده توسط برنامه‌ریزی (ایستگاه‌های انجام‌شده را تیک بزنید) <span className="text-rose-500">*</span>
                  </span>
                  <span className="text-xs font-bold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
                    {formatNumberFa(
                      stationChecklist.filter((m) => completedMachines.includes(m)).length
                    )}{' '}
                    از {formatNumberFa(stationChecklist.length)} تکمیل شده
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {stationChecklist.map((machine) => {
                    const checked = completedMachines.includes(machine);
                    return (
                      <label
                        key={machine}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border-2 px-3.5 py-2.5 text-xs font-bold transition-all select-none ${
                          checked
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCompletedMachine(machine)}
                            className="h-4 w-4 rounded accent-emerald-600"
                          />
                          <span>{machine}</span>
                        </span>
                        {checked && <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="carton-work-status" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    وضعیت واحد کارتن‌سازی <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="carton-work-status"
                    dir="rtl"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as CartonWorkStatus);
                      setValidationErrors([]);
                    }}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {CARTON_WORK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="carton-produced-qty" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    تعداد کارتن تولیدشده <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="carton-produced-qty"
                    type="text"
                    required
                    value={producedCartonCount}
                    onChange={(e) => {
                      setProducedCartonCount(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder={`تیراژ هدف: ${toPersianDigits(h.requestedQty)}`}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="carton-packed-qty" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    تعداد بسته / پالت آماده <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="carton-packed-qty"
                    type="text"
                    required
                    value={packedPalletCount}
                    onChange={(e) => {
                      setPackedPalletCount(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="مثلاً ۱۲۰ بسته / ۶ پالت"
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="carton-supervisor" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    سرپرست / مسئول خط تبدیل <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="carton-supervisor"
                    type="text"
                    required
                    value={supervisorName}
                    onChange={(e) => {
                      setSupervisorName(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="نام سرپرست یا اپراتور..."
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-1.5">
                <label htmlFor="carton-unit-notes" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  توضیحات واحد کارتن‌سازی <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="carton-unit-notes"
                  rows={2}
                  required
                  value={unitNotes}
                  onChange={(e) => {
                    setUnitNotes(e.target.value);
                    setValidationErrors([]);
                  }}
                  placeholder="گزارش چاپ، کیفیت دایکات، چسب/منگنه و آمادگی تحویل به واحد ارسال..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                <p className="text-xs text-[#8D9EB5]">
                  تمامی فیلدها اجباری هستند و برای ارسال به «بازرگانی / تاییدیه سفارش»، تیک خوردن تمام ایستگاه‌های تبدیل الزامی است.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#589BFF] bg-[#EEF5FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white transition-colors dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                  >
                    <Save className="h-4 w-4" />
                    <span>ذخیره گزارش کارتن‌سازی</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleSave(e, stationChecklist, true)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    <span>تکمیل و ارسال به تاییدیه بازرگانی</span>
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
