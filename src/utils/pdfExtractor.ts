import type {
  ClicheColorColumn,
  PdfProductionOrderData,
  ProductionOrderLayerRow,
} from '../types/productionPlanning.ts';
import { normalizeDigits } from './planningLogic.ts';

export const PRODUCTION_ORDER_LAYER_SLOTS = [
  'رویه',
  'فلوت E/B',
  'لایه میانی',
  'فلوت C',
  'زیره',
] as const;

export const SAMPLE_PRODUCTION_ORDER_FILE_NAME = 'دستور_تولید_1127_کشت_و_صنعت_گلستان.xlsx';

export const SAMPLE_PRODUCTION_ORDER_DATA: PdfProductionOrderData = {
  headerSpecs: {
    orderDate: '1405,07,28',
    productCode: '2018011',
    customerName: 'کشت و صنعت گلستان',
    cartonName: 'کارتن روغن 810 گرمی آریا با ترکیب کرافت.فلوت.کرافت',
    proformaType: 'رسمی',
    proformaNumber: '1127',
    requestedQty: '5600',
    formRequiredDate: 'ثبت نشده',
    shippingCost: 'هزینه حمل بر عهده فروشنده می باشد',
    shippingAddress: 'دزفول - کیلومتر 8 جاده شوشتر - کیلومتر 11 جاده شهرک حمزه',
    contactPhone: '9161416754',
  },
  sheetSpecs: {
    sheetComposition: 'C',
    cartonTypeSummary: 'کارتن معمولی/3لایه/یک تیکه/درب بسته/دو درب/با چاپ',
    layerCount: '3لایه',
    externalLengthCm: '30.50',
    externalWidthCm: '22.80',
    externalHeightCm: '29.00',
    externalSheetCm: '51.80',
    dieCutLengthCm: '-',
    dieCutWidthCm: '-',
    sheetCount: '2800',
    sheetLengthCm: '110.10',
    sheetWidthCm: '105.00',
    topFlapCm: '11.40',
    bottomFlapCm: '11.40',
    fluteType: 'C',
    layersTable: [
      {
        slotLabel: 'رویه',
        paperDescription: 'پی تست لاینر عرض110-125گرم',
        paperWidthCm: '110',
      },
      {
        slotLabel: 'فلوت E/B',
        paperDescription: '-',
        paperWidthCm: '-',
      },
      {
        slotLabel: 'لایه میانی',
        paperDescription: '-',
        paperWidthCm: '-',
      },
      {
        slotLabel: 'فلوت C',
        paperDescription: 'فلوت عرض 105-125گرم',
        paperWidthCm: '105',
      },
      {
        slotLabel: 'زیره',
        paperDescription: 'کرافت لاینر عرض 105',
        paperWidthCm: '105',
      },
    ],
  },
  conversionSpecs: {
    newClicheWarning: '',
    clicheColumns: [
      { columnNumber: 1, clicheCode: '4465', colorName: 'سورمه ای' },
      { columnNumber: 2, clicheCode: '-', colorName: '-' },
      { columnNumber: 3, clicheCode: '-', colorName: '-' },
      { columnNumber: 4, clicheCode: '-', colorName: '-' },
      { columnNumber: 5, clicheCode: '-', colorName: '-' },
    ],
    secondLathColumns: [
      { columnNumber: 1, clicheCode: '-', colorName: '-' },
      { columnNumber: 2, clicheCode: '-', colorName: '-' },
      { columnNumber: 3, clicheCode: '-', colorName: '-' },
      { columnNumber: 4, clicheCode: '-', colorName: '-' },
      { columnNumber: 5, clicheCode: '-', colorName: '-' },
    ],
    dieCode: '-',
    dieType: '-',
    hasPrint: true,
    glueOrStaple: 'لب چسب',
    hasMohammadLogo: false,
    hasStandardMark: true,
    hasHandle: false,
    hasPunch: false,
  },
  packagingAndFooter: {
    unitsPerPack: '20',
    hasPalletizing: true,
    notes: 'حتما با قالب 920 برش زده شود / کیفیت بسیار مهم / چاپ مانند نمونه تولید آخر باشد',
    preparedBySignature: 'آقای امیدیان فرد',
    approvedBySignature: 'آقای پیش بهار',
    totalAreaM2: '3,237',
    totalGsm: '444',
  },
};

