import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardCheck,
  Layers,
  Lock,
  Save,
  Search,
} from 'lucide-react';
import type {
  PlanningManagementRecord,
  ProductionPlanRecord,
  SheetUnitExecution,
  SheetWorkStatus,
  UnitExecutionMap,
} from '../types/productionPlanning';
import {
  SHEET_WORK_STATUSES,
  filterOrdersForManagement,
  formatNumberFa,
  getMachinesForUnit,
  getRecordsForUnitStage,
  toPersianDigits,
  validateSheetExecution,
} from '../utils/planningLogic';
import { UnitReadOnlyField } from './UnitFieldPrimitives';

interface SheetMakingManagementViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  onSaveSheetExecution: (
    record: PlanningManagementRecord,
    execution: Omit<SheetUnitExecution, 'updatedAt'>,
    advanceToCarton?: boolean
  ) => void;
  onNavigateToPlanningManagement: () => void;
}

const SHEET_STATUS_BADGE: Record<SheetWorkStatus, string> = {
  'در انتظار تولید ورق':
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'در حال ورق‌سازی':
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
  'تولید ورق تکمیل شد':
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
};

export function SheetMakingManagementView({
  orders,
  managementRecords,
  unitExecutions,
  onSaveSheetExecution,
  onNavigateToPlanningManagement,
}: SheetMakingManagementViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRecordId, setSelectedRecordId] = React.useState<string>('');

  const sheetRecords = React.useMemo(
    () => getRecordsForUnitStage(managementRecords, 'ورق سازی'),
    [managementRecords]
  );

  const enrichedRecords = React.useMemo(() => {
    return sheetRecords.map((record) => {
      const linkedOrder = orders.find((o) => o.id === record.orderId) ?? record.orderSnapshot;
      return { record, linkedOrder, pdfData: linkedOrder.pdfData };
    });
  }, [sheetRecords, orders]);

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

  const [status, setStatus] = React.useState<SheetWorkStatus>('در انتظار تولید ورق');
  const [producedSheetCount, setProducedSheetCount] = React.useState('');
  const [wasteSheetCount, setWasteSheetCount] = React.useState('');
  const [operatorName, setOperatorName] = React.useState('');
  const [unitNotes, setUnitNotes] = React.useState('');
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!activeEntry) return;
    const saved = unitExecutions[activeEntry.record.orderId]?.sheet;
    setStatus(saved?.status ?? 'در انتظار تولید ورق');
    setProducedSheetCount(saved?.producedSheetCount ?? '');
    setWasteSheetCount(saved?.wasteSheetCount ?? '');
    setOperatorName(saved?.operatorName ?? '');
    setUnitNotes(saved?.unitNotes ?? '');
    setValidationErrors([]);
  }, [activeEntry, unitExecutions]);

  const statusCounts = React.useMemo(() => {
    let pending = 0;
    let running = 0;
    let done = 0;
    for (const item of sheetRecords) {
      const st = unitExecutions[item.orderId]?.sheet?.status ?? 'در انتظار تولید ورق';
      if (st === 'تولید ورق تکمیل شد') done += 1;
      else if (st === 'در حال ورق‌سازی') running += 1;
      else pending += 1;
    }
    return { pending, running, done };
  }, [sheetRecords, unitExecutions]);

  const handleSave = (e: React.FormEvent, advanceToCarton = false) => {
    e.preventDefault();
    if (!activeEntry) return;

    const payload: Omit<SheetUnitExecution, 'updatedAt'> = {
      status: advanceToCarton ? 'تولید ورق تکمیل شد' : status,
      producedSheetCount: producedSheetCount.trim(),
      wasteSheetCount: wasteSheetCount.trim(),
      operatorName: operatorName.trim(),
      unitNotes: unitNotes.trim(),
    };

    const errors = validateSheetExecution(payload);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    onSaveSheetExecution(activeEntry.record, payload, advanceToCarton);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* عنوان صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Layers className="h-5 w-5 text-[#589BFF]" />
            <span>مدیریت ورق سازی</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            سفارش‌های ارجاع‌شده از «مدیریت برنامه ریزی» به مرحله ورق‌سازی، مشخصات فنی خط ورق و ثبت گزارش تولید ورق
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 py-1.5 font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
            کل در صف ورق‌سازی: {formatNumberFa(sheetRecords.length)}
          </span>
          <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
            در حال اجرا: {formatNumberFa(statusCounts.running)}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
            تکمیل‌شده: {formatNumberFa(statusCounts.done)}
          </span>
        </div>
      </div>

      {/* لیست سفارش‌های ارسالی به واحد ورق‌سازی */}
      <section
        aria-label="سفارش‌های ارسالی به واحد ورق سازی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              سفارش‌های فعال در واحد ورق سازی ({formatNumberFa(filteredRecords.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              برای مشاهده مشخصات کامل خط ورق و ثبت گزارش تولید، روی سفارش مورد نظر کلیک کنید.
            </p>
          </div>

          {sheetRecords.length > 0 && (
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

        {sheetRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              در حال حاضر هیچ سفارشی از «مدیریت برنامه ریزی» در مرحله «ورق سازی» قرار ندارد.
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
            سفارشی با عبارت جستجو‌شده در واحد ورق‌سازی پیدا نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold">مشخصات ورق (فلوت / ابعاد)</th>
                  <th className="py-2.5 px-2 font-semibold">تعداد ورق / نیاز مشتری</th>
                  <th className="py-2.5 px-2 font-semibold">دستگاه‌های خط ورق</th>
                  <th className="py-2.5 px-2 font-semibold">وضعیت ورق‌سازی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredRecords.map(({ record, linkedOrder }) => {
                  const h = linkedOrder.pdfData.headerSpecs;
                  const s = linkedOrder.pdfData.sheetSpecs;
                  const unitMachines = getMachinesForUnit(record.selectedMachines, 'sheet');
                  const savedSheet = unitExecutions[record.orderId]?.sheet;
                  const rowStatus: SheetWorkStatus = savedSheet?.status ?? 'در انتظار تولید ورق';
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
                          {s.sheetComposition} — فلوت {s.fluteType} ({toPersianDigits(s.layerCount)})
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          ابعاد ورق: {toPersianDigits(s.sheetLengthCm)} × {toPersianDigits(s.sheetWidthCm)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-extrabold text-[#1D4ED8] dark:text-[#93C5FD]">
                          {toPersianDigits(s.sheetCount)} ورق
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          نیاز: {toPersianDigits(linkedOrder.customerRequiredDate)}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap gap-1 max-w-[210px]">
                          {(unitMachines.length > 0 ? unitMachines : record.selectedMachines.slice(0, 3)).map((m) => (
                            <span
                              key={m}
                              className="inline-flex items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                            >
                              {m}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-bold ${SHEET_STATUS_BADGE[rowStatus]}`}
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

      {/* جزئیات فنی خط ورق + فرم مدیریت اجرای ورق‌سازی برای سفارش انتخاب‌شده */}
      {activeEntry && (() => {
        const { record, linkedOrder } = activeEntry;
        const h = linkedOrder.pdfData.headerSpecs;
        const s = linkedOrder.pdfData.sheetSpecs;
        const p = linkedOrder.pdfData.packagingAndFooter;
        const sheetLineMachines = getMachinesForUnit(record.selectedMachines, 'sheet');

        return (
          <div className="space-y-5">
            {/* مشخصات اختصاصی خط ورق (Read-Only) */}
            <section
              aria-label="اطلاعات فنی ارسال‌شده به واحد ورق سازی"
              className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <Layers className="h-4 w-4 text-[#589BFF]" />
                  <span>
                    اطلاعات مورد نیاز خط ورق — پیش‌فاکتور {toPersianDigits(h.proformaNumber)} ({h.customerName})
                  </span>
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-3 w-3 text-[#589BFF]" />
                  <span>ارسال‌شده از برنامه‌ریزی (فقط قابل مشاهده)</span>
                </span>
              </div>

              {/* مشخصات شناسایی و کلیدی سفارش */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <UnitReadOnlyField label="کد محصول" value={h.productCode} highlight />
                <UnitReadOnlyField label="شماره پیش‌فاکتور" value={h.proformaNumber} highlight />
                <UnitReadOnlyField label="نام مشتری" value={h.customerName} />
                <UnitReadOnlyField label="تاریخ نیاز مشتری" value={linkedOrder.customerRequiredDate} />
                <UnitReadOnlyField label="نام کارتن" value={h.cartonName} colSpan="sm:col-span-2" />
                <UnitReadOnlyField label="تعداد درخواست (تیراژ)" value={h.requestedQty} />
                <UnitReadOnlyField label="تعداد ورق مورد نیاز" value={s.sheetCount} highlight />
              </div>

              {/* ترکیب ورق، ابعاد و فلوت */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-3 lg:grid-cols-6 dark:border-slate-800">
                <UnitReadOnlyField label="ترکیب ورق" value={s.sheetComposition} />
                <UnitReadOnlyField label="نوع کارتن" value={s.cartonTypeSummary} />
                <UnitReadOnlyField label="تعداد لایه" value={s.layerCount} />
                <UnitReadOnlyField label="طول ورق" value={s.sheetLengthCm} highlight />
                <UnitReadOnlyField label="عرض ورق" value={s.sheetWidthCm} highlight />
                <UnitReadOnlyField label="نوع فلوت" value={s.fluteType} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-3 lg:grid-cols-6 dark:border-slate-800">
                <UnitReadOnlyField label="لب درب بالا" value={s.topFlapCm} />
                <UnitReadOnlyField label="لب درب پایین" value={s.bottomFlapCm} />
                <UnitReadOnlyField label="طول تیغ به تیغ" value={s.dieCutLengthCm} />
                <UnitReadOnlyField label="عرض تیغ به تیغ" value={s.dieCutWidthCm} />
                <UnitReadOnlyField label="متراژ کل" value={p.totalAreaM2} />
                <UnitReadOnlyField label="گراماژ کل" value={p.totalGsm} />
              </div>

              {/* جدول ۵ لایه ترکیب ورق و عرض کاغذ */}
              <div className="mt-4 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                <h3 className="mb-2 text-xs font-bold text-[#589BFF]">
                  جدول ۵ لایه ترکیب کاغذها و عرض کاغذ (خط ورق)
                </h3>
                <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
                  <table className="w-full min-w-[640px] text-center text-xs tabular-nums">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                        <th className="py-2 px-3 text-right font-semibold">مشخصه</th>
                        {s.layersTable.map((layer, idx) => (
                          <th key={idx} className="py-2 px-3 font-bold text-slate-800 dark:text-slate-100">
                            {layer.slotLabel}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                      <tr className="bg-white dark:bg-[#162033]">
                        <td className="py-2.5 px-3 text-right font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          ترکیب ورق
                        </td>
                        {s.layersTable.map((layer, idx) => (
                          <td key={idx} className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            {toPersianDigits(layer.paperDescription)}
                          </td>
                        ))}
                      </tr>
                      <tr className="bg-white dark:bg-[#162033]">
                        <td className="py-2.5 px-3 text-right font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          عرض کاغذ
                        </td>
                        {s.layersTable.map((layer, idx) => (
                          <td key={idx} className="py-2.5 px-3 font-bold text-[#1D4ED8] dark:text-[#7BB1FF]">
                            {toPersianDigits(layer.paperWidthCm)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* دستگاه‌های تخصیص‌داده‌شده و توضیحات */}
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F3F3F3] pt-4 lg:grid-cols-2 dark:border-slate-800">
                <div>
                  <span className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    ایستگاه‌های خط ورق و برش (تخصیص برنامه‌ریزی):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {sheetLineMachines.length > 0 ? (
                      sheetLineMachines.map((m) => (
                        <span
                          key={m}
                          className="inline-flex items-center gap-1 rounded-md border border-[#589BFF] bg-[#EEF5FF] px-2.5 py-1 text-xs font-bold text-[#1D4ED8] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{m}</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#8D9EB5]">
                        ایستگاه اختصاصی از گروه ورق و برش انتخاب نشده است (کل ایستگاه‌ها: {record.selectedMachines.join('، ')})
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    توضیحات دستور تولید / هماهنگی:
                  </span>
                  <p className="rounded-lg border border-[#EEEEEE] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                    {[p.notes !== '-' ? p.notes : '', linkedOrder.coordinationNotes]
                      .filter(Boolean)
                      .join(' — ') || 'توضیحات خاصی ثبت نشده است.'}
                  </p>
                </div>
              </div>
            </section>

            {/* پنل مدیریت اجرای واحد ورق‌سازی */}
            <form
              onSubmit={(e) => handleSave(e, false)}
              noValidate
              aria-label="پنل مدیریت اجرای ورق سازی"
              className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <ClipboardCheck className="h-4 w-4 text-[#589BFF]" />
                  <span>ثبت عملیات و گزارش واحد ورق سازی</span>
                </h2>
                {unitExecutions[record.orderId]?.sheet?.updatedAt && (
                  <span className="text-[11px] text-[#8D9EB5]">
                    آخرین ثبت: {unitExecutions[record.orderId]?.sheet?.updatedAt}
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
                    <span>تکمیل تمامی فیلدهای اجباری زیر برای ثبت و تایید الزامی است:</span>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pr-5">
                    {validationErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sheet-work-status" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    وضعیت خط ورق <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="sheet-work-status"
                    dir="rtl"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as SheetWorkStatus);
                      setValidationErrors([]);
                    }}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {SHEET_WORK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sheet-produced-qty" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    تعداد ورق تولیدشده <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sheet-produced-qty"
                    type="text"
                    required
                    value={producedSheetCount}
                    onChange={(e) => {
                      setProducedSheetCount(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder={`هدف: ${toPersianDigits(s.sheetCount)}`}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sheet-waste-qty" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    تعداد ضایعات ورق <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sheet-waste-qty"
                    type="text"
                    required
                    value={wasteSheetCount}
                    onChange={(e) => {
                      setWasteSheetCount(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="مثلاً ۰ یا ۲۵"
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sheet-operator" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    اپراتور / شیفت خط ورق <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="sheet-operator"
                    type="text"
                    required
                    value={operatorName}
                    onChange={(e) => {
                      setOperatorName(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="نام اپراتور یا شیفت..."
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-1.5">
                <label htmlFor="sheet-unit-notes" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  توضیحات واحد ورق‌سازی <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="sheet-unit-notes"
                  rows={2}
                  required
                  value={unitNotes}
                  onChange={(e) => {
                    setUnitNotes(e.target.value);
                    setValidationErrors([]);
                  }}
                  placeholder="گزارش کیفیت ورق، رطوبت، تعویض رول یا نکات تحویل به واحد کارتن‌سازی..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                <p className="text-xs text-[#8D9EB5]">
                  تمامی فیلدهای بالا برای ثبت گزارش و ارسال سفارش به مرحله «کارتن سازی» اجباری هستند.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#589BFF] bg-[#EEF5FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white transition-colors dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                  >
                    <Save className="h-4 w-4" />
                    <span>ذخیره گزارش ورق‌سازی</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleSave(e, true)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    <span>تکمیل و ارسال به واحد کارتن سازی</span>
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
