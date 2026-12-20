import React from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import {
  deleteWorkspaceMember,
  listWorkspaceMembers,
  upsertWorkspaceMember,
  type CloudAccessRole,
  type MigrationResult,
  type WorkspaceMemberRecord,
} from '../utils/cloudSync';
import { BOOTSTRAP_ADMIN_EMAIL } from '../utils/cloudSyncHelpers';
import { toPersianDigits } from '../utils/planningLogic';

interface LocalCounts {
  orders: number;
  managementRecords: number;
  unitExecutions: number;
  completedOrders: number;
  commercialTeams: number;
  orderCommercialMeta: number;
  activityLogs: number;
}

interface CloudSyncButtonProps {
  authReady: boolean;
  firebaseUser: User | null;
  cloudAccess: CloudAccessRole;
  cloudSyncing: boolean;
  localCounts: LocalCounts;
  onSignInGoogle: () => Promise<{ ok: boolean; error?: string }>;
  onSignOutGoogle: () => Promise<void>;
  onMigrateLocalToCloud: () => Promise<MigrationResult>;
}

export function CloudSyncButton({
  authReady,
  firebaseUser,
  cloudAccess,
  cloudSyncing,
  localCounts,
  onSignInGoogle,
  onSignOutGoogle,
  onMigrateLocalToCloud,
}: CloudSyncButtonProps) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [members, setMembers] = React.useState<WorkspaceMemberRecord[]>([]);
  const [membersLoading, setMembersLoading] = React.useState(false);
  const [newEmail, setNewEmail] = React.useState('');
  const [newName, setNewName] = React.useState('');
  const [newRole, setNewRole] = React.useState<'member' | 'admin'>('member');

  const isConnected = cloudAccess === 'admin' || cloudAccess === 'member';
  const isAdmin = cloudAccess === 'admin';

  const loadMembers = React.useCallback(async () => {
    if (!isAdmin) return;
    setMembersLoading(true);
    try {
      const list = await listWorkspaceMembers();
      list.sort((a, b) => a.email.localeCompare(b.email));
      setMembers(list);
    } catch {
      setFeedback({ type: 'error', text: 'دریافت فهرست ایمیل‌های مجاز انجام نشد.' });
    } finally {
      setMembersLoading(false);
    }
  }, [isAdmin]);

  React.useEffect(() => {
    if (open && isAdmin) {
      void loadMembers();
    }
  }, [open, isAdmin, loadMembers]);

  const totalLocalCount =
    localCounts.orders +
    localCounts.managementRecords +
    localCounts.unitExecutions +
    localCounts.completedOrders +
    localCounts.commercialTeams +
    localCounts.orderCommercialMeta;

  const handleSignIn = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await onSignInGoogle();
    if (!res.ok && res.error) {
      setFeedback({ type: 'error', text: res.error });
    }
    setBusy(false);
  };

  const handleSignOut = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await onSignOutGoogle();
      setMembers([]);
    } finally {
      setBusy(false);
    }
  };

  const handleMigrate = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onMigrateLocalToCloud();
      if (res.error) {
        setFeedback({ type: 'error', text: res.error });
      } else {
        setFeedback({
          type: 'success',
          text: `${toPersianDigits(res.uploaded)} مورد به دیتابیس ابری منتقل شد (${toPersianDigits(res.skipped)} مورد از قبل موجود بود).`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'خطا در انتقال اطلاعات به دیتابیس ابری.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await upsertWorkspaceMember({
        email: newEmail,
        fullName: newName,
        role: newRole,
        isActive: true,
      });
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error || 'خطا در افزودن ایمیل همکار.' });
      } else {
        setNewEmail('');
        setNewName('');
        setNewRole('member');
        setFeedback({ type: 'success', text: 'دسترسی ابری همکار با موفقیت ثبت شد.' });
        await loadMembers();
      }
    } catch {
      setFeedback({ type: 'error', text: 'خطا در ذخیره ایمیل مجاز در دیتابیس ابری.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMember = async (m: WorkspaceMemberRecord) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await upsertWorkspaceMember({
        email: m.email,
        fullName: m.fullName,
        role: m.role,
        isActive: !m.isActive,
      });
      if (res.ok) {
        await loadMembers();
      }
    } catch {
      setFeedback({ type: 'error', text: 'خطا در تغییر وضعیت دسترسی.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await deleteWorkspaceMember(memberId);
      setMembers((prev) => prev.filter((item) => item.id !== memberId));
      setFeedback({ type: 'success', text: 'ایمیل همکار از دسترسی ابری حذف شد.' });
    } catch {
      setFeedback({ type: 'error', text: 'خطا در حذف دسترسی همکار.' });
    } finally {
      setBusy(false);
    }
  };

  const buttonClasses = isConnected
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25'
    : cloudAccess === 'unauthorized'
      ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
      : 'border-[#DCEBFF] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] dark:border-slate-700 dark:bg-slate-800 dark:text-[#93C5FD] dark:hover:bg-slate-700';

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors ${buttonClasses}`}
        title="مدیریت همگام‌سازی ابری داده‌ها بین سیستم‌ها"
      >
        {!authReady || cloudSyncing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        ) : isConnected ? (
          <Cloud className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="hidden md:inline whitespace-nowrap">
          {isConnected
            ? 'همگام‌سازی ابری'
            : cloudAccess === 'unauthorized'
              ? 'بدون مجوز ابری'
              : 'اتصال ابری'}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="همگام‌سازی ابری اطلاعات"
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border border-[#DCEBFF] bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-[#162033]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isConnected
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'bg-[#EFF6FF] text-[#2563EB] dark:bg-slate-800 dark:text-[#93C5FD]'
                  }`}
                >
                  {isConnected ? <Cloud className="h-5 w-5" /> : <CloudOff className="h-5 w-5" />}
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    همگام‌سازی ابری بین سیستم‌ها
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    اشتراک‌گذاری لحظه‌ای سفارش‌ها، برنامه‌ریزی، تیم‌ها و پورسانت‌ها در تمام دستگاه‌ها
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن پنجره"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feedback && (
              <div
                className={`mt-3 rounded-lg border px-3 py-2 text-xs font-semibold ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="mt-4 space-y-4">
              {!firebaseUser ? (
                <div className="rounded-xl border border-[#DCEBFF] bg-[#F8FBFF] p-4 dark:border-slate-700 dark:bg-slate-800/50">
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    برای ذخیره مشترک اطلاعات روی دیتابیس ابری (و دسترسی همزمان روی سیستم‌های دیگر پس از انتشار روی گیت‌هاب)، با حساب گوگل خود متصل شوید.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSignIn}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Cloud className="h-4 w-4" />
                    )}
                    ورود با گوگل و اتصال به دیتابیس ابری
                  </button>
                </div>
              ) : !isConnected ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    حساب گوگل «{firebaseUser.email}» هنوز در فهرست مجاز شرکت ثبت نشده است.
                  </p>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                    لطفاً از مدیر سامانه ({BOOTSTRAP_ADMIN_EMAIL}) بخواهید این ایمیل را در بخش «مدیریت ایمیل‌های مجاز ابری» اضافه کند.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSignOut}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    خروج از این حساب گوگل
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 truncate">
                          {firebaseUser.email}
                        </p>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          {isAdmin ? 'مدیر همگام‌سازی ابری' : 'عضو مجاز همگام‌سازی ابری'} ·{' '}
                          {cloudSyncing ? 'در حال دریافت...' : 'متصل و به‌روز'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSignOut}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-200"
                    >
                      <LogOut className="h-3 w-3" />
                      قطع اتصال
                    </button>
                  </div>

                  {/* Explicit local-to-cloud migration */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UploadCloud className="h-4 w-4 text-[#2563EB] dark:text-[#93C5FD]" />
                        <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                          انتقال اطلاعات فعلی این سیستم به ابر
                        </h3>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {toPersianDigits(totalLocalCount)} رکورد
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      موارد جدید ذخیره‌شده روی این مرورگر (سفارش‌ها: {toPersianDigits(localCounts.orders)}، برنامه‌ریزی‌ها: {toPersianDigits(localCounts.managementRecords)}، پایان‌یافته: {toPersianDigits(localCounts.completedOrders)}، تیم‌ها: {toPersianDigits(localCounts.commercialTeams)}) به دیتابیس ابری اضافه می‌شوند؛ داده‌های موجود در ابر بازنویسی نمی‌شوند.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleMigrate}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UploadCloud className="h-3.5 w-3.5" />
                      )}
                      انتقال داده‌های محلی جدید به دیتابیس ابری
                    </button>
                  </div>

                  {/* Admin whitelist management */}
                  {isAdmin && (
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/40">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#2563EB] dark:text-[#93C5FD]" />
                        <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                          مدیریت ایمیل‌های مجاز ابری
                        </h3>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        فقط ایمیل‌های گوگل ثبت‌شده در این فهرست می‌توانند روی سیستم‌های دیگر داده‌های مشترک را مشاهده و ویرایش کنند.
                      </p>

                      <form onSubmit={handleAddMember} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <input
                          type="email"
                          required
                          dir="ltr"
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="colleague@gmail.com"
                          className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-[#589BFF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          required
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="نام همکار"
                          className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 outline-none focus:border-[#589BFF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                        <select
                          value={newRole}
                          onChange={(e) =>
                            setNewRole(e.target.value === 'admin' ? 'admin' : 'member')
                          }
                          aria-label="نقش ابری"
                          className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-800 outline-none focus:border-[#589BFF] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          <option value="member">عضو</option>
                          <option value="admin">مدیر</option>
                        </select>
                        <button
                          type="submit"
                          disabled={busy}
                          className="sm:col-span-12 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCEBFF] bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#1D4ED8] hover:bg-[#DBEAFE] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-[#93C5FD]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          افزودن ایمیل مجاز
                        </button>
                      </form>

                      <div className="mt-3 max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {membersLoading ? (
                          <p className="py-3 text-center text-[11px] text-slate-400">
                            در حال بارگذاری...
                          </p>
                        ) : members.length === 0 ? (
                          <p className="py-3 text-center text-[11px] text-slate-400">
                            هنوز ایمیل همکار دیگری اضافه نشده است.
                          </p>
                        ) : (
                          members.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 py-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {m.fullName}
                                  <span className="mr-1.5 text-[10px] font-medium text-slate-400">
                                    ({m.role === 'admin' ? 'مدیر' : 'عضو'})
                                  </span>
                                </p>
                                <p
                                  dir="ltr"
                                  className="text-right text-[11px] text-slate-500 dark:text-slate-400 truncate"
                                >
                                  {m.email}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleMember(m)}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                                    m.isActive
                                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300'
                                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400'
                                  }`}
                                >
                                  <UserCheck className="h-3 w-3" />
                                  {m.isActive ? 'فعال' : 'غیرفعال'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRemoveMember(m.id)}
                                  aria-label="حذف ایمیل"
                                  className="flex h-7 w-7 items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
