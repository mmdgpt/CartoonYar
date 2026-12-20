import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  isQuotaExceededError,
} from '../lib/firebase';
import type {
  ActivityLogEntry,
  CommercialTeam,
  CommissionRuleConfig,
  CompletedOrderRecord,
  OrderCommercialMeta,
  OrderCommercialMetaMap,
  PlanningManagementRecord,
  ProductionPlanRecord,
  UnitExecutionMap,
  UnitExecutionRecord,
} from '../types/productionPlanning';
import { isValidActivityLogEntry } from './activityLogUtils';
import {
  isValidCommercialTeam,
  isValidCommissionRule,
} from './commercialManagementUtils';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  clampNumber,
  emailToMemberDocId,
  isFirebaseDocIdSafe,
  isValidEmailAddress,
  sanitizeDocId,
  stripUndefinedForFirestore,
  truncateStr,
} from './cloudSyncHelpers';

export type CloudAccessRole = 'none' | 'unauthorized' | 'admin' | 'member';

export interface WorkspaceMemberRecord {
  id: string;
  email: string;
  fullName: string;
  role: 'admin' | 'member';
  isActive: boolean;
  addedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedWorkspaceSnapshotData {
  records?: ProductionPlanRecord[];
  managementRecords?: PlanningManagementRecord[];
  unitExecutions?: UnitExecutionMap;
  completedOrders?: CompletedOrderRecord[];
  commercialTeams?: CommercialTeam[];
  commissionRule?: CommissionRuleConfig;
  orderCommercialMeta?: OrderCommercialMetaMap;
  activityLogs?: ActivityLogEntry[];
}

export interface LocalWorkspaceMigrationPayload {
  records: ProductionPlanRecord[];
  managementRecords: PlanningManagementRecord[];
  unitExecutions: UnitExecutionMap;
  completedOrders: CompletedOrderRecord[];
  commercialTeams: CommercialTeam[];
  commissionRule: CommissionRuleConfig;
  orderCommercialMeta: OrderCommercialMetaMap;
  activityLogs: ActivityLogEntry[];
}

export interface MigrationResult {
  uploaded: number;
  skipped: number;
  error?: string;
}

// Track known cloud document IDs so updates use targeted updateDoc without overwriting createdByUid/createdAtTs
const knownCloudDocIds = new Map<string, Set<string>>();

function markKnown(collectionName: string, id: string): void {
  let set = knownCloudDocIds.get(collectionName);
  if (!set) {
    set = new Set<string>();
    knownCloudDocIds.set(collectionName, set);
  }
  set.add(id);
}

function unmarkKnown(collectionName: string, id: string): void {
  knownCloudDocIds.get(collectionName)?.delete(id);
}

function isKnown(collectionName: string, id: string): boolean {
  return Boolean(knownCloudDocIds.get(collectionName)?.has(id));
}

export function clearKnownCloudCache(): void {
  knownCloudDocIds.clear();
}

function requireVerifiedUid(): string {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error('لطفاً ابتدا با حساب گوگل تاییدشده وارد همگام‌سازی ابری شوید.');
  }
  return user.uid;
}

function safeDocId(raw: string, fallbackPrefix: string): string {
  return isFirebaseDocIdSafe(raw) ? raw : sanitizeDocId(raw, fallbackPrefix);
}

function stripAuditFields<T>(raw: DocumentData): T {
  const clone = { ...raw };
  delete clone.createdByUid;
  delete clone.updatedByUid;
  delete clone.createdAtTs;
  delete clone.updatedAtTs;
  return clone as T;
}

function buildOrderPayload(record: ProductionPlanRecord, docId: string) {
  const clean = stripUndefinedForFirestore({
    id: docId,
    sourceFileName: truncateStr(record.sourceFileName, 240),
    extractedAt: truncateStr(record.extractedAt, 80),
    pdfData: record.pdfData,
    customerRequiredDate: truncateStr(record.customerRequiredDate, 60),
    feasibility: record.feasibility === 'cannot_produce' ? 'cannot_produce' : 'can_produce',
    subOption: truncateStr(record.subOption, 80),
    statusTone:
      record.statusTone === 'amber' || record.statusTone === 'red' ? record.statusTone : 'green',
    coordinationNotes: truncateStr(record.coordinationNotes, 2000),
    stage: record.stage,
    updatedAt: truncateStr(record.updatedAt, 80),
  });
  return clean;
}

