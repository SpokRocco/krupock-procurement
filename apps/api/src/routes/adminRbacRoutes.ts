import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  AdminUpdateUserCredentialsSchema,
  CreateInviteCodeSchema,
  PillarGroup,
  UpdateInviteCodeSchema,
  UpdateUserPermissionsSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  deleteRelationalRowFromSupabase,
  syncRelationalTableToSupabase,
} from '../store/supabaseAdapter.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requireRole,
} from '../middleware/authRbac.js';
import type { InviteCodeEntity } from '../types/storeTypes.js';

export const adminRbacRouter = Router();

function generateRandomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `KP-${suffix}`;
}

// ============================================================================
// 1. INVITE CODES MANAGEMENT (Super Admin Only)
// ============================================================================
adminRbacRouter.get(
  '/invites',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (_req, res) => {
    const db = getDb();
    const items = [...(db.inviteCodes || [])].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
    res.json({ ok: true, items });
  }
);

adminRbacRouter.post(
  '/invites',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = CreateInviteCodeSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลรหัสคำเชิญไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    if (!Array.isArray(db.inviteCodes)) db.inviteCodes = [];

    const codeClean = (parsed.data.code?.trim() || generateRandomInviteCode()).toUpperCase();
    if (db.inviteCodes.some((i) => i.code.toUpperCase() === codeClean)) {
      res.status(409).json({ ok: false, error: `รหัสคำเชิญ "${codeClean}" มีอยู่ในระบบแล้ว` });
      return;
    }

    const nowIso = new Date().toISOString();
    const created: InviteCodeEntity = {
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: codeClean,
      label: parsed.data.label?.trim() || 'รหัสคำเชิญคณะครูโรงเรียนบ้านหาดเค็ด',
      default_role: parsed.data.defaultRole || 'TEACHER_STAFF',
      max_uses: parsed.data.maxUses,
      used_count: 0,
      expires_at: parsed.data.expiresAt ? new Date(parsed.data.expiresAt).toISOString() : null,
      is_active: parsed.data.isActive ?? true,
      created_by: req.authUser!.fullName,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.inviteCodes.unshift(created);
    saveDb(db);

    void syncRelationalTableToSupabase('invite_codes', [
      {
        id: created.id,
        code: created.code,
        label: created.label,
        default_role: created.default_role,
        max_uses: created.max_uses,
        used_count: created.used_count,
        expires_at: created.expires_at,
        is_active: created.is_active,
        created_by: created.created_by,
        created_at: created.created_at,
        updated_at: created.updated_at,
      },
    ]);

    logAudit(
      req.authUser!,
      'CREATE',
      'USERS_RBAC',
      'InviteCode',
      `สร้างรหัสคำเชิญครูใหม่ "${created.code}" (จำกัด ${created.max_uses} สิทธิ์)`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

adminRbacRouter.patch(
  '/invites/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateInviteCodeSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลอัปเดตรหัสคำเชิญไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const target = (db.inviteCodes || []).find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบรหัสคำเชิญที่ต้องการแก้ไข' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (parsed.data.label !== undefined) target.label = parsed.data.label.trim();
    if (parsed.data.maxUses !== undefined) target.max_uses = parsed.data.maxUses;
    if (parsed.data.expiresAt !== undefined) {
      target.expires_at = parsed.data.expiresAt
        ? new Date(parsed.data.expiresAt).toISOString()
        : null;
    }
    if (parsed.data.isActive !== undefined) target.is_active = parsed.data.isActive;
    target.updated_at = nowIso;

    saveDb(db);

    void syncRelationalTableToSupabase('invite_codes', [
      {
        id: target.id,
        code: target.code,
        label: target.label,
        default_role: target.default_role,
        max_uses: target.max_uses,
        used_count: target.used_count,
        expires_at: target.expires_at,
        is_active: target.is_active,
        created_by: target.created_by,
        created_at: target.created_at,
        updated_at: target.updated_at,
      },
    ]);

    logAudit(
      req.authUser!,
      'UPDATE',
      'USERS_RBAC',
      'InviteCode',
      `อัปเดตรหัสคำเชิญ "${target.code}" (${target.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'})`,
      target.id
    );

    res.json({ ok: true, item: target });
  }
);

adminRbacRouter.delete(
  '/invites/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = (db.inviteCodes || []).find((i) => i.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบรหัสคำเชิญที่ต้องการลบ' });
      return;
    }
    db.inviteCodes = (db.inviteCodes || []).filter((i) => i.id !== target.id);
    saveDb(db);

    void deleteRelationalRowFromSupabase(
      'invite_codes',
      `id=eq.${encodeURIComponent(target.id)}`
    );

    logAudit(
      req.authUser!,
      'DELETE',
      'USERS_RBAC',
      'InviteCode',
      `ลบรหัสคำเชิญ "${target.code}"`,
      target.id
    );

    res.json({ ok: true, deletedId: target.id });
  }
);

