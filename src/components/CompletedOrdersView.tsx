import React from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Factory,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import type { CompletedOrderRecord } from '../types/productionPlanning';
import {
  formatNumberFa,
  getOrderTotalAreaM2,
  parseNumericMetric,
  toPersianDigits,
} from '../utils/planningLogic';
import { ProductionOrderDetails } from './ProductionOrderDetails';
import { UnitReadOnlyField } from './UnitFieldPrimitives';

interface CompletedOrdersViewProps {
  completedOrders: CompletedOrderRecord[];
}

export function CompletedOrdersView({ completedOrders }: CompletedOrdersViewProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string>('');

  const filteredOrders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return completedOrders;
    return completedOrders.filter((item) => {
      const h = item.order.pdfData.headerSpecs;
      const ship = item.unitExecution.shipping;
      const haystack = [
        h.proformaNumber,
        h.productCode,
        h.customerName,
        h.cartonName,
        ship?.driverName ?? '',
        ship?.waybillNumber ?? '',
        ship?.vehiclePlate ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [completedOrders, searchQuery]);

  React.useEffect(() => {
    if (filteredOrders.length === 0) {
      setSelectedId('');
      return;
    }
    if (!filteredOrders.some((item) => item.id === selectedId)) {
      setSelectedId(filteredOrders[0].id);
    }
  }, [filteredOrders, selectedId]);

  const activeRecord = React.useMemo(
    () => filteredOrders.find((item) => item.id === selectedId) ?? null,
    [filteredOrders, selectedId]
  );

  const summaryMetrics = React.useMemo(() => {
    let totalShipped = 0;
    let totalArea = 0;
    for (const item of completedOrders) {
      const shippedNum =
        parseNumericMetric(item.unitExecution.shipping?.shippedQty) ??
        parseNumericMetric(item.order.pdfData.headerSpecs.requestedQty) ??
        0;
      totalShipped += shippedNum;
      totalArea += getOrderTotalAreaM2(item.order) ?? 0;
    }
    return {
      count: completedOrders.length,
      totalShipped,
      totalArea: Math.round(totalArea * 10) / 10,
    };
  }, [completedOrders]);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* هدر صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Archive className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>سفارشات پایان یافته</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            بایگانی فقط‌نمایشی سفارش‌هایی که تمامی مراحل تولید و ارسال آن‌ها تکمیل و تحویل مشتری شده است
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
          <Lock className="h-3.5 w-3.5" />
          <span>حالت فقط نمایشی (غیرقابل ویرایش و حذف)</span>
        </span>
      </div>

      {/* شاخص‌های خلاصه */}
      <section
        aria-label="خلاصه آماری سفارشات پایان یافته"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            تعداد سفارش‌های تحویل‌شده
          </span>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(summaryMetrics.count)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            مجموع تیراژ ارسال‌شده
          </span>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
            {formatNumberFa(summaryMetrics.totalShipped)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
            مجموع متراژ کل (متر مربع)
          </span>
          <p className="mt-1.5 text-2xl font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
            {formatNumberFa(summaryMetrics.totalArea, 1)}
          </p>
        </div>
      </section>

      {/* جدول سفارش‌های پایان‌یافته */}
      <section
        aria-label="لیست سفارشات پایان یافته"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              بایگانی سفارش‌های تکمیل و ارسال‌شده ({formatNumberFa(filteredOrders.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              برای مشاهده پرونده کامل سفارش و گزارش‌های ورق‌سازی، کارتن‌سازی و ارسال روی هر ردیف کلیک کنید.
            </p>
          </div>

          {completedOrders.length > 0 && (
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#8D9EB5]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو با پیش‌فاکتور، کد، مشتری، راننده یا بارنامه..."
                className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          )}
        </div>

        {completedOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-8 text-center text-xs text-[#8D9EB5] dark:border-slate-700 dark:bg-slate-900/40">
            هنوز هیچ سفارشی پس از مرحله «ارسال» پایان نیافته است. با ثبت «تحویل و پایان سفارش» در بخش مدیریت ارسال، پرونده سفارش به‌صورت خودکار به این بخش منتقل می‌شود.
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCEBFF] p-6 text-center text-xs text-[#8D9EB5]">
            سفارشی با عبارت جستجو‌شده در بایگانی یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                  <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                  <th className="py-2.5 px-2 font-semibold">تیراژ / متراژ</th>
                  <th className="py-2.5 px-2 font-semibold">تاریخ نیاز / ارسال</th>
                  <th className="py-2.5 px-2 font-semibold">راننده و بارنامه</th>
                  <th className="py-2.5 px-2 font-semibold">وضعیت نهایی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredOrders.map((item) => {
                  const h = item.order.pdfData.headerSpecs;
                  const p = item.order.pdfData.packagingAndFooter;
                  const ship = item.unitExecution.shipping;
                  const isSelected = item.id === selectedId;

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/70 dark:bg-emerald-500/10'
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
                        <span className="block max-w-[200px] truncate text-slate-600 dark:text-slate-300">
                          {h.cartonName}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block font-bold text-slate-800 dark:text-slate-200">
                          ارسالی: {toPersianDigits(ship?.shippedQty || h.requestedQty)}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5]">
                          متراژ: {toPersianDigits(p.totalAreaM2)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums">
                        <span className="block text-[11px] text-[#8D9EB5]">
                          نیاز: {toPersianDigits(item.order.customerRequiredDate)}
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          ارسال: {toPersianDigits(ship?.dispatchDate || item.completedAt)}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="block font-semibold text-slate-800 dark:text-slate-200">
                          {ship?.driverName || '—'}
                        </span>
                        <span className="text-[11px] text-[#8D9EB5] tabular-nums">
                          بارنامه: {toPersianDigits(ship?.waybillNumber || '—')}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>تحویل و پایان یافته</span>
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

      {/* پرونده کامل فقط‌نمایشی سفارش انتخاب‌شده */}
      {activeRecord && (
        <div className="space-y-5">
          {/* سوابق اجرای مراحل در واحدهای کارخانه */}
          <section
            aria-label="گزارش کامل مراحل تولید و ارسال سفارش پایان یافته"
            className="rounded-xl border border-emerald-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-emerald-500/30 dark:bg-[#162033]"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
              <div>
                <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    سوابق اجرای مراحل کار — پیش‌فاکتور {toPersianDigits(activeRecord.order.pdfData.headerSpecs.proformaNumber)} ({activeRecord.order.pdfData.headerSpecs.customerName})
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-[#8D9EB5]">
                  زمان اتمام و بایگانی: {activeRecord.completedAt}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Lock className="h-3 w-3 text-[#589BFF]" />
                <span>فقط قابل نمایش</span>
              </span>
            </div>

            {/* ایستگاه‌های تخصیص‌داده‌شده در برنامه‌ریزی */}
            <div className="mb-5">
              <span className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-200">
                خطوط و دستگاه‌های تخصیص‌داده‌شده در مدیریت برنامه‌ریزی:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeRecord.managementRecord.selectedMachines.map((machine) => (
                  <span
                    key={machine}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                  >
                    <Check className="h-3 w-3" />
                    <span>{machine}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* ۴ کارت گزارش واحدها (ورق سازی، کارتن سازی، تاییدیه بازرگانی، ارسال) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* گزارش ورق سازی */}
              <div className="rounded-xl border border-[#EEEEEE] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-[#1D4ED8] dark:text-[#93C5FD]">
                  <Layers className="h-4 w-4" />
                  <span>۱. گزارش واحد ورق سازی</span>
                </h3>
                {activeRecord.unitExecution.sheet ? (
                  <div className="space-y-2.5">
                    <UnitReadOnlyField label="وضعیت" value={activeRecord.unitExecution.sheet.status} />
                    <div className="grid grid-cols-2 gap-2">
                      <UnitReadOnlyField
                        label="ورق تولیدشده"
                        value={activeRecord.unitExecution.sheet.producedSheetCount}
                      />
                      <UnitReadOnlyField
                        label="ضایعات ورق"
                        value={activeRecord.unitExecution.sheet.wasteSheetCount}
                      />
                    </div>
                    <UnitReadOnlyField
                      label="اپراتور / شیفت"
                      value={activeRecord.unitExecution.sheet.operatorName}
                    />
                    <UnitReadOnlyField
                      label="توضیحات"
                      value={activeRecord.unitExecution.sheet.unitNotes}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#8D9EB5]">گزارش جداگانه‌ای در مرحله ورق‌سازی ثبت نشده بود.</p>
                )}
              </div>

              {/* گزارش کارتن سازی */}
              <div className="rounded-xl border border-[#EEEEEE] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <Factory className="h-4 w-4" />
                  <span>۲. گزارش واحد کارتن سازی</span>
                </h3>
                {activeRecord.unitExecution.carton ? (
                  <div className="space-y-2.5">
                    <UnitReadOnlyField label="وضعیت" value={activeRecord.unitExecution.carton.status} />
                    <div className="grid grid-cols-2 gap-2">
                      <UnitReadOnlyField
                        label="کارتن تولیدشده"
                        value={activeRecord.unitExecution.carton.producedCartonCount}
                      />
                      <UnitReadOnlyField
                        label="بسته / پالت"
                        value={activeRecord.unitExecution.carton.packedPalletCount}
                      />
                    </div>
                    <UnitReadOnlyField
                      label="سرپرست / مسئول"
                      value={activeRecord.unitExecution.carton.supervisorName}
                    />
                    <UnitReadOnlyField
                      label="توضیحات"
                      value={activeRecord.unitExecution.carton.unitNotes}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#8D9EB5]">گزارش جداگانه‌ای در مرحله کارتن‌سازی ثبت نشده بود.</p>
                )}
              </div>

              {/* تاییدیه بازرگانی */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-500/30 dark:bg-teal-950/20">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-teal-800 dark:text-teal-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>۳. تاییدیه ارسال بازرگانی</span>
                </h3>
                {activeRecord.unitExecution.commercialApproval ? (
                  <div className="space-y-2.5">
                    <UnitReadOnlyField
                      label="وضعیت تاییدیه"
                      value={activeRecord.unitExecution.commercialApproval.status}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <UnitReadOnlyField
                        label="تاییدکننده (بازرگانی)"
                        value={activeRecord.unitExecution.commercialApproval.approverName}
                      />
                      <UnitReadOnlyField
                        label="تاریخ تاییدیه"
                        value={activeRecord.unitExecution.commercialApproval.approvalDate}
                      />
                    </div>
                    <UnitReadOnlyField
                      label="توضیحات چک نهایی"
                      value={activeRecord.unitExecution.commercialApproval.approvalNotes}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#8D9EB5]">تاییدیه جداگانه‌ای در بازرگانی ثبت نشده بود.</p>
                )}
              </div>

              {/* گزارش ارسال */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-500/30 dark:bg-emerald-950/20">
                <h3 className="mb-3 flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                  <Truck className="h-4 w-4" />
                  <span>۴. گزارش واحد ارسال و تحویل</span>
                </h3>
                {activeRecord.unitExecution.shipping ? (
                  <div className="space-y-2.5">
                    <UnitReadOnlyField label="وضعیت نهایی" value={activeRecord.unitExecution.shipping.status} />
                    <div className="grid grid-cols-2 gap-2">
                      <UnitReadOnlyField
                        label="نام راننده / باربری"
                        value={activeRecord.unitExecution.shipping.driverName}
                      />
                      <UnitReadOnlyField
                        label="پلاک خودرو"
                        value={activeRecord.unitExecution.shipping.vehiclePlate}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <UnitReadOnlyField
                        label="شماره بارنامه"
                        value={activeRecord.unitExecution.shipping.waybillNumber}
                      />
                      <UnitReadOnlyField
                        label="تاریخ ارسال"
                        value={activeRecord.unitExecution.shipping.dispatchDate}
                      />
                    </div>
                    <UnitReadOnlyField
                      label="تعداد ارسال‌شده"
                      value={activeRecord.unitExecution.shipping.shippedQty}
                      highlight
                    />
                    <UnitReadOnlyField
                      label="توضیحات ارسال"
                      value={activeRecord.unitExecution.shipping.unitNotes}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#8D9EB5]">اطلاعات ارسال ثبت نشده است.</p>
                )}
              </div>
            </div>
          </section>

          {/* مشخصات کامل دستور تولید (Read-Only) */}
          <ProductionOrderDetails data={activeRecord.order.pdfData} />
        </div>
      )}
    </div>
  );
}
