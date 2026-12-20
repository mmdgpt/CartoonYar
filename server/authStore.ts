import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ALL_PERMISSION_KEYS = [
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
] as const;

export type PermissionKey = (typeof ALL_PERMISSION_KEYS)[number];

export interface StoredMemberRecord {
  id: string;
  username: string;
  fullName: string;
  passwordHash: string;
  role: 'admin' | 'member';
  permissions: PermissionKey[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMemberRecord {
  id: string;
  username: string;
  fullName: string;
  role: 'admin' | 'member';
  permissions: PermissionKey[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AuthStoreFile {
  members: StoredMemberRecord[];
}

const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSION_KEYS);

// Session signing key from env or ephemeral CSPRNG fallback (never hardcoded)
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const ENV_ADMIN_ID = 'env-system-admin';
const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

const revokedTokens = new Map<string, number>();

function cleanupRevokedTokens() {
  const now = Date.now();
  for (const [jti, exp] of revokedTokens.entries()) {
    if (exp <= now) revokedTokens.delete(jti);
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function sanitizePermissions(input: unknown): PermissionKey[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<PermissionKey>();
  for (const item of input) {
    if (typeof item === 'string' && VALID_PERMISSION_SET.has(item)) {
      unique.add(item as PermissionKey);
    }
  }
  return Array.from(unique);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  return USERNAME_REGEX.test(normalizeUsername(raw));
}

export function toPublicMember(member: StoredMemberRecord): PublicMemberRecord {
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

interface TokenPayload {
  jti: string;
  sub: string;
  username: string;
  role: 'admin' | 'member';
  iat: number;
  exp: number;
}

export function signSessionToken(user: PublicMemberRecord): string {
  const now = Date.now();
  const payload: TokenPayload = {
    jti: crypto.randomBytes(16).toString('hex'),
    sub: user.id,
    username: user.username,
    role: user.role,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload || typeof payload.sub !== 'string' || typeof payload.exp !== 'number') {
      return null;
    }
    if (payload.exp <= Date.now()) {
      return null;
    }
    if (payload.jti && revokedTokens.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  cleanupRevokedTokens();
  const payload = verifySessionToken(token);
  if (payload?.jti) {
    revokedTokens.set(payload.jti, payload.exp);
  }
}

export class AuthStore {
  private filePath: string;
  private members: StoredMemberRecord[] = [];

  constructor(baseDir: string) {
    const dataDir = path.resolve(baseDir, 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'auth-store.json');
    this.load();
  }

  private load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.members = [];
        return;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreFile>;
      this.members = Array.isArray(parsed.members) ? parsed.members : [];
    } catch {
      this.members = [];
    }
  }

  private persist() {
    const tempPath = `${this.filePath}.tmp`;
    const payload: AuthStoreFile = { members: this.members };
    fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tempPath, this.filePath);
  }

  private getEnvAdminConfig(): { username: string; password: string } | null {
    const envPass = process.env.ADMIN_PASSWORD?.trim() ?? '';
    if (!envPass) return null;
    const envUser = normalizeUsername(process.env.ADMIN_USERNAME?.trim() || 'admin');
    return { username: envUser || 'admin', password: envPass };
  }

  public isEnvAdminConfigured(): boolean {
    return this.getEnvAdminConfig() !== null;
  }

  public hasClaimedAdmin(): boolean {
    return this.members.some((m) => m.role === 'admin');
  }

  public needsAdminSetup(): boolean {
    return !this.isEnvAdminConfigured() && !this.hasClaimedAdmin();
  }

  private buildEnvAdminPublicUser(username: string): PublicMemberRecord {
    const nowIso = new Date().toISOString();
    return {
      id: ENV_ADMIN_ID,
      username,
      fullName: 'مدیر کل سامانه',
      role: 'admin',
      permissions: [...ALL_PERMISSION_KEYS],
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  public claimInitialAdmin(input: {
    username: string;
    password: string;
    fullName?: string;
  }): { ok: true; user: PublicMemberRecord } | { ok: false; status: number; error: string } {
    if (!this.needsAdminSetup()) {
      return {
        ok: false,
        status: 409,
        error: 'حساب مدیر سامانه قبلاً راه‌اندازی شده است. لطفاً با نام کاربری و رمز عبور وارد شوید.',
      };
    }

    const username = normalizeUsername(input.username);
    if (!isValidUsername(username)) {
      return {
        ok: false,
        status: 400,
        error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و شامل حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.',
      };
    }

    const password = input.password ?? '';
    if (password.length < 6 || password.length > 128) {
      return {
        ok: false,
        status: 400,
        error: 'رمز عبور مدیر سامانه باید حداقل ۶ کاراکتر باشد.',
      };
    }

    const fullName = (input.fullName ?? '').trim() || 'مدیر سامانه';
    const now = new Date().toISOString();
    const adminRecord: StoredMemberRecord = {
      id: `admin-${crypto.randomUUID()}`,
      username,
      fullName: fullName.slice(0, 80),
      passwordHash: hashPassword(password),
      role: 'admin',
      permissions: [...ALL_PERMISSION_KEYS],
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    this.members.push(adminRecord);
    this.persist();
    return { ok: true, user: toPublicMember(adminRecord) };
  }

  public authenticate(
    rawUsername: string,
    rawPassword: string
  ): { ok: true; user: PublicMemberRecord } | { ok: false; error: string } {
    const username = normalizeUsername(rawUsername);
    const password = rawPassword ?? '';
    if (!username || !password) {
      return { ok: false, error: 'نام کاربری و رمز عبور را وارد کنید.' };
    }

    // Configured env admin always takes precedence over any claimed fallback admin
    const envAdmin = this.getEnvAdminConfig();
    if (envAdmin && timingSafeTextEqual(username, envAdmin.username)) {
      if (timingSafeTextEqual(password, envAdmin.password)) {
        return { ok: true, user: this.buildEnvAdminPublicUser(envAdmin.username) };
      }
      return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
    }

    const member = this.members.find((m) => m.username === username);
    if (!member) {
      // Constant-time dummy scrypt to reduce user enumeration timing side-channel
      crypto.scryptSync(password, 'kartonyar-dummy-salt', 64);
      return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
    }

    // If env admin is configured, it always overrides any claimed fallback admin hash
    if (envAdmin && member.role === 'admin') {
      return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
    }

    if (!verifyPassword(password, member.passwordHash)) {
      return { ok: false, error: 'نام کاربری یا رمز عبور اشتباه است.' };
    }

    if (!member.isActive) {
      return { ok: false, error: 'حساب کاربری شما غیرفعال شده است. با مدیر سامانه تماس بگیرید.' };
    }

    return { ok: true, user: toPublicMember(member) };
  }

  public resolveUserById(userId: string): PublicMemberRecord | null {
    const envAdmin = this.getEnvAdminConfig();
    if (userId === ENV_ADMIN_ID && envAdmin) {
      return this.buildEnvAdminPublicUser(envAdmin.username);
    }
    const found = this.members.find((m) => m.id === userId);
    if (!found || !found.isActive) return null;
    return toPublicMember(found);
  }

  public listMembers(): PublicMemberRecord[] {
    return this.members.map(toPublicMember);
  }

  public createMember(input: {
    username: string;
    password: string;
    fullName: string;
    permissions: unknown;
    isActive?: boolean;
  }): { ok: true; member: PublicMemberRecord } | { ok: false; status: number; error: string } {
    const username = normalizeUsername(input.username ?? '');
    if (!isValidUsername(username)) {
      return {
        ok: false,
        status: 400,
        error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر (حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط) باشد.',
      };
    }

    const envAdmin = this.getEnvAdminConfig();
    if (
      (envAdmin && envAdmin.username === username) ||
      this.members.some((m) => m.username === username)
    ) {
      return {
        ok: false,
        status: 409,
        error: 'این نام کاربری قبلاً ثبت شده است. نام کاربری دیگری انتخاب کنید.',
      };
    }

    const password = input.password ?? '';
    if (password.length < 6 || password.length > 128) {
      return {
        ok: false,
        status: 400,
        error: 'رمز عبور کاربر باید بین ۶ تا ۱۲۸ کاراکتر باشد.',
      };
    }

    const fullName = (input.fullName ?? '').trim();
    if (!fullName || fullName.length > 80) {
      return {
        ok: false,
        status: 400,
        error: 'وارد کردن نام و نام خانوادگی کاربر الزامی است.',
      };
    }

    const permissions = sanitizePermissions(input.permissions);
    if (permissions.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'حداقل یک دسترسی (چک‌باکس) برای کاربر انتخاب کنید.',
      };
    }

    const now = new Date().toISOString();
    const record: StoredMemberRecord = {
      id: `usr-${crypto.randomUUID()}`,
      username,
      fullName,
      passwordHash: hashPassword(password),
      role: 'member',
      permissions,
      isActive: input.isActive !== false,
      createdAt: now,
      updatedAt: now,
    };

    this.members.unshift(record);
    this.persist();
    return { ok: true, member: toPublicMember(record) };
  }

  public updateMember(
    memberId: string,
    input: {
      username?: string;
      password?: string;
      fullName?: string;
      permissions?: unknown;
      isActive?: boolean;
    },
    actingUserRole: 'admin' | 'member' = 'admin'
  ): { ok: true; member: PublicMemberRecord } | { ok: false; status: number; error: string } {
    const idx = this.members.findIndex((m) => m.id === memberId);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'کاربر مورد نظر یافت نشد.' };
    }

    const current = this.members[idx];
    if (current.role === 'admin' && actingUserRole !== 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'فقط مدیر کل سامانه مجاز به ویرایش حساب مدیر سامانه است.',
      };
    }
    const nextUsername =
      typeof input.username === 'string' ? normalizeUsername(input.username) : current.username;

    if (!isValidUsername(nextUsername)) {
      return {
        ok: false,
        status: 400,
        error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر (حروف انگلیسی، عدد، نقطه، خط تیره یا زیرخط) باشد.',
      };
    }

    const envAdmin = this.getEnvAdminConfig();
    if (
      (envAdmin && envAdmin.username === nextUsername && current.role !== 'admin') ||
      this.members.some((m) => m.id !== memberId && m.username === nextUsername)
    ) {
      return {
        ok: false,
        status: 409,
        error: 'این نام کاربری قبلاً توسط عضو دیگری استفاده شده است.',
      };
    }

    const nextFullName =
      typeof input.fullName === 'string' ? input.fullName.trim() : current.fullName;
    if (!nextFullName || nextFullName.length > 80) {
      return { ok: false, status: 400, error: 'نام و نام خانوادگی کاربر معتبر نیست.' };
    }

    let nextPasswordHash = current.passwordHash;
    if (typeof input.password === 'string' && input.password.length > 0) {
      if (input.password.length < 6 || input.password.length > 128) {
        return { ok: false, status: 400, error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.' };
      }
      nextPasswordHash = hashPassword(input.password);
    }

    let nextPermissions =
      input.permissions !== undefined ? sanitizePermissions(input.permissions) : current.permissions;

    // Ensure primary admin always keeps admin panel permissions & remains active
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
      return {
        ok: false,
        status: 400,
        error: 'حداقل یک دسترسی (چک‌باکس) برای کاربر انتخاب کنید.',
      };
    }

    const nextIsActive = current.role === 'admin' ? true : input.isActive ?? current.isActive;

    const updated: StoredMemberRecord = {
      ...current,
      username: nextUsername,
      fullName: nextFullName,
      passwordHash: nextPasswordHash,
      permissions: nextPermissions,
      isActive: nextIsActive,
      updatedAt: new Date().toISOString(),
    };

    this.members[idx] = updated;
    this.persist();
    return { ok: true, member: toPublicMember(updated) };
  }

  public deleteMember(
    memberId: string,
    actingUserId: string
  ): { ok: true } | { ok: false; status: number; error: string } {
    const target = this.members.find((m) => m.id === memberId);
    if (!target) {
      return { ok: false, status: 404, error: 'کاربر مورد نظر یافت نشد.' };
    }
    if (target.role === 'admin') {
      return { ok: false, status: 403, error: 'حذف حساب اصلی مدیر سامانه مجاز نیست.' };
    }
    if (target.id === actingUserId) {
      return { ok: false, status: 400, error: 'امکان حذف حساب کاربری فعال خودتان وجود ندارد.' };
    }
    this.members = this.members.filter((m) => m.id !== memberId);
    this.persist();
    return { ok: true };
  }

  public restoreMemberProfiles(
    incomingProfiles: unknown,
    actingUserRole: 'admin' | 'member'
  ):
    | {
        ok: true;
        updatedCount: number;
        unmatchedUsernames: string[];
        members: PublicMemberRecord[];
      }
    | { ok: false; status: number; error: string } {
    if (!Array.isArray(incomingProfiles) || incomingProfiles.length > 500) {
      return {
        ok: false,
        status: 400,
        error: 'فهرست اعضای فایل پشتیبان معتبر نیست.',
      };
    }

    let updatedCount = 0;
    const unmatchedUsernames: string[] = [];
    const now = new Date().toISOString();

    for (const raw of incomingProfiles) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      const rawUsername = typeof entry.username === 'string' ? normalizeUsername(entry.username) : '';
      const rawId = typeof entry.id === 'string' ? entry.id.trim() : '';
      if (!rawUsername || !isValidUsername(rawUsername)) continue;

      const idx = this.members.findIndex(
        (m) => (rawId && m.id === rawId) || m.username === rawUsername
      );
      if (idx === -1) {
        if (entry.role !== 'admin') {
          unmatchedUsernames.push(rawUsername);
        }
        continue;
      }

      const current = this.members[idx];
      if (current.role === 'admin' && actingUserRole !== 'admin') {
        continue;
      }

      const nextFullName =
        typeof entry.fullName === 'string' && entry.fullName.trim().length > 0
          ? entry.fullName.trim().slice(0, 80)
          : current.fullName;

      let nextPermissions = sanitizePermissions(entry.permissions);
      if (current.role === 'admin') {
        nextPermissions = [...ALL_PERMISSION_KEYS];
      } else if (nextPermissions.length === 0) {
        nextPermissions = current.permissions;
      }

      const nextIsActive =
        current.role === 'admin'
          ? true
          : typeof entry.isActive === 'boolean'
            ? entry.isActive
            : current.isActive;

      this.members[idx] = {
        ...current,
        fullName: nextFullName,
        permissions: nextPermissions,
        isActive: nextIsActive,
        updatedAt: now,
      };
      updatedCount += 1;
    }

    if (updatedCount > 0) {
      this.persist();
    }

    return {
      ok: true,
      updatedCount,
      unmatchedUsernames,
      members: this.listMembers(),
    };
  }
}
