import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  computeTeacherStudentConsistency,
  getObecTalentQuestions,
  OBEC_ETHICAL_CAUTION_TH,
  OBEC_MANUAL_CITATION,
  OBEC_TALENT_DOMAIN_MAP,
  OBEC_TALENT_DOMAINS,
  PRIMARY_PRELIM_TABLE2,
  resolveTalentLevelBand,
  scoreObecPreliminary,
  scoreObecSpecificDomain,
  SECONDARY_PRELIM_TABLE3,
  type ObecTalentDomainKey,
  type ObecTalentFormKind,
  type ObecTalentLevelBand,
  type ObecTalentRespondentMode,
  type PrelimScoringResult,
} from '@obec/shared';
import {
  authenticateJwt,
  requireRole,
  type AuthenticatedRequest,
} from '../middleware/authRbac.js';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import { getEffectiveGeminiApiKey } from '../services/aiVoicePlatformService.js';
import type { TalentScreeningSessionEntity } from '../types/storeTypes.js';

export const talentScreeningRouter = Router();

const LEVEL_GROUPS: ReadonlyArray<{
  key: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  labelTh: string;
  shortTh: string;
  grades: string[];
  colorHex: string;
  fillHex: string;
}> = [
  {
    key: 'EARLY_CHILDHOOD',
    labelTh: 'ปฐมวัย (อ.3)',
    shortTh: 'ปฐมวัย',
    grades: ['อ.3'],
    colorHex: '#d97706',
    fillHex: 'rgba(217,119,6,0.16)',
  },
  {
    key: 'LOWER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนต้น (ป.1–ป.3)',
    shortTh: 'ประถมต้น',
    grades: ['ป.1', 'ป.2', 'ป.3'],
    colorHex: '#059669',
    fillHex: 'rgba(5,150,105,0.16)',
  },
  {
    key: 'UPPER_PRIMARY',
    labelTh: 'ประถมศึกษาตอนปลาย (ป.4–ป.6)',
    shortTh: 'ประถมปลาย',
    grades: ['ป.4', 'ป.5', 'ป.6'],
    colorHex: '#4f46e5',
    fillHex: 'rgba(79,70,229,0.18)',
  },
  {
    key: 'LOWER_SECONDARY',
    labelTh: 'มัธยมศึกษาตอนต้น (ม.1–ม.3)',
    shortTh: 'มัธยมต้น',
    grades: ['ม.1', 'ม.2', 'ม.3'],
    colorHex: '#e11d48',
    fillHex: 'rgba(225,29,72,0.16)',
  },
];

