import { Check } from 'lucide-react';
import type { DualOptionState } from '../types/productionPlanning';
import { toPersianDigits } from '../utils/planningLogic';

export function UnitReadOnlyField({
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
        value={toPersianDigits(value || '-')}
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

export function UnitDualIndicatorRow({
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
      <td className="py-2 px-3 font-bold text-slate-800 dark:text-slate-200">{label}</td>
      <td className="py-2 px-3 text-center">
        <span
          className={`inline-flex min-w-[90px] items-center justify-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold cursor-not-allowed ${
            firstIsActive
              ? 'border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-500/50 dark:bg-emerald-500/20 dark:text-emerald-200'
              : 'border-[#E5E7EB] bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-500'
          }`}
        >
          {firstIsActive && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />}
          <span>{firstOptionLabel}</span>
          <span className="font-mono text-sm">{firstIsActive ? '*' : '-'}</span>
        </span>
      </td>
      <td className="py-2 px-3 text-center">
        <span
          className={`inline-flex min-w-[90px] items-center justify-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold cursor-not-allowed ${
            secondIsActive
              ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1E3A5F] dark:border-[#589BFF]/50 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]'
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
