import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Save,
  XCircle,
} from 'lucide-react';
import type {
  FeasibilityChoice,
  ProductionPlanDraft,
} from '../types/productionPlanning';
import {
  CANNOT_PRODUCE_OPTIONS,
  CAN_PRODUCE_GREEN_OPTIONS,
  CAN_PRODUCE_OPTIONS,
  getProductionStatusTone,
  requiresCoordination,
  toPersianDigits,
} from '../utils/planningLogic';
import { JalaliDatePicker } from './JalaliDatePicker';

interface ProductionDecisionFormProps {
  draft: ProductionPlanDraft;
  editingRecordId: string | null;
  validationErrors: string[];
  onChangeDraft: (updater: (prev: ProductionPlanDraft) => ProductionPlanDraft) => void;
  onCancelEdit: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProductionDecisionForm({
  draft,
  editingRecordId,
  validationErrors,
  onChangeDraft,
  onCancelEdit,
  onSubmit,
}: ProductionDecisionFormProps) {
  const statusTone = getProductionStatusTone(draft.feasibility, draft.subOption);
  const needsCoordination = requiresCoordination(draft.feasibility, draft.subOption);

  const handleFeasibilitySelect = (next: FeasibilityChoice) => {
    onChangeDraft((prev) => ({
      ...prev,
      feasibility: next,
      subOption: prev.feasibility === next ? prev.subOption : '',
      coordinationNotes: prev.feasibility === next ? prev.coordinationNotes : '',
    }));
  };

  // رنگ پویای کارت «امکان تولید دارد» (سبز برای در صف تولید/تولید، زرد برای ۶ گزینه دیگر)
  const canProduceCardClass = (() => {
    if (draft.feasibility !== 'can_produce') {
      return 'border-[#E5E7EB] bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';
    }
    if (statusTone === 'green') {
      return 'border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/25 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200';
    }
    if (statusTone === 'amber') {
      return 'border-amber-500 bg-amber-50 text-amber-900 ring-2 ring-amber-500/25 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-200';
    }
    return 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] ring-2 ring-[#589BFF]/20 dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]';
  })();

  // رنگ کارت «امکان تولید ندارد» (قرمز در صورت انتخاب)
  const cannotProduceCardClass =
    draft.feasibility === 'cannot_produce'
      ? 'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-500/25 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-200'
      : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="پنل تصمیم‌گیری برنامه‌ریزی تولید"
      className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <CalendarClock className="h-4 w-4 text-[#589BFF]" />
            <span>۲. پنل تصمیم‌گیری برنامه‌ریزی تولید</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#8D9EB5]">
            {draft.pdfData
              ? `دستور تولید فعال: پیش‌فاکتور ${toPersianDigits(draft.pdfData.headerSpecs.proformaNumber)} — ${draft.pdfData.headerSpecs.cartonName} (${toPersianDigits(draft.pdfData.headerSpecs.productCode)}) — ${draft.pdfData.headerSpecs.customerName}`
              : 'پس از آپلود فایل اکسل «دستور تولید» یا بارگذاری نمونه، مراحل زیر را تکمیل و ثبت کنید.'}
          </p>
        </div>

        {editingRecordId && (
          <div className="flex items-center gap-2">
            <span className="rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 py-1 text-xs font-bold text-[#2563EB] dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]">
              در حال ویرایش سفارش ثبت‌شده
            </span>
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-md border border-[#EEEEEE] px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              انصراف از ویرایش
            </button>
          </div>
        )}
      </div>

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

      <div className="space-y-6">
        {/* مرحله اول: تاریخ نیاز مشتری */}
        <div className="rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#589BFF] text-xs font-bold text-white">
              ۱
            </span>
            <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white">
              مرحله اول: تاریخ نیاز مشتری
            </h3>
          </div>

          <div className="max-w-sm">
            <JalaliDatePicker
              id="customer-required-date"
              label="تاریخ آماده شدن سفارش برای مشتری (شمسی)"
              value={draft.customerRequiredDate}
              onChange={(val) =>
                onChangeDraft((prev) => ({ ...prev, customerRequiredDate: val }))
              }
              required
            />
          </div>
        </div>

        {/* مرحله دوم: امکان تولید */}
        <div className="rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#589BFF] text-xs font-bold text-white">
              ۲
            </span>
            <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white">
              مرحله دوم: امکان تولید <span className="text-rose-500">*</span>
            </h3>
          </div>

          {/* دو دکمه انتخابی در کنار هم */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-start">
            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-status-tone={draft.feasibility === 'can_produce' ? (statusTone ?? 'neutral') : 'idle'}
                onClick={() => handleFeasibilitySelect('can_produce')}
                aria-pressed={draft.feasibility === 'can_produce'}
                className={`w-full rounded-xl border-2 px-4 py-3.5 text-right transition-all ${canProduceCardClass}`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-2.5 text-sm font-extrabold">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    <span>امکان تولید دارد</span>
                  </span>
                  {draft.feasibility === 'can_produce' && statusTone === 'green' && (
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      سبز / آماده تولید
                    </span>
                  )}
                  {draft.feasibility === 'can_produce' && statusTone === 'amber' && (
                    <span className="rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      زرد / هشدار
                    </span>
                  )}
                </span>
              </button>

              {/* دقیقاً پایین دکمه/کارت در صورت انتخاب ۶ گزینه زرد */}
              {needsCoordination && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>نیاز به هماهنگی دارد</span>
                </div>
              )}
            </div>

            <button
              type="button"
              data-status-tone={draft.feasibility === 'cannot_produce' ? 'red' : 'idle'}
              onClick={() => handleFeasibilitySelect('cannot_produce')}
              aria-pressed={draft.feasibility === 'cannot_produce'}
              className={`w-full rounded-xl border-2 px-4 py-3.5 text-right transition-all ${cannotProduceCardClass}`}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-sm font-extrabold">
                  <XCircle className="h-5 w-5 shrink-0" />
                  <span>امکان تولید ندارد</span>
                </span>
                {draft.feasibility === 'cannot_produce' && (
                  <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    قرمز / متوقف
                  </span>
                )}
              </span>
            </button>
          </div>

          {/* ۸ گزینه زیرمجموعه «امکان تولید دارد» */}
          {draft.feasibility === 'can_produce' && (
            <div className="mt-4 space-y-3 border-t border-[#E6EEF8] pt-4 dark:border-slate-800">
              <div>
                <p className="mb-2.5 text-[12.5px] font-bold text-slate-800 dark:text-slate-200">
                  وضعیت تولید (یکی از ۸ گزینه زیر را انتخاب کنید) <span className="text-rose-500">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {CAN_PRODUCE_OPTIONS.map((opt) => {
                    const isSelected = draft.subOption === opt;
                    const isGreenOpt = (CAN_PRODUCE_GREEN_OPTIONS as readonly string[]).includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          onChangeDraft((prev) => ({
                            ...prev,
                            subOption: opt,
                            coordinationNotes: isGreenOpt ? '' : prev.coordinationNotes,
                          }))
                        }
                        className={`flex items-center justify-between gap-2 rounded-lg border-2 px-3 py-2.5 text-right text-xs font-bold transition-all ${
                          isSelected
                            ? isGreenOpt
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/20 dark:text-emerald-200'
                              : 'border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-500/20 dark:text-amber-200'
                            : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <span>{opt}</span>
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                            isGreenOpt ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* کادر اجباری توضیحات هماهنگی برای ۶ گزینه زرد */}
              {needsCoordination && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-500/40 dark:bg-amber-950/25">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="coordination-notes"
                      className="text-[12.5px] font-bold text-amber-950 dark:text-amber-100"
                    >
                      توضیحات هماهنگی <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="coordination-notes"
                      rows={2}
                      required
                      value={draft.coordinationNotes}
                      onChange={(e) =>
                        onChangeDraft((prev) => ({ ...prev, coordinationNotes: e.target.value }))
                      }
                      placeholder="جزئیات هماهنگی برای کلیشه، قالب، پوستر یا کاغذ را وارد کنید (تکمیل الزامی است)..."
                      className="w-full rounded-lg border border-amber-300 bg-white p-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 dark:border-amber-500/40 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ۲ گزینه زیرمجموعه «امکان تولید ندارد» */}
          {draft.feasibility === 'cannot_produce' && (
            <div className="mt-4 space-y-2 border-t border-rose-200/70 pt-4 dark:border-rose-500/20">
              <p className="mb-2.5 text-[12.5px] font-bold text-rose-800 dark:text-rose-200">
                دلیل عدم امکان تولید (یکی از ۲ گزینه زیر را انتخاب کنید) <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                {CANNOT_PRODUCE_OPTIONS.map((opt) => {
                  const isSelected = draft.subOption === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        onChangeDraft((prev) => ({ ...prev, subOption: opt }))
                      }
                      className={`flex items-center justify-between gap-2 rounded-lg border-2 px-3.5 py-2.5 text-right text-xs font-bold transition-all ${
                        isSelected
                          ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/20 dark:text-rose-200'
                          : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-rose-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <span>{opt}</span>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* دکمه ثبت */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
        <p className="text-xs text-[#8D9EB5]">
          تکمیل تمامی مراحل و فیلدهای اجباری (فایل اکسل، تاریخ نیاز مشتری، امکان تولید، زیرگزینه و توضیحات هماهنگی) برای تایید و ثبت الزامی است.
        </p>

        <button
          type="submit"
          className="flex h-10 items-center gap-2 rounded-lg bg-[#589BFF] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
        >
          <Save className="h-4 w-4" />
          <span>{editingRecordId ? 'به‌روزرسانی برنامه‌ریزی' : 'ثبت برنامه‌ریزی'}</span>
        </button>
      </div>
    </form>
  );
}