// ============================================================================
// 2. ADMIN PERMISSION MATRIX (Dynamic Per-Teacher Menu Access Control)
// ============================================================================
adminRbacRouter.get(
  '/rbac-matrix',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (_req, res) => {
    const db = getDb();
    const adminMenus = [...db.navigationMenus]
      .filter((m) => m.is_visible && (m.menu_scope || 'ADMIN') !== 'PUBLIC')
      .sort((a, b) => a.sort_order - b.sort_order);

    // Keep Supabase system_menus relational table synchronized in background
    void syncRelationalTableToSupabase(
      'system_menus',
      adminMenus.map((m) => ({
        id: m.id,
        parent_id: m.parent_id,
        pillar_group: m.pillar_group,
        title_th: m.title_th,
        title_en: m.title_en,
        slug: m.slug,
        route_path: m.route_path,
        icon_name: m.icon_name,
        sort_order: m.sort_order,
        is_visible: m.is_visible,
        is_system_locked: m.is_system_locked,
        allowed_role_codes: m.allowed_role_codes,
        menu_type: m.menu_type,
        menu_scope: m.menu_scope || 'ADMIN',
        updated_at: m.updatedAt,
      }))
    );

    const users = await Promise.all(
      db.users.map(async ({ passwordHash, ...u }) => {
        let usingDefaultPassword = false;
        try {
          usingDefaultPassword = await bcrypt.compare('1234', passwordHash);
        } catch {
          usingDefaultPassword = false;
        }
        // Compute effective menu IDs so Admin sees accurate initial toggle states even for legacy users
        const effectiveMenuIds =
          u.role === 'SUPER_ADMIN'
            ? adminMenus.map((m) => m.id)
            : u.useCustomMenuPermissions
            ? u.allowedMenuIds || []
            : adminMenus
                .filter(
                  (m) =>
                    m.pillar_group !== 'SYSTEM' && m.allowed_role_codes.includes(u.role)
                )
                .map((m) => m.id);

        return {
          ...u,
          useCustomMenuPermissions: Boolean(u.useCustomMenuPermissions),
          allowedMenuIds: effectiveMenuIds,
          usingDefaultPassword,
        };
      })
    );

    res.json({
      ok: true,
      users,
      menus: adminMenus,
      invites: [...(db.inviteCodes || [])].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      ),
    });
  }
);

