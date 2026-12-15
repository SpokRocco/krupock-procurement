import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  ChangePasswordSchema,
  LoginSchema,
  RefreshTokenSchema,
  RegisterTeacherSchema,
  VerifyInviteCodeSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { syncRelationalTableToSupabase } from '../store/supabaseAdapter.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../middleware/authRbac.js';
import type { InviteCodeEntity, PlatformDatabase, UserEntity } from '../types/storeTypes.js';

export const authRouter = Router();

async function serializeAuthUser(user: UserEntity) {
  let usingDefaultPassword = false;
  try {
    usingDefaultPassword = await bcrypt.compare('1234', user.passwordHash);
  } catch {
    usingDefaultPassword = false;
  }
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    position: user.position,
    academicStanding: user.academicStanding,
    learningArea: user.learningArea || '',
    phone: user.phone || '',
    avatarUrl: user.avatarUrl || '',
    role: user.role,
    assignedPillars: user.assignedPillars,
    useCustomMenuPermissions: Boolean(user.useCustomMenuPermissions),
    allowedMenuIds: Array.isArray(user.allowedMenuIds) ? user.allowedMenuIds : [],
    homeroomGradeLevel: user.homeroomGradeLevel || 'ป.4',
    homeroomRoomNumber: user.homeroomRoomNumber || '1',
    homeroomLevelGroup: user.homeroomLevelGroup || 'UPPER_PRIMARY',
    homeroomConfigured: Boolean(user.homeroomConfigured),
    usingDefaultPassword,
    passwordUpdatedAt: user.passwordUpdatedAt || undefined,
  };
}

function resolveLevelGroupForGrade(grade: string): string {
  if (grade.startsWith('อ.')) return 'EARLY_CHILDHOOD';
  if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) return 'LOWER_PRIMARY';
  if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) return 'UPPER_PRIMARY';
  return 'LOWER_SECONDARY';
}

function validateInviteCode(
  db: PlatformDatabase,
  rawCode: string
): { valid: true; invite: InviteCodeEntity | null; viaLegacyConfig?: boolean } | { valid: false; error: string } {
  const clean = rawCode.trim().toUpperCase();
  if (!clean) {
    return { valid: false, error: 'กรุณากรอกรหัสคำเชิญจากผู้ดูแลระบบก่อนดำเนินการต่อ' };
  }

  const invites = db.inviteCodes || [];
  const matched = invites.find((i) => i.code.trim().toUpperCase() === clean);
  if (matched) {
    if (!matched.is_active) {
      return { valid: false, error: 'รหัสคำเชิญนี้ถูกปิดการใช้งานแล้ว กรุณาติดต่อผู้ดูแลระบบ' };
    }
    if (matched.expires_at && new Date(matched.expires_at).getTime() < Date.now()) {
      return { valid: false, error: 'รหัสคำเชิญนี้หมดอายุแล้ว กรุณาขอรหัสใหม่จากผู้ดูแลระบบ' };
    }
    if (matched.used_count >= matched.max_uses) {
      return {
        valid: false,
        error: `รหัสคำเชิญนี้ถูกใช้งานครบตามโควตาแล้ว (${matched.used_count}/${matched.max_uses} สิทธิ์)`,
      };
    }
    return { valid: true, invite: matched };
  }

  // Fallback compatibility with legacy single invite code in school config
  const legacyCode = (db.academicSchoolConfig?.signup_invite_code || '').trim().toUpperCase();
  if (legacyCode && clean === legacyCode) {
    return { valid: true, invite: null, viaLegacyConfig: true };
  }

  return {
    valid: false,
    error: 'ไม่พบรหัสคำเชิญนี้ในระบบ หรือรหัสไม่ถูกต้อง กรุณาสอบถามผู้ดูแลระบบโรงเรียนบ้านหาดเค็ด',
  };
}

function getDefaultClassroomMenuIds(db: PlatformDatabase): string[] {
  return db.navigationMenus
    .filter((m) => m.is_visible && m.pillar_group === 'CLASSROOM')
    .map((m) => m.id);
}

function splitThaiFullName(fullName: string): { prefix: string; firstName: string; lastName: string } {
  const trimmed = fullName.trim();
  const prefixes = ['ว่าที่ร้อยตรี', 'ว่าที่ ร.ต.', 'นางสาว', 'นาง', 'นาย', 'ดร.', 'ครู'];
  for (const p of prefixes) {
    if (trimmed.startsWith(p)) {
      const rest = trimmed.slice(p.length).trim();
      const parts = rest.split(/\s+/);
      return {
        prefix: p,
        firstName: parts[0] || rest,
        lastName: parts.slice(1).join(' ') || '',
      };
    }
  }
  const parts = trimmed.split(/\s+/);
  return {
    prefix: '',
    firstName: parts[0] || trimmed,
    lastName: parts.slice(1).join(' ') || '',
  };
}

