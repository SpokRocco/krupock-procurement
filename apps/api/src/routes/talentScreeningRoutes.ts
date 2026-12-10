import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  computeTeacherStudentConsistency,
  getObecTalentQuestions,
  OBEC_ETHICAL_CAUTION_TH,
  OBEC_MANUAL_CITATION,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  resolveTalentLevelBand,
  scoreObecPreliminary,
  scoreObecSpecificDomain,
  type ObecTalentDomainKey,
  type ObecTalentFormKind,
  type ObecTalentLevelBand,
  type ObecTalentRespondentMode,
} from '@obec/shared';
import { authenticateJwt, type AuthenticatedRequest } from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import type { TalentScreeningSessionEntity } from '../types/storeTypes.js';

export const talentScreeningRouter = Router();

const LEVEL_GROUPS: ReadonlyArray<{
  key: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  labelTh: string;
  shortTh: string;
  grades: string[];
}> = [
  { key: 'EARLY_CHILDHOOD', labelTh: 'ปฐมวัย (อ.3)', shortTh: 'ปฐมวัย', grades: ['อ.3'] },
  {
    key: 'LOWER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)',
    shortTh: 'ประถมต้น',
    grades: ['ป.1', 'ป.2', 'ป.3'],
  },
  {
    key: 'UPPER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)',
    shortTh: 'ประถมปลาย',
    grades: ['ป.4', 'ป.5', 'ป.6'],
  },
  {
    key: 'LOWER_SECONDARY',
    labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)',
    shortTh: 'มัธยมต้น',
    grades: ['ม.1', 'ม.2', 'ม.3'],
  },
];

function gradeToLevelGroupKey(
  grade: string
): 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY' {
  if (grade === 'อ.2' || grade === 'อ.3') return 'EARLY_CHILDHOOD';
  if (['ป.1', 'ป.2', 'ป.3'].includes(grade)) return 'LOWER_PRIMARY';
  if (['ป.4', 'ป.5', 'ป.6'].includes(grade)) return 'UPPER_PRIMARY';
  return 'LOWER_SECONDARY';
}

function normalizeAnswersMap(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(k);
    if (!Number.isInteger(num) || num < 1 || num > 100) continue;
    out[String(num)] = Boolean(v);
  }
  return out;
}

function isValidDomainKey(v: string): v is ObecTalentDomainKey {
  return OBEC_TALENT_DOMAINS.some((d) => d.key === v);
}

// ============================================================================
// 1. PUBLIC / KIOSK ENDPOINTS FOR STUDENT SELF-ASSESSMENT (PDPA-SAFE)
// ============================================================================
talentScreeningRouter.get('/kiosk/roster', (_req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const activeYear = cfg?.academic_year || '2569';
  const activeSem = cfg?.semester || '1';
  const sessions = (db.talentScreeningSessions || []).filter(
    (s) => s.academic_year === activeYear
  );

  const students = (db.schoolMasterStudents || [])
    .filter((s) => s.status === 'ACTIVE')
    .sort((a, b) => {
      const ga = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(a.grade_level);
      const gb = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(b.grade_level);
      if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
      return a.student_number - b.student_number;
    });

  const rosterItems = students.map((stu) => {
    const stuSessions = sessions.filter((x) => x.student_id === stu.id);
    const latestPrelim = stuSessions
      .filter((x) => x.form_kind === 'PRELIMINARY')
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    const specificDone = Array.from(
      new Set(
        stuSessions
          .filter((x) => x.form_kind === 'SPECIFIC' && x.specific_domain)
          .map((x) => x.specific_domain!)
      )
    );
    return {
      id: stu.id,
      student_number: stu.student_number,
      student_code: stu.student_code,
      full_name: stu.full_name,
      grade_level: stu.grade_level,
      room_number: stu.room_number,
      level_group: gradeToLevelGroupKey(stu.grade_level),
      level_band: resolveTalentLevelBand(stu.grade_level),
      photo_url: stu.photo_url || '',
      has_prelim_done: Boolean(latestPrelim),
      passed_domains: latestPrelim?.prelim_result?.passedDomains || [],
      specific_done: specificDone,
    };
  });

  const gradeSummary = (SCHOOL_GRADE_LEVELS as readonly string[])
    .map((g) => {
      const list = rosterItems.filter((s) => s.grade_level === g);
      return {
        grade_level: g,
        level_group: gradeToLevelGroupKey(g),
        level_band: resolveTalentLevelBand(g),
        total: list.length,
        assessed: list.filter((s) => s.has_prelim_done).length,
      };
    })
    .filter((x) => x.total > 0);

  res.json({
    ok: true,
    school_name: cfg?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation:
      cfg?.affiliation ||
      db.settings.affiliation ||
      'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    academic_year: activeYear,
    semester: activeSem,
    level_groups: LEVEL_GROUPS,
    grades: gradeSummary,
    students: rosterItems,
    domains: OBEC_TALENT_DOMAINS,
    citation: OBEC_MANUAL_CITATION,
    ethical_caution: OBEC_ETHICAL_CAUTION_TH,
  });
});

