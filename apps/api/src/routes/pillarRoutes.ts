import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  AssetItemSchema,
  AttendanceEntrySchema,
  calculateThaiGrade,
  HomeVisitSchema,
  InnovationProjectSchema,
  ProcurementRequestSchema,
  RoleCode,
  SchoolProjectTaskSchema,
  UpsertGradebookSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requirePermission,
  requireRole,
} from '../middleware/authRbac.js';

export const pillarRouter = Router();

// ===========================================================================
// Public Showcase Route (No auth required when showcase toggled public)
// ===========================================================================
pillarRouter.get('/public/showcase', (_req, res) => {
  const db = getDb();
  const published = db.innovations.filter((i) => i.isPublicShowcase);
  res.json({
    ok: true,
    brand: db.settings.brandName,
    schoolName: db.settings.schoolName,
    creatorName: db.settings.creatorName,
    items: published,
  });
});

// ===========================================================================
// Pillar 1: Classroom Admin & Academic (ปพ.5)
// ===========================================================================
pillarRouter.get(
  '/classroom/overview',
  authenticateJwt,
  requirePermission('CLASSROOM', 'read'),
  (req, res) => {
    const db = getDb();
    const date =
      typeof req.query.date === 'string' && req.query.date
        ? req.query.date
        : new Date().toISOString().slice(0, 10);
    const attendanceForDate = db.attendanceRecords.filter((a) => a.attendanceDate === date);
    res.json({
      ok: true,
      date,
      classrooms: db.classrooms,
      students: db.students,
      attendance: attendanceForDate,
      courses: db.courses,
      gradebookScores: db.gradebookScores,
      homeVisits: db.homeVisits,
    });
  }
);

pillarRouter.post(
  '/classroom/attendance',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = AttendanceEntrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid attendance' });
      return;
    }

    const db = getDb();
    const { classroomId, attendanceDate, periodNumber, entries } = parsed.data;

    for (const ent of entries) {
      const idx = db.attendanceRecords.findIndex(
        (a) =>
          a.studentId === ent.studentId &&
          a.attendanceDate === attendanceDate &&
          a.periodNumber === periodNumber
      );
      const record = {
        id: idx >= 0 ? db.attendanceRecords[idx].id : `att-${Date.now()}-${ent.studentId}`,
        studentId: ent.studentId,
        classroomId,
        attendanceDate,
        periodNumber,
        status: ent.status,
        remark: ent.remark || '',
        recordedById: req.authUser!.id,
      };
      if (idx >= 0) db.attendanceRecords[idx] = record;
      else db.attendanceRecords.push(record);
    }
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'CLASSROOM',
      'Attendance',
      `บันทึกเช็กชื่อวันที่ ${attendanceDate} จำนวน ${entries.length} คน`
    );

    res.json({ ok: true, count: entries.length });
  }
);

pillarRouter.put(
  '/classroom/gradebook',
  authenticateJwt,
  requirePermission('CLASSROOM', 'update'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpsertGradebookSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid score payload' });
      return;
    }

    const db = getDb();
    const d = parsed.data;
    const totalScore = Number((d.formativeTotal + d.midtermScore + d.finalScore).toFixed(1));
    const grade = d.specialStatus !== 'NONE' ? d.specialStatus : calculateThaiGrade(totalScore);

    const idx = db.gradebookScores.findIndex(
      (g) => g.courseId === d.courseId && g.studentId === d.studentId
    );
    const nextRec = {
      id: idx >= 0 ? db.gradebookScores[idx].id : `grd-${Date.now()}`,
      courseId: d.courseId,
      studentId: d.studentId,
      indicatorScoresJson: d.indicatorScoresJson,
      formativeTotal: d.formativeTotal,
      midtermScore: d.midtermScore,
      finalScore: d.finalScore,
      totalScore,
      grade,
      traitsLevel: d.traitsLevel,
      rtwLevel: d.rtwLevel,
      specialStatus: d.specialStatus,
    };
    if (idx >= 0) db.gradebookScores[idx] = nextRec;
    else db.gradebookScores.push(nextRec);
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'CLASSROOM',
      'Pp5Gradebook',
      `อัปเดตคะแนน ปพ.5 นักเรียน ${d.studentId} รวม ${totalScore} (เกรด ${grade})`,
      nextRec.id
    );

    res.json({ ok: true, score: nextRec });
  }
);

pillarRouter.post(
  '/classroom/home-visits',
  authenticateJwt,
  requirePermission('CLASSROOM', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = HomeVisitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid home visit' });
      return;
    }

    const db = getDb();
    const created = {
      id: `hv-${Date.now()}`,
      ...parsed.data,
      latitude: parsed.data.latitude ?? null,
      longitude: parsed.data.longitude ?? null,
      recordedById: req.authUser!.id,
    };
    db.homeVisits.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'CLASSROOM',
      'HomeVisitSDQ',
      `บันทึกเยี่ยมบ้านนักเรียน ${created.studentId} (SDQ: ${created.sdqRiskLevel})`,
      created.id
    );

    res.status(201).json({ ok: true, visit: created });
  }
);