const YEAR_COMPARE_PALETTE: ReadonlyArray<{ stroke: string; fill: string }> = [
  { stroke: '#4f46e5', fill: 'rgba(79,70,229,0.22)' }, // Primary/Current year: Indigo
  { stroke: '#059669', fill: 'rgba(5,150,105,0.15)' }, // Year 2: Emerald
  { stroke: '#e11d48', fill: 'rgba(225,29,72,0.14)' }, // Year 3: Rose
  { stroke: '#d97706', fill: 'rgba(217,119,6,0.14)' }, // Year 4: Amber
  { stroke: '#0891b2', fill: 'rgba(8,145,178,0.14)' }, // Year 5: Cyan
  { stroke: '#9333ea', fill: 'rgba(147,51,234,0.14)' }, // Year 6: Purple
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

function getDefaultAcademicYear(db: ReturnType<typeof getDb>): string {
  return String(db.academicSchoolConfig?.academic_year || db.settings.academicYear || '2569').trim();
}

function buildAvailableYearsList(db: ReturnType<typeof getDb>, extraYears: string[] = []): string[] {
  const curYearStr = getDefaultAcademicYear(db);
  const curNum = Number(curYearStr) || 2569;
  const set = new Set<string>([
    String(curNum + 1),
    curYearStr,
    String(curNum - 1),
    String(curNum - 2),
    ...(db.talentScreeningSessions || []).map((s) => s.academic_year),
    ...extraYears,
  ]);
  return Array.from(set)
    .filter((y) => /^\d{4}$/.test(y))
    .sort((a, b) => Number(b) - Number(a));
}

function getPrelimTable(levelBand: ObecTalentLevelBand) {
  return levelBand === 'SECONDARY' ? SECONDARY_PRELIM_TABLE3 : PRIMARY_PRELIM_TABLE2;
}

/**
 * Recomputes OBEC Preliminary scores while respecting:
 * - cleared_domains: individually cleared by teacher -> zeroed out cleanly without disturbing other 7 domains
 * - domain_answer_overrides: isolated re-answers for a single domain -> scored on exact OBEC Table 2/3 items
 */
function computeEffectivePrelimResult(
  levelBand: ObecTalentLevelBand,
  baseAnswers: Record<string, boolean>,
  clearedDomains?: ObecTalentDomainKey[],
  overrides?: Partial<Record<ObecTalentDomainKey, Record<string, boolean>>>
): PrelimScoringResult {
  const base = scoreObecPreliminary(levelBand, baseAnswers);
  const clearedSet = new Set<ObecTalentDomainKey>(clearedDomains || []);
  const table = getPrelimTable(levelBand);

  const domains = base.domains.map((dom) => {
    if (clearedSet.has(dom.domainKey)) {
      return {
        ...dom,
        score: 0,
        pct: 0,
        passed: false,
        levelLabelTh: 'พัฒนาการตามวัย' as const,
      };
    }
    const ov = overrides?.[dom.domainKey];
    if (ov) {
      const rule = table[dom.domainKey];
      const score = rule.items.reduce((sum, n) => sum + (ov[String(n)] ? 1 : 0), 0);
      const pct = rule.maxScore > 0 ? Number(((score / rule.maxScore) * 100).toFixed(1)) : 0;
      const passed = score >= rule.passScore;
      const levelLabelTh =
        pct >= 75
          ? ('มีแววโดดเด่นสูง' as const)
          : passed
          ? ('ผ่านเกณฑ์มีแววความสามารถพิเศษ' as const)
          : pct >= 35
          ? ('มีแนวโน้มน่าส่งเสริม' as const)
          : ('พัฒนาการตามวัย' as const);
      return {
        ...dom,
        score,
        pct,
        passed,
        levelLabelTh,
      };
    }
    return dom;
  });

  const passedDomains = domains.filter((d) => d.passed).map((d) => d.domainKey);
  const sorted = [...domains].sort((a, b) => b.pct - a.pct);
  const topDomainKey = sorted[0] && sorted[0].pct > 0 ? sorted[0].domainKey : null;

  return {
    ...base,
    domains,
    passedDomains,
    topDomainKey,
  };
}

/**
 * Returns items in Preliminary Table 2/3 that belong ONLY to domainKey (not shared with non-cleared domains)
 */
function getDomainExclusivePrelimItems(
  levelBand: ObecTalentLevelBand,
  domainKey: ObecTalentDomainKey,
  alreadyCleared: Set<ObecTalentDomainKey>
): number[] {
  const table = getPrelimTable(levelBand);
  const targetItems = table[domainKey].items;
  const otherItems = new Set<number>();
  for (const d of OBEC_TALENT_DOMAINS) {
    if (d.key === domainKey || alreadyCleared.has(d.key)) continue;
    for (const n of table[d.key].items) otherItems.add(n);
  }
  return targetItems.filter((n) => !otherItems.has(n));
}

// ============================================================================
// 1. PUBLIC / KIOSK ENDPOINTS FOR STUDENT SELF-ASSESSMENT (PDPA-SAFE)
// ============================================================================
talentScreeningRouter.get('/kiosk/roster', (req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const defaultYear = getDefaultAcademicYear(db);
  const reqYear = String(req.query.academic_year || '').trim();
  const activeYear = /^\d{4}$/.test(reqYear) ? reqYear : defaultYear;
  const activeSem = cfg?.semester || db.settings.semester || '1';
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
    const domainPcts: Record<string, number> = {};
    for (const d of OBEC_TALENT_DOMAINS) {
      const hit = latestPrelim?.prelim_result?.domains.find((x) => x.domainKey === d.key);
      domainPcts[d.key] = hit ? hit.pct : 0;
    }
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
      cleared_domains: latestPrelim?.cleared_domains || [],
      domain_pcts: domainPcts,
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
    default_academic_year: defaultYear,
    academic_year: activeYear,
    available_years: buildAvailableYearsList(db, [activeYear]),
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
  const rawPartial = String(req.query.partial_domain || '').trim();
  const partialDomain =
    formKind === 'PRELIMINARY' && isValidDomainKey(rawPartial) ? rawPartial : undefined;

  const form = getObecTalentQuestions(levelBand, formKind, specificDomain);
  let items = form.items;
  let titleTh = form.titleTh;

  if (partialDomain) {
    const allowedNos = new Set(getPrelimTable(levelBand)[partialDomain].items);
    items = form.items.filter((it) => allowedNos.has(it.no));
    titleTh = `ตอบแบบสำรวจขั้นต้นเฉพาะ${OBEC_TALENT_DOMAIN_MAP[partialDomain].nameTh} (${items.length} ข้อ)`;
  }

  res.json({
    ok: true,
    level_band: levelBand,
    form_kind: formKind,
    specific_domain: specificDomain || null,
    partial_domain: partialDomain || null,
    formKey: form.formKey,
    titleTh,
    levelBandLabelTh: form.levelBandLabelTh,
    items,
  });
});

function buildAndSaveSession(params: {
  studentId: string;
  formKind: ObecTalentFormKind;
  specificDomain?: ObecTalentDomainKey;
  partialDomain?: ObecTalentDomainKey;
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
  const academicYear = String(params.academicYear || getDefaultAcademicYear(db)).trim();
  const semester = String(params.semester || cfg?.semester || db.settings.semester || '1').trim();
  const levelBand = resolveTalentLevelBand(stu.grade_level);
  const nowIso = new Date().toISOString();

  const list = [...(db.talentScreeningSessions || [])];

  // Upsert per (student_id + academic_year + form_kind + specific_domain + respondent_mode)
  let existingIdx = list.findIndex(
    (s) =>
      s.student_id === stu.id &&
      s.academic_year === academicYear &&
      s.form_kind === params.formKind &&
      (s.specific_domain || '') === (params.specificDomain || '') &&
      s.respondent_mode === params.respondentMode
  );

  // If student is re-answering ONE cleared preliminary domain and existing prelim came from teacher/another mode,
  // clone base answers from latest preliminary session of that year so the other 7 domains remain intact!
  let baseFromAnyPrelim: TalentScreeningSessionEntity | null = null;
  if (params.formKind === 'PRELIMINARY' && params.partialDomain && existingIdx < 0) {
    baseFromAnyPrelim =
      list
        .filter(
          (s) =>
            s.student_id === stu.id &&
            s.academic_year === academicYear &&
            s.form_kind === 'PRELIMINARY'
        )
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] || null;
  }

  const existing = existingIdx >= 0 ? list[existingIdx] : baseFromAnyPrelim;

  let finalAnswers: Record<string, boolean> = { ...params.answers };
  let clearedDomains: ObecTalentDomainKey[] = [];
  let domainOverrides: Partial<Record<ObecTalentDomainKey, Record<string, boolean>>> = {};

  if (params.formKind === 'PRELIMINARY' && params.partialDomain) {
    const prevAnswers = { ...(existing?.answers || {}) };
    const prevCleared = new Set<ObecTalentDomainKey>(existing?.cleared_domains || []);
    prevCleared.delete(params.partialDomain);
    clearedDomains = Array.from(prevCleared);

    domainOverrides = {
      ...(existing?.domain_answer_overrides || {}),
      [params.partialDomain]: { ...params.answers },
    };

    // Merge domain-exclusive items cleanly into base answers without altering other domains' shared items
    const exclusive = new Set(
      getDomainExclusivePrelimItems(levelBand, params.partialDomain, prevCleared)
    );
    for (const [k, v] of Object.entries(params.answers)) {
      if (exclusive.has(Number(k)) || prevAnswers[k] === undefined) {
        prevAnswers[k] = v;
      }
    }
    finalAnswers = prevAnswers;

    // If an existing prelim session of another respondent mode had this domain cleared, remove from its cleared_domains too
    for (const sess of list) {
      if (
        sess.student_id === stu.id &&
        sess.academic_year === academicYear &&
        sess.form_kind === 'PRELIMINARY' &&
        sess.cleared_domains?.includes(params.partialDomain)
      ) {
        sess.cleared_domains = sess.cleared_domains.filter((d) => d !== params.partialDomain);
        sess.domain_answer_overrides = {
          ...(sess.domain_answer_overrides || {}),
          [params.partialDomain]: { ...params.answers },
        };
        sess.prelim_result = computeEffectivePrelimResult(
          sess.level_band,
          sess.answers,
          sess.cleared_domains,
          sess.domain_answer_overrides
        );
        sess.updated_at = nowIso;
      }
    }
  } else if (params.formKind === 'PRELIMINARY') {
    // Full preliminary submission resets cleared_domains & overrides cleanly
    clearedDomains = [];
    domainOverrides = {};
  }

  const prelimResult =
    params.formKind === 'PRELIMINARY'
      ? computeEffectivePrelimResult(levelBand, finalAnswers, clearedDomains, domainOverrides)
      : undefined;
  const specificResult =
    params.formKind === 'SPECIFIC' && params.specificDomain
      ? scoreObecSpecificDomain(levelBand, params.specificDomain, finalAnswers)
      : undefined;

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
    answers: finalAnswers,
    cleared_domains: clearedDomains.length > 0 ? clearedDomains : undefined,
    domain_answer_overrides:
      Object.keys(domainOverrides).length > 0 ? domainOverrides : undefined,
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
    const rawPartial = String(body.partial_domain || '').trim();
    const partialDomain =
      formKind === 'PRELIMINARY' && isValidDomainKey(rawPartial) ? rawPartial : undefined;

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
      partialDomain,
      respondentMode: 'STUDENT_SELF',
      respondentName: String(body.respondent_name || '').trim(),
      usedAudioReader: Boolean(body.used_audio_reader),
      answers,
      academicYear: body.academic_year ? String(body.academic_year) : undefined,
      semester: body.semester ? String(body.semester) : undefined,
      durationSeconds: Number(body.duration_seconds) || undefined,
      note: String(
        body.note ||
          (partialDomain
            ? `นักเรียนตอบคำถามใหม่เฉพาะ${OBEC_TALENT_DOMAIN_MAP[partialDomain].nameTh}`
            : 'นักเรียนประเมินตนเองผ่านโหมด Interactive (อ่านคำถามอัตโนมัติ)')
      ).trim(),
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
// 2. AUTHENTICATED TEACHER / RESEARCHER ENDPOINTS & FULL-ACCESS DB CLEAR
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
    const rawPartial = String(body.partial_domain || '').trim();
    const partialDomain =
      formKind === 'PRELIMINARY' && isValidDomainKey(rawPartial) ? rawPartial : undefined;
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
      partialDomain,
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
      `บันทึกแบบวัดแววความสามารถพิเศษ (${formKind}${specificDomain ? `:${specificDomain}` : ''} · ปี ${saved.academic_year}) ของ ${saved.student_full_name} ชั้น ${saved.grade_level}`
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

/**
 * FULL DATABASE CLEAR / RESET ACCESS FOR TEACHERS & SUPER ADMIN:
 * - STUDENT_ALL: Clear every assessment of 1 student in academic_year so they start fresh
 * - STUDENT_DOMAIN: Clear ONLY 1 specific domain (both specific form & preliminary domain bucket) so student can re-answer ONLY that domain
 * - GRADE_ALL: Clear all assessments for 1 grade in academic_year
 * - GRADE_DOMAIN: Clear 1 domain across an entire grade in academic_year
 * - YEAR_ALL: Clear all assessments for the selected academic_year
 */
talentScreeningRouter.post(
  '/sessions/clear',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = req.body || {};
    const mode = String(body.mode || '').trim().toUpperCase();
    const academicYear = String(body.academic_year || getDefaultAcademicYear(db)).trim();
    const studentId = String(body.student_id || '').trim();
    const gradeLevel = String(body.grade_level || '').trim();
    const rawDomain = String(body.domain_key || '').trim();
    const domainKey = isValidDomainKey(rawDomain) ? rawDomain : undefined;

    if (
      !['STUDENT_ALL', 'STUDENT_DOMAIN', 'GRADE_ALL', 'GRADE_DOMAIN', 'YEAR_ALL'].includes(mode)
    ) {
      res.status(400).json({ ok: false, error: 'รูปแบบคำสั่งเคลียร์ข้อมูลไม่ถูกต้อง' });
      return;
    }
    if ((mode === 'STUDENT_ALL' || mode === 'STUDENT_DOMAIN') && !studentId) {
      res.status(400).json({ ok: false, error: 'กรุณาเลือกนักเรียนที่ต้องการเคลียร์ข้อมูล' });
      return;
    }
    if ((mode === 'GRADE_ALL' || mode === 'GRADE_DOMAIN') && !gradeLevel) {
      res.status(400).json({ ok: false, error: 'กรุณาเลือกระดับชั้นที่ต้องการเคลียร์ข้อมูล' });
      return;
    }
    if ((mode === 'STUDENT_DOMAIN' || mode === 'GRADE_DOMAIN') && !domainKey) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุความสามารถพิเศษด้านที่ต้องการเคลียร์' });
      return;
    }

    const beforeList = [...(db.talentScreeningSessions || [])];
    const nextList: TalentScreeningSessionEntity[] = [];
    let removedSessions = 0;
    let modifiedSessions = 0;
    const nowIso = new Date().toISOString();

    const matchesYear = (s: TalentScreeningSessionEntity) =>
      academicYear === 'ALL' || s.academic_year === academicYear;

    const matchesTarget = (s: TalentScreeningSessionEntity) => {
      if (!matchesYear(s)) return false;
      if (mode === 'YEAR_ALL') return true;
      if (mode === 'STUDENT_ALL' || mode === 'STUDENT_DOMAIN') return s.student_id === studentId;
      if (mode === 'GRADE_ALL' || mode === 'GRADE_DOMAIN') return s.grade_level === gradeLevel;
      return false;
    };

    for (const sess of beforeList) {
      if (!matchesTarget(sess)) {
        nextList.push(sess);
        continue;
      }

      // Full removal modes
      if (mode === 'STUDENT_ALL' || mode === 'GRADE_ALL' || mode === 'YEAR_ALL') {
        removedSessions += 1;
        continue;
      }

      // Granular domain clear modes (STUDENT_DOMAIN / GRADE_DOMAIN)
      if (domainKey) {
        if (sess.form_kind === 'SPECIFIC') {
          if (sess.specific_domain === domainKey) {
            removedSessions += 1;
            continue;
          }
          nextList.push(sess);
          continue;
        }

        // PRELIMINARY session: clear ONLY domainKey while preserving the other 7 domains!
        const nextClearedSet = new Set<ObecTalentDomainKey>(sess.cleared_domains || []);
        nextClearedSet.add(domainKey);

        // If all 8 domains are now cleared, drop the empty preliminary session completely
        if (nextClearedSet.size >= OBEC_TALENT_DOMAINS.length) {
          removedSessions += 1;
          continue;
        }

        const nextAnswers = { ...sess.answers };
        const exclusiveNos = getDomainExclusivePrelimItems(
          sess.level_band,
          domainKey,
          nextClearedSet
        );
        for (const n of exclusiveNos) {
          delete nextAnswers[String(n)];
        }

        const nextOverrides = { ...(sess.domain_answer_overrides || {}) };
        delete nextOverrides[domainKey];

        const nextClearedArr = Array.from(nextClearedSet);
        const updatedSess: TalentScreeningSessionEntity = {
          ...sess,
          answers: nextAnswers,
          cleared_domains: nextClearedArr,
          domain_answer_overrides:
            Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
          prelim_result: computeEffectivePrelimResult(
            sess.level_band,
            nextAnswers,
            nextClearedArr,
            nextOverrides
          ),
          updated_at: nowIso,
        };
        modifiedSessions += 1;
        nextList.push(updatedSess);
      }
    }

    db.talentScreeningSessions = nextList;
    saveDb(db);

    const stuName = studentId
      ? (db.schoolMasterStudents || []).find((s) => s.id === studentId)?.full_name || studentId
      : '';
    const domLabel = domainKey ? OBEC_TALENT_DOMAIN_MAP[domainKey].nameTh : '';
    const messageTh =
      mode === 'STUDENT_DOMAIN'
        ? `เคลียร์ข้อมูล${domLabel} ของ ${stuName} (ปีการศึกษา ${academicYear}) เรียบร้อย — นักเรียนสามารถเข้าตอบคำถามด้านนี้ใหม่ได้ทันที`
        : mode === 'STUDENT_ALL'
        ? `เคลียร์ผลวัดแววทั้งหมดของ ${stuName} (ปีการศึกษา ${academicYear}) จำนวน ${removedSessions} ชุดเรียบร้อย`
        : mode === 'GRADE_DOMAIN'
        ? `เคลียร์ข้อมูล${domLabel} ของชั้น ${gradeLevel} (ปีการศึกษา ${academicYear}) เรียบร้อย`
        : mode === 'GRADE_ALL'
        ? `เคลียร์ผลวัดแววทั้งหมดของชั้น ${gradeLevel} (ปีการศึกษา ${academicYear}) จำนวน ${removedSessions} ชุดเรียบร้อย`
        : `เคลียร์ผลวัดแววทั้งหมดในปีการศึกษา ${academicYear} จำนวน ${removedSessions} ชุดเรียบร้อย`;

    logAudit(
      req.authUser!,
      'DELETE',
      'TALENT_SCREENING',
      'TalentScreeningClear',
      messageTh,
      studentId || gradeLevel || academicYear,
      { mode, academicYear, domainKey, removedSessions, modifiedSessions }
    );

    res.json({
      ok: true,
      mode,
      academic_year: academicYear,
      removedSessions,
      modifiedSessions,
      affectedSessions: removedSessions + modifiedSessions,
      messageTh,
    });
  }
);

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
    `ลบผลแบบวัดแววความสามารถพิเศษของ ${removed.student_full_name} (${removed.form_kind} · ปี ${removed.academic_year})`
  );

  res.json({ ok: true });
});