function buildManagementPayload(record: PlanningManagementRecord, docId: string) {
  const validStages = ['ورق سازی', 'کارتن سازی', 'تاییدیه بازرگانی', 'ارسال', 'پایان'] as const;
  const stage = validStages.includes(record.stage) ? record.stage : 'ورق سازی';
  return stripUndefinedForFirestore({
    id: docId,
    orderId: safeDocId(record.orderId, 'ord'),
    orderSnapshot: record.orderSnapshot,
    stage,
    selectedMachines: Array.isArray(record.selectedMachines)
      ? record.selectedMachines.slice(0, 30).map((m) => String(m))
      : [],
    updatedAt: truncateStr(record.updatedAt, 80),
  });
}

function buildUnitExecutionPayload(orderId: string, exec: UnitExecutionRecord, docId: string) {
  return stripUndefinedForFirestore({
    orderId: docId || safeDocId(orderId, 'ord'),
    sheet: exec.sheet,
    carton: exec.carton,
    commercialApproval: exec.commercialApproval,
    shipping: exec.shipping,
  });
}

function buildCompletedOrderPayload(record: CompletedOrderRecord, docId: string) {
  return stripUndefinedForFirestore({
    id: docId,
    order: record.order,
    managementRecord: record.managementRecord,
    unitExecution: record.unitExecution ?? {},
    completedAt: truncateStr(record.completedAt, 80),
  });
}

function buildCommercialTeamPayload(team: CommercialTeam, docId: string) {
  return stripUndefinedForFirestore({
    id: docId,
    name: truncateStr(team.name.trim() || 'تیم جدید', 120),
    description: truncateStr(team.description, 500),
    isActive: Boolean(team.isActive),
    members: Array.isArray(team.members) ? team.members.slice(0, 50) : [],
    createdAt: truncateStr(team.createdAt, 80),
    updatedAt: truncateStr(team.updatedAt, 80),
  });
}

function buildCommissionRulePayload(rule: CommissionRuleConfig) {
  return stripUndefinedForFirestore({
    calculationBase:
      rule.calculationBase === 'area_m2' || rule.calculationBase === 'quantity'
        ? rule.calculationBase
        : 'amount',
    mode: rule.mode === 'tiered' ? 'tiered' : 'flat',
    bracketMode: rule.bracketMode === 'progressive' ? 'progressive' : 'whole',
    flatRate: clampNumber(rule.flatRate, 0, 1_000_000_000, 0),
    tiers: Array.isArray(rule.tiers) ? rule.tiers.slice(0, 20) : [],
    eligibleOrders:
      rule.eligibleOrders === 'approved_and_completed' || rule.eligibleOrders === 'all_orders'
        ? rule.eligibleOrders
        : 'completed_only',
    splitStrategy:
      rule.splitStrategy === 'equal_split' || rule.splitStrategy === 'direct_rep'
        ? rule.splitStrategy
        : 'team_custom_shares',
    teamLeadBonusPercent: clampNumber(rule.teamLeadBonusPercent, 0, 100, 0),
    updatedAt: truncateStr(rule.updatedAt, 80),
  });
}

function buildOrderCommercialMetaPayload(meta: OrderCommercialMeta, docId: string) {
  return stripUndefinedForFirestore({
    orderId: docId,
    teamId: truncateStr(meta.teamId, 128),
    repMemberId: meta.repMemberId ? truncateStr(meta.repMemberId, 128) : undefined,
    repName: meta.repName ? truncateStr(meta.repName, 120) : undefined,
    orderAmountToman: clampNumber(meta.orderAmountToman, 0, 100_000_000_000_000, 0),
    notes: meta.notes ? truncateStr(meta.notes, 1000) : undefined,
    updatedAt: truncateStr(meta.updatedAt, 80),
  });
}

