import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';

interface ExcelUploadCardProps {
  sourceFileName: string;
  hasExtractedData: boolean;
  isExtracting: boolean;
  extractionError: string | null;
  extractionMethodLabel: string | null;
  onUploadFile: (file: File) => void;
  onClearLoadedFile: () => void;
}

export function ExcelUploadCard({
  sourceFileName,
  hasExtractedData,
  isExtracting,
  extractionError,
  extractionMethodLabel,
  onUploadFile,
  onClearLoadedFile,
}: ExcelUploadCardProps) {
  const [isDragging, setIsDragging] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onUploadFile(files[0]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <section
      aria-label="آپلود فایل اکسل دستور تولید"
      className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
            <FileSpreadsheet className="h-4 w-4 text-[#589BFF]" />
            <span>۱. آپلود فایل اکسل (.xlsx / .xls) و خواندن شیت «دستور تولید ورق»</span>
          </h2>
        </div>

        {hasExtractedData && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClearLoadedFile}
              disabled={isExtracting}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-[#EEEEEE] bg-white px-3 text-xs font-semibold text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>پاک کردن فایل</span>
            </button>
          </div>
        )}
      </div>

      {/* Drag & Drop Zone */}
      <div
        onClick={() => {
          if (!isExtracting && !hasExtractedData) {
            fileInputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
          !isExtracting && !hasExtractedData ? 'cursor-pointer' : ''
        } ${
          isDragging
            ? 'border-[#589BFF] bg-[#EEF5FF]/80 dark:bg-[#589BFF]/15'
            : hasExtractedData
              ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-500/40 dark:bg-emerald-950/20'
              : 'border-[#DCEBFF] bg-[#FAFCFF] hover:border-[#589BFF] dark:border-slate-700 dark:bg-slate-900/50'
        }`}
      >
        <input
          ref={fileInputRef}
          id="excel-production-order-upload"
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          aria-label="انتخاب فایل اکسل دستور تولید"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
        />

        {isExtracting ? (
          <div className="flex flex-col items-center gap-2.5 py-2">
            <Loader2 className="h-8 w-8 animate-spin text-[#589BFF]" />
            <p className="text-sm font-bold text-slate-800 dark:text-white">
              در حال خواندن سلول‌های شیت «دستور تولید ورق»...
            </p>
            <p className="text-xs text-[#8D9EB5]">
              تمام مشخصات سربرگ، خط ورق، واحد تبدیل و بسته‌بندی به‌صورت خودکار استخراج می‌شوند.
            </p>
          </div>
        ) : hasExtractedData ? (
          <div className="flex flex-col items-center gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-sm font-bold text-slate-900 dark:text-white" dir="ltr">
                {sourceFileName}
              </span>
              {extractionMethodLabel && (
                <span className="rounded-md bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-semibold text-[#589BFF] dark:bg-[#589BFF]/20 dark:text-[#7BB1FF]">
                  {extractionMethodLabel}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              اطلاعات شیت «دستور تولید ورق» با موفقیت استخراج و جایگذاری شد. برای تغییر فایل، فایل جدیدی رها کنید یا دکمه زیر را بزنید.
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#DCEBFF] bg-white px-3.5 text-xs font-bold text-[#589BFF] hover:bg-[#EEF5FF] dark:border-slate-700 dark:bg-slate-800"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>انتخاب فایل اکسل دیگر (.xlsx / .xls)</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF5FF] text-[#589BFF] dark:bg-[#589BFF]/20">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-white">
                فایل اکسل (.xlsx یا .xls) را اینجا بکشید و رها کنید
              </p>
              <p className="mt-1 text-xs text-[#8D9EB5]">
                استخراج مستقیم سلول‌های شیت «دستور تولید ورق» در مرورگر بدون نیاز به ویرایش دستی
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-1 inline-flex h-9 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5]"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>انتخاب فایل اکسل (.xlsx / .xls)</span>
            </button>
          </div>
        )}
      </div>

      {extractionError && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{extractionError}</span>
        </div>
      )}
    </section>
  );
}
