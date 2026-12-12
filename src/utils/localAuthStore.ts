import type { AuthUser, PermissionKey } from '../types/productionPlanning';
import { ALL_PERMISSION_KEYS } from './planningLogic';

const LOCAL_AUTH_STORAGE_KEY = 'kartonyar_local_auth_v1';
const PBKDF2_ITERATIONS = 120_000;
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;
const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSION_KEYS);

interface StoredLocalMember extends AuthUser {
  passwordHash: string;
}

interface LocalAuthStorePayload {
  members: StoredLocalMember[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function getCryptoApi(): Crypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API در این مرورگر در دسترس نیست.');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPasswordLocal(password: string): Promise<string> {
  const cryptoApi = getCryptoApi();
  const salt = new Uint8Array(16);
  cryptoApi.getRandomValues(salt);

  const encoder = new TextEncoder();
  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await cryptoApi.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  const hashBytes = new Uint8Array(derivedBits);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(hashBytes)}`;
}

export async function verifyPasswordLocal(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;

  const iterations = Number(parts[1]);
  const salt = hexToBytes(parts[2]);
  const expectedBytes = hexToBytes(parts[3]);
  if (!Number.isFinite(iterations) || iterations < 10_000 || !salt || !expectedBytes) {
    return false;
  }

  try {
    const cryptoApi = getCryptoApi();
    const encoder = new TextEncoder();
    const keyMaterial = await cryptoApi.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );

    const derivedBits = await cryptoApi.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: new Uint8Array(salt),
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      expectedBytes.length * 8
    );

    return constantTimeEqual(new Uint8Array(derivedBits), expectedBytes);
  } catch {
    return false;
  }
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function isValidUsername(raw: string): boolean {
  return USERNAME_REGEX.test(normalizeUsername(raw));
}

function sanitizePermissions(input: unknown): PermissionKey[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<PermissionKey>();
  for (const item of input) {
    if (typeof item === 'string' && VALID_PERMISSION_SET.has(item)) {
      unique.add(item as PermissionKey);
    }
  }
  return Array.from(unique);
}

function toPublicUser(member: StoredLocalMember): AuthUser {
  return {
    id: member.id,
    username: member.username,
    fullName: member.fullName,
    role: member.role,
    permissions: [...member.permissions],
    isActive: member.isActive,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}

function generateLocalId(prefix: string): string {
  const cryptoApi = getCryptoApi();
  if (typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`;
  }
  const bytes = new Uint8Array(12);
  cryptoApi.getRandomValues(bytes);
  return `${prefix}-${bytesToHex(bytes)}`;
}

function readLocalMembers(storage: StorageLike | null = getDefaultStorage()): StoredLocalMember[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LOCAL_AUTH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<LocalAuthStorePayload>;
    if (!Array.isArray(parsed.members)) return [];
    return parsed.members.filter(
      (item): item is StoredLocalMember =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.username === 'string' &&
        typeof item.passwordHash === 'string'
    );
  } catch {
    return [];
  }
}

function writeLocalMembers(
  members: StoredLocalMember[],
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  const payload: LocalAuthStorePayload = { members };
  storage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify(payload));
}

export function needsLocalAdminSetup(storage: StorageLike | null = getDefaultStorage()): boolean {
  const members = readLocalMembers(storage);
  return !members.some((m) => m.role === 'admin');
}

export async function claimLocalInitialAdmin(
  input: { username: string; password: string; fullName?: string },
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ ok: true; user: AuthUser; token: string } | { ok: false; error: string }> {
  const members = readLocalMembers(storage);
  if (members.some((m) => m.role === 'admin')) {
    return {
      ok: false,
      error: 'حساب مدیر سامانه قبلاً تعریف شده است. لطفاً از صفحه ورود استفاده کنید.',
    };
  }

  const username = normalizeUsername(input.username ?? '');
  if (!isValidUsername(username)) {
    return {
      ok: false,
      error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر (حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط) باشد.',
    };
  }

  const password = input.password ?? '';
  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      error: 'رمز عبور مدیر سامانه باید حداقل ۶ کاراکتر باشد.',
    };
  }

  const fullName = (input.fullName ?? '').trim() || 'مدیر سامانه';
  const now = new Date().toISOString();
  const passwordHash = await hashPasswordLocal(password);

  const adminRecord: StoredLocalMember = {
    id: generateLocalId('admin'),
    username,
    fullName: fullName.slice(0, 80),
    passwordHash,
    role: 'admin',
    permissions: [...ALL_PERMISSION_KEYS],
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  writeLocalMembers([adminRecord, ...members], storage);
  return {
    ok: true,
    user: toPublicUser(adminRecord),
    token: generateLocalId('local-session'),
  };
}