function strVal(v: unknown, fallback = '-'): string {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'string') {
    const trimmed = v.trim();
    return trimmed.length > 0 ? trimmed : fallback;
  }
  return fallback;
}

function optionalStrVal(v: unknown): string {
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (trimmed === '-' || trimmed === '—' || trimmed === 'ندارد') return '';
    return trimmed;
  }
  return '';
}

function boolVal(v: unknown, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const lower = v.trim().toLowerCase();
    if (['true', 'yes', '1', 'دارد', 'بله', '✓', '☑', '*', '★', 'فعال'].includes(lower)) return true;
    if (['false', 'no', '0', 'ندارد', 'خیر', '☐', '-', '—'].includes(lower)) return false;
  }
  return fallback;
}

function normalizeClicheCols(rawCols: unknown): ClicheColorColumn[] {
  const arr = Array.isArray(rawCols) ? rawCols : [];
  return [1, 2, 3, 4, 5].map((columnNumber, idx) => {
    const col = (arr[idx] && typeof arr[idx] === 'object' ? arr[idx] : {}) as Record<string, unknown>;
    return {
      columnNumber,
      clicheCode: strVal(col.clicheCode, '-'),
      colorName: strVal(col.colorName, '-'),
    };
  });
}

export function normalizeExtractedProductionOrder(raw: unknown): PdfProductionOrderData {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const h = (src.headerSpecs && typeof src.headerSpecs === 'object'
    ? src.headerSpecs
    : {}) as Record<string, unknown>;
  const s = (src.sheetSpecs && typeof src.sheetSpecs === 'object'
    ? src.sheetSpecs
    : {}) as Record<string, unknown>;
  const conv = (src.conversionSpecs && typeof src.conversionSpecs === 'object'
    ? src.conversionSpecs
    : {}) as Record<string, unknown>;
  const p = (src.packagingAndFooter && typeof src.packagingAndFooter === 'object'
    ? src.packagingAndFooter
    : {}) as Record<string, unknown>;

  const rawLayers = Array.isArray(s.layersTable) ? s.layersTable : [];
  const layersTable: ProductionOrderLayerRow[] = PRODUCTION_ORDER_LAYER_SLOTS.map(
    (slotLabel, idx) => {
      const row = (rawLayers[idx] && typeof rawLayers[idx] === 'object'
        ? rawLayers[idx]
        : {}) as Record<string, unknown>;
      return {
        slotLabel: strVal(row.slotLabel, slotLabel),
        paperDescription: strVal(row.paperDescription, '-'),
        paperWidthCm: strVal(row.paperWidthCm, '-'),
      };
    }
  );

  const clicheColumns = normalizeClicheCols(conv.clicheColumns);
  const secondLathColumns = normalizeClicheCols(conv.secondLathColumns);

  const glueRaw = strVal(conv.glueOrStaple, 'لب چسب');
  const glueOrStaple: 'لب چسب' | 'منگنه' | '-' =
    glueRaw === '-'
      ? '-'
      : glueRaw.includes('منگنه')
        ? 'منگنه'
        : 'لب چسب';

  const hasPrint = boolVal(conv.hasPrint, false);
  const hasMohammadLogo = boolVal(conv.hasMohammadLogo, false);
  const hasStandardMark = boolVal(conv.hasStandardMark, false);
  const hasHandle = boolVal(conv.hasHandle, false);
  const hasPunch = boolVal(conv.hasPunch, false);
  const hasPalletizing = boolVal(p.hasPalletizing, false);

  const rawOpStates = (conv.operationStates && typeof conv.operationStates === 'object'
    ? conv.operationStates
    : null) as Record<string, unknown> | null;

  const parseDual = (v: unknown, boolFallback: boolean): 'first' | 'second' | 'none' => {
    if (v === 'first' || v === 'second' || v === 'none') return v;
    return boolFallback ? 'first' : 'second';
  };

  return {
    headerSpecs: {
      orderDate: strVal(h.orderDate, '-'),
      productCode: strVal(h.productCode, '-'),
      customerName: strVal(h.customerName, '-'),
      cartonName: strVal(h.cartonName, '-'),
      proformaType: strVal(h.proformaType, '-'),
      proformaNumber: strVal(h.proformaNumber, '-'),
      requestedQty: strVal(h.requestedQty, '-'),
      formRequiredDate: strVal(h.formRequiredDate, '-'),
      shippingCost: strVal(h.shippingCost, '-'),
      shippingAddress: strVal(h.shippingAddress, '-'),
      contactPhone: strVal(h.contactPhone, '-'),
    },
    sheetSpecs: {
      sheetComposition: strVal(s.sheetComposition, '-'),
      cartonTypeSummary: strVal(s.cartonTypeSummary, '-'),
      layerCount: strVal(s.layerCount, '-'),
      externalLengthCm: strVal(s.externalLengthCm, '-'),
      externalWidthCm: strVal(s.externalWidthCm, '-'),
      externalHeightCm: strVal(s.externalHeightCm, '-'),
      externalSheetCm: strVal(s.externalSheetCm, '-'),
      dieCutLengthCm: strVal(s.dieCutLengthCm, '-'),
      dieCutWidthCm: strVal(s.dieCutWidthCm, '-'),
      sheetCount: strVal(s.sheetCount, '-'),
      sheetLengthCm: strVal(s.sheetLengthCm, '-'),
      sheetWidthCm: strVal(s.sheetWidthCm, '-'),
      topFlapCm: strVal(s.topFlapCm, '-'),
      bottomFlapCm: strVal(s.bottomFlapCm, '-'),
      fluteType: strVal(s.fluteType, '-'),
      layersTable,
    },
    conversionSpecs: {
      newClicheWarning: optionalStrVal(conv.newClicheWarning),
      clicheColumns,
      secondLathColumns,
      dieCode: strVal(conv.dieCode, '-'),
      dieType: strVal(conv.dieType, '-'),
      hasPrint,
      glueOrStaple,
      hasMohammadLogo,
      hasStandardMark,
      hasHandle,
      hasPunch,
      operationStates: rawOpStates
        ? {
            print: parseDual(rawOpStates.print, hasPrint),
            glueOrStaple: parseDual(rawOpStates.glueOrStaple, glueOrStaple === 'لب چسب'),
            mohammadLogo: parseDual(rawOpStates.mohammadLogo, hasMohammadLogo),
            standardMark: parseDual(rawOpStates.standardMark, hasStandardMark),
            handle: parseDual(rawOpStates.handle, hasHandle),
            punch: parseDual(rawOpStates.punch, hasPunch),
          }
        : undefined,
    },
    packagingAndFooter: {
      unitsPerPack: strVal(p.unitsPerPack, '-'),
      hasPalletizing,
      palletizingState:
        p.palletizingState === 'first' || p.palletizingState === 'second' || p.palletizingState === 'none'
          ? p.palletizingState
          : undefined,
      notes: strVal(p.notes, '-'),
      preparedBySignature: strVal(p.preparedBySignature, '-'),
      approvedBySignature: strVal(p.approvedBySignature, '-'),
      totalAreaM2: strVal(p.totalAreaM2, '-'),
      totalGsm: strVal(p.totalGsm, '-'),
    },
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizePersianText(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064A\u0649\u06CC]/g, 'ی')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u200B\u200D\u200E\u200F\u202A-\u202E\u0640\uFEFF]/g, '')
    .replace(/\u200C/g, ' ')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

