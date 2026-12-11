import { Router } from 'express';
import {
  CreateMenuSchema,
  ReorderMenusSchema,
  RoleCode,
  UpdateMenuSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
  requireRole,
} from '../middleware/authRbac.js';
import type { GeneralTaskEntity, MenuEntity } from '../types/storeTypes.js';

export const dashboardAndMenuRouter = Router();

interface MenuTreeNode extends MenuEntity {
  children: MenuTreeNode[];
}

function filterMenusForUser(
  allMenus: MenuEntity[],
  authUser: AuthenticatedRequest['authUser']
): MenuEntity[] {
  const effectiveRole: RoleCode = authUser!.effectiveRole;
  // First pass: role & visibility gate
  const roleAllowed = allMenus.filter(
    (m) => m.is_visible && m.allowed_role_codes.includes(effectiveRole)
  );

  // Super Admin in real mode sees all menus for SUPER_ADMIN
  if (effectiveRole === 'SUPER_ADMIN') {
    return roleAllowed;
  }

  // If teacher uses granular per-menu RBAC permissions, strictly show ONLY granted menus (+ their parent folders!)
  if (authUser?.useCustomMenuPermissions && authUser.role !== 'SUPER_ADMIN') {
    const allowedSet = new Set(authUser.allowedMenuIds || []);
    const parentIdsNeeded = new Set<string>();
    for (const m of allMenus) {
      if (allowedSet.has(m.id) && m.parent_id) {
        parentIdsNeeded.add(m.parent_id);
      }
    }
    return allMenus.filter(
      (m) =>
        m.is_visible &&
        m.pillar_group !== 'SYSTEM' &&
        (allowedSet.has(m.id) || parentIdsNeeded.has(m.id))
    );
  }

  return roleAllowed;
}
function buildMenuTree(flat: MenuEntity[]): MenuTreeNode[] {
  const sorted = [...flat].sort((a, b) => a.sort_order - b.sort_order);
  const byId = new Map<string, MenuTreeNode>();
  sorted.forEach((m) => byId.set(m.id, { ...m, children: [] }));

  const roots: MenuTreeNode[] = [];
  for (const node of byId.values()) {
    if (node.parent_id && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

// ---------------------------------------------------------------------------
// Dashboard Summary (4 Pillars KPI + Recharts Data + Action Queue + Feed)
// ---------------------------------------------------------------------------
dashboardAndMenuRouter.get('/dashboard/summary', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.authUser!.effectiveRole;
  const academicYearId =
    typeof req.query.academicYearId === 'string' && req.query.academicYearId.trim()
      ? req.query.academicYearId.trim()
      : `${db.settings.semester}/${db.settings.academicYear}`;

  const totalStudents = db.students.length;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAtt = db.attendanceRecords.filter((a) => a.attendanceDate === todayStr);
  const presentToday =
    todayAtt.length > 0
      ? todayAtt.filter((a) => a.status === 'PRESENT' || a.status === 'LATE').length
      : Math.max(0, totalStudents - 1);
  const attendancePct = totalStudents > 0 ? Math.round((presentToday / totalStudents) * 100) : 100;
  const atRiskStudents = db.homeVisits.filter((h) => h.sdqRiskLevel !== 'NORMAL').length;

  const activeInnovations = db.innovations.filter((i) => i.status !== 'ARCHIVED').length;
  const publishedShowcaseCount = db.innovations.filter((i) => i.isPublicShowcase).length;
  const totalAwards = db.innovations.reduce((s, i) => s + i.awardsJson.length, 0);

  const pendingProcurements = db.procurements.filter((p) => p.workflowStatus === 'PENDING_APPROVAL');
  const totalAssets = db.assets.length;
  const totalAssetValue = db.assets.reduce((s, a) => s + a.totalValue, 0);
  const overdueBorrows = db.assetTransactions.filter(
    (t) => t.txType === 'BORROW' && !t.returnedAt && t.dueDate && new Date(t.dueDate) < new Date()
  ).length;

  const visibleTasks = db.generalTasks.filter((t) => t.pillarTag !== 'CUSTOM_PAGE');
  const doneTasks = visibleTasks.filter((t) => t.kanbanStatus === 'DONE').length;
  const projectCompletionPct =
    visibleTasks.length > 0 ? Math.round((doneTasks / visibleTasks.length) * 100) : 0;
  const budgetAllocated = visibleTasks.reduce((s, t) => s + t.budgetAmount, 0);
  const budgetSpent = visibleTasks.reduce((s, t) => s + t.spentAmount, 0);

  // Charts Data for Recharts
  const attendanceTrend = [
    { day: 'จ.', presentPct: 95, latePct: 5 },
    { day: 'อ.', presentPct: 92, latePct: 4 },
    { day: 'พ.', presentPct: 98, latePct: 2 },
    { day: 'พฤ.', presentPct: 90, latePct: 6 },
    { day: 'วันนี้', presentPct: attendancePct, latePct: Math.max(0, 100 - attendancePct) },
  ];

  const budgetChart = [
    {
      name: 'มาตรฐานที่ 1 (ผู้เรียน)',
      allocated: visibleTasks
        .filter((t) => t.obecStandard === 'STD_1_LEARNER')
        .reduce((s, t) => s + t.budgetAmount, 0),
      spent: visibleTasks
        .filter((t) => t.obecStandard === 'STD_1_LEARNER')
        .reduce((s, t) => s + t.spentAmount, 0),
    },
    {
      name: 'มาตรฐานที่ 2 (บริหาร)',
      allocated: visibleTasks
        .filter((t) => t.obecStandard === 'STD_2_MANAGEMENT')
        .reduce((s, t) => s + t.budgetAmount, 0),
      spent: visibleTasks
        .filter((t) => t.obecStandard === 'STD_2_MANAGEMENT')
        .reduce((s, t) => s + t.spentAmount, 0),
    },
    {
      name: 'การจัดซื้อจัดจ้าง 2570',
      allocated: 20000,
      spent: db.procurements.reduce((s, p) => s + p.totalAmount, 0),
    },
  ];

  const assetConditionChart = [
    { name: 'ใช้งานปกติ', value: db.assets.filter((a) => a.conditionStatus === 'NORMAL').length, fill: '#10B981' },
    { name: 'รอซ่อม / ชำรุด', value: db.assets.filter((a) => a.conditionStatus !== 'NORMAL').length, fill: '#F59E0B' },
  ];

  res.json({
    ok: true,
    academicYearId,
    effectiveRole: role,
    settings: db.settings,
    kpis: {
      classroom: {
        attendancePct,
        presentCount: presentToday,
        totalStudents,
        atRiskStudents,
      },
      innovation: {
        activeProjects: activeInnovations,
        publishedShowcaseCount,
        totalAwards,
      },
      procurement: {
        pendingApprovals: pendingProcurements.length,
        totalAssets,
        totalAssetValue,
        overdueBorrows,
      },
      general: {
        totalProjects: visibleTasks.length,
        completionPct: projectCompletionPct,
        budgetAllocated,
        budgetSpent,
      },
    },
    charts: {
      attendanceTrend,
      budgetChart,
      assetConditionChart,
    },
    pendingApprovals: pendingProcurements,
    upcomingDuties: visibleTasks.slice(0, 5),
    latestInnovations: db.innovations.slice(0, 3),
    recentAuditLogs: db.auditLogs.slice(0, 8),
  });
});

// ---------------------------------------------------------------------------
// Global Command Palette Search (Cmd/Ctrl + K)
// ---------------------------------------------------------------------------
dashboardAndMenuRouter.get('/search', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const db = getDb();
  const role = req.authUser!.effectiveRole;

  const menus = filterMenusForUser(db.navigationMenus, req.authUser)
    .filter(
      (m) =>
        !q ||
        m.title_th.toLowerCase().includes(q) ||
        m.title_en.toLowerCase().includes(q) ||
        m.slug.includes(q)
    )
    .slice(0, 6);

  const students = db.students
    .filter(
      (s) =>
        !q ||
        s.firstName.toLowerCase().includes(q) ||
        s.lastName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q)
    )
    .slice(0, 5);

  const assets = db.assets
    .filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.assetCode.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q)
    )
    .slice(0, 5);

  const innovations = db.innovations
    .filter((i) => !q || i.title.toLowerCase().includes(q) || i.code.toLowerCase().includes(q))
    .slice(0, 5);

  const tasks = db.generalTasks
    .filter((t) => !q || t.title.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
    .slice(0, 5);

  res.json({ ok: true, menus, students, assets, innovations, tasks });
});

