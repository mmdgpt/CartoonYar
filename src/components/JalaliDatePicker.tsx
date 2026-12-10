import React from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  JALALI_MONTH_NAMES,
  formatJalaliDateFa,
  getJalaliMonthDays,
  parseJalaliDate,
  toPersianDigits,
} from '../utils/planningLogic';

interface JalaliDatePickerProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}

export function JalaliDatePicker({
  id,
  label,
  value,
  onChange,
  required = true,
  placeholder = '۱۴۰۵/۰۹/۲۵',
}: JalaliDatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const parsed = React.useMemo(() => parseJalaliDate(value), [value]);
  const [viewYear, setViewYear] = React.useState(parsed.year);
  const [viewMonth, setViewMonth] = React.useState(parsed.month);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  }, [parsed.year, parsed.month]);

  React.useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const daysInMonth = getJalaliMonthDays(viewYear, viewMonth);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    onChange(formatJalaliDateFa(viewYear, viewMonth, day));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>

      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          dir="ltr"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white pl-10 pr-3 text-right text-[13px] font-medium tabular-nums text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-label="باز کردن تقویم شمسی"
          aria-expanded={open}
          className="absolute left-1.5 flex h-7 w-7 items-center justify-center rounded-md text-[#589BFF] hover:bg-[#EEF5FF] dark:hover:bg-slate-800"
        >
          <Calendar className="h-4 w-4" />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="انتخابگر تاریخ شمسی"
          className="absolute top-full right-0 z-40 mt-1.5 w-[280px] rounded-xl border border-[#E5E7EB] bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-[#162033]"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-white">
              <span>{JALALI_MONTH_NAMES[viewMonth - 1]}</span>
              <span className="tabular-nums">{toPersianDigits(viewYear)}</span>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="ماه بعد"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const isSelected =
                value.trim() !== '' &&
                parsed.year === viewYear &&
                parsed.month === viewMonth &&
                parsed.day === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-[#589BFF] text-white shadow-sm'
                      : 'text-slate-700 hover:bg-[#EEF5FF] hover:text-[#589BFF] dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {toPersianDigits(day)}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#F3F3F3] pt-2 text-[11px] dark:border-slate-800">
            <span className="text-[#8D9EB5]">فرمت شمسی: سال/ماه/روز</span>
            <button
              type="button"
              onClick={() => {
                onChange(formatJalaliDateFa(1405, 9, 15));
                setOpen(false);
              }}
              className="font-semibold text-[#589BFF] hover:underline"
            >
              امروز
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
