import React from 'react';
import {
  AlertCircle,
  Crown,
  Edit3,
  Plus,
  Save,
  Scale,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import type {
  AuthUser,
  CommercialTeam,
  CommercialTeamMember,
  CommercialTeamMemberRole,
} from '../types/productionPlanning';
import {
  normalizeSharesEqually,
  validateCommercialTeam,
} from '../utils/commercialManagementUtils';
import { formatNumberFa } from '../utils/planningLogic';

interface CommercialTeamsViewProps {
  teams: CommercialTeam[];
  systemMembers: AuthUser[];
  currentUser: AuthUser;
  onSaveTeam: (team: Omit<CommercialTeam, 'createdAt' | 'updatedAt'>, isEdit: boolean) => void;
  onDeleteTeam: (teamId: string) => void;
}

export function CommercialTeamsView({
  teams,
  systemMembers,
  currentUser,
  onSaveTeam,
  onDeleteTeam,
}: CommercialTeamsViewProps) {
  const [editingTeamId, setEditingTeamId] = React.useState<string | null>(null);
  const [teamName, setTeamName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isActive, setIsActive] = React.useState(true);
  const [draftMembers, setDraftMembers] = React.useState<CommercialTeamMember[]>([]);

  const [selectedUserId, setSelectedUserId] = React.useState('');
  const [customFullName, setCustomFullName] = React.useState('');
  const [newMemberRole, setNewMemberRole] = React.useState<CommercialTeamMemberRole>('member');
  const [formErrors, setFormErrors] = React.useState<string[]>([]);

  const selectableUsers = React.useMemo(() => {
    const map = new Map<string, AuthUser>();
    for (const m of systemMembers) {
      map.set(m.id, m);
    }
    if (!map.has(currentUser.id)) {
      map.set(currentUser.id, currentUser);
    }
    return Array.from(map.values());
  }, [systemMembers, currentUser]);

  const totalShare = React.useMemo(
    () =>
      Math.round(
        draftMembers.reduce((sum, m) => sum + (Number.isFinite(m.sharePercent) ? m.sharePercent : 0), 0) *
          10
      ) / 10,
    [draftMembers]
  );

  const resetForm = () => {
    setEditingTeamId(null);
    setTeamName('');
    setDescription('');
    setIsActive(true);
    setDraftMembers([]);
    setSelectedUserId('');
    setCustomFullName('');
    setNewMemberRole('member');
    setFormErrors([]);
  };

  const handleEditTeam = (team: CommercialTeam) => {
    setEditingTeamId(team.id);
    setTeamName(team.name);
    setDescription(team.description);
    setIsActive(team.isActive);
    setDraftMembers(team.members.map((m) => ({ ...m })));
    setFormErrors([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddMember = () => {
    setFormErrors([]);
    let resolvedFullName = customFullName.trim();
    let userId: string | undefined;
    let username: string | undefined;

    if (selectedUserId) {
      const user = selectableUsers.find((u) => u.id === selectedUserId);
      if (user) {
        resolvedFullName = user.fullName;
        userId = user.id;
        username = user.username;
      }
    }

    if (!resolvedFullName) {
      setFormErrors(['برای افزودن عضو، یک کاربر از لیست انتخاب کنید یا نام کارشناس را وارد نمایید.']);
      return;
    }

    if (
      draftMembers.some(
        (m) =>
          (userId && m.userId === userId) ||
          m.fullName.trim().toLowerCase() === resolvedFullName.toLowerCase()
      )
    ) {
      setFormErrors(['این عضو قبلاً به لیست تیم اضافه شده است.']);
      return;
    }

    const nextMember: CommercialTeamMember = {
      id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      username,
      fullName: resolvedFullName,
      role: newMemberRole,
      sharePercent: 0,
    };

    const nextList =
      newMemberRole === 'lead'
        ? [...draftMembers.map((m) => ({ ...m, role: 'member' as const })), nextMember]
        : [...draftMembers, nextMember];

    setDraftMembers(normalizeSharesEqually(nextList));
    setSelectedUserId('');
    setCustomFullName('');
    setNewMemberRole('member');
  };

  const handleUpdateMemberShare = (memberId: string, raw: string) => {
    const num = Number(raw);
    setDraftMembers((prev) =>
      prev.map((m) =>
        m.id === memberId ? { ...m, sharePercent: Number.isFinite(num) ? num : 0 } : m
      )
    );
    setFormErrors([]);
  };

  const handleSetTeamLead = (memberId: string) => {
    setDraftMembers((prev) =>
      prev.map((m) => ({
        ...m,
        role: m.id === memberId ? 'lead' : 'member',
      }))
    );
  };

  const handleRemoveMember = (memberId: string) => {
    const next = draftMembers.filter((m) => m.id !== memberId);
    setDraftMembers(next);
    setFormErrors([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCommercialTeam({
      name: teamName,
      members: draftMembers,
    });
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    onSaveTeam(
      {
        id: editingTeamId ?? `team-${Date.now()}`,
        name: teamName.trim(),
        description: description.trim(),
        isActive,
        members: draftMembers.map((m) => ({ ...m })),
      },
      Boolean(editingTeamId)
    );
    resetForm();
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5">
      {/* سربرگ */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[20px] font-extrabold text-slate-900 dark:text-white">
            <UsersRound className="h-5 w-5 text-[#589BFF]" />
            <span>تیم‌بندی بازرگانی</span>
          </h1>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            تعریف تیم‌های فروش و بازرگانی، تعیین سرپرست تیم و مشخص کردن درصد سهم هر عضو از پورسانت تیم
          </p>
        </div>

        <p className="text-xs font-bold text-[#64748B] tabular-nums dark:text-slate-400">
          کل تیم‌ها: {formatNumberFa(teams.length)}
          {' · '}
          تیم‌های فعال: {formatNumberFa(teams.filter((t) => t.isActive).length)}
        </p>
      </div>

      {/* فرم ایجاد / ویرایش تیم */}
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="فرم ایجاد و ویرایش تیم بازرگانی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <div>
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
              {editingTeamId ? 'ویرایش تیم بازرگانی' : 'ایجاد تیم بازرگانی جدید'}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              نام تیم را وارد کرده، اعضا و سرپرست را اضافه کنید و درصد سهم پورسانت آن‌ها را به جمع ۱۰۰٪ برسانید.
            </p>
          </div>
          {editingTeamId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-[#E5E7EB] px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              انصراف از ویرایش
            </button>
          )}
        </div>

        {formErrors.length > 0 && (
          <div
            role="alert"
            className="mb-4 space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {formErrors.map((err, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>{err}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="flex flex-col gap-1.5 md:col-span-4">
            <label htmlFor="comm-team-name" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              نام تیم بازرگانی <span className="text-rose-500">*</span>
            </label>
            <input
              id="comm-team-name"
              type="text"
              value={teamName}
              onChange={(e) => {
                setTeamName(e.target.value);
                setFormErrors([]);
              }}
              placeholder="مثلاً تیم فروش صادراتی یا تیم شمال"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1.5 md:col-span-5">
            <label htmlFor="comm-team-desc" className="text-xs font-bold text-slate-800 dark:text-slate-200">
              توضیحات / حوزه فعالیت (اختیاری)
            </label>
            <input
              id="comm-team-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="مثلاً مشتریان صنایع غذایی و کارخانه‌های لبنی"
              className="h-10 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none focus:ring-2 focus:ring-[#589BFF]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-1.5 md:col-span-3">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">وضعیت تیم</span>
            <label className="flex h-10 cursor-pointer items-center justify-between rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-slate-800 select-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              <span>{isActive ? 'فعال' : 'غیرفعال'}</span>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-[#589BFF]"
              />
            </label>
          </div>
        </div>

        {/* افزودن عضو به تیم */}
        <div className="mt-5 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
              <UserPlus className="h-4 w-4 text-[#589BFF]" />
              <span>اعضای تیم و سهم پورسانت</span>
            </h3>
            {draftMembers.length > 0 && (
              <div className="flex items-center gap-3 text-xs">
                <span
                  className={`font-bold tabular-nums ${
                    Math.abs(totalShare - 100) <= 0.5
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  مجموع سهم: {formatNumberFa(totalShare, 1)}٪ از ۱۰۰٪
                </span>
                <button
                  type="button"
                  onClick={() => setDraftMembers(normalizeSharesEqually(draftMembers))}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-[#EEF5FF] px-2.5 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/40 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
                >
                  <Scale className="h-3 w-3" />
                  <span>تقسیم مساوی</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <select
                aria-label="انتخاب عضو از کاربران سامانه"
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  if (e.target.value) setCustomFullName('');
                }}
                className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">انتخاب از کاربران سامانه...</option>
                {selectableUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.fullName} ({user.username})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-4">
              <input
                type="text"
                value={customFullName}
                onChange={(e) => {
                  setCustomFullName(e.target.value);
                  if (e.target.value) setSelectedUserId('');
                }}
                placeholder="یا تایپ نام کارشناس فروش..."
                aria-label="نام کارشناس فروش"
                className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="lg:col-span-2">
              <select
                aria-label="نقش در تیم"
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as CommercialTeamMemberRole)}
                className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="member">عضو تیم</option>
                <option value="lead">سرپرست تیم</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <button
                type="button"
                onClick={handleAddMember}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#DCEBFF] bg-[#EEF5FF] px-3 text-xs font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-[#589BFF]/40 dark:bg-[#589BFF]/15 dark:text-[#93C5FD]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>افزودن به تیم</span>
              </button>
            </div>
          </div>

          {draftMembers.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-[#DCEBFF] bg-[#FAFCFF] px-4 py-5 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
              هنوز عضوی به این تیم اضافه نشده است. از نوار بالا یک کاربر انتخاب کنید یا نام کارشناس را وارد نمایید.
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[600px] text-right text-xs">
                <thead>
                  <tr className="border-b border-[#EEEEEE] text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 px-2 font-bold">نام عضو</th>
                    <th className="py-2 px-2 font-bold">نقش در تیم</th>
                    <th className="py-2 px-2 font-bold">سهم از پورسانت تیم (٪)</th>
                    <th className="py-2 px-2 font-bold text-center">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F3F3] dark:divide-slate-800">
                  {draftMembers.map((member) => (
                    <tr key={member.id}>
                      <td className="py-2.5 px-2 whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        {member.fullName}
                        {member.username && (
                          <span className="mr-2 font-mono text-[11px] font-normal text-[#64748B] dark:text-slate-400">
                            {member.username}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSetTeamLead(member.id)}
                          className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                            member.role === 'lead'
                              ? 'border-[#589BFF] bg-[#EEF5FF] text-[#1D4ED8] dark:border-[#589BFF] dark:bg-[#589BFF]/20 dark:text-[#93C5FD]'
                              : 'border-[#E5E7EB] bg-white text-slate-600 hover:border-[#589BFF]/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          <Crown className="h-3 w-3" />
                          <span>{member.role === 'lead' ? 'سرپرست تیم' : 'انتخاب به عنوان سرپرست'}</span>
                        </button>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.1}
                            value={member.sharePercent}
                            onChange={(e) => handleUpdateMemberShare(member.id, e.target.value)}
                            aria-label={`درصد سهم ${member.fullName}`}
                            className="h-8 w-24 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-center text-xs font-bold tabular-nums text-slate-800 focus:border-[#589BFF] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          />
                          <span className="text-xs font-semibold text-[#64748B]">٪</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          aria-label={`حذف ${member.fullName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 text-rose-500 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F3F3] pt-4 dark:border-slate-800">
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            پاداش سرپرست تیم (در صورت فعال بودن در قوانین پورسانت) جداگانه به سرپرست تعلق می‌گیرد.
          </p>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#589BFF] px-5 text-xs font-bold text-white hover:bg-[#4288F5]"
          >
            <Save className="h-4 w-4" />
            <span>{editingTeamId ? 'ذخیره تغییرات تیم' : 'ثبت تیم بازرگانی'}</span>
          </button>
        </div>
      </form>

      {/* لیست تیم‌های ثبت‌شده */}
      <section
        aria-label="فهرست تیم‌های بازرگانی"
        className="rounded-xl border border-[#EEEEEE] bg-white p-5 dark:border-slate-800 dark:bg-[#162033]"
      >
        <div className="mb-4 border-b border-[#F3F3F3] pb-3 dark:border-slate-800">
          <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
            تیم‌های ثبت‌شده ({formatNumberFa(teams.length)})
          </h2>
        </div>

        {teams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAFAFA] px-6 py-9 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            هنوز تیم بازرگانی ثبت نشده است. اولین تیم را از فرم بالا ایجاد کنید.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {teams.map((team) => {
              const lead = team.members.find((m) => m.role === 'lead');
              return (
                <div
                  key={team.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 dark:border-slate-700 dark:bg-slate-900/50"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {team.name}
                        </h3>
                        <p className="mt-0.5 text-[11.5px] text-[#64748B] dark:text-slate-400">
                          {team.isActive ? 'فعال' : 'غیرفعال'}
                          {' · '}
                          سرپرست: {lead?.fullName ?? 'تعیین‌نشده'}
                          {' · '}
                          {formatNumberFa(team.members.length)} عضو
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditTeam(team)}
                          aria-label={`ویرایش تیم ${team.name}`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border border-[#DCEBFF] bg-white px-2 text-[11px] font-bold text-[#1D4ED8] hover:bg-[#589BFF] hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-[#93C5FD]"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>ویرایش</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingTeamId === team.id) resetForm();
                            onDeleteTeam(team.id);
                          }}
                          aria-label={`حذف تیم ${team.name}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-800 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {team.description && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                        {team.description}
                      </p>
                    )}

                    <div className="mt-3 divide-y divide-[#E5E7EB] border-t border-[#E5E7EB] dark:divide-slate-800 dark:border-slate-800">
                      {team.members.map((member) => (
                        <div
                          key={member.id}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {member.fullName}
                            {member.role === 'lead' && (
                              <span className="mr-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-[#93C5FD]">
                                · سرپرست
                              </span>
                            )}
                          </span>
                          <span className="font-bold tabular-nums text-slate-700 dark:text-slate-300">
                            {formatNumberFa(member.sharePercent, 1)}٪
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
