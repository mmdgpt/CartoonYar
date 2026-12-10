import * as XLSX from 'xlsx';
import type {
  ClicheColorColumn,
  DualOptionState,
  PdfProductionOrderData,
  ProductionOrderLayerRow,
} from '../types/productionPlanning.ts';
import { normalizeDigits } from './planningLogic.ts';
import {
  PRODUCTION_ORDER_LAYER_SLOTS,
  SAMPLE_PRODUCTION_ORDER_DATA,
  normalizeExtractedProductionOrder,
  normalizePersianText,
} from './pdfExtractor.ts';

export const PRODUCTION_SHEET_NAME = 'دستور تولید ورق';
export const PRICING_BACKUP_SHEET_NAME = 'فرم قیمت کارتن معمولی';

export type ExcelExtractionResult =
  | {
      ok: true;
      data: PdfProductionOrderData;
      sheetName: string;
      usedPricingBackup: boolean;
    }
  | {
      ok: false;
      error: string;
    };

const EXCEL_ERROR_TOKENS = new Set([
  '#REF!',
  '#DIV/0!',
  '#VALUE!',
  '#NAME?',
  '#N/A',
  '#NUM!',
  '#NULL!',
  '#ERROR!',
  '#CALC!',
  '#SPILL!',
  '#GETTING_DATA',
]);

function normalizeSheetTitle(name: string): string {
  return normalizeDigits(normalizePersianText(name)).replace(/\s+/g, ' ').trim();
}

function findSheetByName(
  workbook: XLSX.WorkBook,
  targetName: string
): { name: string; sheet: XLSX.WorkSheet } | null {
  const targetNorm = normalizeSheetTitle(targetName);
  const targetCompact = targetNorm.replace(/\s+/g, '');

  for (const sheetName of workbook.SheetNames) {
    const norm = normalizeSheetTitle(sheetName);
    if (norm === targetNorm) {
      const ws = workbook.Sheets[sheetName];
      if (ws) return { name: sheetName, sheet: ws };
    }
  }

  for (const sheetName of workbook.SheetNames) {
    const compact = normalizeSheetTitle(sheetName).replace(/\s+/g, '');
    if (compact === targetCompact || compact.includes(targetCompact)) {
      const ws = workbook.Sheets[sheetName];
      if (ws) return { name: sheetName, sheet: ws };
    }
  }

  return null;
}

function isExcelErrorString(text: string): boolean {
  const upper = text.trim().toUpperCase();
  if (!upper.startsWith('#')) return false;
  if (EXCEL_ERROR_TOKENS.has(upper)) return true;
  return /^#(REF|DIV\/0|VALUE|NAME|N\/A|NUM|NULL|ERROR|CALC|SPILL)[!?]?$/i.test(upper);
}

function isNumericZeroString(text: string): boolean {
  const ascii = normalizeDigits(text).trim().replace(/,/g, '');
  if (!ascii) return false;
  return /^[-+]?0+(?:\.0+)?$/.test(ascii);
}

function resolveCellObject(ws: XLSX.WorkSheet, address: string): XLSX.CellObject | undefined {
  const direct = ws[address] as XLSX.CellObject | undefined;
  if (direct && (direct.v !== undefined || direct.w !== undefined || direct.t === 'e')) {
    return direct;
  }

  const merges = ws['!merges'];
  if (!Array.isArray(merges) || merges.length === 0) return direct;

  const target = XLSX.utils.decode_cell(address);
  for (const m of merges) {
    if (
      target.r >= m.s.r &&
      target.r <= m.e.r &&
      target.c >= m.s.c &&
      target.c <= m.e.c
    ) {
      const topLeftAddr = XLSX.utils.encode_cell(m.s);
      const topLeftCell = ws[topLeftAddr] as XLSX.CellObject | undefined;
      if (topLeftCell) return topLeftCell;
    }
  }

  return direct;
}

