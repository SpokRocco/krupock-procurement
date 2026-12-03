import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  hasPermission,
  PermissionAction,
  PermissionModule,
  RoleCode,
} from '@obec/shared';
import { getDb } from '../store/dataStore.js';

const ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'krupock-access-secret-key-2570-dev';
const REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'krupock-refresh-secret-key-2570-dev';

export interface AuthJwtPayload {
  sub: string;
  username: string;
  role: RoleCode;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    username: string;
    fullName: string;
    position: string;
    role: RoleCode;
    effectiveRole: RoleCode;
    assignedPillars: string[];
  };
}

export function signAccessToken(payload: AuthJwtPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: '2h' });
}

export function signRefreshToken(payload: AuthJwtPayload): string {
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: '7d' });
}

export function verifyRefreshToken(token: string): AuthJwtPayload {
  return jwt.verify(token, REFRESH_SECRET) as AuthJwtPayload;
}

export function authenticateJwt(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
  const token = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : queryToken;

  if (!token) {
    res.status(401).json({ ok: false, error: 'กรุณาเข้าสู่ระบบ (Missing Bearer token)' });
    return;
  }

  try {
    const decoded = jwt.verify(token, ACCESS_SECRET) as AuthJwtPayload;
    const db = getDb();
    const user = db.users.find((u) => u.id === decoded.sub && u.isActive);
    if (!user) {
      res.status(401).json({ ok: false, error: 'บัญชีผู้ใช้งานถูกระงับหรือไม่พบในระบบ' });
      return;
    }

    const previewHeader = req.headers['x-preview-role'];
    const validRoles: RoleCode[] = [
      'SUPER_ADMIN',
      'EXECUTIVE',
      'MODULE_LEAD',
      'TEACHER_STAFF',
      'VIEWER_STUDENT',
    ];
    const effectiveRole =
      user.role === 'SUPER_ADMIN' &&
      typeof previewHeader === 'string' &&
      validRoles.includes(previewHeader as RoleCode)
        ? (previewHeader as RoleCode)
        : user.role;

    req.authUser = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      position: user.position,
      role: user.role,
      effectiveRole,
      assignedPillars: user.assignedPillars,
    };
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Token หมดอายุหรือไม่ถูกต้อง' });
  }
}

export function requireRole(...roles: RoleCode[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        ok: false,
        error: `สิทธิ์ไม่เพียงพอ (ต้องเป็น ${roles.join(' หรือ ')})`,
      });
      return;
    }
    next();
  };
}

export function requirePermission(module: PermissionModule, action: PermissionAction) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const allowed = hasPermission(
      req.authUser.role,
      module,
      action,
      req.authUser.assignedPillars
    );
    if (!allowed) {
      res.status(403).json({
        ok: false,
        error: `สิทธิ์ ${req.authUser.role} ไม่สามารถดำเนินการ ${action} บนโมดูล ${module} ได้`,
      });
      return;
    }
    next();
  };
}
