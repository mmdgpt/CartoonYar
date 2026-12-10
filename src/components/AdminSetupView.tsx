import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import type { AuthUser } from '../types/productionPlanning';
import { BRAND_LOGO_URL, PERMISSION_OPTIONS } from '../utils/planningLogic';

interface AdminSetupViewProps {
  authMode: 'server' | 'local';
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSetupAdmin: (payload: {
    fullName: string;
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; token?: string; user?: AuthUser }>;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

function getPasswordStrength(password: string): {
  label: string;
  toneClass: string;
  bars: number;
} {
  if (!password) {
    return { label: '', toneClass: 'bg-slate-200 dark:bg-slate-700', bars: 0 };
  }
  let score = 1;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) && password.length >= 10) score += 1;

  if (score <= 1) {
    return { label: 'ضعیف (حداقل ۶ کاراکتر)', toneClass: 'bg-rose-500', bars: 1 };
  }
  if (score === 2) {
    return { label: 'متوسط', toneClass: 'bg-amber-500', bars: 2 };
  }
  if (score === 3) {
    return { label: 'خوب', toneClass: 'bg-sky-500', bars: 3 };
  }
  return { label: 'قوی', toneClass: 'bg-emerald-500', bars: 4 };
}

export function AdminSetupView({
  authMode,
  darkMode,
  onToggleDarkMode,
  onSetupAdmin,
  onAuthenticated,
}: AdminSetupViewProps) {
  const [fullName, setFullName] = React.useState('مدیر سامانه');
  const [username, setUsername] = React.useState('admin');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const strength = getPasswordStrength(password);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = fullName.trim() || 'مدیر سامانه';
    const trimmedUser = username.trim();

    if (!trimmedUser) {
      setErrorMessage('لطفاً نام کاربری مدیر سامانه را وارد کنید.');
      return;
    }

    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(trimmedUser)) {
      setErrorMessage(
        'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و فقط شامل حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.'
      );
      return;
    }

    if (password.length < 6) {
      setErrorMessage('رمز عبور مدیر سامانه باید حداقل ۶ کاراکتر باشد.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('رمز عبور و تکرار آن یکسان نیستند.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await onSetupAdmin({
        fullName: trimmedName,
        username: trimmedUser,
        password,
      });

      if (!result.ok || !result.token || !result.user) {
        setErrorMessage(result.error || 'خطا در ثبت اطلاعات مدیر سامانه.');
        return;
      }

      onAuthenticated(result.token, result.user);
    } catch {
      setErrorMessage('خطا در ثبت حساب مدیر سامانه. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10 text-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100">
      <button
        type="button"
        onClick={onToggleDarkMode}
        aria-label={darkMode ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
        className="absolute top-5 left-5 flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-slate-600 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>

      <div className="w-full max-w-[920px] overflow-hidden rounded-2xl border border-[#E6ECF5] bg-white shadow-[0_14px_36px_rgba(15,23,42,0.07)] dark:border-slate-800 dark:bg-[#162033] lg:grid lg:grid-cols-12">
        {/* ستون معرفی و دسترسی‌های مدیر سامانه */}
        <div className="flex flex-col justify-between border-b border-[#EEF2F7] bg-[#F8FBFF] p-7 dark:border-slate-800 dark:bg-[#111B2E] lg:col-span-5 lg:border-b-0 lg:border-l">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#DCEBFF] bg-white p-1 shadow-xs dark:border-slate-700">
                <img
                  src={BRAND_LOGO_URL}
                  alt="لوگو کارتن محمد"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:bg-[#589BFF]/15 dark:text-[#93C5FD]">
                  <Sparkles className="h-3 w-3" />
                  راه‌اندازی اولیه — فقط یک‌بار
                </span>
                <h1 className="mt-1.5 text-[18px] font-extrabold text-slate-900 dark:text-white">
                  تعریف مدیر سامانه
                </h1>
              </div>
            </div>

            <p className="mt-4 text-xs leading-6 text-[#5B6B82] dark:text-slate-300">
              این صفحه فقط در <strong className="text-slate-900 dark:text-white">اولین اجرای سامانه</strong> نمایش داده می‌شود. پس از ثبت نام کاربری و رمز عبور مدیر کل، اطلاعات شما ذخیره شده و در مراجعات بعدی مستقیماً صفحه ورود نمایش داده خواهد شد.
            </p>

            {/* مراحل راه‌اندازی */}
            <div className="mt-5 space-y-2.5">
              <div className="flex items-center gap-2.5 rounded-xl border border-[#DCEBFF] bg-white px-3.5 py-2.5 dark:border-[#589BFF]/30 dark:bg-[#162033]">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#589BFF] text-xs font-extrabold text-white">
                  ۱
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  تعیین نام کاربری و رمز عبور مدیر کل
                </span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#EEF2F7] bg-white/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/40">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-extrabold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                  ۲
                </span>
                <span className="text-xs font-semibold text-[#64748B] dark:text-slate-400">
                  ذخیره دائمی و ورود به پنل مدیریت اعضا
                </span>
              </div>
            </div>

            {/* پیش‌نمایش دسترسی کامل مدیر */}
            <div className="mt-5 rounded-xl border border-[#E6ECF5] bg-white p-3.5 dark:border-slate-800 dark:bg-[#162033]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <ShieldCheck className="h-4 w-4 text-[#22C58B]" />
                <span>دسترسی‌های فعال برای مدیر سامانه:</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {PERMISSION_OPTIONS.map((perm) => (
                  <div
                    key={perm.key}
                    className="flex items-center gap-1.5 rounded-lg bg-[#F8FAFC] px-2 py-1.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-900/60 dark:text-slate-300"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#22C58B]" />
                    <span className="truncate">{perm.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#E6ECF5] bg-white/80 px-3.5 py-2.5 text-[11px] leading-5 text-[#64748B] dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
            {authMode === 'server'
              ? 'اطلاعات مدیر و اعضا به صورت رمزنگاری‌شده روی سرور ذخیره می‌شود.'
              : 'حساب مدیر و اعضا به صورت رمزنگاری‌شده در همین مرورگر ذخیره می‌شود و در مراجعات بعدی محفوظ خواهد ماند.'}
          </div>
        </div>

        {/* ستون فرم ثبت مدیر سامانه */}
        <div className="p-7 lg:col-span-7">
          <div className="mb-5">
            <h2 className="text-[17px] font-extrabold text-slate-900 dark:text-white">
              ساخت حساب اصلی مدیر سامانه
            </h2>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              نام کاربری و رمز عبور دلخواه خود را وارد کنید و آن را برای ورودهای بعدی به خاطر بسپارید.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="setup-fullname"
                className="text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                نام و نام خانوادگی مدیر
              </label>
              <div className="relative flex items-center">
                <UserCheck className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
                <input
                  id="setup-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثلاً محمد رضایی"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="setup-username"
                className="text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                نام کاربری مدیر (انگلیسی)
              </label>
              <div className="relative flex items-center">
                <User className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
                <input
                  id="setup-username"
                  type="text"
                  dir="ltr"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-3.5 text-left text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <span className="text-[11px] text-[#8D9EB5]">
                فقط حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط (حداقل ۳ کاراکتر)
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="setup-password"
                  className="text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  رمز عبور
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="حداقل ۶ کاراکتر"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-10 text-left text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    className="absolute left-3 flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {password && (
                  <div className="mt-1 space-y-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1 rounded-full transition-colors ${
                            step <= strength.bars
                              ? strength.toneClass
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="block text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      قدرت رمز عبور: {strength.label}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="setup-confirm-password"
                  className="text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  تکرار رمز عبور
                </label>
                <div className="relative flex items-center">
                  <Lock className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
                  <input
                    id="setup-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="تکرار رمز عبور"
                    className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-3.5 text-left text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                {confirmPassword && (
                  <span
                    className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                      passwordsMatch
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {passwordsMatch ? 'رمز عبور و تکرار آن مطابقت دارند' : 'تکرار رمز عبور یکسان نیست'}
                  </span>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#589BFF] text-sm font-extrabold text-white shadow-sm hover:bg-[#4288F5] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
            >
              <ShieldCheck className="h-4.5 w-4.5" />
              <span>
                {isSubmitting ? 'در حال ثبت و ذخیره مدیر سامانه...' : 'ثبت نهایی مدیر سامانه و ورود'}
              </span>
            </button>
          </form>
        </div>
      </div>

      <p className="mt-5 text-xs text-[#8D9EB5]">
        سامانه جامع بازرگانی، برنامه‌ریزی، تولید و ارسال کارتن محمد
      </p>
    </div>
  );
}
