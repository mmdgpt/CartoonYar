import type {
  ActiveMenuPage,
  AuthUser,
  CartonUnitExecution,
  CommercialApprovalExecution,
  FeasibilityChoice,
  PermissionKey,
  PlanningManagementRecord,
  ProductionPlanDraft,
  ProductionStage,
  ProductionStatusTone,
  SheetUnitExecution,
  ShippingUnitExecution,
  UnitExecutionMap,
} from '../types/productionPlanning.ts';

export const CAN_PRODUCE_GREEN_OPTIONS = ['در صف تولید', 'تولید'] as const;

export const CAN_PRODUCE_AMBER_OPTIONS = [
  'کلیشه',
  'قالب',
  'پوستر',
  'کلیشه و قالب',
  'پوستر و قالب',
  'کاغذ در حال تولید',
] as const;

export const CAN_PRODUCE_OPTIONS = [
  ...CAN_PRODUCE_GREEN_OPTIONS,
  ...CAN_PRODUCE_AMBER_OPTIONS,
] as const;

export const CANNOT_PRODUCE_OPTIONS = ['کاغذ', 'مالی'] as const;

export const PRODUCTION_STAGES: ProductionStage[] = [
  'ورق سازی',
  'کارتن سازی',
  'تاییدیه بازرگانی',
  'ارسال',
  'پایان',
];

export const ACTIVE_PRODUCTION_STAGES: Exclude<ProductionStage, 'پایان'>[] = [
  'ورق سازی',
  'کارتن سازی',
  'تاییدیه بازرگانی',
  'ارسال',
];

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function formatNumberFa(value: number, maxFractionDigits = 0): string {
  if (!Number.isFinite(value)) return '۰';
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: maxFractionDigits,
    minimumFractionDigits: 0,
  }).format(value);
  return toPersianDigits(formatted);
}

export function getSubOptionsForFeasibility(feasibility: FeasibilityChoice): readonly string[] {
  if (feasibility === 'can_produce') return CAN_PRODUCE_OPTIONS;
  if (feasibility === 'cannot_produce') return CANNOT_PRODUCE_OPTIONS;
  return [];
}

export function requiresCoordination(
  feasibility: FeasibilityChoice,
  subOption: string
): boolean {
  return (
    feasibility === 'can_produce' &&
    (CAN_PRODUCE_AMBER_OPTIONS as readonly string[]).includes(subOption)
  );
}

export function getProductionStatusTone(
  feasibility: FeasibilityChoice,
  subOption: string
): ProductionStatusTone | null {
  if (feasibility === 'cannot_produce') {
    return 'red';
  }
  if (feasibility === 'can_produce') {
    if ((CAN_PRODUCE_GREEN_OPTIONS as readonly string[]).includes(subOption)) {
      return 'green';
    }
    if ((CAN_PRODUCE_AMBER_OPTIONS as readonly string[]).includes(subOption)) {
      return 'amber';
    }
  }
  return null;
}

export function isJalaliLeapYear(year: number): boolean {
  const mod = year % 33;
  return [1, 5, 9, 13, 17, 22, 26, 30].includes(mod);
}

export function getJalaliMonthDays(year: number, month: number): number {
  if (month <= 6) return 31;
  if (month <= 11) return 30;
  return isJalaliLeapYear(year) ? 30 : 29;
}

export function isValidJalaliDateString(value: string): boolean {
  const normalized = normalizeDigits(value).trim();
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1300 || year > 1500) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = getJalaliMonthDays(year, month);
  return day >= 1 && day <= maxDay;
}

export function parseJalaliDate(value: string): { year: number; month: number; day: number } {
  const normalized = normalizeDigits(value).trim();
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (match) {
    const year = Number(match[1]);
    const month = Math.min(12, Math.max(1, Number(match[2])));
    const maxDay = getJalaliMonthDays(year, month);
    const day = Math.min(maxDay, Math.max(1, Number(match[3])));
    if (year >= 1300 && year <= 1500) {
      return { year, month, day };
    }
  }
  return { year: 1405, month: 9, day: 15 };
}

