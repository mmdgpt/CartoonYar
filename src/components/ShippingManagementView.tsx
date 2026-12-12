import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  PackageCheck,
  Save,
  Search,
  Send,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type {
  PlanningManagementRecord,
  ProductionPlanRecord,
  ShippingUnitExecution,
  ShippingWorkStatus,
  UnitExecutionMap,
} from '../types/productionPlanning';
import {
  SHIPPING_WORK_STATUSES,
  filterOrdersForManagement,
  formatNumberFa,
  getRecordsForUnitStage,
  toPersianDigits,
  validateShippingExecution,
} from '../utils/planningLogic';
import { JalaliDatePicker } from './JalaliDatePicker';
import { UnitReadOnlyField } from './UnitFieldPrimitives';

interface ShippingManagementViewProps {
  orders: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  onSaveShippingExecution: (
    record: PlanningManagementRecord,
    execution: Omit<ShippingUnitExecution, 'updatedAt'>,
    completeOrder?: boolean
  ) => void;
  onNavigateToPlanningManagement: () => void;
}

const SHIPPING_STATUS_BADGE: Record<ShippingWorkStatus, string> = {
  'آماده بارگیری':
    'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  'در حال بارگیری':
    'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
  'ارسال شد':
    'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200',
  'تحویل مشتری شد':
    'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
};