// ===========================================================================
// Pillar 2: School Innovation & "น้องลิ้นจี่"
// ===========================================================================
pillarRouter.get(
  '/innovations',
  authenticateJwt,
  requirePermission('INNOVATION', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({ ok: true, items: db.innovations });
  }
);

pillarRouter.post(
  '/innovations',
  authenticateJwt,
  requirePermission('INNOVATION', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = InnovationProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid innovation payload' });
      return;
    }

    const db = getDb();
    const created = {
      id: `inno-${Date.now()}`,
      ...parsed.data,
      leadTeacherId: req.authUser!.id,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.innovations.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'INNOVATION',
      'InnovationProject',
      `เพิ่มโครงงานนวัตกรรม "${created.title}"`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

pillarRouter.patch(
  '/innovations/:id',
  authenticateJwt,
  requirePermission('INNOVATION', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.innovations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบโครงการนวัตกรรม' });
      return;
    }
    db.innovations[idx] = { ...db.innovations[idx], ...req.body };
    saveDb(db);
    logAudit(
      req.authUser!,
      'UPDATE',
      'INNOVATION',
      'InnovationProject',
      `อัปเดตนวัตกรรม "${db.innovations[idx].title}"`,
      db.innovations[idx].id
    );
    res.json({ ok: true, item: db.innovations[idx] });
  }
);

// ===========================================================================
// Pillar 3: Procurement & QR Assets ("หค.")
// ===========================================================================
pillarRouter.get(
  '/procurement/overview',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      procurements: db.procurements,
      assets: db.assets,
      assetTransactions: db.assetTransactions,
    });
  }
);

pillarRouter.post(
  '/procurement/requests',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = ProcurementRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid procurement' });
      return;
    }

    const db = getDb();
    const totalAmount = parsed.data.itemsJson.reduce((s, r) => s + r.qty * r.unitPrice, 0);
    const created = {
      id: `proc-${Date.now()}`,
      ...parsed.data,
      totalAmount,
      workflowStatus: 'PENDING_APPROVAL' as const,
      requestedById: req.authUser!.id,
      executiveComment: '',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.procurements.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'PROCUREMENT',
      'ProcurementRequest',
      `สร้างคำขอจัดซื้อ ${created.poNumber}: ${created.title} (${totalAmount.toLocaleString()} บาท)`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

pillarRouter.post(
  '/procurement/requests/:id/approve',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'approve'),
  (req: AuthenticatedRequest, res) => {
    const { decision, comment } = (req.body || {}) as {
      decision?: 'APPROVED' | 'INSPECTED' | 'COMPLETED' | 'REJECTED';
      comment?: string;
    };
    const db = getDb();
    const idx = db.procurements.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบคำขอจัดซื้อจัดจ้าง' });
      return;
    }
    const status = decision || 'APPROVED';
    db.procurements[idx] = {
      ...db.procurements[idx],
      workflowStatus: status,
      approvedById: req.authUser!.id,
      approvedAt: new Date().toISOString().slice(0, 10),
      executiveComment: comment || 'เห็นชอบ / อนุมัติตามเสนอ',
    };
    saveDb(db);

    logAudit(
      req.authUser!,
      'APPROVE',
      'PROCUREMENT',
      'ProcurementRequest',
      `${status} คำขอ ${db.procurements[idx].poNumber} (${db.procurements[idx].title})`,
      db.procurements[idx].id
    );

    res.json({ ok: true, item: db.procurements[idx] });
  }
);

pillarRouter.post(
  '/procurement/assets',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = AssetItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid asset' });
      return;
    }
    const db = getDb();
    const created = {
      id: `ast-${Date.now()}`,
      ...parsed.data,
      totalValue: parsed.data.qty * parsed.data.unitPrice,
      qrPayload: `KRUPOCK://ASSET/${parsed.data.assetCode}`,
    };
    db.assets.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'PROCUREMENT',
      'AssetItem',
      `ลงทะเบียนครุภัณฑ์ ${created.assetCode}: ${created.name}`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

pillarRouter.post(
  '/procurement/assets/:id/tx',
  authenticateJwt,
  requirePermission('PROCUREMENT', 'create'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const asset = db.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({ ok: false, error: 'ไม่พบครุภัณฑ์' });
      return;
    }
    const { txType, borrowerName, note, dueDate } = (req.body || {}) as {
      txType?: 'BORROW' | 'RETURN' | 'AUDIT' | 'REPAIR';
      borrowerName?: string;
      note?: string;
      dueDate?: string;
    };
    const tx = {
      id: `tx-${Date.now()}`,
      assetId: asset.id,
      txType: txType || 'AUDIT',
      borrowerName: borrowerName || req.authUser!.fullName,
      txDate: new Date().toISOString(),
      dueDate,
      returnedAt: txType === 'RETURN' ? new Date().toISOString() : undefined,
      auditMatch: txType === 'AUDIT' ? true : undefined,
      note: note || '',
    };
    db.assetTransactions.unshift(tx);
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'PROCUREMENT',
      'AssetTransaction',
      `บันทึก ${tx.txType} ครุภัณฑ์ ${asset.assetCode}`,
      asset.id
    );

    res.status(201).json({ ok: true, tx });
  }
);

