import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import type {
  ActiveMenuPage,
  PlanningManagementRecord,
  ProductionPlanDraft,
  ProductionPlanRecord,
  ProductionStage,
} from './types/productionPlanning';
import {
  PRODUCTION_STAGES,
  createEmptyDraft,
  getProductionStatusTone,
  toPersianDigits,
  validatePlanningSubmission,
} from './utils/planningLogic';
import { SAMPLE_PRODUCTION_ORDER_FILE_NAME } from './utils/pdfExtractor';
import { extractProductionOrderFromExcelBuffer } from './utils/excelExtractor';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ExcelUploadCard } from './components/ExcelUploadCard';
import { ProductionOrderDetails } from './components/ProductionOrderDetails';
import { ProductionDecisionForm } from './components/ProductionDecisionForm';
import { PlannedOrdersTable } from './components/PlannedOrdersTable';
import { PlanningManagementView } from './components/PlanningManagementView';

const STORAGE_KEY = 'kartonyar_production_order_planning_v1';
const MANAGEMENT_STORAGE_KEY = 'kartonyar_planning_management_v1';

interface PersistedState {
  records: ProductionPlanRecord[];
  darkMode: boolean;
}

function loadPersistedState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { records: [], darkMode: false };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      records: Array.isArray(parsed.records) ? parsed.records : [],
      darkMode: Boolean(parsed.darkMode),
    };
  } catch {
    return { records: [], darkMode: false };
  }
}

function loadManagementRecords(): PlanningManagementRecord[] {
  try {
    const raw = window.localStorage.getItem(MANAGEMENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Array<Partial<PlanningManagementRecord>>).map((item) => {
      const fallbackStage =
        item.stage && PRODUCTION_STAGES.includes(item.stage)
          ? item.stage
          : item.orderSnapshot?.stage && PRODUCTION_STAGES.includes(item.orderSnapshot.stage)
            ? item.orderSnapshot.stage
            : 'ورق سازی';
      return {
        ...(item as PlanningManagementRecord),
        stage: fallbackStage,
      };
    });
  } catch {
    return [];
  }
}