export function formatJalaliDateFa(year: number, month: number, day: number): string {
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return toPersianDigits(`${year}/${mm}/${dd}`);
}

export function validatePlanningSubmission(draft: ProductionPlanDraft): string[] {
  const errors: string[] = [];

  if (!draft.pdfData) {
    errors.push('لطفاً ابتدا فایل اکسل (.xlsx / .xls) «دستور تولید» را آپلود کنید یا فایل نمونه را بارگذاری نمایید.');
  }

  if (!draft.customerRequiredDate.trim()) {
    errors.push('وارد کردن «تاریخ نیاز مشتری» الزامی است.');
  } else if (!isValidJalaliDateString(draft.customerRequiredDate)) {
    errors.push('فرمت «تاریخ نیاز مشتری» باید شمسی و به‌صورت ۱۴۰۵/۰۹/۲۵ باشد.');
  }

  if (draft.feasibility !== 'can_produce' && draft.feasibility !== 'cannot_produce') {
    errors.push('انتخاب وضعیت «امکان تولید» (دارد / ندارد) الزامی است.');
  } else {
    const validSubOptions = getSubOptionsForFeasibility(draft.feasibility);
    if (!draft.subOption.trim()) {
      errors.push(
        draft.feasibility === 'can_produce'
          ? 'انتخاب یکی از ۸ گزینه وضعیت تولید الزامی است.'
          : 'انتخاب دلیل عدم امکان تولید (کاغذ یا مالی) الزامی است.'
      );
    } else if (!validSubOptions.includes(draft.subOption)) {
      errors.push('گزینه انتخاب‌شده با وضعیت امکان تولید همخوانی ندارد.');
    } else if (
      requiresCoordination(draft.feasibility, draft.subOption) &&
      !draft.coordinationNotes.trim()
    ) {
      errors.push('وارد کردن «توضیحات هماهنگی» برای گزینه‌های نیازمند هماهنگی الزامی است.');
    }
  }

  return errors;
}

export function createEmptyDraft(): ProductionPlanDraft {
  return {
    sourceFileName: '',
    pdfData: null,
    customerRequiredDate: '',
    feasibility: '',
    subOption: '',
    coordinationNotes: '',
  };
}

export const MACHINE_GROUPS = [
  {
    id: 'sheet-cutting',
    title: 'ورق و برش',
    machines: ['ورق سازی', 'برش', 'اَره', 'چاک لنگ'],
  },
  {
    id: 'print-lamination',
    title: 'چاپ و لمینت',
    machines: [
      'فلکسو 4 رنگ',
      'فلکسو 5 رنگ',
      'روتاری 4 رنگ',
      'روتاری 5 رنگ',
      'لمینت 1',
      'لمینت 2',
    ],
  },
  {
    id: 'diecut',
    title: 'دایکات',
    machines: ['دایکات فکی', 'دایکات پینگ پونگی'],
  },
  {
    id: 'glue-staple-packaging',
    title: 'چسب و منگنه و بسته‌بندی',
    machines: [
      'چسب 1',
      'چسب 2',
      'چسب نیمه اتوماتیک',
      'منگنه 1',
      'منگنه 2',
      'بسته بندی',
    ],
  },
] as const;

export const ALL_PRODUCTION_MACHINES: readonly string[] = MACHINE_GROUPS.flatMap(
  (group) => group.machines
);

function normalizeSearchToken(value: string): string {
  return normalizeDigits(value)
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064A\u0649\u06CC]/g, 'ی')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function filterOrdersForManagement<
  T extends {
    pdfData: {
      headerSpecs: {
        proformaNumber: string;
        productCode: string;
        customerName: string;
        cartonName: string;
      };
    };
  },
>(orders: readonly T[], query: string): T[] {
  const q = normalizeSearchToken(query);
  if (!q) return [...orders];
  return orders.filter((order) => {
    const h = order.pdfData.headerSpecs;
    return (
      normalizeSearchToken(h.proformaNumber).includes(q) ||
      normalizeSearchToken(h.productCode).includes(q) ||
      normalizeSearchToken(h.customerName).includes(q) ||
      normalizeSearchToken(h.cartonName).includes(q)
    );
  });
}