// ---------------------------------------------------------------------------
// Dynamic Menus API (GET /tree, GET /manage, POST, PATCH, PUT /reorder, DELETE)
// ---------------------------------------------------------------------------
dashboardAndMenuRouter.get('/menus/public', (_req, res) => {
  const db = getDb();
  const visiblePublic = db.navigationMenus.filter(
    (m) => m.is_visible && (m.menu_scope === 'PUBLIC' || m.menu_scope === 'BOTH')
  );
  res.json({
    ok: true,
    tree: buildMenuTree(visiblePublic),
    flat: [...visiblePublic].sort((a, b) => a.sort_order - b.sort_order),
  });
});

dashboardAndMenuRouter.get('/menus/tree', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const effectiveRole: RoleCode = req.authUser!.effectiveRole;
  const scopeFilter = typeof req.query.scope === 'string' ? req.query.scope.toUpperCase() : 'ADMIN';
  const userMenus = filterMenusForUser(db.navigationMenus, req.authUser);
  const allowed = userMenus.filter((m) => {
    const scope = m.menu_scope || 'ADMIN';
    if (scopeFilter === 'ALL') return true;
    if (scopeFilter === 'PUBLIC') return scope === 'PUBLIC' || scope === 'BOTH';
    return scope === 'ADMIN' || scope === 'BOTH';
  });
  res.json({
    ok: true,
    effectiveRole,
    useCustomMenuPermissions: Boolean(req.authUser?.useCustomMenuPermissions),
    tree: buildMenuTree(allowed),
    flat: [...allowed].sort((a, b) => a.sort_order - b.sort_order),
  });
});

