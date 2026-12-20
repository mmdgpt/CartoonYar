import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'خطای غیرمنتظره در اجرای سامانه رخ داد.';
    if (error?.message) {
      if (error.message.includes('PERMISSION_DENIED') || error.message.includes('Missing or insufficient permissions')) {
        message = 'دسترسی حساب گوگل شما به دیتابیس ابری تایید نشده است. با مدیر سامانه هماهنگ کنید.';
      } else if (error.message.toLowerCase().includes('quota exceeded')) {
        message = 'سهمیه روزانه دیتابیس ابری موقتاً تکمیل شده است.';
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="flex min-h-screen w-full items-center justify-center bg-[#FAFAFA] p-6 dark:bg-[#0F172A]"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-sm dark:border-rose-500/30 dark:bg-[#162033]">
            <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
            <h1 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
              بروز خطا در سامانه
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              بارگذاری مجدد سامانه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