talentScreeningRouter.get('/forms', (req, res) => {
  const rawBand = String(req.query.level_band || 'PRIMARY').toUpperCase();
  const levelBand: ObecTalentLevelBand = rawBand === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY';
  const rawKind = String(req.query.form_kind || 'PRELIMINARY').toUpperCase();
  const formKind: ObecTalentFormKind = rawKind === 'SPECIFIC' ? 'SPECIFIC' : 'PRELIMINARY';
  const rawDomain = String(req.query.specific_domain || '').trim();
  const specificDomain =
    formKind === 'SPECIFIC' && isValidDomainKey(rawDomain) ? rawDomain : undefined;

  const form = getObecTalentQuestions(levelBand, formKind, specificDomain);
  res.json({
    ok: true,
    level_band: levelBand,
    form_kind: formKind,
    specific_domain: specificDomain || null,
    ...form,
  });
});

function buildAndSaveSession(params: {
  studentId: string;
  formKind: ObecTalentFormKind;
  specificDomain?: ObecTalentDomainKey;
  respondentMode: ObecTalentRespondentMode;
  respondentName: string;
  usedAudioReader: boolean;
  answers: Record<string, boolean>;
  academicYear?: string;
  semester?: string;
  durationSeconds?: number;
  note?: string;
  recordedById?: string;
}): TalentScreeningSessionEntity {
  const db = getDb();
  const stu = (db.schoolMasterStudents || []).find(
    (s) => s.id === params.studentId && s.status === 'ACTIVE'
  );
  if (!stu) {
    throw new Error('ไม่พบรายชื่อนักเรียนในฐานข้อมูลโรงเรียนบ้านหาดเค็ด');
  }

  const cfg = db.academicSchoolConfig;
  const academicYear = String(params.academicYear || cfg?.academic_year || '2569').trim();
  const semester = String(params.semester || cfg?.semester || '1').trim();
  const levelBand = resolveTalentLevelBand(stu.grade_level);
  const nowIso = new Date().toISOString();

  const prelimResult =
    params.formKind === 'PRELIMINARY'
      ? scoreObecPreliminary(levelBand, params.answers)
      : undefined;
  const specificResult =
    params.formKind === 'SPECIFIC' && params.specificDomain
      ? scoreObecSpecificDomain(levelBand, params.specificDomain, params.answers)
      : undefined;

  const list = [...(db.talentScreeningSessions || [])];

  // Upsert per (student_id + academic_year + form_kind + specific_domain + respondent_mode)
  const existingIdx = list.findIndex(
    (s) =>
      s.student_id === stu.id &&
      s.academic_year === academicYear &&
      s.form_kind === params.formKind &&
      (s.specific_domain || '') === (params.specificDomain || '') &&
      s.respondent_mode === params.respondentMode
  );

  const entity: TalentScreeningSessionEntity = {
    id:
      existingIdx >= 0
        ? list[existingIdx].id
        : `tal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    student_id: stu.id,
    student_code: stu.student_code,
    student_full_name: stu.full_name,
    grade_level: stu.grade_level,
    room_number: stu.room_number,
    student_number: stu.student_number,
    level_group: gradeToLevelGroupKey(stu.grade_level),
    level_band: levelBand,
    academic_year: academicYear,
    semester,
    form_kind: params.formKind,
    specific_domain: params.specificDomain,
    respondent_mode: params.respondentMode,
    respondent_name: params.respondentName || stu.full_name,
    used_audio_reader: Boolean(params.usedAudioReader),
    answers: params.answers,
    prelim_result: prelimResult,
    specific_result: specificResult,
    duration_seconds: params.durationSeconds,
    note: params.note || '',
    created_at: existingIdx >= 0 ? list[existingIdx].created_at : nowIso,
    updated_at: nowIso,
  };

  if (existingIdx >= 0) list[existingIdx] = entity;
  else list.unshift(entity);

  db.talentScreeningSessions = list;
  saveDb(db);
  return entity;
}

talentScreeningRouter.post('/kiosk/submit', (req, res) => {
  try {
    const body = req.body || {};
    const studentId = String(body.student_id || '').trim();
    const formKind: ObecTalentFormKind =
      String(body.form_kind || 'PRELIMINARY').toUpperCase() === 'SPECIFIC'
        ? 'SPECIFIC'
        : 'PRELIMINARY';
    const rawDomain = String(body.specific_domain || '').trim();
    const specificDomain =
      formKind === 'SPECIFIC' && isValidDomainKey(rawDomain) ? rawDomain : undefined;

    if (!studentId) {
      res.status(400).json({ ok: false, error: 'กรุณาเลือกรายชื่อนักเรียนก่อนส่งคำตอบ' });
      return;
    }
    if (formKind === 'SPECIFIC' && !specificDomain) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุความสามารถพิเศษเฉพาะด้าน' });
      return;
    }

    const answers = normalizeAnswersMap(body.answers);
    const saved = buildAndSaveSession({
      studentId,
      formKind,
      specificDomain,
      respondentMode: 'STUDENT_SELF',
      respondentName: String(body.respondent_name || '').trim(),
      usedAudioReader: Boolean(body.used_audio_reader),
      answers,
      academicYear: body.academic_year ? String(body.academic_year) : undefined,
      semester: body.semester ? String(body.semester) : undefined,
      durationSeconds: Number(body.duration_seconds) || undefined,
      note: String(body.note || 'นักเรียนประเมินตนเองผ่านโหมด Interactive (อ่านคำถามอัตโนมัติ)').trim(),
    });

    res.json({
      ok: true,
      session: saved,
      recommended_specific_domains: (saved.prelim_result?.passedDomains || []).map(
        (dk) => OBEC_TALENT_DOMAIN_MAP[dk]
      ),
    });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'บันทึกผลการประเมินไม่สำเร็จ',
    });
  }
});

// ============================================================================
// 2. AUTHENTICATED TEACHER / RESEARCHER ENDPOINTS
// ============================================================================
talentScreeningRouter.post('/sessions', authenticateJwt, (req: AuthenticatedRequest, res) => {
  try {
    const body = req.body || {};
    const studentId = String(body.student_id || '').trim();
    const formKind: ObecTalentFormKind =
      String(body.form_kind || 'PRELIMINARY').toUpperCase() === 'SPECIFIC'
        ? 'SPECIFIC'
        : 'PRELIMINARY';
    const rawDomain = String(body.specific_domain || '').trim();
    const specificDomain =
      formKind === 'SPECIFIC' && isValidDomainKey(rawDomain) ? rawDomain : undefined;
    const rawMode = String(body.respondent_mode || 'TEACHER_OBSERVER').toUpperCase();
    const respondentMode: ObecTalentRespondentMode =
      rawMode === 'STUDENT_SELF'
        ? 'STUDENT_SELF'
        : rawMode === 'PARENT_GUARDIAN'
        ? 'PARENT_GUARDIAN'
        : 'TEACHER_OBSERVER';

    if (!studentId) {
      res.status(400).json({ ok: false, error: 'กรุณาเลือกรายชื่อนักเรียน' });
      return;
    }
    if (formKind === 'SPECIFIC' && !specificDomain) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุความสามารถพิเศษเฉพาะด้าน' });
      return;
    }

    const answers = normalizeAnswersMap(body.answers);
    const saved = buildAndSaveSession({
      studentId,
      formKind,
      specificDomain,
      respondentMode,
      respondentName:
        String(body.respondent_name || '').trim() || req.authUser?.fullName || 'ครูผู้ประเมิน',
      usedAudioReader: Boolean(body.used_audio_reader),
      answers,
      academicYear: body.academic_year ? String(body.academic_year) : undefined,
      semester: body.semester ? String(body.semester) : undefined,
      durationSeconds: Number(body.duration_seconds) || undefined,
      note: String(body.note || '').trim(),
      recordedById: req.authUser?.id,
    });

    logAudit(
      req.authUser!,
      'CREATE',
      'TALENT_SCREENING',
      'TalentScreeningSession',
      `บันทึกแบบวัดแววความสามารถพิเศษ (${formKind}${specificDomain ? `:${specificDomain}` : ''} · ${respondentMode}) ของ ${saved.student_full_name} ชั้น ${saved.grade_level}`
    );

    res.json({ ok: true, session: saved });
  } catch (err) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ',
    });
  }
});

talentScreeningRouter.get('/sessions', authenticateJwt, (req, res) => {
  const db = getDb();
  const studentId = String(req.query.student_id || '').trim();
  const gradeLevel = String(req.query.grade_level || '').trim();
  const academicYear = String(req.query.academic_year || '').trim();
  const formKind = String(req.query.form_kind || '').trim().toUpperCase();

  const items = (db.talentScreeningSessions || [])
    .filter((s) => {
      if (studentId && s.student_id !== studentId) return false;
      if (gradeLevel && gradeLevel !== 'ALL' && s.grade_level !== gradeLevel) return false;
      if (academicYear && academicYear !== 'ALL' && s.academic_year !== academicYear) return false;
      if (formKind && formKind !== 'ALL' && s.form_kind !== formKind) return false;
      return true;
    })
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  res.json({ ok: true, total: items.length, items });
});

talentScreeningRouter.delete('/sessions/:id', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const list = [...(db.talentScreeningSessions || [])];
  const idx = list.findIndex((x) => x.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายการประเมินที่ต้องการลบ' });
    return;
  }
  const [removed] = list.splice(idx, 1);
  db.talentScreeningSessions = list;
  saveDb(db);

  logAudit(
    req.authUser!,
    'DELETE',
    'TALENT_SCREENING',
    'TalentScreeningSession',
    `ลบผลแบบวัดแววความสามารถพิเศษของ ${removed.student_full_name} (${removed.form_kind})`
  );

  res.json({ ok: true });
});

// ============================================================================
// 3. 4-LEVEL RESEARCH ANALYTICS: INDIVIDUAL / GRADE / LEVEL GROUP / SCHOOL
//    WITH 8-AXIS SPIDER WEB, TALENT CLUSTERS & CONSISTENCY CHECK (SECTION 3.1)
// ============================================================================
talentScreeningRouter.get('/analytics', authenticateJwt, (req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const academicYear = String(req.query.academic_year || cfg?.academic_year || '2569').trim();
  const scope = String(req.query.scope || 'school').trim() as
    | 'school'
    | 'level_group'
    | 'grade'
    | 'student';
  const levelGroup = String(req.query.level_group || 'UPPER_PRIMARY').trim();
  const gradeLevel = String(req.query.grade_level || 'ป.4').trim();
  const studentId = String(req.query.student_id || '').trim();
  const respondentFilter = String(req.query.respondent_filter || 'ALL').trim().toUpperCase();

  const allStudents = (db.schoolMasterStudents || [])
    .filter((s) => s.status === 'ACTIVE')
    .sort((a, b) => {
      const ga = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(a.grade_level);
      const gb = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(b.grade_level);
      if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
      return a.student_number - b.student_number;
    });

  const yearSessions = (db.talentScreeningSessions || []).filter((s) => {
    if (academicYear !== 'ALL' && s.academic_year !== academicYear) return false;
    if (respondentFilter !== 'ALL' && s.respondent_mode !== respondentFilter) return false;
    return true;
  });

  // All sessions for the year (unfiltered by respondent_mode) for Teacher vs Student consistency check
  const allYearSessionsRaw = (db.talentScreeningSessions || []).filter(
    (s) => academicYear === 'ALL' || s.academic_year === academicYear
  );

  const buildStudentSummary = (stu: (typeof allStudents)[number]) => {
    const stuSessions = yearSessions
      .filter((x) => x.student_id === stu.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const prelimSessions = stuSessions.filter((x) => x.form_kind === 'PRELIMINARY');
    const specificSessions = stuSessions.filter((x) => x.form_kind === 'SPECIFIC');

    // Latest preliminary (if both student & teacher exist under ALL, pick latest updated)
    const latestPrelim = prelimSessions[0] || null;
    const prelimScoresMap: Record<
      ObecTalentDomainKey,
      { score: number; maxScore: number; passScore: number; pct: number; passed: boolean }
    > = {} as Record<
      ObecTalentDomainKey,
      { score: number; maxScore: number; passScore: number; pct: number; passed: boolean }
    >;

    for (const d of OBEC_TALENT_DOMAINS) {
      const hit = latestPrelim?.prelim_result?.domains.find((x) => x.domainKey === d.key);
      prelimScoresMap[d.key] = hit
        ? {
            score: hit.score,
            maxScore: hit.maxScore,
            passScore: hit.passScore,
            pct: hit.pct,
            passed: hit.passed,
          }
        : { score: 0, maxScore: 0, passScore: 0, pct: 0, passed: false };
    }

    // Latest specific-domain results keyed by domain
    const specificByDomain: Partial<
      Record<
        ObecTalentDomainKey,
        NonNullable<TalentScreeningSessionEntity['specific_result']> & {
          session_id: string;
          respondent_mode: ObecTalentRespondentMode;
          updated_at: string;
        }
      >
    > = {};
    for (const sp of specificSessions) {
      if (!sp.specific_domain || !sp.specific_result) continue;
      if (!specificByDomain[sp.specific_domain]) {
        specificByDomain[sp.specific_domain] = {
          ...sp.specific_result,
          session_id: sp.id,
          respondent_mode: sp.respondent_mode,
          updated_at: sp.updated_at,
        };
      }
    }

    const passedDomains = latestPrelim?.prelim_result?.passedDomains || [];
    const confirmedSpecificDomains = (
      Object.entries(specificByDomain) as Array<
        [ObecTalentDomainKey, NonNullable<(typeof specificByDomain)[ObecTalentDomainKey]>]
      >
    )
      .filter(([, v]) => v.verdict === 'CONFIRMED_TALENT')
      .map(([k]) => k);

    const effectiveStandoutDomains = Array.from(
      new Set<ObecTalentDomainKey>([...confirmedSpecificDomains, ...passedDomains])
    );

    // Consistency check (OBEC Section 3.1) if both Teacher & Student completed preliminary
    const rawStuPrelims = allYearSessionsRaw
      .filter((x) => x.student_id === stu.id && x.form_kind === 'PRELIMINARY')
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const teacherPrelim = rawStuPrelims.find((x) => x.respondent_mode === 'TEACHER_OBSERVER');
    const studentPrelim = rawStuPrelims.find((x) => x.respondent_mode === 'STUDENT_SELF');
    const consistency =
      teacherPrelim && studentPrelim
        ? computeTeacherStudentConsistency(
            resolveTalentLevelBand(stu.grade_level),
            teacherPrelim.answers,
            studentPrelim.answers
          )
        : null;

    return {
      student_id: stu.id,
      student_code: stu.student_code,
      student_number: stu.student_number,
      full_name: stu.full_name,
      grade_level: stu.grade_level,
      room_number: stu.room_number,
      level_group: gradeToLevelGroupKey(stu.grade_level),
      level_band: resolveTalentLevelBand(stu.grade_level),
      photo_url: stu.photo_url || '',
      assessed: Boolean(latestPrelim || specificSessions.length > 0),
      has_prelim: Boolean(latestPrelim),
      latest_prelim_id: latestPrelim?.id || null,
      latest_prelim_mode: latestPrelim?.respondent_mode || null,
      latest_prelim_at: latestPrelim?.updated_at || null,
      used_audio_reader: stuSessions.some((x) => x.used_audio_reader),
      prelim_scores: prelimScoresMap,
      passed_domains: passedDomains,
      confirmed_specific_domains: confirmedSpecificDomains,
      standout_domains: effectiveStandoutDomains,
      specific_by_domain: specificByDomain,
      specific_count: Object.keys(specificByDomain).length,
      total_sessions: stuSessions.length,
      consistency,
    };
  };

  const allStudentSummaries = allStudents.map(buildStudentSummary);

  // Compute School-wide baseline Spider Web (for comparison overlay)
  const computeSpiderForList = (list: typeof allStudentSummaries) => {
    const withPrelim = list.filter((s) => s.has_prelim);
    return OBEC_TALENT_DOMAINS.map((meta) => {
      const avgPct =
        withPrelim.length > 0
          ? Number(
              (
                withPrelim.reduce((sum, st) => sum + (st.prelim_scores[meta.key]?.pct || 0), 0) /
                withPrelim.length
              ).toFixed(1)
            )
          : 0;
      const passedCount = withPrelim.filter((st) => st.prelim_scores[meta.key]?.passed).length;
      const confirmedCount = list.filter((st) =>
        st.confirmed_specific_domains.includes(meta.key)
      ).length;
      return {
        domainKey: meta.key,
        nameTh: meta.nameTh,
        shortTh: meta.shortTh,
        colorHex: meta.colorHex,
        emoji: meta.emoji,
        avgPct,
        passedCount,
        confirmedCount,
      };
    });
  };

  const schoolSpider = computeSpiderForList(allStudentSummaries);
  const schoolAvgMap = new Map(schoolSpider.map((x) => [x.domainKey, x.avgPct]));

  // Scope filtering
  let scopedList = allStudentSummaries;
  let scopeTitle = 'ภาพรวมทั้งโรงเรียนบ้านหาดเค็ด (อ.3 – ม.3)';
  if (scope === 'level_group') {
    const lg = LEVEL_GROUPS.find((x) => x.key === levelGroup);
    scopedList = allStudentSummaries.filter((s) => s.level_group === levelGroup);
    scopeTitle = `ช่วงชั้น: ${lg?.labelTh || levelGroup}`;
  } else if (scope === 'grade') {
    scopedList = allStudentSummaries.filter((s) => s.grade_level === gradeLevel);
    scopeTitle = `ระดับชั้น ${gradeLevel}`;
  } else if (scope === 'student' && studentId) {
    scopedList = allStudentSummaries.filter((s) => s.student_id === studentId);
    scopeTitle = scopedList[0]
      ? `รายบุคคล: ${scopedList[0].full_name} (ชั้น ${scopedList[0].grade_level})`
      : 'รายบุคคล';
  }

  const scopedSpider = computeSpiderForList(scopedList).map((axis) => ({
    ...axis,
    schoolAvgPct: schoolAvgMap.get(axis.domainKey) ?? 0,
  }));

  // Separate Students into 8 Talent Groups (แยกกลุ่มนักเรียนที่มีความสามารถพิเศษแต่ละด้าน!)
  const talentGroups = OBEC_TALENT_DOMAINS.map((meta) => {
    const members = scopedList
      .filter(
        (st) =>
          st.passed_domains.includes(meta.key) ||
          st.confirmed_specific_domains.includes(meta.key) ||
          st.specific_by_domain[meta.key]?.verdict === 'EMERGING_INTEREST'
      )
      .map((st) => {
        const sp = st.specific_by_domain[meta.key];
        const pr = st.prelim_scores[meta.key];
        return {
          student_id: st.student_id,
          student_number: st.student_number,
          student_code: st.student_code,
          full_name: st.full_name,
          grade_level: st.grade_level,
          room_number: st.room_number,
          level_group: st.level_group,
          photo_url: st.photo_url,
          prelim_score: pr?.score || 0,
          prelim_max: pr?.maxScore || 0,
          prelim_pct: pr?.pct || 0,
          specific_verdict: sp?.verdict || null,
          specific_verdict_th: sp?.verdictLabelTh || null,
          specific_pct: sp?.totalPct ?? null,
          tier:
            sp?.verdict === 'CONFIRMED_TALENT'
              ? ('CONFIRMED' as const)
              : pr?.pct >= 75
              ? ('HIGH_PRELIM' as const)
              : ('PASSED_PRELIM' as const),
        };
      })
      .sort(
        (a, b) =>
          (b.specific_verdict === 'CONFIRMED_TALENT' ? 1 : 0) -
            (a.specific_verdict === 'CONFIRMED_TALENT' ? 1 : 0) ||
          b.prelim_pct - a.prelim_pct
      );

    return {
      domainKey: meta.key,
      nameTh: meta.nameTh,
      shortTh: meta.shortTh,
      groupLabelTh: meta.groupLabelTh,
      colorHex: meta.colorHex,
      softBgHex: meta.softBgHex,
      emoji: meta.emoji,
      memberCount: members.length,
      confirmedCount: members.filter((m) => m.specific_verdict === 'CONFIRMED_TALENT').length,
      members,
      guide: meta.guide,
    };
  });

  // Level-Group Comparison (4 ช่วงชั้น)
  const levelGroupComparison = LEVEL_GROUPS.map((lg) => {
    const list = allStudentSummaries.filter((s) => s.level_group === lg.key);
    const sp = computeSpiderForList(list);
    const topDomain = [...sp].sort((a, b) => b.avgPct - a.avgPct)[0];
    return {
      key: lg.key,
      labelTh: lg.labelTh,
      shortTh: lg.shortTh,
      grades: lg.grades,
      totalStudents: list.length,
      assessedStudents: list.filter((s) => s.assessed).length,
      withStandoutTalent: list.filter((s) => s.standout_domains.length > 0).length,
      topDomainKey: topDomain && topDomain.avgPct > 0 ? topDomain.domainKey : null,
      topDomainShortTh: topDomain && topDomain.avgPct > 0 ? topDomain.shortTh : '-',
      domainAverages: Object.fromEntries(sp.map((x) => [x.domainKey, x.avgPct])),
      domainPassedCounts: Object.fromEntries(sp.map((x) => [x.domainKey, x.passedCount])),
    };
  });

  // Grade Comparison (อ.3–ม.3)
  const gradeComparison = (SCHOOL_GRADE_LEVELS as readonly string[])
    .map((g) => {
      const list = allStudentSummaries.filter((s) => s.grade_level === g);
      const sp = computeSpiderForList(list);
      const topDomain = [...sp].sort((a, b) => b.avgPct - a.avgPct)[0];
      return {
        grade_level: g,
        level_group: gradeToLevelGroupKey(g),
        level_band: resolveTalentLevelBand(g),
        totalStudents: list.length,
        assessedStudents: list.filter((s) => s.assessed).length,
        withStandoutTalent: list.filter((s) => s.standout_domains.length > 0).length,
        topDomainKey: topDomain && topDomain.avgPct > 0 ? topDomain.domainKey : null,
        topDomainShortTh: topDomain && topDomain.avgPct > 0 ? topDomain.shortTh : '-',
        domainAverages: Object.fromEntries(sp.map((x) => [x.domainKey, x.avgPct])),
        domainPassedCounts: Object.fromEntries(sp.map((x) => [x.domainKey, x.passedCount])),
      };
    })
    .filter((x) => x.totalStudents > 0);

  // Selected Individual Student Deep Profile (for student view or quick inspection)
  const targetStuId = studentId || scopedList.find((s) => s.assessed)?.student_id || scopedList[0]?.student_id || '';
  const selectedSummary = allStudentSummaries.find((s) => s.student_id === targetStuId) || null;
  const selectedSessions = targetStuId
    ? allYearSessionsRaw
        .filter((x) => x.student_id === targetStuId)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    : [];

  const selectedStudentDetail = selectedSummary
    ? {
        ...selectedSummary,
        sessions: selectedSessions,
        recommendations: (selectedSummary.standout_domains.length > 0
          ? selectedSummary.standout_domains
          : (Object.entries(selectedSummary.prelim_scores) as Array<
              [ObecTalentDomainKey, { pct: number }]
            >)
              .filter(([, v]) => v.pct > 0)
              .sort((a, b) => b[1].pct - a[1].pct)
              .slice(0, 2)
              .map(([k]) => k)
        ).map((dk) => {
          const meta = OBEC_TALENT_DOMAIN_MAP[dk];
          return {
            domainKey: dk,
            nameTh: meta.nameTh,
            shortTh: meta.shortTh,
            emoji: meta.emoji,
            colorHex: meta.colorHex,
            definitionTh: meta.definitionTh,
            prelimPct: selectedSummary.prelim_scores[dk]?.pct || 0,
            specificVerdict: selectedSummary.specific_by_domain[dk]?.verdict || null,
            specificVerdictTh: selectedSummary.specific_by_domain[dk]?.verdictLabelTh || null,
            classroomStrategies:
              selectedSummary.level_band === 'SECONDARY'
                ? meta.guide.classroomStrategiesSecondary
                : meta.guide.classroomStrategiesPrimary,
            enrichmentActivities: meta.guide.enrichmentActivities,
            parentHomeSupport: meta.guide.parentHomeSupport,
            recommendedToolsAndClubs: meta.guide.recommendedToolsAndClubs,
            careerPathways: meta.guide.careerPathways,
          };
        }),
      }
    : null;

  const assessedCount = scopedList.filter((s) => s.assessed).length;
  const multiTalentCount = scopedList.filter((s) => s.standout_domains.length >= 2).length;
  const scopedIds = new Set(scopedList.map((s) => s.student_id));
  const scopedSessions = yearSessions.filter((s) => scopedIds.has(s.student_id));

  const availableYears = Array.from(
    new Set<string>([
      cfg?.academic_year || '2569',
      ...(db.talentScreeningSessions || []).map((s) => s.academic_year),
    ])
  )
    .filter(Boolean)
    .sort((a, b) => Number(b) - Number(a));

  res.json({
    ok: true,
    school_name: cfg?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation:
      cfg?.affiliation ||
      db.settings.affiliation ||
      'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    director_name: cfg?.director_name || db.settings.directorName || '',
    academic_year: academicYear,
    available_years: availableYears,
    scope,
    scope_title: scopeTitle,
    level_groups: LEVEL_GROUPS,
    domains: OBEC_TALENT_DOMAINS,
    citation: OBEC_MANUAL_CITATION,
    ethical_caution: OBEC_ETHICAL_CAUTION_TH,
    summary: {
      totalStudents: scopedList.length,
      assessedStudents: assessedCount,
      unassessedStudents: Math.max(0, scopedList.length - assessedCount),
      coveragePct:
        scopedList.length > 0 ? Number(((assessedCount / scopedList.length) * 100).toFixed(1)) : 0,
      withStandoutTalent: scopedList.filter((s) => s.standout_domains.length > 0).length,
      multiTalentCount,
      prelimSessionsCount: scopedSessions.filter((s) => s.form_kind === 'PRELIMINARY').length,
      specificSessionsCount: scopedSessions.filter((s) => s.form_kind === 'SPECIFIC').length,
      studentSelfCount: scopedSessions.filter((s) => s.respondent_mode === 'STUDENT_SELF').length,
      teacherObserverCount: scopedSessions.filter((s) => s.respondent_mode === 'TEACHER_OBSERVER')
        .length,
      audioAssistedCount: scopedSessions.filter((s) => s.used_audio_reader).length,
    },
    spiderWeb: scopedSpider,
    talentGroups,
    levelGroupComparison,
    gradeComparison,
    students: scopedList,
    allStudentsBrief: allStudentSummaries.map((s) => ({
      student_id: s.student_id,
      student_number: s.student_number,
      full_name: s.full_name,
      grade_level: s.grade_level,
      room_number: s.room_number,
      level_group: s.level_group,
      assessed: s.assessed,
      standout_count: s.standout_domains.length,
    })),
    selectedStudentDetail,
  });
});

// ============================================================================
// 4. PERSONALIZED PEDAGOGICAL DEVELOPMENT COACHING GENERATOR (OBEC + GEMINI AI)
// ============================================================================
talentScreeningRouter.post('/ai-coaching', authenticateJwt, async (req, res) => {
  const db = getDb();
  const studentId = String(req.body?.student_id || '').trim();
  const stu = (db.schoolMasterStudents || []).find((s) => s.id === studentId);
  if (!stu) {
    res.status(404).json({ ok: false, error: 'ไม่พบรายชื่อนักเรียน' });
    return;
  }

  const levelBand = resolveTalentLevelBand(stu.grade_level);
  const stuSessions = (db.talentScreeningSessions || [])
    .filter((s) => s.student_id === stu.id)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const latestPrelim = stuSessions.find((s) => s.form_kind === 'PRELIMINARY');
  const passedDomains = latestPrelim?.prelim_result?.passedDomains || [];
  const topDomains = (
    passedDomains.length > 0
      ? passedDomains
      : (latestPrelim?.prelim_result?.domains || [])
          .sort((a, b) => b.pct - a.pct)
          .slice(0, 2)
          .map((d) => d.domainKey)
  ).slice(0, 3);

  const fallbackPlan = {
    mode: 'obec-expert-engine' as const,
    headline: `แผนส่งเสริมพัฒนาแววความสามารถพิเศษรายบุคคล — ${stu.full_name} (ชั้น ${stu.grade_level})`,
    strengthNarrative:
      topDomains.length > 0
        ? `จากผลการสำรวจแววความสามารถพิเศษตามเกณฑ์ สพฐ. พบว่านักเรียนมีความโดดเด่นใน${topDomains
            .map((k) => OBEC_TALENT_DOMAIN_MAP[k].nameTh)
            .join(' และ ')} ควรจัดประสบการณ์เรียนรู้เชิงรุกที่ท้าทายและต่อยอดศักยภาพเฉพาะด้านควบคู่การพัฒนาทักษะรอบด้าน`
        : 'นักเรียนยังอยู่ระหว่างการเก็บรวบรวมข้อมูลแบบวัดแววความสามารถพิเศษ แนะนำให้ดำเนินการประเมินขั้นต้นครบทุกข้อเพื่อวิเคราะห์จุดเด่นเฉพาะบุคคล',
    fourWeekActionPlan: topDomains.map((dk, idx) => {
      const m = OBEC_TALENT_DOMAIN_MAP[dk];
      const strats =
        levelBand === 'SECONDARY'
          ? m.guide.classroomStrategiesSecondary
          : m.guide.classroomStrategiesPrimary;
      return {
        phase: `สัปดาห์ที่ ${idx + 1}–${idx + 2} · ต่อยอด${m.shortTh}`,
        focusDomain: m.nameTh,
        classroomActivity: strats[0] || m.guide.summaryTh,
        enrichmentProject: m.guide.enrichmentActivities[0] || '',
        homeCollaboration: m.guide.parentHomeSupport[0] || '',
        expectedEvidence: `ชิ้นงาน/แฟ้มสะสมผลงานและบันทึกพฤติกรรมเด่น${m.shortTh}`,
      };
    }),
  };

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey || !latestPrelim) {
    res.json({ ok: true, plan: fallbackPlan });
    return;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const scoreLines = (latestPrelim.prelim_result?.domains || [])
      .map((d) => `- ${d.nameTh}: ${d.score}/${d.maxScore} (${d.pct}%) ${d.passed ? '[ผ่านเกณฑ์ สพฐ.]' : ''}`)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: [
        {
          type: 'text',
          text: `คุณคือผู้เชี่ยวชาญด้านการศึกษาพิเศษและพัฒนาผู้มีความสามารถพิเศษของ สพฐ. ประจำโรงเรียนบ้านหาดเค็ด จ.น่าน
ช่วยออกแบบแผนส่งเสริมพัฒนาศักยภาพรายบุคคล (Individualized Talent Development Plan) เป็นภาษาไทยที่เป็นทางการ อ่อนโยน ไม่ตีตราเด็ก ตามแนวทางคู่มือแบบสำรวจแววความสามารถพิเศษ สพฐ. พ.ศ. 2564 สำหรับ:
นักเรียน: ${stu.full_name} ชั้น ${stu.grade_level} (${levelBand === 'SECONDARY' ? 'มัธยมศึกษาตอนต้น' : 'ประถมศึกษา'})
ผลคะแนน 8 ด้าน:\n${scoreLines}

ส่งออก JSON ตาม Schema เท่านั้น`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            strengthNarrative: { type: 'string' },
            fourWeekActionPlan: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  phase: { type: 'string' },
                  focusDomain: { type: 'string' },
                  classroomActivity: { type: 'string' },
                  enrichmentProject: { type: 'string' },
                  homeCollaboration: { type: 'string' },
                  expectedEvidence: { type: 'string' },
                },
              },
            },
          },
          required: ['headline', 'strengthNarrative', 'fourWeekActionPlan'],
        },
      },
    });

    const cleaned = (interaction.output_text || '')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    if (parsed?.headline && Array.isArray(parsed?.fourWeekActionPlan)) {
      res.json({ ok: true, plan: { mode: 'gemini-ai', ...parsed } });
      return;
    }
  } catch (err) {
    console.warn('Talent AI coaching fallback:', err);
  }

  res.json({ ok: true, plan: fallbackPlan });
});
