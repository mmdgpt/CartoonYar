import * as XLSX from 'xlsx';
import type {
  ActivityLogActionType,
  ActivityLogCategory,
  ActivityLogEntry,
  ActivityLogSortField,
  AuthUser,
  SortDirection,
} from '../types/productionPlanning.ts';
import { normalizeDigits, toPersianDigits } from './planningLogic.ts';

export const MAX_ACTIVITY_LOGS = 2000;

export interface ActivityCategoryMeta {
  key: ActivityLogCategory;
  label: string;
  order: number;
  textClass: string;
}

export const ACTIVITY_CATEGORY_LIST: readonly ActivityCategoryMeta[] = [
  {
    key: 'commercial_management',
    label: 'مدیریت بازرگانی (تیم و پورسانت)',
    order: 1,
    textClass: 'text-[#1D4ED8] dark:text-[#93C5FD]',
  },
  {
    key: 'commercial',
    label: 'بازرگانی (برنامه‌ریزی تولید)',
    order: 2,
    textClass: 'text-[#1D4ED8] dark:text-[#93C5FD]',
  },
  {
    key: 'approval',
    label: 'بازرگانی (تاییدیه سفارش)',
    order: 3,
    textClass: 'text-teal-700 dark:text-teal-300',
  },
  {
    key: 'planning',
    label: 'برنامه‌ریزی و ایستگاه‌ها',
    order: 4,
    textClass: 'text-sky-700 dark:text-sky-300',
  },
  {
    key: 'sheet',
    label: 'واحد ورق‌سازی',
    order: 5,
    textClass: 'text-blue-700 dark:text-blue-300',
  },
  {
    key: 'carton',
    label: 'واحد کارتن‌سازی',
    order: 6,
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    key: 'shipping',
    label: 'واحد ارسال و تحویل',
    order: 7,
    textClass: 'text-indigo-700 dark:text-indigo-300',
  },
  {
    key: 'members',
    label: 'مدیریت اعضا',
    order: 8,
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    key: 'backup',
    label: 'پشتیبان‌گیری و بازیابی',
    order: 9,
    textClass: 'text-slate-700 dark:text-slate-300',
  },
  {
    key: 'auth',
    label: 'ورود و خروج کاربران',
    order: 10,
    textClass: 'text-slate-600 dark:text-slate-400',
  },
] as const;

export const ACTIVITY_CATEGORY_META: Record<ActivityLogCategory, ActivityCategoryMeta> =
  Object.fromEntries(ACTIVITY_CATEGORY_LIST.map((item) => [item.key, item])) as Record<
    ActivityLogCategory,
    ActivityCategoryMeta
  >;

export interface ActivityActionMeta {
  key: ActivityLogActionType;
  label: string;
  order: number;
  textClass: string;
}

export const ACTIVITY_ACTION_LIST: readonly ActivityActionMeta[] = [
  { key: 'create', label: 'ثبت جدید', order: 1, textClass: 'text-emerald-700 dark:text-emerald-400' },
  { key: 'update', label: 'ویرایش اطلاعات', order: 2, textClass: 'text-[#1D4ED8] dark:text-[#93C5FD]' },
  { key: 'delete', label: 'حذف رکورد', order: 3, textClass: 'text-rose-700 dark:text-rose-400' },
  { key: 'stage_change', label: 'تغییر مرحله / ارجاع', order: 4, textClass: 'text-amber-700 dark:text-amber-300' },
  { key: 'approve', label: 'صدور تاییدیه', order: 5, textClass: 'text-teal-700 dark:text-teal-300' },
  { key: 'complete', label: 'تحویل و پایان سفارش', order: 6, textClass: 'text-emerald-800 dark:text-emerald-300' },
  { key: 'backup_restore', label: 'پشتیبان / بازیابی', order: 7, textClass: 'text-indigo-700 dark:text-indigo-300' },
  { key: 'auth', label: 'ورود / خروج', order: 8, textClass: 'text-slate-600 dark:text-slate-400' },
] as const;