export function validatePlanningManagementSubmission(
  selectedOrderId: string,
  stage: ProductionStage | '',
  selectedMachines: readonly string[]
): string[] {
  const errors: string[] = [];
  if (!selectedOrderId.trim()) {
    errors.push('انتخاب یکی از سفارش‌های ثبت‌شده در «برنامه ریزی تولید» الزامی است.');
  }
  if (!ACTIVE_PRODUCTION_STAGES.includes(stage as Exclude<ProductionStage, 'پایان'>)) {
    errors.push('انتخاب «موقعیت تولید» (ورق سازی، کارتن سازی، تاییدیه بازرگانی یا ارسال) الزامی است.');
  }
  const validSet = new Set(ALL_PRODUCTION_MACHINES);
  const validSelected = selectedMachines.filter((m) => validSet.has(m));
  if (validSelected.length === 0) {
    errors.push('انتخاب حداقل یک ایستگاه یا دستگاه از لیست ۱۸ گانه الزامی است.');
  }
  return errors;
}

export const SHEET_UNIT_MACHINES: readonly string[] = MACHINE_GROUPS[0].machines;

export const CARTON_UNIT_MACHINES: readonly string[] = [
  ...MACHINE_GROUPS[1].machines,
  ...MACHINE_GROUPS[2].machines,
  ...MACHINE_GROUPS[3].machines,
];

export const SHEET_WORK_STATUSES = [
  'در انتظار تولید ورق',
  'در حال ورق‌سازی',
  'تولید ورق تکمیل شد',
] as const;

export const CARTON_WORK_STATUSES = [
  'در انتظار تبدیل',
  'در حال چاپ و تبدیل',
  'کارتن‌سازی تکمیل شد',
] as const;

export const COMMERCIAL_APPROVAL_STATUSES = [
  'در انتظار بررسی نهایی',
  'تایید نهایی و مجاز به ارسال',
  'نیاز به بازبینی تولید',
] as const;

export const SHIPPING_WORK_STATUSES = [
  'آماده بارگیری',
  'در حال بارگیری',
  'ارسال شد',
  'تحویل مشتری شد',
] as const;

export function getRecordsForUnitStage<T extends { stage: ProductionStage }>(
  records: readonly T[],
  stage: ProductionStage
): T[] {
  return records.filter((record) => record.stage === stage);
}

export function getMachinesForUnit(
  selectedMachines: readonly string[],
  unit: 'sheet' | 'carton'
): string[] {
  const allowed = new Set(unit === 'sheet' ? SHEET_UNIT_MACHINES : CARTON_UNIT_MACHINES);
  return selectedMachines.filter((machine) => allowed.has(machine));
}

export const BRAND_LOGO_URL = '/assets/aistudio/___________cc59e002.png';

export interface PermissionOptionItem {
  key: PermissionKey;
  category: string;
  label: string;
  description: string;
}