export default function App() {
  const initial = React.useMemo(() => loadPersistedState(), []);
  const initialManagement = React.useMemo(() => loadManagementRecords(), []);

  const [activePage, setActivePage] = React.useState<ActiveMenuPage>('production_planning');
  const [records, setRecords] = React.useState<ProductionPlanRecord[]>(initial.records);
  const [managementRecords, setManagementRecords] =
    React.useState<PlanningManagementRecord[]>(initialManagement);
  const [darkMode, setDarkMode] = React.useState<boolean>(initial.darkMode);
  const [draft, setDraft] = React.useState<ProductionPlanDraft>(() => createEmptyDraft());
  const [editingRecordId, setEditingRecordId] = React.useState<string | null>(null);
  const [validationErrors, setValidationErrors] = React.useState<string[]>([]);

  const [isExtracting, setIsExtracting] = React.useState(false);
  const [extractionError, setExtractionError] = React.useState<string | null>(null);
  const [extractionMethodLabel, setExtractionMethodLabel] = React.useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  React.useEffect(() => {
    try {
      const payload: PersistedState = { records, darkMode };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [records, darkMode]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(MANAGEMENT_STORAGE_KEY, JSON.stringify(managementRecords));
    } catch {
      // Ignore storage errors
    }
  }, [managementRecords]);

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const handleToggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  const handleUploadFile = async (file: File) => {
    const lowerName = file.name.toLowerCase();
    const isExcel =
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      file.type.includes('spreadsheet') ||
      file.type.includes('excel');

    if (!isExcel) {
      setExtractionError('فقط فایل‌های اکسل با پسوند .xlsx یا .xls مجاز هستند.');
      return;
    }

    if (file.size > 18 * 1024 * 1024) {
      setExtractionError('حجم فایل اکسل نباید بیشتر از ۱۸ مگابایت باشد.');
      return;
    }

    setIsExtracting(true);
    setExtractionError(null);

    try {
      const buffer = await file.arrayBuffer();
      const result = extractProductionOrderFromExcelBuffer(buffer);
      if (!result.ok) {
        setExtractionError(result.error);
        return;
      }

      setDraft((prev) => ({
        ...prev,
        sourceFileName: file.name,
        pdfData: result.data,
      }));
      setExtractionMethodLabel(
        result.usedPricingBackup
          ? `شیت «${result.sheetName}» + پشتیبان فرم قیمت`
          : `استخراج مستقیم شیت «${result.sheetName}»`
      );
      setValidationErrors([]);
      showToast(`اطلاعات شیت «${result.sheetName}» از فایل اکسل «${file.name}» با موفقیت جایگذاری شد.`);
    } catch {
      setExtractionError('خطا در خواندن فایل اکسل. لطفاً از سالم بودن فایل مطمئن شوید.');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleClearLoadedFile = () => {
    setDraft(createEmptyDraft());
    setEditingRecordId(null);
    setExtractionError(null);
    setExtractionMethodLabel(null);
    setValidationErrors([]);
  };

  const handleSubmitPlan = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validatePlanningSubmission(draft);
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    if (!draft.pdfData || (draft.feasibility !== 'can_produce' && draft.feasibility !== 'cannot_produce')) {
      return;
    }

    const tone = getProductionStatusTone(draft.feasibility, draft.subOption);
    if (!tone) return;

    setValidationErrors([]);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeFa = toPersianDigits(`${hh}:${mm}`);

    const newRecord: ProductionPlanRecord = {
      id: editingRecordId ?? `plan-${Date.now()}`,
      sourceFileName: draft.sourceFileName || SAMPLE_PRODUCTION_ORDER_FILE_NAME,
      extractedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
      pdfData: draft.pdfData,
      customerRequiredDate: draft.customerRequiredDate.trim(),
      feasibility: draft.feasibility,
      subOption: draft.subOption,
      statusTone: tone,
      coordinationNotes: draft.coordinationNotes.trim(),
      updatedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
    };

    if (editingRecordId) {
      setRecords((prev) =>
        prev.map((item) => (item.id === editingRecordId ? newRecord : item))
      );
      showToast(
        `برنامه‌ریزی دستور تولید ${toPersianDigits(newRecord.pdfData.headerSpecs.productCode)} به‌روزرسانی شد.`
      );
    } else {
      setRecords((prev) => [newRecord, ...prev]);
      showToast(
        `برنامه‌ریزی دستور تولید ${toPersianDigits(newRecord.pdfData.headerSpecs.productCode)} ثبت شد.`
      );
    }

    setEditingRecordId(null);
    setDraft(createEmptyDraft());
    setExtractionMethodLabel(null);
  };

  const handleSelectForEdit = (record: ProductionPlanRecord) => {
    setEditingRecordId(record.id);
    setDraft({
      sourceFileName: record.sourceFileName,
      pdfData: record.pdfData,
      customerRequiredDate: record.customerRequiredDate,
      feasibility: record.feasibility,
      subOption: record.subOption,
      coordinationNotes: record.coordinationNotes,
    });
    setExtractionError(null);
    setExtractionMethodLabel('بارگذاری‌شده از لیست');
    setValidationErrors([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteRecord = (recordId: string) => {
    setRecords((prev) => prev.filter((item) => item.id !== recordId));
    if (editingRecordId === recordId) {
      setEditingRecordId(null);
      setDraft(createEmptyDraft());
      setExtractionMethodLabel(null);
    }
    showToast('سفارش از لیست برنامه‌ریزی حذف شد.');
  };

  const handleSaveManagementRecord = (
    order: ProductionPlanRecord,
    stage: ProductionStage,
    selectedMachines: string[]
  ) => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const timeFa = toPersianDigits(`${hh}:${mm}`);

    setManagementRecords((prev) => {
      const existing = prev.find((item) => item.orderId === order.id);
      if (existing) {
        return prev.map((item) =>
          item.orderId === order.id
            ? {
                ...item,
                orderSnapshot: order,
                stage,
                selectedMachines: [...selectedMachines],
                updatedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
              }
            : item
        );
      }

      const nextRecord: PlanningManagementRecord = {
        id: `mgmt-${Date.now()}`,
        orderId: order.id,
        orderSnapshot: order,
        stage,
        selectedMachines: [...selectedMachines],
        updatedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
      };
      return [nextRecord, ...prev];
    });

    showToast(
      `مدیریت برنامه‌ریزی سفارش ${toPersianDigits(order.pdfData.headerSpecs.productCode)} (${stage}) با ${toPersianDigits(selectedMachines.length)} ایستگاه ذخیره شد.`
    );
  };

  const handleQuickUpdateManagementStage = (recordId: string, nextStage: ProductionStage) => {
    setManagementRecords((prev) =>
      prev.map((item) =>
        item.id === recordId
          ? { ...item, stage: nextStage, updatedAt: 'به‌روزرسانی موقعیت' }
          : item
      )
    );
    showToast(`موقعیت تولید به «${nextStage}» تغییر یافت.`);
  };

  const handleDeleteManagementRecord = (recordId: string) => {
    setManagementRecords((prev) => prev.filter((item) => item.id !== recordId));
    showToast('تخصیص ایستگاه‌های سفارش حذف شد.');
  };

  return (
    <div className="flex min-h-screen w-full bg-[#FAFAFA] text-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activePage={activePage}
        onSelectPage={setActivePage}
        plannedCount={records.length}
        managementCount={managementRecords.length}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onToggleSidebar={handleToggleSidebar}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          activePage={activePage}
        />

        <main className="flex-1 p-4 sm:p-6">
          {activePage === 'planning_management' ? (
            <PlanningManagementView
              orders={records}
              managementRecords={managementRecords}
              onSaveManagementRecord={handleSaveManagementRecord}
              onQuickUpdateManagementStage={handleQuickUpdateManagementStage}
              onDeleteManagementRecord={handleDeleteManagementRecord}
              onNavigateToProductionPlanning={() => setActivePage('production_planning')}
            />
          ) : (
            <div className="mx-auto max-w-[1400px] space-y-5">
              {/* Page Heading */}
              <div>
                <h1 className="text-[20px] font-extrabold text-slate-900 dark:text-white">
                  برنامه ریزی تولید
                </h1>
                <p className="mt-1 text-xs text-[#8D9EB5]">
                  آپلود فایل اکسل (.xlsx / .xls)، استخراج خودکار شیت «دستور تولید ورق» و ثبت تصمیم‌گیری برنامه‌ریزی
                </p>
              </div>

              {/* Section 1: Excel Upload */}
              <ExcelUploadCard
                sourceFileName={draft.sourceFileName}
                hasExtractedData={Boolean(draft.pdfData)}
                isExtracting={isExtracting}
                extractionError={extractionError}
                extractionMethodLabel={extractionMethodLabel}
                onUploadFile={handleUploadFile}
                onClearLoadedFile={handleClearLoadedFile}
              />

              {/* Extracted Read-Only Production Order Fields */}
              {draft.pdfData && <ProductionOrderDetails data={draft.pdfData} />}

              {/* Section 2: Production Planning Decision Form */}
              <ProductionDecisionForm
                draft={draft}
                editingRecordId={editingRecordId}
                validationErrors={validationErrors}
                onChangeDraft={(updater) => {
                  setDraft(updater);
                  if (validationErrors.length > 0) setValidationErrors([]);
                }}
                onCancelEdit={handleClearLoadedFile}
                onSubmit={handleSubmitPlan}
              />

              {/* Section 3: Saved Planned Orders Table */}
              <PlannedOrdersTable
                records={records}
                activeRecordId={editingRecordId}
                onSelectForEdit={handleSelectForEdit}
                onDeleteRecord={handleDeleteRecord}
              />
            </div>
          )}
        </main>

        <footer className="border-t border-[#EEEEEE] bg-white px-6 py-3.5 text-center text-xs text-[#8D9EB5] dark:border-slate-800 dark:bg-[#162033]">
          کارتن‌یار — سامانه بازرگانی و برنامه‌ریزی تولید کارتن‌سازی
        </footer>
      </div>

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-5 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-lg border border-[#DCEBFF] bg-white px-4 py-3 text-xs font-semibold text-slate-800 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <CheckCircle2 className="h-4 w-4 text-[#22C58B] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
