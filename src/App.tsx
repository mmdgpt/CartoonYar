import React from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type {
  ActiveMenuPage,
  ActivityLogActionType,
  ActivityLogCategory,
  ActivityLogEntry,
  AuthUser,
  CartonUnitExecution,
  CommercialApprovalExecution,
  CommercialTeam,
  CommissionRuleConfig,
  CompletedOrderRecord,
  OrderCommercialMeta,
  OrderCommercialMetaMap,
  PermissionKey,
  PlanningManagementRecord,
  ProductionPlanDraft,
  ProductionPlanRecord,
  ProductionStage,
  SheetUnitExecution,
  ShippingUnitExecution,
  SiteBackupPayload,
  SiteBackupSnapshot,
  UnitExecutionMap,
} from './types/productionPlanning';
import {
  PRODUCTION_STAGES,
  createEmptyDraft,
  getDefaultPermittedPage,
  getProductionStatusTone,
  getRecordsForUnitStage,
  hasPagePermission,
  toPersianDigits,
  validatePlanningSubmission,
} from './utils/planningLogic';
import { SAMPLE_PRODUCTION_ORDER_FILE_NAME } from './utils/pdfExtractor';
import { extractProductionOrderFromExcelBuffer } from './utils/excelExtractor';
import {
  createSiteBackupPayload,
  estimateJsonByteSize,
  exportFullSiteExcelReport,
  triggerJsonBackupDownload,
  trimSnapshotsList,
} from './utils/backupUtils';
import {
  createActivityLogEntry,
  isValidActivityLogEntry,
  prependActivityLog,
} from './utils/activityLogUtils';
import {
  type SeenSidebarItemsByUser,
  computeAllUnreadCounts,
  loadSeenSidebarItems,
  markPageItemsAsSeen,
  saveSeenSidebarItems,
} from './utils/sidebarNotifications';
import {
  buildUnifiedCommercialOrders,
  createDefaultCommissionRule,
  formatTomanFa,
  isValidCommercialTeam,
  isValidCommissionRule,
} from './utils/commercialManagementUtils';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ExcelUploadCard } from './components/ExcelUploadCard';
import { ProductionOrderDetails } from './components/ProductionOrderDetails';
import { ProductionDecisionForm } from './components/ProductionDecisionForm';
import { PlannedOrdersTable } from './components/PlannedOrdersTable';
import {
  CommercialOrderApprovalView,
  type CommercialApprovalAction,
} from './components/CommercialOrderApprovalView';
import { CompletedOrdersView } from './components/CompletedOrdersView';
import { PlanningDashboardView } from './components/PlanningDashboardView';
import { PlanningManagementView } from './components/PlanningManagementView';
import { SheetMakingManagementView } from './components/SheetMakingManagementView';
import { CartonMakingManagementView } from './components/CartonMakingManagementView';
import { ShippingManagementView } from './components/ShippingManagementView';
import { LoginView } from './components/LoginView';
import { AdminSetupView } from './components/AdminSetupView';
import { MemberManagementView } from './components/MemberManagementView';
import { SystemBackupView } from './components/SystemBackupView';
import { ActivityLogsView } from './components/ActivityLogsView';
import { CommercialManagementDashboardView } from './components/CommercialManagementDashboardView';
import { CommercialTeamsView } from './components/CommercialTeamsView';
import { CommercialCommissionsView } from './components/CommercialCommissionsView';
import {
  authenticateLocalUser,
  claimLocalInitialAdmin,
  createLocalMember,
  deleteLocalMember,
  listLocalMembers,
  needsLocalAdminSetup,
  restoreLocalMemberProfiles,
  updateLocalMember,
} from './utils/localAuthStore';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider, isQuotaExceededError } from './lib/firebase';
import {
  checkCloudAccess,
  clearKnownCloudCache,
  cloudAppendActivityLog,
  cloudCreateCompletedOrder,
  cloudDeleteCommercialTeam,
  cloudDeleteManagementRecord,
  cloudDeleteOrder,
  cloudDeleteUnitExecution,
  cloudSaveCommissionRule,
  cloudUpsertCommercialTeam,
  cloudUpsertManagementRecord,
  cloudUpsertOrder,
  cloudUpsertOrderCommercialMeta,
  cloudUpsertUnitExecution,
  migrateLocalStateToCloud,
  subscribeToSharedWorkspace,
  type CloudAccessRole,
  type MigrationResult,
} from './utils/cloudSync';
import { CloudSyncButton } from './components/CloudSyncButton';

const STORAGE_KEY = 'kartonyar_production_order_planning_v1';
const MANAGEMENT_STORAGE_KEY = 'kartonyar_planning_management_v1';
const UNIT_EXECUTIONS_STORAGE_KEY = 'kartonyar_unit_executions_v1';
const COMPLETED_ORDERS_STORAGE_KEY = 'kartonyar_completed_orders_v1';
const BACKUP_SNAPSHOTS_STORAGE_KEY = 'kartonyar_backup_snapshots_v1';
const ACTIVITY_LOGS_STORAGE_KEY = 'kartonyar_activity_logs_v1';
const COMMERCIAL_TEAMS_STORAGE_KEY = 'kartonyar_commercial_teams_v1';
const COMMISSION_RULE_STORAGE_KEY = 'kartonyar_commission_rule_v1';
const ORDER_COMMERCIAL_META_STORAGE_KEY = 'kartonyar_order_commercial_meta_v1';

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

function loadUnitExecutions(): UnitExecutionMap {
  try {
    const raw = window.localStorage.getItem(UNIT_EXECUTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as UnitExecutionMap)
      : {};
  } catch {
    return {};
  }
}

function loadCompletedOrders(): CompletedOrderRecord[] {
  try {
    const raw = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CompletedOrderRecord[]) : [];
  } catch {
    return [];
  }
}

function loadBackupSnapshots(): SiteBackupSnapshot[] {
  try {
    const raw = window.localStorage.getItem(BACKUP_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? trimSnapshotsList(parsed as SiteBackupSnapshot[]) : [];
  } catch {
    return [];
  }
}

function loadActivityLogs(): ActivityLogEntry[] {
  try {
    const raw = window.localStorage.getItem(ACTIVITY_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidActivityLogEntry);
  } catch {
    return [];
  }
}

function loadCommercialTeams(): CommercialTeam[] {
  try {
    const raw = window.localStorage.getItem(COMMERCIAL_TEAMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCommercialTeam);
  } catch {
    return [];
  }
}

function loadCommissionRule(): CommissionRuleConfig {
  try {
    const raw = window.localStorage.getItem(COMMISSION_RULE_STORAGE_KEY);
    if (!raw) return createDefaultCommissionRule();
    const parsed = JSON.parse(raw);
    return isValidCommissionRule(parsed) ? parsed : createDefaultCommissionRule();
  } catch {
    return createDefaultCommissionRule();
  }
}

function loadOrderCommercialMeta(): OrderCommercialMetaMap {
  try {
    const raw = window.localStorage.getItem(ORDER_COMMERCIAL_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe: OrderCommercialMetaMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        safe[key] = val as OrderCommercialMeta;
      }
    }
    return safe;
  } catch {
    return {};
  }
}

function bootstrapWorkflowState() {
  const persisted = loadPersistedState();
  const mgmt = loadManagementRecords();
  const execs = loadUnitExecutions();
  const existingCompleted = loadCompletedOrders();

  // Migrate any legacy stage === 'پایان' records cleanly into completedOrders and purge from active sections
  const legacyDone = mgmt.filter((item) => item.stage === 'پایان');
  if (legacyDone.length === 0) {
    return {
      records: persisted.records,
      darkMode: persisted.darkMode,
      managementRecords: mgmt,
      unitExecutions: execs,
      completedOrders: existingCompleted,
    };
  }

  const migratedIds = new Set(legacyDone.map((item) => item.orderId));
  const existingCompletedOrderIds = new Set(existingCompleted.map((c) => c.order.id));
  const newlyArchived: CompletedOrderRecord[] = [];

  for (const item of legacyDone) {
    if (existingCompletedOrderIds.has(item.orderId)) continue;
    const linkedOrder =
      persisted.records.find((r) => r.id === item.orderId) ?? item.orderSnapshot;
    newlyArchived.push({
      id: `done-${item.orderId}`,
      order: linkedOrder,
      managementRecord: { ...item, stage: 'پایان' },
      unitExecution: execs[item.orderId] ?? {},
      completedAt: item.updatedAt || 'بایگانی‌شده',
    });
  }

  const nextExecs: UnitExecutionMap = {};
  for (const [key, val] of Object.entries(execs)) {
    if (!migratedIds.has(key)) {
      nextExecs[key] = val;
    }
  }

  return {
    records: persisted.records.filter((r) => !migratedIds.has(r.id)),
    darkMode: persisted.darkMode,
    managementRecords: mgmt.filter((m) => m.stage !== 'پایان'),
    unitExecutions: nextExecs,
    completedOrders: [...newlyArchived, ...existingCompleted],
  };
}

