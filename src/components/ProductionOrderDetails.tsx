import {
  AlertTriangle,
  Check,
  Cog,
  FileSignature,
  Layers,
  Lock,
  PackageCheck,
  Send,
} from 'lucide-react';
import type { DualOptionState, PdfProductionOrderData } from '../types/productionPlanning';
import { toPersianDigits } from '../utils/planningLogic';

interface ProductionOrderDetailsProps {
  data: PdfProductionOrderData;
}

function ReadOnlyField({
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

function DualIndicatorRow({
  label,
  firstOptionLabel,
  secondOptionLabel,
  activeState,
}: {
  label: string;
  firstOptionLabel: string;
  secondOptionLabel: string;
  activeState: DualOptionState;
}) {
  const firstIsActive = activeState === 'first';
  const secondIsActive = activeState === 'second';

  return (
    <tr className="bg-white dark:bg-[#162033]">
      <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200">{label}</td>
      <td className="py-2.5 px-3 text-center">
        <span
          className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold cursor-not-allowed ${
            firstIsActive
              ? 'border-emerald-400 bg-emerald-50 text-emerald-800 shadow-xs dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200'
              : 'border-[#E5E7EB] bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500'
          }`}
        >
          {firstIsActive && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />}
          <span>{firstOptionLabel}</span>
          <span className="font-mono text-sm">{firstIsActive ? '*' : '-'}</span>
        </span>
      </td>
      <td className="py-2.5 px-3 text-center">
        <span
          className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold cursor-not-allowed ${
            secondIsActive
              ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1E3A5F] shadow-xs dark:border-[#589BFF]/50 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]'
              : 'border-[#E5E7EB] bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500'
          }`}
        >
          {secondIsActive && <Check className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#93C5FD] shrink-0" />}
          <span>{secondOptionLabel}</span>
          <span className="font-mono text-sm">{secondIsActive ? '*' : '-'}</span>
        </span>
      </td>
    </tr>
  );
}

export function ProductionOrderDetails({ data }: ProductionOrderDetailsProps) {
  const { headerSpecs, sheetSpecs, conversionSpecs, packagingAndFooter } = data;
  const ops = conversionSpecs.operationStates;

  const printState: DualOptionState = ops ? ops.print : conversionSpecs.hasPrint ? 'first' : 'second';
  const glueState: DualOptionState = ops
    ? ops.glueOrStaple
    : conversionSpecs.glueOrStaple === '-'
      ? 'none'
      : conversionSpecs.glueOrStaple === 'منگنه'
        ? 'second'
        : 'first';
  const mohammadLogoState: DualOptionState = ops
    ? ops.mohammadLogo
    : conversionSpecs.hasMohammadLogo
      ? 'first'
      : 'second';
  const standardMarkState: DualOptionState = ops
    ? ops.standardMark
    : conversionSpecs.hasStandardMark
      ? 'first'
      : 'second';
  const handleState: DualOptionState = ops ? ops.handle : conversionSpecs.hasHandle ? 'first' : 'second';
  const punchState: DualOptionState = ops ? ops.punch : conversionSpecs.hasPunch ? 'first' : 'second';
  const palletState: DualOptionState =
    packagingAndFooter.palletizingState ?? (packagingAndFooter.hasPalletizing ? 'first' : 'second');

  return (
    <div
      aria-label="اطلاعات استخراج‌شده از اکسل دستور تولید (فقط قابل مشاهده)"
      className="space-y-5"
    >
      {/* بخش ۱: سربرگ و مشخصات پیش‌فاکتور (واحد ارسال) */}
      <section
        aria-label="سربرگ و مشخصات پیش‌فاکتور (واحد ارسال)"
        className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <Send className="h-4 w-4 text-[#589BFF]" />
            <span>سربرگ و مشخصات پیش‌فاکتور (واحد ارسال)</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-[#589BFF]" />
            <span>فقط قابل مشاهده (غیرقابل تغییر)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ReadOnlyField label="تاریخ دستور تولید" value={headerSpecs.orderDate} />
          <ReadOnlyField label="کد محصول" value={headerSpecs.productCode} highlight />
          <ReadOnlyField label="نوع پیش فاکتور" value={headerSpecs.proformaType} />
          <ReadOnlyField label="شماره پیش فاکتور" value={headerSpecs.proformaNumber} highlight />

          <ReadOnlyField label="نام مشتری" value={headerSpecs.customerName} />
          <ReadOnlyField
            label="نام کارتن"
            value={headerSpecs.cartonName}
            colSpan="sm:col-span-2 lg:col-span-3"
          />

          <ReadOnlyField label="تعداد درخواست" value={headerSpecs.requestedQty} />
          <ReadOnlyField label="تاریخ نیاز ثبت‌شده در فایل" value={headerSpecs.formRequiredDate} />
          <ReadOnlyField
            label="هزینه حمل"
            value={headerSpecs.shippingCost}
            colSpan="sm:col-span-2"
          />

          <ReadOnlyField
            label="آدرس حمل"
            value={headerSpecs.shippingAddress}
            colSpan="sm:col-span-2 lg:col-span-3"
          />
          <ReadOnlyField label="تلفن رابط" value={headerSpecs.contactPhone} />
        </div>
      </section>

      {/* بخش ۲: اطلاعات مورد نیاز خط ورق */}
      <section
        aria-label="اطلاعات مورد نیاز خط ورق"
        className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <Layers className="h-4 w-4 text-[#589BFF]" />
            <span>اطلاعات مورد نیاز خط ورق</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-[#589BFF]" />
            <span>فقط قابل مشاهده (غیرقابل تغییر)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ReadOnlyField label="ترکیب ورق" value={sheetSpecs.sheetComposition} />
          <ReadOnlyField
            label="نوع کارتن"
            value={sheetSpecs.cartonTypeSummary}
            colSpan="sm:col-span-2"
          />
          <ReadOnlyField label="تعداد لایه" value={sheetSpecs.layerCount} />
        </div>

        {/* ابعاد خارجی کارتن (۴ کادر) و ابعاد تیغ به تیغ گسترده (۲ کادر) */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#F3F3F3] pt-4 lg:grid-cols-3 dark:border-slate-800">
          <div className="lg:col-span-2">
            <h3 className="mb-2 text-xs font-bold text-[#589BFF]">ابعاد خارجی کارتن</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <ReadOnlyField label="طول خارجی" value={sheetSpecs.externalLengthCm} />
              <ReadOnlyField label="عرض خارجی" value={sheetSpecs.externalWidthCm} />
              <ReadOnlyField label="ارتفاع خارجی" value={sheetSpecs.externalHeightCm} />
              <ReadOnlyField label="شیت" value={sheetSpecs.externalSheetCm} />
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold text-[#589BFF]">ابعاد تیغ به تیغ گسترده</h3>
            <div className="grid grid-cols-2 gap-3">
              <ReadOnlyField label="طول تیغ به تیغ" value={sheetSpecs.dieCutLengthCm} />
              <ReadOnlyField label="عرض تیغ به تیغ" value={sheetSpecs.dieCutWidthCm} />
            </div>
          </div>
        </div>

        {/* تعداد ورق، ابعاد ورق، لب درب بالا و پایین و نوع فلوت */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-3 lg:grid-cols-6 dark:border-slate-800">
          <ReadOnlyField label="تعداد ورق" value={sheetSpecs.sheetCount} highlight />
          <ReadOnlyField label="طول ورق" value={sheetSpecs.sheetLengthCm} />
          <ReadOnlyField label="عرض ورق" value={sheetSpecs.sheetWidthCm} />
          <ReadOnlyField label="لب درب بالا" value={sheetSpecs.topFlapCm} />
          <ReadOnlyField label="لب درب پایین" value={sheetSpecs.bottomFlapCm} />
          <ReadOnlyField label="نوع فلوت" value={sheetSpecs.fluteType} />
        </div>

        {/* جدول ۵ لایه ترکیب ورق و عرض کاغذ (ستون‌ها از راست به چپ: رویه، فلوت E/B، لایه میانی، فلوت C، زیره) */}
        <div className="mt-4 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <h3 className="mb-2 text-xs font-bold text-[#589BFF]">
            جدول ۵ لایه ترکیب ورق و عرض کاغذ
          </h3>
          <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
            <table className="w-full min-w-[680px] text-center text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="py-2 px-3 text-right font-semibold">مشخصه</th>
                  {sheetSpecs.layersTable.map((layer, idx) => (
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
                  {sheetSpecs.layersTable.map((layer, idx) => (
                    <td
                      key={idx}
                      className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white"
                    >
                      {toPersianDigits(layer.paperDescription)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-white dark:bg-[#162033]">
                  <td className="py-2.5 px-3 text-right font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    عرض کاغذ
                  </td>
                  {sheetSpecs.layersTable.map((layer, idx) => (
                    <td
                      key={idx}
                      className="py-2.5 px-3 font-bold text-[#1D4ED8] dark:text-[#7BB1FF]"
                    >
                      {toPersianDigits(layer.paperWidthCm)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* بخش ۳: اطلاعات مورد نیاز واحد تبدیل */}
      <section
        aria-label="اطلاعات مورد نیاز واحد تبدیل"
        className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <Cog className="h-4 w-4 text-[#589BFF]" />
            <span>اطلاعات مورد نیاز واحد تبدیل</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-[#589BFF]" />
            <span>فقط قابل مشاهده (غیرقابل تغییر)</span>
          </span>
        </div>

        {/* هشدار کلیشه جدید (سلول G24 در صورت غیرخالی بودن) */}
        {conversionSpecs.newClicheWarning.trim() !== '' && (
          <div
            role="note"
            aria-label="هشدار کلیشه جدید"
            className="mb-4 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{toPersianDigits(conversionSpecs.newClicheWarning)}</span>
          </div>
        )}

        {/* جدول کد کلیشه و رنگ لت اول (۵ ستون) */}
        <div>
          <h3 className="mb-2 text-xs font-bold text-[#589BFF]">جدول کد کلیشه و رنگ لت اول (۵ ستون)</h3>
          <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
            <table className="w-full min-w-[560px] text-center text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="py-2 px-3 text-right font-semibold">عنوان</th>
                  {conversionSpecs.clicheColumns.map((col) => (
                    <th key={col.columnNumber} className="py-2 px-3 font-semibold">
                      ستون {toPersianDigits(col.columnNumber)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                <tr className="bg-white dark:bg-[#162033]">
                  <td className="py-2 px-3 text-right font-bold text-slate-700 dark:text-slate-200">
                    کد کلیشه
                  </td>
                  {conversionSpecs.clicheColumns.map((col) => (
                    <td
                      key={col.columnNumber}
                      className="py-2 px-3 font-bold text-slate-900 dark:text-white"
                    >
                      {toPersianDigits(col.clicheCode)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-white dark:bg-[#162033]">
                  <td className="py-2 px-3 text-right font-bold text-slate-700 dark:text-slate-200">
                    رنگ
                  </td>
                  {conversionSpecs.clicheColumns.map((col) => (
                    <td
                      key={col.columnNumber}
                      className="py-2 px-3 font-semibold text-[#1D4ED8] dark:text-[#7BB1FF]"
                    >
                      {toPersianDigits(col.colorName)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* کد قالب و نوع قالب */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-2 dark:border-slate-800">
          <ReadOnlyField label="کد قالب" value={conversionSpecs.dieCode} />
          <ReadOnlyField label="نوع قالب" value={conversionSpecs.dieType} />
        </div>

        {/* جدول کلیشه لت دوم و رنگ (۵ ستون) */}
        <div className="mt-4 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <h3 className="mb-2 text-xs font-bold text-[#589BFF]">جدول کلیشه لت دوم و رنگ (۵ ستون)</h3>
          <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
            <table className="w-full min-w-[560px] text-center text-xs tabular-nums">
              <thead>
                <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="py-2 px-3 text-right font-semibold">عنوان</th>
                  {conversionSpecs.secondLathColumns.map((col) => (
                    <th key={col.columnNumber} className="py-2 px-3 font-semibold">
                      ستون {toPersianDigits(col.columnNumber)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                <tr className="bg-white dark:bg-[#162033]">
                  <td className="py-2 px-3 text-right font-bold text-slate-700 dark:text-slate-200">
                    کلیشه لت دوم
                  </td>
                  {conversionSpecs.secondLathColumns.map((col) => (
                    <td
                      key={col.columnNumber}
                      className="py-2 px-3 font-bold text-slate-900 dark:text-white"
                    >
                      {toPersianDigits(col.clicheCode)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-white dark:bg-[#162033]">
                  <td className="py-2 px-3 text-right font-bold text-slate-700 dark:text-slate-200">
                    رنگ
                  </td>
                  {conversionSpecs.secondLathColumns.map((col) => (
                    <td
                      key={col.columnNumber}
                      className="py-2 px-3 font-semibold text-[#1D4ED8] dark:text-[#7BB1FF]"
                    >
                      {toPersianDigits(col.colorName)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* جدول ۶ گانه وضعیت عملیات تبدیل (* فعال با تیک/هایلایت، - غیرفعال) */}
        <div className="mt-4 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <h3 className="mb-2 text-xs font-bold text-[#589BFF]">
            جدول ۶ گانه وضعیت عملیات تبدیل (گزینه فعال با تیک و * مشخص شده است)
          </h3>
          <div className="overflow-x-auto rounded-lg border border-[#EEEEEE] dark:border-slate-800">
            <table className="w-full min-w-[460px] text-right text-xs">
              <thead>
                <tr className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-800/70 dark:text-slate-300">
                  <th className="py-2 px-3 font-semibold">عنوان عملیات</th>
                  <th className="py-2 px-3 text-center font-semibold">حالت اول</th>
                  <th className="py-2 px-3 text-center font-semibold">حالت دوم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                <DualIndicatorRow
                  label="چاپ"
                  firstOptionLabel="دارد"
                  secondOptionLabel="ندارد"
                  activeState={printState}
                />
                <DualIndicatorRow
                  label="لب چسب"
                  firstOptionLabel="لب چسب"
                  secondOptionLabel="منگنه"
                  activeState={glueState}
                />
                <DualIndicatorRow
                  label="لوگو کارتن محمد"
                  firstOptionLabel="دارد"
                  secondOptionLabel="ندارد"
                  activeState={mohammadLogoState}
                />
                <DualIndicatorRow
                  label="آرم استاندارد"
                  firstOptionLabel="دارد"
                  secondOptionLabel="ندارد"
                  activeState={standardMarkState}
                />
                <DualIndicatorRow
                  label="دسته"
                  firstOptionLabel="دارد"
                  secondOptionLabel="ندارد"
                  activeState={handleState}
                />
                <DualIndicatorRow
                  label="پانچ"
                  firstOptionLabel="دارد"
                  secondOptionLabel="ندارد"
                  activeState={punchState}
                />
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* بخش ۴: مشخصات بسته‌بندی، توضیحات و امضاها */}
      <section
        aria-label="مشخصات بسته‌بندی، توضیحات و امضاها"
        className="rounded-xl border border-[#DCEBFF] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <PackageCheck className="h-4 w-4 text-[#589BFF]" />
            <span>مشخصات بسته‌بندی، توضیحات و امضاها</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#F1F6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A5F] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-[#589BFF]" />
            <span>فقط قابل مشاهده (غیرقابل تغییر)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <ReadOnlyField label="تعداد در بسته" value={packagingAndFooter.unitsPerPack} />
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400">
              پالت کشی
            </span>
            <div className="flex h-9 items-center justify-between gap-2 rounded-lg border border-[#D3E3FF] bg-[#F1F6FF] px-2.5 text-xs font-bold cursor-not-allowed dark:border-slate-700 dark:bg-slate-800/80">
              <span
                className={`inline-flex items-center gap-1 ${
                  palletState === 'first'
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {palletState === 'first' && <Check className="h-3.5 w-3.5" />}
                <span>دارد ({palletState === 'first' ? '*' : '-'})</span>
              </span>
              <span className="text-slate-300 dark:text-slate-600">/</span>
              <span
                className={`inline-flex items-center gap-1 ${
                  palletState === 'second'
                    ? 'text-[#1E3A5F] dark:text-[#93C5FD]'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {palletState === 'second' && <Check className="h-3.5 w-3.5" />}
                <span>ندارد ({palletState === 'second' ? '*' : '-'})</span>
              </span>
            </div>
          </div>
          <ReadOnlyField label="متراژ (پایین برگ)" value={packagingAndFooter.totalAreaM2} highlight />
          <ReadOnlyField label="گراماژ (پایین برگ)" value={packagingAndFooter.totalGsm} highlight />
        </div>

        <div className="mt-3 flex flex-col gap-1">
          <span className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400">
            توضیحات
          </span>
          <textarea
            rows={2}
            value={toPersianDigits(packagingAndFooter.notes)}
            readOnly
            disabled
            aria-label="توضیحات"
            className="readonly-field w-full rounded-lg border px-3 py-2 text-[12.5px] font-semibold leading-relaxed"
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F3F3F3] pt-4 sm:grid-cols-2 dark:border-slate-800">
          <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/50">
            <FileSignature className="h-4 w-4 text-[#589BFF] shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                امضاء تنظیم کننده
              </span>
              <input
                type="text"
                value={toPersianDigits(packagingAndFooter.preparedBySignature)}
                readOnly
                disabled
                aria-label="امضاء تنظیم کننده"
                className="w-full bg-transparent text-[13px] font-bold text-slate-900 dark:text-white cursor-not-allowed focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/50">
            <FileSignature className="h-4 w-4 text-[#22C58B] shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                امضا تایید کننده
              </span>
              <input
                type="text"
                value={toPersianDigits(packagingAndFooter.approvedBySignature)}
                readOnly
                disabled
                aria-label="امضا تایید کننده"
                className="w-full bg-transparent text-[13px] font-bold text-slate-900 dark:text-white cursor-not-allowed focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