// ============================================================================
// 3. 4-LEVEL RESEARCH ANALYTICS + MULTI-YEAR LONGITUDINAL & COLOR SPIDER WEB
// ============================================================================
talentScreeningRouter.get('/analytics', authenticateJwt, (req, res) => {
  const db = getDb();
  const cfg = db.academicSchoolConfig;
  const defaultAcademicYear = getDefaultAcademicYear(db);
  const reqYear = String(req.query.academic_year || '').trim();
  const academicYear = reqYear || defaultAcademicYear;
  const scope = String(req.query.scope || 'school').trim() as
    | 'school'
    | 'level_group'
    | 'grade'
    | 'student';
  const levelGroup = String(req.query.level_group || 'UPPER_PRIMARY').trim();
  const gradeLevel = String(req.query.grade_level || 'ป.4').trim();
  const studentId = String(req.query.student_id || '').trim();
  const respondentFilter = String(req.query.respondent_filter || 'ALL').trim().toUpperCase();
  const rawCompareYears = String(req.query.compare_years || '')
    .split(',')
    .map((x) => x.trim())
    .filter((y) => /^\d{4}$/.test(y));

  const allStudents = (db.schoolMasterStudents || [])
    .filter((s) => s.status === 'ACTIVE')
    .sort((a, b) => {
      const ga = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(a.grade_level);
      const gb = (SCHOOL_GRADE_LEVELS as readonly string[]).indexOf(b.grade_level);
      if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);
      return a.student_number - b.student_number;
    });

  const allDbSessions = db.talentScreeningSessions || [];

  const filterSessionsForYear = (targetYr: string, applyRespondent: boolean) =>
    allDbSessions.filter((s) => {
      if (targetYr !== 'ALL' && s.academic_year !== targetYr) return false;
      if (applyRespondent && respondentFilter !== 'ALL' && s.respondent_mode !== respondentFilter) {
        return false;
      }
      return true;
    });

  const yearSessions = filterSessionsForYear(academicYear, true);
  const allYearSessionsRaw = filterSessionsForYear(academicYear, false);

  const buildStudentSummaryForSessions = (
    stu: (typeof allStudents)[number],
    sessPool: TalentScreeningSessionEntity[],
    rawPool: TalentScreeningSessionEntity[]
  ) => {
    const stuSessions = sessPool
      .filter((x) => x.student_id === stu.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const prelimSessions = stuSessions.filter((x) => x.form_kind === 'PRELIMINARY');
    const specificSessions = stuSessions.filter((x) => x.form_kind === 'SPECIFIC');

    const latestPrelim = prelimSessions[0] || null;
    const clearedSet = new Set<ObecTalentDomainKey>(latestPrelim?.cleared_domains || []);
    const prelimScoresMap: Record<
      ObecTalentDomainKey,
      {
        score: number;
        maxScore: number;
        passScore: number;
        pct: number;
        passed: boolean;
        cleared: boolean;
      }
    > = {} as Record<
      ObecTalentDomainKey,
      {
        score: number;
        maxScore: number;
        passScore: number;
        pct: number;
        passed: boolean;
        cleared: boolean;
      }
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
            cleared: clearedSet.has(d.key),
          }
        : {
            score: 0,
            maxScore: 0,
            passScore: 0,
            pct: 0,
            passed: false,
            cleared: clearedSet.has(d.key),
          };
    }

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

    const rawStuPrelims = rawPool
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
      cleared_domains: Array.from(clearedSet),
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

  const allStudentSummaries = allStudents.map((stu) =>
    buildStudentSummaryForSessions(stu, yearSessions, allYearSessionsRaw)
  );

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

  // ============================================================================
  // MULTI-YEAR LONGITUDINAL COMPARISON (WORKS ACROSS ALL 4 SCOPES!)
  // ============================================================================
  const targetStuId =
    studentId ||
    scopedList.find((s) => s.assessed)?.student_id ||
    scopedList[0]?.student_id ||
    '';

  const yearsWithDataInScopeSet = new Set<string>();
  for (const s of allDbSessions) {
    if (respondentFilter !== 'ALL' && s.respondent_mode !== respondentFilter) continue;
    if (scope === 'student' && targetStuId && s.student_id !== targetStuId) continue;
    if (scope === 'grade' && s.grade_level !== gradeLevel) continue;
    if (scope === 'level_group' && s.level_group !== levelGroup) continue;
    yearsWithDataInScopeSet.add(s.academic_year);
  }
  const yearsWithDataForScope = Array.from(yearsWithDataInScopeSet).sort(
    (a, b) => Number(b) - Number(a)
  );

  // Build ordered list of years to compare (current selected year FIRST, then requested compare_years OR auto-detected historical years with data)
  const compareYearList: string[] = [];
  if (academicYear !== 'ALL') compareYearList.push(academicYear);
  const secondaryYears =
    rawCompareYears.length > 0
      ? rawCompareYears.filter((y) => y !== academicYear)
      : yearsWithDataForScope.filter((y) => y !== academicYear).slice(0, 3);
  for (const y of secondaryYears) {
    if (!compareYearList.includes(y)) compareYearList.push(y);
  }

  const computeYearSeriesEntry = (yr: string, idx: number) => {
    const yrPool = filterSessionsForYear(yr, true);
    const yrRaw = filterSessionsForYear(yr, false);

    // For historical years, evaluate sessions directly (so even if a student moved up a grade, their historical grade & scores are preserved accurately!)
    let matchingStudents = allStudents;
    if (scope === 'student' && targetStuId) {
      matchingStudents = allStudents.filter((s) => s.id === targetStuId);
    } else if (scope === 'grade') {
      const stuIdsInGradeThatYear = new Set(
        yrPool.filter((x) => x.grade_level === gradeLevel).map((x) => x.student_id)
      );
      matchingStudents = allStudents.filter(
        (s) => s.grade_level === gradeLevel || stuIdsInGradeThatYear.has(s.id)
      );
    } else if (scope === 'level_group') {
      const stuIdsInLgThatYear = new Set(
        yrPool.filter((x) => x.level_group === levelGroup).map((x) => x.student_id)
      );
      matchingStudents = allStudents.filter(
        (s) => gradeToLevelGroupKey(s.grade_level) === levelGroup || stuIdsInLgThatYear.has(s.id)
      );
    }

    const summaries = matchingStudents.map((stu) => {
      const stuPool = yrPool.filter((x) => {
        if (x.student_id !== stu.id) return false;
        if (scope === 'grade' && yr !== academicYear) return x.grade_level === gradeLevel;
        if (scope === 'level_group' && yr !== academicYear) return x.level_group === levelGroup;
        return true;
      });
      return buildStudentSummaryForSessions(stu, stuPool, yrRaw);
    });

    const sp = computeSpiderForList(summaries);
    const assessedCountYr = summaries.filter((s) => s.assessed).length;
    const domainPcts = Object.fromEntries(sp.map((x) => [x.domainKey, x.avgPct])) as Record<
      ObecTalentDomainKey,
      number
    >;
    const overallAvgPct = Number(
      (sp.reduce((sum, x) => sum + x.avgPct, 0) / Math.max(1, sp.length)).toFixed(1)
    );
    const palette = YEAR_COMPARE_PALETTE[idx % YEAR_COMPARE_PALETTE.length];

    // Capture grade level label if individual student has session in that year
    const stuYrGrade =
      scope === 'student' && targetStuId
        ? yrPool.find((x) => x.student_id === targetStuId)?.grade_level || ''
        : '';

    return {
      academic_year: yr,
      label_th: stuYrGrade ? `ปี ${yr} (${stuYrGrade})` : `ปีการศึกษา ${yr}`,
      grade_at_year: stuYrGrade,
      is_current: yr === academicYear,
      assessed_students: assessedCountYr,
      total_sessions: yrPool.filter((x) => matchingStudents.some((m) => m.id === x.student_id))
        .length,
      strokeColor: palette.stroke,
      fillColor: palette.fill,
      domainPcts,
      passedDomains: sp.filter((x) => x.avgPct >= 50).map((x) => x.domainKey),
      overallAvgPct,
    };
  };

  const yearlyComparison = compareYearList.map((yr, idx) => computeYearSeriesEntry(yr, idx));

  // Growth delta between earliest compared year (with data) and current year
  const assessedYearsChrono = [...yearlyComparison]
    .filter((y) => y.assessed_students > 0)
    .sort((a, b) => Number(a.academic_year) - Number(b.academic_year));
  const baselineYr = assessedYearsChrono.length >= 2 ? assessedYearsChrono[0] : null;
  const latestYr =
    assessedYearsChrono.length >= 2 ? assessedYearsChrono[assessedYearsChrono.length - 1] : null;

  const longitudinalDeltas = OBEC_TALENT_DOMAINS.map((meta) => {
    const startPct = baselineYr ? baselineYr.domainPcts[meta.key] || 0 : 0;
    const endPct = latestYr ? latestYr.domainPcts[meta.key] || 0 : 0;
    const deltaPct = Number((endPct - startPct).toFixed(1));
    return {
      domainKey: meta.key,
      shortTh: meta.shortTh,
      nameTh: meta.nameTh,
      baselineYear: baselineYr?.academic_year || null,
      latestYear: latestYr?.academic_year || null,
      startPct,
      endPct,
      deltaPct,
      trend: deltaPct > 0.5 ? ('UP' as const) : deltaPct < -0.5 ? ('DOWN' as const) : ('FLAT' as const),
    };
  });

  // Separate Students into 8 Talent Groups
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

  // Level-Group Comparison (4 ช่วงชั้น + สีแยกสำหรับ Spider Web Overlay!)
  const levelGroupComparison = LEVEL_GROUPS.map((lg) => {
    const list = allStudentSummaries.filter((s) => s.level_group === lg.key);
    const sp = computeSpiderForList(list);
    const topDomain = [...sp].sort((a, b) => b.avgPct - a.avgPct)[0];
    return {
      key: lg.key,
      labelTh: lg.labelTh,
      shortTh: lg.shortTh,
      grades: lg.grades,
      colorHex: lg.colorHex,
      fillHex: lg.fillHex,
      totalStudents: list.length,
      assessedStudents: list.filter((s) => s.assessed).length,
      withStandoutTalent: list.filter((s) => s.standout_domains.length > 0).length,
      topDomainKey: topDomain && topDomain.avgPct > 0 ? topDomain.domainKey : null,
      topDomainShortTh: topDomain && topDomain.avgPct > 0 ? topDomain.shortTh : '-',
      domainAverages: Object.fromEntries(sp.map((x) => [x.domainKey, x.avgPct])) as Record<
        ObecTalentDomainKey,
        number
      >,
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

  // Selected Individual Student Deep Profile + Multi-Year History
  const selectedSummary = allStudentSummaries.find((s) => s.student_id === targetStuId) || null;
  const selectedSessions = targetStuId
    ? allYearSessionsRaw
        .filter((x) => x.student_id === targetStuId)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    : [];

  const stuAllYears = targetStuId
    ? Array.from(
        new Set(
          allDbSessions
            .filter((x) => x.student_id === targetStuId && x.form_kind === 'PRELIMINARY')
            .map((x) => x.academic_year)
        )
      ).sort((a, b) => Number(a) - Number(b))
    : [];

  const studentYearlyHistory = stuAllYears.map((yr, idx) => {
    const yrPrelim = allDbSessions
      .filter(
        (x) =>
          x.student_id === targetStuId &&
          x.academic_year === yr &&
          x.form_kind === 'PRELIMINARY'
      )
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
    const pal = YEAR_COMPARE_PALETTE[idx % YEAR_COMPARE_PALETTE.length];
    const domainPcts = Object.fromEntries(
      OBEC_TALENT_DOMAINS.map((d) => [
        d.key,
        yrPrelim?.prelim_result?.domains.find((x) => x.domainKey === d.key)?.pct || 0,
      ])
    ) as Record<ObecTalentDomainKey, number>;
    return {
      academic_year: yr,
      grade_level: yrPrelim?.grade_level || selectedSummary?.grade_level || '',
      strokeColor: pal.stroke,
      fillColor: pal.fill,
      passedDomains: yrPrelim?.prelim_result?.passedDomains || [],
      domainPcts,
    };
  });

  const selectedStudentDetail = selectedSummary
    ? {
        ...selectedSummary,
        sessions: selectedSessions,
        yearlyHistory: studentYearlyHistory,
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

  const availableYears = buildAvailableYearsList(db, [
    academicYear === 'ALL' ? defaultAcademicYear : academicYear,
    ...rawCompareYears,
  ]);

  res.json({
    ok: true,
    school_name: cfg?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
    affiliation:
      cfg?.affiliation ||
      db.settings.affiliation ||
      'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    director_name: cfg?.director_name || db.settings.directorName || '',
    default_academic_year: defaultAcademicYear,
    academic_year: academicYear,
    available_years: availableYears,
    years_with_data: yearsWithDataForScope,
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
    yearlyComparison,
    longitudinalDeltas,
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
      cleared_domains: s.cleared_domains,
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

  const apiKey = getEffectiveGeminiApiKey(db);
  if (!apiKey || !latestPrelim) {
    res.json({ ok: true, plan: fallbackPlan });
    return;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const chatModel = db.aiVoiceConfig?.gemini_chat_model || 'gemini-4-hydrogen';
    const scoreLines = (latestPrelim.prelim_result?.domains || [])
      .map(
        (d) =>
          `- ${d.nameTh}: ${d.score}/${d.maxScore} (${d.pct}%) ${
            d.passed ? '[ผ่านเกณฑ์ สพฐ.]' : ''
          }`
      )
      .join('\n');

    const interaction = await ai.interactions.create({
      model: chatModel,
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
