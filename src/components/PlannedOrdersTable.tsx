import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  ProductionPlanRecord,
  ProductionStatusTone,
} from '../types/productionPlanning';
import {
  formatNumberFa,
  toPersianDigits,
} from '../utils/planningLogic';

interface PlannedOrdersTableProps {
  records: ProductionPlanRecord[];
  activeRecordId: string | null;
  onSelectForEdit: (record: ProductionPlanRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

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

export function PlannedOrdersTable({
  records,
  activeRecordId,
  onSelectForEdit,
  onDeleteRecord,
}: PlannedOrdersTableProps) {
  return (
    <section
      aria-label="لیست سفارش‌های برنامه‌ریزی‌شده"
      className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
            ۳. لیست دستور تولیدهای برنامه‌ریزی‌شده ({formatNumberFa(records.length)})
          </h2>
          <p className="mt-0.5 text-xs text-[#8D9EB5]">
            تمامی اطلاعات دستور تولید به همراه وضعیت رنگی برنامه‌ریزی (سبز / زرد / قرمز) ذخیره شده است؛ برای مشاهده کامل جزئیات یا ویرایش روی ردیف کلیک کنید.
          </p>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-7 text-center text-xs text-[#8D9EB5] dark:border-slate-700 dark:bg-slate-900/40">
          هنوز هیچ دستور تولیدی ثبت نشده است. پس از بارگذاری فایل اکسل «دستور تولید» و تکمیل فرم بالا، روی «ثبت برنامه‌ریزی» کلیک کنید.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-right text-xs">
            <thead>
              <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                <th className="py-2.5 px-2 font-semibold">پیش‌فاکتور / کد</th>
                <th className="py-2.5 px-2 font-semibold">مشتری و کارتن</th>
                <th className="py-2.5 px-2 font-semibold">ورق و گراماژ</th>
                <th className="py-2.5 px-2 font-semibold">تاریخ دستور / نیاز</th>
                <th className="py-2.5 px-2 font-semibold">وضعیت تولید</th>
                <th className="py-2.5 px-2 font-semibold">جزئیات وضعیت</th>
                <th className="py-2.5 px-2 font-semibold text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
              {records.map((record) => {
                const h = record.pdfData.headerSpecs;
                const s = record.pdfData.sheetSpecs;
                const p = record.pdfData.packagingAndFooter;
                const badge = TONE_BADGE_MAP[record.statusTone];
                const BadgeIcon = badge.Icon;
                const isActive = record.id === activeRecordId;

                return (
                  <tr
                    key={record.id}
                    onClick={() => onSelectForEdit(record)}
                    className={`cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#EEF5FF]/70 dark:bg-[#589BFF]/10'
                        : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span className="block font-bold text-[#589BFF] tabular-nums">
                        {toPersianDigits(h.proformaNumber)} ({h.proformaType})
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                        کد: {toPersianDigits(h.productCode)}
                      </span>
                    </td>

                    <td className="py-2.5 px-2">
                      <span className="block font-bold text-slate-900 dark:text-white">
                        {h.customerName}
                      </span>
                      <span className="block max-w-[170px] truncate font-medium text-slate-700 dark:text-slate-200">
                        {h.cartonName}
                      </span>
                      <span className="text-[11px] text-[#8D9EB5] tabular-nums">
                        تیراژ: {toPersianDigits(h.requestedQty)} | ورق: {toPersianDigits(s.sheetCount)}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap tabular-nums">
                      <span className="block font-semibold text-slate-800 dark:text-slate-200">
                        فلوت {s.fluteType} ({toPersianDigits(s.layerCount)})
                      </span>
                      <span className="text-[11px] text-[#8D9EB5]">
                        گراماژ: {toPersianDigits(p.totalGsm)} | متراژ: {toPersianDigits(p.totalAreaM2)}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap tabular-nums">
                      <span className="block text-[11px] text-[#8D9EB5]">
                        {toPersianDigits(h.orderDate)}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {toPersianDigits(record.customerRequiredDate)}
                      </span>
                    </td>

                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        data-tone={record.statusTone}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${badge.wrapper}`}
                      >
                        <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>{badge.label}</span>
                      </span>
                    </td>

                    <td className="py-2.5 px-2">
                      <span className="block font-bold text-slate-800 dark:text-slate-200">
                        {record.subOption}
                      </span>
                      {record.coordinationNotes.trim() !== '' && (
                        <span className="mt-0.5 block max-w-[140px] truncate text-[11px] text-amber-700 dark:text-amber-300">
                          {record.coordinationNotes}
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectForEdit(record);
                          }}
                          aria-label={`ویرایش برنامه‌ریزی ${h.productCode}`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 text-[11px] font-bold text-[#589BFF] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>ویرایش</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRecord(record.id);
                          }}
                          aria-label={`حذف سفارش ${h.productCode}`}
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
  );
}