export const PERMISSION_OPTIONS: readonly PermissionOptionItem[] = [
  {
    key: 'member_management',
    category: 'مدیر سامانه',
    label: 'مدیریت اعضا',
    description: 'ساخت کاربر، تعیین رمز عبور و مدیریت سطح دسترسی اعضا',
  },
  {
    key: 'system_backup',
    category: 'مدیر سامانه',
    label: 'پشتیبان‌گیری از اطلاعات',
    description: 'تهیه نسخه پشتیبان کامل (JSON و اکسل)، ثبت نقطه بازیابی و بازیابی اطلاعات سایت',
  },
  {
    key: 'activity_logs',
    category: 'مدیر سامانه',
    label: 'گزارش تغییرات و فعالیت‌ها',
    description: 'مشاهده، دسته‌بندی و مرتب‌سازی تاریخچه کامل تمامی تغییرات سایت به همراه نام انجام‌دهنده',
  },
  {
    key: 'commercial_dashboard',
    category: 'مدیریت بازرگانی',
    label: 'داشبورد اختصاصی',
    description: 'آمار فروش، مقایسه تیم‌های بازرگانی، رتبه‌بندی کارشناسان و خلاصه پورسانت‌ها',
  },
  {
    key: 'commercial_teams',
    category: 'مدیریت بازرگانی',
    label: 'تیم‌بندی بازرگانی',
    description: 'تعریف تیم‌های بازرگانی، انتخاب سرپرست و اعضا و تعیین درصد سهم هر عضو',
  },
  {
    key: 'commercial_commissions',
    category: 'مدیریت بازرگانی',
    label: 'قوانین و محاسبه پورسانت',
    description: 'تنظیم فرمول و پله‌های پورسانت، انتساب سفارش‌ها به تیم‌ها و خروجی اکسل گزارش پورسانت',
  },
  {
    key: 'production_planning',
    category: 'بازرگانی',
    label: 'برنامه ریزی تولید',
    description: 'آپلود اکسل دستور تولید، تاریخ نیاز مشتری و تعیین امکان تولید',
  },
  {
    key: 'order_approval',
    category: 'بازرگانی',
    label: 'تاییدیه سفارش',
    description: 'بررسی و چک نهایی سفارش پیش از ارسال و صدور تاییدیه ارسال برای واحد ارسال',
  },
  {
    key: 'completed_orders',
    category: 'بازرگانی',
    label: 'سفارشات پایان یافته',
    description: 'مشاهده آرشیو فقط‌نمایشی سفارش‌های تحویل‌شده و پایان‌یافته',
  },
  {
    key: 'planning_dashboard',
    category: 'برنامه ریزی',
    label: 'داشبورد اختصاصی',
    description: 'اولویت‌بندی سفارش‌ها (عرض، تاریخ ثبت، تاریخ نیاز، متراژ کل) و انتقال به مدیریت برنامه ریزی',
  },
  {
    key: 'planning_management',
    category: 'برنامه ریزی',
    label: 'مدیریت برنامه ریزی',
    description: 'تعیین موقعیت تولید و تخصیص خطوط و دستگاه‌های ۱۸ گانه',
  },
  {
    key: 'sheet_management',
    category: 'ورق سازی',
    label: 'مدیریت ورق سازی',
    description: 'دریافت مشخصات خط ورق، جدول کاغذ و ثبت تولید ورق',
  },
  {
    key: 'carton_management',
    category: 'کارتن سازی',
    label: 'مدیریت کارتن سازی',
    description: 'دریافت مشخصات کلیشه و قالب، پیگیری دستگاه‌ها و ثبت تبدیل',
  },
  {
    key: 'shipping_management',
    category: 'ارسال',
    label: 'مدیریت ارسال',
    description: 'مشاهده آدرس حمل و رابط، ثبت بارنامه، راننده و تایید تحویل',
  },
] as const;

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_OPTIONS.map((p) => p.key);

export function hasPagePermission(user: AuthUser | null, page: ActiveMenuPage): boolean {
  if (!user || !user.isActive) return false;
  if (user.role === 'admin') return true;
  return user.permissions.includes(page);
}

export function getDefaultPermittedPage(user: AuthUser | null): ActiveMenuPage | null {
  if (!user || !user.isActive) return null;
  if (user.role === 'admin') return 'member_management';
  const ordered: ActiveMenuPage[] = [
    'member_management',
    'system_backup',
    'activity_logs',
    'commercial_dashboard',
    'commercial_teams',
    'commercial_commissions',
    'production_planning',
    'order_approval',
    'completed_orders',
    'planning_dashboard',
    'planning_management',
    'sheet_management',
    'carton_management',
    'shipping_management',
  ];
  return ordered.find((page) => user.permissions.includes(page)) ?? null;
}

