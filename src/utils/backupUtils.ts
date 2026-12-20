import * as XLSX from 'xlsx';
import type {
  ActivityLogEntry,
  AuthUser,
  CommercialTeam,
  CommissionRuleConfig,
  CompletedOrderRecord,
  OrderCommercialMeta,
  OrderCommercialMetaMap,
  PermissionKey,
  PlanningManagementRecord,
  ProductionPlanRecord,
  ProductionStage,
  SiteBackupData,
  SiteBackupPayload,
  SiteBackupSnapshot,
  UnitExecutionMap,
} from '../types/productionPlanning.ts';
import {
  ACTIVITY_ACTION_META,
  ACTIVITY_CATEGORY_META,
  isValidActivityLogEntry,
} from './activityLogUtils.ts';
import {
  isValidCommercialTeam,
  isValidCommissionRule,
} from './commercialManagementUtils.ts';
import {
  ALL_PERMISSION_KEYS,
  PRODUCTION_STAGES,
  formatNumberFa,
  getOrderWorkflowSummary,
  toPersianDigits,
} from './planningLogic.ts';

export const BACKUP_SCHEMA = 'kartonyar-site-backup' as const;
export const BACKUP_VERSION = 1 as const;
export const MAX_BACKUP_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_STORED_SNAPSHOTS = 10;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSION_KEYS);

function canonicalizeForHash(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeForHash(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj)
    .filter((k) => !FORBIDDEN_KEYS.has(k))
    .sort();
  return `{${sortedKeys
    .map((key) => `${JSON.stringify(key)}:${canonicalizeForHash(obj[key])}`)
    .join(',')}}`;
}

