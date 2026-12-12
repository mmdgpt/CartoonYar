import React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Factory,
  Layers,
  Lock,
  Save,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  CommercialApprovalExecution,
  CommercialApprovalStatus,
  PlanningManagementRecord,
  ProductionPlanRecord,
  UnitExecutionMap,
} from '../types/productionPlanning';
import {
  COMMERCIAL_APPROVAL_STATUSES,
  filterOrdersForManagement,
  formatNumberFa,
  getRecordsForUnitStage,
  toPersianDigits,
  validateCommercialApprovalExecution,
} from '../utils/planningLogic';
import { JalaliDatePicker } from './JalaliDatePicker';
import { UnitReadOnlyField } from './UnitFieldPrimitives';

export type CommercialApprovalAction = 'save' | 'approve_to_shipping' | 'return_to_carton';

interface CommercialOrderApprovalViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  currentUserFullName: string;
  onSaveCommercialApproval: (
    record: PlanningManagementRecord,
    execution: Omit<CommercialApprovalExecution, 'updatedAt'>,
    action: CommercialApprovalAction
  ) => void;
  onNavigateToProductionPlanning: () => void;
}

const APPROVAL_STATUS_STYLE: Record<CommercialApprovalStatus, string> = {
  'در انتظار بررسی نهایی':
    'text-teal-700 dark:text-teal-300',
  'تایید نهایی و مجاز به ارسال':
    'text-emerald-700 dark:text-emerald-300',
  'نیاز به بازبینی تولید':
    'text-amber-700 dark:text-amber-300',
};