dashboardAndMenuRouter.get(
  '/menus/manage',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (_req, res) => {
    const db = getDb();
    const sorted = [...db.navigationMenus].sort((a, b) => a.sort_order - b.sort_order);
    res.json({
      ok: true,
      items: sorted,
      tree: buildMenuTree(sorted),
    });
  }
);

dashboardAndMenuRouter.post(
  '/menus',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = CreateMenuSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid menu payload' });
      return;
    }

    const db = getDb();
    if (db.navigationMenus.some((m) => m.slug === parsed.data.slug)) {
      res.status(409).json({ ok: false, error: `Slug "${parsed.data.slug}" มีในระบบแล้ว` });
      return;
    }

    const maxOrder = db.navigationMenus.reduce((mx, m) => Math.max(mx, m.sort_order), 0);
    const created: MenuEntity = {
      id: `menu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      parent_id: parsed.data.parent_id ?? null,
      pillar_group: parsed.data.pillar_group,
      title_th: parsed.data.title_th,
      title_en: parsed.data.title_en || '',
      slug: parsed.data.slug,
      route_path: parsed.data.route_path,
      icon_name: parsed.data.icon_name || 'Folder',
      sort_order: parsed.data.sort_order > 0 ? parsed.data.sort_order : maxOrder + 10,
      is_visible: parsed.data.is_visible ?? true,
      is_system_locked: parsed.data.is_system_locked ?? false,
      allowed_role_codes: parsed.data.allowed_role_codes,
      menu_type: parsed.data.menu_type ?? 'INTERNAL',
      menu_scope: parsed.data.menu_scope ?? 'ADMIN',
      config_json: parsed.data.config_json ?? null,
      updatedAt: new Date().toISOString(),
    };

    db.navigationMenus.push(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'MENU_CHANGE',
      'MENU_BUILDER',
      'NavigationMenu',
      `เพิ่มเมนูใหม่ "${created.title_th}" (${created.menu_type})`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

dashboardAndMenuRouter.put(
  '/menus/reorder',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = ReorderMenusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid reorder payload' });
      return;
    }

    const db = getDb();
    const updates = new Map(parsed.data.items.map((x) => [x.id, x]));
    const nowIso = new Date().toISOString();

    db.navigationMenus = db.navigationMenus.map((m) => {
      const upd = updates.get(m.id);
      if (!upd) return m;
      return {
        ...m,
        parent_id: upd.parent_id !== undefined ? upd.parent_id : m.parent_id,
        sort_order: upd.sort_order,
        updatedAt: nowIso,
      };
    });
    saveDb(db);

    logAudit(
      req.authUser!,
      'MENU_CHANGE',
      'MENU_BUILDER',
      'NavigationMenu',
      `จัดลำดับเมนูใหม่ (${parsed.data.items.length} รายการ)`
    );

    res.json({
      ok: true,
      items: [...db.navigationMenus].sort((a, b) => a.sort_order - b.sort_order),
    });
  }
);

dashboardAndMenuRouter.patch(
  '/menus/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateMenuSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid update payload' });
      return;
    }

    const db = getDb();
    const idx = db.navigationMenus.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเมนูที่ระบุ' });
      return;
    }

    if (
      parsed.data.slug &&
      db.navigationMenus.some((m) => m.slug === parsed.data.slug && m.id !== req.params.id)
    ) {
      res.status(409).json({ ok: false, error: `Slug "${parsed.data.slug}" ถูกใช้แล้ว` });
      return;
    }

    const current = db.navigationMenus[idx];
    const updated: MenuEntity = {
      ...current,
      ...parsed.data,
      parent_id:
        parsed.data.parent_id !== undefined ? parsed.data.parent_id : current.parent_id,
      config_json:
        parsed.data.config_json !== undefined ? parsed.data.config_json : current.config_json,
      updatedAt: new Date().toISOString(),
    };
    db.navigationMenus[idx] = updated;
    saveDb(db);

    logAudit(
      req.authUser!,
      'MENU_CHANGE',
      'MENU_BUILDER',
      'NavigationMenu',
      `แก้ไขเมนู "${updated.title_th}"`,
      updated.id
    );

    res.json({ ok: true, item: updated });
  }
);

dashboardAndMenuRouter.delete(
  '/menus/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const target = db.navigationMenus.find((m) => m.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบเมนูที่ต้องการลบ' });
      return;
    }
    if (target.is_system_locked) {
      res.status(403).json({
        ok: false,
        error: 'ไม่สามารถลบเมนูหลักที่ถูกล็อกโดยระบบ (is_system_locked = true) ได้',
      });
      return;
    }

    db.navigationMenus = db.navigationMenus.filter(
      (m) => m.id !== target.id && m.parent_id !== target.id
    );
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'MENU_BUILDER',
      'NavigationMenu',
      `ลบเมนู "${target.title_th}"`,
      target.id
    );

    res.json({ ok: true, deletedId: target.id });
  }
);

// ---------------------------------------------------------------------------
// Dynamic CUSTOM_PAGE Records API (Backed by generalTasks.customFields JSONB)
// ---------------------------------------------------------------------------
dashboardAndMenuRouter.get('/custom-pages/:slug/records', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const menu = db.navigationMenus.find((m) => m.slug === req.params.slug || m.id === req.params.slug);
  if (!menu) {
    res.status(404).json({ ok: false, error: 'ไม่พบหน้ากำหนดเอง (Custom Page) นี้' });
    return;
  }
  const effectiveRole = req.authUser!.effectiveRole;
  if (!menu.allowed_role_codes.includes(effectiveRole)) {
    res.status(403).json({ ok: false, error: 'สิทธิ์ของคุณไม่สามารถเข้าถึงหน้านี้ได้' });
    return;
  }
  const records = db.generalTasks.filter(
    (t) => t.pillarTag === 'CUSTOM_PAGE' && t.customMenuId === menu.id
  );
  res.json({ ok: true, menu, records });
});

dashboardAndMenuRouter.post(
  '/custom-pages/:slug/records',
  authenticateJwt,
  requirePermission('GENERAL', 'create'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const menu = db.navigationMenus.find((m) => m.slug === req.params.slug || m.id === req.params.slug);
    if (!menu) {
      res.status(404).json({ ok: false, error: 'ไม่พบ Custom Page' });
      return;
    }
    const { title, customFields } = (req.body || {}) as {
      title?: string;
      customFields?: Record<string, unknown>;
    };
    const item: GeneralTaskEntity = {
      id: `ct-${Date.now()}`,
      code: `${menu.slug.toUpperCase()}-${db.generalTasks.length + 1}`,
      pillarTag: 'CUSTOM_PAGE',
      customMenuId: menu.id,
      title: title?.trim() || `รายการจาก ${menu.title_th}`,
      description: '',
      obecStandard: 'OTHER',
      budgetAmount: 0,
      spentAmount: 0,
      kanbanStatus: 'DONE',
      priority: 'MEDIUM',
      assignedToId: req.authUser!.id,
      customFields: customFields || {},
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.generalTasks.unshift(item);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'CUSTOM_PAGE',
      menu.title_th,
      `บันทึกรายการใหม่ใน "${menu.title_th}"`,
      item.id
    );
    res.status(201).json({ ok: true, record: item });
  }
);

dashboardAndMenuRouter.delete(
  '/custom-pages/:slug/records/:id',
  authenticateJwt,
  requirePermission('GENERAL', 'create'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const targetId = String(req.params.id);
    db.generalTasks = db.generalTasks.filter((t) => t.id !== targetId);
    saveDb(db);
    logAudit(
      req.authUser!,
      'DELETE',
      'CUSTOM_PAGE',
      'CustomRecord',
      `ลบรายการ ${targetId}`,
      targetId
    );
    res.json({ ok: true });
  }
);
