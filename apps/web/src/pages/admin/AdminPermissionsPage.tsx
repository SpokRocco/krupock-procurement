import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PILLAR_METADATA, PillarGroup, ROLE_METADATA, RoleCode } from '@obec/shared';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, MenuNodeDto } from '../../lib/apiClient';
import { SCHOOL_GRADES_LIST, useAuth } from '../../context/AuthContext';
import { ChangePasswordModal } from '../../components/ChangePasswordModal';

interface RbacUserRow {
  id: string;
  username: string;
  email: string;
  fullName: string;
  position: string;
  academicStanding: string;
  learningArea?: string;
  phone?: string;
  avatarUrl?: string;
  role: RoleCode;
  assignedPillars: string[];
  useCustomMenuPermissions: boolean;
  allowedMenuIds: string[];
  homeroomGradeLevel?: string;
  invitedByCode?: string;
  isActive: boolean;
  lastLoginAt?: string;
  usingDefaultPassword?: boolean;
  passwordUpdatedAt?: string;
}

interface InviteCodeRow {
  id: string;
  code: string;
  label: string;
  default_role: RoleCode;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
}

const PILLAR_GROUPS_FOR_TEACHERS: PillarGroup[] = [
  'CLASSROOM',
  'INNOVATION',
  'PROCUREMENT',
  'GENERAL',
];