function buildActivityLogPayload(entry: ActivityLogEntry, docId: string) {
  return stripUndefinedForFirestore({
    id: docId,
    timestampIso: truncateStr(entry.timestampIso || new Date().toISOString(), 60),
    timestampFa: truncateStr(entry.timestampFa || '-', 80),
    actorId: truncateStr(entry.actorId || 'system', 128),
    actorName: truncateStr(entry.actorName || 'کاربر', 120),
    actorUsername: truncateStr(entry.actorUsername || 'user', 80),
    actorRole: entry.actorRole === 'admin' ? 'admin' : 'member',
    category: entry.category,
    sectionLabel: truncateStr(entry.sectionLabel || 'سامانه', 160),
    actionType: entry.actionType,
    actionTitle: truncateStr(entry.actionTitle || 'عملیات', 160),
    description: truncateStr(entry.description || '-', 1200),
    entityLabel: entry.entityLabel ? truncateStr(entry.entityLabel, 160) : undefined,
  });
}

async function upsertVersionedDoc(
  collectionName: string,
  docId: string,
  mutableFields: Record<string, unknown>,
  createOnlyFields: Record<string, unknown> = {}
): Promise<void> {
  const uid = requireVerifiedUid();
  const path = `${collectionName}/${docId}`;
  const ref = doc(db, collectionName, docId);

  let exists = isKnown(collectionName, docId);
  if (!exists) {
    try {
      const snap = await getDoc(ref);
      exists = snap.exists();
      if (exists) markKnown(collectionName, docId);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  if (exists) {
    try {
      await updateDoc(ref, {
        ...mutableFields,
        updatedByUid: uid,
        updatedAtTs: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ...createOnlyFields,
        ...mutableFields,
        createdByUid: uid,
        updatedByUid: uid,
        createdAtTs: serverTimestamp(),
        updatedAtTs: serverTimestamp(),
      });
      markKnown(collectionName, docId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function checkCloudAccess(user: User | null): Promise<CloudAccessRole> {
  if (!user) return 'none';
  if (!user.email || !user.emailVerified) return 'unauthorized';

  const normalizedEmail = user.email.trim().toLowerCase();
  if (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL) {
    return 'admin';
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return 'admin';
    }
  } catch (err) {
    if (isQuotaExceededError(err)) throw err;
    // Ignore denied read if not admin
  }

  const memberDocId = emailToMemberDocId(normalizedEmail);
  try {
    const memberSnap = await getDoc(doc(db, 'workspaceMembers', memberDocId));
    if (memberSnap.exists()) {
      const data = memberSnap.data() as Partial<WorkspaceMemberRecord>;
      if (data.isActive === true) {
        return data.role === 'admin' ? 'admin' : 'member';
      }
    }
    return 'unauthorized';
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `workspaceMembers/${memberDocId}`);
  }
}

export async function listWorkspaceMembers(): Promise<WorkspaceMemberRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'workspaceMembers'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        email: String(data.email ?? ''),
        fullName: String(data.fullName ?? ''),
        role: data.role === 'admin' ? 'admin' : 'member',
        isActive: data.isActive === true,
        addedByUid: String(data.addedByUid ?? ''),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workspaceMembers');
  }
}

export async function upsertWorkspaceMember(params: {
  email: string;
  fullName: string;
  role: 'admin' | 'member';
  isActive: boolean;
}): Promise<{ ok: boolean; error?: string; memberId?: string }> {
  const email = params.email.trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    return { ok: false, error: 'لطفاً یک نشانی ایمیل گوگل معتبر وارد کنید.' };
  }
  const fullName = truncateStr(params.fullName.trim(), 120);
  if (!fullName) {
    return { ok: false, error: 'نام همکار را وارد کنید.' };
  }

  const uid = requireVerifiedUid();
  const memberId = emailToMemberDocId(email);
  const ref = doc(db, 'workspaceMembers', memberId);
  const path = `workspaceMembers/${memberId}`;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        email,
        fullName,
        role: params.role === 'admin' ? 'admin' : 'member',
        isActive: Boolean(params.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email,
        fullName,
        role: params.role === 'admin' ? 'admin' : 'member',
        isActive: Boolean(params.isActive),
        addedByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true, memberId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteWorkspaceMember(memberId: string): Promise<void> {
  const path = `workspaceMembers/${memberId}`;
  try {
    await deleteDoc(doc(db, 'workspaceMembers', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- CRUD Sync Helpers ---
export async function cloudUpsertOrder(record: ProductionPlanRecord): Promise<void> {
  const docId = safeDocId(record.id, 'plan');
  const full = buildOrderPayload(record, docId);
  const { id: _id, ...mutable } = full;
  await upsertVersionedDoc('orders', docId, mutable, { id: _id });
}

export async function cloudDeleteOrder(orderId: string): Promise<void> {
  const docId = safeDocId(orderId, 'plan');
  try {
    await deleteDoc(doc(db, 'orders', docId));
    unmarkKnown('orders', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${docId}`);
  }
}

export async function cloudUpsertManagementRecord(
  record: PlanningManagementRecord
): Promise<void> {
  const docId = safeDocId(record.id, 'mgmt');
  const full = buildManagementPayload(record, docId);
  const { id, orderId, ...mutable } = full;
  await upsertVersionedDoc('managementRecords', docId, mutable, { id, orderId });
}

export async function cloudDeleteManagementRecord(recordId: string): Promise<void> {
  const docId = safeDocId(recordId, 'mgmt');
  try {
    await deleteDoc(doc(db, 'managementRecords', docId));
    unmarkKnown('managementRecords', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `managementRecords/${docId}`);
  }
}

export async function cloudUpsertUnitExecution(
  orderId: string,
  exec: UnitExecutionRecord
): Promise<void> {
  const docId = safeDocId(orderId, 'ord');
  const full = buildUnitExecutionPayload(orderId, exec, docId);
  const { orderId: oid, ...mutable } = full;
  await upsertVersionedDoc('unitExecutions', docId, mutable, { orderId: oid });
}

export async function cloudDeleteUnitExecution(orderId: string): Promise<void> {
  const docId = safeDocId(orderId, 'ord');
  try {
    await deleteDoc(doc(db, 'unitExecutions', docId));
    unmarkKnown('unitExecutions', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `unitExecutions/${docId}`);
  }
}

export async function cloudCreateCompletedOrder(record: CompletedOrderRecord): Promise<void> {
  const uid = requireVerifiedUid();
  const docId = safeDocId(record.id, 'done');
  const full = buildCompletedOrderPayload(record, docId);
  const path = `completedOrders/${docId}`;
  try {
    await setDoc(doc(db, 'completedOrders', docId), {
      ...full,
      createdByUid: uid,
      updatedByUid: uid,
      createdAtTs: serverTimestamp(),
      updatedAtTs: serverTimestamp(),
    });
    markKnown('completedOrders', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function cloudUpsertCommercialTeam(team: CommercialTeam): Promise<void> {
  const docId = safeDocId(team.id, 'team');
  const full = buildCommercialTeamPayload(team, docId);
  const { id, createdAt, ...mutable } = full;
  await upsertVersionedDoc('commercialTeams', docId, mutable, { id, createdAt });
}

export async function cloudDeleteCommercialTeam(teamId: string): Promise<void> {
  const docId = safeDocId(teamId, 'team');
  try {
    await deleteDoc(doc(db, 'commercialTeams', docId));
    unmarkKnown('commercialTeams', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `commercialTeams/${docId}`);
  }
}

export async function cloudSaveCommissionRule(rule: CommissionRuleConfig): Promise<void> {
  const full = buildCommissionRulePayload(rule);
  await upsertVersionedDoc('appConfig', 'commissionRule', full);
}

export async function cloudUpsertOrderCommercialMeta(
  meta: OrderCommercialMeta
): Promise<void> {
  const docId = safeDocId(meta.orderId, 'ord');
  const full = buildOrderCommercialMetaPayload(meta, docId);
  const { orderId, ...mutable } = full;
  await upsertVersionedDoc('orderCommercialMeta', docId, mutable, { orderId });
}

export async function cloudAppendActivityLog(entry: ActivityLogEntry): Promise<void> {
  const uid = requireVerifiedUid();
  const docId = safeDocId(entry.id, 'log');
  const full = buildActivityLogPayload(entry, docId);
  const path = `activityLogs/${docId}`;
  try {
    await setDoc(doc(db, 'activityLogs', docId), {
      ...full,
      createdByUid: uid,
      createdAtTs: serverTimestamp(),
    });
    markKnown('activityLogs', docId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

/**
 * Attaches bounded real-time listeners to all shared operational collections.
 * Never writes inside snapshot callbacks.
 */
export function subscribeToSharedWorkspace(params: {
  onUpdate: (patch: SharedWorkspaceSnapshotData) => void;
  onError: (message: string) => void;
}): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const handleListenerError = (err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch {
      params.onError(
        isQuotaExceededError(err)
          ? 'سهمیه روزانه دیتابیس ابری پر شده است. داده‌ها فعلاً محلی ذخیره می‌شوند.'
          : 'خطا در دریافت به‌روزرسانی‌های ابری. لطفاً اتصال یا دسترسی حساب گوگل را بررسی کنید.'
      );
    }
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'orders'), limit(300)),
      (snap) => {
        const list: ProductionPlanRecord[] = [];
        for (const d of snap.docs) {
          markKnown('orders', d.id);
          list.push(stripAuditFields<ProductionPlanRecord>(d.data()));
        }
        list.sort((a, b) => (b.id > a.id ? 1 : -1));
        params.onUpdate({ records: list });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'orders')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'managementRecords'), limit(300)),
      (snap) => {
        const list: PlanningManagementRecord[] = [];
        for (const d of snap.docs) {
          markKnown('managementRecords', d.id);
          list.push(stripAuditFields<PlanningManagementRecord>(d.data()));
        }
        list.sort((a, b) => (b.id > a.id ? 1 : -1));
        params.onUpdate({ managementRecords: list });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'managementRecords')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'unitExecutions'), limit(300)),
      (snap) => {
        const map: UnitExecutionMap = {};
        for (const d of snap.docs) {
          markKnown('unitExecutions', d.id);
          const clean = stripAuditFields<UnitExecutionRecord & { orderId?: string }>(d.data());
          const orderId = clean.orderId || d.id;
          delete clean.orderId;
          map[orderId] = clean;
        }
        params.onUpdate({ unitExecutions: map });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'unitExecutions')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'completedOrders'), limit(200)),
      (snap) => {
        const list: CompletedOrderRecord[] = [];
        for (const d of snap.docs) {
          markKnown('completedOrders', d.id);
          list.push(stripAuditFields<CompletedOrderRecord>(d.data()));
        }
        list.sort((a, b) => (b.id > a.id ? 1 : -1));
        params.onUpdate({ completedOrders: list });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'completedOrders')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'commercialTeams'), limit(100)),
      (snap) => {
        const list: CommercialTeam[] = [];
        for (const d of snap.docs) {
          markKnown('commercialTeams', d.id);
          const clean = stripAuditFields<CommercialTeam>(d.data());
          if (isValidCommercialTeam(clean)) list.push(clean);
        }
        list.sort((a, b) => (b.id > a.id ? 1 : -1));
        params.onUpdate({ commercialTeams: list });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'commercialTeams')
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'appConfig', 'commissionRule'),
      (snap) => {
        if (!snap.exists()) return;
        markKnown('appConfig', 'commissionRule');
        const clean = stripAuditFields<CommissionRuleConfig>(snap.data());
        if (isValidCommissionRule(clean)) {
          params.onUpdate({ commissionRule: clean });
        }
      },
      (err) => handleListenerError(err, OperationType.GET, 'appConfig/commissionRule')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'orderCommercialMeta'), limit(400)),
      (snap) => {
        const map: OrderCommercialMetaMap = {};
        for (const d of snap.docs) {
          markKnown('orderCommercialMeta', d.id);
          const clean = stripAuditFields<OrderCommercialMeta>(d.data());
          const key = clean.orderId || d.id;
          map[key] = clean;
        }
        params.onUpdate({ orderCommercialMeta: map });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'orderCommercialMeta')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'activityLogs'), limit(200)),
      (snap) => {
        const list: ActivityLogEntry[] = [];
        for (const d of snap.docs) {
          markKnown('activityLogs', d.id);
          const clean = stripAuditFields<ActivityLogEntry>(d.data());
          if (isValidActivityLogEntry(clean)) list.push(clean);
        }
        list.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
        params.onUpdate({ activityLogs: list });
      },
      (err) => handleListenerError(err, OperationType.LIST, 'activityLogs')
    )
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

/**
 * Explicit user-initiated migration of local browser data into Firestore.
 * Skips document IDs that already exist in the cloud so newer edits on other devices are preserved.
 */
export async function migrateLocalStateToCloud(
  payload: LocalWorkspaceMigrationPayload
): Promise<MigrationResult> {
  const uid = requireVerifiedUid();
  let uploaded = 0;
  let skipped = 0;

  type PendingWrite = {
    collectionName: string;
    docId: string;
    data: Record<string, unknown>;
    isAuditLog?: boolean;
  };
  const ops: PendingWrite[] = [];

  for (const r of payload.records) {
    const docId = safeDocId(r.id, 'plan');
    if (isKnown('orders', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({ collectionName: 'orders', docId, data: buildOrderPayload(r, docId) });
  }

  for (const m of payload.managementRecords) {
    const docId = safeDocId(m.id, 'mgmt');
    if (isKnown('managementRecords', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'managementRecords',
      docId,
      data: buildManagementPayload(m, docId),
    });
  }

  for (const [orderId, exec] of Object.entries(payload.unitExecutions)) {
    const docId = safeDocId(orderId, 'ord');
    if (isKnown('unitExecutions', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'unitExecutions',
      docId,
      data: buildUnitExecutionPayload(orderId, exec, docId),
    });
  }

  for (const c of payload.completedOrders) {
    const docId = safeDocId(c.id, 'done');
    if (isKnown('completedOrders', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'completedOrders',
      docId,
      data: buildCompletedOrderPayload(c, docId),
    });
  }

  for (const t of payload.commercialTeams) {
    const docId = safeDocId(t.id, 'team');
    if (isKnown('commercialTeams', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'commercialTeams',
      docId,
      data: buildCommercialTeamPayload(t, docId),
    });
  }

  if (!isKnown('appConfig', 'commissionRule')) {
    ops.push({
      collectionName: 'appConfig',
      docId: 'commissionRule',
      data: buildCommissionRulePayload(payload.commissionRule),
    });
  } else {
    skipped += 1;
  }

  for (const [orderId, meta] of Object.entries(payload.orderCommercialMeta)) {
    const docId = safeDocId(orderId, 'ord');
    if (isKnown('orderCommercialMeta', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'orderCommercialMeta',
      docId,
      data: buildOrderCommercialMetaPayload(meta, docId),
    });
  }

  for (const log of payload.activityLogs.slice(0, 100)) {
    const docId = safeDocId(log.id, 'log');
    if (isKnown('activityLogs', docId)) {
      skipped += 1;
      continue;
    }
    ops.push({
      collectionName: 'activityLogs',
      docId,
      data: buildActivityLogPayload(log, docId),
      isAuditLog: true,
    });
  }

  // Commit in chunks well under Firestore's 500-write batch limit
  const CHUNK_SIZE = 300;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, item.collectionName, item.docId);
        if (item.isAuditLog) {
          batch.set(ref, {
            ...item.data,
            createdByUid: uid,
            createdAtTs: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            ...item.data,
            createdByUid: uid,
            updatedByUid: uid,
            createdAtTs: serverTimestamp(),
            updatedAtTs: serverTimestamp(),
          });
        }
      }
      await batch.commit();
      for (const item of chunk) {
        markKnown(item.collectionName, item.docId);
      }
      uploaded += chunk.length;
    }
    return { uploaded, skipped };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'batch_migration');
  }
}