export default function App() {
  const initialState = React.useMemo(() => bootstrapWorkflowState(), []);

  // Auth session held strictly in JS/React memory (never persisted to localStorage)
  const [authStatusLoading, setAuthStatusLoading] = React.useState(true);
  const [authMode, setAuthMode] = React.useState<'server' | 'local'>('server');
  const [needsAdminSetup, setNeedsAdminSetup] = React.useState(false);
  const [authToken, setAuthToken] = React.useState<string | null>(null);
  const [currentUser, setCurrentUser] = React.useState<AuthUser | null>(null);
  const [members, setMembers] = React.useState<AuthUser[]>([]);
  const [membersLoading, setMembersLoading] = React.useState(false);

  const [activePage, setActivePage] = React.useState<ActiveMenuPage>('member_management');
  const [pendingManagementOrderId, setPendingManagementOrderId] = React.useState<string | null>(
    null
  );
  const [records, setRecords] = React.useState<ProductionPlanRecord[]>(initialState.records);
  const [managementRecords, setManagementRecords] = React.useState<PlanningManagementRecord[]>(
    initialState.managementRecords
  );
  const [unitExecutions, setUnitExecutions] = React.useState<UnitExecutionMap>(
    initialState.unitExecutions
  );
  const [completedOrders, setCompletedOrders] = React.useState<CompletedOrderRecord[]>(
    initialState.completedOrders
  );
  const [backupSnapshots, setBackupSnapshots] = React.useState<SiteBackupSnapshot[]>(() =>
    loadBackupSnapshots()
  );
  const [activityLogs, setActivityLogs] = React.useState<ActivityLogEntry[]>(() =>
    loadActivityLogs()
  );
  const [commercialTeams, setCommercialTeams] = React.useState<CommercialTeam[]>(() =>
    loadCommercialTeams()
  );
  const [commissionRule, setCommissionRule] = React.useState<CommissionRuleConfig>(() =>
    loadCommissionRule()
  );
  const [orderCommercialMeta, setOrderCommercialMeta] = React.useState<OrderCommercialMetaMap>(
    () => loadOrderCommercialMeta()
  );
  const [seenSidebarItems, setSeenSidebarItems] = React.useState<SeenSidebarItemsByUser>(() =>
    loadSeenSidebarItems()
  );
  const [darkMode, setDarkMode] = React.useState<boolean>(initialState.darkMode);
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

  // Firebase Cloud Sync state (Google Sign-In + shared Firestore database)
  const [firebaseAuthReady, setFirebaseAuthReady] = React.useState(false);
  const [firebaseUser, setFirebaseUser] = React.useState<FirebaseUser | null>(null);
  const [cloudAccess, setCloudAccess] = React.useState<CloudAccessRole>('none');
  const [cloudSyncing, setCloudSyncing] = React.useState(false);
  const cloudConnected = cloudAccess === 'admin' || cloudAccess === 'member';
  const cloudConnectedRef = React.useRef(false);
  cloudConnectedRef.current = cloudConnected;
  const cloudEmptyPromptShownRef = React.useRef(false);

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const syncWrite = React.useCallback(
    (task: Promise<void>) => {
      if (!cloudConnectedRef.current) return;
      task.catch((err) => {
        showToast(
          isQuotaExceededError(err)
            ? 'سهمیه روزانه دیتابیس ابری پر شده است. تغییرات فعلاً فقط محلی ذخیره شدند.'
            : 'خطا در همگام‌سازی تغییر با دیتابیس ابری.'
        );
      });
    },
    [showToast]
  );

  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        clearKnownCloudCache();
        setCloudAccess('none');
        setFirebaseAuthReady(true);
        cloudEmptyPromptShownRef.current = false;
        return;
      }
      setCloudSyncing(true);
      try {
        const role = await checkCloudAccess(user);
        setCloudAccess(role);
      } catch {
        setCloudAccess('unauthorized');
      } finally {
        setCloudSyncing(false);
        setFirebaseAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  React.useEffect(() => {
    if (!firebaseAuthReady || !cloudConnected) return;
    setCloudSyncing(true);
    let initialLoaded = false;

    const unsubscribe = subscribeToSharedWorkspace({
      onUpdate: (patch) => {
        const isAllEmptyPatch =
          (patch.records?.length ?? 0) === 0 &&
          (patch.managementRecords?.length ?? 0) === 0 &&
          Object.keys(patch.unitExecutions ?? {}).length === 0 &&
          (patch.completedOrders?.length ?? 0) === 0 &&
          (patch.commercialTeams?.length ?? 0) === 0 &&
          Object.keys(patch.orderCommercialMeta ?? {}).length === 0 &&
          !patch.commissionRule;

        if (!initialLoaded) {
          initialLoaded = true;
          setCloudSyncing(false);
          if (isAllEmptyPatch && !cloudEmptyPromptShownRef.current) {
            cloudEmptyPromptShownRef.current = true;
          }
        }

        if (patch.records !== undefined) {
          setRecords((prev) =>
            patch.records!.length === 0 && prev.length > 0 && cloudEmptyPromptShownRef.current
              ? prev
              : patch.records!
          );
          if (patch.records.length > 0) cloudEmptyPromptShownRef.current = false;
        }
        if (patch.managementRecords !== undefined) {
          setManagementRecords((prev) =>
            patch.managementRecords!.length === 0 &&
            prev.length > 0 &&
            cloudEmptyPromptShownRef.current
              ? prev
              : patch.managementRecords!
          );
          if (patch.managementRecords.length > 0) cloudEmptyPromptShownRef.current = false;
        }
        if (patch.unitExecutions !== undefined) {
          setUnitExecutions((prev) =>
            Object.keys(patch.unitExecutions!).length === 0 &&
            Object.keys(prev).length > 0 &&
            cloudEmptyPromptShownRef.current
              ? prev
              : patch.unitExecutions!
          );
          if (Object.keys(patch.unitExecutions).length > 0) {
            cloudEmptyPromptShownRef.current = false;
          }
        }
        if (patch.completedOrders !== undefined) {
          setCompletedOrders((prev) =>
            patch.completedOrders!.length === 0 &&
            prev.length > 0 &&
            cloudEmptyPromptShownRef.current
              ? prev
              : patch.completedOrders!
          );
          if (patch.completedOrders.length > 0) cloudEmptyPromptShownRef.current = false;
        }
        if (patch.commercialTeams !== undefined) {
          setCommercialTeams((prev) =>
            patch.commercialTeams!.length === 0 &&
            prev.length > 0 &&
            cloudEmptyPromptShownRef.current
              ? prev
              : patch.commercialTeams!
          );
          if (patch.commercialTeams.length > 0) cloudEmptyPromptShownRef.current = false;
        }
        if (patch.commissionRule !== undefined) {
          cloudEmptyPromptShownRef.current = false;
          setCommissionRule(patch.commissionRule);
        }
        if (patch.orderCommercialMeta !== undefined) {
          setOrderCommercialMeta((prev) =>
            Object.keys(patch.orderCommercialMeta!).length === 0 &&
            Object.keys(prev).length > 0 &&
            cloudEmptyPromptShownRef.current
              ? prev
              : patch.orderCommercialMeta!
          );
          if (Object.keys(patch.orderCommercialMeta).length > 0) {
            cloudEmptyPromptShownRef.current = false;
          }
        }
        if (patch.activityLogs !== undefined && patch.activityLogs.length > 0) {
          setActivityLogs(patch.activityLogs);
        }
      },
      onError: (msg) => {
        setCloudSyncing(false);
        showToast(msg);
      },
    });

    return () => {
      unsubscribe();
      setCloudSyncing(false);
    };
  }, [firebaseAuthReady, cloudConnected, showToast]);

  const handleSignInGoogle = React.useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('اتصال حساب گوگل برقرار شد.');
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false };
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        return {
          ok: false,
          error: `دامنه «${host}» در فهرست دامنه‌های مجاز Firebase Authentication ثبت نشده است. لطفاً آن را در بخش Authorized domains پنل Firebase اضافه کنید.`,
        };
      }
      if (code === 'auth/popup-blocked') {
        return {
          ok: false,
          error: 'پنجره ورود گوگل توسط مرورگر مسدود شد. لطفاً اجازه باز شدن پاپ‌آپ را بدهید و دوباره تلاش کنید.',
        };
      }
      if (code === 'auth/network-request-failed') {
        return {
          ok: false,
          error: 'ارتباط با سرور گوگل برقرار نشد. لطفاً اتصال اینترنت یا فیلترشکن را بررسی کنید.',
        };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          error: 'ورود با گوگل در تنظیمات Firebase Authentication فعال نشده است.',
        };
      }
      if (code === 'auth/web-storage-unsupported') {
        return {
          ok: false,
          error: 'مرورگر شما اجازه ذخیره‌سازی نشست ورود را نمی‌دهد (کوکی یا حافظه مرورگر را فعال کنید).',
        };
      }
      return {
        ok: false,
        error: code
          ? `ورود با گوگل انجام نشد (کد خطا: ${code}).`
          : 'ورود با گوگل انجام نشد. لطفاً دوباره تلاش کنید.',
      };
    }
  }, [showToast]);

  const handleSignOutGoogle = React.useCallback(async () => {
    await signOut(auth);
    clearKnownCloudCache();
    setCloudAccess('none');
    cloudEmptyPromptShownRef.current = false;
    showToast('اتصال ابری قطع شد. داده‌های محلی همچنان روی این مرورگر حفظ شده‌اند.');
  }, [showToast]);

  const handleMigrateLocalToCloud = React.useCallback(async (): Promise<MigrationResult> => {
    const res = await migrateLocalStateToCloud({
      records,
      managementRecords,
      unitExecutions,
      completedOrders,
      commercialTeams,
      commissionRule,
      orderCommercialMeta,
      activityLogs,
    });
    if (res.uploaded > 0) {
      cloudEmptyPromptShownRef.current = false;
    }
    return res;
  }, [
    records,
    managementRecords,
    unitExecutions,
    completedOrders,
    commercialTeams,
    commissionRule,
    orderCommercialMeta,
    activityLogs,
  ]);

  const recordActivity = React.useCallback(
    (params: {
      category: ActivityLogCategory;
      sectionLabel: string;
      actionType: ActivityLogActionType;
      actionTitle: string;
      description: string;
      entityLabel?: string;
      actorOverride?: Pick<AuthUser, 'id' | 'fullName' | 'username' | 'role'> | null;
    }) => {
      const entry = createActivityLogEntry({
        category: params.category,
        sectionLabel: params.sectionLabel,
        actionType: params.actionType,
        actionTitle: params.actionTitle,
        description: params.description,
        entityLabel: params.entityLabel,
        actor: params.actorOverride !== undefined ? params.actorOverride : currentUser,
      });
      setActivityLogs((prev) => prependActivityLog(prev, entry));
      if (cloudConnectedRef.current) {
        void cloudAppendActivityLog(entry).catch(() => {
          // Keep local log without interrupting user actions
        });
      }
    },
    [currentUser]
  );

  const refreshAuthStatus = React.useCallback(async () => {
    setAuthStatusLoading(true);
    try {
      const res = await fetch('/api/auth/status', {
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setAuthMode('local');
        setNeedsAdminSetup(needsLocalAdminSetup());
        return;
      }
      const data = (await res.json()) as { needsAdminSetup?: boolean };
      if (typeof data.needsAdminSetup !== 'boolean') {
        setAuthMode('local');
        setNeedsAdminSetup(needsLocalAdminSetup());
        return;
      }
      setAuthMode('server');
      setNeedsAdminSetup(data.needsAdminSetup);
    } catch {
      setAuthMode('local');
      setNeedsAdminSetup(needsLocalAdminSetup());
    } finally {
      setAuthStatusLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const fetchMembers = React.useCallback(
    async (token: string, useBackupEndpoint = false) => {
      if (authMode === 'local') {
        setMembers(listLocalMembers());
        return;
      }
      setMembersLoading(true);
      try {
        const endpoint = useBackupEndpoint ? '/api/admin/backup/members' : '/api/members';
        const res = await fetch(endpoint, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { members?: AuthUser[] };
          setMembers(Array.isArray(data.members) ? data.members : []);
        }
      } catch {
        // Ignore fetch errors
      } finally {
        setMembersLoading(false);
      }
    },
    [authMode]
  );

  React.useEffect(() => {
    if (!authToken || !currentUser) {
      setMembers([]);
      return;
    }
    if (hasPagePermission(currentUser, 'member_management')) {
      void fetchMembers(authToken, false);
    } else if (hasPagePermission(currentUser, 'system_backup')) {
      void fetchMembers(authToken, true);
    } else {
      setMembers([]);
    }
  }, [authToken, currentUser, fetchMembers]);

  React.useEffect(() => {
    if (!currentUser) return;
    if (!hasPagePermission(currentUser, activePage)) {
      const fallback = getDefaultPermittedPage(currentUser);
      if (fallback) setActivePage(fallback);
    }
  }, [currentUser, activePage]);

  const handleSetupAdmin = async (payload: {
    fullName: string;
    username: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string; token?: string; user?: AuthUser }> => {
    if (authMode === 'local') {
      const res = await claimLocalInitialAdmin(payload);
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, token: res.token, user: res.user };
    }

    try {
      const res = await fetch('/api/auth/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'خطا در ثبت مدیر سامانه.' };
      }
      return { ok: true, token: data.token, user: data.user };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  };

  const handleLoginSubmit = async (payload: {
    username: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string; token?: string; user?: AuthUser }> => {
    if (authMode === 'local') {
      const res = await authenticateLocalUser(payload.username, payload.password);
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true, token: res.token, user: res.user };
    }

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        return { ok: false, error: data.error || 'نام کاربری یا رمز عبور اشتباه است.' };
      }
      return { ok: true, token: data.token, user: data.user };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  };

  const handleAuthenticated = (token: string, user: AuthUser) => {
    const wasInitialSetup = needsAdminSetup;
    setAuthToken(token);
    setCurrentUser(user);
    setNeedsAdminSetup(false);
    const defaultPage = getDefaultPermittedPage(user);
    if (defaultPage) {
      setActivePage(defaultPage);
    }
    recordActivity({
      category: 'auth',
      sectionLabel: 'احراز هویت و نشست کاربری',
      actionType: 'auth',
      actionTitle: wasInitialSetup ? 'تعریف مدیر سامانه اولیه و ورود' : 'ورود به سامانه',
      description: wasInitialSetup
        ? `حساب مدیر سامانه اولیه برای «${user.fullName}» (${user.username}) ثبت شد و کاربر وارد سامانه گردید.`
        : `ورود موفق کاربر «${user.fullName}» (${user.username}) به سامانه کارتن محمد.`,
      entityLabel: user.username,
      actorOverride: user,
    });
    showToast(`خوش آمدید، ${user.fullName}`);
  };

  const handleLogout = async () => {
    const tokenToRevoke = authToken;
    const leavingUser = currentUser;
    if (leavingUser) {
      recordActivity({
        category: 'auth',
        sectionLabel: 'احراز هویت و نشست کاربری',
        actionType: 'auth',
        actionTitle: 'خروج از سامانه',
        description: `کاربر «${leavingUser.fullName}» (${leavingUser.username}) از نشست فعال سامانه خارج شد.`,
        entityLabel: leavingUser.username,
        actorOverride: leavingUser,
      });
    }
    setAuthToken(null);
    setCurrentUser(null);
    setMembers([]);
    setMobileMenuOpen(false);
    if (authMode === 'server' && tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    void refreshAuthStatus();
  };

  const handleCreateMember = async (payload: {
    fullName: string;
    username: string;
    password: string;
    permissions: PermissionKey[];
    isActive: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!authToken || !currentUser) return { ok: false, error: 'نشست کاربری معتبر نیست.' };
    if (authMode === 'local') {
      const result = await createLocalMember(payload);
      if (!result.ok) return { ok: false, error: result.error };
      setMembers((prev) => [result.member, ...prev]);
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'create',
        actionTitle: 'ایجاد عضو جدید',
        entityLabel: result.member.username,
        description: `ایجاد حساب کاربری «${result.member.fullName}» (${result.member.username}) با ${toPersianDigits(result.member.permissions.length)} دسترسی (${result.member.isActive ? 'فعال' : 'غیرفعال'}).`,
      });
      showToast(`عضو «${result.member.fullName}» با موفقیت ایجاد شد.`);
      return { ok: true };
    }
    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { member?: AuthUser; error?: string };
      if (!res.ok || !data.member) {
        return { ok: false, error: data.error || 'خطا در ایجاد عضو جدید.' };
      }
      setMembers((prev) => [data.member!, ...prev]);
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'create',
        actionTitle: 'ایجاد عضو جدید',
        entityLabel: data.member.username,
        description: `ایجاد حساب کاربری «${data.member.fullName}» (${data.member.username}) با ${toPersianDigits(data.member.permissions.length)} دسترسی (${data.member.isActive ? 'فعال' : 'غیرفعال'}).`,
      });
      showToast(`عضو «${data.member.fullName}» با موفقیت ایجاد شد.`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'خطا در برقراری ارتباط با سرور.' };
    }
  };

  const handleUpdateMember = async (
    memberId: string,
    payload: {
      fullName: string;
      username: string;
      password?: string;
      permissions: PermissionKey[];
      isActive: boolean;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!authToken || !currentUser) return { ok: false, error: 'نشست کاربری معتبر نیست.' };
    const passwordChangedNote =
      payload.password && payload.password.trim().length > 0 ? ' (رمز عبور نیز تغییر یافت)' : '';
    if (authMode === 'local') {
      const result = await updateLocalMember(memberId, payload, currentUser.role);
      if (!result.ok) return { ok: false, error: result.error };
      setMembers((prev) => prev.map((m) => (m.id === memberId ? result.member : m)));
      if (currentUser.id === memberId) {
        setCurrentUser(result.member);
      }
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'update',
        actionTitle: 'ویرایش اطلاعات و دسترسی عضو',
        entityLabel: result.member.username,
        description: `به‌روزرسانی عضو «${result.member.fullName}» (${result.member.username}) — وضعیت: ${result.member.isActive ? 'فعال' : 'غیرفعال'}، تعداد دسترسی‌ها: ${toPersianDigits(result.member.permissions.length)}${passwordChangedNote}.`,
      });
      showToast(`اطلاعات و دسترسی‌های «${result.member.fullName}» به‌روزرسانی شد.`);
      return { ok: true };
    }
    try {
      const res = await fetch(`/api/members/${encodeURIComponent(memberId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { member?: AuthUser; error?: string };
      if (!res.ok || !data.member) {
        return { ok: false, error: data.error || 'خطا در به‌روزرسانی عضو.' };
      }
      setMembers((prev) => prev.map((m) => (m.id === memberId ? data.member! : m)));
      if (currentUser?.id === memberId) {
        setCurrentUser(data.member);
      }
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'update',
        actionTitle: 'ویرایش اطلاعات و دسترسی عضو',
        entityLabel: data.member.username,
        description: `به‌روزرسانی عضو «${data.member.fullName}» (${data.member.username}) — وضعیت: ${data.member.isActive ? 'فعال' : 'غیرفعال'}، تعداد دسترسی‌ها: ${toPersianDigits(data.member.permissions.length)}${passwordChangedNote}.`,
      });
      showToast(`اطلاعات و دسترسی‌های «${data.member.fullName}» به‌روزرسانی شد.`);
      return { ok: true };
    } catch {
      return { ok: false, error: 'خطا در برقراری ارتباط با سرور.' };
    }
  };

  const handleDeleteMember = async (memberId: string): Promise<{ ok: boolean; error?: string }> => {
    if (!authToken || !currentUser) return { ok: false, error: 'نشست کاربری معتبر نیست.' };
    const targetMember = members.find((m) => m.id === memberId);
    if (authMode === 'local') {
      const result = deleteLocalMember(memberId, currentUser.id);
      if (!result.ok) return { ok: false, error: result.error };
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'delete',
        actionTitle: 'حذف عضو سامانه',
        entityLabel: targetMember?.username ?? memberId,
        description: `حساب کاربری «${targetMember?.fullName ?? 'کاربر'}» (${targetMember?.username ?? memberId}) از سامانه حذف شد.`,
      });
      showToast('عضو مورد نظر از سامانه حذف شد.');
      return { ok: true };
    }
    try {
      const res = await fetch(`/api/members/${encodeURIComponent(memberId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'خطا در حذف عضو.' };
      }
      setMembers((prev) => prev.filter((m) => m.id !== memberId));
      recordActivity({
        category: 'members',
        sectionLabel: 'مدیر سامانه / مدیریت اعضا',
        actionType: 'delete',
        actionTitle: 'حذف عضو سامانه',
        entityLabel: targetMember?.username ?? memberId,
        description: `حساب کاربری «${targetMember?.fullName ?? 'کاربر'}» (${targetMember?.username ?? memberId}) از سامانه حذف شد.`,
      });
      showToast('عضو مورد نظر از سامانه حذف شد.');
      return { ok: true };
    } catch {
      return { ok: false, error: 'خطا در برقراری ارتباط با سرور.' };
    }
  };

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
    try {
      window.localStorage.setItem(UNIT_EXECUTIONS_STORAGE_KEY, JSON.stringify(unitExecutions));
    } catch {
      // Ignore storage errors
    }
  }, [unitExecutions]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(COMPLETED_ORDERS_STORAGE_KEY, JSON.stringify(completedOrders));
    } catch {
      // Ignore storage errors
    }
  }, [completedOrders]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(BACKUP_SNAPSHOTS_STORAGE_KEY, JSON.stringify(backupSnapshots));
    } catch {
      // Ignore storage errors
    }
  }, [backupSnapshots]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVITY_LOGS_STORAGE_KEY, JSON.stringify(activityLogs));
    } catch {
      // Ignore storage errors
    }
  }, [activityLogs]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(COMMERCIAL_TEAMS_STORAGE_KEY, JSON.stringify(commercialTeams));
    } catch {
      // Ignore storage errors
    }
  }, [commercialTeams]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(COMMISSION_RULE_STORAGE_KEY, JSON.stringify(commissionRule));
    } catch {
      // Ignore storage errors
    }
  }, [commissionRule]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(
        ORDER_COMMERCIAL_META_STORAGE_KEY,
        JSON.stringify(orderCommercialMeta)
      );
    } catch {
      // Ignore storage errors
    }
  }, [orderCommercialMeta]);

  React.useEffect(() => {
    saveSeenSidebarItems(seenSidebarItems);
  }, [seenSidebarItems]);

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

    const productCodeFa = toPersianDigits(newRecord.pdfData.headerSpecs.productCode);
    const feasibilityFa =
      newRecord.feasibility === 'can_produce' ? 'قابل تولید' : 'غیرقابل تولید';

    if (editingRecordId) {
      setRecords((prev) =>
        prev.map((item) => (item.id === editingRecordId ? newRecord : item))
      );
      syncWrite(cloudUpsertOrder(newRecord));
      recordActivity({
        category: 'commercial',
        sectionLabel: 'بازرگانی / برنامه ریزی تولید',
        actionType: 'update',
        actionTitle: 'ویرایش دستور تولید',
        entityLabel: `کد ${productCodeFa}`,
        description: `ویرایش دستور تولید مشتری «${newRecord.pdfData.headerSpecs.customerName}» (${newRecord.pdfData.headerSpecs.cartonName}) — وضعیت: ${feasibilityFa} (${newRecord.subOption})، تاریخ نیاز: ${toPersianDigits(newRecord.customerRequiredDate)}.`,
      });
      showToast(
        `برنامه‌ریزی دستور تولید ${productCodeFa} به‌روزرسانی شد.`
      );
    } else {
      setRecords((prev) => [newRecord, ...prev]);
      syncWrite(cloudUpsertOrder(newRecord));
      recordActivity({
        category: 'commercial',
        sectionLabel: 'بازرگانی / برنامه ریزی تولید',
        actionType: 'create',
        actionTitle: 'ثبت دستور تولید جدید',
        entityLabel: `کد ${productCodeFa}`,
        description: `ثبت دستور تولید مشتری «${newRecord.pdfData.headerSpecs.customerName}» (${newRecord.pdfData.headerSpecs.cartonName}) — وضعیت: ${feasibilityFa} (${newRecord.subOption})، تاریخ نیاز: ${toPersianDigits(newRecord.customerRequiredDate)}.`,
      });
      showToast(
        `برنامه‌ریزی دستور تولید ${productCodeFa} ثبت شد.`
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
    const targetRecord = records.find((item) => item.id === recordId);
    setRecords((prev) => prev.filter((item) => item.id !== recordId));
    syncWrite(cloudDeleteOrder(recordId));
    if (editingRecordId === recordId) {
      setEditingRecordId(null);
      setDraft(createEmptyDraft());
      setExtractionMethodLabel(null);
    }
    recordActivity({
      category: 'commercial',
      sectionLabel: 'بازرگانی / برنامه ریزی تولید',
      actionType: 'delete',
      actionTitle: 'حذف دستور تولید',
      entityLabel: targetRecord
        ? `کد ${toPersianDigits(targetRecord.pdfData.headerSpecs.productCode)}`
        : recordId,
      description: targetRecord
        ? `دستور تولید مشتری «${targetRecord.pdfData.headerSpecs.customerName}» (${targetRecord.pdfData.headerSpecs.cartonName}) از لیست برنامه‌ریزی تولید حذف شد.`
        : 'یک دستور تولید از لیست برنامه‌ریزی تولید حذف شد.',
    });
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
    const existingRecord = managementRecords.find((item) => item.orderId === order.id);
    const updatedMgmtRecord: PlanningManagementRecord = existingRecord
      ? {
          ...existingRecord,
          orderSnapshot: order,
          stage,
          selectedMachines: [...selectedMachines],
          updatedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
        }
      : {
          id: `mgmt-${Date.now()}`,
          orderId: order.id,
          orderSnapshot: order,
          stage,
          selectedMachines: [...selectedMachines],
          updatedAt: `۱۴۰۵/۰۹/۱۵ - ${timeFa}`,
        };

    setManagementRecords((prev) =>
      existingRecord
        ? prev.map((item) => (item.orderId === order.id ? updatedMgmtRecord : item))
        : [updatedMgmtRecord, ...prev]
    );
    syncWrite(cloudUpsertManagementRecord(updatedMgmtRecord));

    const productCodeFa = toPersianDigits(order.pdfData.headerSpecs.productCode);
    const machinesLabel = selectedMachines.join('، ');
    if (existingRecord) {
      const stageChanged = existingRecord.stage !== stage;
      recordActivity({
        category: 'planning',
        sectionLabel: 'برنامه ریزی / مدیریت برنامه ریزی',
        actionType: stageChanged ? 'stage_change' : 'update',
        actionTitle: stageChanged ? 'تغییر مرحله و ایستگاه‌های سفارش' : 'ویرایش ایستگاه‌های سفارش',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${order.pdfData.headerSpecs.customerName}» — مرحله: «${existingRecord.stage}» به «${stage}» | ایستگاه‌ها (${toPersianDigits(selectedMachines.length)}): ${machinesLabel}.`,
      });
    } else {
      recordActivity({
        category: 'planning',
        sectionLabel: 'برنامه ریزی / مدیریت برنامه ریزی',
        actionType: 'create',
        actionTitle: 'تخصیص ایستگاه‌ها و ارجاع سفارش',
        entityLabel: `کد ${productCodeFa}`,
        description: `سفارش مشتری «${order.pdfData.headerSpecs.customerName}» به واحد «${stage}» ارجاع شد | ایستگاه‌ها (${toPersianDigits(selectedMachines.length)}): ${machinesLabel}.`,
      });
    }

    showToast(
      stage === 'پایان'
        ? `مدیریت برنامه‌ریزی سفارش ${productCodeFa} با وضعیت «پایان» ذخیره شد.`
        : `اطلاعات سفارش ${productCodeFa} به واحد «${stage}» ارسال شد.`
    );
  };

  const handleQuickUpdateManagementStage = (recordId: string, nextStage: ProductionStage) => {
    const targetRecord = managementRecords.find((item) => item.id === recordId);
    const updatedRecord = targetRecord
      ? { ...targetRecord, stage: nextStage, updatedAt: 'به‌روزرسانی موقعیت' }
      : null;
    setManagementRecords((prev) =>
      prev.map((item) =>
        item.id === recordId
          ? { ...item, stage: nextStage, updatedAt: 'به‌روزرسانی موقعیت' }
          : item
      )
    );
    if (updatedRecord) {
      syncWrite(cloudUpsertManagementRecord(updatedRecord));
    }
    recordActivity({
      category: 'planning',
      sectionLabel: 'برنامه ریزی / مدیریت برنامه ریزی',
      actionType: 'stage_change',
      actionTitle: 'تغییر سریع مرحله سفارش',
      entityLabel: targetRecord
        ? `کد ${toPersianDigits(targetRecord.orderSnapshot.pdfData.headerSpecs.productCode)}`
        : recordId,
      description: targetRecord
        ? `تغییر مرحله سفارش مشتری «${targetRecord.orderSnapshot.pdfData.headerSpecs.customerName}» از «${targetRecord.stage}» به «${nextStage}».`
        : `مرحله سفارش به «${nextStage}» تغییر یافت.`,
    });
    showToast(
      nextStage === 'پایان'
        ? 'موقعیت سفارش به «پایان» تغییر یافت.'
        : `سفارش به واحد «${nextStage}» منتقل و اطلاعات مربوطه ارسال شد.`
    );
  };

  const handleDeleteManagementRecord = (recordId: string) => {
    const targetRecord = managementRecords.find((item) => item.id === recordId);
    setManagementRecords((prev) => prev.filter((item) => item.id !== recordId));
    syncWrite(cloudDeleteManagementRecord(recordId));
    recordActivity({
      category: 'planning',
      sectionLabel: 'برنامه ریزی / مدیریت برنامه ریزی',
      actionType: 'delete',
      actionTitle: 'حذف تخصیص ایستگاه‌های سفارش',
      entityLabel: targetRecord
        ? `کد ${toPersianDigits(targetRecord.orderSnapshot.pdfData.headerSpecs.productCode)}`
        : recordId,
      description: targetRecord
        ? `تخصیص برنامه‌ریزی سفارش مشتری «${targetRecord.orderSnapshot.pdfData.headerSpecs.customerName}» (مرحله «${targetRecord.stage}») حذف شد.`
        : 'تخصیص ایستگاه‌های یک سفارش حذف شد.',
    });
    showToast('تخصیص ایستگاه‌های سفارش حذف شد.');
  };

  const getCurrentTimeFa = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `۱۴۰۵/۰۹/۱۵ - ${toPersianDigits(`${hh}:${mm}`)}`;
  };

  const handleSaveSheetExecution = (
    record: PlanningManagementRecord,
    execution: Omit<SheetUnitExecution, 'updatedAt'>,
    advanceToCarton = false
  ) => {
    const timestamp = getCurrentTimeFa();
    const productCodeFa = toPersianDigits(record.orderSnapshot.pdfData.headerSpecs.productCode);
    const customerName = record.orderSnapshot.pdfData.headerSpecs.customerName;
    const nextExec = {
      ...unitExecutions[record.orderId],
      sheet: { ...execution, updatedAt: timestamp },
    };
    setUnitExecutions((prev) => ({
      ...prev,
      [record.orderId]: nextExec,
    }));
    syncWrite(cloudUpsertUnitExecution(record.orderId, nextExec));

    if (advanceToCarton) {
      const nextMgmt = { ...record, stage: 'کارتن سازی' as const, updatedAt: timestamp };
      setManagementRecords((prev) =>
        prev.map((item) => (item.id === record.id ? nextMgmt : item))
      );
      syncWrite(cloudUpsertManagementRecord(nextMgmt));
      recordActivity({
        category: 'sheet',
        sectionLabel: 'ورق سازی / مدیریت ورق سازی',
        actionType: 'stage_change',
        actionTitle: 'تکمیل ورق‌سازی و ارجاع به کارتن‌سازی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — تولید: ${toPersianDigits(execution.producedSheetCount)} ورق، ضایعات: ${toPersianDigits(execution.wasteSheetCount)}، مسئول: ${execution.operatorName} — به واحد «کارتن سازی» ارجاع شد.`,
      });
      showToast('ورق‌سازی تکمیل و اطلاعات سفارش به واحد «کارتن سازی» ارسال شد.');
    } else {
      recordActivity({
        category: 'sheet',
        sectionLabel: 'ورق سازی / مدیریت ورق سازی',
        actionType: 'update',
        actionTitle: 'ثبت گزارش واحد ورق‌سازی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — وضعیت: «${execution.status}»، تولید: ${toPersianDigits(execution.producedSheetCount)} ورق، ضایعات: ${toPersianDigits(execution.wasteSheetCount)}، مسئول: ${execution.operatorName}.`,
      });
      showToast('گزارش واحد ورق‌سازی ذخیره شد.');
    }
  };

  const handleSaveCartonExecution = (
    record: PlanningManagementRecord,
    execution: Omit<CartonUnitExecution, 'updatedAt'>,
    advanceToCommercialApproval = false
  ) => {
    const timestamp = getCurrentTimeFa();
    const productCodeFa = toPersianDigits(record.orderSnapshot.pdfData.headerSpecs.productCode);
    const customerName = record.orderSnapshot.pdfData.headerSpecs.customerName;
    const nextExec = {
      ...unitExecutions[record.orderId],
      carton: { ...execution, updatedAt: timestamp },
    };
    setUnitExecutions((prev) => ({
      ...prev,
      [record.orderId]: nextExec,
    }));
    syncWrite(cloudUpsertUnitExecution(record.orderId, nextExec));

    if (advanceToCommercialApproval) {
      const nextMgmt = { ...record, stage: 'تاییدیه بازرگانی' as const, updatedAt: timestamp };
      setManagementRecords((prev) =>
        prev.map((item) => (item.id === record.id ? nextMgmt : item))
      );
      syncWrite(cloudUpsertManagementRecord(nextMgmt));
      recordActivity({
        category: 'carton',
        sectionLabel: 'کارتن سازی / مدیریت کارتن سازی',
        actionType: 'stage_change',
        actionTitle: 'تکمیل کارتن‌سازی و ارسال به تاییدیه بازرگانی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — تولید: ${toPersianDigits(execution.producedCartonCount)} عدد، پالت: ${toPersianDigits(execution.packedPalletCount)}، سرپرست: ${execution.supervisorName} — جهت چک نهایی به «تاییدیه بازرگانی» ارسال شد.`,
      });
      showToast(
        'کارتن‌سازی تکمیل و سفارش جهت چک نهایی و تاییدیه ارسال به «بازرگانی / تاییدیه سفارش» ارسال شد.'
      );
    } else {
      recordActivity({
        category: 'carton',
        sectionLabel: 'کارتن سازی / مدیریت کارتن سازی',
        actionType: 'update',
        actionTitle: 'ثبت گزارش واحد کارتن‌سازی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — وضعیت: «${execution.status}»، ایستگاه‌های تکمیل‌شده: ${toPersianDigits(execution.completedMachines.length)}، تولید: ${toPersianDigits(execution.producedCartonCount)} عدد، سرپرست: ${execution.supervisorName}.`,
      });
      showToast('گزارش واحد کارتن‌سازی ذخیره شد.');
    }
  };

  const handleSaveCommercialApproval = (
    record: PlanningManagementRecord,
    execution: Omit<CommercialApprovalExecution, 'updatedAt'>,
    action: CommercialApprovalAction
  ) => {
    const timestamp = getCurrentTimeFa();
    const productCodeFa = toPersianDigits(record.orderSnapshot.pdfData.headerSpecs.productCode);
    const customerName = record.orderSnapshot.pdfData.headerSpecs.customerName;
    const nextExec = {
      ...unitExecutions[record.orderId],
      commercialApproval: { ...execution, updatedAt: timestamp },
    };
    setUnitExecutions((prev) => ({
      ...prev,
      [record.orderId]: nextExec,
    }));
    syncWrite(cloudUpsertUnitExecution(record.orderId, nextExec));

    if (action === 'approve_to_shipping') {
      const nextMgmt = { ...record, stage: 'ارسال' as const, updatedAt: timestamp };
      setManagementRecords((prev) =>
        prev.map((item) => (item.id === record.id ? nextMgmt : item))
      );
      syncWrite(cloudUpsertManagementRecord(nextMgmt));
      recordActivity({
        category: 'approval',
        sectionLabel: 'بازرگانی / تاییدیه سفارش',
        actionType: 'approve',
        actionTitle: 'صدور تاییدیه نهایی و ارجاع به ارسال',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — تاییدکننده: ${execution.approverName} (${toPersianDigits(execution.approvalDate)}) — چک نهایی تکمیل و سفارش به واحد «ارسال» منتقل شد.`,
      });
      showToast('تاییدیه نهایی ارسال صادر شد و سفارش جهت ارسال بار به واحد «ارسال» منتقل گردید.');
    } else if (action === 'return_to_carton') {
      const nextMgmt = { ...record, stage: 'کارتن سازی' as const, updatedAt: timestamp };
      setManagementRecords((prev) =>
        prev.map((item) => (item.id === record.id ? nextMgmt : item))
      );
      syncWrite(cloudUpsertManagementRecord(nextMgmt));
      recordActivity({
        category: 'approval',
        sectionLabel: 'بازرگانی / تاییدیه سفارش',
        actionType: 'stage_change',
        actionTitle: 'بازگشت سفارش به کارتن‌سازی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — بررسی‌کننده: ${execution.approverName} — سفارش جهت اصلاح و بازبینی مجدد به واحد «کارتن سازی» بازگردانده شد.`,
      });
      showToast('سفارش جهت بازبینی مجدد به واحد «کارتن سازی» بازگردانده شد.');
    } else {
      recordActivity({
        category: 'approval',
        sectionLabel: 'بازرگانی / تاییدیه سفارش',
        actionType: 'update',
        actionTitle: 'ذخیره بررسی نهایی بازرگانی',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${customerName}» — وضعیت: «${execution.status}»، بررسی‌کننده: ${execution.approverName}.`,
      });
      showToast('گزارش بررسی نهایی بازرگانی ذخیره شد.');
    }
  };

  const handleSaveShippingExecution = (
    record: PlanningManagementRecord,
    execution: Omit<ShippingUnitExecution, 'updatedAt'>,
    completeOrder = false
  ) => {
    const timestamp = getCurrentTimeFa();
    const finalShipping: ShippingUnitExecution = {
      ...execution,
      status: completeOrder ? 'تحویل مشتری شد' : execution.status,
      updatedAt: timestamp,
    };

    if (completeOrder) {
      const linkedOrder =
        records.find((item) => item.id === record.orderId) ?? record.orderSnapshot;
      const productCodeFa = toPersianDigits(linkedOrder.pdfData.headerSpecs.productCode);
      const existingUnitExec = unitExecutions[record.orderId] ?? {};
      const archivedRecord: CompletedOrderRecord = {
        id: `done-${record.orderId}-${Date.now()}`,
        order: linkedOrder,
        managementRecord: {
          ...record,
          orderSnapshot: linkedOrder,
          stage: 'پایان',
          updatedAt: timestamp,
        },
        unitExecution: {
          ...existingUnitExec,
          shipping: finalShipping,
        },
        completedAt: timestamp,
      };

      setCompletedOrders((prev) => [archivedRecord, ...prev]);
      setRecords((prev) => prev.filter((item) => item.id !== record.orderId));
      setManagementRecords((prev) => prev.filter((item) => item.orderId !== record.orderId));
      setUnitExecutions((prev) => {
        const next = { ...prev };
        delete next[record.orderId];
        return next;
      });
      syncWrite(cloudCreateCompletedOrder(archivedRecord));
      syncWrite(cloudDeleteOrder(record.orderId));
      syncWrite(cloudDeleteManagementRecord(record.id));
      syncWrite(cloudDeleteUnitExecution(record.orderId));

      if (editingRecordId === record.orderId) {
        setEditingRecordId(null);
        setDraft(createEmptyDraft());
        setExtractionMethodLabel(null);
      }
      if (pendingManagementOrderId === record.orderId) {
        setPendingManagementOrderId(null);
      }

      recordActivity({
        category: 'shipping',
        sectionLabel: 'ارسال / مدیریت ارسال',
        actionType: 'complete',
        actionTitle: 'تحویل نهایی بار و بایگانی سفارش',
        entityLabel: `کد ${productCodeFa}`,
        description: `مشتری «${linkedOrder.pdfData.headerSpecs.customerName}» — راننده: ${execution.driverName}، پلاک: ${toPersianDigits(execution.vehiclePlate)}، بارنامه: ${toPersianDigits(execution.waybillNumber)}، تعداد ارسالی: ${toPersianDigits(execution.shippedQty)} — در «سفارشات پایان یافته» بایگانی شد.`,
      });

      showToast(
        `سفارش ${productCodeFa} تحویل شد، از بخش‌های اجرایی حذف گردید و در «بازرگانی / سفارشات پایان یافته» بایگانی شد.`
      );
      return;
    }

    const productCodeFa = toPersianDigits(record.orderSnapshot.pdfData.headerSpecs.productCode);
    const nextExec = {
      ...unitExecutions[record.orderId],
      shipping: finalShipping,
    };
    setUnitExecutions((prev) => ({
      ...prev,
      [record.orderId]: nextExec,
    }));
    syncWrite(cloudUpsertUnitExecution(record.orderId, nextExec));
    recordActivity({
      category: 'shipping',
      sectionLabel: 'ارسال / مدیریت ارسال',
      actionType: 'update',
      actionTitle: 'ثبت گزارش بارگیری و ارسال',
      entityLabel: `کد ${productCodeFa}`,
      description: `مشتری «${record.orderSnapshot.pdfData.headerSpecs.customerName}» — وضعیت: «${execution.status}»، راننده: ${execution.driverName}، بارنامه: ${toPersianDigits(execution.waybillNumber)}، تعداد: ${toPersianDigits(execution.shippedQty)}.`,
    });
    showToast('اطلاعات ارسال و بارگیری ذخیره شد.');
  };

  const unifiedCommercialOrders = React.useMemo(
    () =>
      buildUnifiedCommercialOrders({
        records,
        managementRecords,
        completedOrders,
        teams: commercialTeams,
        metaMap: orderCommercialMeta,
        rule: commissionRule,
      }),
    [records, managementRecords, completedOrders, commercialTeams, orderCommercialMeta, commissionRule]
  );

  const handleSaveCommercialTeam = (
    team: Omit<CommercialTeam, 'createdAt' | 'updatedAt'>,
    isEdit: boolean
  ) => {
    const timestamp = getCurrentTimeFa();
    const existingTeam = commercialTeams.find((item) => item.id === team.id);
    const savedTeam: CommercialTeam = isEdit && existingTeam
      ? { ...existingTeam, ...team, updatedAt: timestamp }
      : { ...team, createdAt: timestamp, updatedAt: timestamp };
    setCommercialTeams((prev) =>
      isEdit
        ? prev.map((item) => (item.id === team.id ? savedTeam : item))
        : [savedTeam, ...prev]
    );
    syncWrite(cloudUpsertCommercialTeam(savedTeam));
    recordActivity({
      category: 'commercial_management',
      sectionLabel: 'مدیریت بازرگانی / تیم‌بندی بازرگانی',
      actionType: isEdit ? 'update' : 'create',
      actionTitle: isEdit ? 'ویرایش تیم بازرگانی' : 'ایجاد تیم بازرگانی جدید',
      entityLabel: team.name,
      description: `${isEdit ? 'ویرایش' : 'ایجاد'} تیم «${team.name}» با ${toPersianDigits(team.members.length)} عضو (${team.isActive ? 'فعال' : 'غیرفعال'}).`,
    });
    showToast(
      isEdit
        ? `تیم بازرگانی «${team.name}» به‌روزرسانی شد.`
        : `تیم بازرگانی «${team.name}» با موفقیت ایجاد شد.`
    );
  };

  const handleDeleteCommercialTeam = (teamId: string) => {
    const target = commercialTeams.find((item) => item.id === teamId);
    const affectedMetas: OrderCommercialMeta[] = [];
    setCommercialTeams((prev) => prev.filter((item) => item.id !== teamId));
    setOrderCommercialMeta((prev) => {
      const next: OrderCommercialMetaMap = {};
      for (const [key, val] of Object.entries(prev)) {
        if (val.teamId === teamId) {
          const cleared: OrderCommercialMeta = { ...val, teamId: '', repMemberId: undefined };
          next[key] = cleared;
          affectedMetas.push(cleared);
        } else {
          next[key] = val;
        }
      }
      return next;
    });
    syncWrite(cloudDeleteCommercialTeam(teamId));
    for (const clearedMeta of affectedMetas) {
      syncWrite(cloudUpsertOrderCommercialMeta(clearedMeta));
    }
    recordActivity({
      category: 'commercial_management',
      sectionLabel: 'مدیریت بازرگانی / تیم‌بندی بازرگانی',
      actionType: 'delete',
      actionTitle: 'حذف تیم بازرگانی',
      entityLabel: target?.name ?? teamId,
      description: target
        ? `تیم بازرگانی «${target.name}» حذف شد.`
        : 'یک تیم بازرگانی از سامانه حذف شد.',
    });
    showToast('تیم بازرگانی مورد نظر حذف شد.');
  };

  const handleSaveCommissionRule = (nextRule: CommissionRuleConfig) => {
    const timestamp = getCurrentTimeFa();
    const savedRule = { ...nextRule, updatedAt: timestamp };
    setCommissionRule(savedRule);
    syncWrite(cloudSaveCommissionRule(savedRule));
    const baseLabel =
      nextRule.calculationBase === 'amount'
        ? 'مبلغ سفارش'
        : nextRule.calculationBase === 'area_m2'
          ? 'متراژ ورق'
          : 'تیراژ کارتن';
    const modeLabel = nextRule.mode === 'flat' ? 'نرخ ثابت' : 'پله‌ای';
    recordActivity({
      category: 'commercial_management',
      sectionLabel: 'مدیریت بازرگانی / قوانین و محاسبه پورسانت',
      actionType: 'update',
      actionTitle: 'به‌روزرسانی قوانین پورسانت',
      entityLabel: `${baseLabel} / ${modeLabel}`,
      description: `مبنای محاسبه: ${baseLabel}، روش: ${modeLabel}، پاداش سرپرست: ${toPersianDigits(nextRule.teamLeadBonusPercent)}٪.`,
    });
    showToast('قوانین و فرمول محاسبه پورسانت ذخیره و اعمال شد.');
  };

  const handleSaveOrderCommercialMeta = (
    orderId: string,
    meta: Omit<OrderCommercialMeta, 'orderId' | 'updatedAt'>
  ) => {
    const timestamp = getCurrentTimeFa();
    const orderInfo = unifiedCommercialOrders.find((o) => o.orderId === orderId);
    const team = meta.teamId ? commercialTeams.find((t) => t.id === meta.teamId) : undefined;
    const savedMeta: OrderCommercialMeta = {
      orderId,
      ...meta,
      updatedAt: timestamp,
    };
    setOrderCommercialMeta((prev) => ({
      ...prev,
      [orderId]: savedMeta,
    }));
    syncWrite(cloudUpsertOrderCommercialMeta(savedMeta));
    const productCodeFa = orderInfo ? toPersianDigits(orderInfo.productCode) : orderId;
    recordActivity({
      category: 'commercial_management',
      sectionLabel: 'مدیریت بازرگانی / قوانین و محاسبه پورسانت',
      actionType: 'update',
      actionTitle: 'تخصیص تیم و مبلغ سفارش',
      entityLabel: `کد ${productCodeFa}`,
      description: `تیم: ${team?.name ?? 'بدون تیم'}، کارشناس: ${meta.repName || '-'}، مبلغ ثبت‌شده: ${formatTomanFa(meta.orderAmountToman)}.`,
    });
    showToast(`تخصیص تجاری سفارش ${productCodeFa} ذخیره شد.`);
  };

  const buildCurrentBackupPayload = async (note?: string): Promise<SiteBackupPayload> => {
    const activeMembers =
      authMode === 'local'
        ? listLocalMembers()
        : members.length > 0
          ? members
          : currentUser
            ? [currentUser]
            : [];

    return createSiteBackupPayload({
      records,
      managementRecords,
      unitExecutions,
      completedOrders,
      members: activeMembers,
      activityLogs,
      commercialTeams,
      commissionRule,
      orderCommercialMeta,
      darkMode,
      createdBy: {
        username: currentUser?.username ?? 'admin',
        fullName: currentUser?.fullName ?? 'مدیر سامانه',
      },
      createdAtFa: getCurrentTimeFa(),
      note,
    });
  };

  const appendSnapshot = (
    payload: SiteBackupPayload,
    label: string,
    isAutoSafety = false
  ) => {
    const snap: SiteBackupSnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      isAutoSafety,
      createdAt: payload.createdAt,
      createdAtFa: payload.createdAtFa,
      sizeBytes: estimateJsonByteSize(payload),
      payload,
    };
    setBackupSnapshots((prev) => trimSnapshotsList([snap, ...prev]));
  };

  const handleDownloadJsonBackup = async (note?: string) => {
    const payload = await buildCurrentBackupPayload(note);
    triggerJsonBackupDownload(payload);
    appendSnapshot(payload, note?.trim() || 'پشتیبان کامل (دانلودشده)');
    recordActivity({
      category: 'backup',
      sectionLabel: 'مدیر سامانه / پشتیبان‌گیری اطلاعات',
      actionType: 'backup_restore',
      actionTitle: 'دریافت فایل پشتیبان JSON',
      description: `فایل پشتیبان کامل اطلاعات سامانه دانلود و در تاریخچه ثبت شد${note?.trim() ? ` (یادداشت: «${note.trim()}»)` : ''}.`,
    });
    showToast('فایل پشتیبان کامل سایت با موفقیت دانلود و در تاریخچه ثبت شد.');
  };

  const handleSaveLocalSnapshot = async (label?: string) => {
    const resolvedLabel = label?.trim() || 'نقطه بازیابی دستی';
    const payload = await buildCurrentBackupPayload(label);
    appendSnapshot(payload, resolvedLabel);
    recordActivity({
      category: 'backup',
      sectionLabel: 'مدیر سامانه / پشتیبان‌گیری اطلاعات',
      actionType: 'backup_restore',
      actionTitle: 'ذخیره نقطه بازیابی سریع',
      entityLabel: resolvedLabel,
      description: `نقطه بازیابی سریع با برچسب «${resolvedLabel}» در سامانه ذخیره شد.`,
    });
    showToast('نقطه بازیابی سریع با موفقیت در سامانه ذخیره شد.');
  };

  const handleExportFullExcel = async () => {
    const payload = await buildCurrentBackupPayload('خروجی اکسل جامع');
    exportFullSiteExcelReport(payload);
    recordActivity({
      category: 'backup',
      sectionLabel: 'مدیر سامانه / پشتیبان‌گیری اطلاعات',
      actionType: 'backup_restore',
      actionTitle: 'دریافت خروجی اکسل جامع',
      description: 'فایل اکسل چندشیتی شامل تمامی اطلاعات سامانه آماده و دانلود شد.',
    });
    showToast('فایل اکسل جامع تمامی بخش‌های سایت آماده و دانلود شد.');
  };

  const handleRestoreBackup = async (
    payload: SiteBackupPayload
  ): Promise<{ ok: boolean; summary?: string; warning?: string; error?: string }> => {
    if (!currentUser || !hasPagePermission(currentUser, 'system_backup')) {
      return { ok: false, error: 'شما مجوز بازیابی اطلاعات سامانه را ندارید.' };
    }

    // 1. Save automatic safety snapshot before overwriting current state
    const safetyPayload = await buildCurrentBackupPayload('پشتیبان ایمن پیش از بازیابی');
    appendSnapshot(safetyPayload, 'پشتیبان ایمن پیش از بازیابی', true);

    // 2. Restore operational site data
    setRecords(payload.data.records);
    setManagementRecords(payload.data.managementRecords);
    setUnitExecutions(payload.data.unitExecutions);
    setCompletedOrders(payload.data.completedOrders);
    setDarkMode(payload.data.settings.darkMode);
    setEditingRecordId(null);
    setPendingManagementOrderId(null);
    setDraft(createEmptyDraft());
    setExtractionMethodLabel(null);
    setValidationErrors([]);

    // Restore activity logs from backup if present, then prepend this restore event
    const restoreLogEntry = createActivityLogEntry({
      category: 'backup',
      sectionLabel: 'مدیر سامانه / پشتیبان‌گیری اطلاعات',
      actionType: 'backup_restore',
      actionTitle: 'بازیابی اطلاعات سامانه از پشتیبان',
      entityLabel: payload.createdAtFa,
      description: `بازیابی ${toPersianDigits(payload.counts.records)} سفارش فعال، ${toPersianDigits(payload.counts.managementRecords)} برنامه‌ریزی و ${toPersianDigits(payload.counts.completedOrders)} سفارش پایان‌یافته از پشتیبان تاریخ ${payload.createdAtFa}.`,
      actor: currentUser,
    });
    if (Array.isArray(payload.data.activityLogs)) {
      const restoredLogs = payload.data.activityLogs.filter(isValidActivityLogEntry);
      setActivityLogs(prependActivityLog(restoredLogs, restoreLogEntry));
    } else {
      setActivityLogs((prev) => prependActivityLog(prev, restoreLogEntry));
    }

    if (Array.isArray(payload.data.commercialTeams)) {
      setCommercialTeams(payload.data.commercialTeams.filter(isValidCommercialTeam));
    }
    if (payload.data.commissionRule && isValidCommissionRule(payload.data.commissionRule)) {
      setCommissionRule(payload.data.commissionRule);
    }
    if (payload.data.orderCommercialMeta && typeof payload.data.orderCommercialMeta === 'object') {
      setOrderCommercialMeta(payload.data.orderCommercialMeta);
    }

    // 3. Safely sync existing member profiles/permissions without touching passwords
    let memberWarning: string | undefined;
    if (payload.data.members.length > 0) {
      if (authMode === 'local') {
        const res = restoreLocalMemberProfiles(payload.data.members, currentUser.role);
        setMembers(res.members);
        const updatedMe = res.members.find((m) => m.id === currentUser.id);
        if (updatedMe) setCurrentUser(updatedMe);
        if (res.unmatchedUsernames.length > 0) {
          memberWarning = `توجه: کاربران (${res.unmatchedUsernames.join('، ')}) در سامانه فعلی وجود نداشتند و به دلیل حفظ امنیت رمز عبور، لازم است در بخش «مدیریت اعضا» مجدداً تعریف شوند.`;
        }
      } else if (authToken) {
        try {
          const res = await fetch('/api/admin/backup/members/restore', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ members: payload.data.members }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              members?: AuthUser[];
              unmatchedUsernames?: string[];
            };
            if (Array.isArray(data.members)) {
              setMembers(data.members);
              const updatedMe = data.members.find((m) => m.id === currentUser.id);
              if (updatedMe) setCurrentUser(updatedMe);
            }
            if (Array.isArray(data.unmatchedUsernames) && data.unmatchedUsernames.length > 0) {
              memberWarning = `توجه: کاربران (${data.unmatchedUsernames.join('، ')}) در سرور فعلی وجود نداشتند و برای حفظ امنیت رمز عبور، می‌توانید در «مدیریت اعضا» آن‌ها را تعریف کنید.`;
            }
          }
        } catch {
          memberWarning = 'داده‌های عملیاتی سایت بازیابی شد اما همگام‌سازی سطح دسترسی اعضا با سرور انجام نشد.';
        }
      }
    }

    const summary = `بازیابی با موفقیت انجام شد: ${toPersianDigits(payload.counts.records)} سفارش فعال، ${toPersianDigits(payload.counts.managementRecords)} برنامه‌ریزی و ${toPersianDigits(payload.counts.completedOrders)} سفارش پایان‌یافته بازگردانی شدند.`;
    showToast('اطلاعات سامانه با موفقیت بازیابی شد.');
    return { ok: true, summary, warning: memberWarning };
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    const targetSnap = backupSnapshots.find((item) => item.id === snapshotId);
    setBackupSnapshots((prev) => prev.filter((item) => item.id !== snapshotId));
    recordActivity({
      category: 'backup',
      sectionLabel: 'مدیر سامانه / پشتیبان‌گیری اطلاعات',
      actionType: 'delete',
      actionTitle: 'حذف نقطه بازیابی',
      entityLabel: targetSnap?.label ?? snapshotId,
      description: targetSnap
        ? `نقطه بازیابی «${targetSnap.label}» (${targetSnap.createdAtFa}) حذف شد.`
        : 'یک نقطه بازیابی از تاریخچه حذف شد.',
    });
    showToast('نقطه بازیابی مورد نظر حذف شد.');
  };

  const currentBackupCounts = React.useMemo(
    () => ({
      records: records.length,
      managementRecords: managementRecords.length,
      unitExecutions: Object.keys(unitExecutions).length,
      completedOrders: completedOrders.length,
      members: members.length,
    }),
    [records.length, managementRecords.length, unitExecutions, completedOrders.length, members.length]
  );

  const estimatedDataSizeBytes = React.useMemo(
    () =>
      estimateJsonByteSize({
        records,
        managementRecords,
        unitExecutions,
        completedOrders,
        members,
        activityLogs,
        commercialTeams,
        commissionRule,
        orderCommercialMeta,
      }),
    [
      records,
      managementRecords,
      unitExecutions,
      completedOrders,
      members,
      activityLogs,
      commercialTeams,
      commissionRule,
      orderCommercialMeta,
    ]
  );

  const pageItemKeys = React.useMemo<Record<ActiveMenuPage, string[]>>(
    () => ({
      member_management: members.map((m) => m.id),
      system_backup: backupSnapshots.map((s) => s.id),
      activity_logs: activityLogs.map((l) => l.id),
      commercial_dashboard: unifiedCommercialOrders.map((o) => `${o.orderId}:${o.statusKind}`),
      commercial_teams: commercialTeams.map((t) => t.id),
      commercial_commissions: unifiedCommercialOrders
        .filter((o) => o.isEligible)
        .map((o) => o.orderId),
      production_planning: records.map((r) => r.id),
      order_approval: getRecordsForUnitStage(managementRecords, 'تاییدیه بازرگانی').map(
        (r) => `${r.id}:${r.updatedAt}`
      ),
      completed_orders: completedOrders.map((c) => c.id),
      planning_dashboard: records.map((r) => r.id),
      planning_management: managementRecords.map((m) => `${m.id}:${m.stage}`),
      sheet_management: getRecordsForUnitStage(managementRecords, 'ورق سازی').map(
        (r) => `${r.id}:${r.updatedAt}`
      ),
      carton_management: getRecordsForUnitStage(managementRecords, 'کارتن سازی').map(
        (r) => `${r.id}:${r.updatedAt}`
      ),
      shipping_management: getRecordsForUnitStage(managementRecords, 'ارسال').map(
        (r) => `${r.id}:${r.updatedAt}`
      ),
    }),
    [
      members,
      backupSnapshots,
      activityLogs,
      unifiedCommercialOrders,
      commercialTeams,
      records,
      managementRecords,
      completedOrders,
    ]
  );

  React.useEffect(() => {
    if (!currentUser) return;
    if (!hasPagePermission(currentUser, activePage)) return;
    setSeenSidebarItems((prev) =>
      markPageItemsAsSeen(prev, currentUser.id, activePage, pageItemKeys[activePage])
    );
  }, [currentUser, activePage, pageItemKeys]);

  const sidebarUnreadCounts = React.useMemo(
    () =>
      computeAllUnreadCounts(
        pageItemKeys,
        currentUser ? seenSidebarItems[currentUser.id] : undefined,
        activePage
      ),
    [pageItemKeys, currentUser, seenSidebarItems, activePage]
  );

  if (authStatusLoading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#FAFAFA] text-sm font-bold text-[#64748B] dark:bg-[#0F172A] dark:text-slate-300">
        در حال بارگذاری سامانه...
      </div>
    );
  }

  if (!authToken || !currentUser) {
    if (needsAdminSetup) {
      return (
        <AdminSetupView
          authMode={authMode}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onSetupAdmin={handleSetupAdmin}
          onAuthenticated={handleAuthenticated}
        />
      );
    }

    return (
      <LoginView
        authMode={authMode}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onLogin={handleLoginSubmit}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const handleSelectPageSafe = (page: ActiveMenuPage) => {
    if (hasPagePermission(currentUser, page)) {
      setSeenSidebarItems((prev) =>
        markPageItemsAsSeen(prev, currentUser.id, page, pageItemKeys[page])
      );
      setActivePage(page);
    } else {
      showToast('شما مجوز دسترسی به این بخش را ندارید.');
    }
  };

  const handleOpenOrderInManagement = (orderId: string) => {
    if (!hasPagePermission(currentUser, 'planning_management')) {
      showToast('شما مجوز دسترسی به بخش «مدیریت برنامه ریزی» را ندارید.');
      return;
    }
    setPendingManagementOrderId(orderId);
    setSeenSidebarItems((prev) =>
      markPageItemsAsSeen(
        prev,
        currentUser.id,
        'planning_management',
        pageItemKeys.planning_management
      )
    );
    setActivePage('planning_management');
  };

  const canAccessActivePage = hasPagePermission(currentUser, activePage);

  return (
    <div className="flex min-h-screen w-full bg-[#FAFAFA] text-[#1E293B] dark:bg-[#0F172A] dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        activePage={activePage}
        onSelectPage={handleSelectPageSafe}
        currentUser={currentUser}
        unreadCounts={sidebarUnreadCounts}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          onToggleSidebar={handleToggleSidebar}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          activePage={activePage}
          currentUser={currentUser}
          onLogout={handleLogout}
          cloudSyncNode={
            <CloudSyncButton
              authReady={firebaseAuthReady}
              firebaseUser={firebaseUser}
              cloudAccess={cloudAccess}
              cloudSyncing={cloudSyncing}
              localCounts={{
                orders: records.length,
                managementRecords: managementRecords.length,
                unitExecutions: Object.keys(unitExecutions).length,
                completedOrders: completedOrders.length,
                commercialTeams: commercialTeams.length,
                orderCommercialMeta: Object.keys(orderCommercialMeta).length,
                activityLogs: activityLogs.length,
              }}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onMigrateLocalToCloud={handleMigrateLocalToCloud}
            />
          }
        />

        <main className="flex-1 p-4 sm:p-6">
          {!canAccessActivePage ? (
            <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs dark:border-rose-500/30 dark:bg-[#162033]">
              <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
              <h2 className="mt-3 text-base font-extrabold text-slate-900 dark:text-white">
                عدم دسترسی به این بخش
              </h2>
              <p className="mt-1.5 text-xs text-[#64748B] dark:text-slate-400">
                حساب کاربری شما مجوز مشاهده این بخش را ندارد. برای تغییر سطح دسترسی با مدیر سامانه هماهنگ کنید.
              </p>
            </div>
          ) : activePage === 'member_management' ? (
            <MemberManagementView
              currentUser={currentUser}
              members={members}
              isLoading={membersLoading}
              onCreateMember={handleCreateMember}
              onUpdateMember={handleUpdateMember}
              onDeleteMember={handleDeleteMember}
            />
          ) : activePage === 'system_backup' ? (
            <SystemBackupView
              currentCounts={currentBackupCounts}
              estimatedSizeBytes={estimatedDataSizeBytes}
              snapshots={backupSnapshots}
              onDownloadJsonBackup={handleDownloadJsonBackup}
              onSaveLocalSnapshot={handleSaveLocalSnapshot}
              onExportFullExcel={handleExportFullExcel}
              onRestoreBackup={handleRestoreBackup}
              onDeleteSnapshot={handleDeleteSnapshot}
            />
          ) : activePage === 'activity_logs' ? (
            <ActivityLogsView logs={activityLogs} />
          ) : activePage === 'commercial_dashboard' ? (
            <CommercialManagementDashboardView
              unifiedOrders={unifiedCommercialOrders}
              teams={commercialTeams}
              rule={commissionRule}
              canAccessTeams={hasPagePermission(currentUser, 'commercial_teams')}
              canAccessCommissions={hasPagePermission(currentUser, 'commercial_commissions')}
              onNavigateToTeams={() => handleSelectPageSafe('commercial_teams')}
              onNavigateToCommissions={() => handleSelectPageSafe('commercial_commissions')}
            />
          ) : activePage === 'commercial_teams' ? (
            <CommercialTeamsView
              teams={commercialTeams}
              systemMembers={members}
              currentUser={currentUser}
              onSaveTeam={handleSaveCommercialTeam}
              onDeleteTeam={handleDeleteCommercialTeam}
            />
          ) : activePage === 'commercial_commissions' ? (
            <CommercialCommissionsView
              unifiedOrders={unifiedCommercialOrders}
              teams={commercialTeams}
              rule={commissionRule}
              onSaveRule={handleSaveCommissionRule}
              onSaveOrderMeta={handleSaveOrderCommercialMeta}
            />
          ) : activePage === 'planning_dashboard' ? (
            <PlanningDashboardView
              orders={records}
              managementRecords={managementRecords}
              canAccessManagement={hasPagePermission(currentUser, 'planning_management')}
              canAccessProductionPlanning={hasPagePermission(currentUser, 'production_planning')}
              onOpenOrderInManagement={handleOpenOrderInManagement}
              onNavigateToPlanningManagement={() => handleSelectPageSafe('planning_management')}
              onNavigateToProductionPlanning={() => handleSelectPageSafe('production_planning')}
            />
          ) : activePage === 'planning_management' ? (
            <PlanningManagementView
              orders={records}
              managementRecords={managementRecords}
              initialOrderId={pendingManagementOrderId}
              onConsumeInitialOrder={() => setPendingManagementOrderId(null)}
              onSaveManagementRecord={handleSaveManagementRecord}
              onQuickUpdateManagementStage={handleQuickUpdateManagementStage}
              onDeleteManagementRecord={handleDeleteManagementRecord}
              onNavigateToProductionPlanning={() => handleSelectPageSafe('production_planning')}
            />
          ) : activePage === 'sheet_management' ? (
            <SheetMakingManagementView
              orders={records}
              managementRecords={managementRecords}
              unitExecutions={unitExecutions}
              onSaveSheetExecution={handleSaveSheetExecution}
              onNavigateToPlanningManagement={() => handleSelectPageSafe('planning_management')}
            />
          ) : activePage === 'carton_management' ? (
            <CartonMakingManagementView
              orders={records}
              managementRecords={managementRecords}
              unitExecutions={unitExecutions}
              onSaveCartonExecution={handleSaveCartonExecution}
              onNavigateToPlanningManagement={() => handleSelectPageSafe('planning_management')}
            />
          ) : activePage === 'shipping_management' ? (
            <ShippingManagementView
              orders={records}
              managementRecords={managementRecords}
              unitExecutions={unitExecutions}
              onSaveShippingExecution={handleSaveShippingExecution}
              onNavigateToPlanningManagement={() => handleSelectPageSafe('planning_management')}
            />
          ) : activePage === 'order_approval' ? (
            <CommercialOrderApprovalView
              orders={records}
              managementRecords={managementRecords}
              unitExecutions={unitExecutions}
              currentUserFullName={currentUser.fullName}
              onSaveCommercialApproval={handleSaveCommercialApproval}
              onNavigateToProductionPlanning={() => handleSelectPageSafe('production_planning')}
            />
          ) : activePage === 'completed_orders' ? (
            <CompletedOrdersView completedOrders={completedOrders} />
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
                managementRecords={managementRecords}
                unitExecutions={unitExecutions}
                activeRecordId={editingRecordId}
                onSelectForEdit={handleSelectForEdit}
                onDeleteRecord={handleDeleteRecord}
              />
            </div>
          )}
        </main>

        <footer className="border-t border-[#EEEEEE] bg-white px-6 py-3.5 text-center text-xs text-[#8D9EB5] dark:border-slate-800 dark:bg-[#162033]">
          کارتن محمد — سامانه جامع بازرگانی، برنامه‌ریزی، تولید و ارسال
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
