export interface ProductionOrderHeaderSpecs {
  orderDate: string; // تاریخ دستور تولید
  productCode: string; // کد محصول
  customerName: string; // نام مشتری
  cartonName: string; // نام کارتن
  proformaType: string; // نوع پیش فاکتور
  proformaNumber: string; // شماره پیش فاکتور
  requestedQty: string; // تعداد درخواست
  formRequiredDate: string; // تاریخ نیاز ثبت‌شده در فایل
  shippingCost: string; // هزینه حمل
  shippingAddress: string; // آدرس حمل
  contactPhone: string; // تلفن رابط
}

export interface ProductionOrderLayerRow {
  slotLabel: string; // رویه | فلوت E/B | لایه میانی | فلوت C | زیره
  paperDescription: string; // ترکیب ورق
  paperWidthCm: string; // عرض کاغذ
}

export interface ProductionOrderSheetSpecs {
  sheetComposition: string; // ترکیب ورق
  cartonTypeSummary: string; // نوع کارتن
  layerCount: string; // تعداد لایه
  externalLengthCm: string; // طول خارجی
  externalWidthCm: string; // عرض خارجی
  externalHeightCm: string; // ارتفاع خارجی
  externalSheetCm: string; // شیت
  dieCutLengthCm: string; // طول تیغ به تیغ گسترده
  dieCutWidthCm: string; // عرض تیغ به تیغ گسترده
  sheetCount: string; // تعداد ورق
  sheetLengthCm: string; // طول ورق
  sheetWidthCm: string; // عرض ورق
  topFlapCm: string; // لب درب بالا
  bottomFlapCm: string; // لب درب پایین
  fluteType: string; // نوع فلوت
  layersTable: ProductionOrderLayerRow[]; // ۵ ستون: رویه، فلوت E/B، لایه میانی، فلوت C، زیره
}

export interface ClicheColorColumn {
  columnNumber: number; // 1..5
  clicheCode: string;
  colorName: string;
}

export type DualOptionState = 'first' | 'second' | 'none';

export interface ProductionOrderOperationStates {
  print: DualOptionState; // چاپ: دارد / ندارد
  glueOrStaple: DualOptionState; // لب چسب / منگنه
  mohammadLogo: DualOptionState; // لوگو کارتن محمد: دارد / ندارد
  standardMark: DualOptionState; // آرم استاندارد: دارد / ندارد
  handle: DualOptionState; // دسته: دارد / ندارد
  punch: DualOptionState; // پانچ: دارد / ندارد
}

export interface ProductionOrderConversionSpecs {
  newClicheWarning: string; // باکس هشدار کلیشه جدید (در صورت وجود)
  clicheColumns: ClicheColorColumn[]; // جدول کلیشه لت اول (۵ ستون)
  secondLathColumns: ClicheColorColumn[]; // جدول کلیشه لت دوم (۵ ستون)
  dieCode: string; // کد قالب
  dieType: string; // نوع قالب
  hasPrint: boolean; // چاپ: دارد / ندارد
  glueOrStaple: 'لب چسب' | 'منگنه' | '-'; // لب چسب / منگنه
  hasMohammadLogo: boolean; // لوگو کارتن محمد: دارد / ندارد
  hasStandardMark: boolean; // آرم استاندارد: دارد / ندارد
  hasHandle: boolean; // دسته: دارد / ندارد
  hasPunch: boolean; // پانچ: دارد / ندارد
  operationStates?: ProductionOrderOperationStates;
}

export interface ProductionOrderPackagingAndFooter {
  unitsPerPack: string; // تعداد در بسته
  hasPalletizing: boolean; // پالت کشی: دارد / ندارد
  palletizingState?: DualOptionState;
  notes: string; // توضیحات
  preparedBySignature: string; // امضاء تنظیم کننده
  approvedBySignature: string; // امضا تایید کننده
  totalAreaM2: string; // متراژ (پایین برگ)
  totalGsm: string; // گراماژ (پایین برگ)
}

export interface PdfProductionOrderData {
  headerSpecs: ProductionOrderHeaderSpecs;
  sheetSpecs: ProductionOrderSheetSpecs;
  conversionSpecs: ProductionOrderConversionSpecs;
  packagingAndFooter: ProductionOrderPackagingAndFooter;
}

export type FeasibilityChoice = 'can_produce' | 'cannot_produce' | '';

export type ProductionStatusTone = 'green' | 'amber' | 'red';

export type ProductionStage = 'ورق سازی' | 'کارتن سازی' | 'ارسال' | 'پایان';

export interface ProductionPlanDraft {
  sourceFileName: string;
  pdfData: PdfProductionOrderData | null;
  customerRequiredDate: string;
  feasibility: FeasibilityChoice;
  subOption: string;
  coordinationNotes: string;
}

export interface ProductionPlanRecord {
  id: string;
  sourceFileName: string;
  extractedAt: string;
  pdfData: PdfProductionOrderData;
  customerRequiredDate: string;
  feasibility: 'can_produce' | 'cannot_produce';
  subOption: string;
  statusTone: ProductionStatusTone;
  coordinationNotes: string;
  stage?: ProductionStage;
  updatedAt: string;
}

export type ActiveMenuPage =
  | 'member_management'
  | 'production_planning'
  | 'planning_dashboard'
  | 'planning_management'
  | 'sheet_management'
  | 'carton_management'
  | 'shipping_management';

export type PlanningPriorityKey =
  | 'width'
  | 'order_date'
  | 'customer_required_date'
  | 'total_area';

export type SortDirection = 'asc' | 'desc';

export type PermissionKey = ActiveMenuPage;

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: 'admin' | 'member';
  permissions: PermissionKey[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MachineGroupDefinition {
  id: string;
  title: string;
  machines: readonly string[];
}

export interface PlanningManagementRecord {
  id: string;
  orderId: string;
  orderSnapshot: ProductionPlanRecord;
  stage: ProductionStage;
  selectedMachines: string[];
  updatedAt: string;
}

export type SheetWorkStatus =
  | 'در انتظار تولید ورق'
  | 'در حال ورق‌سازی'
  | 'تولید ورق تکمیل شد';

export interface SheetUnitExecution {
  status: SheetWorkStatus;
  producedSheetCount: string;
  wasteSheetCount: string;
  operatorName: string;
  unitNotes: string;
  updatedAt: string;
}

export type CartonWorkStatus =
  | 'در انتظار تبدیل'
  | 'در حال چاپ و تبدیل'
  | 'کارتن‌سازی تکمیل شد';

export interface CartonUnitExecution {
  status: CartonWorkStatus;
  completedMachines: string[];
  producedCartonCount: string;
  packedPalletCount: string;
  supervisorName: string;
  unitNotes: string;
  updatedAt: string;
}

export type ShippingWorkStatus =
  | 'آماده بارگیری'
  | 'در حال بارگیری'
  | 'ارسال شد'
  | 'تحویل مشتری شد';

export interface ShippingUnitExecution {
  status: ShippingWorkStatus;
  driverName: string;
  vehiclePlate: string;
  waybillNumber: string;
  dispatchDate: string;
  shippedQty: string;
  unitNotes: string;
  updatedAt: string;
}

export interface UnitExecutionRecord {
  sheet?: SheetUnitExecution;
  carton?: CartonUnitExecution;
  shipping?: ShippingUnitExecution;
}

export type UnitExecutionMap = Record<string, UnitExecutionRecord>;