const KNOWN_HEADER_TOKENS = [
  'تاریخ دستور تولید',
  'کد محصول',
  'نام مشتری',
  'نام کارتن',
  'نوع پیش فاکتور',
  'شماره پیش فاکتور',
  'تعداد درخواست',
  'تاریخ نیاز',
  'هزینه حمل',
  'آدرس حمل',
  'تلفن رابط',
  'ترکیب ورق',
  'نوع کارتن',
  'تعداد لایه',
  'طول خارجی',
  'عرض خارجی',
  'ارتفاع خارجی',
  'شیت',
  'تعداد ورق',
  'طول ورق',
  'عرض ورق',
  'لب درب بالا',
  'لب درب پایین',
  'نوع فلوت',
  'کد قالب',
  'نوع قالب',
  'تعداد در بسته',
  'متراژ',
  'گراماژ',
].map((t) => normalizePersianText(t));

function looksLikeHeaderCell(cell: string): boolean {
  const clean = cell.replace(/[:：]/g, '').trim();
  return KNOWN_HEADER_TOKENS.some((t) => clean === t || clean.startsWith(t));
}

function matchField(text: string, labels: string[]): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const label of labels) {
    const esc = escapeRegExp(normalizePersianText(label));

    // 1. Forward on same line: "label : value" or "label value" (never cross newline or |)
    const forwardRegex = new RegExp(`(?:^|[| \\t])${esc}[ \\t]*[:：\\-]?[ \\t]*([^\\n\\r|]+)`, 'im');
    const fwd = forwardRegex.exec(text);
    if (fwd && fwd[1]) {
      const val = fwd[1].trim();
      if (val && val !== ':' && val !== '：' && val !== '|' && val.length < 180) {
        return val;
      }
    }

    // 2. RTL / LTR pipe-separated table cells & stacked header-over-value rows
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
      const cellIdx = cells.findIndex((c) => new RegExp(`^${esc}\\s*[:：]?$`, 'i').test(c));
      if (cellIdx !== -1) {
        const adjacentIsHeader =
          (cells[cellIdx + 1] && looksLikeHeaderCell(cells[cellIdx + 1])) ||
          (cells[cellIdx - 1] && looksLikeHeaderCell(cells[cellIdx - 1]));

        if (adjacentIsHeader && lines[i + 1]) {
          const nextCells = lines[i + 1].split('|').map((c) => c.trim()).filter(Boolean);
          if (nextCells[cellIdx]) return nextCells[cellIdx];
        }

        if (cellIdx === 0 && cells[1] && !looksLikeHeaderCell(cells[1])) return cells[1];
        if (cellIdx === cells.length - 1 && cells[cellIdx - 1] && !looksLikeHeaderCell(cells[cellIdx - 1])) {
          return cells[cellIdx - 1];
        }
        if (cells.length % 2 === 0 && cellIdx % 2 === 1 && cells[cellIdx - 1]) {
          return cells[cellIdx - 1];
        }
        if (cells[cellIdx + 1] && !looksLikeHeaderCell(cells[cellIdx + 1])) return cells[cellIdx + 1];
      }

      // Label at end of line with value before it: "value : label"
      const reverseMatch = new RegExp(`^([^|]+?)\\s*[:：]\\s*${esc}$`, 'i').exec(line);
      if (reverseMatch && reverseMatch[1]) {
        const val = reverseMatch[1].trim();
        if (val) return val;
      }

      // Label alone on line i, value on line i+1
      if (new RegExp(`^${esc}\\s*[:：]?$`, 'i').test(line) && lines[i + 1]) {
        const nextVal = lines[i + 1].trim();
        if (nextVal && !nextVal.includes(':') && !looksLikeHeaderCell(nextVal)) return nextVal;
      }
    }
  }
  return '';
}