export function CommercialOrderApprovalView({
  orders,
  managementRecords,
  unitExecutions,
  currentUserFullName,
  onSaveCommercialApproval,
  onNavigateToProductionPlanning,
}: CommercialOrderApprovalViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRecordId, setSelectedRecordId] = React.useState<string>('');

  const approvalRecords = React.useMemo(
    () => getRecordsForUnitStage(managementRecords, 'تاییدیه بازرگانی'),
    [managementRecords]
  );

  const enrichedRecords = React.useMemo(() => {
    return approvalRecords.map((record) => {
      const linkedOrder = orders.find((o) => o.id === record.orderId) ?? record.orderSnapshot;
      return { record, linkedOrder, pdfData: linkedOrder.pdfData };
    });
  }, [approvalRecords, orders]);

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

  const [status, setStatus] = React.useState<CommercialApprovalStatus>('در انتظار بررسی نهایی');
  const [checkedQuantityAndQuality, setCheckedQuantityAndQuality] = React.useState(false);
  const [checkedFinancialSettlement, setCheckedFinancialSettlement] = React.useState(false);
  const [checkedShippingDetails, setCheckedShippingDetails] = React.useState(false);
  const [approverName, setApproverName] = React.useState('');
  const [approvalDate, setApprovalDate] = React.useState('');
  const [approvalNotes, setApprovalNotes] = React.useState('');
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!activeEntry) return;
    const saved = unitExecutions[activeEntry.record.orderId]?.commercialApproval;
    setStatus(saved?.status ?? 'در انتظار بررسی نهایی');
    setCheckedQuantityAndQuality(Boolean(saved?.checkedQuantityAndQuality));
    setCheckedFinancialSettlement(Boolean(saved?.checkedFinancialSettlement));
    setCheckedShippingDetails(Boolean(saved?.checkedShippingDetails));
    setApproverName(saved?.approverName ?? currentUserFullName ?? '');
    setApprovalDate(saved?.approvalDate ?? '');
    setApprovalNotes(saved?.approvalNotes ?? '');
    setValidationErrors([]);
  }, [activeEntry, unitExecutions, currentUserFullName]);

  const summaryCounts = React.useMemo(() => {
    let checkedReady = 0;
    let needsReview = 0;
    for (const item of approvalRecords) {
      const saved = unitExecutions[item.orderId]?.commercialApproval;
      if (
        saved &&
        saved.checkedQuantityAndQuality &&
        saved.checkedFinancialSettlement &&
        saved.checkedShippingDetails
      ) {
        checkedReady += 1;
      } else {
        needsReview += 1;
      }
    }
    return { total: approvalRecords.length, checkedReady, needsReview };
  }, [approvalRecords, unitExecutions]);

  const checkedItemsCount =
    Number(checkedQuantityAndQuality) +
    Number(checkedFinancialSettlement) +
    Number(checkedShippingDetails);

  const handleAction = (e: React.FormEvent, action: CommercialApprovalAction) => {
    e.preventDefault();
    if (!activeEntry) return;

    const effectiveStatus: CommercialApprovalStatus =
      action === 'approve_to_shipping'
        ? 'تایید نهایی و مجاز به ارسال'
        : action === 'return_to_carton'
          ? 'نیاز به بازبینی تولید'
          : status;

    const payload: Omit<CommercialApprovalExecution, 'updatedAt'> = {
      status: effectiveStatus,
      checkedQuantityAndQuality,
      checkedFinancialSettlement,
      checkedShippingDetails,
      approverName: approverName.trim(),
      approvalDate: approvalDate.trim(),
      approvalNotes: approvalNotes.trim(),
    };

    const errors = validateCommercialApprovalExecution(payload, action);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    onSaveCommercialApproval(activeEntry.record, payload, action);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ صفحه */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <ShieldCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            <span>تاییدیه سفارش</span>
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            چک نهایی سفارش‌های تولیدشده پیش از ارسال، تطبیق تیراژ و وضعیت مالی و صدور تاییدیه ارسال برای واحد ارسال
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#64748B] tabular-nums dark:text-slate-400">
          <span>
            در صف تایید بازرگانی:{' '}
            <strong className="text-slate-900 dark:text-white">
              {formatNumberFa(summaryCounts.total)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            در انتظار بررسی:{' '}
            <strong className="text-teal-700 dark:text-teal-300">
              {formatNumberFa(summaryCounts.needsReview)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            چک‌لیست تکمیل‌شده:{' '}
            <strong className="text-emerald-700 dark:text-emerald-300">
              {formatNumberFa(summaryCounts.checkedReady)}
            </strong>
          </span>
        </div>
      </div>

      {/* جدول سفارش‌های بازگشتی از تولید در انتظار تاییدیه ارسال */}
      <section
        aria-label="سفارش‌های در انتظار تاییدیه ارسال بازرگانی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              سفارش‌های آماده چک نهایی پیش از ارسال ({formatNumberFa(filteredRecords.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              پس از تکمیل کارتن‌سازی، سفارش‌ها برای کنترل نهایی و صدور مجوز خروج بار به این بخش ارسال می‌شوند.
            </p>
          </div>

          {approvalRecords.length > 0 && (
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

        {approvalRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <ClipboardCheck className="h-8 w-8 text-teal-600 dark:text-teal-400" />
            <div>
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                در حال حاضر هیچ سفارشی در صف تاییدیه ارسال بازرگانی قرار ندارد.
              </p>
              <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                به محض تکمیل تولید در واحد «کارتن سازی»، سفارش به‌صورت خودکار برای چک نهایی و صدور مجوز ارسال به این بخش منتقل می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateToProductionPlanning}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#4288F5] whitespace-nowrap"
            >
              <span>رفتن به «برنامه ریزی تولید»</span>
            </button>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCEBFF] p-6 text-center text-xs text-[#64748B] dark:text-slate-400">
            سفارشی با عبارت جستجو‌شده در صف تاییدیه بازرگانی یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">تیراژ درخواست / تولیدشده</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">بسته‌بندی / تاریخ نیاز</th>
                  <th className="py-2.5 px-2 font-semibold whitespace-nowrap">وضعیت بررسی بازرگانی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredRecords.map(({ record, linkedOrder }) => {
                  const h = linkedOrder.pdfData.headerSpecs;
                  const cartonReport = unitExecutions[record.orderId]?.carton;
                  const approvalReport = unitExecutions[record.orderId]?.commercialApproval;
                  const rowStatus: CommercialApprovalStatus =
                    approvalReport?.status ?? 'در انتظار بررسی نهایی';
                  const isActive = record.id === selectedRecordId;

                  return (
                    <tr
                      key={record.id}
                      onClick={() => setSelectedRecordId(record.id)}
                      className={`cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-teal-50/70 dark:bg-teal-500/10'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-bold text-[#1D4ED8] dark:text-[#7BB1FF]">
                          {toPersianDigits(h.proformaNumber)} ({h.proformaType})
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          کد: {toPersianDigits(h.productCode)}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <span className="block font-bold text-slate-900 dark:text-white">
                          {h.customerName}
                        </span>
                        <span className="block max-w-[210px] truncate text-slate-600 dark:text-slate-300">
                          {h.cartonName}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-semibold text-slate-800 dark:text-slate-200">
                          درخواست: {toPersianDigits(h.requestedQty)}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          تولیدشده: {toPersianDigits(cartonReport?.producedCartonCount || 'ثبت نشده')}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-semibold text-slate-800 dark:text-slate-200">
                          {toPersianDigits(cartonReport?.packedPalletCount || 'ثبت نشده')}
                        </span>
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          نیاز مشتری: {toPersianDigits(linkedOrder.customerRequiredDate)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className={`font-bold ${APPROVAL_STATUS_STYLE[rowStatus]}`}>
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

      {/* جزئیات پرونده جهت چک نهایی + فرم صدور تاییدیه ارسال */}
      {activeEntry &&
        (() => {
          const { record, linkedOrder } = activeEntry;
          const h = linkedOrder.pdfData.headerSpecs;
          const s = linkedOrder.pdfData.sheetSpecs;
          const p = linkedOrder.pdfData.packagingAndFooter;
          const sheetReport = unitExecutions[record.orderId]?.sheet;
          const cartonReport = unitExecutions[record.orderId]?.carton;
          const savedApproval = unitExecutions[record.orderId]?.commercialApproval;

          return (
            <div className="space-y-5">
              {/* بخش ۱: پرونده فقط‌نمایشی جهت تطبیق بازرگانی و تولید */}
              <section
                aria-label="مشخصات سفارش و گزارش‌های تولید جهت چک نهایی بازرگانی"
                className="rounded-xl border border-[#DCEBFF] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                  <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                    <ClipboardCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span>
                      بررسی نهایی سفارش — پیش‌فاکتور {toPersianDigits(h.proformaNumber)} ({h.customerName})
                    </span>
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
                    <Lock className="h-3.5 w-3.5 text-[#589BFF]" />
                    <span>مشخصات پیش‌فاکتور و گزارش واحدهای تولید (فقط قابل مشاهده)</span>
                  </span>
                </div>

                {/* مشخصات بازرگانی و حمل */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <UnitReadOnlyField label="کد محصول" value={h.productCode} highlight />
                  <UnitReadOnlyField label="شماره پیش‌فاکتور" value={h.proformaNumber} highlight />
                  <UnitReadOnlyField label="نوع پیش‌فاکتور" value={h.proformaType} />
                  <UnitReadOnlyField label="تاریخ نیاز مشتری" value={linkedOrder.customerRequiredDate} highlight />

                  <UnitReadOnlyField label="نام مشتری" value={h.customerName} />
                  <UnitReadOnlyField label="نام کارتن" value={h.cartonName} colSpan="sm:col-span-2" />
                  <UnitReadOnlyField label="تعداد درخواست (تیراژ)" value={h.requestedQty} highlight />

                  <UnitReadOnlyField label="تعداد ورق / ابعاد ورق" value={`${s.sheetCount} برگ (${s.sheetLengthCm} × ${s.sheetWidthCm})`} />
                  <UnitReadOnlyField label="متراژ کل / گراماژ" value={`${p.totalAreaM2} | ${p.totalGsm}`} />
                  <UnitReadOnlyField label="تعداد در بسته / پالت‌کشی" value={`${p.unitsPerPack} — پالت: ${p.hasPalletizing ? 'دارد' : 'ندارد'}`} />
                  <UnitReadOnlyField label="هزینه حمل" value={h.shippingCost} />

                  <UnitReadOnlyField label="آدرس حمل" value={h.shippingAddress} colSpan="sm:col-span-2 lg:col-span-3" />
                  <UnitReadOnlyField label="تلفن رابط" value={h.contactPhone} highlight />
                </div>

                {/* گزارش‌های تحویلی از تولید (ورق‌سازی و کارتن‌سازی) */}
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#F3F3F3] pt-4 lg:grid-cols-2 dark:border-slate-800">
                  <div className="rounded-xl border border-[#EEEEEE] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                    <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-[#1D4ED8] dark:text-[#93C5FD]">
                      <Layers className="h-4 w-4" />
                      <span>گزارش واحد ورق‌سازی</span>
                    </h3>
                    {sheetReport ? (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <UnitReadOnlyField label="وضعیت خط ورق" value={sheetReport.status} />
                        <UnitReadOnlyField label="اپراتور / شیفت" value={sheetReport.operatorName} />
                        <UnitReadOnlyField label="ورق تولیدشده" value={sheetReport.producedSheetCount} />
                        <UnitReadOnlyField label="ضایعات ورق" value={sheetReport.wasteSheetCount} />
                        <UnitReadOnlyField label="توضیحات ورق‌سازی" value={sheetReport.unitNotes} colSpan="sm:col-span-2" />
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        گزارش جداگانه‌ای برای مرحله ورق‌سازی ثبت نشده است.
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#EEEEEE] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                    <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                      <Factory className="h-4 w-4" />
                      <span>گزارش واحد کارتن‌سازی و تبدیل</span>
                    </h3>
                    {cartonReport ? (
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <UnitReadOnlyField label="وضعیت کارتن‌سازی" value={cartonReport.status} />
                        <UnitReadOnlyField label="سرپرست / مسئول خط" value={cartonReport.supervisorName} />
                        <UnitReadOnlyField label="تعداد کارتن تولیدشده" value={cartonReport.producedCartonCount} highlight />
                        <UnitReadOnlyField label="تعداد بسته / پالت آماده" value={cartonReport.packedPalletCount} highlight />
                        <UnitReadOnlyField label="توضیحات کارتن‌سازی" value={cartonReport.unitNotes} colSpan="sm:col-span-2" />
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        گزارش جداگانه‌ای برای مرحله کارتن‌سازی ثبت نشده است.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* بخش ۲: فرم چک نهایی و صدور تاییدیه ارسال */}
              <form
                onSubmit={(e) => handleAction(e, 'approve_to_shipping')}
                noValidate
                aria-label="فرم چک نهایی و تاییدیه ارسال بازرگانی"
                className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                  <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                    <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span>چک نهایی بازرگانی و صدور تاییدیه ارسال</span>
                  </h2>
                  {savedApproval?.updatedAt && (
                    <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                      آخرین ثبت: {savedApproval.updatedAt}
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
                      <span>تکمیل تمامی موارد اجباری زیر برای ثبت و تاییدیه ارسال الزامی است:</span>
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pr-5">
                      {validationErrors.map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* چک‌لیست ۳ مرحله‌ای کنترل نهایی بازرگانی */}
                <fieldset className="mb-5 rounded-xl border border-[#E5EEF8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                  <legend className="sr-only">چک‌لیست کنترل نهایی بازرگانی</legend>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      چک‌لیست کنترل نهایی پیش از صدور مجوز ارسال (تایید هر ۳ بند الزامی است){' '}
                      <span className="text-rose-500">*</span>
                    </span>
                    <span className="text-xs font-bold text-teal-700 tabular-nums dark:text-teal-300">
                      {formatNumberFa(checkedItemsCount)} از ۳ بند تایید شده
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                    <label
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border-2 p-3.5 text-xs transition-colors select-none ${
                        checkedQuantityAndQuality
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-100'
                          : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checkedQuantityAndQuality}
                          onChange={(e) => {
                            setCheckedQuantityAndQuality(e.target.checked);
                            setValidationErrors([]);
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                        />
                        <span>
                          <strong className="block font-bold">۱. تطابق تیراژ و کیفیت تولید</strong>
                          <span className="mt-0.5 block text-[11px] opacity-80">
                            تیراژ تولیدشده، تعداد بسته/پالت و مشخصات فنی با پیش‌فاکتور مطابقت دارد.
                          </span>
                        </span>
                      </span>
                      {checkedQuantityAndQuality && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                      )}
                    </label>

                    <label
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border-2 p-3.5 text-xs transition-colors select-none ${
                        checkedFinancialSettlement
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-100'
                          : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checkedFinancialSettlement}
                          onChange={(e) => {
                            setCheckedFinancialSettlement(e.target.checked);
                            setValidationErrors([]);
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                        />
                        <span>
                          <strong className="block font-bold">۲. تایید مالی و مجوز خروج بار</strong>
                          <span className="mt-0.5 block text-[11px] opacity-80">
                            وضعیت مالی، پیش‌فاکتور و شرایط تسویه حساب مشتری جهت ارسال تایید شد.
                          </span>
                        </span>
                      </span>
                      {checkedFinancialSettlement && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                      )}
                    </label>

                    <label
                      className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border-2 p-3.5 text-xs transition-colors select-none ${
                        checkedShippingDetails
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-100'
                          : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checkedShippingDetails}
                          onChange={(e) => {
                            setCheckedShippingDetails(e.target.checked);
                            setValidationErrors([]);
                          }}
                          className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                        />
                        <span>
                          <strong className="block font-bold">۳. صحت آدرس و هماهنگی ارسال</strong>
                          <span className="mt-0.5 block text-[11px] opacity-80">
                            آدرس حمل، تلفن رابط مشتری و شرایط هزینه حمل کنترل و تایید شد.
                          </span>
                        </span>
                      </span>
                      {checkedShippingDetails && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                      )}
                    </label>
                  </div>
                </fieldset>

                {/* فیلدهای اجباری تاییدکننده و تاریخ */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="approval-status"
                      className="text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      وضعیت بررسی بازرگانی <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="approval-status"
                      dir="rtl"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as CommercialApprovalStatus);
                        setValidationErrors([]);
                      }}
                      className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {COMMERCIAL_APPROVAL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="approval-approver-name"
                      className="text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      نام و نام خانوادگی تاییدکننده (بازرگانی) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="approval-approver-name"
                      type="text"
                      required
                      value={approverName}
                      onChange={(e) => {
                        setApproverName(e.target.value);
                        setValidationErrors([]);
                      }}
                      placeholder="نام مسئول یا کارشناس بازرگانی..."
                      className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <JalaliDatePicker
                      id="approval-date"
                      label="تاریخ تاییدیه (شمسی)"
                      value={approvalDate}
                      onChange={(val) => {
                        setApprovalDate(val);
                        setValidationErrors([]);
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-1.5">
                  <label
                    htmlFor="approval-notes"
                    className="text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    توضیحات چک نهایی و دستورالعمل ارسال <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="approval-notes"
                    rows={2}
                    required
                    value={approvalNotes}
                    onChange={(e) => {
                      setApprovalNotes(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="مثلاً: تسویه مالی تایید شد، بار آماده بارگیری و ارسال به انبار مقصد است..."
                    className="w-full rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    پس از صدور تاییدیه نهایی، سفارش به‌صورت خودکار برای انجام ارسال بار به واحد «ارسال» منتقل می‌شود.
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={(e) => handleAction(e, 'return_to_carton')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-800 hover:bg-amber-600 hover:text-white transition-colors whitespace-nowrap dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-600 dark:hover:text-white"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      <span>بازگشت به کارتن‌سازی</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleAction(e, 'save')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#589BFF] bg-[#EEF5FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white transition-colors whitespace-nowrap dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                    >
                      <Save className="h-4 w-4" />
                      <span>ذخیره بررسی</span>
                    </button>

                    <button
                      type="submit"
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>تایید نهایی و ارسال به واحد ارسال</span>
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
