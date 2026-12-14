import { Router } from 'express';
import {
  resolveObecAcademicFromIsoDate,
  resolveObecAcademicInfoFromDate,
} from '@obec/shared';
import {
  AuthenticatedRequest,
  authenticateJwt,
} from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  deleteAcademicCalendarEventFromSupabase,
  listAcademicCalendarEventsFromSupabase,
  upsertAcademicCalendarEventToSupabase,
  type SupabaseAcademicCalendarEventRow,
  type SupabaseAcademicCalendarPhotoItem,
} from '../store/supabaseAdapter.js';

export const academicCalendarRouter = Router();

const VALID_CATEGORIES = ['MEETING', 'TRAINING', 'ACTIVITY', 'TEACHING', 'DUTY', 'OTHER'] as const;
const VALID_PA_DOMAINS = ['PA_1', 'PA_2', 'PA_3', 'PA_CHALLENGE', 'GENERAL'] as const;
const VALID_STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED'] as const;

function sanitizePhotos(input: unknown): SupabaseAcademicCalendarPhotoItem[] {
  if (!Array.isArray(input)) return [];
  const out: SupabaseAcademicCalendarPhotoItem[] = [];
  for (const raw of input.slice(0, 12)) {
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Record<string, unknown>;
    const url = String(o.url || '').trim();
    if (!url) continue;
    out.push({
      id: String(o.id || `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
      url,
      caption: String(o.caption || '').trim().slice(0, 240),
      uploadedAt: String(o.uploadedAt || new Date().toISOString()),
    });
  }
  return out;
}

function normalizeEventRow(
  body: Record<string, unknown>,
  authUser: NonNullable<AuthenticatedRequest['authUser']>,
  existing?: SupabaseAcademicCalendarEventRow | null
): SupabaseAcademicCalendarEventRow {
  const nowIso = new Date().toISOString();
  const eventDate =
    typeof body.event_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.event_date.trim())
      ? body.event_date.trim()
      : existing?.event_date || nowIso.slice(0, 10);

  const obecInfo = resolveObecAcademicFromIsoDate(eventDate);

  const rawCat = String(body.category || existing?.category || 'ACTIVITY').toUpperCase();
  const category = (VALID_CATEGORIES as readonly string[]).includes(rawCat)
    ? (rawCat as SupabaseAcademicCalendarEventRow['category'])
    : 'ACTIVITY';

  const rawDomain = String(body.pa_domain || existing?.pa_domain || 'PA_1').toUpperCase();
  const pa_domain = (VALID_PA_DOMAINS as readonly string[]).includes(rawDomain)
    ? (rawDomain as SupabaseAcademicCalendarEventRow['pa_domain'])
    : 'PA_1';

  const rawStatus = String(body.status || existing?.status || 'PLANNED').toUpperCase();
  const status = (VALID_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as SupabaseAcademicCalendarEventRow['status'])
    : 'PLANNED';

  const academicYear =
    typeof body.academic_year === 'string' && /^\d{4}$/.test(body.academic_year.trim())
      ? body.academic_year.trim()
      : obecInfo.academicYear;

  const semester =
    body.semester === '1' || body.semester === '2' ? body.semester : obecInfo.semester;

  return {
    id:
      (typeof body.id === 'string' && body.id.trim()) ||
      existing?.id ||
      `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    teacher_id:
      typeof body.teacher_id === 'string' && body.teacher_id.trim()
        ? body.teacher_id.trim()
        : existing?.teacher_id || authUser.id,
    teacher_name:
      typeof body.teacher_name === 'string' && body.teacher_name.trim()
        ? body.teacher_name.trim().slice(0, 180)
        : existing?.teacher_name || authUser.fullName,
    teacher_position:
      typeof body.teacher_position === 'string'
        ? body.teacher_position.trim().slice(0, 200)
        : existing?.teacher_position || authUser.position || 'ครูผู้สอน',
    academic_year: academicYear,
    semester,
    pa_fiscal_year: obecInfo.paFiscalYear,
    event_date: eventDate,
    end_date:
      typeof body.end_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.end_date.trim())
        ? body.end_date.trim()
        : '',
    start_time: String(body.start_time ?? existing?.start_time ?? '').trim().slice(0, 20),
    end_time: String(body.end_time ?? existing?.end_time ?? '').trim().slice(0, 20),
    title: String(body.title ?? existing?.title ?? '').trim().slice(0, 240),
    category,
    pa_domain,
    pa_indicator: String(body.pa_indicator ?? existing?.pa_indicator ?? '').trim().slice(0, 220),
    location: String(body.location ?? existing?.location ?? '').trim().slice(0, 200),
    organizer: String(body.organizer ?? existing?.organizer ?? '').trim().slice(0, 200),
    command_ref: String(body.command_ref ?? existing?.command_ref ?? '').trim().slice(0, 140),
    hours_count: Math.max(0, Math.min(999, Number(body.hours_count ?? existing?.hours_count ?? 0) || 0)),
    status,
    description: String(body.description ?? existing?.description ?? '').trim().slice(0, 4000),
    student_outcome: String(body.student_outcome ?? existing?.student_outcome ?? '').trim().slice(0, 3000),
    photos_json:
      body.photos_json !== undefined
        ? sanitizePhotos(body.photos_json)
        : existing?.photos_json || [],
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };
}

function getLocalFallbackList(): SupabaseAcademicCalendarEventRow[] {
  const db = getDb();
  return Array.isArray(db.teacherAcademicCalendarEvents)
    ? (db.teacherAcademicCalendarEvents as unknown as SupabaseAcademicCalendarEventRow[])
    : [];
}

function saveLocalMirror(row: SupabaseAcademicCalendarEventRow): void {
  const db = getDb();
  const list = getLocalFallbackList();
  const idx = list.findIndex((x) => x.id === row.id);
  if (idx >= 0) list[idx] = row;
  else list.unshift(row);
  db.teacherAcademicCalendarEvents = list as unknown as Array<Record<string, unknown>>;
  saveDb(db);
}

function deleteLocalMirror(id: string): void {
  const db = getDb();
  const list = getLocalFallbackList().filter((x) => x.id !== id);
  db.teacherAcademicCalendarEvents = list as unknown as Array<Record<string, unknown>>;
  saveDb(db);
}

function computeSummary(items: SupabaseAcademicCalendarEventRow[]) {
  const totalEvents = items.length;
  const completedCount = items.filter((e) => e.status === 'COMPLETED').length;
  const plannedCount = items.filter((e) => e.status === 'PLANNED').length;
  const inProgressCount = items.filter((e) => e.status === 'IN_PROGRESS').length;
  const totalHours = Number(
    items.reduce((sum, e) => sum + (Number(e.hours_count) || 0), 0).toFixed(1)
  );
  const totalPhotos = items.reduce(
    (sum, e) => sum + (Array.isArray(e.photos_json) ? e.photos_json.length : 0),
    0
  );

  const byPaDomain: Record<string, { count: number; completed: number; hours: number; photos: number }> = {
    PA_1: { count: 0, completed: 0, hours: 0, photos: 0 },
    PA_2: { count: 0, completed: 0, hours: 0, photos: 0 },
    PA_3: { count: 0, completed: 0, hours: 0, photos: 0 },
    PA_CHALLENGE: { count: 0, completed: 0, hours: 0, photos: 0 },
    GENERAL: { count: 0, completed: 0, hours: 0, photos: 0 },
  };
  const byCategory: Record<string, number> = {
    MEETING: 0,
    TRAINING: 0,
    ACTIVITY: 0,
    TEACHING: 0,
    DUTY: 0,
    OTHER: 0,
  };

  for (const e of items) {
    const dom = byPaDomain[e.pa_domain] ? e.pa_domain : 'GENERAL';
    byPaDomain[dom].count += 1;
    if (e.status === 'COMPLETED') byPaDomain[dom].completed += 1;
    byPaDomain[dom].hours = Number((byPaDomain[dom].hours + (Number(e.hours_count) || 0)).toFixed(1));
    byPaDomain[dom].photos += Array.isArray(e.photos_json) ? e.photos_json.length : 0;

    const cat = byCategory[e.category] !== undefined ? e.category : 'OTHER';
    byCategory[cat] += 1;
  }

  return {
    totalEvents,
    completedCount,
    plannedCount,
    inProgressCount,
    totalHours,
    totalPhotos,
    byPaDomain,
    byCategory,
  };
}

// GET /api/academic-calendar
academicCalendarRouter.get('/', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const academicYear = String(req.query.academic_year || 'ALL').trim();
  const semester = String(req.query.semester || 'ALL').trim();
  const category = String(req.query.category || 'ALL').trim().toUpperCase();
  const paDomain = String(req.query.pa_domain || 'ALL').trim().toUpperCase();
  const scope = String(req.query.scope || 'MINE').trim().toUpperCase();
  const search = String(req.query.search || '').trim().toLowerCase();

  const authUser = req.authUser!;
  const isAdminOrExec = authUser.role === 'SUPER_ADMIN' || authUser.role === 'EXECUTIVE';
  const teacherFilter = scope === 'SCHOOL' && isAdminOrExec ? 'ALL' : authUser.id;

  const supa = await listAcademicCalendarEventsFromSupabase({
    academicYear: academicYear !== 'ALL' ? academicYear : undefined,
    teacherId: teacherFilter !== 'ALL' ? teacherFilter : undefined,
  });

  let items: SupabaseAcademicCalendarEventRow[] = supa.ok
    ? supa.items
    : getLocalFallbackList().filter((e) => {
        if (academicYear !== 'ALL' && e.academic_year !== academicYear) return false;
        if (teacherFilter !== 'ALL' && e.teacher_id !== teacherFilter) return false;
        return true;
      });

  // Ensure photos_json is always a clean array
  items = items.map((e) => ({
    ...e,
    hours_count: Number(e.hours_count || 0),
    photos_json: Array.isArray(e.photos_json) ? e.photos_json : [],
  }));

  const fullSummary = computeSummary(items);

  // Secondary filters
  const filtered = items.filter((e) => {
    if (semester !== 'ALL' && e.semester !== semester) return false;
    if (category !== 'ALL' && e.category !== category) return false;
    if (paDomain !== 'ALL' && e.pa_domain !== paDomain) return false;
    if (search) {
      const hay = `${e.title} ${e.location} ${e.organizer} ${e.pa_indicator} ${e.description} ${e.student_outcome} ${e.command_ref}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const obecNow = resolveObecAcademicInfoFromDate();
  res.json({
    ok: true,
    storageSource: supa.ok ? 'supabase' : 'local',
    items: filtered,
    summary: fullSummary,
    obecDefaults: {
      academicYear: db.siteSettings?.active_academic_year || db.settings.academicYear || obecNow.academicYear,
      semester: db.siteSettings?.active_semester || db.settings.semester || obecNow.semester,
      paFiscalYear: obecNow.paFiscalYear,
      schoolName: db.settings.schoolName,
      affiliation: db.settings.affiliation,
      directorName: db.siteSettings?.director_name_th || db.settings.directorName || '',
      logoUrl: db.siteSettings?.logo_light_url || '',
    },
  });
});

// POST /api/academic-calendar
academicCalendarRouter.post('/', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const authUser = req.authUser!;
  const body = (req.body || {}) as Record<string, unknown>;
  const title = String(body.title || '').trim();
  if (!title) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อเรื่อง / กิจกรรม / การประชุมอบรม' });
    return;
  }

  const row = normalizeEventRow(body, authUser, null);
  const up = await upsertAcademicCalendarEventToSupabase(row);
  if (!up.ok && up.error !== 'Supabase not configured') {
    res.status(500).json({
      ok: false,
      error: `บันทึกข้อมูลปฏิทินงานลง Supabase ไม่สำเร็จ: ${up.error || 'Unknown error'}`,
    });
    return;
  }

  const saved = up.item || row;
  saveLocalMirror(saved);
  logAudit(
    authUser,
    'CREATE',
    'CLASSROOM',
    'ACADEMIC_CALENDAR_PA',
    `บันทึกตารางงานปฏิทินปีการศึกษา/PA: ${saved.title} (${saved.event_date})`,
    saved.id
  );

  res.json({
    ok: true,
    persistedToSupabase: up.ok,
    item: saved,
  });
});

// PUT /api/academic-calendar/:id
academicCalendarRouter.put('/:id', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const authUser = req.authUser!;
  const id = String(req.params.id || '').trim();
  const body = (req.body || {}) as Record<string, unknown>;

  if (!id) {
    res.status(400).json({ ok: false, error: 'ไม่พบรหัสรายการ' });
    return;
  }
  const existing = getLocalFallbackList().find((x) => x.id === id) || null;
  const row = normalizeEventRow({ ...body, id }, authUser, existing);
  if (!row.title) {
    res.status(400).json({ ok: false, error: 'กรุณาระบุชื่อเรื่อง / กิจกรรม / การประชุมอบรม' });
    return;
  }

  const up = await upsertAcademicCalendarEventToSupabase(row);
  if (!up.ok && up.error !== 'Supabase not configured') {
    res.status(500).json({
      ok: false,
      error: `อัปเดตข้อมูลปฏิทินงานลง Supabase ไม่สำเร็จ: ${up.error || 'Unknown error'}`,
    });
    return;
  }

  const saved = up.item || row;
  saveLocalMirror(saved);
  logAudit(
    authUser,
    'UPDATE',
    'CLASSROOM',
    'ACADEMIC_CALENDAR_PA',
    `แก้ไขตารางงานปฏิทินปีการศึกษา/PA: ${saved.title} (${saved.event_date})`,
    saved.id
  );

  res.json({
    ok: true,
    persistedToSupabase: up.ok,
    item: saved,
  });
});

// DELETE /api/academic-calendar/:id
academicCalendarRouter.delete('/:id', authenticateJwt, async (req: AuthenticatedRequest, res) => {
  const authUser = req.authUser!;
  const id = String(req.params.id || '').trim();
  if (!id) {
    res.status(400).json({ ok: false, error: 'ไม่พบรหัสรายการ' });
    return;
  }

  const deletedSupa = await deleteAcademicCalendarEventFromSupabase(id);
  deleteLocalMirror(id);
  logAudit(
    authUser,
    'DELETE',
    'CLASSROOM',
    'ACADEMIC_CALENDAR_PA',
    `ลบรายการปฏิทินปีการศึกษา/PA รหัส ${id}`,
    id
  );

  res.json({ ok: true, deletedId: id, deletedFromSupabase: deletedSupa });
});