export async function authenticateLocalUser(
  rawUsername: string,
  rawPassword: string,
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ ok: true; user: AuthUser; token: string } | { ok: false; error: string }> {
  const username = normalizeUsername(rawUsername ?? '');
  const password = rawPassword ?? '';
  if (!username || !password) {
    return { ok: false, error: 'نام کاربری و رمز عبور را وارد کنید.' };
  }

  const members = readLocalMembers(storage);
  const member = members.find((m) => m.username === username);
  if (!member) {
    return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
  }

  const matches = await verifyPasswordLocal(password, member.passwordHash);
  if (!matches) {
    return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
  }

  if (!member.isActive) {
    return { ok: false, error: 'حساب کاربری شما غیرفعال شده است. با مدیر سامانه تماس بگیرید.' };
  }

  return {
    ok: true,
    user: toPublicUser(member),
    token: generateLocalId('local-session'),
  };
}

export function listLocalMembers(storage: StorageLike | null = getDefaultStorage()): AuthUser[] {
  return readLocalMembers(storage).map(toPublicUser);
}

export async function createLocalMember(
  input: {
    fullName: string;
    username: string;
    password: string;
    permissions: PermissionKey[];
    isActive: boolean;
  },
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ ok: true; member: AuthUser } | { ok: false; error: string }> {
  const username = normalizeUsername(input.username ?? '');
  if (!isValidUsername(username)) {
    return {
      ok: false,
      error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر (حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط) باشد.',
    };
  }

  const members = readLocalMembers(storage);
  if (members.some((m) => m.username === username)) {
    return {
      ok: false,
      error: 'این نام کاربری قبلاً ثبت شده است. نام کاربری دیگری انتخاب کنید.',
    };
  }

  const password = input.password ?? '';
  if (password.length < 6 || password.length > 128) {
    return {
      ok: false,
      error: 'رمز عبور کاربر باید بین ۶ تا ۱۲۸ کاراکتر باشد.',
    };
  }

  const fullName = (input.fullName ?? '').trim();
  if (!fullName || fullName.length > 80) {
    return { ok: false, error: 'وارد کردن نام و نام خانوادگی کاربر الزامی است.' };
  }

  const permissions = sanitizePermissions(input.permissions);
  if (permissions.length === 0) {
    return { ok: false, error: 'حداقل یک دسترسی (چک‌باکس) برای کاربر انتخاب کنید.' };
  }

  const now = new Date().toISOString();
  const record: StoredLocalMember = {
    id: generateLocalId('usr'),
    username,
    fullName,
    passwordHash: await hashPasswordLocal(password),
    role: 'member',
    permissions,
    isActive: input.isActive !== false,
    createdAt: now,
    updatedAt: now,
  };

  writeLocalMembers([record, ...members], storage);
  return { ok: true, member: toPublicUser(record) };
}