export function parseNumericMetric(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (!raw) return null;
  const normalized = normalizeDigits(String(raw))
    .replace(/٬/g, '')
    .replace(/,/g, '')
    .replace(/٫/g, '.')
    .trim();
  if (!normalized || normalized === '-' || normalized === '—') return null;
  const match = /-?\d+(?:\.\d+)?/.exec(normalized);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

export function parseFlexibleJalaliSortKey(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const normalized = normalizeDigits(String(raw)).trim();
  if (!normalized || normalized === '-' || normalized === 'ثبت نشده') return null;

  // Match YYYY/MM/DD, YYYY,MM,DD, YYYY-MM-DD, YYYY.MM.DD (also handle embedded time like "1405/09/15 - 10:30")
  const match = /(\d{2,4})\s*[/,.\-]\s*(\d{1,2})\s*[/,.\-]\s*(\d{1,2})/.exec(normalized);
  if (!match) return null;

  let year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 100) {
    year += 1400;
  }
  if (year < 1300 || year > 1500 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return year * 10000 + month * 100 + day;
}

export function getOrderWidthCm(order: {
  pdfData: {
    sheetSpecs: {
      sheetWidthCm: string;
      layersTable: Array<{ paperWidthCm: string }>;
    };
  };
}): number | null {
  const direct = parseNumericMetric(order.pdfData.sheetSpecs.sheetWidthCm);
  if (direct !== null && direct > 0) return direct;

  const layerWidths = order.pdfData.sheetSpecs.layersTable
    .map((layer) => parseNumericMetric(layer.paperWidthCm))
    .filter((w): w is number => w !== null && w > 0);

  if (layerWidths.length > 0) {
    return Math.max(...layerWidths);
  }
  return null;
}

export function getOrderTotalAreaM2(order: {
  pdfData: {
    sheetSpecs: {
      sheetLengthCm: string;
      sheetWidthCm: string;
      sheetCount: string;
    };
    packagingAndFooter: {
      totalAreaM2: string;
    };
  };
}): number | null {
  const direct = parseNumericMetric(order.pdfData.packagingAndFooter.totalAreaM2);
  if (direct !== null && direct > 0) return direct;

  const lengthCm = parseNumericMetric(order.pdfData.sheetSpecs.sheetLengthCm);
  const widthCm = parseNumericMetric(order.pdfData.sheetSpecs.sheetWidthCm);
  const sheetCount = parseNumericMetric(order.pdfData.sheetSpecs.sheetCount);
  if (
    lengthCm !== null &&
    widthCm !== null &&
    sheetCount !== null &&
    lengthCm > 0 &&
    widthCm > 0 &&
    sheetCount > 0
  ) {
    return Math.round((lengthCm / 100) * (widthCm / 100) * sheetCount * 100) / 100;
  }
  return null;
}

export function getOrderCommercialDateKey(order: {
  extractedAt: string;
  pdfData: { headerSpecs: { orderDate: string } };
}): number | null {
  return (
    parseFlexibleJalaliSortKey(order.pdfData.headerSpecs.orderDate) ??
    parseFlexibleJalaliSortKey(order.extractedAt)
  );
}

export function getOrderCustomerRequiredDateKey(order: {
  customerRequiredDate: string;
  pdfData: { headerSpecs: { formRequiredDate: string } };
}): number | null {
  return (
    parseFlexibleJalaliSortKey(order.customerRequiredDate) ??
    parseFlexibleJalaliSortKey(order.pdfData.headerSpecs.formRequiredDate)
  );
}

export function getDefaultSortDirectionForPriority(
  priority: 'width' | 'order_date' | 'customer_required_date' | 'total_area'
): 'asc' | 'desc' {
  switch (priority) {
    case 'width':
    case 'total_area':
      return 'desc'; // بیشترین عرض / بیشترین متراژ کل در اولویت
    case 'order_date':
    case 'customer_required_date':
      return 'asc'; // قدیمی‌ترین ثبت بازرگانی / نزدیک‌ترین تاریخ نیاز مشتری در اولویت
  }
}

export function sortOrdersByPlanningPriority<
  T extends {
    id: string;
    extractedAt: string;
    customerRequiredDate: string;
    pdfData: {
      headerSpecs: {
        orderDate: string;
        formRequiredDate: string;
      };
      sheetSpecs: {
        sheetLengthCm: string;
        sheetWidthCm: string;
        sheetCount: string;
        layersTable: Array<{ paperWidthCm: string }>;
      };
      packagingAndFooter: {
        totalAreaM2: string;
      };
    };
  },
>(
  orders: readonly T[],
  priority: 'width' | 'order_date' | 'customer_required_date' | 'total_area',
  direction: 'asc' | 'desc' = getDefaultSortDirectionForPriority(priority)
): T[] {
  const getMetric = (order: T): number | null => {
    switch (priority) {
      case 'width':
        return getOrderWidthCm(order);
      case 'order_date':
        return getOrderCommercialDateKey(order);
      case 'customer_required_date':
        return getOrderCustomerRequiredDateKey(order);
      case 'total_area':
        return getOrderTotalAreaM2(order);
    }
  };

  return [...orders].sort((a, b) => {
    const valA = getMetric(a);
    const valB = getMetric(b);

    // Always place missing/unparseable values at the end
    if (valA === null && valB === null) return 0;
    if (valA === null) return 1;
    if (valB === null) return -1;

    if (valA !== valB) {
      return direction === 'asc' ? valA - valB : valB - valA;
    }

    // Secondary tie-breaker: earlier customer required date first
    const reqA = getOrderCustomerRequiredDateKey(a);
    const reqB = getOrderCustomerRequiredDateKey(b);
    if (reqA !== null && reqB !== null && reqA !== reqB) {
      return reqA - reqB;
    }

    // Tertiary tie-breaker: larger total area first
    const areaA = getOrderTotalAreaM2(a) ?? 0;
    const areaB = getOrderTotalAreaM2(b) ?? 0;
    return areaB - areaA;
  });
}

export function validateSheetExecution(
  execution: Omit<SheetUnitExecution, 'updatedAt'>
): string[] {
  const errors: string[] = [];

  if (!(SHEET_WORK_STATUSES as readonly string[]).includes(execution.status)) {
    errors.push('انتخاب «وضعیت خط ورق» الزامی است.');
  }

  const produced = parseNumericMetric(execution.producedSheetCount);
  if (!execution.producedSheetCount.trim()) {
    errors.push('وارد کردن «تعداد ورق تولیدشده» الزامی است.');
  } else if (produced === null || produced <= 0) {
    errors.push('«تعداد ورق تولیدشده» باید عددی معتبر و بزرگ‌تر از صفر باشد.');
  }

  const waste = parseNumericMetric(execution.wasteSheetCount);
  if (!execution.wasteSheetCount.trim()) {
    errors.push('وارد کردن «تعداد ضایعات ورق» الزامی است (در صورت نبود ضایعات عدد ۰ وارد کنید).');
  } else if (waste === null || waste < 0) {
    errors.push('«تعداد ضایعات ورق» باید عددی معتبر و نامنفی (۰ یا بیشتر) باشد.');
  }

  if (!execution.operatorName.trim()) {
    errors.push('وارد کردن «اپراتور / شیفت خط ورق» الزامی است.');
  }

  if (!execution.unitNotes.trim()) {
    errors.push('وارد کردن «توضیحات واحد ورق‌سازی» الزامی است.');
  }

  return errors;
}

export function validateCartonExecution(
  execution: Omit<CartonUnitExecution, 'updatedAt'>,
  requiredStations: readonly string[],
  requireAllStationsCompleted: boolean
): string[] {
  const errors: string[] = [];

  const completedInList = requiredStations.filter((station) =>
    execution.completedMachines.includes(station)
  );
  if (requiredStations.length > 0) {
    if (requireAllStationsCompleted && completedInList.length < requiredStations.length) {
      const remaining = requiredStations.filter(
        (station) => !execution.completedMachines.includes(station)
      );
      errors.push(
        `برای ارسال به «تاییدیه سفارش (بازرگانی)»، تکمیل تمامی ایستگاه‌های تخصیص‌داده‌شده الزامی است (باقی‌مانده: ${remaining.join('، ')}).`
      );
    } else if (!requireAllStationsCompleted && completedInList.length === 0) {
      errors.push('تیک زدن حداقل یک ایستگاه انجام‌شده از چک‌لیست دستگاه‌ها الزامی است.');
    }
  }

  if (!(CARTON_WORK_STATUSES as readonly string[]).includes(execution.status)) {
    errors.push('انتخاب «وضعیت واحد کارتن‌سازی» الزامی است.');
  }

  const produced = parseNumericMetric(execution.producedCartonCount);
  if (!execution.producedCartonCount.trim()) {
    errors.push('وارد کردن «تعداد کارتن تولیدشده» الزامی است.');
  } else if (produced === null || produced <= 0) {
    errors.push('«تعداد کارتن تولیدشده» باید عددی معتبر و بزرگ‌تر از صفر باشد.');
  }

  if (!execution.packedPalletCount.trim()) {
    errors.push('وارد کردن «تعداد بسته / پالت آماده» الزامی است.');
  }

  if (!execution.supervisorName.trim()) {
    errors.push('وارد کردن «سرپرست / مسئول خط تبدیل» الزامی است.');
  }

  if (!execution.unitNotes.trim()) {
    errors.push('وارد کردن «توضیحات واحد کارتن‌سازی» الزامی است.');
  }

  return errors;
}

export function validateShippingExecution(
  execution: Omit<ShippingUnitExecution, 'updatedAt'>
): string[] {
  const errors: string[] = [];

  if (!(SHIPPING_WORK_STATUSES as readonly string[]).includes(execution.status)) {
    errors.push('انتخاب «وضعیت ارسال» الزامی است.');
  }

  if (!execution.driverName.trim()) {
    errors.push('وارد کردن «نام راننده / باربری» الزامی است.');
  }

  if (!execution.vehiclePlate.trim()) {
    errors.push('وارد کردن «شماره پلاک خودرو» الزامی است.');
  }

  if (!execution.waybillNumber.trim()) {
    errors.push('وارد کردن «شماره بارنامه / حواله خروج» الزامی است.');
  }

  if (!execution.dispatchDate.trim()) {
    errors.push('انتخاب «تاریخ ارسال (شمسی)» الزامی است.');
  } else if (!isValidJalaliDateString(execution.dispatchDate)) {
    errors.push('فرمت «تاریخ ارسال (شمسی)» باید معتبر و به‌صورت ۱۴۰۵/۰۹/۲۵ باشد.');
  }

  const shipped = parseNumericMetric(execution.shippedQty);
  if (!execution.shippedQty.trim()) {
    errors.push('وارد کردن «تعداد ارسال‌شده» الزامی است.');
  } else if (shipped === null || shipped <= 0) {
    errors.push('«تعداد ارسال‌شده» باید عددی معتبر و بزرگ‌تر از صفر باشد.');
  }

  if (!execution.unitNotes.trim()) {
    errors.push('وارد کردن «توضیحات واحد ارسال» الزامی است.');
  }

  return errors;
}

export function validateCommercialApprovalExecution(
  execution: Omit<CommercialApprovalExecution, 'updatedAt'>,
  mode: 'save' | 'approve_to_shipping' | 'return_to_carton'
): string[] {
  const errors: string[] = [];

  if (!(COMMERCIAL_APPROVAL_STATUSES as readonly string[]).includes(execution.status)) {
    errors.push('انتخاب «وضعیت بررسی بازرگانی» الزامی است.');
  }

  if (!execution.approverName.trim()) {
    errors.push('وارد کردن «نام و نام خانوادگی تاییدکننده (بازرگانی)» الزامی است.');
  }

  if (!execution.approvalDate.trim()) {
    errors.push('انتخاب «تاریخ تاییدیه (شمسی)» الزامی است.');
  } else if (!isValidJalaliDateString(execution.approvalDate)) {
    errors.push('فرمت «تاریخ تاییدیه (شمسی)» باید معتبر و به‌صورت ۱۴۰۵/۰۹/۲۵ باشد.');
  }

  if (!execution.approvalNotes.trim()) {
    errors.push(
      mode === 'return_to_carton'
        ? 'وارد کردن علت بازگشت به واحد کارتن‌سازی در «توضیحات چک نهایی» الزامی است.'
        : 'وارد کردن «توضیحات چک نهایی و دستورالعمل ارسال» الزامی است.'
    );
  }

  if (mode === 'approve_to_shipping') {
    if (!execution.checkedQuantityAndQuality) {
      errors.push('تایید بند «تطابق تیراژ تولیدشده، بسته‌بندی و کیفیت با پیش‌فاکتور» الزامی است.');
    }
    if (!execution.checkedFinancialSettlement) {
      errors.push('تایید بند «وضعیت مالی و مجوز خروج بار از نظر بازرگانی» الزامی است.');
    }
    if (!execution.checkedShippingDetails) {
      errors.push('تایید بند «صحت آدرس حمل، تلفن رابط و هماهنگی ارسال» الزامی است.');
    }
  } else if (
    mode === 'save' &&
    !execution.checkedQuantityAndQuality &&
    !execution.checkedFinancialSettlement &&
    !execution.checkedShippingDetails
  ) {
    errors.push('حداقل یک مورد از چک‌لیست کنترل نهایی بازرگانی باید بررسی و تیک زده شود.');
  }

  return errors;
}

export interface OrderWorkflowSummary {
  stepIndex: 0 | 1 | 2 | 3 | 4 | 5;
  stageLabel: string;
  unitStatus: string;
  machineCount: number;
  tone: 'slate' | 'blue' | 'amber' | 'teal' | 'indigo' | 'emerald';
}

export function getOrderWorkflowSummary(
  orderId: string,
  managementRecords: readonly PlanningManagementRecord[],
  unitExecutions: UnitExecutionMap
): OrderWorkflowSummary {
  const mgmt = managementRecords.find((item) => item.orderId === orderId);
  if (!mgmt) {
    return {
      stepIndex: 0,
      stageLabel: 'ثبت بازرگانی',
      unitStatus: 'در انتظار تخصیص برنامه‌ریزی',
      machineCount: 0,
      tone: 'slate',
    };
  }

  const exec = unitExecutions[orderId];
  const machineCount = mgmt.selectedMachines.length;

  if (mgmt.stage === 'ورق سازی') {
    return {
      stepIndex: 1,
      stageLabel: 'ورق سازی',
      unitStatus: exec?.sheet?.status ?? 'در انتظار تولید ورق',
      machineCount,
      tone: 'blue',
    };
  }

  if (mgmt.stage === 'کارتن سازی') {
    const cartonStations = getMachinesForUnit(mgmt.selectedMachines, 'carton');
    const trackedStations = cartonStations.length > 0 ? cartonStations : mgmt.selectedMachines;
    const doneStations = trackedStations.filter((m) =>
      exec?.carton?.completedMachines?.includes(m)
    ).length;
    const baseStatus = exec?.carton?.status ?? 'در انتظار تبدیل';
    const progressSuffix =
      trackedStations.length > 0
        ? ` (${formatNumberFa(doneStations)} از ${formatNumberFa(trackedStations.length)} ایستگاه)`
        : '';
    return {
      stepIndex: 2,
      stageLabel: 'کارتن سازی',
      unitStatus: `${baseStatus}${progressSuffix}`,
      machineCount,
      tone: 'amber',
    };
  }

  if (mgmt.stage === 'تاییدیه بازرگانی') {
    return {
      stepIndex: 3,
      stageLabel: 'تاییدیه بازرگانی',
      unitStatus: exec?.commercialApproval?.status ?? 'در انتظار بررسی نهایی بازرگانی',
      machineCount,
      tone: 'teal',
    };
  }

  if (mgmt.stage === 'ارسال') {
    return {
      stepIndex: 4,
      stageLabel: 'ارسال',
      unitStatus: exec?.shipping?.status ?? 'آماده بارگیری',
      machineCount,
      tone: 'indigo',
    };
  }

  return {
    stepIndex: 5,
    stageLabel: 'پایان',
    unitStatus: 'تحویل مشتری شد',
    machineCount,
    tone: 'emerald',
  };
}