export const AdminPermissionsPage: React.FC = () => {
  const qc = useQueryClient();
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<'MATRIX' | 'INVITES' | 'SECURITY'>('MATRIX');
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [toast, setToast] = useState('');
  const [ownPasswordModalOpen, setOwnPasswordModalOpen] = useState(false);

  // Per-account credentials reset modal state
  const [credTarget, setCredTarget] = useState<RbacUserRow | null>(null);
  const [credUsername, setCredUsername] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');
  const [credError, setCredError] = useState('');

  // Invite creation form
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('รหัสคำเชิญคณะครูโรงเรียนบ้านหาดเค็ด');
  const [newMaxUses, setNewMaxUses] = useState(30);
  const [newExpiresAt, setNewExpiresAt] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4200);
  };

  const matrixQuery = useQuery({
    queryKey: ['admin-rbac-matrix'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        users: RbacUserRow[];
        menus: MenuNodeDto[];
        invites: InviteCodeRow[];
      }>('/admin/rbac-matrix'),
  });

  const users = matrixQuery.data?.users || [];
  const allMenus = matrixQuery.data?.menus || [];
  const invites = matrixQuery.data?.invites || [];

  const nonSystemMenus = useMemo(
    () => allMenus.filter((m) => m.pillar_group !== 'SYSTEM'),
    [allMenus]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.position || '').toLowerCase().includes(q) ||
        (u.learningArea || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  useEffect(() => {
    if (!selectedUserId && users.length > 0) {
      const firstTeacher = users.find((u) => u.role !== 'SUPER_ADMIN') || users[0];
      if (firstTeacher) setSelectedUserId(firstTeacher.id);
    }
  }, [users, selectedUserId]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  const menusByPillar = useMemo(() => {
    const map = new Map<PillarGroup, MenuNodeDto[]>();
    for (const p of PILLAR_GROUPS_FOR_TEACHERS) map.set(p, []);
    for (const m of nonSystemMenus) {
      const list = map.get(m.pillar_group) || [];
      list.push(m);
      map.set(m.pillar_group, list);
    }
    return map;
  }, [nonSystemMenus]);

  const updatePermsMutation = useMutation({
    mutationFn: (payload: {
      userId: string;
      patch: {
        role?: RoleCode;
        isActive?: boolean;
        useCustomMenuPermissions?: boolean;
        allowedMenuIds?: string[];
        homeroomGradeLevel?: string;
      };
    }) =>
      apiRequest<{ ok: boolean; user: RbacUserRow }>(`/admin/users/${payload.userId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify(payload.patch),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      await qc.invalidateQueries({ queryKey: ['menus'] });
      showToast('อัปเดตสิทธิ์เมนูแบบ Real-time เรียบร้อยแล้ว!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'อัปเดตสิทธิ์ไม่สำเร็จ'),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: string) => apiRequest(`/admin/users/${userId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setSelectedUserId('');
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast('ลบบัญชีผู้ใช้เรียบร้อยแล้ว');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ลบบัญชีไม่สำเร็จ'),
  });

  const createInviteMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; item: InviteCodeRow }>('/admin/invites', {
        method: 'POST',
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          label: newLabel.trim(),
          maxUses: Number(newMaxUses) || 30,
          expiresAt: newExpiresAt ? new Date(`${newExpiresAt}T23:59:59`).toISOString() : null,
          isActive: true,
        }),
      }),
    onSuccess: async (res) => {
      setNewCode('');
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast(`สร้างรหัสคำเชิญ "${res.item.code}" เรียบร้อยแล้ว!`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'สร้างรหัสคำเชิญไม่สำเร็จ'),
  });

  const toggleInviteMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/invites/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast('อัปเดตสถานะรหัสคำเชิญแล้ว');
    },
  });

  const deleteInviteMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/invites/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast('ลบรหัสคำเชิญเรียบร้อยแล้ว');
    },
  });

  const updateCredentialsMutation = useMutation({
    mutationFn: (payload: {
      userId: string;
      newUsername?: string;
      newPassword?: string;
      isActive?: boolean;
    }) =>
      apiRequest<{ ok: boolean; user: RbacUserRow }>(`/admin/users/${payload.userId}/credentials`, {
        method: 'PUT',
        body: JSON.stringify({
          newUsername: payload.newUsername,
          newPassword: payload.newPassword,
          isActive: payload.isActive,
        }),
      }),
    onSuccess: async (res) => {
      setCredTarget(null);
      setCredPassword('');
      setCredConfirmPassword('');
      setCredError('');
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast(`อัปเดตรหัสผ่าน/ชื่อผู้ใช้ของ ${res.user.fullName} (@${res.user.username}) เรียบร้อยแล้ว!`);
    },
    onError: (e) => setCredError(e instanceof Error ? e.message : 'อัปเดตรหัสผ่านไม่สำเร็จ'),
  });

  const lockDefaultsMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; lockedCount: number; lockedAccounts: string[] }>(
        '/admin/security/lock-default-accounts',
        { method: 'POST' }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['admin-rbac-matrix'] });
      showToast(
        res.lockedCount > 0
          ? `ปิดการใช้งานบัญชีที่ยังใช้รหัสเริ่มต้นแล้ว ${res.lockedCount} บัญชีเรียบร้อย!`
          : 'ไม่มีบัญชีอื่นที่เปิดใช้งานอยู่ด้วยรหัสผ่านเริ่มต้นแล้ว'
      );
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ'),
  });

  const defaultPasswordUsersCount = useMemo(
    () => users.filter((u) => u.isActive && u.usingDefaultPassword).length,
    [users]
  );

  const openCredentialsModal = (u: RbacUserRow) => {
    setCredTarget(u);
    setCredUsername(u.username);
    setCredPassword('');
    setCredConfirmPassword('');
    setCredError('');
  };

  const handleToggleSingleMenu = (user: RbacUserRow, menu: MenuNodeDto) => {
    if (user.role === 'SUPER_ADMIN') return;
    const current = new Set(user.allowedMenuIds || []);
    const willEnable = !current.has(menu.id);
    if (willEnable) {
      current.add(menu.id);
      if (menu.parent_id) current.add(menu.parent_id);
      // If toggling a root container on, also turn on its children
      nonSystemMenus
        .filter((m) => m.parent_id === menu.id)
        .forEach((child) => current.add(child.id));
    } else {
      current.delete(menu.id);
      // If toggling a root container off, turn off its children too
      nonSystemMenus
        .filter((m) => m.parent_id === menu.id)
        .forEach((child) => current.delete(child.id));
    }

    updatePermsMutation.mutate({
      userId: user.id,
      patch: {
        useCustomMenuPermissions: true,
        allowedMenuIds: Array.from(current),
      },
    });
  };

  const handleTogglePillar = (user: RbacUserRow, pillar: PillarGroup, enable: boolean) => {
    if (user.role === 'SUPER_ADMIN') return;
    const current = new Set(user.allowedMenuIds || []);
    const pillarMenus = menusByPillar.get(pillar) || [];
    for (const m of pillarMenus) {
      if (enable) current.add(m.id);
      else current.delete(m.id);
    }
    updatePermsMutation.mutate({
      userId: user.id,
      patch: {
        useCustomMenuPermissions: true,
        allowedMenuIds: Array.from(current),
      },
    });
  };

  const applyTeacherPreset = (
    user: RbacUserRow,
    pillars: PillarGroup[]
  ) => {
    if (user.role === 'SUPER_ADMIN') return;
    const ids = nonSystemMenus
      .filter((m) => pillars.includes(m.pillar_group))
      .map((m) => m.id);
    updatePermsMutation.mutate({
      userId: user.id,
      patch: {
        useCustomMenuPermissions: true,
        allowedMenuIds: ids,
      },
    });
  };

  const copyInviteLink = (code: string) => {
    const url = `${window.location.origin}/?mode=signup&invite=${encodeURIComponent(code)}`;
    void navigator.clipboard.writeText(url);
    showToast(`คัดลอกลิงก์สมัครครูพร้อมรหัส ${code} แล้ว! ส่งเข้ากลุ่ม LINE โรงเรียนได้เลย`);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-[26px] bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-600 text-white p-5 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-black text-amber-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            DYNAMIC RBAC &amp; INVITE-ONLY REGISTRATION CONTROL
          </div>
          <h1 className="text-xl sm:text-2xl font-black">
            ศูนย์จัดการสิทธิ์เมนูครูรายบุคคล &amp; รหัสคำเชิญ (Admin Permission Matrix)
          </h1>
          <p className="text-xs text-white/90">
            เปิด/ปิดสิทธิ์เข้าใช้งานเมนูแต่ละส่วนให้ครูแต่ละท่านแบบ Real-time พร้อมสร้างรหัสคำเชิญสำหรับบุคลากรในโรงเรียน
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('MATRIX')}
            className={`px-4 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              activeTab === 'MATRIX'
                ? 'bg-white text-indigo-800 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <Users className="w-4 h-4" /> ตารางสิทธิ์เมนูครู ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('INVITES')}
            className={`px-4 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              activeTab === 'INVITES'
                ? 'bg-white text-indigo-800 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" /> รหัสคำเชิญครู ({invites.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('SECURITY')}
            className={`px-4 py-2 rounded-full text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              activeTab === 'SECURITY'
                ? 'bg-amber-400 text-slate-950 shadow-md'
                : 'bg-white/20 hover:bg-white/30 text-white'
            }`}
          >
            <Lock className="w-4 h-4" /> ตั้งค่ารหัสผ่านแอดมิน
            {defaultPasswordUsersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px]">
                {defaultPasswordUsersCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-black text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {matrixQuery.isLoading ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
          กำลังโหลดโครงสร้างสิทธิ์และรายชื่อครู...
        </div>
      ) : activeTab === 'MATRIX' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Teachers Roster List */}
          <div className="lg:col-span-4 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black flex items-center gap-1.5">
                <Users className="w-4 h-4 text-indigo-600" /> รายชื่อครูและผู้ใช้ ({filteredUsers.length})
              </h2>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อครู / @username..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-semibold"
              />
            </div>

            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
              {filteredUsers.map((u) => {
                const isSelected = u.id === selectedUser?.id;
                const menuCount =
                  u.role === 'SUPER_ADMIN'
                    ? allMenus.length
                    : (u.allowedMenuIds || []).length;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full rounded-2xl border-2 p-3 text-left transition cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 shadow-sm'
                        : 'border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 bg-white dark:bg-slate-950/60'
                    }`}
                  >
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt={u.fullName}
                        className="w-11 h-11 rounded-2xl object-cover border border-indigo-200 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                        {u.fullName.replace(/^นางสาว|^นาง|^นาย/, '').trim().slice(0, 2) || 'คร'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-black text-xs text-slate-900 dark:text-white truncate">
                          {u.fullName}
                        </span>
                        {!u.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-black">
                            ปิดใช้
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        @{u.username} · {u.position || 'ครูผู้สอน'}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${ROLE_METADATA[u.role].pillClass}`}
                        >
                          {u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'โหมดครู'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px] font-bold">
                          {menuCount} เมนู
                        </span>
                        {u.homeroomGradeLevel && u.role !== 'SUPER_ADMIN' && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9.5px] font-black">
                            ชั้น {u.homeroomGradeLevel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Real-Time Per-Menu Toggle Switch Matrix */}
          <div className="lg:col-span-8 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            {!selectedUser ? (
              <div className="py-16 text-center text-xs text-slate-400 font-bold">
                เลือกบัญชีครูทางด้านซ้ายเพื่อกำหนดสิทธิ์เมนูรายบุคคล
              </div>
            ) : (
              <>
                {/* Selected User Summary Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    {selectedUser.avatarUrl ? (
                      <img
                        src={selectedUser.avatarUrl}
                        alt={selectedUser.fullName}
                        className="w-14 h-14 rounded-2xl object-cover border-2 border-indigo-200"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-white font-black text-lg flex items-center justify-center">
                        <UserCheck className="w-7 h-7" />
                      </div>
                    )}
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        {selectedUser.fullName}
                      </h2>
                      <div className="text-xs text-slate-500">
                        @{selectedUser.username} · {selectedUser.position}
                        {selectedUser.learningArea ? ` · กลุ่มสาระฯ ${selectedUser.learningArea}` : ''}
                      </div>
                      {selectedUser.invitedByCode && (
                        <div className="text-[10.5px] text-emerald-600 font-bold mt-0.5">
                          สมัครผ่านรหัสคำเชิญ: {selectedUser.invitedByCode}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        selectedUser.id === currentUser?.id
                          ? setOwnPasswordModalOpen(true)
                          : openCredentialsModal(selectedUser)
                      }
                      className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black inline-flex items-center gap-1 cursor-pointer transition"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> ตั้งรหัสผ่านใหม่
                    </button>
                    {selectedUser.id !== 'usr-super-admin' && (
                      <>
                        <select
                          aria-label="ระดับชั้นประจำชั้น"
                          value={selectedUser.homeroomGradeLevel || 'ป.4'}
                          onChange={(e) =>
                            updatePermsMutation.mutate({
                              userId: selectedUser.id,
                              patch: { homeroomGradeLevel: e.target.value },
                            })
                          }
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                        >
                          {SCHOOL_GRADES_LIST.map((g) => (
                            <option key={g} value={g}>
                              ประจำชั้น {g}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            updatePermsMutation.mutate({
                              userId: selectedUser.id,
                              patch: { isActive: !selectedUser.isActive },
                            })
                          }
                          className={`px-3 py-1.5 rounded-xl font-black cursor-pointer transition ${
                            selectedUser.isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                          }`}
                        >
                          {selectedUser.isActive ? '● เปิดใช้งานอยู่' : '○ ระงับบัญชี'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`ยืนยันลบบัญชี "${selectedUser.fullName}" ออกจากระบบ?`)) {
                              deleteUserMutation.mutate(selectedUser.id);
                            }
                          }}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="ลบบัญชีนี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {selectedUser.role === 'SUPER_ADMIN' ? (
                  <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-4 text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    บัญชีระดับ <b>SUPER_ADMIN</b> มีสิทธิ์เข้าถึงทุกเมนูในระบบ รวมถึงเมนูตั้งค่าระบบ จัดการสิทธิ์ และสำรองฐานข้อมูลโดยอัตโนมัติ
                  </div>
                ) : (
                  <>
                    {/* Quick Role Presets for Teacher */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-black text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" /> ชุดสิทธิ์ด่วน:
                      </span>
                      <button
                        type="button"
                        onClick={() => applyTeacherPreset(selectedUser, ['CLASSROOM'])}
                        className="px-3 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 font-black cursor-pointer"
                      >
                        เฉพาะงานธุรการชั้นเรียน (ค่าเริ่มต้น)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyTeacherPreset(selectedUser, ['CLASSROOM', 'PROCUREMENT'])
                        }
                        className="px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 font-black cursor-pointer"
                      >
                        ธุรการ + งานพัสดุและครุภัณฑ์
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyTeacherPreset(selectedUser, ['CLASSROOM', 'INNOVATION'])
                        }
                        className="px-3 py-1.5 rounded-full bg-fuchsia-50 hover:bg-fuchsia-100 dark:bg-fuchsia-950/50 text-fuchsia-800 dark:text-fuchsia-200 font-black cursor-pointer"
                      >
                        ธุรการ + นวัตกรรมและ AI
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyTeacherPreset(selectedUser, [
                            'CLASSROOM',
                            'INNOVATION',
                            'PROCUREMENT',
                            'GENERAL',
                          ])
                        }
                        className="px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-black cursor-pointer"
                      >
                        เปิดครบทุกงาน (4 เสาหลัก)
                      </button>
                    </div>

                    {/* Per-Pillar & Per-Menu Real-Time Toggle Switches */}
                    <div className="space-y-4">
                      {PILLAR_GROUPS_FOR_TEACHERS.map((pillar) => {
                        const meta = PILLAR_METADATA[pillar];
                        const pMenus = menusByPillar.get(pillar) || [];
                        if (pMenus.length === 0) return null;
                        const enabledCount = pMenus.filter((m) =>
                          (selectedUser.allowedMenuIds || []).includes(m.id)
                        ).length;
                        const allOn = enabledCount === pMenus.length;

                        return (
                          <div
                            key={pillar}
                            className="rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden"
                          >
                            <div className="bg-slate-50 dark:bg-slate-950/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800">
                              <div>
                                <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                                  <span>{meta.titleTh}</span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${meta.badgeClass}`}
                                  >
                                    เปิด {enabledCount}/{pMenus.length} เมนู
                                  </span>
                                </div>
                                <div className="text-[10.5px] text-slate-500">{meta.subtitleTh}</div>
                              </div>

                              <button
                                type="button"
                                disabled={updatePermsMutation.isPending}
                                onClick={() => handleTogglePillar(selectedUser, pillar, !allOn)}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-black cursor-pointer transition ${
                                  allOn
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                    : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                                }`}
                              >
                                {allOn ? '✓ ปิดทั้งกลุ่มงานนี้' : 'เปิดทั้งกลุ่มงานนี้'}
                              </button>
                            </div>

                            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {pMenus.map((m) => {
                                const isAllowed = (selectedUser.allowedMenuIds || []).includes(m.id);
                                return (
                                  <div
                                    key={m.id}
                                    className={`px-4 py-2.5 flex items-center justify-between gap-3 text-xs transition ${
                                      isAllowed
                                        ? 'bg-white dark:bg-slate-900'
                                        : 'bg-slate-50/40 dark:bg-slate-950/30 opacity-75'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                        {m.parent_id && (
                                          <span className="text-slate-300 dark:text-slate-600">↳</span>
                                        )}
                                        <span className="truncate">{m.title_th}</span>
                                      </div>
                                      <div className="text-[10px] font-mono text-slate-400">
                                        {m.route_path}
                                      </div>
                                    </div>

                                    {/* Real-Time Toggle Switch */}
                                    <button
                                      type="button"
                                      role="switch"
                                      aria-checked={isAllowed}
                                      aria-label={`เปิดปิดสิทธิ์เมนู ${m.title_th}`}
                                      disabled={updatePermsMutation.isPending}
                                      onClick={() => handleToggleSingleMenu(selectedUser, m)}
                                      className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                                        isAllowed
                                          ? 'bg-emerald-500'
                                          : 'bg-slate-300 dark:bg-slate-700'
                                      }`}
                                    >
                                      <span
                                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                                          isAllowed ? 'translate-x-6' : 'translate-x-0'
                                        }`}
                                      />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      ) : activeTab === 'INVITES' ? (
        /* TAB 2: INVITE CODES MANAGEMENT */
        <div className="space-y-5">
          {/* Create Invite Code Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createInviteMutation.mutate();
            }}
            className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
          >
            <div>
              <h2 className="text-sm font-black flex items-center gap-1.5 text-slate-900 dark:text-white">
                <Plus className="w-4 h-4 text-emerald-600" /> สร้างรหัสคำเชิญใหม่สำหรับครูในโรงเรียน (`invite_codes`)
              </h2>
              <p className="text-[11px] text-slate-500">
                สามารถกำหนดรหัสเองหรือเว้นว่างให้ระบบสุ่มรหัสให้อัตโนมัติ พร้อมจำกัดจำนวนครั้งที่ใช้ได้และวันหมดอายุ
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-black">รหัสคำเชิญ (เว้นว่าง = สุ่มอัตโนมัติ)</span>
                <input
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                  placeholder="เช่น HADKET2570"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-black uppercase"
                />
              </label>

              <label className="space-y-1">
                <span className="font-black">คำอธิบาย / ชื่อกลุ่มครู</span>
                <input
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-black">จำนวนครั้งที่ใช้ได้สูงสุด (Max Uses)</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={newMaxUses}
                  onChange={(e) => setNewMaxUses(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-black"
                />
              </label>

              <label className="space-y-1">
                <span className="font-black">วันหมดอายุ (ไม่บังคับ)</span>
                <input
                  type="date"
                  value={newExpiresAt}
                  onChange={(e) => setNewExpiresAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={createInviteMutation.isPending}
              className="px-5 py-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
            >
              {createInviteMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              <span>สร้างรหัสคำเชิญใหม่</span>
            </button>
          </form>

          {/* Invite Codes List */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black">รายการรหัสคำเชิญทั้งหมด ({invites.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-black">รหัสคำเชิญ (Code)</th>
                    <th className="px-4 py-3 font-black">รายละเอียด</th>
                    <th className="px-4 py-3 font-black">การใช้งาน</th>
                    <th className="px-4 py-3 font-black">วันหมดอายุ</th>
                    <th className="px-4 py-3 font-black">สถานะ</th>
                    <th className="px-4 py-3 font-black text-right">จัดการ / คัดลอก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {invites.map((inv) => {
                    const pct = Math.min(100, Math.round((inv.used_count / Math.max(1, inv.max_uses)) * 100));
                    const expired = Boolean(inv.expires_at && new Date(inv.expires_at).getTime() < Date.now());
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <span className="px-3 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-mono font-black text-xs tracking-wider">
                            {inv.code}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-700 dark:text-slate-200">
                          {inv.label || '-'}
                        </td>
                        <td className="px-4 py-3 min-w-[130px]">
                          <div className="font-black text-slate-800 dark:text-slate-100 tabular-nums">
                            {inv.used_count} / {inv.max_uses} ครั้ง
                          </div>
                          <div className="w-24 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 mt-1 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {inv.expires_at
                            ? new Date(inv.expires_at).toLocaleDateString('th-TH')
                            : 'ไม่จำกัดเวลา'}
                          {expired && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px] font-black">
                              หมดอายุ
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              toggleInviteMutation.mutate({ id: inv.id, isActive: !inv.is_active })
                            }
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-black cursor-pointer ${
                              inv.is_active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {inv.is_active ? '● เปิดใช้งาน' : '○ ปิดใช้งาน'}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(inv.code);
                                showToast(`คัดลอกรหัสคำเชิญ "${inv.code}" แล้ว!`);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" /> รหัส
                            </button>
                            <button
                              type="button"
                              onClick={() => copyInviteLink(inv.code)}
                              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Link2 className="w-3.5 h-3.5" /> คัดลอกลิงก์เชิญ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`ยืนยันลบรหัสคำเชิญ "${inv.code}"?`)) {
                                  deleteInviteMutation.mutate(inv.id);
                                }
                              }}
                              className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 3: SUPER ADMIN SECURITY & PASSWORD MANAGEMENT */
        <div className="space-y-5">
          {/* Card 1: My Super Admin Account Password & Username */}
          <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-gradient-to-br from-indigo-50/70 via-white to-amber-50/50 dark:from-slate-900 dark:to-slate-950 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[11px] font-black">
                <ShieldCheck className="w-3.5 h-3.5" /> ความปลอดภัยบัญชี Super Admin ของคุณ
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                ตั้งค่ารหัสผ่านและชื่อผู้ใช้ Super Admin ใหม่ทั้งหมด (@{currentUser?.username})
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                หน้าเข้าสู่ระบบได้ล้างรหัสผ่านเริ่มต้นที่เคยติดมากับเว็บไซต์ออกหมดแล้ว กรุณาตั้งรหัสผ่านใหม่ส่วนตัวของคุณเอง (และสามารถเปลี่ยนชื่อผู้ใช้จาก <code>admin</code> เป็นชื่อส่วนตัวได้) เพื่อป้องกันการเข้าสู่ระบบจากเครื่องอื่น
              </p>
              {currentUser?.usingDefaultPassword ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-black">
                  <AlertTriangle className="w-3.5 h-3.5" /> บัญชี Super Admin นี้ยังใช้รหัสผ่านเริ่มต้นอยู่ แนะนำให้เปลี่ยนทันที!
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">
                  <CheckCircle2 className="w-3.5 h-3.5" /> บัญชี Super Admin นี้ตั้งรหัสผ่านส่วนตัวเรียบร้อยแล้ว
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOwnPasswordModalOpen(true)}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black text-xs inline-flex items-center gap-2 shadow-lg cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>เปลี่ยนชื่อผู้ใช้ &amp; รหัสผ่าน Super Admin ของฉัน</span>
              </button>
              <button
                type="button"
                disabled={lockDefaultsMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      'ยืนยันปิดการใช้งานบัญชีทดสอบ/บัญชีอื่นทั้งหมดที่ยังใช้รหัสผ่านเริ่มต้นอยู่? (จะไม่กระทบกับบัญชี Super Admin ของคุณ)'
                    )
                  ) {
                    lockDefaultsMutation.mutate();
                  }
                }}
                className="px-4 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>ปิดบัญชีอื่นที่ยังใช้รหัสเริ่มต้นทั้งหมด</span>
              </button>
            </div>
          </div>

          {/* Card 1B: Dedicated Student Role Account Card (Smart Farm IoT Control) */}
          {(() => {
            const stuAcc = users.find(
              (u) => u.id === 'usr-student-iot' || u.role === 'VIEWER_STUDENT'
            );
            if (!stuAcc) return null;
            return (
              <div
                data-testid="admin-student-account-card"
                className="rounded-[24px] border-2 border-emerald-200 dark:border-emerald-900 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 dark:from-slate-900 dark:to-emerald-950/20 p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 text-[11px] font-black">
                    <Users className="w-3.5 h-3.5" /> บัญชีบทบาทนักเรียน (Smart Farm IoT ม.3)
                  </div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {stuAcc.fullName} · Username: <code className="text-emerald-700 dark:text-emerald-300">@{stuAcc.username}</code>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    ใช้สำหรับให้นักเรียนชั้น ม.3 เข้าสู่ระบบสั่งเปิด-ปิดโซลินอยด์วาล์วในหน้า Smart Farm หน้าบ้าน (<code>/smart-farm</code>) หรือผ่านป๊อปอัปหลัก (ค่าเริ่มต้น <code>student</code> / <code>1234</code> — Super Admin เปลี่ยนรหัสผ่านหรือปิด-เปิดการใช้งานได้ตลอดเวลา)
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${
                        stuAcc.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {stuAcc.isActive ? '● เปิดใช้งานอยู่' : '○ ปิดใช้งานอยู่'}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-black ${
                        stuAcc.usingDefaultPassword
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-indigo-100 text-indigo-800'
                      }`}
                    >
                      {stuAcc.usingDefaultPassword ? 'รหัสผ่านเริ่มต้น (1234)' : 'ตั้งรหัสผ่านใหม่แล้ว ✓'}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openCredentialsModal(stuAcc)}
                    className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" /> แก้ไขชื่อผู้ใช้ &amp; รหัสผ่านนักเรียน
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCredentialsMutation.mutate({
                        userId: stuAcc.id,
                        isActive: !stuAcc.isActive,
                      })
                    }
                    className={`px-4 py-2.5 rounded-2xl font-black text-xs cursor-pointer ${
                      stuAcc.isActive
                        ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {stuAcc.isActive ? 'ปิดการใช้งานชั่วคราว' : 'เปิดใช้งานบัญชีนักเรียน'}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Card 2: All System Accounts Security Audit & Password Reset Table */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Lock className="w-4 h-4 text-indigo-600" />
                  ตรวจสอบรหัสผ่านและความปลอดภัยบัญชีผู้ดูแลระบบและครูทั้งหมด ({users.length} บัญชี)
                </h3>
                <p className="text-[11px] text-slate-500">
                  คุณสามารถตั้งรหัสผ่านใหม่ เปลี่ยนชื่อผู้ใช้ หรือปิดการใช้งานบัญชีที่ไม่ได้ใช้ได้ทันที บันทึกลง Supabase แบบเข้ารหัส bcrypt
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 text-left font-black">ผู้ใช้งาน</th>
                    <th className="px-4 py-3 text-left font-black">Username</th>
                    <th className="px-4 py-3 text-left font-black">บทบาท</th>
                    <th className="px-4 py-3 text-left font-black">ความปลอดภัยรหัสผ่าน</th>
                    <th className="px-4 py-3 text-left font-black">สถานะบัญชี</th>
                    <th className="px-4 py-3 text-right font-black">จัดการรหัสผ่าน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => {
                    const isMe = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-black text-slate-900 dark:text-white">
                            {u.fullName}{' '}
                            {isMe && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9.5px]">
                                คุณ
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-500">{u.position}</div>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-700 dark:text-slate-200">
                          @{u.username}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${ROLE_METADATA[u.role].pillClass}`}
                          >
                            {u.role === 'SUPER_ADMIN' ? 'Super Admin' : u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {u.usingDefaultPassword ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10.5px] font-black">
                              <AlertTriangle className="w-3 h-3" /> ยังใช้รหัสเริ่มต้น!
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-black">
                              <CheckCircle2 className="w-3 h-3" /> รหัสผ่านส่วนตัวปลอดภัย
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10.5px] font-black ${
                              u.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {u.isActive ? '● เปิดใช้งาน' : '○ ปิดใช้งาน'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                isMe ? setOwnPasswordModalOpen(true) : openCredentialsModal(u)
                              }
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" /> ตั้งรหัสผ่านใหม่
                            </button>
                            {u.id !== 'usr-super-admin' && !isMe && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateCredentialsMutation.mutate({
                                    userId: u.id,
                                    isActive: !u.isActive,
                                  })
                                }
                                className={`px-2.5 py-1.5 rounded-xl font-black text-[11px] cursor-pointer ${
                                  u.isActive
                                    ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {u.isActive ? 'ปิดบัญชี' : 'เปิดบัญชี'}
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
          </div>
        </div>
      )}

      {/* Own Super Admin Password Modal */}
      <ChangePasswordModal
        open={ownPasswordModalOpen}
        onClose={() => setOwnPasswordModalOpen(false)}
      />

      {/* Super Admin Reset Other User's Credentials Modal */}
      {credTarget && (
        <div
          className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCredTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[26px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black">ตั้งรหัสผ่าน / ชื่อผู้ใช้ใหม่ให้บัญชี</h3>
                <p className="text-[11px] text-white/90">
                  {credTarget.fullName} (@{credTarget.username})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredTarget(null)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCredError('');
                if (credPassword && credPassword.trim().length < 6) {
                  setCredError('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
                  return;
                }
                if (credPassword && credPassword !== credConfirmPassword) {
                  setCredError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
                  return;
                }
                if (!credPassword && credUsername.trim().toLowerCase() === credTarget.username.toLowerCase()) {
                  setCredError('กรุณากรอกรหัสผ่านใหม่หรือเปลี่ยนชื่อผู้ใช้');
                  return;
                }
                updateCredentialsMutation.mutate({
                  userId: credTarget.id,
                  newUsername:
                    credUsername.trim().toLowerCase() !== credTarget.username.toLowerCase()
                      ? credUsername.trim().toLowerCase()
                      : undefined,
                  newPassword: credPassword || undefined,
                });
              }}
              className="p-5 space-y-3 text-xs"
            >
              {credError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700 font-bold">
                  {credError}
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-black text-slate-700 dark:text-slate-200">
                  ชื่อผู้ใช้งาน (Username)
                </span>
                <input
                  value={credUsername}
                  onChange={(e) => setCredUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-black text-slate-700 dark:text-slate-200">
                  รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
                </span>
                <input
                  type="password"
                  minLength={6}
                  value={credPassword}
                  onChange={(e) => setCredPassword(e.target.value)}
                  placeholder="ตั้งรหัสผ่านใหม่ส่วนตัว..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-black text-slate-700 dark:text-slate-200">
                  ยืนยันรหัสผ่านใหม่
                </span>
                <input
                  type="password"
                  minLength={6}
                  value={credConfirmPassword}
                  onChange={(e) => setCredConfirmPassword(e.target.value)}
                  placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCredTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={updateCredentialsMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {updateCredentialsMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>บันทึกรหัสผ่านใหม่</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