adminRbacRouter.put(
  '/users/:id/permissions',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateUserPermissionsSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลสิทธิ์การใช้งานไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบบัญชีผู้ใช้ที่ระบุ' });
      return;
    }

    // Protect primary Super Admin from accidentally locking self out
    if (target.id === 'usr-super-admin' && parsed.data.isActive === false) {
      res.status(400).json({ ok: false, error: 'ไม่สามารถปิดการใช้งานบัญชี Super Admin หลักได้' });
      return;
    }

    const d = parsed.data;
    if (d.role !== undefined && target.id !== 'usr-super-admin') target.role = d.role;
    if (d.isActive !== undefined) target.isActive = d.isActive;
    if (d.homeroomGradeLevel !== undefined) target.homeroomGradeLevel = d.homeroomGradeLevel;
    if (d.learningArea !== undefined) target.learningArea = d.learningArea;
    if (d.phone !== undefined) target.phone = d.phone;
    if (d.position !== undefined) target.position = d.position;
    if (d.academicStanding !== undefined) target.academicStanding = d.academicStanding;

    if (d.allowedMenuIds !== undefined) {
      const validNonSystemIds = new Set(
        db.navigationMenus.filter((m) => m.pillar_group !== 'SYSTEM').map((m) => m.id)
      );
      const cleanIds =
        target.role === 'SUPER_ADMIN'
          ? []
          : Array.from(new Set(d.allowedMenuIds.filter((id) => validNonSystemIds.has(id))));
      target.allowedMenuIds = cleanIds;
      target.useCustomMenuPermissions =
        d.useCustomMenuPermissions !== undefined
          ? d.useCustomMenuPermissions
          : target.role !== 'SUPER_ADMIN';

      // Auto-derive assignedPillars from the enabled menus so backend pillar checks stay 100% in sync!
      const derivedPillars = new Set<PillarGroup>();
      for (const m of db.navigationMenus) {
        if (cleanIds.includes(m.id) && m.pillar_group !== 'SYSTEM') {
          derivedPillars.add(m.pillar_group);
        }
      }
      target.assignedPillars =
        target.role === 'SUPER_ADMIN'
          ? ['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL']
          : Array.from(derivedPillars);
    } else if (d.assignedPillars !== undefined) {
      target.assignedPillars = d.assignedPillars;
    }

    if (d.useCustomMenuPermissions !== undefined && target.role !== 'SUPER_ADMIN') {
      target.useCustomMenuPermissions = d.useCustomMenuPermissions;
    }

    saveDb(db);

    // Sync relational user_menu_permissions table in Supabase
    const nowIso = new Date().toISOString();
    void (async () => {
      await deleteRelationalRowFromSupabase(
        'user_menu_permissions',
        `user_id=eq.${encodeURIComponent(target.id)}`
      );
      if (target.useCustomMenuPermissions && (target.allowedMenuIds || []).length > 0) {
        const menuMap = new Map(db.navigationMenus.map((m) => [m.id, m.slug]));
        await syncRelationalTableToSupabase(
          'user_menu_permissions',
          (target.allowedMenuIds || []).map((mid) => ({
            id: `${target.id}__${mid}`,
            user_id: target.id,
            username: target.username,
            menu_id: mid,
            menu_slug: menuMap.get(mid) || mid,
            can_access: true,
            granted_by: req.authUser!.fullName,
            updated_at: nowIso,
          }))
        );
      }
    })();

    logAudit(
      req.authUser!,
      'UPDATE',
      'USERS_RBAC',
      'UserPermissions',
      `ปรับสิทธิ์เข้าใช้งานเมนูของ ${target.fullName} (@${target.username}) · เปิดใช้งาน ${(target.allowedMenuIds || []).length} เมนู (${target.assignedPillars.join(', ') || 'ไม่มี'})`,
      target.id
    );

    const { passwordHash: _ph, ...safe } = target;
    res.json({ ok: true, user: safe });
  }
);