export async function updateLocalMember(
  memberId: string,
  input: {
    fullName: string;
    username: string;
    password?: string;
    permissions: PermissionKey[];
    isActive: boolean;
  },
  actingUserRole: 'admin' | 'member',
  storage: StorageLike | null = getDefaultStorage()
): Promise<{ ok: true; member: AuthUser } | { ok: false; error: string }> {
  const members = readLocalMembers(storage);
  const idx = members.findIndex((m) => m.id === memberId);
  if (idx === -1) {
    return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };
  }

  const current = members[idx];
  if (current.role === 'admin' && actingUserRole !== 'admin') {
    return { ok: false, error: 'فقط مدیر کل سامانه مجاز به ویرایش حساب مدیر سامانه است.' };
  }

  const nextUsername = normalizeUsername(input.username ?? current.username);
  if (!isValidUsername(nextUsername)) {
    return {
      ok: false,
      error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر (حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط) باشد.',
    };
  }

  if (members.some((m) => m.id !== memberId && m.username === nextUsername)) {
    return { ok: false, error: 'این نام کاربری قبلاً توسط عضو دیگری استفاده شده است.' };
  }

  const nextFullName = (input.fullName ?? current.fullName).trim();
  if (!nextFullName || nextFullName.length > 80) {
    return { ok: false, error: 'نام و نام خانوادگی کاربر معتبر نیست.' };
  }

  let nextPasswordHash = current.passwordHash;
  if (typeof input.password === 'string' && input.password.length > 0) {
    if (input.password.length < 6 || input.password.length > 128) {
      return { ok: false, error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' };
    }
    nextPasswordHash = await hashPasswordLocal(input.password);
  }

  let nextPermissions = sanitizePermissions(input.permissions);
  if (current.role === 'admin') {
    if (!nextPermissions.includes('member_management')) {
      nextPermissions = ['member_management', ...nextPermissions];
    }
    if (!nextPermissions.includes('system_backup')) {
      nextPermissions = [...nextPermissions, 'system_backup'];
    }
    if (!nextPermissions.includes('activity_logs')) {
      nextPermissions = [...nextPermissions, 'activity_logs'];
    }
  } else if (nextPermissions.length === 0) {
    return { ok: false, error: 'حداقل یک دسترسی (چک‌باکس) برای کاربر انتخاب کنید.' };
  }

  const updated: StoredLocalMember = {
    ...current,
    username: nextUsername,
    fullName: nextFullName,
    passwordHash: nextPasswordHash,
    permissions: nextPermissions,
    isActive: current.role === 'admin' ? true : input.isActive,
    updatedAt: new Date().toISOString(),
  };

  members[idx] = updated;
  writeLocalMembers(members, storage);
  return { ok: true, member: toPublicUser(updated) };
}

export function deleteLocalMember(
  memberId: string,
  actingUserId: string,
  storage: StorageLike | null = getDefaultStorage()
): { ok: true } | { ok: false; error: string } {
  const members = readLocalMembers(storage);
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };
  }
  if (target.role === 'admin') {
    return { ok: false, error: 'حذف حساب اصلی مدیر سامانه مجاز نیست.' };
  }
  if (target.id === actingUserId) {
    return { ok: false, error: 'امکان حذف حساب کاربری فعال خودتان وجود ندارد.' };
  }

  writeLocalMembers(
    members.filter((m) => m.id !== memberId),
    storage
  );
  return { ok: true };
}

export function restoreLocalMemberProfiles(
  incomingProfiles: readonly AuthUser[],
  actingUserRole: 'admin' | 'member',
  storage: StorageLike | null = getDefaultStorage()
): { updatedCount: number; unmatchedUsernames: string[]; members: AuthUser[] } {
  const members = readLocalMembers(storage);
  let updatedCount = 0;
  const unmatchedUsernames: string[] = [];
  const now = new Date().toISOString();

  for (const profile of incomingProfiles) {
    const normalized = normalizeUsername(profile.username);
    if (!isValidUsername(normalized)) continue;

    const idx = members.findIndex(
      (m) => m.id === profile.id || m.username === normalized
    );
    if (idx === -1) {
      if (profile.role !== 'admin') {
        unmatchedUsernames.push(normalized);
      }
      continue;
    }

    const current = members[idx];
    if (current.role === 'admin' && actingUserRole !== 'admin') {
      continue;
    }

    const nextFullName = profile.fullName.trim().slice(0, 80) || current.fullName;
    let nextPermissions = sanitizePermissions(profile.permissions);
    if (current.role === 'admin') {
      nextPermissions = [...ALL_PERMISSION_KEYS];
    } else if (nextPermissions.length === 0) {
      nextPermissions = current.permissions;
    }

    members[idx] = {
      ...current,
      fullName: nextFullName,
      permissions: nextPermissions,
      isActive: current.role === 'admin' ? true : Boolean(profile.isActive),
      updatedAt: now,
    };
    updatedCount += 1;
  }

  if (updatedCount > 0) {
    writeLocalMembers(members, storage);
  }

  return {
    updatedCount,
    unmatchedUsernames,
    members: members.map(toPublicUser),
  };
}