authRouter.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง' });
    return;
  }

  const db = getDb();
  const user = db.users.find(
    (u) => u.username.toLowerCase() === parsed.data.username.trim().toLowerCase()
  );
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' });
    return;
  }
  if (!user.isActive) {
    res.status(403).json({ ok: false, error: 'บัญชีถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' });
    return;
  }

  user.lastLoginAt = new Date().toISOString();
  saveDb(db);

  const payload = { sub: user.id, username: user.username, role: user.role };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  logAudit(
    user,
    'LOGIN',
    'AUTH',
    'UserSession',
    `${user.fullName} เข้าสู่ระบบ KRUPOCK.COM ด้วยสิทธิ์ ${user.role}`,
    user.id
  );

  res.json({
    ok: true,
    accessToken,
    refreshToken,
    user: await serializeAuthUser(user),
  });
});

authRouter.get('/signup-config', (_req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const activeInvitesCount = (db.inviteCodes || []).filter((i) => i.is_active).length;
  res.json({
    ok: true,
    allowTeacherSelfSignup: cfg?.allow_teacher_self_signup ?? true,
    requireInviteCode: true,
    activeInvitesCount,
    schoolName: cfg?.school_name || db.settings.schoolName,
    affiliation: cfg?.affiliation || db.settings.affiliation,
  });
});

// Step 1 of Invite-Only Registration: Verify Invite Code before displaying teacher profile form
authRouter.post('/verify-invite', (req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  if (cfg && !cfg.allow_teacher_self_signup) {
    res.status(403).json({
      ok: false,
      error: 'ขณะนี้ผู้ดูแลระบบปิดรับการสมัครสมาชิกครูชั่วคราว กรุณาติดต่อผู้ดูแลระบบโรงเรียน',
    });
    return;
  }

  const parsed = VerifyInviteCodeSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: parsed.error.issues[0]?.message || 'กรุณากรอกรหัสคำเชิญให้ถูกต้อง',
    });
    return;
  }

  const check = validateInviteCode(db, parsed.data.code);
  if (!check.valid) {
    res.status(403).json({ ok: false, error: check.error });
    return;
  }

  res.json({
    ok: true,
    invite: check.invite
      ? {
          code: check.invite.code,
          label: check.invite.label,
          defaultRole: check.invite.default_role,
          maxUses: check.invite.max_uses,
          usedCount: check.invite.used_count,
          remainingUses: Math.max(0, check.invite.max_uses - check.invite.used_count),
          expiresAt: check.invite.expires_at,
        }
      : {
          code: parsed.data.code.trim().toUpperCase(),
          label: 'รหัสคำเชิญครูโรงเรียนบ้านหาดเค็ด',
          defaultRole: 'TEACHER_STAFF',
          maxUses: 100,
          usedCount: 0,
          remainingUses: 100,
          expiresAt: null,
        },
    schoolName: cfg?.school_name || db.settings.schoolName,
  });
});