// ===========================================================================
// Pillar 4: General Duties, School Projects & "Sony TFP"
// ===========================================================================
pillarRouter.get(
  '/general/tasks',
  authenticateJwt,
  requirePermission('GENERAL', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      tasks: db.generalTasks.filter((t) => t.pillarTag !== 'CUSTOM_PAGE'),
    });
  }
);

pillarRouter.post(
  '/general/tasks',
  authenticateJwt,
  requirePermission('GENERAL', 'create'),
  (req: AuthenticatedRequest, res) => {
    const parsed = SchoolProjectTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid task' });
      return;
    }
    const db = getDb();
    const created = {
      id: `tsk-${Date.now()}`,
      ...parsed.data,
      assignedToId: req.authUser!.id,
      customFields: parsed.data.customFields || {},
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.generalTasks.unshift(created);
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'GENERAL',
      'GeneralTask',
      `เพิ่มงาน/โครงการ (${created.pillarTag}): ${created.title}`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

pillarRouter.patch(
  '/general/tasks/:id',
  authenticateJwt,
  requirePermission('GENERAL', 'update'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.generalTasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบงาน/โครงการ' });
      return;
    }
    db.generalTasks[idx] = { ...db.generalTasks[idx], ...req.body };
    saveDb(db);
    logAudit(
      req.authUser!,
      'UPDATE',
      'GENERAL',
      'GeneralTask',
      `อัปเดตสถานะ "${db.generalTasks[idx].title}" -> ${db.generalTasks[idx].kanbanStatus}`,
      db.generalTasks[idx].id
    );
    res.json({ ok: true, item: db.generalTasks[idx] });
  }
);

// ===========================================================================
// Users RBAC, Audit Logs & School Settings (Director Name Deferred)
// ===========================================================================
pillarRouter.get(
  '/users',
  authenticateJwt,
  requirePermission('AUDIT_LOGS', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      users: db.users.map(({ passwordHash: _ph, ...safe }) => safe),
    });
  }
);

pillarRouter.post(
  '/users',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res) => {
    const { username, email, fullName, position, role, password } = (req.body || {}) as {
      username?: string;
      email?: string;
      fullName?: string;
      position?: string;
      role?: RoleCode;
      password?: string;
    };
    if (!username || !fullName || !role) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุ username, fullName และ role' });
      return;
    }
    if (!password || password.trim().length < 6 || password.trim() === '1234') {
      res.status(400).json({
        ok: false,
        error: 'กรุณากำหนดรหัสผ่านอย่างน้อย 6 ตัวอักษร (ไม่ใช้รหัสเริ่มต้น 1234)',
      });
      return;
    }
    const db = getDb();
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ ok: false, error: 'Username ซ้ำในระบบ' });
      return;
    }
    const created = {
      id: `usr-${Date.now()}`,
      username: username.trim().toLowerCase(),
      email: email?.trim() || `${username.trim().toLowerCase()}@krupock.com`,
      passwordHash: await bcrypt.hash(password.trim(), 10),
      fullName: fullName.trim(),
      position: position?.trim() || 'ครู/บุคลากรทางการศึกษา',
      academicStanding: '',
      role,
      assignedPillars: [],
      isActive: true,
      passwordUpdatedAt: new Date().toISOString(),
    };
    db.users.push(created);
    saveDb(db);
    logAudit(
      req.authUser!,
      'CREATE',
      'USERS_RBAC',
      'UserAccount',
      `สร้างบัญชีผู้ใช้ ${created.fullName} (${created.role})`,
      created.id
    );
    const { passwordHash: _ph, ...safe } = created;
    res.status(201).json({ ok: true, user: safe });
  }
);

pillarRouter.get(
  '/audit-logs',
  authenticateJwt,
  requirePermission('AUDIT_LOGS', 'read'),
  (_req, res) => {
    const db = getDb();
    res.json({ ok: true, logs: db.auditLogs });
  }
);

pillarRouter.patch(
  '/settings',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    db.settings = { ...db.settings, ...(req.body || {}) };
    if (typeof (req.body || {}).directorName === 'string') {
      const exec = db.users.find((u) => u.role === 'EXECUTIVE');
      if (exec) {
        exec.fullName =
          req.body.directorName.trim() || 'ผู้บริหารสถานศึกษา (รอกรอกชื่อภายหลัง)';
      }
    }
    saveDb(db);
    logAudit(
      req.authUser!,
      'UPDATE',
      'SYSTEM',
      'SchoolSetting',
      'อัปเดตข้อมูลพื้นฐานสถานศึกษา / ผู้บริหาร'
    );
    res.json({ ok: true, settings: db.settings });
  }
);
