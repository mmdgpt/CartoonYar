import React from 'react';
import {
  AlertCircle,
  Briefcase,
  Check,
  CheckSquare,
  ClipboardList,
  Edit3,
  Eraser,
  Eye,
  EyeOff,
  Factory,
  KeyRound,
  Layers,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, PermissionKey } from '../types/productionPlanning';
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_OPTIONS,
  type PermissionOptionItem,
  formatNumberFa,
} from '../utils/planningLogic';

interface MemberManagementViewProps {
  currentUser: AuthUser;
  members: AuthUser[];
  isLoading: boolean;
  onCreateMember: (payload: {
    fullName: string;
    username: string;
    password: string;
    permissions: PermissionKey[];
    isActive: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMember: (
    memberId: string,
    payload: {
      fullName: string;
      username: string;
      password?: string;
      permissions: PermissionKey[];
      isActive: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMember: (memberId: string) => Promise<{ ok: boolean; error?: string }>;
}

const PERMISSION_LABEL_MAP = Object.fromEntries(
  PERMISSION_OPTIONS.map((opt) => [opt.key, `${opt.category} / ${opt.label}`])
) as Record<PermissionKey, string>;

const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  'مدیر سامانه': ShieldCheck,
  'مدیریت بازرگانی': TrendingUp,
  بازرگانی: Briefcase,
  'برنامه ریزی': ClipboardList,
  'ورق سازی': Layers,
  'کارتن سازی': Factory,
  ارسال: Truck,
};

const PERMISSION_CATEGORIES: ReadonlyArray<{
  category: string;
  items: PermissionOptionItem[];
}> = (() => {
  const order: string[] = [];
  const map = new Map<string, PermissionOptionItem[]>();
  for (const opt of PERMISSION_OPTIONS) {
    const existing = map.get(opt.category);
    if (existing) {
      existing.push(opt);
    } else {
      order.push(opt.category);
      map.set(opt.category, [opt]);
    }
  }
  return order.map((category) => ({
    category,
    items: map.get(category) ?? [],
  }));
})();

export function MemberManagementView({
  currentUser,
  members,
  isLoading,
  onCreateMember,
  onUpdateMember,
  onDeleteMember,
}: MemberManagementViewProps) {
  const [editingMemberId, setEditingMemberId] = React.useState<string | null>(null);
  const [editingIsAdmin, setEditingIsAdmin] = React.useState(false);

  const [fullName, setFullName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isActive, setIsActive] = React.useState(true);
  const [permissions, setPermissions] = React.useState<PermissionKey[]>([]);
  const [selectedCategory, setSelectedCategory] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const resetForm = () => {
    setEditingMemberId(null);
    setEditingIsAdmin(false);
    setFullName('');
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setIsActive(true);
    setPermissions([]);
    setSelectedCategory(null);
    setFormError(null);
  };

  const handleTogglePermission = (key: PermissionKey) => {
    if (editingIsAdmin && key === 'member_management') return;
    setFormError(null);
    setPermissions((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleToggleCategoryAll = (categoryItems: readonly PermissionOptionItem[]) => {
    setFormError(null);
    const keys = categoryItems.map((item) => item.key);
    const allSelected = keys.every((k) => permissions.includes(k));
    if (allSelected) {
      setPermissions((prev) =>
        prev.filter((k) => {
          if (editingIsAdmin && k === 'member_management') return true;
          return !keys.includes(k);
        })
      );
    } else {
      setPermissions((prev) => Array.from(new Set([...prev, ...keys])));
    }
  };

  const handleSelectAllPermissions = () => {
    setFormError(null);
    setPermissions([...ALL_PERMISSION_KEYS]);
  };

  const handleClearPermissions = () => {
    setFormError(null);
    setPermissions(editingIsAdmin ? ['member_management'] : []);
  };

  const handleEditMember = (member: AuthUser) => {
    setEditingMemberId(member.id);
    setEditingIsAdmin(member.role === 'admin');
    setFullName(member.fullName);
    setUsername(member.username);
    setPassword('');
    setIsActive(member.isActive);
    setPermissions([...member.permissions]);
    const firstMatch = PERMISSION_CATEGORIES.find((group) =>
      group.items.some((item) => member.permissions.includes(item.key))
    );
    setSelectedCategory(firstMatch?.category ?? null);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('وارد کردن نام و نام خانوادگی کاربر الزامی است.');
      return;
    }
    if (!username.trim()) {
      setFormError('وارد کردن نام کاربری (انگلیسی) الزامی است.');
      return;
    }
    if (!editingMemberId && password.length < 6) {
      setFormError('رمز عبور عضو جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (editingMemberId && password.length > 0 && password.length < 6) {
      setFormError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (permissions.length === 0) {
      setFormError('حداقل یک دسترسی (چک‌باکس) برای کاربر انتخاب کنید.');
      return;
    }

    setIsSaving(true);
    try {
      const result = editingMemberId
        ? await onUpdateMember(editingMemberId, {
            fullName: fullName.trim(),
            username: username.trim(),
            password: password.length > 0 ? password : undefined,
            permissions,
            isActive,
          })
        : await onCreateMember({
            fullName: fullName.trim(),
            username: username.trim(),
            password,
            permissions,
            isActive,
          });

      if (!result.ok) {
        setFormError(result.error || 'خطا در ذخیره اطلاعات عضو.');
        return;
      }

      resetForm();
    } finally {
      setIsSaving(false);
    }
  };

  const filteredMembers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q)
    );
  }, [members, searchQuery]);

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* عنوان صفحه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <Users className="h-5 w-5 text-[#589BFF]" />
            <span>مدیریت اعضا و سطح دسترسی</span>
          </h1>
          <p className="mt-1 text-xs text-[#8D9EB5]">
            تعریف نام کاربری و رمز عبور اعضای سامانه و تعیین دقیق دسترسی هر کاربر به بخش‌های مختلف با چک‌باکس
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs tabular-nums">
          <span className="rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 py-1.5 font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
            کل اعضا: {formatNumberFa(members.length)}
          </span>
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
            اعضای فعال: {formatNumberFa(members.filter((m) => m.isActive).length)}
          </span>
        </div>
      </div>

      {/* فرم تعریف / ویرایش کاربر و چک‌باکس‌های دسترسی */}
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="فرم مدیریت اعضا و دسترسی‌ها"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900 dark:text-white">
              <UserPlus className="h-4 w-4 text-[#589BFF]" />
              <span>{editingMemberId ? 'ویرایش مشخصات و دسترسی عضو' : 'افزودن عضو جدید به سامانه'}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              نام کاربری، رمز عبور و چک‌باکس بخش‌هایی که کاربر مجاز به مشاهده و استفاده از آن‌هاست را مشخص کنید.
            </p>
          </div>

          {editingMemberId && (
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 py-1 text-xs font-bold text-[#2563EB] dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]">
                در حال ویرایش عضو
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-md border border-[#EEEEEE] px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                انصراف
              </button>
            </div>
          )}
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{formError}</span>
          </div>
        )}

        {/* ردیف اطلاعات کاربری */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="member-fullname"
              className="text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              نام و نام خانوادگی <span className="text-rose-500">*</span>
            </label>
            <input
              id="member-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثلاً علی رضایی"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="member-username"
              className="text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              نام کاربری (انگلیسی) <span className="text-rose-500">*</span>
            </label>
            <input
              id="member-username"
              type="text"
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ali.rezaei"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-left text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="member-password"
              className="text-xs font-bold text-slate-800 dark:text-slate-200"
            >
              {editingMemberId ? 'رمز عبور جدید (اختیاری)' : 'رمز عبور'}{' '}
              {!editingMemberId && <span className="text-rose-500">*</span>}
            </label>
            <div className="relative flex items-center">
              <KeyRound className="pointer-events-none absolute right-3 h-4 w-4 text-[#8D9EB5]" />
              <input
                id="member-password"
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingMemberId ? 'خالی = بدون تغییر' : 'حداقل ۶ کاراکتر'}
                className="h-10 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-9 text-left text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                className="absolute left-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              وضعیت حساب کاربری
            </span>
            <label
              className={`flex h-10 items-center justify-between rounded-lg border px-3 text-xs font-bold select-none ${
                editingIsAdmin
                  ? 'border-[#DCEBFF] bg-[#F8FBFF] text-slate-500 cursor-not-allowed dark:border-slate-700 dark:bg-slate-900/50'
                  : 'cursor-pointer border-[#E5E7EB] bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              <span>{isActive ? 'فعال (مجاز به ورود)' : 'غیرفعال (مسدود)'}</span>
              <input
                type="checkbox"
                checked={isActive}
                disabled={editingIsAdmin}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-[#589BFF]"
              />
            </label>
          </div>
        </div>

        {/* بخش چک‌باکس‌های دسترسی: مرحله ۱ انتخاب دسته‌بندی، مرحله ۲ انتخاب زیرمجموعه‌ها */}
        <fieldset className="mt-5 rounded-xl border border-[#F0F4F8] bg-[#FAFCFF] p-4 dark:border-slate-800 dark:bg-slate-900/40">
          <legend className="sr-only">تعیین دسترسی گزینه‌ای بخش‌های سامانه</legend>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#589BFF]" />
              <span className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                دسترسی‌های کاربر (تمام بخش‌های سامانه) <span className="text-rose-500">*</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 items-center rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 text-[11.5px] font-extrabold text-[#1D4ED8] tabular-nums dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
                {formatNumberFa(permissions.length)} از {formatNumberFa(PERMISSION_OPTIONS.length)} بخش
              </span>
              <button
                type="button"
                onClick={handleSelectAllPermissions}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCEBFF] bg-white px-2.5 text-[11.5px] font-bold text-[#1D4ED8] hover:bg-[#EEF5FF] dark:border-slate-700 dark:bg-slate-800 dark:text-[#93C5FD]"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                <span>دسترسی کامل</span>
              </button>
              <button
                type="button"
                onClick={handleClearPermissions}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[11.5px] font-bold text-slate-600 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>پاک کردن</span>
              </button>
            </div>
          </div>

          {/* مرحله ۱: انتخاب دسته‌بندی */}
          <div>
            <p className="mb-2 text-xs font-bold text-slate-700 dark:text-slate-300">
              ۱. ابتدا دسته‌بندی مورد نظر را انتخاب کنید:
            </p>
            <div
              role="tablist"
              aria-label="انتخاب دسته‌بندی بخش‌های سامانه"
              className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
            >
              {PERMISSION_CATEGORIES.map((group) => {
                const CatIcon = CATEGORY_ICON_MAP[group.category] ?? Shield;
                const isActiveCat = selectedCategory === group.category;
                const selectedInCat = group.items.filter((item) =>
                  permissions.includes(item.key)
                ).length;

                return (
                  <button
                    key={group.category}
                    type="button"
                    role="tab"
                    aria-selected={isActiveCat}
                    onClick={() =>
                      setSelectedCategory((prev) =>
                        prev === group.category ? null : group.category
                      )
                    }
                    className={`flex flex-col items-start gap-1.5 rounded-xl border-2 px-3.5 py-3 text-right transition-all ${
                      isActiveCat
                        ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] ring-2 ring-[#589BFF]/15 dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-white'
                        : selectedInCat > 0
                          ? 'border-[#BFDBFE] bg-white text-slate-800 hover:border-[#589BFF] dark:border-[#589BFF]/40 dark:bg-slate-900 dark:text-slate-100'
                          : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <CatIcon
                        className={`h-4 w-4 shrink-0 ${
                          isActiveCat || selectedInCat > 0
                            ? 'text-[#589BFF]'
                            : 'text-[#8D9EB5]'
                        }`}
                      />
                      {selectedInCat > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#589BFF] px-1.5 py-0.5 text-[10.5px] font-bold text-white tabular-nums">
                          {formatNumberFa(selectedInCat)}/{formatNumberFa(group.items.length)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-extrabold">{group.category}</span>
                    <span className="text-[10.5px] text-[#64748B] tabular-nums dark:text-slate-400">
                      {formatNumberFa(group.items.length)} زیرمجموعه
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* مرحله ۲: نمایش گزینه‌های زیرمجموعه دسته‌بندی انتخاب‌شده */}
          {(() => {
            const activeGroup = selectedCategory
              ? PERMISSION_CATEGORIES.find((g) => g.category === selectedCategory) ?? null
              : null;

            if (!activeGroup) {
              return (
                <div className="mt-4 rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 px-4 py-6 text-center text-xs font-semibold text-[#64748B] dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
                  برای مشاهده و انتخاب دسترسی‌های زیرمجموعه، روی یکی از دسته‌بندی‌های بالا کلیک کنید.
                </div>
              );
            }

            const allCatSelected = activeGroup.items.every((item) =>
              permissions.includes(item.key)
            );

            return (
              <div
                role="tabpanel"
                aria-label={`زیرمجموعه‌های دسته ${activeGroup.category}`}
                className="mt-4 rounded-xl border border-[#DCEBFF] bg-white p-4 dark:border-slate-700 dark:bg-slate-900/70"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-2.5 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    ۲. گزینه‌های زیرمجموعه دسته{' '}
                    <span className="text-[#1D4ED8] dark:text-[#93C5FD]">
                      «{activeGroup.category}»
                    </span>{' '}
                    را انتخاب کنید:
                  </p>
                  <button
                    type="button"
                    onClick={() => handleToggleCategoryAll(activeGroup.items)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/40 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                  >
                    <CheckSquare className="h-3 w-3" />
                    <span>{allCatSelected ? 'لغو انتخاب همه این دسته' : 'انتخاب همه این دسته'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {activeGroup.items.map((opt) => {
                    const checked = permissions.includes(opt.key);
                    const locked = editingIsAdmin && opt.key === 'member_management';

                    return (
                      <label
                        key={opt.key}
                        className={`flex items-start justify-between gap-3 rounded-xl border-2 px-4 py-3.5 transition-all select-none ${
                          locked ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                        } ${
                          checked
                            ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] ring-2 ring-[#589BFF]/15 dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-white'
                            : 'border-[#E5E7EB] bg-white text-slate-700 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => handleTogglePermission(opt.key)}
                            className="mt-0.5 h-4 w-4 rounded accent-[#589BFF] shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="block text-[13.5px] font-extrabold">{opt.label}</span>
                            <span className="mt-0.5 block text-[11px] leading-relaxed opacity-80">
                              {opt.description}
                            </span>
                          </div>
                        </div>
                        {checked && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#589BFF] text-white">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* خلاصه دسترسی‌های انتخاب‌شده از تمام دسته‌ها */}
          {permissions.length > 0 && (
            <div className="mt-4 border-t border-[#E5E7EB] pt-3 dark:border-slate-800">
              <p className="mb-2 text-[11.5px] font-bold text-[#64748B] dark:text-slate-400">
                دسترسی‌های انتخاب‌شده برای این کاربر ({formatNumberFa(permissions.length)} مورد):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {permissions.map((perm) => {
                  const locked = editingIsAdmin && perm === 'member_management';
                  return (
                    <span
                      key={perm}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                    >
                      <Check className="h-3 w-3 shrink-0" />
                      <span>{PERMISSION_LABEL_MAP[perm] ?? perm}</span>
                      {!locked && (
                        <button
                          type="button"
                          onClick={() => handleTogglePermission(perm)}
                          aria-label={`حذف دسترسی ${PERMISSION_LABEL_MAP[perm] ?? perm}`}
                          className="mr-0.5 rounded p-0.5 text-[#1D4ED8]/70 hover:bg-[#589BFF]/20 hover:text-rose-600 dark:text-[#93C5FD]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </fieldset>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <p className="text-xs text-[#8D9EB5]">
            پس از ثبت، کاربر فقط بخش‌هایی را در منو مشاهده و مدیریت می‌کند که تیک دسترسی آن‌ها فعال باشد.
          </p>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#589BFF] px-5 text-xs font-bold text-white shadow-sm hover:bg-[#4288F5] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>
              {isSaving
                ? 'در حال ذخیره...'
                : editingMemberId
                  ? 'ذخیره تغییرات عضو'
                  : 'ثبت عضو جدید'}
            </span>
          </button>
        </div>
      </form>

      {/* جدول لیست اعضای سامانه */}
      <section
        aria-label="لیست اعضای سامانه"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              لیست اعضای ثبت‌شده در سامانه ({formatNumberFa(filteredMembers.length)})
            </h2>
            <p className="mt-0.5 text-xs text-[#8D9EB5]">
              برای ویرایش رمز عبور یا تغییر چک‌باکس دسترسی‌های هر کاربر روی دکمه «ویرایش» کلیک کنید.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#8D9EB5]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو با نام یا نام کاربری..."
              className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pr-9 pl-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs text-[#8D9EB5]">
            در حال بارگذاری لیست اعضا...
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DCEBFF] bg-[#FAFCFF] p-7 text-center text-xs text-[#8D9EB5] dark:border-slate-700 dark:bg-slate-900/40">
            عضوی برای نمایش یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-right text-xs">
              <thead>
                <tr className="border-b border-[#EEEEEE] text-[#8D9EB5] dark:border-slate-800">
                  <th className="py-2.5 px-2 font-semibold">نام و نام خانوادگی</th>
                  <th className="py-2.5 px-2 font-semibold">نام کاربری</th>
                  <th className="py-2.5 px-2 font-semibold">نقش / وضعیت</th>
                  <th className="py-2.5 px-2 font-semibold">دسترسی‌های فعال</th>
                  <th className="py-2.5 px-2 font-semibold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                {filteredMembers.map((member) => {
                  const isSelf = member.id === currentUser.id;
                  const isEditing = member.id === editingMemberId;

                  return (
                    <tr
                      key={member.id}
                      className={
                        isEditing
                          ? 'bg-[#EEF5FF]/70 dark:bg-[#589BFF]/10'
                          : 'hover:bg-[#FAFAFA] dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-3 px-2 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        <span>{member.fullName}</span>
                        {isSelf && (
                          <span className="mr-1.5 rounded bg-[#EEF5FF] px-1.5 py-0.5 text-[10px] font-bold text-[#2563EB] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]">
                            شما
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap font-mono text-xs font-bold text-[#589BFF]">
                        {member.username}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {member.role === 'admin' ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-500/20 dark:text-indigo-200">
                              <ShieldCheck className="h-3 w-3" />
                              <span>مدیر سامانه</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              عضو سامانه
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              member.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                            }`}
                          >
                            {member.isActive ? 'فعال' : 'غیرفعال'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex flex-wrap gap-1.5 max-w-[440px]">
                          {member.permissions.map((perm) => (
                            <span
                              key={perm}
                              className="inline-flex items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8] dark:border-[#589BFF]/40 dark:bg-[#589BFF]/20 dark:text-[#93C5FD]"
                            >
                              <Check className="h-3 w-3 shrink-0" />
                              <span>{PERMISSION_LABEL_MAP[perm] ?? perm}</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditMember(member)}
                            aria-label={`ویرایش ${member.username}`}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2 text-[11px] font-bold text-[#589BFF] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/30 dark:bg-[#589BFF]/15 dark:text-[#7BB1FF]"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>ویرایش</span>
                          </button>
                          {member.role !== 'admin' && !isSelf && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await onDeleteMember(member.id);
                                if (!res.ok && res.error) {
                                  setFormError(res.error);
                                } else if (editingMemberId === member.id) {
                                  resetForm();
                                }
                              }}
                              aria-label={`حذف ${member.username}`}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 text-rose-500 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