authRouter.post('/register-teacher', async (req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  if (cfg && !cfg.allow_teacher_self_signup) {
    res.status(403).json({
      ok: false,
      error: 'ขณะนี้ผู้ดูแลระบบปิดรับการสมัครสมาชิกครูชั่วคราว กรุณาติดต่อผู้ดูแลระบบโรงเรียน',
    });
    return;
  }

  const parsed = RegisterTeacherSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: parsed.error.issues[0]?.message || 'ข้อมูลการสมัครไม่ถูกต้อง',
    });
    return;
  }

  // Strictly enforce Invite-Only Registration
  const inviteCheck = validateInviteCode(db, parsed.data.inviteCode);
  if (!inviteCheck.valid) {
    res.status(403).json({ ok: false, error: inviteCheck.error });
    return;
  }

  const usernameClean = parsed.data.username.trim().toLowerCase();
  if (db.users.some((u) => u.username.toLowerCase() === usernameClean)) {
    res.status(409).json({
      ok: false,
      error: `ชื่อผู้ใช้ "${usernameClean}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่อผู้ใช้อื่น`,
    });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const nowIso = new Date().toISOString();
  const defaultClassroomMenuIds = getDefaultClassroomMenuIds(db);
  const grade = (parsed.data.homeroomGradeLevel || 'ป.4').trim() || 'ป.4';
  const assignedRole = inviteCheck.invite?.default_role || 'TEACHER_STAFF';

  const newUser: UserEntity = {
    id: `usr-teacher-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    username: usernameClean,
    email: parsed.data.email?.trim() || `${usernameClean}@hadket.ac.th`,
    passwordHash,
    fullName: parsed.data.fullName.trim(),
    position: parsed.data.position.trim() || 'ครูผู้สอน',
    academicStanding: parsed.data.academicStanding.trim() || 'ครู',
    learningArea: parsed.data.learningArea?.trim() || '',
    phone: parsed.data.phone?.trim() || '',
    avatarUrl: parsed.data.avatarUrl?.trim() || '',
    role: assignedRole,
    // Default Teacher Mode grants full "งานธุรการชั้นเรียน" access immediately
    assignedPillars: assignedRole === 'SUPER_ADMIN'
      ? ['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL']
      : ['CLASSROOM'],
    useCustomMenuPermissions: assignedRole !== 'SUPER_ADMIN',
    allowedMenuIds: assignedRole === 'SUPER_ADMIN' ? [] : defaultClassroomMenuIds,
    homeroomGradeLevel: grade,
    homeroomRoomNumber: '1',
    homeroomLevelGroup: resolveLevelGroupForGrade(grade),
    homeroomConfigured: true,
    invitedByCode: parsed.data.inviteCode.trim().toUpperCase(),
    isActive: true,
    createdAt: nowIso,
    lastLoginAt: nowIso,
  };

  db.users.push(newUser);

  // Increment invite code usage counter
  if (inviteCheck.invite) {
    inviteCheck.invite.used_count += 1;
    inviteCheck.invite.updated_at = nowIso;
    void syncRelationalTableToSupabase('invite_codes', [
      {
        id: inviteCheck.invite.id,
        code: inviteCheck.invite.code,
        label: inviteCheck.invite.label,
        default_role: inviteCheck.invite.default_role,
        max_uses: inviteCheck.invite.max_uses,
        used_count: inviteCheck.invite.used_count,
        expires_at: inviteCheck.invite.expires_at,
        is_active: inviteCheck.invite.is_active,
        created_by: inviteCheck.invite.created_by,
        updated_at: nowIso,
      },
    ]);
  }

  // Auto-link teacher profile into Master Teacher Directory so roster & homeroom stay synced
  if (!Array.isArray(db.schoolMasterTeachers)) {
    db.schoolMasterTeachers = [];
  }
  const existingMasterTeacher = db.schoolMasterTeachers.find(
    (t) =>
      t.linked_user_id === newUser.id ||
      t.full_name.trim().toLowerCase() === newUser.fullName.trim().toLowerCase()
  );
  if (existingMasterTeacher) {
    existingMasterTeacher.linked_user_id = newUser.id;
    if (newUser.avatarUrl) existingMasterTeacher.photo_url = newUser.avatarUrl;
    if (newUser.phone) existingMasterTeacher.phone = newUser.phone;
    if (newUser.learningArea) existingMasterTeacher.subject_group = newUser.learningArea;
    existingMasterTeacher.updated_at = nowIso;
  } else {
    const split = splitThaiFullName(newUser.fullName);
    db.schoolMasterTeachers.push({
      id: `mt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      prefix: split.prefix,
      first_name: split.firstName,
      last_name: split.lastName,
      full_name: newUser.fullName,
      assigned_grades: [grade],
      role_mode: assignedRole === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'HOMEROOM_TEACHER',
      position: `${newUser.position}${newUser.academicStanding ? ` (${newUser.academicStanding})` : ''}`,
      subject_group: newUser.learningArea || '',
      phone: newUser.phone || '',
      email: newUser.email,
      line_id: '',
      employee_code: '',
      note: `สมัครผ่านรหัสคำเชิญ ${newUser.invitedByCode || ''}`.trim(),
      photo_url: newUser.avatarUrl || '',
      linked_user_id: newUser.id,
      status: 'ACTIVE',
      created_at: nowIso,
      updated_at: nowIso,
    });
  }

  // Mirror default menu permissions to Supabase relational table
  if (newUser.useCustomMenuPermissions && defaultClassroomMenuIds.length > 0) {
    const menuMap = new Map(db.navigationMenus.map((m) => [m.id, m.slug]));
    void syncRelationalTableToSupabase(
      'user_menu_permissions',
      defaultClassroomMenuIds.map((mid) => ({
        id: `${newUser.id}__${mid}`,
        user_id: newUser.id,
        username: newUser.username,
        menu_id: mid,
        menu_slug: menuMap.get(mid) || mid,
        can_access: true,
        granted_by: `invite:${newUser.invitedByCode || 'system'}`,
        updated_at: nowIso,
      }))
    );
  }

  saveDb(db);

  const payload = { sub: newUser.id, username: newUser.username, role: newUser.role };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  logAudit(
    newUser,
    'CREATE',
    'AUTH',
    'UserAccount',
    `ครูผู้สอนสมัครสมาชิกผ่าน Invite Code (${newUser.invitedByCode}): ${newUser.fullName} (@${newUser.username}) · สิทธิ์เริ่มต้นงานธุรการ (${defaultClassroomMenuIds.length} เมนู)`,
    newUser.id
  );

  res.status(201).json({
    ok: true,
    accessToken,
    refreshToken,
    user: await serializeAuthUser(newUser),
  });
});

