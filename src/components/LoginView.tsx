import React from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import type { AuthUser } from '../types/productionPlanning';
import { BRAND_LOGO_URL } from '../utils/planningLogic';

interface LoginViewProps {
  needsAdminSetup: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
}

export function LoginView({
  needsAdminSetup,
  darkMode,
  onToggleDarkMode,
  onAuthenticated,
}: LoginViewProps) {
  const [fullName, setFullName] = React.useState('مدیر سامانه');
  const [username, setUsername] = React.useState(needsAdminSetup ? 'admin' : '');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (needsAdminSetup && !username) {
      setUsername('admin');
    }
  }, [needsAdminSetup, username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setErrorMessage('لطفاً نام کاربری و رمز عبور را وارد کنید.');
      return;
    }

    if (needsAdminSetup) {
      if (password.length < 6) {
        setErrorMessage('رمز عبور مدیر سامانه باید حداقل ۶ کاراکتر باشد.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('رمز عبور و تکرار آن یکسان نیستند.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const endpoint = needsAdminSetup ? '/api/auth/setup-admin' : '/api/auth/login';
      const payload = needsAdminSetup
        ? { username: trimmedUser, password, fullName: fullName.trim() || 'مدیر سامانه' }
        : { username: trimmedUser, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setErrorMessage(data.error || 'خطا در ورود به سامانه. لطفاً اطلاعات را بررسی کنید.');
        return;
      }

      onAuthenticated(data.token, data.user);
    } catch {
      setErrorMessage('ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10 text-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100">
      {/* دکمه تغییر حالت روشن/تاریک */}
      <button
        type="button"
        onClick={onToggleDarkMode}
        aria-label={darkMode ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
        className="absolute top-5 left-5 flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-slate-600 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-[#162033] dark:text-slate-200 dark:hover:bg-slate-800"
      >
        {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>

      <div className="w-full max-w-[440px] rounded-2xl border border-[#E6ECF5] bg-white p-7 shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-[#162033]">
        {/* لوگو و عنوان سامانه */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-[#E6ECF5] bg-white p-1.5 shadow-sm dark:border-slate-700">
            <img
              src={BRAND_LOGO_URL}
              alt="لوگو کارتن محمد"
              className="h-full w-full object-contain"
            />
          </div>

          <h1 className="mt-4 text-[20px] font-extrabold text-slate-900 dark:text-white">
            {needsAdminSetup ? 'راه‌اندازی اولیه مدیر سامانه' : 'ورود به سامانه کارتن محمد'}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
            {needsAdminSetup
              ? 'برای اولین ورود، نام کاربری و رمز عبور حساب مدیر سامانه را تعیین کنید تا دسترسی کامل مدیریت اعضا فعال شود.'
              : 'برای دسترسی به بخش‌های مجاز خود، نام کاربری و رمز عبور را وارد نمایید.'}
          </p>
        </div>

        {needsAdminSetup && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#DCEBFF] bg-[#EEF5FF] px-3.5 py-2.5 text-xs font-semibold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>این فرم فقط یک‌بار برای ساخت حساب اصلی مدیر سامانه نمایش داده می‌شود.</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {needsAdminSetup && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-fullname"
                className="text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                نام و نام خانوادگی مدیر
              </label>
              <input
                id="login-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً مدیر سامانه"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-username"
              className="text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              نام کاربری
            </label>
            <div className="relative flex items-center">
              <User className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
              <input
                id="login-username"
                type="text"
                dir="ltr"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-3.5 text-left text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="login-password"
              className="text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              رمز عبور
            </label>
            <div className="relative flex items-center">
              <Lock className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                autoComplete={needsAdminSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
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
          </div>

          {needsAdminSetup && (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="login-confirm-password"
                className="text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                تکرار رمز عبور
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute right-3.5 h-4 w-4 text-[#8D9EB5]" />
                <input
                  id="login-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pr-10 pl-3.5 text-left text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#589BFF] text-sm font-bold text-white shadow-sm hover:bg-[#4288F5] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#589BFF]"
          >
            {needsAdminSetup ? <ShieldCheck className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            <span>
              {isSubmitting
                ? 'در حال بررسی...'
                : needsAdminSetup
                  ? 'ایجاد حساب مدیر و ورود به سامانه'
                  : 'ورود به سامانه'}
            </span>
          </button>
        </form>
      </div>

      <p className="mt-5 text-xs text-[#8D9EB5]">
        سامانه جامع بازرگانی، برنامه‌ریزی، تولید و ارسال کارتن محمد
      </p>
    </div>
  );
}