function formatCellClean(
  ws: XLSX.WorkSheet,
  address: string,
  options: { zeroAsEmpty?: boolean } = {}
): string {
  const cell = resolveCellObject(ws, address);
  if (!cell) return '';
  if (cell.t === 'e') return '';

  let rawText = '';
  try {
    rawText = XLSX.utils.format_cell(cell);
  } catch {
    rawText = cell.w ?? (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');
  }

  if (!rawText && cell.v !== undefined && cell.v !== null) {
    rawText = String(cell.v);
  }

  const normalized = normalizePersianText(rawText).trim();
  if (!normalized) return '';
  if (isExcelErrorString(normalized)) return '';
  if (normalized === '-' || normalized === '—' || normalized === '–') return '';
  if (options.zeroAsEmpty && isNumericZeroString(normalized)) return '';

  return normalized;
}

function readCellOrDash(
  ws: XLSX.WorkSheet,
  address: string,
  options: { zeroAsEmpty?: boolean } = {}
): string {
  const val = formatCellClean(ws, address, options);
  return val || '-';
}

function isStarActive(ws: XLSX.WorkSheet, address: string): boolean {
  const cell = resolveCellObject(ws, address);
  if (!cell || cell.t === 'e') return false;
  let rawText = '';
  try {
    rawText = XLSX.utils.format_cell(cell);
  } catch {
    rawText = cell.w ?? (cell.v !== undefined && cell.v !== null ? String(cell.v) : '');
  }
  const clean = normalizePersianText(rawText).trim();
  if (!clean || clean === '-' || clean === '—' || isExcelErrorString(clean)) return false;
  return (
    clean.includes('*') ||
    clean.includes('✓') ||
    clean.includes('✔') ||
    clean.includes('★') ||
    clean.includes('☑')
  );
}

function resolveDualState(
  ws: XLSX.WorkSheet,
  firstAddr: string,
  secondAddr: string
): DualOptionState {
  const firstActive = isStarActive(ws, firstAddr);
  const secondActive = isStarActive(ws, secondAddr);
  if (firstActive && !secondActive) return 'first';
  if (secondActive && !firstActive) return 'second';
  if (firstActive && secondActive) return 'first';
  return 'none';
}

export function extractProductionOrderFromExcelBuffer(
  buffer: ArrayBuffer | Uint8Array
): ExcelExtractionResult {
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellNF: true, cellText: true });
  } catch {
    return {
      ok: false,
      error: 'فایل اکسل انتخاب‌شده معتبر نیست یا قابل خواندن نبود.',
    };
  }

  const productionSheetEntry = findSheetByName(workbook, PRODUCTION_SHEET_NAME);
  if (!productionSheetEntry) {
    return {
      ok: false,
      error: `شیت «${PRODUCTION_SHEET_NAME}» در فایل اکسل یافت نشد. لطفاً فایل استاندارد دستور تولید را آپلود کنید.`,
    };
  }

  const ws = productionSheetEntry.sheet;
  const pricingSheetEntry = findSheetByName(workbook, PRICING_BACKUP_SHEET_NAME);
  const pricingWs = pricingSheetEntry?.sheet;

  // 1) سربرگ و مشخصات پیش‌فاکتور (واحد ارسال)
  const orderDate = readCellOrDash(ws, 'M2');
  const productCode = readCellOrDash(ws, 'I3');
  const proformaType = readCellOrDash(ws, 'O3');
  const customerName = readCellOrDash(ws, 'D4');
  const cartonName = readCellOrDash(ws, 'I4');
  const proformaNumber = readCellOrDash(ws, 'O4');
  const requestedQty = readCellOrDash(ws, 'E5');
  const formRequiredDate = readCellOrDash(ws, 'I5');
  const shippingCost = readCellOrDash(ws, 'N5');
  const shippingAddress = readCellOrDash(ws, 'E6');
  const contactPhone = readCellOrDash(ws, 'N6');

  // 2) اطلاعات مورد نیاز خط ورق
  const sheetComposition = readCellOrDash(ws, 'D9');
  const cartonTypeSummary = readCellOrDash(ws, 'G9');
  const layerCount = readCellOrDash(ws, 'O9');

  const externalLengthCm = readCellOrDash(ws, 'N11');
  const externalWidthCm = readCellOrDash(ws, 'L11');
  const externalHeightCm = readCellOrDash(ws, 'J11');
  const externalSheetCm = readCellOrDash(ws, 'H11');

  const dieCutLengthCm = readCellOrDash(ws, 'N14');
  const dieCutWidthCm = readCellOrDash(ws, 'L14');

  const sheetCount = readCellOrDash(ws, 'E16');
  const sheetLengthCm = readCellOrDash(ws, 'N17');
  const sheetWidthCm = readCellOrDash(ws, 'L17');

  const topFlapCm = readCellOrDash(ws, 'E19');
  const bottomFlapCm = readCellOrDash(ws, 'I19');
  const fluteType = readCellOrDash(ws, 'M19');

  const layerCellMap: ReadonlyArray<{
    slotLabel: (typeof PRODUCTION_ORDER_LAYER_SLOTS)[number];
    col: string;
  }> = [
    { slotLabel: 'رویه', col: 'N' },
    { slotLabel: 'فلوت E/B', col: 'L' },
    { slotLabel: 'لایه میانی', col: 'J' },
    { slotLabel: 'فلوت C', col: 'H' },
    { slotLabel: 'زیره', col: 'F' },
  ];

  const layersTable: ProductionOrderLayerRow[] = layerCellMap.map(({ slotLabel, col }) => ({
    slotLabel,
    paperDescription: readCellOrDash(ws, `${col}21`, { zeroAsEmpty: true }),
    paperWidthCm: readCellOrDash(ws, `${col}22`, { zeroAsEmpty: true }),
  }));

  // 3) اطلاعات مورد نیاز واحد تبدیل
  const newClicheWarning = formatCellClean(ws, 'G24', { zeroAsEmpty: true });

  const clicheColLetters = ['D', 'F', 'H', 'J', 'L'] as const;
  const clicheColumns: ClicheColorColumn[] = clicheColLetters.map((col, idx) => ({
    columnNumber: idx + 1,
    clicheCode: readCellOrDash(ws, `${col}26`, { zeroAsEmpty: true }),
    colorName: readCellOrDash(ws, `${col}27`, { zeroAsEmpty: true }),
  }));

  const dieCode = readCellOrDash(ws, 'O26', { zeroAsEmpty: true });
  const dieType = readCellOrDash(ws, 'O27', { zeroAsEmpty: true });

  const secondLathColumns: ClicheColorColumn[] = clicheColLetters.map((col, idx) => ({
    columnNumber: idx + 1,
    clicheCode: readCellOrDash(ws, `${col}29`, { zeroAsEmpty: true }),
    colorName: readCellOrDash(ws, `${col}30`, { zeroAsEmpty: true }),
  }));

  const printState = resolveDualState(ws, 'D34', 'E34');
  const glueState = resolveDualState(ws, 'F34', 'G34');
  const mohammadLogoState = resolveDualState(ws, 'H34', 'I34');
  const standardMarkState = resolveDualState(ws, 'J34', 'K34');
  const handleState = resolveDualState(ws, 'L34', 'M34');
  const punchState = resolveDualState(ws, 'N34', 'O34');

  // 4) مشخصات بسته‌بندی، توضیحات و امضاها
  const unitsPerPack = readCellOrDash(ws, 'E39');
  const palletizingState = resolveDualState(ws, 'L39', 'N39');
  const notes = readCellOrDash(ws, 'D42', { zeroAsEmpty: true });
  const preparedBySignature = readCellOrDash(ws, 'G45', { zeroAsEmpty: true });
  const approvedBySignature = readCellOrDash(ws, 'M45', { zeroAsEmpty: true });

  let usedPricingBackup = false;
  let totalAreaM2 = formatCellClean(ws, 'O47', { zeroAsEmpty: true });
  if (!totalAreaM2 && pricingWs) {
    const backupArea = formatCellClean(pricingWs, 'E40', { zeroAsEmpty: true });
    if (backupArea) {
      totalAreaM2 = backupArea;
      usedPricingBackup = true;
    }
  }

  let totalGsm = formatCellClean(ws, 'P47', { zeroAsEmpty: true });
  if (!totalGsm && pricingWs) {
    const backupGsm = formatCellClean(pricingWs, 'M38', { zeroAsEmpty: true });
    if (backupGsm) {
      totalGsm = backupGsm;
      usedPricingBackup = true;
    }
  }

  const data = normalizeExtractedProductionOrder({
    headerSpecs: {
      orderDate,
      productCode,
      customerName,
      cartonName,
      proformaType,
      proformaNumber,
      requestedQty,
      formRequiredDate,
      shippingCost,
      shippingAddress,
      contactPhone,
    },
    sheetSpecs: {
      sheetComposition,
      cartonTypeSummary,
      layerCount,
      externalLengthCm,
      externalWidthCm,
      externalHeightCm,
      externalSheetCm,
      dieCutLengthCm,
      dieCutWidthCm,
      sheetCount,
      sheetLengthCm,
      sheetWidthCm,
      topFlapCm,
      bottomFlapCm,
      fluteType,
      layersTable,
    },
    conversionSpecs: {
      newClicheWarning,
      clicheColumns,
      secondLathColumns,
      dieCode,
      dieType,
      hasPrint: printState === 'first',
      glueOrStaple:
        glueState === 'second' ? 'منگنه' : glueState === 'first' ? 'لب چسب' : '-',
      hasMohammadLogo: mohammadLogoState === 'first',
      hasStandardMark: standardMarkState === 'first',
      hasHandle: handleState === 'first',
      hasPunch: punchState === 'first',
      operationStates: {
        print: printState,
        glueOrStaple: glueState,
        mohammadLogo: mohammadLogoState,
        standardMark: standardMarkState,
        handle: handleState,
        punch: punchState,
      },
    },
    packagingAndFooter: {
      unitsPerPack,
      hasPalletizing: palletizingState === 'first',
      palletizingState,
      notes,
      preparedBySignature,
      approvedBySignature,
      totalAreaM2: totalAreaM2 || '-',
      totalGsm: totalGsm || '-',
    },
  });

  return {
    ok: true,
    data,
    sheetName: productionSheetEntry.name,
    usedPricingBackup,
  };
}

