import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, AuthUser, getStoredSession } from '../lib/apiClient';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ open, onClose }) => {
  const { user, applyUpdatedSession } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [newUsername, setNewUsername] = useState(user?.username || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (open) {
      setNewUsername(user?.username || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setSuccessMsg('');
    }
  }, [open, user?.username]);

  if (!open || !user) return null;

  const strengthScore = (() => {
    let s = 0;
    if (newPassword.length >= 6) s += 1;
    if (newPassword.length >= 10) s += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) s += 1;
    if (/[0-9]/.test(newPassword) && /[^A-Za-z0-9]/.test(newPassword)) s += 1;
    return s;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (newPassword.trim().length < 6) {
      setError('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (newPassword.trim() === '1234') {
      setError('ไม่อนุญาตให้ใช้รหัสเริ่มต้น 1234 กรุณาตั้งรหัสผ่านใหม่ที่ปลอดภัยกว่านี้');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    setLoading(true);
    try {
      const payload: Record<string, string> = {
        currentPassword,
        newPassword,
      };
      if (isSuperAdmin && newUsername.trim() && newUsername.trim().toLowerCase() !== user.username.toLowerCase()) {
        payload.newUsername = newUsername.trim().toLowerCase();
      }
      const rt = getStoredSession().refreshToken;
      if (rt) payload.refreshToken = rt;

      const res = await apiRequest<{
        ok: boolean;
        accessToken: string;
        refreshToken: string;
        user: AuthUser;
      }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      applyUpdatedSession(res.accessToken, res.refreshToken, res.user);
      setSuccessMsg(
        `บันทึกรหัสผ่านใหม่ลงฐานข้อมูล Supabase เรียบร้อยแล้ว! (ชื่อผู้ใช้ปัจจุบัน: @${res.user.username})`
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
      >
        <div className="bg-gradient-to-r from-indigo-700 via-violet-700 to-fuchsia-600 px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black">
                {isSuperAdmin ? 'ตั้งค่าบัญชี & รหัสผ่าน Super Admin' : 'เปลี่ยนรหัสผ่านผู้ใช้งาน'}
              </h3>
              <p className="text-[11px] text-white/85">
                {user.fullName} (@{user.username}) · เข้ารหัส bcrypt และบันทึกลง Supabase ทันที
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4 text-xs">
          {user.usingDefaultPassword && !successMsg && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3 text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-black">บัญชีนี้ยังใช้รหัสผ่านเริ่มต้นอยู่</div>
                <div className="text-[11px] opacity-90">
                  กรุณากำหนดรหัสผ่านใหม่ส่วนตัวของคุณทันที (และสามารถเปลี่ยน Username จากเดิมได้ด้วย) เพื่อป้องกันการเข้าถึงจากเครื่องอื่น
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-rose-700 dark:text-rose-200 font-bold">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-emerald-800 dark:text-emerald-200 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {isSuperAdmin && (
            <div className="space-y-1">
              <label className="font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                ชื่อผู้ใช้งาน Super Admin (ปรับเปลี่ยนได้ตามต้องการ)
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="เช่น krupock.admin (ภาษาอังกฤษ ตัวเลข . _ -)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold"
              />
              <div className="text-[10.5px] text-slate-500">
                สามารถเปลี่ยนจาก <code>@{user.username}</code> เป็นชื่อผู้ใช้ส่วนตัวใหม่ หรือคงชื่อเดิมไว้ก็ได้
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="font-black text-slate-700 dark:text-slate-200 block">
              รหัสผ่านปัจจุบัน *
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านปัจจุบันเพื่อยืนยันตัวตน"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-10 py-2.5 text-sm font-bold"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 cursor-pointer"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-black text-slate-700 dark:text-slate-200 block">
              รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร) *
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="ตั้งรหัสผ่านใหม่ส่วนตัวของคุณ"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-10 py-2.5 text-sm font-bold"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 cursor-pointer"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {newPassword.length > 0 && (
              <div className="flex items-center gap-1.5 pt-1">
                {[1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    className={`h-1.5 flex-1 rounded-full ${
                      strengthScore >= lvl
                        ? strengthScore <= 1
                          ? 'bg-rose-500'
                          : strengthScore === 2
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                        : 'bg-slate-200 dark:bg-slate-800'
                    }`}
                  />
                ))}
                <span className="text-[10px] font-black text-slate-500 ml-1">
                  {strengthScore <= 1 ? 'อ่อน' : strengthScore === 2 ? 'ปานกลาง' : 'ปลอดภัยดี'}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-black text-slate-700 dark:text-slate-200 block">
              ยืนยันรหัสผ่านใหม่อีกครั้ง *
            </label>
            <input
              type={showNew ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="พิมพ์รหัสผ่านใหม่อีกครั้งให้ตรงกัน"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-bold"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{loading ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