export const ACTIVITY_ACTION_META: Record<ActivityLogActionType, ActivityActionMeta> =
  Object.fromEntries(ACTIVITY_ACTION_LIST.map((item) => [item.key, item])) as Record<
    ActivityLogActionType,
    ActivityActionMeta
  >;

export function formatJalaliTimestampFa(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1405';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return toPersianDigits(`${y}/${m}/${d} - ${hh}:${mm}:${ss}`);
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return toPersianDigits(`1405/09/15 - ${hh}:${mm}:${ss}`);
  }
}

export function createActivityLogEntry(params: {
  category: ActivityLogCategory;
  sectionLabel: string;
  actionType: ActivityLogActionType;
  actionTitle: string;
  description: string;
  entityLabel?: string;
  actor: Pick<AuthUser, 'id' | 'fullName' | 'username' | 'role'> | null;
  now?: Date;
}): ActivityLogEntry {
  const now = params.now ?? new Date();
  const actor = params.actor ?? {
    id: 'system',
    fullName: 'سامانه',
    username: 'system',
    role: 'admin' as const,
  };

  return {
    id: `log-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: now.toISOString(),
    timestampFa: formatJalaliTimestampFa(now),
    category: params.category,
    sectionLabel: params.sectionLabel,
    actionType: params.actionType,
    actionTitle: params.actionTitle,
    description: params.description,
    entityLabel: params.entityLabel?.trim() || undefined,
    actorId: actor.id,
    actorName: actor.fullName || actor.username,
    actorUsername: actor.username,
    actorRole: actor.role,
  };
}

export function prependActivityLog(
  logs: readonly ActivityLogEntry[],
  entry: ActivityLogEntry,
  maxEntries = MAX_ACTIVITY_LOGS
): ActivityLogEntry[] {
  return [entry, ...logs].slice(0, maxEntries);
}

function normalizeQuery(raw: string): string {
  return normalizeDigits(raw)
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064A\u0649\u06CC]/g, 'ی')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface ActivityLogFilterOptions {
  category?: 'all' | ActivityLogCategory;
  actionType?: 'all' | ActivityLogActionType;
  actionTypes?: readonly ActivityLogActionType[];
  actorUsername?: 'all' | string;
  searchQuery?: string;
  sortBy?: ActivityLogSortField;
  sortDirection?: SortDirection;
}

export function filterAndSortActivityLogs(
  logs: readonly ActivityLogEntry[],
  options: ActivityLogFilterOptions = {}
): ActivityLogEntry[] {
  const {
    category = 'all',
    actionType = 'all',
    actionTypes,
    actorUsername = 'all',
    searchQuery = '',
    sortBy = 'timestamp',
    sortDirection = 'desc',
  } = options;

  const q = normalizeQuery(searchQuery);
  const activeActionSet =
    actionTypes && actionTypes.length > 0 ? new Set<ActivityLogActionType>(actionTypes) : null;

  const filtered = logs.filter((entry) => {
    if (category !== 'all' && entry.category !== category) return false;
    if (activeActionSet) {
      if (!activeActionSet.has(entry.actionType)) return false;
    } else if (actionType !== 'all' && entry.actionType !== actionType) {
      return false;
    }
    if (actorUsername !== 'all' && entry.actorUsername !== actorUsername) return false;
    if (q) {
      const haystack = normalizeQuery(
        [
          entry.actionTitle,
          entry.description,
          entry.entityLabel ?? '',
          entry.actorName,
          entry.actorUsername,
          entry.sectionLabel,
          entry.timestampFa,
          ACTIVITY_CATEGORY_META[entry.category]?.label ?? '',
          ACTIVITY_ACTION_META[entry.actionType]?.label ?? '',
        ].join(' ')
      );
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const dir = sortDirection === 'asc' ? 1 : -1;

  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'timestamp') {
      cmp = a.timestampIso.localeCompare(b.timestampIso);
    } else if (sortBy === 'actor') {
      cmp = a.actorName.localeCompare(b.actorName, 'fa');
    } else if (sortBy === 'category') {
      const orderA = ACTIVITY_CATEGORY_META[a.category]?.order ?? 99;
      const orderB = ACTIVITY_CATEGORY_META[b.category]?.order ?? 99;
      cmp = orderA - orderB;
    } else if (sortBy === 'actionType') {
      const orderA = ACTIVITY_ACTION_META[a.actionType]?.order ?? 99;
      const orderB = ACTIVITY_ACTION_META[b.actionType]?.order ?? 99;
      cmp = orderA - orderB;
    }

    if (cmp !== 0) return cmp * dir;
    // Secondary tie-breaker: newest first
    return b.timestampIso.localeCompare(a.timestampIso);
  });
}

export interface ActivityLogGroup {
  key: string;
  title: string;
  subtitle?: string;
  items: ActivityLogEntry[];
}

export function groupActivityLogsByCategory(logs: readonly ActivityLogEntry[]): ActivityLogGroup[] {
  const map = new Map<ActivityLogCategory, ActivityLogEntry[]>();
  for (const item of logs) {
    const arr = map.get(item.category);
    if (arr) arr.push(item);
    else map.set(item.category, [item]);
  }
  return ACTIVITY_CATEGORY_LIST.filter((cat) => map.has(cat.key)).map((cat) => ({
    key: cat.key,
    title: cat.label,
    items: map.get(cat.key) ?? [],
  }));
}

export function groupActivityLogsByAction(logs: readonly ActivityLogEntry[]): ActivityLogGroup[] {
  const map = new Map<ActivityLogActionType, ActivityLogEntry[]>();
  for (const item of logs) {
    const arr = map.get(item.actionType);
    if (arr) arr.push(item);
    else map.set(item.actionType, [item]);
  }
  return ACTIVITY_ACTION_LIST.filter((act) => map.has(act.key)).map((act) => ({
    key: act.key,
    title: act.label,
    items: map.get(act.key) ?? [],
  }));
}

export function groupActivityLogsByActor(logs: readonly ActivityLogEntry[]): ActivityLogGroup[] {
  const map = new Map<string, ActivityLogGroup>();
  for (const item of logs) {
    const existing = map.get(item.actorUsername);
    if (existing) {
      existing.items.push(item);
    } else {
      map.set(item.actorUsername, {
        key: item.actorUsername,
        title: item.actorName,
        subtitle: `${item.actorUsername} · ${item.actorRole === 'admin' ? 'مدیر سامانه' : 'عضو سامانه'}`,
        items: [item],
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length);
}

export function isValidActivityLogEntry(item: unknown): item is ActivityLogEntry {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.timestampIso === 'string' &&
    typeof r.timestampFa === 'string' &&
    typeof r.category === 'string' &&
    r.category in ACTIVITY_CATEGORY_META &&
    typeof r.actionType === 'string' &&
    r.actionType in ACTIVITY_ACTION_META &&
    typeof r.actionTitle === 'string' &&
    typeof r.description === 'string' &&
    typeof r.actorName === 'string' &&
    typeof r.actorUsername === 'string'
  );
}

export function exportActivityLogsToExcel(logs: readonly ActivityLogEntry[]): void {
  const rows = logs.map((entry, idx) => ({
    ردیف: idx + 1,
    'تاریخ و ساعت': entry.timestampFa,
    'انجام‌دهنده کار': entry.actorName,
    'نام کاربری': entry.actorUsername,
    نقش: entry.actorRole === 'admin' ? 'مدیر سامانه' : 'عضو سامانه',
    دسته‌بندی: ACTIVITY_CATEGORY_META[entry.category]?.label ?? entry.category,
    بخش: entry.sectionLabel,
    'نوع عملیات': ACTIVITY_ACTION_META[entry.actionType]?.label ?? entry.actionType,
    'عنوان تغییر': entry.actionTitle,
    'شناسه مرتبط': entry.entityLabel ?? '-',
    'جزئیات کامل': entry.description,
  }));

  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ پیام: 'رویدادی برای خروجی وجود ندارد' }]
  );
  ws['!views'] = [{ rightToLeft: true }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'گزارش تغییرات و فعالیت‌ها');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `kartonyar-activity-logs-${stamp}.xlsx`);
}