export function parseProductionOrderFromExcelBuffer(
  buffer: ArrayBuffer | Uint8Array
): PdfProductionOrderData | null {
  const res = extractProductionOrderFromExcelBuffer(buffer);
  return res.ok ? res.data : null;
}

export function buildSampleProductionOrderWorkbookBytes(
  sample: PdfProductionOrderData = SAMPLE_PRODUCTION_ORDER_DATA,
  options: { putTotalsInBackupSheet?: boolean } = {}
): Uint8Array {
  const h = sample.headerSpecs;
  const s = sample.sheetSpecs;
  const c = sample.conversionSpecs;
  const p = sample.packagingAndFooter;

  const ws: XLSX.WorkSheet = {};
  const setCell = (addr: string, val: string) => {
    ws[addr] = { t: 's', v: val };
  };

  // سربرگ و مشخصات پیش‌فاکتور (واحد ارسال)
  setCell('M2', h.orderDate);
  setCell('I3', h.productCode);
  setCell('O3', h.proformaType);
  setCell('D4', h.customerName);
  setCell('I4', h.cartonName);
  setCell('O4', h.proformaNumber);
  setCell('E5', h.requestedQty);
  setCell('I5', h.formRequiredDate);
  setCell('N5', h.shippingCost);
  setCell('E6', h.shippingAddress);
  setCell('N6', h.contactPhone);

  // اطلاعات مورد نیاز خط ورق
  setCell('D9', s.sheetComposition);
  setCell('G9', s.cartonTypeSummary);
  setCell('O9', s.layerCount);
  setCell('N11', s.externalLengthCm);
  setCell('L11', s.externalWidthCm);
  setCell('J11', s.externalHeightCm);
  setCell('H11', s.externalSheetCm);
  setCell('N14', s.dieCutLengthCm);
  setCell('L14', s.dieCutWidthCm);
  setCell('E16', s.sheetCount);
  setCell('N17', s.sheetLengthCm);
  setCell('L17', s.sheetWidthCm);
  setCell('E19', s.topFlapCm);
  setCell('I19', s.bottomFlapCm);
  setCell('M19', s.fluteType);

  const layerCols = ['N', 'L', 'J', 'H', 'F'] as const;
  layerCols.forEach((col, idx) => {
    const layer = s.layersTable[idx];
    setCell(`${col}21`, layer?.paperDescription ?? '-');
    setCell(`${col}22`, layer?.paperWidthCm ?? '-');
  });

  // اطلاعات مورد نیاز واحد تبدیل
  if (c.newClicheWarning) {
    setCell('G24', c.newClicheWarning);
  }
  const clicheCols = ['D', 'F', 'H', 'J', 'L'] as const;
  clicheCols.forEach((col, idx) => {
    const colData = c.clicheColumns[idx];
    setCell(`${col}26`, colData?.clicheCode ?? '-');
    setCell(`${col}27`, colData?.colorName ?? '-');
    const secondData = c.secondLathColumns[idx];
    setCell(`${col}29`, secondData?.clicheCode ?? '-');
    setCell(`${col}30`, secondData?.colorName ?? '-');
  });

  setCell('O26', c.dieCode);
  setCell('O27', c.dieType);

  const ops = c.operationStates;
  const writeDual = (
    firstAddr: string,
    secondAddr: string,
    state: DualOptionState
  ) => {
    setCell(firstAddr, state === 'first' ? '*' : '-');
    setCell(secondAddr, state === 'second' ? '*' : '-');
  };

  writeDual('D34', 'E34', ops ? ops.print : c.hasPrint ? 'first' : 'second');
  writeDual(
    'F34',
    'G34',
    ops
      ? ops.glueOrStaple
      : c.glueOrStaple === '-'
        ? 'none'
        : c.glueOrStaple === 'منگنه'
          ? 'second'
          : 'first'
  );
  writeDual('H34', 'I34', ops ? ops.mohammadLogo : c.hasMohammadLogo ? 'first' : 'second');
  writeDual('J34', 'K34', ops ? ops.standardMark : c.hasStandardMark ? 'first' : 'second');
  writeDual('L34', 'M34', ops ? ops.handle : c.hasHandle ? 'first' : 'second');
  writeDual('N34', 'O34', ops ? ops.punch : c.hasPunch ? 'first' : 'second');

  // مشخصات بسته‌بندی، توضیحات و امضاها
  setCell('E39', p.unitsPerPack);
  writeDual(
    'L39',
    'N39',
    p.palletizingState ?? (p.hasPalletizing ? 'first' : 'second')
  );
  setCell('D42', p.notes);
  setCell('G45', p.preparedBySignature);
  setCell('M45', p.approvedBySignature);

  const pricingWs: XLSX.WorkSheet = {};
  if (!options.putTotalsInBackupSheet) {
    setCell('O47', p.totalAreaM2);
    setCell('P47', p.totalGsm);
  }
  pricingWs['E40'] = { t: 's', v: p.totalAreaM2 };
  pricingWs['M38'] = { t: 's', v: p.totalGsm };
  pricingWs['!ref'] = 'A1:P45';
  pricingWs['!views'] = [{ rightToLeft: true }];

  ws['!ref'] = 'A1:P48';
  ws['!views'] = [{ rightToLeft: true }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, PRODUCTION_SHEET_NAME);
  XLSX.utils.book_append_sheet(wb, pricingWs, PRICING_BACKUP_SHEET_NAME);

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(out);
}