authRouter.post('/refresh', (req, res) => {
  const parsed = RefreshTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: 'Refresh token invalid' });
    return;
  }
  const db = getDb();
  if (db.revokedRefreshTokens.includes(parsed.data.refreshToken)) {
    res.status(401).json({ ok: false, error: 'Refresh token revoked' });
    return;
  }
  try {
    const payload = verifyRefreshToken(parsed.data.refreshToken);
    const user = db.users.find((u) => u.id === payload.sub && u.isActive);
    if (!user) {
      res.status(401).json({ ok: false, error: 'User not found' });
      return;
    }
    const accessToken = signAccessToken({
      sub: user.id,
      username: user.username,
      role: user.role,
    });
    res.json({ ok: true, accessToken });
  } catch {
    res.status(401).json({ ok: false, error: 'Invalid refresh token' });
  }
});

authRouter.post('/logout', (req, res) => {
  const { refreshToken } = (req.body || {}) as { refreshToken?: string };
  if (refreshToken) {
    const db = getDb();
    if (!db.revokedRefreshTokens.includes(refreshToken)) {
      db.revokedRefreshTokens.push(refreshToken);
      saveDb(db);
    }
  }
  res.json({ ok: true });
});

authRouter.get('/me', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const fullUser = db.users.find((u) => u.id === req.authUser?.id);
  if (!fullUser) {
    res.status(404).json({ ok: false, error: 'User not found' });
    return;
  }
  res.json({
    ok: true,
    user: await serializeAuthUser(fullUser),
    settings: db.settings,
  });
});

// Self-service password (and optional Super Admin username) update
authRouter.post('/change-password', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const parsed = ChangePasswordSchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      error: parsed.error.issues[0]?.message || 'ข้อมูลการเปลี่ยนรหัสผ่านไม่ถูกต้อง',
    });
    return;
  }

  const { currentPassword, newPassword, newUsername, refreshToken } = parsed.data;
  if (newPassword.trim() === '1234') {
    res.status(400).json({
      ok: false,
      error: 'ไม่อนุญาตให้ตั้งรหัสผ่านเป็นค่าเริ่มต้น (1234) กรุณากำหนดรหัสผ่านใหม่ที่ปลอดภัยกว่านี้',
    });
    return;
  }

  const db = getDb();
  const fullUser = db.users.find((u) => u.id === req.authUser?.id);
  if (!fullUser) {
    res.status(404).json({ ok: false, error: 'ไม่พบบัญชีผู้ใช้งาน' });
    return;
  }

  const currentOk = await bcrypt.compare(currentPassword, fullUser.passwordHash);
  if (!currentOk) {
    res.status(401).json({ ok: false, error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' });
    return;
  }

  const oldUsername = fullUser.username;
  if (newUsername && newUsername.trim() && fullUser.role === 'SUPER_ADMIN') {
    const cleanNextUsername = newUsername.trim().toLowerCase();
    const taken = db.users.some(
      (u) => u.id !== fullUser.id && u.username.toLowerCase() === cleanNextUsername
    );
    if (taken) {
      res.status(409).json({
        ok: false,
        error: `ชื่อผู้ใช้ "${cleanNextUsername}" ถูกใช้งานแล้ว กรุณาใช้ชื่ออื่น`,
      });
      return;
    }
    fullUser.username = cleanNextUsername;
  }

  const nowIso = new Date().toISOString();
  fullUser.passwordHash = await bcrypt.hash(newPassword, 10);
  fullUser.passwordUpdatedAt = nowIso;

  if (refreshToken && !db.revokedRefreshTokens.includes(refreshToken)) {
    db.revokedRefreshTokens.push(refreshToken);
  }

  saveDb(db);

  const payload = { sub: fullUser.id, username: fullUser.username, role: fullUser.role };
  const nextAccessToken = signAccessToken(payload);
  const nextRefreshToken = signRefreshToken(payload);

  const usernameChangedMsg =
    oldUsername !== fullUser.username
      ? ` และเปลี่ยนชื่อผู้ใช้จาก @${oldUsername} เป็น @${fullUser.username}`
      : '';
  logAudit(
    fullUser,
    'UPDATE',
    'AUTH',
    'UserSecurity',
    `${fullUser.fullName} เปลี่ยนรหัสผ่านใหม่สำเร็จ${usernameChangedMsg}`,
    fullUser.id
  );

  res.json({
    ok: true,
    accessToken: nextAccessToken,
    refreshToken: nextRefreshToken,
    user: await serializeAuthUser(fullUser),
  });
});