export function ShippingManagementView({
  orders,
  managementRecords,
  unitExecutions,
  onSaveShippingExecution,
  onNavigateToPlanningManagement,
}: ShippingManagementViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedRecordId, setSelectedRecordId] = React.useState<string>('');

  const activeShippingRecords = React.useMemo(
    () => getRecordsForUnitStage(managementRecords, 'ارسال'),
    [managementRecords]
  );

  const enrichedRecords = React.useMemo(() => {
    return activeShippingRecords.map((record) => {
      const linkedOrder = orders.find((o) => o.id === record.orderId) ?? record.orderSnapshot;
      return { record, linkedOrder, pdfData: linkedOrder.pdfData };
    });
  }, [activeShippingRecords, orders]);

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

  const [status, setStatus] = React.useState<ShippingWorkStatus>('آماده بارگیری');
  const [driverName, setDriverName] = React.useState('');
  const [vehiclePlate, setVehiclePlate] = React.useState('');
  const [waybillNumber, setWaybillNumber] = React.useState('');
  const [dispatchDate, setDispatchDate] = React.useState('');
  const [shippedQty, setShippedQty] = React.useState('');
  const [unitNotes, setUnitNotes] = React.useState('');
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!activeEntry) return;
    const saved = unitExecutions[activeEntry.record.orderId]?.shipping;
    setStatus(saved?.status ?? 'آماده بارگیری');
    setDriverName(saved?.driverName ?? '');
    setVehiclePlate(saved?.vehiclePlate ?? '');
    setWaybillNumber(saved?.waybillNumber ?? '');
    setDispatchDate(saved?.dispatchDate ?? '');
    setShippedQty(saved?.shippedQty ?? '');
    setUnitNotes(saved?.unitNotes ?? '');
    setValidationErrors([]);
  }, [activeEntry, unitExecutions]);

  const handleSave = (e: React.FormEvent, completeOrder = false) => {
    e.preventDefault();
    if (!activeEntry) return;

    const payload: Omit<ShippingUnitExecution, 'updatedAt'> = {
      status: completeOrder ? 'تحویل مشتری شد' : status,
      driverName: driverName.trim(),
      vehiclePlate: vehiclePlate.trim(),
      waybillNumber: waybillNumber.trim(),
      dispatchDate: dispatchDate.trim(),
      shippedQty: shippedQty.trim(),
      unitNotes: unitNotes.trim(),
    };

    const errors = validateShippingExecution(payload);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    setValidationErrors([]);
    onSaveShippingExecution(activeEntry.record, payload, completeOrder);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* عنوان صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Truck className="h-5 w-5 text-[#589BFF]" />
            <span>مدیریت ارسال</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            سفارش‌های دارای تاییدیه نهایی ارسال از بازرگانی، مشخصات آدرس حمل و رابط مشتری، ثبت بارنامه و تایید تحویل نهایی (پس از تحویل، سفارش به بخش «سفارشات پایان یافته» بازرگانی منتقل می‌شود)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 py-1.5 font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
            آماده و در صف ارسال: {formatNumberFa(activeShippingRecords.length)}
          </span>
        </div>
      </div>

      {/* لیست سفارش‌های واحد ارسال */}
      <section
        aria-label="سفارش‌های ارسالی به واحد ارسال"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              سفارش‌های در صف ارسال ({formatNumberFa(filteredRecords.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              برای مشاهده آدرس حمل، تلفن رابط و ثبت مشخصات بارگیری و راننده روی سفارش کلیک کنید.
            </p>
          </div>

          {activeShippingRecords.length > 0 && (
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

        {activeShippingRecords.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              در حال حاضر هیچ سفارشی در مرحله «ارسال» قرار ندارد. سفارش‌های تحویل‌شده پس از پایان ارسال در «بازرگانی / سفارشات پایان یافته» بایگانی می‌شوند.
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
            سفارشی با عبارت جستجو‌شده پیدا نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold">آدرس حمل و تلفن رابط</th>
                  <th className="py-2.5 px-2 font-semibold">تیراژ / تاریخ نیاز</th>
                  <th className="py-2.5 px-2 font-semibold">وضعیت ارسال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredRecords.map(({ record, linkedOrder }) => {
                  const h = linkedOrder.pdfData.headerSpecs;
                  const savedShip = unitExecutions[record.orderId]?.shipping;
                  const rowStatus: ShippingWorkStatus =
                    savedShip?.status ?? (record.stage === 'پایان' ? 'تحویل مشتری شد' : 'آماده بارگیری');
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
                      <td className="py-3 px-2">
                        <span className="block max-w-[240px] truncate font-medium text-slate-800 dark:text-slate-200">
                          {toPersianDigits(h.shippingAddress)}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5] tabular-nums">
                          رابط: {toPersianDigits(h.contactPhone)} | هزینه حمل: {toPersianDigits(h.shippingCost)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-bold text-slate-800 dark:text-slate-200">
                          تیراژ: {toPersianDigits(h.requestedQty)}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          نیاز مشتری: {toPersianDigits(linkedOrder.customerRequiredDate)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-bold ${SHIPPING_STATUS_BADGE[rowStatus]}`}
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

      {/* جزئیات ارسال و بارگیری + فرم ثبت ارسال */}
      {activeEntry && (() => {
        const { record, linkedOrder } = activeEntry;
        const h = linkedOrder.pdfData.headerSpecs;
        const p = linkedOrder.pdfData.packagingAndFooter;
        const cartonReport = unitExecutions[record.orderId]?.carton;
        const commercialApproval = unitExecutions[record.orderId]?.commercialApproval;

        return (
          <div className="space-y-5">
            {/* مشخصات اختصاصی واحد ارسال (Read-Only) */}
            <section
              aria-label="اطلاعات ارسال‌شده به واحد ارسال"
              className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <Send className="h-4 w-4 text-[#589BFF]" />
                  <span>
                    مشخصات پیش‌فاکتور و حمل (واحد ارسال) — پیش‌فاکتور {toPersianDigits(h.proformaNumber)}
                  </span>
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Lock className="h-3 w-3 text-[#589BFF]" />
                  <span>ارسال‌شده از برنامه‌ریزی (فقط قابل مشاهده)</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <UnitReadOnlyField label="کد محصول" value={h.productCode} highlight />
                <UnitReadOnlyField label="شماره پیش‌فاکتور" value={h.proformaNumber} highlight />
                <UnitReadOnlyField label="نوع پیش‌فاکتور" value={h.proformaType} />
                <UnitReadOnlyField label="تاریخ دستور تولید" value={h.orderDate} />

                <UnitReadOnlyField label="نام مشتری" value={h.customerName} />
                <UnitReadOnlyField label="نام کارتن" value={h.cartonName} colSpan="sm:col-span-2" />
                <UnitReadOnlyField label="تاریخ نیاز مشتری" value={linkedOrder.customerRequiredDate} highlight />

                <UnitReadOnlyField label="تعداد درخواست (تیراژ)" value={h.requestedQty} />
                <UnitReadOnlyField label="هزینه حمل" value={h.shippingCost} />
                <UnitReadOnlyField label="تلفن رابط" value={h.contactPhone} highlight />
                <UnitReadOnlyField label="تعداد در بسته / پالت کشی" value={`${p.unitsPerPack} — پالت: ${p.hasPalletizing ? 'دارد' : 'ندارد'}`} />

                <UnitReadOnlyField label="آدرس حمل" value={h.shippingAddress} colSpan="sm:col-span-2 lg:col-span-3" />
                <UnitReadOnlyField label="متراژ / گراماژ" value={`${p.totalAreaM2} | ${p.totalGsm}`} />
              </div>

              {commercialApproval && (
                <div className="mt-4 rounded-lg border border-teal-200 bg-teal-50/70 px-3.5 py-2.5 text-xs text-teal-950 dark:border-teal-500/35 dark:bg-teal-950/30 dark:text-teal-100">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-teal-800 dark:text-teal-300">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>تاییدیه ارسال بازرگانی:</span>
                    </span>
                    <span>
                      تاییدکننده: <strong>{commercialApproval.approverName}</strong>
                    </span>
                    <span className="tabular-nums">
                      تاریخ تایید: <strong>{toPersianDigits(commercialApproval.approvalDate)}</strong>
                    </span>
                    {commercialApproval.approvalNotes && (
                      <span>— {commercialApproval.approvalNotes}</span>
                    )}
                  </div>
                </div>
              )}

              {cartonReport && (cartonReport.producedCartonCount || cartonReport.packedPalletCount || cartonReport.unitNotes) && (
                <div className="mt-3 rounded-lg border border-[#DCEBFF] bg-[#F8FBFF] px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200">
                  <span className="font-bold text-[#1D4ED8] dark:text-[#93C5FD]">گزارش تحویل واحد کارتن‌سازی: </span>
                  {cartonReport.producedCartonCount && (
                    <span className="ml-3">کارتن تولیدشده: <strong>{toPersianDigits(cartonReport.producedCartonCount)}</strong></span>
                  )}
                  {cartonReport.packedPalletCount && (
                    <span className="ml-3">بسته/پالت آماده: <strong>{toPersianDigits(cartonReport.packedPalletCount)}</strong></span>
                  )}
                  {cartonReport.unitNotes && <span>— {cartonReport.unitNotes}</span>}
                </div>
              )}

              {p.notes && p.notes !== '-' && (
                <div className="mt-3 rounded-lg border border-[#EEEEEE] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                  <span className="font-bold">توضیحات دستور تولید: </span>
                  {toPersianDigits(p.notes)}
                </div>
              )}
            </section>

            {/* پنل مدیریت ارسال و بارگیری */}
            <form
              onSubmit={(e) => handleSave(e, false)}
              noValidate
              aria-label="پنل مدیریت ارسال و بارگیری"
              className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <PackageCheck className="h-4 w-4 text-[#589BFF]" />
                  <span>ثبت مشخصات بارگیری، بارنامه و ارسال</span>
                </h2>
                {unitExecutions[record.orderId]?.shipping?.updatedAt && (
                  <span className="text-[11px] text-[#8D9EB5]">
                    آخرین ثبت: {unitExecutions[record.orderId]?.shipping?.updatedAt}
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
                    <span>تکمیل تمامی فیلدهای اجباری زیر برای تایید و ارسال الزامی است:</span>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pr-5">
                    {validationErrors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shipping-status" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    وضعیت ارسال <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="shipping-status"
                    dir="rtl"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as ShippingWorkStatus);
                      setValidationErrors([]);
                    }}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {SHIPPING_WORK_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shipping-driver" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    نام راننده / باربری <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="shipping-driver"
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => {
                      setDriverName(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="نام راننده یا نام باربری..."
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shipping-plate" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    شماره پلاک خودرو <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="shipping-plate"
                    type="text"
                    required
                    value={vehiclePlate}
                    onChange={(e) => {
                      setVehiclePlate(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="مثلاً ۱۲ ع ۳۴۵ ایران ۶۶"
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shipping-waybill" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    شماره بارنامه / حواله خروج <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="shipping-waybill"
                    type="text"
                    required
                    value={waybillNumber}
                    onChange={(e) => {
                      setWaybillNumber(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder="شماره حواله خروج یا بارنامه..."
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <JalaliDatePicker
                    id="shipping-dispatch-date"
                    label="تاریخ ارسال (شمسی)"
                    value={dispatchDate}
                    onChange={(val) => {
                      setDispatchDate(val);
                      setValidationErrors([]);
                    }}
                    required
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="shipping-qty" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    تعداد ارسال‌شده <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="shipping-qty"
                    type="text"
                    required
                    value={shippedQty}
                    onChange={(e) => {
                      setShippedQty(e.target.value);
                      setValidationErrors([]);
                    }}
                    placeholder={`تعداد درخواست: ${toPersianDigits(h.requestedQty)}`}
                    className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-1.5">
                <label htmlFor="shipping-unit-notes" className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  توضیحات واحد ارسال <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="shipping-unit-notes"
                  rows={2}
                  required
                  value={unitNotes}
                  onChange={(e) => {
                    setUnitNotes(e.target.value);
                    setValidationErrors([]);
                  }}
                  placeholder="توضیحات هماهنگی با مشتری، ساعت تخلیه یا وضعیت رسید تحویل..."
                  className="w-full rounded-lg border border-[#E5E7EB] bg-white p-2.5 text-xs text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
                <p className="text-xs text-[#8D9EB5]">
                  تکمیل تمامی فیلدهای بالا الزامی است. پس از تایید نهایی، سفارش از بخش‌های عملیاتی حذف و در «بازرگانی / سفارشات پایان یافته» ذخیره می‌شود.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#589BFF] bg-[#EEF5FF] px-4 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white transition-colors dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                  >
                    <Save className="h-4 w-4" />
                    <span>ذخیره اطلاعات ارسال</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleSave(e, true)}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition-colors"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>ثبت تحویل و پایان سفارش</span>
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
