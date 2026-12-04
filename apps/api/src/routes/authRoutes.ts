import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { LoginSchema, RefreshTokenSchema, RegisterTeacherSchema } from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../middleware/authRbac.js';

export const authRouter = Router();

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
    res.status(401).json({ ok: false, error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (ทดสอบใช้รหัส 1234)' });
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
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      position: user.position,
      academicStanding: user.academicStanding,
      role: user.role,
      assignedPillars: user.assignedPillars,
      homeroomGradeLevel: user.homeroomGradeLevel || 'ม.1',
      homeroomRoomNumber: user.homeroomRoomNumber || '1',
      homeroomLevelGroup: user.homeroomLevelGroup || 'LOWER_SECONDARY',
      homeroomConfigured: Boolean(user.homeroomConfigured),
    },
  });
});

authRouter.get('/signup-config', (_req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  res.json({
    ok: true,
    allowTeacherSelfSignup: cfg?.allow_teacher_self_signup ?? true,
    requireInviteCode: Boolean(cfg?.signup_invite_code?.trim()),
    schoolName: cfg?.school_name || db.settings.schoolName,
    affiliation: cfg?.affiliation || db.settings.affiliation,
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

  const expectedCode = (cfg?.signup_invite_code || '').trim();
  if (expectedCode && parsed.data.inviteCode.trim().toUpperCase() !== expectedCode.toUpperCase()) {
    res.status(403).json({
      ok: false,
      error: 'รหัสเชิญครูประจำโรงเรียน (Invite Code) ไม่ถูกต้อง กรุณาสอบถามผู้ดูแลระบบ',
    });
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
  const newUser = {
    id: `usr-teacher-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    username: usernameClean,
    email: parsed.data.email?.trim() || `${usernameClean}@hadket.ac.th`,
    passwordHash,
    fullName: parsed.data.fullName.trim(),
    position: parsed.data.position.trim() || 'ครูผู้สอน',
    academicStanding: parsed.data.academicStanding.trim() || 'ครู',
    role: 'TEACHER_STAFF' as const,
    assignedPillars: ['CLASSROOM', 'INNOVATION'] as Array<'CLASSROOM' | 'INNOVATION' | 'PROCUREMENT' | 'GENERAL'>,
    isActive: true,
    lastLoginAt: nowIso,
  };

  db.users.push(newUser);
  saveDb(db);

  const payload = { sub: newUser.id, username: newUser.username, role: newUser.role };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  logAudit(
    newUser,
    'CREATE',
    'AUTH',
    'UserAccount',
    `ครูผู้สอนสมัครใช้งานระบบต้นแบบ KRUPOCK.COM: ${newUser.fullName} (@${newUser.username})`,
    newUser.id
  );

  res.status(201).json({
    ok: true,
    accessToken,
    refreshToken,
    user: {
      id: newUser.id,
      username: newUser.username,
      email: newUser.email,
      fullName: newUser.fullName,
      position: newUser.position,
      academicStanding: newUser.academicStanding,
      role: newUser.role,
      assignedPillars: newUser.assignedPillars,
    },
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

authRouter.get('/me', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const fullUser = db.users.find((u) => u.id === req.authUser?.id);
  if (!fullUser) {
    res.status(404).json({ ok: false, error: 'User not found' });
    return;
  }
  res.json({
    ok: true,
    user: {
      id: fullUser.id,
      username: fullUser.username,
      email: fullUser.email,
      fullName: fullUser.fullName,
      position: fullUser.position,
      academicStanding: fullUser.academicStanding,
      role: fullUser.role,
      assignedPillars: fullUser.assignedPillars,
      homeroomGradeLevel: fullUser.homeroomGradeLevel || 'ม.1',
      homeroomRoomNumber: fullUser.homeroomRoomNumber || '1',
      homeroomLevelGroup: fullUser.homeroomLevelGroup || 'LOWER_SECONDARY',
      homeroomConfigured: Boolean(fullUser.homeroomConfigured),
    },
    settings: db.settings,
  });
});
