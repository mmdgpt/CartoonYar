import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  ALL_PRODUCTION_MACHINES,
  CANNOT_PRODUCE_OPTIONS,
  CAN_PRODUCE_AMBER_OPTIONS,
  CAN_PRODUCE_GREEN_OPTIONS,
  CAN_PRODUCE_OPTIONS,
  MACHINE_GROUPS,
  PERMISSION_OPTIONS,
  PRODUCTION_STAGES,
  createEmptyDraft,
  filterOrdersForManagement,
  formatJalaliDateFa,
  getDefaultPermittedPage,
  getDefaultSortDirectionForPriority,
  getMachinesForUnit,
  getOrderTotalAreaM2,
  getOrderWidthCm,
  getOrderWorkflowSummary,
  getProductionStatusTone,
  getRecordsForUnitStage,
  getSubOptionsForFeasibility,
  hasPagePermission,
  isValidJalaliDateString,
  parseFlexibleJalaliSortKey,
  requiresCoordination,
  sortOrdersByPlanningPriority,
  validateCartonExecution,
  validateCommercialApprovalExecution,
  validatePlanningManagementSubmission,
  validatePlanningSubmission,
  validateSheetExecution,
  validateShippingExecution,
} from './planningLogic.ts';
import {
  AuthStore,
  revokeSessionToken,
  signSessionToken,
  verifySessionToken,
} from '../../server/authStore.ts';
import {
  SAMPLE_PRODUCTION_ORDER_DATA,
  normalizeExtractedProductionOrder,
} from './pdfExtractor.ts';
import {
  PRICING_BACKUP_SHEET_NAME,
  PRODUCTION_SHEET_NAME,
  buildSampleProductionOrderWorkbookBytes,
  extractProductionOrderFromExcelBuffer,
  parseProductionOrderFromExcelBuffer,
} from './excelExtractor.ts';
import {
  type StorageLike,
  authenticateLocalUser,
  claimLocalInitialAdmin,
  createLocalMember,
  deleteLocalMember,
  listLocalMembers,
  needsLocalAdminSetup,
  restoreLocalMemberProfiles,
  updateLocalMember,
} from './localAuthStore.ts';
import {
  BACKUP_SCHEMA,
  BACKUP_VERSION,
  createSiteBackupPayload,
  formatBytesFa,
  parseAndValidateSiteBackupJson,
} from './backupUtils.ts';
import {
  createActivityLogEntry,
  filterAndSortActivityLogs,
  groupActivityLogsByAction,
  groupActivityLogsByActor,
  groupActivityLogsByCategory,
  isValidActivityLogEntry,
  prependActivityLog,
} from './activityLogUtils.ts';
import {
  computeAllUnreadCounts,
  computeUnreadCount,
  loadSeenSidebarItems,
  markPageItemsAsSeen,
  saveSeenSidebarItems,
} from './sidebarNotifications.ts';
import {
  buildUnifiedCommercialOrders,
  calculateCommissionForValue,
  computeCommercialAnalytics,
  createDefaultCommissionRule,
  formatCommercialPeriodLabel,
  matchesCommercialDateFilter,
  normalizeSharesEqually,
  validateCommercialTeam,
  validateCommissionRule,
} from './commercialManagementUtils.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  emailToMemberDocId,
  isFirebaseDocIdSafe,
  isValidEmailAddress,
  sanitizeDocId,
  stripUndefinedForFirestore,
} from './cloudSyncHelpers.ts';

