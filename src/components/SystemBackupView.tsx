import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  History,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  SiteBackupCounts,
  SiteBackupPayload,
  SiteBackupSnapshot,
} from '../types/productionPlanning';
import {
  MAX_BACKUP_FILE_BYTES,
  formatBytesFa,
  parseAndValidateSiteBackupJson,
  triggerJsonBackupDownload,
} from '../utils/backupUtils';
import { formatNumberFa } from '../utils/planningLogic';

interface SystemBackupViewProps {
  currentCounts: SiteBackupCounts;
  estimatedSizeBytes: number;
  snapshots: SiteBackupSnapshot[];
  onDownloadJsonBackup: (note?: string) => Promise<void>;
  onSaveLocalSnapshot: (label?: string) => Promise<void>;
  onExportFullExcel: () => Promise<void>;
  onRestoreBackup: (
    payload: SiteBackupPayload
  ) => Promise<{ ok: boolean; summary?: string; warning?: string; error?: string }>;
  onDeleteSnapshot: (snapshotId: string) => void;
}

export function SystemBackupView({
  currentCounts,
  estimatedSizeBytes,
  snapshots,
  onDownloadJsonBackup,
  onSaveLocalSnapshot,
  onExportFullExcel,
  onRestoreBackup,
  onDeleteSnapshot,
}: SystemBackupViewProps) {
  const [backupNote, setBackupNote] = React.useState('');
  const [isExporting, setIsExporting] = React.useState(false);

  // Upload & restore state
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = React.useState<{
    sourceLabel: string;
    payload: SiteBackupPayload;
    checksumVerified: boolean;
  } | null>(null);
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = React.useState(false);
  const [restoreError, setRestoreError] = React.useState<string | null>(null);
  const [restoreFeedback, setRestoreFeedback] = React.useState<{
    summary: string;
    warning?: string;
  } | null>(null);
  const [isRestoring, setIsRestoring] = React.useState(false);

  const [pendingDeleteSnapshotId, setPendingDeleteSnapshotId] = React.useState<string | null>(
    null
  );

  const latestSnapshot = snapshots[0] ?? null;

  const handleDownloadClick = async () => {
    setIsExporting(true);
    try {
      await onDownloadJsonBackup(backupNote.trim() || undefined);
      setBackupNote('');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSnapshotClick = async () => {
    setIsExporting(true);
    try {
      await onSaveLocalSnapshot(backupNote.trim() || undefined);
      setBackupNote('');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExcelClick = async () => {
    setIsExporting(true);
    try {
      await onExportFullExcel();
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError(null);
    setRestoreFeedback(null);
    setConfirmOverwriteChecked(false);

    if (!file.name.toLowerCase().endsWith('.json') && !file.type.includes('json')) {
      setRestoreError('فقط فایل‌های پشتیبان با پسوند .json مجاز هستند.');
      return;
    }

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setRestoreError('حجم فایل پشتیبان نباید بیشتر از ۱۵ مگابایت باشد.');
      return;
    }

    try {
      const text = await file.text();
      const result = await parseAndValidateSiteBackupJson(text);
      if (!result.ok) {
        setPendingRestore(null);
        setRestoreError(result.error);
        return;
      }
      setPendingRestore({
        sourceLabel: file.name,
        payload: result.payload,
        checksumVerified: result.checksumVerified,
      });
    } catch {
      setPendingRestore(null);
      setRestoreError('خطا در خواندن فایل پشتیبان. لطفاً از سالم بودن فایل مطمئن شوید.');
    }
  };

  const handleSelectSnapshotForRestore = (snapshot: SiteBackupSnapshot) => {
    setRestoreError(null);
    setRestoreFeedback(null);
    setConfirmOverwriteChecked(false);
    setPendingRestore({
      sourceLabel: `نقطه بازیابی: ${snapshot.label}`,
      payload: snapshot.payload,
      checksumVerified: true,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !confirmOverwriteChecked) return;
    setIsRestoring(true);
    setRestoreError(null);
    setRestoreFeedback(null);
    try {
      const res = await onRestoreBackup(pendingRestore.payload);
      if (!res.ok) {
        setRestoreError(res.error || 'بازیابی اطلاعات با خطا مواجه شد.');
        return;
      }
      setRestoreFeedback({
        summary: res.summary || 'اطلاعات سامانه با موفقیت بازیابی شد.',
        warning: res.warning,
      });
      setPendingRestore(null);
      setConfirmOverwriteChecked(false);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* هدر صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <DatabaseBackup className="h-5 w-5 text-[#589BFF]" />
            <span>پشتیبان‌گیری و بازیابی اطلاعات سامانه</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            تهیه نسخه پشتیبان کامل از سفارش‌ها، برنامه‌ریزی، گزارش‌های تولید، بایگانی پایان‌یافته‌ها و دسترسی اعضا (بدون ذخیره رمز عبور) به همراه بازیابی ایمن
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B] tabular-nums dark:text-slate-300">
          <span>
            حجم فعلی داده‌ها:{' '}
            <strong className="text-slate-900 dark:text-white">
              {formatBytesFa(estimatedSizeBytes)}
            </strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            |
          </span>
          <span>
            آخرین پشتیبان:{' '}
            <strong className="text-slate-900 dark:text-white">
              {latestSnapshot ? latestSnapshot.createdAtFa : 'ثبت نشده'}
            </strong>
          </span>
        </div>
      </div>

      {/* شاخص‌های تعداد رکوردهای فعلی سامانه */}
      <section
        aria-label="وضعیت فعلی داده‌های سامانه"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
            سفارش‌های فعال (بازرگانی)
          </span>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(currentCounts.records)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
            مدیریت برنامه‌ریزی
          </span>
          <p className="mt-1 text-2xl font-extrabold text-[#1D4ED8] tabular-nums dark:text-[#93C5FD]">
            {formatNumberFa(currentCounts.managementRecords)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
            گزارش‌های واحدهای تولید
          </span>
          <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums dark:text-amber-300">
            {formatNumberFa(currentCounts.unitExecutions)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
            سفارشات پایان یافته
          </span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">
            {formatNumberFa(currentCounts.completedOrders)}
          </p>
        </div>

        <div className="rounded-xl border border-[#EEEEEE] bg-white p-4 dark:border-slate-800 dark:bg-[#162033]">
          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
            اعضای سامانه
          </span>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-white">
            {formatNumberFa(currentCounts.members)}
          </p>
        </div>
      </section>

      {/* پیام نتیجه بازیابی */}
      {restoreFeedback && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{restoreFeedback.summary}</span>
          </div>
          {restoreFeedback.warning && (
            <p className="mt-1.5 pr-6 text-[11.5px] text-amber-800 dark:text-amber-200">
              {restoreFeedback.warning}
            </p>
          )}
        </div>
      )}

      {/* بخش دو ستونه: تهیه پشتیبان + بازیابی اطلاعات */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* کارت ۱: تهیه نسخه پشتیبان */}
        <section
          aria-label="تهیه نسخه پشتیبان"
          className="flex flex-col justify-between rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
        >
          <div>
            <div className="mb-4 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                <HardDriveDownload className="h-4 w-4 text-[#589BFF]" />
                <span>۱. تهیه نسخه پشتیبان جدید</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#8D9EB5]">
                تمامی بخش‌های سایت به همراه امضای صحت داده (SHA-256) در یک فایل استاندارد JSON ذخیره می‌شوند.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="backup-note-input"
                  className="text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  عنوان یا یادداشت نسخه پشتیبان (اختیاری)
                </label>
                <input
                  id="backup-note-input"
                  type="text"
                  maxLength={90}
                  value={backupNote}
                  onChange={(e) => setBackupNote(e.target.value)}
                  placeholder="مثلاً: پشتیبان پایان هفته — قبل از بستن شیفت..."
                  className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="rounded-lg border border-[#DCEBFF] bg-[#F8FBFF] p-3.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                <div className="flex items-center gap-1.5 font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>محتوای نسخه پشتیبان کامل:</span>
                </div>
                <ul className="mt-2 list-disc space-y-1 pr-5 text-[11.5px]">
                  <li>تمامی دستور تولیدهای فعال و مشخصات استخراج‌شده از اکسل</li>
                  <li>اطلاعات مدیریت برنامه‌ریزی، موقعیت تولید و ایستگاه‌های ۱۸ گانه</li>
                  <li>گزارش‌های ثبت‌شده واحدهای ورق‌سازی، کارتن‌سازی و ارسال</li>
                  <li>بایگانی کامل «سفارشات پایان یافته» و تنظیمات ظاهری</li>
                  <li>پروفایل و سطح دسترسی اعضا (رمزهای عبور جهت امنیت هرگز در فایل ذخیره نمی‌شوند)</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleDownloadClick}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#589BFF] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5] disabled:opacity-60 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span>دانلود پشتیبان کامل (JSON)</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleSnapshotClick}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#589BFF] bg-[#EEF5FF] px-3.5 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white disabled:opacity-60 transition-colors dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
            >
              <History className="h-4 w-4" />
              <span>ثبت نقطه بازیابی سریع</span>
            </button>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExcelClick}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-600 hover:text-white disabled:opacity-60 transition-colors dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>خروجی اکسل جامع</span>
            </button>
          </div>
        </section>

        {/* کارت ۲: بازیابی اطلاعات از فایل پشتیبان */}
        <section
          aria-label="بازیابی اطلاعات از فایل پشتیبان"
          className="flex flex-col justify-between rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
        >
          <div>
            <div className="mb-4 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
                <RotateCcw className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>۲. بازیابی اطلاعات از فایل پشتیبان</span>
              </h2>
              <p className="mt-0.5 text-xs text-[#8D9EB5]">
                فایل پشتیبان (.json) را انتخاب کنید تا ابتدا ساختار و صحت آن بررسی شده و پیش‌نمایش آن نمایش داده شود.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
              aria-label="انتخاب فایل پشتیبان JSON"
            />

            {restoreError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{restoreError}</span>
              </div>
            )}

            {!pendingRestore ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-5 py-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
                <Upload className="h-7 w-7 text-[#589BFF]" />
                <div>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    انتخاب فایل پشتیبان سامانه (فرمت JSON)
                  </p>
                  <p className="mt-1 text-[11px] text-[#8D9EB5]">
                    حداکثر حجم مجاز ۱۵ مگابایت — قبل از بازیابی، یک پشتیبان ایمن خودکار از وضعیت فعلی ذخیره می‌شود.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#589BFF] bg-white px-4 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white transition-colors dark:bg-slate-900 dark:text-[#93C5FD]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>انتخاب فایل پشتیبان</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 rounded-xl border border-amber-300 bg-amber-50/50 p-4 dark:border-amber-500/40 dark:bg-amber-950/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950 dark:text-amber-100">
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>پیش‌نمایش نسخه آماده بازیابی</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-200">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>
                      {pendingRestore.checksumVerified ? 'صحت داده تایید شد' : 'ساختار فایل معتبر است'}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11.5px] text-slate-700 dark:text-slate-200">
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">منبع: </span>
                    <strong className="break-all">{pendingRestore.sourceLabel}</strong>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">تاریخ تهیه: </span>
                    <strong>{pendingRestore.payload.createdAtFa}</strong>
                  </div>
                  <div>
                    <span className="text-[#64748B] dark:text-slate-400">تهیه‌کننده: </span>
                    <strong>{pendingRestore.payload.createdBy.fullName}</strong>
                  </div>
                  {pendingRestore.payload.note && (
                    <div>
                      <span className="text-[#64748B] dark:text-slate-400">یادداشت: </span>
                      <strong>{pendingRestore.payload.note}</strong>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-amber-200/80 pt-3 text-[11.5px] tabular-nums sm:grid-cols-5 dark:border-amber-500/30">
                  <div className="rounded-lg bg-white px-2.5 py-2 text-center dark:bg-slate-900">
                    <span className="block text-[10.5px] text-[#8D9EB5]">سفارش فعال</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatNumberFa(pendingRestore.payload.counts.records)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 text-center dark:bg-slate-900">
                    <span className="block text-[10.5px] text-[#8D9EB5]">برنامه‌ریزی</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatNumberFa(pendingRestore.payload.counts.managementRecords)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 text-center dark:bg-slate-900">
                    <span className="block text-[10.5px] text-[#8D9EB5]">گزارش واحدها</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatNumberFa(pendingRestore.payload.counts.unitExecutions)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 text-center dark:bg-slate-900">
                    <span className="block text-[10.5px] text-[#8D9EB5]">پایان‌یافته</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatNumberFa(pendingRestore.payload.counts.completedOrders)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 text-center dark:bg-slate-900">
                    <span className="block text-[10.5px] text-[#8D9EB5]">اعضا</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatNumberFa(pendingRestore.payload.counts.members)}
                    </strong>
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2 pt-1 text-xs font-semibold text-amber-950 dark:text-amber-100">
                  <input
                    type="checkbox"
                    checked={confirmOverwriteChecked}
                    onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-amber-600"
                  />
                  <span>
                    تایید می‌کنم داده‌های فعلی سامانه با این نسخه جایگزین شود (پیش از بازیابی یک نقطه بازیابی ایمن خودکار ذخیره می‌شود).
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRestore(null);
                      setConfirmOverwriteChecked(false);
                      setRestoreError(null);
                    }}
                    className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    انصراف
                  </button>
                  <button
                    type="button"
                    disabled={!confirmOverwriteChecked || isRestoring}
                    onClick={handleConfirmRestore}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50 disabled:pointer-events-none transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{isRestoring ? 'در حال بازیابی...' : 'تایید و بازیابی اطلاعات'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* جدول تاریخچه نقاط بازیابی ذخیره‌شده */}
      <section
        aria-label="تاریخچه نقاط بازیابی سامانه"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-[#589BFF]" />
              <span>۳. تاریخچه نقاط بازیابی ذخیره‌شده ({formatNumberFa(snapshots.length)} از ۱۰)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              آخرین نسخه‌های پشتیبان ذخیره‌شده در سامانه به همراه امکان دانلود مجدد یا بازگشت سریع به هر نقطه
            </p>
          </div>
        </div>

        {snapshots.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-7 text-center text-xs text-[#8D9EB5] dark:border-slate-700 dark:bg-slate-900/40">
            هنوز هیچ نقطه بازیابی در حافظه سامانه ثبت نشده است. با کلیک روی «دانلود پشتیبان کامل» یا «ثبت نقطه بازیابی سریع» اولین نسخه پشتیبان را ایجاد کنید.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">عنوان / نوع</th>
                  <th className="py-2.5 px-2 font-semibold">تاریخ و زمان ثبت</th>
                  <th className="py-2.5 px-2 font-semibold">تعداد رکوردها</th>
                  <th className="py-2.5 px-2 font-semibold">حجم</th>
                  <th className="py-2.5 px-2 font-semibold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {snapshots.map((snap) => {
                  const isConfirmingDelete = pendingDeleteSnapshotId === snap.id;
                  return (
                    <tr key={snap.id} className="hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40">
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {snap.label}
                          </span>
                          {snap.isAutoSafety && (
                            <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200">
                              ایمن خودکار
                            </span>
                          )}
                        </div>
                        <span className="block text-[11px] text-[#8D9EB5]">
                          توسط: {snap.payload.createdBy.fullName}
                        </span>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                        {snap.createdAtFa}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-[11.5px] text-slate-700 dark:text-slate-300">
                        فعال: <strong>{formatNumberFa(snap.payload.counts.records)}</strong> |
                        برنامه‌ریزی: <strong>{formatNumberFa(snap.payload.counts.managementRecords)}</strong> |
                        پایان‌یافته: <strong>{formatNumberFa(snap.payload.counts.completedOrders)}</strong> |
                        اعضا: <strong>{formatNumberFa(snap.payload.counts.members)}</strong>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                        {formatBytesFa(snap.sizeBytes)}
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSnapshot(snap.id);
                                setPendingDeleteSnapshotId(null);
                              }}
                              className="h-7 rounded-md bg-rose-600 px-2.5 text-[11px] font-bold text-white hover:bg-rose-700"
                            >
                              تایید حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteSnapshotId(null)}
                              className="h-7 rounded-md border border-[#E5E7EB] px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                            >
                              انصراف
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => triggerJsonBackupDownload(snap.payload)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                            >
                              <Download className="h-3 w-3" />
                              <span>دانلود</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectSnapshotForRestore(snap)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 text-[11px] font-bold text-amber-800 hover:bg-amber-600 hover:text-white dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>بازیابی</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteSnapshotId(snap.id)}
                              aria-label={`حذف نقطه بازیابی ${snap.label}`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 text-rose-500 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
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