export async function computeBackupChecksum(data: SiteBackupData): Promise<string> {
  const serialized = canonicalizeForHash(data);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(serialized);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic FNV-1a fallback if Web Crypto is unavailable
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function sanitizePublicMembersForBackup(members: readonly AuthUser[]): AuthUser[] {
  return members.map((m) => ({
    id: String(m.id),
    username: String(m.username),
    fullName: String(m.fullName),
    role: m.role === 'admin' ? 'admin' : 'member',
    permissions: Array.isArray(m.permissions)
      ? m.permissions.filter((p): p is PermissionKey => VALID_PERMISSION_SET.has(String(p)))
      : [],
    isActive: Boolean(m.isActive),
    createdAt: String(m.createdAt || ''),
    updatedAt: String(m.updatedAt || ''),
  }));
}

export async function createSiteBackupPayload(params: {
  records: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  completedOrders: CompletedOrderRecord[];
  members: AuthUser[];
  activityLogs?: ActivityLogEntry[];
  commercialTeams?: CommercialTeam[];
  commissionRule?: CommissionRuleConfig;
  orderCommercialMeta?: OrderCommercialMetaMap;
  darkMode: boolean;
  createdBy: { username: string; fullName: string };
  createdAtFa: string;
  note?: string;
}): Promise<SiteBackupPayload> {
  const safeMembers = sanitizePublicMembersForBackup(params.members);
  const safeUnitExecutions: UnitExecutionMap = {};
  for (const [key, val] of Object.entries(params.unitExecutions)) {
    if (!FORBIDDEN_KEYS.has(key) && val && typeof val === 'object') {
      safeUnitExecutions[key] = val;
    }
  }

  let safeOrderCommercialMeta: OrderCommercialMetaMap | undefined;
  if (params.orderCommercialMeta && typeof params.orderCommercialMeta === 'object') {
    safeOrderCommercialMeta = {};
    for (const [key, val] of Object.entries(params.orderCommercialMeta)) {
      if (!FORBIDDEN_KEYS.has(key) && val && typeof val === 'object') {
        safeOrderCommercialMeta[key] = val;
      }
    }
  }

  const data: SiteBackupData = {
    records: params.records,
    managementRecords: params.managementRecords,
    unitExecutions: safeUnitExecutions,
    completedOrders: params.completedOrders,
    members: safeMembers,
    ...(Array.isArray(params.activityLogs) ? { activityLogs: params.activityLogs } : {}),
    ...(Array.isArray(params.commercialTeams) ? { commercialTeams: params.commercialTeams } : {}),
    ...(params.commissionRule !== undefined ? { commissionRule: params.commissionRule } : {}),
    ...(safeOrderCommercialMeta !== undefined ? { orderCommercialMeta: safeOrderCommercialMeta } : {}),
    settings: {
      darkMode: Boolean(params.darkMode),
    },
  };

  const checksum = await computeBackupChecksum(data);

  return {
    schema: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    createdAtFa: params.createdAtFa,
    createdBy: {
      username: params.createdBy.username,
      fullName: params.createdBy.fullName,
    },
    note: params.note?.trim() || undefined,
    counts: {
      records: data.records.length,
      managementRecords: data.managementRecords.length,
      unitExecutions: Object.keys(data.unitExecutions).length,
      completedOrders: data.completedOrders.length,
      members: data.members.length,
    },
    checksum,
    data,
  };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidProductionPlanRecord(item: unknown): item is ProductionPlanRecord {
  if (!isPlainRecord(item)) return false;
  if (typeof item.id !== 'string' || !item.id.trim()) return false;
  if (!isPlainRecord(item.pdfData)) return false;
  const pdf = item.pdfData;
  if (!isPlainRecord(pdf.headerSpecs) || !isPlainRecord(pdf.sheetSpecs)) return false;
  if (!isPlainRecord(pdf.conversionSpecs) || !isPlainRecord(pdf.packagingAndFooter)) return false;
  if (item.feasibility !== 'can_produce' && item.feasibility !== 'cannot_produce') return false;
  if (typeof item.customerRequiredDate !== 'string') return false;
  if (typeof item.subOption !== 'string') return false;
  return true;
}

function isValidManagementRecord(item: unknown): item is PlanningManagementRecord {
  if (!isPlainRecord(item)) return false;
  if (typeof item.id !== 'string' || !item.id.trim()) return false;
  if (typeof item.orderId !== 'string' || !item.orderId.trim()) return false;
  if (!PRODUCTION_STAGES.includes(item.stage as ProductionStage)) return false;
  if (!Array.isArray(item.selectedMachines)) return false;
  if (!isValidProductionPlanRecord(item.orderSnapshot)) return false;
  return true;
}

function isValidCompletedOrderRecord(item: unknown): item is CompletedOrderRecord {
  if (!isPlainRecord(item)) return false;
  if (typeof item.id !== 'string' || !item.id.trim()) return false;
  if (!isValidProductionPlanRecord(item.order)) return false;
  if (!isValidManagementRecord(item.managementRecord)) return false;
  if (!isPlainRecord(item.unitExecution)) return false;
  return true;
}

function isValidPublicMember(item: unknown): item is AuthUser {
  if (!isPlainRecord(item)) return false;
  if (typeof item.id !== 'string' || !item.id.trim()) return false;
  if (typeof item.username !== 'string' || !item.username.trim()) return false;
  if (typeof item.fullName !== 'string' || !item.fullName.trim()) return false;
  if (item.role !== 'admin' && item.role !== 'member') return false;
  if (!Array.isArray(item.permissions)) return false;
  return true;
}

export type BackupParseResult =
  | { ok: true; payload: SiteBackupPayload; checksumVerified: boolean }
  | { ok: false; error: string };

export async function parseAndValidateSiteBackupJson(
  rawJson: string
): Promise<BackupParseResult> {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'فایل پشتیبان خالی است.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'ساختار فایل انتخاب‌شده JSON معتبر نیست.' };
  }

  if (!isPlainRecord(parsed)) {
    return { ok: false, error: 'قالب فایل پشتیبان نامعتبر است.' };
  }

  if (parsed.schema !== BACKUP_SCHEMA) {
    return {
      ok: false,
      error: 'این فایل متعلق به سامانه پشتیبان‌گیری «کارتن محمد» نیست.',
    };
  }

  if (parsed.version !== BACKUP_VERSION) {
    return {
      ok: false,
      error: `نسخه فایل پشتیبان (${String(parsed.version ?? 'نامشخص')}) پشتیبانی نمی‌شود.`,
    };
  }

  if (!isPlainRecord(parsed.data)) {
    return { ok: false, error: 'بخش داده‌های اصلی فایل پشتیبان یافت نشد.' };
  }

  const rawData = parsed.data;
  if (!Array.isArray(rawData.records)) {
    return { ok: false, error: 'لیست سفارش‌های برنامه‌ریزی تولید در فایل پشتیبان نامعتبر است.' };
  }
  if (!Array.isArray(rawData.managementRecords)) {
    return { ok: false, error: 'لیست مدیریت برنامه‌ریزی در فایل پشتیبان نامعتبر است.' };
  }
  if (!isPlainRecord(rawData.unitExecutions)) {
    return { ok: false, error: 'اطلاعات گزارش‌های واحدهای تولید در فایل پشتیبان نامعتبر است.' };
  }
  if (!Array.isArray(rawData.completedOrders)) {
    return { ok: false, error: 'بایگانی سفارشات پایان یافته در فایل پشتیبان نامعتبر است.' };
  }
  if (!Array.isArray(rawData.members)) {
    return { ok: false, error: 'لیست اعضای سامانه در فایل پشتیبان نامعتبر است.' };
  }

  for (const r of rawData.records) {
    if (!isValidProductionPlanRecord(r)) {
      return { ok: false, error: 'یکی از رکوردهای «برنامه ریزی تولید» در فایل پشتیبان ناقص یا خراب است.' };
    }
  }
  for (const m of rawData.managementRecords) {
    if (!isValidManagementRecord(m)) {
      return { ok: false, error: 'یکی از رکوردهای «مدیریت برنامه ریزی» در فایل پشتیبان نامعتبر است.' };
    }
  }
  for (const c of rawData.completedOrders) {
    if (!isValidCompletedOrderRecord(c)) {
      return { ok: false, error: 'یکی از رکوردهای «سفارشات پایان یافته» در فایل پشتیبان نامعتبر است.' };
    }
  }
  for (const u of rawData.members) {
    if (!isValidPublicMember(u)) {
      return { ok: false, error: 'یکی از رکوردهای «اعضای سامانه» در فایل پشتیبان نامعتبر است.' };
    }
  }

  const sanitizedUnitExecutions: UnitExecutionMap = {};
  for (const [key, val] of Object.entries(rawData.unitExecutions)) {
    if (FORBIDDEN_KEYS.has(key)) continue;
    if (isPlainRecord(val)) {
      sanitizedUnitExecutions[key] = val as UnitExecutionMap[string];
    }
  }

  let validatedActivityLogs: ActivityLogEntry[] | undefined;
  if (rawData.activityLogs !== undefined) {
    if (!Array.isArray(rawData.activityLogs)) {
      return { ok: false, error: 'لیست گزارش تغییرات در فایل پشتیبان نامعتبر است.' };
    }
    validatedActivityLogs = rawData.activityLogs.filter(isValidActivityLogEntry);
  }

  let validatedCommercialTeams: CommercialTeam[] | undefined;
  if (rawData.commercialTeams !== undefined) {
    if (!Array.isArray(rawData.commercialTeams)) {
      return { ok: false, error: 'لیست تیم‌های بازرگانی در فایل پشتیبان نامعتبر است.' };
    }
    validatedCommercialTeams = rawData.commercialTeams.filter(isValidCommercialTeam);
  }

  let validatedCommissionRule: CommissionRuleConfig | undefined;
  if (rawData.commissionRule !== undefined) {
    if (!isValidCommissionRule(rawData.commissionRule)) {
      return { ok: false, error: 'تنظیمات قانون پورسانت در فایل پشتیبان نامعتبر است.' };
    }
    validatedCommissionRule = rawData.commissionRule;
  }

  let validatedOrderCommercialMeta: OrderCommercialMetaMap | undefined;
  if (rawData.orderCommercialMeta !== undefined) {
    if (!isPlainRecord(rawData.orderCommercialMeta)) {
      return { ok: false, error: 'اطلاعات تخصیص تیم و مبلغ سفارش‌ها در فایل پشتیبان نامعتبر است.' };
    }
    validatedOrderCommercialMeta = {};
    for (const [key, val] of Object.entries(rawData.orderCommercialMeta)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      if (isPlainRecord(val) && typeof val.orderId === 'string') {
        validatedOrderCommercialMeta[key] = val as unknown as OrderCommercialMeta;
      }
    }
  }

  const sanitizedData: SiteBackupData = {
    records: rawData.records as ProductionPlanRecord[],
    managementRecords: rawData.managementRecords as PlanningManagementRecord[],
    unitExecutions: sanitizedUnitExecutions,
    completedOrders: rawData.completedOrders as CompletedOrderRecord[],
    members: sanitizePublicMembersForBackup(rawData.members as AuthUser[]),
    ...(validatedActivityLogs !== undefined ? { activityLogs: validatedActivityLogs } : {}),
    ...(validatedCommercialTeams !== undefined ? { commercialTeams: validatedCommercialTeams } : {}),
    ...(validatedCommissionRule !== undefined ? { commissionRule: validatedCommissionRule } : {}),
    ...(validatedOrderCommercialMeta !== undefined
      ? { orderCommercialMeta: validatedOrderCommercialMeta }
      : {}),
    settings: {
      darkMode: isPlainRecord(rawData.settings) ? Boolean(rawData.settings.darkMode) : false,
    },
  };

  const expectedChecksum = await computeBackupChecksum(sanitizedData);
  const providedChecksum = typeof parsed.checksum === 'string' ? parsed.checksum.trim() : '';
  const checksumVerified = providedChecksum.length > 0 && providedChecksum === expectedChecksum;

  if (providedChecksum.length > 0 && !checksumVerified) {
    return {
      ok: false,
      error: 'امضای صحت داده (Checksum) فایل پشتیبان مطابقت ندارد. احتمال تغییر دستی یا خرابی فایل وجود دارد.',
    };
  }

  const createdByObj = isPlainRecord(parsed.createdBy) ? parsed.createdBy : {};

  const normalizedPayload: SiteBackupPayload = {
    schema: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
    createdAtFa: typeof parsed.createdAtFa === 'string' ? parsed.createdAtFa : 'ثبت نشده',
    createdBy: {
      username: typeof createdByObj.username === 'string' ? createdByObj.username : 'admin',
      fullName: typeof createdByObj.fullName === 'string' ? createdByObj.fullName : 'مدیر سامانه',
    },
    note: typeof parsed.note === 'string' && parsed.note.trim() ? parsed.note.trim() : undefined,
    counts: {
      records: sanitizedData.records.length,
      managementRecords: sanitizedData.managementRecords.length,
      unitExecutions: Object.keys(sanitizedData.unitExecutions).length,
      completedOrders: sanitizedData.completedOrders.length,
      members: sanitizedData.members.length,
    },
    checksum: expectedChecksum,
    data: sanitizedData,
  };

  return { ok: true, payload: normalizedPayload, checksumVerified };
}

export function formatBytesFa(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '۰ بایت';
  if (bytes < 1024) return `${formatNumberFa(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${formatNumberFa(bytes / 1024, 1)} کیلوبایت`;
  return `${formatNumberFa(bytes / (1024 * 1024), 2)} مگابایت`;
}

export function estimateJsonByteSize(value: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

export function triggerJsonBackupDownload(payload: SiteBackupPayload, filePrefix = 'kartonyar-backup'): void {
  const jsonText = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const dateStamp = payload.createdAt.slice(0, 19).replace(/[:T]/g, '-');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filePrefix}-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportFullSiteExcelReport(payload: SiteBackupPayload): void {
  const wb = XLSX.utils.book_new();
  const { records, managementRecords, unitExecutions, completedOrders, members } = payload.data;

  // Sheet 1: سفارش‌های فعال (برنامه ریزی تولید)
  const activeRows = records.map((rec, idx) => {
    const h = rec.pdfData.headerSpecs;
    const s = rec.pdfData.sheetSpecs;
    const p = rec.pdfData.packagingAndFooter;
    const wf = getOrderWorkflowSummary(rec.id, managementRecords, unitExecutions);
    return {
      ردیف: idx + 1,
      'شماره پیش‌فاکتور': h.proformaNumber,
      'نوع پیش‌فاکتور': h.proformaType,
      'کد محصول': h.productCode,
      'نام مشتری': h.customerName,
      'نام کارتن': h.cartonName,
      تیراژ: h.requestedQty,
      'تعداد ورق': s.sheetCount,
      'ابعاد ورق': `${s.sheetLengthCm} × ${s.sheetWidthCm}`,
      'متراژ کل': p.totalAreaM2,
      'تاریخ دستور تولید': h.orderDate,
      'تاریخ نیاز مشتری': rec.customerRequiredDate,
      'امکان تولید': rec.feasibility === 'can_produce' ? 'دارد' : 'ندارد',
      'جزئیات وضعیت': rec.subOption,
      'توضیحات هماهنگی': rec.coordinationNotes || '-',
      'مرحله فعلی': wf.stageLabel,
      'وضعیت اجرا': wf.unitStatus,
    };
  });
  const wsActive = XLSX.utils.json_to_sheet(
    activeRows.length > 0 ? activeRows : [{ پیام: 'سفارش فعالی ثبت نشده است' }]
  );
  wsActive['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsActive, 'سفارش‌های فعال');

  // Sheet 2: مدیریت برنامه ریزی و ایستگاه‌ها
  const mgmtRows = managementRecords.map((m, idx) => {
    const h = m.orderSnapshot.pdfData.headerSpecs;
    const exec = unitExecutions[m.orderId];
    return {
      ردیف: idx + 1,
      'شماره پیش‌فاکتور': h.proformaNumber,
      'کد محصول': h.productCode,
      'نام مشتری': h.customerName,
      'موقعیت تولید': m.stage,
      'ایستگاه‌های انتخاب‌شده': m.selectedMachines.join('، '),
      'وضعیت ورق‌سازی': exec?.sheet?.status ?? '-',
      'ورق تولیدشده': exec?.sheet?.producedSheetCount ?? '-',
      'وضعیت کارتن‌سازی': exec?.carton?.status ?? '-',
      'کارتن تولیدشده': exec?.carton?.producedCartonCount ?? '-',
      'تاییدیه بازرگانی': exec?.commercialApproval?.status ?? '-',
      'تاییدکننده بازرگانی': exec?.commercialApproval?.approverName ?? '-',
      'وضعیت ارسال': exec?.shipping?.status ?? '-',
      'آخرین بروزرسانی': m.updatedAt,
    };
  });
  const wsMgmt = XLSX.utils.json_to_sheet(
    mgmtRows.length > 0 ? mgmtRows : [{ پیام: 'سفارش تخصیص‌داده‌شده‌ای وجود ندارد' }]
  );
  wsMgmt['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsMgmt, 'مدیریت برنامه ریزی');

  // Sheet 3: سفارشات پایان یافته
  const doneRows = completedOrders.map((c, idx) => {
    const h = c.order.pdfData.headerSpecs;
    const p = c.order.pdfData.packagingAndFooter;
    const ship = c.unitExecution.shipping;
    return {
      ردیف: idx + 1,
      'شماره پیش‌فاکتور': h.proformaNumber,
      'کد محصول': h.productCode,
      'نام مشتری': h.customerName,
      'نام کارتن': h.cartonName,
      'تیراژ درخواست': h.requestedQty,
      'تعداد ارسال‌شده': ship?.shippedQty ?? '-',
      'متراژ کل': p.totalAreaM2,
      'تاریخ نیاز مشتری': c.order.customerRequiredDate,
      'تاریخ ارسال': ship?.dispatchDate ?? '-',
      'راننده / باربری': ship?.driverName ?? '-',
      'پلاک خودرو': ship?.vehiclePlate ?? '-',
      'شماره بارنامه': ship?.waybillNumber ?? '-',
      'زمان بایگانی': c.completedAt,
    };
  });
  const wsDone = XLSX.utils.json_to_sheet(
    doneRows.length > 0 ? doneRows : [{ پیام: 'سفارش پایان‌یافته‌ای ثبت نشده است' }]
  );
  wsDone['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsDone, 'سفارشات پایان یافته');

  // Sheet 4: اعضای سامانه (بدون رمز عبور)
  const memberRows = members.map((u, idx) => ({
    ردیف: idx + 1,
    'نام و نام خانوادگی': u.fullName,
    'نام کاربری': u.username,
    نقش: u.role === 'admin' ? 'مدیر سامانه' : 'عضو سامانه',
    وضعیت: u.isActive ? 'فعال' : 'غیرفعال',
    'تعداد دسترسی‌ها': toPersianDigits(u.permissions.length),
  }));
  const wsMembers = XLSX.utils.json_to_sheet(
    memberRows.length > 0 ? memberRows : [{ پیام: 'عضوی ثبت نشده است' }]
  );
  wsMembers['!views'] = [{ rightToLeft: true }];
  XLSX.utils.book_append_sheet(wb, wsMembers, 'اعضای سامانه');

  // Sheet 5: گزارش تغییرات و فعالیت‌ها (در صورت وجود)
  if (Array.isArray(payload.data.activityLogs)) {
    const logRows = payload.data.activityLogs.map((entry, idx) => ({
      ردیف: idx + 1,
      'تاریخ و ساعت': entry.timestampFa,
      'انجام‌دهنده کار': entry.actorName,
      'نام کاربری': entry.actorUsername,
      دسته‌بندی: ACTIVITY_CATEGORY_META[entry.category]?.label ?? entry.category,
      'نوع عملیات': ACTIVITY_ACTION_META[entry.actionType]?.label ?? entry.actionType,
      'عنوان تغییر': entry.actionTitle,
      'شناسه مرتبط': entry.entityLabel ?? '-',
      جزئیات: entry.description,
    }));
    const wsLogs = XLSX.utils.json_to_sheet(
      logRows.length > 0 ? logRows : [{ پیام: 'رویدادی ثبت نشده است' }]
    );
    wsLogs['!views'] = [{ rightToLeft: true }];
    XLSX.utils.book_append_sheet(wb, wsLogs, 'گزارش تغییرات');
  }

  // Sheet 6: تیم‌های بازرگانی (در صورت وجود)
  if (Array.isArray(payload.data.commercialTeams)) {
    const teamRows = payload.data.commercialTeams.map((t, idx) => ({
      ردیف: idx + 1,
      'نام تیم': t.name,
      وضعیت: t.isActive ? 'فعال' : 'غیرفعال',
      'تعداد اعضا': toPersianDigits(t.members.length),
      اعضا: t.members
        .map((m) => `${m.fullName} (${m.role === 'lead' ? 'سرپرست' : 'عضو'} - ${m.sharePercent}%)`)
        .join('، '),
      توضیحات: t.description || '-',
      'آخرین بروزرسانی': t.updatedAt,
    }));
    const wsTeams = XLSX.utils.json_to_sheet(
      teamRows.length > 0 ? teamRows : [{ پیام: 'تیمی تعریف نشده است' }]
    );
    wsTeams['!views'] = [{ rightToLeft: true }];
    XLSX.utils.book_append_sheet(wb, wsTeams, 'تیم‌های بازرگانی');
  }

  const dateStamp = payload.createdAt.slice(0, 10);
  XLSX.writeFile(wb, `kartonyar-full-report-${dateStamp}.xlsx`);
}

export function trimSnapshotsList(
  snapshots: readonly SiteBackupSnapshot[],
  maxCount = MAX_STORED_SNAPSHOTS
): SiteBackupSnapshot[] {
  return snapshots.slice(0, maxCount);
}