adminRbacRouter.delete(
  '/users/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบบัญชีผู้ใช้ที่ต้องการลบ' });
      return;
    }
    if (target.id === 'usr-super-admin' || target.id === req.authUser?.id) {
      res.status(400).json({ ok: false, error: 'ไม่สามารถลบบัญชี Super Admin หลักหรือบัญชีที่กำลังใช้งานอยู่ได้' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    saveDb(db);

    void deleteRelationalRowFromSupabase(
      'user_menu_permissions',
      `user_id=eq.${encodeURIComponent(target.id)}`
    );

    logAudit(
      req.authUser!,
      'DELETE',
      'USERS_RBAC',
      'UserAccount',
      `ลบบัญชีผู้ใช้งาน ${target.fullName} (@${target.username})`,
      target.id
    );

    res.json({ ok: true, deletedId: target.id });
  }
);

// ============================================================================
// 3. SUPER ADMIN ACCOUNT CREDENTIALS & DEFAULT-PASSWORD LOCKDOWN
// ============================================================================
adminRbacRouter.put(
  '/users/:id/credentials',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const parsed = AdminUpdateUserCredentialsSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลการตั้งค่ารหัสผ่านไม่ถูกต้อง',
      });
      return;
    }

    const { newUsername, newPassword, isActive } = parsed.data;
    if (!newUsername && !newPassword && isActive === undefined) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อผู้ใช้ รหัสผ่านใหม่ หรือสถานะบัญชี' });
      return;
    }

    if (newPassword && newPassword.trim() === '1234') {
      res.status(400).json({
        ok: false,
        error: 'ไม่อนุญาตให้ตั้งรหัสผ่านเป็นค่าเริ่มต้น (1234) กรุณากำหนดรหัสผ่านใหม่ที่ปลอดภัย',
      });
      return;
    }

    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบบัญชีผู้ใช้ที่ระบุ' });
      return;
    }

    if (target.id === 'usr-super-admin' && isActive === false) {
      res.status(400).json({ ok: false, error: 'ไม่สามารถปิดการใช้งานบัญชี Super Admin หลักได้' });
      return;
    }

    const changes: string[] = [];
    if (newUsername && newUsername.trim()) {
      const cleanU = newUsername.trim().toLowerCase();
      if (db.users.some((u) => u.id !== target.id && u.username.toLowerCase() === cleanU)) {
        res.status(409).json({ ok: false, error: `ชื่อผู้ใช้ "${cleanU}" ถูกใช้งานแล้ว` });
        return;
      }
      if (cleanU !== target.username) {
        changes.push(`เปลี่ยนชื่อผู้ใช้เป็น @${cleanU}`);
        target.username = cleanU;
      }
    }

    if (newPassword) {
      target.passwordHash = await bcrypt.hash(newPassword, 10);
      target.passwordUpdatedAt = new Date().toISOString();
      changes.push('ตั้งรหัสผ่านใหม่');
    }

    if (isActive !== undefined && target.id !== 'usr-super-admin') {
      target.isActive = isActive;
      changes.push(isActive ? 'เปิดใช้งานบัญชี' : 'ปิดใช้งานบัญชี');
    }

    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'USERS_RBAC',
      'UserCredentials',
      `Super Admin อัปเดตความปลอดภัยบัญชี ${target.fullName} (@${target.username}): ${changes.join(', ') || 'อัปเดตข้อมูล'}`,
      target.id
    );

    const { passwordHash, ...safe } = target;
    let usingDefaultPassword = false;
    try {
      usingDefaultPassword = await bcrypt.compare('1234', passwordHash);
    } catch {
      usingDefaultPassword = false;
    }
    res.json({ ok: true, user: { ...safe, usingDefaultPassword } });
  }
);

adminRbacRouter.post(
  '/security/lock-default-accounts',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const lockedNames: string[] = [];

    for (const u of db.users) {
      if (u.id === 'usr-super-admin' || u.id === req.authUser?.id || !u.isActive) continue;
      let isDefault = false;
      try {
        isDefault = await bcrypt.compare('1234', u.passwordHash);
      } catch {
        isDefault = false;
      }
      if (isDefault) {
        u.isActive = false;
        lockedNames.push(`${u.fullName} (@${u.username})`);
      }
    }

    if (lockedNames.length > 0) {
      saveDb(db);
      logAudit(
        req.authUser!,
        'UPDATE',
        'USERS_RBAC',
        'SecurityLockdown',
        `ปิดการใช้งานบัญชีที่ยังใช้รหัสเริ่มต้นจำนวน ${lockedNames.length} บัญชี: ${lockedNames.join(', ')}`,
        'security-lockdown'
      );
    }

    res.json({
      ok: true,
      lockedCount: lockedNames.length,
      lockedAccounts: lockedNames,
    });
  }
);