describe('Production Order Planning Logic & Exact Excel Coordinate Extraction', () => {
  it('exposes exact 8 options for can_produce and 2 options for cannot_produce', () => {
    assert.deepEqual([...CAN_PRODUCE_GREEN_OPTIONS], ['در صف تولید', 'تولید']);
    assert.deepEqual(
      [...CAN_PRODUCE_AMBER_OPTIONS],
      ['کلیشه', 'قالب', 'پوستر', 'کلیشه و قالب', 'پوستر و قالب', 'کاغذ در حال تولید']
    );
    assert.equal(CAN_PRODUCE_OPTIONS.length, 8);
    assert.deepEqual([...getSubOptionsForFeasibility('can_produce')], [...CAN_PRODUCE_OPTIONS]);
    assert.deepEqual([...CANNOT_PRODUCE_OPTIONS], ['کاغذ', 'مالی']);
    assert.deepEqual([...getSubOptionsForFeasibility('cannot_produce')], ['کاغذ', 'مالی']);
    assert.deepEqual(
      [...PRODUCTION_STAGES],
      ['ورق سازی', 'کارتن سازی', 'تاییدیه بازرگانی', 'ارسال', 'پایان']
    );
  });

  it('computes green/amber/red status tones and coordination warning flags accurately', () => {
    assert.equal(getProductionStatusTone('can_produce', 'در صف تولید'), 'green');
    assert.equal(getProductionStatusTone('can_produce', 'تولید'), 'green');
    assert.equal(requiresCoordination('can_produce', 'در صف تولید'), false);
    assert.equal(requiresCoordination('can_produce', 'تولید'), false);

    for (const amberOpt of CAN_PRODUCE_AMBER_OPTIONS) {
      assert.equal(getProductionStatusTone('can_produce', amberOpt), 'amber');
      assert.equal(requiresCoordination('can_produce', amberOpt), true);
    }

    assert.equal(getProductionStatusTone('cannot_produce', 'کاغذ'), 'red');
    assert.equal(getProductionStatusTone('cannot_produce', 'مالی'), 'red');
    assert.equal(requiresCoordination('cannot_produce', 'کاغذ'), false);
  });

  it('validates all required planning fields including mandatory coordinationNotes for amber options', () => {
    const empty = createEmptyDraft();
    const emptyErrors = validatePlanningSubmission(empty);
    assert.equal(emptyErrors.length, 3);

    const invalidDateAndMissingNotes = validatePlanningSubmission({
      sourceFileName: 'order.xlsx',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '1405/13/99',
      feasibility: 'can_produce',
      subOption: 'کلیشه و قالب',
      coordinationNotes: '',
    });
    assert.equal(invalidDateAndMissingNotes.length, 2);

    const amberWithoutNotes = validatePlanningSubmission({
      sourceFileName: 'order.xlsx',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۸',
      feasibility: 'can_produce',
      subOption: 'کلیشه و قالب',
      coordinationNotes: '   ',
    });
    assert.equal(amberWithoutNotes.length, 1);

    const validAmberWithNotes = validatePlanningSubmission({
      sourceFileName: 'order.xlsx',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۸',
      feasibility: 'can_produce',
      subOption: 'کلیشه و قالب',
      coordinationNotes: 'هماهنگی ساخت کلیشه با واحد طراحی انجام شود',
    });
    assert.deepEqual(validAmberWithNotes, []);

    const validGreenWithoutNotes = validatePlanningSubmission({
      sourceFileName: 'order.xlsx',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۸',
      feasibility: 'can_produce',
      subOption: 'در صف تولید',
      coordinationNotes: '',
    });
    assert.deepEqual(validGreenWithoutNotes, []);

    const mismatchErrors = validatePlanningSubmission({
      sourceFileName: 'order.xlsx',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۸',
      feasibility: 'cannot_produce',
      subOption: 'کلیشه',
      coordinationNotes: '',
    });
    assert.equal(mismatchErrors.length, 1);
  });

  it('round-trips complete sample workbook via exact sheet دستور تولید ورق coordinates', () => {
    const xlsxBytes = buildSampleProductionOrderWorkbookBytes(SAMPLE_PRODUCTION_ORDER_DATA);
    const result = extractProductionOrderFromExcelBuffer(xlsxBytes);
    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.sheetName, PRODUCTION_SHEET_NAME);
    assert.equal(result.usedPricingBackup, false);
    assert.equal(result.data.headerSpecs.orderDate, SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs.orderDate);
    assert.equal(result.data.headerSpecs.productCode, SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs.productCode);
    assert.equal(result.data.headerSpecs.proformaNumber, SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs.proformaNumber);
    assert.equal(result.data.sheetSpecs.layersTable.length, 5);
    assert.deepEqual(result.data.sheetSpecs.layersTable, SAMPLE_PRODUCTION_ORDER_DATA.sheetSpecs.layersTable);
    assert.deepEqual(result.data.conversionSpecs.clicheColumns, SAMPLE_PRODUCTION_ORDER_DATA.conversionSpecs.clicheColumns);
    assert.deepEqual(result.data.conversionSpecs.secondLathColumns, SAMPLE_PRODUCTION_ORDER_DATA.conversionSpecs.secondLathColumns);
    assert.equal(result.data.packagingAndFooter.totalAreaM2, '3,237');
    assert.equal(result.data.packagingAndFooter.totalGsm, '444');
  });

  it('extracts EVERY exact cell coordinate, falls back to فرم قیمت کارتن معمولی E40/M38, and cleans 0/errors/empty', () => {
    const ws: XLSX.WorkSheet = {
      // Header
      M2: { t: 's', v: '1405.10.12' },
      I3: { t: 's', v: '309011' },
      O3: { t: 's', v: 'غیررسمی' },
      D4: { t: 's', v: 'صنایع غذایی پارس' },
      I4: { t: 's', v: 'کارتن صادراتی ۵ لایه' },
      O4: { t: 's', v: '4580' },
      E5: { t: 'n', v: 8400 },
      I5: { t: 's', v: '1405/10/25' },
      N5: { t: 's', v: 'به عهده خریدار' },
      E6: { t: 's', v: 'تهران - شهرک صنعتی عباس آباد' },
      N6: { t: 's', v: '09121112233' },

      // Sheet specs
      D9: { t: 's', v: 'BC' },
      G9: { t: 's', v: 'دایکاتی 5 لایه' },
      O9: { t: 's', v: '5لایه' },
      N11: { t: 's', v: '40.00' },
      L11: { t: 's', v: '30.00' },
      J11: { t: 's', v: '25.00' },
      H11: { t: 's', v: '55.00' },
      N14: { t: 's', v: '142.50' },
      L14: { t: 's', v: '56.00' },
      E16: { t: 'n', v: 4200 },
      N17: { t: 's', v: '145.00' },
      L17: { t: 's', v: '115.00' },
      E19: { t: 'e', v: 0x23, w: '#REF!' }, // Excel error -> "-"
      I19: { t: 's', v: '#DIV/0!' },        // Error string -> "-"
      M19: { t: 's', v: 'BC' },

      // 5-layer table (RTL: N=رویه, L=فلوت E/B, J=لایه میانی, H=فلوت C, F=زیره)
      N21: { t: 's', v: 'سفید 150 گرم' },
      N22: { t: 'n', v: 115 },
      L21: { t: 'n', v: 0 }, // 0 in paper layer -> "-"
      L22: { t: 'n', v: 0 },
      J21: { t: 's', v: 'تست لاینر 125' },
      J22: { t: 'n', v: 115 },
      H21: { t: 'e', v: 0x07, w: '#N/A' }, // Excel error -> "-"
      H22: { t: 's', v: '#VALUE!' },
      F21: { t: 's', v: 'کرافت 140' },
      F22: { t: 'n', v: 115 },

      // Conversion specs
      G24: { t: 's', v: 'کلیشه جدید باید تا فردا ساخته شود' },
      D26: { t: 's', v: '5512' },
      F26: { t: 'n', v: 0 }, // 0 in cliche -> "-"
      H26: { t: 's', v: '5514' },
      D27: { t: 's', v: 'آبی' },
      F27: { t: 'n', v: 0 },
      H27: { t: 's', v: 'مشکی' },
      O26: { t: 's', v: 'Q-904' },
      O27: { t: 's', v: 'تخت' },
      D29: { t: 's', v: '6610' },
      D30: { t: 's', v: 'قرمز' },
      F29: { t: 'n', v: 0 },

      // 6 conversion operations (* active, - inactive)
      D34: { t: 's', v: '*' }, E34: { t: 's', v: '-' }, // چاپ: دارد
      F34: { t: 's', v: '-' }, G34: { t: 's', v: '*' }, // لب چسب/منگنه: منگنه
      H34: { t: 's', v: '*' }, I34: { t: 's', v: '-' }, // لوگو: دارد
      J34: { t: 's', v: '-' }, K34: { t: 's', v: '*' }, // آرم استاندارد: ندارد
      L34: { t: 's', v: '*' }, M34: { t: 's', v: '-' }, // دسته: دارد
      N34: { t: 's', v: '-' }, O34: { t: 's', v: '*' }, // پانچ: ندارد

      // Packaging & signatures (O47/P47 intentionally empty/0 to test backup sheet!)
      E39: { t: 'n', v: 15 },
      L39: { t: 's', v: '-' }, N39: { t: 's', v: '*' }, // پالت کشی: ندارد
      D42: { t: 's', v: 'ارسال با تسمه بسته بندی' },
      G45: { t: 's', v: 'خانم محمدی' },
      M45: { t: 's', v: 'آقای رضایی' },
      O47: { t: 'n', v: 0 },
      // P47 omitted (undefined)
      '!ref': 'A1:P48',
    };

    const pricingWs: XLSX.WorkSheet = {
      E40: { t: 's', v: '4,910' },
      M38: { t: 's', v: '652' },
      '!ref': 'A1:P45',
    };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, PRODUCTION_SHEET_NAME);
    XLSX.utils.book_append_sheet(wb, pricingWs, PRICING_BACKUP_SHEET_NAME);
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);

    const res = extractProductionOrderFromExcelBuffer(bytes);
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.usedPricingBackup, true);
    const d = res.data;

    assert.equal(d.headerSpecs.orderDate, '1405.10.12');
    assert.equal(d.headerSpecs.productCode, '309011');
    assert.equal(d.headerSpecs.proformaType, 'غیررسمی');
    assert.equal(d.headerSpecs.customerName, 'صنایع غذایی پارس');
    assert.equal(d.headerSpecs.cartonName, 'کارتن صادراتی ۵ لایه');
    assert.equal(d.headerSpecs.proformaNumber, '4580');
    assert.equal(d.headerSpecs.requestedQty, '8400');
    assert.equal(d.headerSpecs.formRequiredDate, '1405/10/25');
    assert.equal(d.headerSpecs.shippingCost, 'به عهده خریدار');
    assert.equal(d.headerSpecs.shippingAddress, 'تهران - شهرک صنعتی عباس آباد');
    assert.equal(d.headerSpecs.contactPhone, '09121112233');

    assert.equal(d.sheetSpecs.sheetComposition, 'BC');
    assert.equal(d.sheetSpecs.cartonTypeSummary, 'دایکاتی 5 لایه');
    assert.equal(d.sheetSpecs.layerCount, '5لایه');
    assert.equal(d.sheetSpecs.externalLengthCm, '40.00');
    assert.equal(d.sheetSpecs.externalWidthCm, '30.00');
    assert.equal(d.sheetSpecs.externalHeightCm, '25.00');
    assert.equal(d.sheetSpecs.externalSheetCm, '55.00');
    assert.equal(d.sheetSpecs.dieCutLengthCm, '142.50');
    assert.equal(d.sheetSpecs.dieCutWidthCm, '56.00');
    assert.equal(d.sheetSpecs.sheetCount, '4200');
    assert.equal(d.sheetSpecs.sheetLengthCm, '145.00');
    assert.equal(d.sheetSpecs.sheetWidthCm, '115.00');
    assert.equal(d.sheetSpecs.topFlapCm, '-');
    assert.equal(d.sheetSpecs.bottomFlapCm, '-');
    assert.equal(d.sheetSpecs.fluteType, 'BC');

    assert.equal(d.sheetSpecs.layersTable[0]?.paperDescription, 'سفید 150 گرم');
    assert.equal(d.sheetSpecs.layersTable[0]?.paperWidthCm, '115');
    assert.equal(d.sheetSpecs.layersTable[1]?.paperDescription, '-');
    assert.equal(d.sheetSpecs.layersTable[1]?.paperWidthCm, '-');
    assert.equal(d.sheetSpecs.layersTable[2]?.paperDescription, 'تست لاینر 125');
    assert.equal(d.sheetSpecs.layersTable[3]?.paperDescription, '-');
    assert.equal(d.sheetSpecs.layersTable[3]?.paperWidthCm, '-');
    assert.equal(d.sheetSpecs.layersTable[4]?.paperDescription, 'کرافت 140');

    assert.equal(d.conversionSpecs.newClicheWarning, 'کلیشه جدید باید تا فردا ساخته شود');
    assert.equal(d.conversionSpecs.clicheColumns[0]?.clicheCode, '5512');
    assert.equal(d.conversionSpecs.clicheColumns[0]?.colorName, 'آبی');
    assert.equal(d.conversionSpecs.clicheColumns[1]?.clicheCode, '-');
    assert.equal(d.conversionSpecs.clicheColumns[1]?.colorName, '-');
    assert.equal(d.conversionSpecs.clicheColumns[2]?.clicheCode, '5514');
    assert.equal(d.conversionSpecs.clicheColumns[2]?.colorName, 'مشکی');
    assert.equal(d.conversionSpecs.dieCode, 'Q-904');
    assert.equal(d.conversionSpecs.dieType, 'تخت');
    assert.equal(d.conversionSpecs.secondLathColumns[0]?.clicheCode, '6610');
    assert.equal(d.conversionSpecs.secondLathColumns[0]?.colorName, 'قرمز');
    assert.equal(d.conversionSpecs.secondLathColumns[1]?.clicheCode, '-');

    assert.equal(d.conversionSpecs.hasPrint, true);
    assert.equal(d.conversionSpecs.glueOrStaple, 'منگنه');
    assert.equal(d.conversionSpecs.hasMohammadLogo, true);
    assert.equal(d.conversionSpecs.hasStandardMark, false);
    assert.equal(d.conversionSpecs.hasHandle, true);
    assert.equal(d.conversionSpecs.hasPunch, false);

    assert.equal(d.packagingAndFooter.unitsPerPack, '15');
    assert.equal(d.packagingAndFooter.hasPalletizing, false);
    assert.equal(d.packagingAndFooter.notes, 'ارسال با تسمه بسته بندی');
    assert.equal(d.packagingAndFooter.preparedBySignature, 'خانم محمدی');
    assert.equal(d.packagingAndFooter.approvedBySignature, 'آقای رضایی');
    assert.equal(d.packagingAndFooter.totalAreaM2, '4,910');
    assert.equal(d.packagingAndFooter.totalGsm, '652');
  });

  it('returns clear error when دستور تولید ورق sheet is missing and handles Jalali dates', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['test', '123']]);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);

    const res = extractProductionOrderFromExcelBuffer(bytes);
    assert.equal(res.ok, false);
    assert.equal(parseProductionOrderFromExcelBuffer(bytes), null);

    const normalized = normalizeExtractedProductionOrder({ headerSpecs: { customerName: 'آزمایشی' } });
    assert.equal(normalized.headerSpecs.customerName, 'آزمایشی');
    assert.equal(normalized.sheetSpecs.layersTable.length, 5);

    assert.equal(isValidJalaliDateString('۱۴۰۵/۰۹/۲۵'), true);
    assert.equal(isValidJalaliDateString('1405/12/29'), true);
    assert.equal(isValidJalaliDateString('1405/12/30'), false);
    assert.equal(formatJalaliDateFa(1405, 9, 25), '۱۴۰۵/۰۹/۲۵');
  });

  it('exposes exact 18 production machines in 4 groups, filters orders, and validates management submission', () => {
    assert.equal(MACHINE_GROUPS.length, 4);
    assert.equal(ALL_PRODUCTION_MACHINES.length, 18);
    assert.deepEqual([...ALL_PRODUCTION_MACHINES], [
      'ورق سازی',
      'برش',
      'اَره',
      'چاک لنگ',
      'فلکسو 4 رنگ',
      'فلکسو 5 رنگ',
      'روتاری 4 رنگ',
      'روتاری 5 رنگ',
      'لمینت 1',
      'لمینت 2',
      'دایکات فکی',
      'دایکات پینگ پونگی',
      'چسب 1',
      'چسب 2',
      'چسب نیمه اتوماتیک',
      'منگنه 1',
      'منگنه 2',
      'بسته بندی',
    ]);

    const orders = [
      {
        id: 'o1',
        pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      },
      {
        id: 'o2',
        pdfData: {
          ...SAMPLE_PRODUCTION_ORDER_DATA,
          headerSpecs: {
            ...SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs,
            proformaNumber: '4580',
            productCode: '309011',
            customerName: 'صنایع غذایی پارس',
            cartonName: 'کارتن صادراتی خرما',
          },
        },
      },
    ];

    assert.equal(filterOrdersForManagement(orders, '').length, 2);
    assert.equal(filterOrdersForManagement(orders, '۴۵۸۰')[0]?.id, 'o2');
    assert.equal(filterOrdersForManagement(orders, '2018011')[0]?.id, 'o1');
    assert.equal(filterOrdersForManagement(orders, 'پارس')[0]?.id, 'o2');
    assert.equal(filterOrdersForManagement(orders, 'گلستان')[0]?.id, 'o1');

    assert.equal(validatePlanningManagementSubmission('', '', []).length, 3);
    assert.equal(validatePlanningManagementSubmission('o1', '', []).length, 2);
    assert.equal(validatePlanningManagementSubmission('o1', 'ورق سازی', []).length, 1);
    assert.equal(validatePlanningManagementSubmission('o1', '', ['ورق سازی']).length, 1);
    assert.equal(validatePlanningManagementSubmission('', 'کارتن سازی', ['ورق سازی']).length, 1);
    assert.deepEqual(
      validatePlanningManagementSubmission('o1', 'کارتن سازی', ['ورق سازی', 'فلکسو 4 رنگ']),
      []
    );
  });

  it('routes management records by stage to ورق سازی, کارتن سازی, and ارسال and splits unit machines accurately', () => {
    const records = [
      { id: 'm1', stage: 'ورق سازی' as const },
      { id: 'm2', stage: 'کارتن سازی' as const },
      { id: 'm3', stage: 'ارسال' as const },
      { id: 'm4', stage: 'ورق سازی' as const },
      { id: 'm5', stage: 'پایان' as const },
    ];

    assert.deepEqual(
      getRecordsForUnitStage(records, 'ورق سازی').map((r) => r.id),
      ['m1', 'm4']
    );
    assert.deepEqual(
      getRecordsForUnitStage(records, 'کارتن سازی').map((r) => r.id),
      ['m2']
    );
    assert.deepEqual(
      getRecordsForUnitStage(records, 'ارسال').map((r) => r.id),
      ['m3']
    );

    const selected = ['ورق سازی', 'برش', 'فلکسو 5 رنگ', 'دایکات فکی', 'چسب 1', 'بسته بندی'];
    assert.deepEqual(getMachinesForUnit(selected, 'sheet'), ['ورق سازی', 'برش']);
    assert.deepEqual(getMachinesForUnit(selected, 'carton'), [
      'فلکسو 5 رنگ',
      'دایکات فکی',
      'چسب 1',
      'بسته بندی',
    ]);
  });

  it('handles first-run admin setup, member RBAC permissions, token revocation, and permission helpers securely', () => {
    assert.equal(PERMISSION_OPTIONS.length, 14);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kartonyar-auth-test-'));
    try {
      const store = new AuthStore(tmpDir);
      assert.equal(store.needsAdminSetup(), true);

      // Claim initial admin
      const claimed = store.claimInitialAdmin({
        username: 'sysadmin',
        password: 'StrongPassword123',
        fullName: 'مدیر کل',
      });
      assert.equal(claimed.ok, true);
      if (!claimed.ok) return;
      assert.equal(store.needsAdminSetup(), false);

      // Second claim must be locked (409)
      const secondClaim = store.claimInitialAdmin({
        username: 'attacker',
        password: 'Password123',
      });
      assert.equal(secondClaim.ok, false);
      if (!secondClaim.ok) assert.equal(secondClaim.status, 409);

      // Create restricted member with checkbox permissions
      const created = store.createMember({
        fullName: 'اپراتور ورق',
        username: 'sheet.user',
        password: 'SheetPass99',
        permissions: ['sheet_management', 'invalid_key'],
        isActive: true,
      });
      assert.equal(created.ok, true);
      if (!created.ok) return;
      assert.deepEqual(created.member.permissions, ['sheet_management']);
      assert.equal('passwordHash' in created.member, false);

      // Verify client permission helpers
      assert.equal(hasPagePermission(created.member, 'sheet_management'), true);
      assert.equal(hasPagePermission(created.member, 'member_management'), false);
      assert.equal(getDefaultPermittedPage(created.member), 'sheet_management');
      assert.equal(getDefaultPermittedPage(claimed.user), 'member_management');

      // Authenticate member & verify signed Bearer token + revocation
      const authRes = store.authenticate('sheet.user', 'SheetPass99');
      assert.equal(authRes.ok, true);
      if (!authRes.ok) return;
      const token = signSessionToken(authRes.user);
      const verified = verifySessionToken(token);
      assert.equal(verified?.sub, authRes.user.id);
      revokeSessionToken(token);
      assert.equal(verifySessionToken(token), null);

      // Non-admin cannot modify primary admin account
      const escalationAttempt = store.updateMember(
        claimed.user.id,
        { password: 'HackedPassword' },
        'member'
      );
      assert.equal(escalationAttempt.ok, false);
      if (!escalationAttempt.ok) assert.equal(escalationAttempt.status, 403);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('persists first-run admin setup and verifies PBKDF2 credentials cleanly in static-host local mode', async () => {
    const map = new Map<string, string>();
    const memoryStorage: StorageLike = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
    };

    assert.equal(needsLocalAdminSetup(memoryStorage), true);

    const setupRes = await claimLocalInitialAdmin(
      {
        fullName: 'مدیر اصلی کارتن محمد',
        username: 'AdminMain',
        password: 'MySecurePassword1',
      },
      memoryStorage
    );
    assert.equal(setupRes.ok, true);
    if (!setupRes.ok) return;
    assert.equal(setupRes.user.username, 'adminmain');
    assert.equal(setupRes.user.role, 'admin');
    assert.equal(needsLocalAdminSetup(memoryStorage), false);

    // Ensure raw password is never persisted in storage
    const storedRaw = map.get('kartonyar_local_auth_v1') ?? '';
    assert.equal(storedRaw.includes('MySecurePassword1'), false);
    assert.equal(storedRaw.includes('pbkdf2$120000$'), true);

    // Second setup attempt must be rejected
    const secondSetup = await claimLocalInitialAdmin(
      {
        fullName: 'متجاوز',
        username: 'otheradmin',
        password: 'AnotherPassword1',
      },
      memoryStorage
    );
    assert.equal(secondSetup.ok, false);

    // Subsequent login succeeds with saved credentials and fails with wrong password
    const goodLogin = await authenticateLocalUser('adminmain', 'MySecurePassword1', memoryStorage);
    assert.equal(goodLogin.ok, true);
    const badLogin = await authenticateLocalUser('adminmain', 'WrongPass', memoryStorage);
    assert.equal(badLogin.ok, false);

    // Create, update, and delete a regular member while protecting primary admin
    const memberRes = await createLocalMember(
      {
        fullName: 'کاربر ارسال',
        username: 'ship.op',
        password: 'ShipPassword1',
        permissions: ['shipping_management'],
        isActive: true,
      },
      memoryStorage
    );
    assert.equal(memberRes.ok, true);
    if (!memberRes.ok) return;
    assert.equal(listLocalMembers(memoryStorage).length, 2);

    const nonAdminEditAdmin = await updateLocalMember(
      setupRes.user.id,
      {
        fullName: 'hacked',
        username: 'adminmain',
        permissions: ['shipping_management'],
        isActive: false,
      },
      'member',
      memoryStorage
    );
    assert.equal(nonAdminEditAdmin.ok, false);

    const deleteAdmin = deleteLocalMember(setupRes.user.id, memberRes.member.id, memoryStorage);
    assert.equal(deleteAdmin.ok, false);

    const deleteMember = deleteLocalMember(memberRes.member.id, setupRes.user.id, memoryStorage);
    assert.equal(deleteMember.ok, true);
    assert.equal(listLocalMembers(memoryStorage).length, 1);
  });

  it('prioritizes planning dashboard orders accurately by width, commercial order date, customer required date, and total area', () => {
    assert.equal(parseFlexibleJalaliSortKey('1405,07,28'), 14050728);
    assert.equal(parseFlexibleJalaliSortKey('۱۴۰۵/۰۹/۰۵ - 14:20'), 14050905);
    assert.equal(parseFlexibleJalaliSortKey('ثبت نشده'), null);

    const makeOrder = (
      id: string,
      opts: {
        width: string;
        length?: string;
        sheets?: string;
        orderDate: string;
        requiredDate: string;
        totalArea: string;
      }
    ) => ({
      id,
      extractedAt: '۱۴۰۵/۰۹/۱۵ - ۱۰:۰۰',
      customerRequiredDate: opts.requiredDate,
      pdfData: {
        ...SAMPLE_PRODUCTION_ORDER_DATA,
        headerSpecs: {
          ...SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs,
          orderDate: opts.orderDate,
          formRequiredDate: 'ثبت نشده',
        },
        sheetSpecs: {
          ...SAMPLE_PRODUCTION_ORDER_DATA.sheetSpecs,
          sheetWidthCm: opts.width,
          sheetLengthCm: opts.length ?? '120',
          sheetCount: opts.sheets ?? '1000',
          layersTable: SAMPLE_PRODUCTION_ORDER_DATA.sheetSpecs.layersTable.map((l) => ({
            ...l,
            paperWidthCm: '-',
          })),
        },
        packagingAndFooter: {
          ...SAMPLE_PRODUCTION_ORDER_DATA.packagingAndFooter,
          totalAreaM2: opts.totalArea,
        },
      },
    });

    const orders = [
      makeOrder('A', {
        width: '95',
        orderDate: '1405,08,10',
        requiredDate: '۱۴۰۵/۰۹/۲۰',
        totalArea: '3,200',
      }),
      makeOrder('B', {
        width: '140',
        orderDate: '1405,07,25',
        requiredDate: '۱۴۰۵/۱۰/۰۱',
        totalArea: '1,800',
      }),
      makeOrder('C', {
        width: '115',
        length: '150',
        sheets: '4000',
        orderDate: '1405,08,01',
        requiredDate: '۱۴۰۵/۰۹/۱۲',
        totalArea: '-', // fallback calculated: 1.5 * 1.15 * 4000 = 6900 m2
      }),
    ];

    assert.equal(getOrderWidthCm(orders[1]), 140);
    assert.equal(getOrderTotalAreaM2(orders[2]), 6900);

    // 1. By width (default desc: widest first)
    assert.equal(getDefaultSortDirectionForPriority('width'), 'desc');
    assert.deepEqual(
      sortOrdersByPlanningPriority(orders, 'width').map((o) => o.id),
      ['B', 'C', 'A']
    );

    // 2. By commercial order date (default asc: oldest first)
    assert.equal(getDefaultSortDirectionForPriority('order_date'), 'asc');
    assert.deepEqual(
      sortOrdersByPlanningPriority(orders, 'order_date').map((o) => o.id),
      ['B', 'C', 'A']
    );

    // 3. By customer required date (default asc: earliest deadline first)
    assert.equal(getDefaultSortDirectionForPriority('customer_required_date'), 'asc');
    assert.deepEqual(
      sortOrdersByPlanningPriority(orders, 'customer_required_date').map((o) => o.id),
      ['C', 'A', 'B']
    );

    // 4. By total area (default desc: largest area first, including fallback calculation)
    assert.equal(getDefaultSortDirectionForPriority('total_area'), 'desc');
    assert.deepEqual(
      sortOrdersByPlanningPriority(orders, 'total_area').map((o) => o.id),
      ['C', 'A', 'B']
    );
  });

  it('enforces mandatory fields for sheet, carton, and shipping units and computes live workflow summary', () => {
    // Planning management cannot skip straight to پایان without shipping
    assert.equal(
      validatePlanningManagementSubmission('o1', 'پایان', ['ورق سازی']).length,
      1
    );

    // Sheet execution requires all fields
    const emptySheetErrors = validateSheetExecution({
      status: 'در حال ورق‌سازی',
      producedSheetCount: '',
      wasteSheetCount: '',
      operatorName: '',
      unitNotes: '',
    });
    assert.equal(emptySheetErrors.length, 4);

    assert.deepEqual(
      validateSheetExecution({
        status: 'تولید ورق تکمیل شد',
        producedSheetCount: '۴۲۰۰',
        wasteSheetCount: '۰',
        operatorName: 'شیفت صبح - رضایی',
        unitNotes: 'کیفیت ورق تایید شد',
      }),
      []
    );

    // Carton execution requires all fields + at least 1 station on save, ALL stations on advance
    const partialCarton = {
      status: 'در حال چاپ و تبدیل' as const,
      completedMachines: ['فلکسو 4 رنگ'],
      producedCartonCount: '4100',
      packedPalletCount: '8 پالت',
      supervisorName: 'مهندس کریمی',
      unitNotes: 'چاپ انجام شد',
    };
    const requiredStations = ['فلکسو 4 رنگ', 'دایکات فکی', 'بسته بندی'];
    assert.deepEqual(validateCartonExecution(partialCarton, requiredStations, false), []);
    assert.equal(validateCartonExecution(partialCarton, requiredStations, true).length, 1);
    assert.deepEqual(
      validateCartonExecution(
        { ...partialCarton, completedMachines: requiredStations },
        requiredStations,
        true
      ),
      []
    );

    // Shipping execution requires all 7 fields including valid Jalali dispatchDate
    const emptyShipErrors = validateShippingExecution({
      status: 'آماده بارگیری',
      driverName: '',
      vehiclePlate: '',
      waybillNumber: '',
      dispatchDate: '',
      shippedQty: '',
      unitNotes: '',
    });
    assert.equal(emptyShipErrors.length, 6);

    assert.deepEqual(
      validateShippingExecution({
        status: 'تحویل مشتری شد',
        driverName: 'حسین محمدی',
        vehiclePlate: '۱۲ ع ۳۴۵ ایران ۶۶',
        waybillNumber: 'WB-9041',
        dispatchDate: '۱۴۰۵/۰۹/۲۵',
        shippedQty: '۴۱۰۰',
        unitNotes: 'با رسید کامل تحویل انبار مشتری شد',
      }),
      []
    );

    // Live workflow summary for PlannedOrdersTable
    const mockOrder = {
      id: 'ord-1',
      sourceFileName: 'sample.xlsx',
      extractedAt: '۱۴۰۵/۰۹/۱۵',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۵',
      feasibility: 'can_produce' as const,
      subOption: 'در صف تولید',
      statusTone: 'green' as const,
      coordinationNotes: '',
      updatedAt: '۱۴۰۵/۰۹/۱۵',
    };
    assert.equal(getOrderWorkflowSummary('ord-1', [], {}).stepIndex, 0);

    const mgmtCarton = [
      {
        id: 'm-1',
        orderId: 'ord-1',
        orderSnapshot: mockOrder,
        stage: 'کارتن سازی' as const,
        selectedMachines: ['ورق سازی', 'فلکسو 4 رنگ', 'دایکات فکی'],
        updatedAt: '۱۴۰۵/۰۹/۱۵',
      },
    ];
    const summary = getOrderWorkflowSummary('ord-1', mgmtCarton, {
      'ord-1': {
        carton: {
          status: 'در حال چاپ و تبدیل',
          completedMachines: ['فلکسو 4 رنگ'],
          producedCartonCount: '1000',
          packedPalletCount: '2',
          supervisorName: 'علی',
          unitNotes: 'در حال اجرا',
          updatedAt: '۱۴۰۵/۰۹/۱۵',
        },
      },
    });
    assert.equal(summary.stepIndex, 2);
    assert.equal(summary.stageLabel, 'کارتن سازی');
    assert.equal(summary.unitStatus.includes('۱ از ۲ ایستگاه'), true);

    // Commercial pre-shipping approval mandatory checks & workflow step
    const incompleteApprovalErrors = validateCommercialApprovalExecution(
      {
        status: 'تایید نهایی و مجاز به ارسال',
        checkedQuantityAndQuality: true,
        checkedFinancialSettlement: false,
        checkedShippingDetails: false,
        approverName: '',
        approvalDate: '',
        approvalNotes: '',
      },
      'approve_to_shipping'
    );
    assert.equal(incompleteApprovalErrors.length, 5);

    assert.deepEqual(
      validateCommercialApprovalExecution(
        {
          status: 'تایید نهایی و مجاز به ارسال',
          checkedQuantityAndQuality: true,
          checkedFinancialSettlement: true,
          checkedShippingDetails: true,
          approverName: 'مهندس حسینی',
          approvalDate: '۱۴۰۵/۰۹/۲۴',
          approvalNotes: 'تسویه کامل انجام شد؛ مجاز به بارگیری و ارسال است.',
        },
        'approve_to_shipping'
      ),
      []
    );

    const approvalSummary = getOrderWorkflowSummary(
      'ord-1',
      [{ ...mgmtCarton[0], stage: 'تاییدیه بازرگانی' as const }],
      {}
    );
    assert.equal(approvalSummary.stepIndex, 3);
    assert.equal(approvalSummary.stageLabel, 'تاییدیه بازرگانی');
    assert.equal(approvalSummary.tone, 'teal');

    const shippingSummary = getOrderWorkflowSummary(
      'ord-1',
      [{ ...mgmtCarton[0], stage: 'ارسال' as const }],
      {}
    );
    assert.equal(shippingSummary.stepIndex, 4);
    assert.equal(shippingSummary.stageLabel, 'ارسال');
  });

  it('creates signed site backups, verifies SHA-256 checksums, blocks tampering/prototype pollution, and restores member profiles safely', async () => {
    assert.equal(formatBytesFa(0), '۰ بایت');
    assert.equal(formatBytesFa(2048).includes('کیلوبایت'), true);

    const sampleOrder = {
      id: 'ord-bak-1',
      sourceFileName: 'order-1.xlsx',
      extractedAt: '۱۴۰۵/۰۹/۱۸ - ۱۱:۰۰',
      pdfData: SAMPLE_PRODUCTION_ORDER_DATA,
      customerRequiredDate: '۱۴۰۵/۰۹/۲۸',
      feasibility: 'can_produce' as const,
      subOption: 'در صف تولید',
      statusTone: 'green' as const,
      coordinationNotes: '',
      updatedAt: '۱۴۰۵/۰۹/۱۸ - ۱۱:۰۰',
    };

    const sampleMgmt = {
      id: 'mgmt-bak-1',
      orderId: 'ord-bak-1',
      orderSnapshot: sampleOrder,
      stage: 'ورق سازی' as const,
      selectedMachines: ['ورق سازی', 'برش'],
      updatedAt: '۱۴۰۵/۰۹/۱۸ - ۱۱:۰۵',
    };

    const unsafeMember = {
      id: 'u-1',
      username: 'operator1',
      fullName: 'اپراتور تولید',
      role: 'member' as const,
      permissions: ['sheet_management' as const],
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      passwordHash: 'should-never-be-exported',
    };

    const payload = await createSiteBackupPayload({
      records: [sampleOrder],
      managementRecords: [sampleMgmt],
      unitExecutions: {
        'ord-bak-1': {
          sheet: {
            status: 'در حال ورق‌سازی',
            producedSheetCount: '1200',
            wasteSheetCount: '10',
            operatorName: 'احمدی',
            unitNotes: 'در حال اجرا',
            updatedAt: '۱۴۰۵/۰۹/۱۸',
          },
        },
      },
      completedOrders: [],
      members: [unsafeMember],
      darkMode: true,
      createdBy: { username: 'sysadmin', fullName: 'مدیر کل' },
      createdAtFa: '۱۴۰۵/۰۹/۱۸ - ۱۲:۰۰',
      note: 'پشتیبان پایان هفته',
    });

    assert.equal(payload.schema, BACKUP_SCHEMA);
    assert.equal(payload.version, BACKUP_VERSION);
    assert.equal(payload.counts.records, 1);
    assert.equal(payload.counts.managementRecords, 1);
    assert.equal(payload.counts.members, 1);
    assert.equal(payload.checksum.length >= 8, true);

    // Ensure passwordHash is strictly stripped from exported JSON
    const serialized = JSON.stringify(payload);
    assert.equal(serialized.includes('should-never-be-exported'), false);
    assert.equal(serialized.includes('passwordHash'), false);

    // Valid round-trip verifies checksum
    const validParsed = await parseAndValidateSiteBackupJson(serialized);
    assert.equal(validParsed.ok, true);
    if (!validParsed.ok) return;
    assert.equal(validParsed.checksumVerified, true);
    assert.equal(validParsed.payload.data.records[0]?.id, 'ord-bak-1');
    assert.equal(validParsed.payload.data.settings.darkMode, true);

    // Tampering with data must fail checksum verification
    const tampered = JSON.parse(serialized);
    tampered.data.settings.darkMode = false;
    const tamperedRes = await parseAndValidateSiteBackupJson(JSON.stringify(tampered));
    assert.equal(tamperedRes.ok, false);

    // Wrong schema must be rejected
    const wrongSchemaRes = await parseAndValidateSiteBackupJson(
      JSON.stringify({ schema: 'other-app', version: 1, data: {} })
    );
    assert.equal(wrongSchemaRes.ok, false);

    // Prototype pollution key in unitExecutions must be ignored
    const pollutedJson = JSON.stringify({
      ...payload,
      checksum: '',
      data: {
        ...payload.data,
        unitExecutions: JSON.parse('{"__proto__":{"polluted":true},"ord-bak-1":{}}'),
      },
    });
    const pollutedRes = await parseAndValidateSiteBackupJson(pollutedJson);
    assert.equal(pollutedRes.ok, true);
    if (pollutedRes.ok) {
      assert.equal(Object.prototype.hasOwnProperty.call(pollutedRes.payload.data.unitExecutions, '__proto__'), false);
    }

    // Server AuthStore.restoreMemberProfiles preserves password hashes & protects primary admin
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kartonyar-backup-test-'));
    try {
      const store = new AuthStore(tmpDir);
      const adminClaim = store.claimInitialAdmin({
        username: 'boss',
        password: 'BossPassword123',
        fullName: 'مدیر اصلی',
      });
      assert.equal(adminClaim.ok, true);
      if (!adminClaim.ok) return;

      const memberCreated = store.createMember({
        username: 'planner1',
        password: 'PlannerPassword1',
        fullName: 'برنامه‌ریز اول',
        permissions: ['planning_dashboard'],
        isActive: true,
      });
      assert.equal(memberCreated.ok, true);
      if (!memberCreated.ok) return;

      const restoreRes = store.restoreMemberProfiles(
        [
          {
            username: 'boss',
            fullName: 'تلاش تغییر مدیر',
            permissions: ['sheet_management'],
            isActive: false,
          },
          {
            username: 'planner1',
            fullName: 'برنامه‌ریز ارشد',
            permissions: ['planning_dashboard', 'planning_management', 'system_backup'],
            isActive: true,
          },
          {
            username: 'ghost_user',
            fullName: 'کاربر حذف‌شده',
            permissions: ['sheet_management'],
            isActive: true,
          },
        ],
        'member'
      );

      assert.equal(restoreRes.ok, true);
      if (!restoreRes.ok) return;
      assert.equal(restoreRes.updatedCount, 1);
      assert.deepEqual(restoreRes.unmatchedUsernames, ['ghost_user']);

      // Password must still work after profile restore
      const plannerLogin = store.authenticate('planner1', 'PlannerPassword1');
      assert.equal(plannerLogin.ok, true);
      if (plannerLogin.ok) {
        assert.equal(plannerLogin.user.fullName, 'برنامه‌ریز ارشد');
        assert.equal(plannerLogin.user.permissions.includes('system_backup'), true);
      }

      // Primary admin was untouched by non-admin actor and still has admin permissions
      const bossLogin = store.authenticate('boss', 'BossPassword123');
      assert.equal(bossLogin.ok, true);
      if (bossLogin.ok) {
        assert.equal(bossLogin.user.fullName, 'مدیر اصلی');
        assert.equal(bossLogin.user.isActive, true);
        assert.equal(bossLogin.user.permissions.includes('system_backup'), true);
        assert.equal(bossLogin.user.permissions.includes('member_management'), true);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // Local static-host restoreLocalMemberProfiles also preserves hashes & protects admin
    const localMap = new Map<string, string>();
    const memStorage: StorageLike = {
      getItem: (k) => localMap.get(k) ?? null,
      setItem: (k, v) => {
        localMap.set(k, v);
      },
    };
    const localAdmin = await claimLocalInitialAdmin(
      { fullName: 'مدیر محلی', username: 'localboss', password: 'LocalPassword1' },
      memStorage
    );
    assert.equal(localAdmin.ok, true);
    await createLocalMember(
      {
        fullName: 'کاربر محلی',
        username: 'localop',
        password: 'OpPassword123',
        permissions: ['sheet_management'],
        isActive: true,
      },
      memStorage
    );
    const localRestore = restoreLocalMemberProfiles(
      [
        {
          id: 'x',
          username: 'localop',
          fullName: 'اپراتور بروزرسانی‌شده',
          role: 'member',
          permissions: ['sheet_management', 'carton_management'],
          isActive: true,
          createdAt: '',
          updatedAt: '',
        },
      ],
      'admin',
      memStorage
    );
    assert.equal(localRestore.updatedCount, 1);
    const opAuth = await authenticateLocalUser('localop', 'OpPassword123', memStorage);
    assert.equal(opAuth.ok, true);
    if (opAuth.ok) {
      assert.equal(opAuth.user.fullName, 'اپراتور بروزرسانی‌شده');
      assert.deepEqual(opAuth.user.permissions, ['sheet_management', 'carton_management']);
    }
  });

  it('records, caps, filters, sorts, groups, validates, and backs up activity audit logs accurately', async () => {
    const adminActor = {
      id: 'u-admin',
      fullName: 'علی رضایی',
      username: 'admin',
      role: 'admin' as const,
    };
    const commercialActor = {
      id: 'u-com',
      fullName: 'سارا محمدی',
      username: 'sara.com',
      role: 'member' as const,
    };
    const shippingActor = {
      id: 'u-ship',
      fullName: 'بهرام کریمی',
      username: 'bahram.ship',
      role: 'member' as const,
    };

    const e1 = createActivityLogEntry({
      category: 'commercial',
      sectionLabel: 'بازرگانی / برنامه ریزی تولید',
      actionType: 'create',
      actionTitle: 'ثبت دستور تولید جدید',
      entityLabel: 'کد ۲۰۱۸۰۱۱',
      description: 'ثبت سفارش مشتری صنایع غذایی گلستان',
      actor: commercialActor,
      now: new Date('2026-12-01T08:00:00.000Z'),
    });
    const e2 = createActivityLogEntry({
      category: 'shipping',
      sectionLabel: 'ارسال / مدیریت ارسال',
      actionType: 'complete',
      actionTitle: 'تحویل نهایی بار و بایگانی سفارش',
      entityLabel: 'کد ۳۰۹۰۱۱',
      description: 'ارسال و تحویل کامل سفارش پارس با بارنامه WB-9041',
      actor: shippingActor,
      now: new Date('2026-12-01T10:30:00.000Z'),
    });
    const e3 = createActivityLogEntry({
      category: 'members',
      sectionLabel: 'مدیر سامانه / مدیریت اعضا',
      actionType: 'update',
      actionTitle: 'ویرایش اطلاعات و دسترسی عضو',
      entityLabel: 'sara.com',
      description: 'فعال‌سازی دسترسی تاییدیه سفارش برای کاربر سارا محمدی',
      actor: adminActor,
      now: new Date('2026-12-01T12:15:00.000Z'),
    });

    assert.equal(isValidActivityLogEntry(e1), true);
    assert.equal(isValidActivityLogEntry({ id: 'bad' }), false);

    // Prepend and enforce max entry cap
    let logs = prependActivityLog([], e1, 2);
    logs = prependActivityLog(logs, e2, 2);
    logs = prependActivityLog(logs, e3, 2);
    assert.equal(logs.length, 2);
    assert.equal(logs[0]?.id, e3.id);

    const allLogs = [e1, e2, e3];

    // Default sort: timestamp desc (newest first)
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs).map((item) => item.id),
      [e3.id, e2.id, e1.id]
    );

    // Sort by timestamp asc (oldest first)
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs, { sortBy: 'timestamp', sortDirection: 'asc' }).map(
        (item) => item.id
      ),
      [e1.id, e2.id, e3.id]
    );

    // Sort by category asc (commercial=1, shipping=6, members=7)
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs, { sortBy: 'category', sortDirection: 'asc' }).map(
        (item) => item.category
      ),
      ['commercial', 'shipping', 'members']
    );

    // Sort by actionType asc (create=1, update=2, complete=6)
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs, { sortBy: 'actionType', sortDirection: 'asc' }).map(
        (item) => item.actionType
      ),
      ['create', 'update', 'complete']
    );

    // Sort by actor asc (Persian alphabetical: بهرام، سارا، علی)
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs, { sortBy: 'actor', sortDirection: 'asc' }).map(
        (item) => item.actorUsername
      ),
      ['bahram.ship', 'sara.com', 'admin']
    );

    // Filter by category, actor, single actionType, multi-select actionTypes (combined), and normalized Persian/digit search
    assert.equal(filterAndSortActivityLogs(allLogs, { category: 'shipping' }).length, 1);
    assert.equal(filterAndSortActivityLogs(allLogs, { actorUsername: 'sara.com' }).length, 1);
    assert.equal(filterAndSortActivityLogs(allLogs, { actionType: 'update' }).length, 1);
    assert.deepEqual(
      filterAndSortActivityLogs(allLogs, { actionTypes: ['create', 'complete'] }).map(
        (item) => item.actionType
      ),
      ['complete', 'create']
    );
    assert.equal(filterAndSortActivityLogs(allLogs, { actionTypes: [] }).length, 3);
    assert.equal(filterAndSortActivityLogs(allLogs, { searchQuery: '2018011' })[0]?.id, e1.id);
    assert.equal(filterAndSortActivityLogs(allLogs, { searchQuery: 'گلسـ'.slice(0, 3) }).length, 1);

    // Grouping by category, action, and actor
    const byCat = groupActivityLogsByCategory(allLogs);
    assert.deepEqual(
      byCat.map((g) => g.key),
      ['commercial', 'shipping', 'members']
    );
    const byAction = groupActivityLogsByAction(allLogs);
    assert.deepEqual(
      byAction.map((g) => g.key),
      ['create', 'update', 'complete']
    );
    const byActor = groupActivityLogsByActor([e1, e2, e3, { ...e1, id: 'e4' }]);
    assert.equal(byActor[0]?.key, 'sara.com');
    assert.equal(byActor[0]?.items.length, 2);

    // Backup payload round-trip preserves activityLogs & verifies SHA-256 checksum
    const backupWithLogs = await createSiteBackupPayload({
      records: [],
      managementRecords: [],
      unitExecutions: {},
      completedOrders: [],
      members: [],
      activityLogs: allLogs,
      darkMode: false,
      createdBy: { username: 'admin', fullName: 'علی رضایی' },
      createdAtFa: '۱۴۰۵/۰۹/۱۹ - ۱۴:۰۰',
    });
    const parsed = await parseAndValidateSiteBackupJson(JSON.stringify(backupWithLogs));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.checksumVerified, true);
      assert.equal(parsed.payload.data.activityLogs?.length, 3);
      assert.equal(parsed.payload.data.activityLogs?.[0]?.actorUsername, 'sara.com');
    }
  });

  it('tracks unseen sidebar counts per user, clears badge when section is opened, and reappears only for new items', () => {
    const emptyKeys = {
      member_management: ['u1', 'u2'],
      system_backup: [],
      activity_logs: ['l1', 'l2', 'l3'],
      commercial_dashboard: ['ord1:queued'],
      commercial_teams: ['t1'],
      commercial_commissions: [],
      production_planning: ['ord1'],
      order_approval: ['m1:t1'],
      completed_orders: ['c1'],
      planning_dashboard: ['ord1'],
      planning_management: ['m1:ورق سازی'],
      sheet_management: ['m1:t1'],
      carton_management: [],
      shipping_management: [],
    };

    assert.equal(computeUnreadCount(['a', 'b'], []), 2);
    assert.equal(computeUnreadCount(['a', 'b'], ['a']), 1);
    assert.equal(computeUnreadCount(['a', 'b'], ['a', 'b']), 0);

    // Active page is always 0, while other unseen pages show exact unseen counts
    const initialUnread = computeAllUnreadCounts(emptyKeys, undefined, 'member_management');
    assert.equal(initialUnread.member_management, 0);
    assert.equal(initialUnread.system_backup, 0);
    assert.equal(initialUnread.activity_logs, 3);
    assert.equal(initialUnread.order_approval, 1);

    // Clicking activity_logs marks all 3 current logs as seen
    let store = markPageItemsAsSeen({}, 'user-1', 'activity_logs', emptyKeys.activity_logs);
    const afterVisit = computeAllUnreadCounts(emptyKeys, store['user-1'], 'member_management');
    assert.equal(afterVisit.activity_logs, 0);
    assert.equal(afterVisit.order_approval, 1);

    // Marking the same keys again preserves reference equality
    const sameStore = markPageItemsAsSeen(store, 'user-1', 'activity_logs', emptyKeys.activity_logs);
    assert.equal(sameStore, store);

    // When a new log arrives later, unread count becomes 1 only for the new item
    const updatedKeys = {
      ...emptyKeys,
      activity_logs: ['l4', ...emptyKeys.activity_logs],
    };
    const afterNewLog = computeAllUnreadCounts(updatedKeys, store['user-1'], 'member_management');
    assert.equal(afterNewLog.activity_logs, 1);

    // Another user still sees all 4 logs as unseen until they open it
    const otherUserUnread = computeAllUnreadCounts(updatedKeys, store['user-2'], 'member_management');
    assert.equal(otherUserUnread.activity_logs, 4);

    // Persistence round-trip
    const mem = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v);
      },
    };
    saveSeenSidebarItems(store, storage);
    const loaded = loadSeenSidebarItems(storage);
    assert.deepEqual(loaded['user-1']?.activity_logs, ['l1', 'l2', 'l3']);
  });

  it('calculates flat/tiered/progressive commissions, validates teams, computes team/member analytics, and backs up commercial management state', async () => {
    const defaultRule = createDefaultCommissionRule();
    assert.deepEqual(validateCommissionRule(defaultRule), []);

    // Flat percent on amount
    const flatRes = calculateCommissionForValue(200_000_000, {
      ...defaultRule,
      calculationBase: 'amount',
      mode: 'flat',
      flatRate: 3,
    });
    assert.equal(flatRes.commission, 6_000_000);
    assert.equal(flatRes.appliedRate, 3);

    // Tiered whole bracket on amount (1,000,000,000 >= 500,000,000 -> 2.5%)
    const wholeRes = calculateCommissionForValue(1_000_000_000, {
      ...defaultRule,
      mode: 'tiered',
      bracketMode: 'whole',
    });
    assert.equal(wholeRes.commission, 25_000_000);
    assert.equal(wholeRes.appliedRate, 2.5);

    // Tiered progressive bracket on amount:
    // 0..500M @ 1.5% = 7.5M, 500M..1,000M @ 2.5% = 12.5M -> total 20M
    const progRes = calculateCommissionForValue(1_000_000_000, {
      ...defaultRule,
      mode: 'tiered',
      bracketMode: 'progressive',
    });
    assert.equal(progRes.commission, 20_000_000);
    assert.equal(progRes.appliedRate, 2.5);

    // Area-based flat calculation
    const areaRes = calculateCommissionForValue(3000, {
      ...defaultRule,
      calculationBase: 'area_m2',
      mode: 'flat',
      flatRate: 500,
    });
    assert.equal(areaRes.commission, 1_500_000);

    // Team share normalization & validation
    const normalized = normalizeSharesEqually([
      { id: 'm1', fullName: 'سرپرست الف', role: 'lead', sharePercent: 0 },
      { id: 'm2', fullName: 'کارشناس ب', role: 'member', sharePercent: 0 },
      { id: 'm3', fullName: 'کارشناس پ', role: 'member', sharePercent: 0 },
    ]);
    const shareSum = normalized.reduce((acc, m) => acc + m.sharePercent, 0);
    assert.equal(Math.abs(shareSum - 100) <= 0.1, true);

    assert.equal(validateCommercialTeam({ name: '', members: [] }).length, 2);
    assert.equal(
      validateCommercialTeam({
        name: 'تیم فروش الف',
        members: [
          { id: 'm1', fullName: 'علی', role: 'lead', sharePercent: 40 },
          { id: 'm2', fullName: 'سارا', role: 'member', sharePercent: 40 },
        ],
      }).length,
      1
    );

    const team = {
      id: 'team-1',
      name: 'تیم صادرات',
      description: 'مشتریان صنعتی',
      isActive: true,
      members: [
        { id: 'm1', fullName: 'علی رضایی', username: 'ali', role: 'lead' as const, sharePercent: 60 },
        { id: 'm2', fullName: 'سارا احمدی', username: 'sara', role: 'member' as const, sharePercent: 40 },
      ],
      createdAt: '۱۴۰۵/۰۹/۰۱',
      updatedAt: '۱۴۰۵/۰۹/۰۱',
    };
    assert.deepEqual(validateCommercialTeam(team), []);

    const orderRecord = {
      id: 'ord-c1',
      sourceFileName: 'order.xlsx',
      extractedAt: '۱۴۰۵/۰۹/۰۱',
      pdfData: {
        ...SAMPLE_PRODUCTION_ORDER_DATA,
        headerSpecs: {
          ...SAMPLE_PRODUCTION_ORDER_DATA.headerSpecs,
          orderDate: '1405/09/02',
        },
      },
      customerRequiredDate: '۱۴۰۵/۰۹/۱۵',
      feasibility: 'can_produce' as const,
      subOption: 'در صف تولید',
      statusTone: 'green' as const,
      coordinationNotes: '',
      updatedAt: '۱۴۰۵/۰۹/۰۲',
    };

    const completedOrder = {
      id: 'done-1',
      completedAt: '۱۴۰۵/۰۹/۱۰',
      order: orderRecord,
      managementRecord: {
        id: 'mgmt-c1',
        orderId: 'ord-c1',
        orderSnapshot: orderRecord,
        stage: 'پایان' as const,
        selectedMachines: ['ورق سازی'],
        updatedAt: '۱۴۰۵/۰۹/۱۰',
      },
      unitExecution: {},
    };

    const metaMap = {
      'ord-c1': {
        orderId: 'ord-c1',
        teamId: 'team-1',
        repMemberId: 'm2',
        repName: 'سارا احمدی',
        orderAmountToman: 1_000_000_000,
        notes: 'تایید مدیر',
        updatedAt: '۱۴۰۵/۰۹/۱۰',
      },
    };

    const customRule = {
      ...defaultRule,
      calculationBase: 'amount' as const,
      mode: 'flat' as const,
      flatRate: 2,
      eligibleOrders: 'completed_only' as const,
      splitStrategy: 'team_custom_shares' as const,
      teamLeadBonusPercent: 10,
    };

    const unified = buildUnifiedCommercialOrders({
      records: [],
      managementRecords: [],
      completedOrders: [completedOrder],
      teams: [team],
      metaMap,
      rule: customRule,
    });
    assert.equal(unified.length, 1);
    assert.equal(unified[0]?.isEligible, true);

    const analytics = computeCommercialAnalytics({
      unifiedOrders: unified,
      teams: [team],
      rule: customRule,
      monthFilter: '1405-09',
    });
    // Base team commission: 2% of 1B = 20,000,000; lead bonus: 10% of 20M = 2,000,000; total = 22,000,000
    assert.equal(analytics.totalCommissionToman, 22_000_000);
    assert.equal(analytics.teamSummaries[0]?.leadBonusToman, 2_000_000);
    const ali = analytics.memberLeaderboard.find((m) => m.fullName === 'علی رضایی');
    const sara = analytics.memberLeaderboard.find((m) => m.fullName === 'سارا احمدی');
    assert.equal(ali?.totalCommissionToman, 14_000_000); // 12M base + 2M lead bonus
    assert.equal(sara?.totalCommissionToman, 8_000_000); // 8M base

    // Month filter excluding order gives zero
    const otherMonthAnalytics = computeCommercialAnalytics({
      unifiedOrders: unified,
      teams: [team],
      rule: customRule,
      monthFilter: '1405-08',
    });
    assert.equal(otherMonthAnalytics.totalCommissionToman, 0);

    // Backup round-trip with commercialTeams, commissionRule, and orderCommercialMeta
    const backup = await createSiteBackupPayload({
      records: [],
      managementRecords: [],
      unitExecutions: {},
      completedOrders: [completedOrder],
      members: [],
      commercialTeams: [team],
      commissionRule: customRule,
      orderCommercialMeta: metaMap,
      darkMode: false,
      createdBy: { username: 'admin', fullName: 'مدیر کل' },
      createdAtFa: '۱۴۰۵/۰۹/۲۰',
    });
    const parsed = await parseAndValidateSiteBackupJson(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.checksumVerified, true);
      assert.equal(parsed.payload.data.commercialTeams?.length, 1);
      assert.equal(parsed.payload.data.commissionRule?.flatRate, 2);
      assert.equal(parsed.payload.data.orderCommercialMeta?.['ord-c1']?.orderAmountToman, 1_000_000_000);
    }

    // Multi-team member consolidation (matched by userId/username and normalized fullName)
    const teamB = {
      id: 'team-2',
      name: 'تیم داخلی',
      description: 'فروش داخلی',
      isActive: true,
      members: [
        { id: 'm1b', fullName: 'علی رضایی', username: 'ali', role: 'member' as const, sharePercent: 50 },
        { id: 'm3b', fullName: 'مهدي کريمي', role: 'lead' as const, sharePercent: 50 }, // Arabic ي/ك
      ],
      createdAt: '۱۴۰۵/۰۹/۰۱',
      updatedAt: '۱۴۰۵/۰۹/۰۱',
    };
    const teamC = {
      id: 'team-3',
      name: 'تیم عمده',
      description: 'مشتریان عمده',
      isActive: true,
      members: [
        { id: 'm3c', fullName: 'مهدی کریمی', role: 'member' as const, sharePercent: 100 }, // Persian ی/ک
      ],
      createdAt: '۱۴۰۵/۰۹/۰۱',
      updatedAt: '۱۴۰۵/۰۹/۰۱',
    };
    const order2 = { ...orderRecord, id: 'ord-c2' };
    const order3 = { ...orderRecord, id: 'ord-c3' };
    const multiUnified = buildUnifiedCommercialOrders({
      records: [],
      managementRecords: [],
      completedOrders: [
        completedOrder,
        {
          id: 'done-2',
          completedAt: '۱۴۰۵/۰۹/۱۱',
          order: order2,
          managementRecord: {
            id: 'mgmt-c2',
            orderId: 'ord-c2',
            orderSnapshot: order2,
            stage: 'پایان' as const,
            selectedMachines: ['ورق سازی'],
            updatedAt: '۱۴۰۵/۰۹/۱۱',
          },
          unitExecution: {},
        },
        {
          id: 'done-3',
          completedAt: '۱۴۰۵/۰۹/۱۲',
          order: order3,
          managementRecord: {
            id: 'mgmt-c3',
            orderId: 'ord-c3',
            orderSnapshot: order3,
            stage: 'پایان' as const,
            selectedMachines: ['ورق سازی'],
            updatedAt: '۱۴۰۵/۰۹/۱۲',
          },
          unitExecution: {},
        },
      ],
      teams: [team, teamB, teamC],
      metaMap: {
        ...metaMap,
        'ord-c2': {
          orderId: 'ord-c2',
          teamId: 'team-2',
          repMemberId: 'm1b',
          repName: 'علی رضایی',
          orderAmountToman: 500_000_000,
          updatedAt: '۱۴۰۵/۰۹/۱۱',
        },
        'ord-c3': {
          orderId: 'ord-c3',
          teamId: 'team-3',
          repMemberId: 'm3c',
          repName: 'مهدی کریمی',
          orderAmountToman: 200_000_000,
          updatedAt: '۱۴۰۵/۰۹/۱۲',
        },
      },
      rule: customRule,
    });

    const multiAnalytics = computeCommercialAnalytics({
      unifiedOrders: multiUnified,
      teams: [team, teamB, teamC],
      rule: customRule,
    });

    // Unique persons: علی رضایی (team-1 + team-2), سارا احمدی (team-1), مهدی کریمی (team-2 + team-3) => 3 rows
    assert.equal(multiAnalytics.memberLeaderboard.length, 3);

    const consolidatedAli = multiAnalytics.memberLeaderboard.find((m) => m.username === 'ali');
    assert.equal(consolidatedAli?.teamCount, 2);
    assert.equal(consolidatedAli?.teamBreakdown.length, 2);
    // team-1: 12M base + 2M lead bonus = 14M; team-2: 2% of 500M = 10M * 50% = 5M => total 19M
    assert.equal(consolidatedAli?.baseCommissionToman, 17_000_000);
    assert.equal(consolidatedAli?.leadBonusToman, 2_000_000);
    assert.equal(consolidatedAli?.totalCommissionToman, 19_000_000);
    assert.equal(consolidatedAli?.directOrdersCount, 1);
    assert.equal(consolidatedAli?.directSalesToman, 500_000_000);

    const consolidatedMehdi = multiAnalytics.memberLeaderboard.find(
      (m) => m.fullName.includes('مهد')
    );
    assert.equal(consolidatedMehdi?.teamCount, 2);
    // team-2: 5M base + 1M lead bonus (10% of 10M) = 6M; team-3: 2% of 200M = 4M => total 10M
    assert.equal(consolidatedMehdi?.baseCommissionToman, 9_000_000);
    assert.equal(consolidatedMehdi?.leadBonusToman, 1_000_000);
    assert.equal(consolidatedMehdi?.totalCommissionToman, 10_000_000);

    // Date range filtering (inclusive, reversed-safe, single-sided, Persian digits)
    const sampleDated = [
      { orderDate: '1405/08/15', monthKey: '1405-08' },
      { orderDate: '1405/09/02', monthKey: '1405-09' },
      { orderDate: '1405/09/25', monthKey: '1405-09' },
    ];
    assert.equal(
      sampleDated.filter((o) =>
        matchesCommercialDateFilter(o, { dateFrom: '۱۴۰۵/۰۹/۰۱', dateTo: '۱۴۰۵/۰۹/۳۰' })
      ).length,
      2
    );
    assert.equal(
      sampleDated.filter((o) =>
        matchesCommercialDateFilter(o, { dateFrom: '1405/09/30', dateTo: '1405/09/01' })
      ).length,
      2
    );
    assert.equal(
      sampleDated.filter((o) =>
        matchesCommercialDateFilter(o, { dateFrom: '1405/09/10' })
      ).length,
      1
    );
    assert.equal(
      sampleDated.filter((o) =>
        matchesCommercialDateFilter(o, { dateTo: '1405/09/02' })
      ).length,
      2
    );
    assert.equal(
      formatCommercialPeriodLabel({ dateFrom: '1405/09/01', dateTo: '1405/09/30' }),
      'از ۱۴۰۵/۰۹/۰۱ تا ۱۴۰۵/۰۹/۳۰'
    );
    assert.equal(
      formatCommercialPeriodLabel({ dateFrom: '1405/09/01' }),
      'از ۱۴۰۵/۰۹/۰۱ به بعد'
    );
    assert.equal(
      formatCommercialPeriodLabel({ dateTo: '1405/09/30' }),
      'تا ۱۴۰۵/۰۹/۳۰'
    );
  });

  it('produces safe Firestore document IDs matching security rules and strips undefined fields recursively', () => {
    assert.equal(emailToMemberDocId('  MmdGptt@Gmail.Com  '), 'mmdgptt_gmail_com');
    assert.equal(emailToMemberDocId(BOOTSTRAP_ADMIN_EMAIL), 'mmdgptt_gmail_com');
    assert.equal(emailToMemberDocId('ali.rezaei+sales@company-ir.com'), 'ali_rezaei_sales_company_ir_com');
    assert.equal(isValidEmailAddress('user@example.com'), true);
    assert.equal(isValidEmailAddress('not-an-email'), false);

    assert.equal(isFirebaseDocIdSafe('plan-1734650000000'), true);
    assert.equal(isFirebaseDocIdSafe('bad/id?x=1'), false);
    assert.equal(isFirebaseDocIdSafe(''), false);
    assert.equal(isFirebaseDocIdSafe(sanitizeDocId('سفارش/۱۲۳ test')), true);

    const cleaned = stripUndefinedForFirestore({
      orderId: 'ord-1',
      teamId: 'team-1',
      repMemberId: undefined,
      notes: undefined,
      nested: { a: 1, b: undefined, arr: [1, undefined, { x: 'ok', y: undefined }] },
      nullable: null,
    });
    assert.deepEqual(cleaned, {
      orderId: 'ord-1',
      teamId: 'team-1',
      nested: { a: 1, arr: [1, { x: 'ok' }] },
      nullable: null,
    });
    assert.equal('repMemberId' in cleaned, false);
    assert.equal('notes' in cleaned, false);
  });
});