function detectBoolFlag(text: string, labels: string[], defaultValue = false): boolean {
  for (const label of labels) {
    const esc = escapeRegExp(normalizePersianText(label));
    const regex = new RegExp(
      `(?:^|[| \\t])${esc}[ \\t]*[:：\\-]?[ \\t]*(دارد\\s*\\(\\*\\)|دارد|بله|true|yes|✓|☑|\\*|★|ندارد\\s*\\(\\*\\)|ندارد|خیر|false|no)?`,
      'im'
    );
    const m = regex.exec(text);
    if (m) {
      const v = (m[1] ?? '').trim().toLowerCase();
      if (v.includes('ندارد') || ['خیر', 'false', 'no'].includes(v)) return false;
      if (v.includes('دارد') || ['بله', 'true', 'yes', '✓', '☑', '*', '★'].includes(v)) return true;
    }
  }
  return defaultValue;
}

export function parseProductionOrderTextFromPdf(rawText: string): PdfProductionOrderData | null {
  const cleaned = normalizePersianText(rawText);
  if (cleaned.length < 15) return null;

  const normalizedNums = normalizeDigits(cleaned);

  const orderDate = matchField(normalizedNums, ['تاریخ دستور تولید', 'Order Date']);
  const productCode = matchField(normalizedNums, ['کد محصول', 'Product Code']);
  const customerName = matchField(cleaned, ['نام مشتری', 'سفارش دهنده', 'مشتری', 'Customer']);
  const cartonName = matchField(cleaned, ['نام کارتن', 'شرح کالا', 'Carton Name']);
  const proformaType = matchField(cleaned, ['نوع پیش فاکتور', 'Proforma Type']);
  const proformaNumber = matchField(normalizedNums, ['شماره پیش فاکتور', 'پیش فاکتور', 'Proforma No']);
  const requestedQty = matchField(normalizedNums, ['تعداد درخواست', 'تیراژ', 'Quantity']);
  const formRequiredDate = matchField(normalizedNums, ['تاریخ نیاز ثبت شده در فایل', 'تاریخ نیاز ثبت شده', 'تاریخ نیاز', 'Required Date']);
  const shippingCost = matchField(cleaned, ['هزینه حمل', 'کرایه حمل', 'Shipping Cost']);
  const shippingAddress = matchField(cleaned, ['آدرس حمل', 'محل تحویل', 'Shipping Address']);
  const contactPhone = matchField(normalizedNums, ['تلفن رابط', 'شماره تماس', 'تلفن', 'Phone']);

  const sheetComposition = matchField(cleaned, ['ترکیب ورق', 'Sheet Composition']);
  const cartonTypeSummary = matchField(cleaned, ['نوع کارتن', 'Carton Type']);
  const layerCount = matchField(normalizedNums, ['تعداد لایه', 'Layers']);
  const externalLengthCm = matchField(normalizedNums, ['طول خارجی', 'طول کارتن', 'External Length']);
  const externalWidthCm = matchField(normalizedNums, ['عرض خارجی', 'عرض کارتن', 'External Width']);
  const externalHeightCm = matchField(normalizedNums, ['ارتفاع خارجی', 'ارتفاع کارتن', 'External Height']);
  const externalSheetCm = matchField(normalizedNums, ['شیت', 'External Sheet']);
  const dieCutLengthCm = matchField(normalizedNums, ['طول تیغ به تیغ', 'Die Cut Length']);
  const dieCutWidthCm = matchField(normalizedNums, ['عرض تیغ به تیغ', 'Die Cut Width']);
  const sheetCount = matchField(normalizedNums, ['تعداد ورق', 'Sheet Count']);
  const sheetLengthCm = matchField(normalizedNums, ['طول ورق', 'Sheet Length']);
  const sheetWidthCm = matchField(normalizedNums, ['عرض ورق', 'Sheet Width']);
  const topFlapCm = matchField(normalizedNums, ['لب درب بالا', 'Top Flap']);
  const bottomFlapCm = matchField(normalizedNums, ['لب درب پایین', 'Bottom Flap']);
  const fluteType = matchField(cleaned, ['نوع فلوت', 'Flute Type']);

  const newClicheWarning = matchField(normalizedNums, ['هشدار کلیشه جدید', 'کلیشه جدید', 'New Cliche Warning']);
  const dieCode = matchField(normalizedNums, ['کد قالب', 'Die Code']);
  const dieType = matchField(cleaned, ['نوع قالب', 'Die Type']);

  const unitsPerPack = matchField(normalizedNums, ['تعداد در بسته', 'Units Per Pack']);
  const notes = matchField(cleaned, ['توضیحات', 'Notes']);
  const preparedBySignature = matchField(cleaned, ['امضاء تنظیم کننده', 'امضا تنظیم کننده', 'تنظیم کننده', 'Prepared By']);
  const approvedBySignature = matchField(cleaned, ['امضا تایید کننده', 'امضاء تایید کننده', 'تایید کننده', 'Approved By']);
  const totalGsm = matchField(normalizedNums, ['گراماژ', 'Total GSM']);
  const totalAreaM2 = matchField(normalizedNums, ['متراژ', 'Total Area']);

  const signalCount = [
    orderDate,
    productCode,
    customerName,
    cartonName,
    proformaNumber,
    requestedQty,
    sheetCount,
    totalGsm,
  ].filter(Boolean).length;

  const hasCoreIdentifier = Boolean(productCode || proformaNumber || (customerName && cartonName));
  if (signalCount < 2 && !hasCoreIdentifier) {
    return null;
  }

  const layersTable: ProductionOrderLayerRow[] = PRODUCTION_ORDER_LAYER_SLOTS.map((slotLabel) => {
    const rawLine = matchField(normalizedNums, [slotLabel]);
    const parts = rawLine ? rawLine.split(/[,،/|]+/).map((part) => part.trim()) : [];
    return {
      slotLabel,
      paperDescription: parts[0] || '-',
      paperWidthCm: parts[1] || '-',
    };
  });

  const clicheColumns: ClicheColorColumn[] = [1, 2, 3, 4, 5].map((columnNumber) => {
    const rawCol = matchField(normalizedNums, [
      `کد کلیشه ${columnNumber}`,
      `کلیشه ${columnNumber}`,
      `Cliche ${columnNumber}`,
    ]);
    const parts = rawCol ? rawCol.split(/[,،/|]+/).map((part) => part.trim()) : [];
    const fallbackCode = columnNumber === 1 ? matchField(normalizedNums, ['کد کلیشه', 'Cliche Code']) : '';
    const fallbackColor = columnNumber === 1 ? matchField(cleaned, ['رنگ کلیشه', 'رنگ', 'Cliche Color']) : '';
    return {
      columnNumber,
      clicheCode: parts[0] || fallbackCode || '-',
      colorName: parts[1] || fallbackColor || '-',
    };
  });

  const secondLathColumns: ClicheColorColumn[] = [1, 2, 3, 4, 5].map((columnNumber) => {
    const rawCol = matchField(normalizedNums, [
      `کلیشه لت دوم ${columnNumber}`,
      `لت دوم ${columnNumber}`,
      `Second Lath ${columnNumber}`,
    ]);
    const parts = rawCol ? rawCol.split(/[,،/|]+/).map((part) => part.trim()) : [];
    return {
      columnNumber,
      clicheCode: parts[0] || '-',
      colorName: parts[1] || '-',
    };
  });

  const glueField = matchField(cleaned, ['لب چسب', 'نوع اتصال', 'Glue']);
  const glueOrStaple: 'لب چسب' | 'منگنه' =
    glueField.includes('منگنه') || cleaned.includes('منگنه: دارد') || cleaned.includes('منگنه (*)')
      ? 'منگنه'
      : 'لب چسب';

  return normalizeExtractedProductionOrder({
    headerSpecs: {
      orderDate: orderDate || '-',
      productCode: productCode || '-',
      customerName: customerName || '-',
      cartonName: cartonName || '-',
      proformaType: proformaType || '-',
      proformaNumber: proformaNumber || '-',
      requestedQty: requestedQty || '-',
      formRequiredDate: formRequiredDate || 'ثبت نشده',
      shippingCost: shippingCost || '-',
      shippingAddress: shippingAddress || '-',
      contactPhone: contactPhone || '-',
    },
    sheetSpecs: {
      sheetComposition: sheetComposition || '-',
      cartonTypeSummary: cartonTypeSummary || '-',
      layerCount: layerCount || '-',
      externalLengthCm: externalLengthCm || '-',
      externalWidthCm: externalWidthCm || '-',
      externalHeightCm: externalHeightCm || '-',
      externalSheetCm: externalSheetCm || '-',
      dieCutLengthCm: dieCutLengthCm || '-',
      dieCutWidthCm: dieCutWidthCm || '-',
      sheetCount: sheetCount || '-',
      sheetLengthCm: sheetLengthCm || '-',
      sheetWidthCm: sheetWidthCm || '-',
      topFlapCm: topFlapCm || '-',
      bottomFlapCm: bottomFlapCm || '-',
      fluteType: fluteType || '-',
      layersTable,
    },
    conversionSpecs: {
      newClicheWarning,
      clicheColumns,
      secondLathColumns,
      dieCode: dieCode || '-',
      dieType: dieType || '-',
      hasPrint: detectBoolFlag(cleaned, ['چاپ', 'Print'], false),
      glueOrStaple,
      hasMohammadLogo: detectBoolFlag(cleaned, ['لوگو کارتن محمد', 'لوگو', 'Logo'], false),
      hasStandardMark: detectBoolFlag(cleaned, ['آرم استاندارد', 'Standard Mark'], false),
      hasHandle: detectBoolFlag(cleaned, ['دسته', 'Handle'], false),
      hasPunch: detectBoolFlag(cleaned, ['پانچ', 'Punch'], false),
    },
    packagingAndFooter: {
      unitsPerPack: unitsPerPack || '-',
      hasPalletizing: detectBoolFlag(cleaned, ['پالت کشی', 'Palletizing'], false),
      notes: notes || '-',
      preparedBySignature: preparedBySignature || '-',
      approvedBySignature: approvedBySignature || '-',
      totalAreaM2: totalAreaM2 || '-',
      totalGsm: totalGsm || '-',
    },
  });
}
