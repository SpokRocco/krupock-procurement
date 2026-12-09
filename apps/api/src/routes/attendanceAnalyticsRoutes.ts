import { Router } from 'express';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import { AuthenticatedRequest, authenticateJwt } from '../middleware/authRbac.js';
import {
  buildTimetableSubjectSummaries,
  findExistingCanonicalPp5,
  syncTimetableLinksAndHoursForDoc,
} from '../utils/pp5CanonicalHelper.js';
import { SCHOOL_GRADE_LEVELS } from '../store/timetableRosterDefaults.js';
import { buildPp5FromTimetableSlot } from './timetableRosterRoutes.js';
import {
  buildStudentMiAnalysisProfile,
  enrichStudentMiWithGemini,
  normalizeStudentMatchName,
  type StudentMiAnalysisProfile,
} from '../services/multipleIntelligencesService.js';
import type {
  AcademicDocumentEntity,
  SchoolMasterStudentEntity,
  TeacherTimetableSlotEntity,
  TimetableColorKey,
} from '../types/storeTypes.js';

export const attendanceAnalyticsRouter = Router();

export type SubjectIconCategory =
  | 'COMPUTING'
  | 'MATH'
  | 'THAI'
  | 'ENGLISH'
  | 'SCIENCE'
  | 'ART'
  | 'PE'
  | 'SOCIAL'
  | 'CAREER'
  | 'ACTIVITY'
  | 'KINDERGARTEN';

function detectSubjectIconCategory(
  learningArea: string,
  subjectName: string,
  gradeLevel: string
): SubjectIconCategory {
  if (gradeLevel.startsWith('อ.')) return 'KINDERGARTEN';
  const txt = `${learningArea} ${subjectName}`.toLowerCase();
  if (/คอมพิวเตอร์|วิทยาการคำนวณ|เทคโนโลยี|โค้ด|ai|kidbright|หุ่นยนต์/.test(txt)) return 'COMPUTING';
  if (/คณิต/.test(txt)) return 'MATH';
  if (/ภาษาไทย/.test(txt)) return 'THAI';
  if (/อังกฤษ|ต่างประเทศ|english|จีน/.test(txt)) return 'ENGLISH';
  if (/วิทย์|วิทยาศาสตร์|ชีว|เคมี|ฟิสิกส์/.test(txt)) return 'SCIENCE';
  if (/ศิลปะ|ดนตรี|นาฏศิลป์|วาด/.test(txt)) return 'ART';
  if (/สุขศึกษา|พลศึกษา|กีฬา/.test(txt)) return 'PE';
  if (/สังคม|ประวัติศาสตร์|หน้าที่พลเมือง|พระพุทธ/.test(txt)) return 'SOCIAL';
  if (/การงาน|เกษตร|อาชีพ|ช่าง/.test(txt)) return 'CAREER';
  return 'ACTIVITY';
}

function resolveTeacherIdScope(req: AuthenticatedRequest): {
  requestedTeacherId: string;
  isAdmin: boolean;
} {
  const isAdmin =
    req.authUser?.role === 'SUPER_ADMIN' || req.authUser?.role === 'EXECUTIVE';
  const raw = String(req.query.teacher_user_id || '').trim();
  if (raw === 'ALL' && isAdmin) {
    return { requestedTeacherId: 'ALL', isAdmin };
  }
  if (raw && isAdmin) {
    return { requestedTeacherId: raw, isAdmin };
  }
  return { requestedTeacherId: req.authUser?.id || 'usr-super-admin', isAdmin };
}

function collectAvailableTerms(
  slots: TeacherTimetableSlotEntity[],
  docs: AcademicDocumentEntity[],
  cfgYear: string,
  cfgSemester: string
) {
  const map = new Map<
    string,
    { academic_year: string; semester: string; slot_count: number; doc_count: number }
  >();
  const ensure = (y: string, s: string) => {
    const key = `${y}-${s}`;
    if (!map.has(key)) {
      map.set(key, { academic_year: y, semester: s, slot_count: 0, doc_count: 0 });
    }
    return map.get(key)!;
  };
  ensure(cfgYear, cfgSemester);
  for (const sl of slots) {
    if (sl.academic_year && sl.semester) {
      ensure(String(sl.academic_year).trim(), String(sl.semester).trim()).slot_count += 1;
    }
  }
  for (const d of docs) {
    if (d.academic_year && d.semester) {
      ensure(String(d.academic_year).trim(), String(d.semester).trim()).doc_count += 1;
    }
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      b.academic_year.localeCompare(a.academic_year) || b.semester.localeCompare(a.semester)
  );
}

// ============================================================================
// 1. GET /api/classroom-attendance/hub
//    Subject Icon Menu (from Teacher Timetable) + Attendance Dashboard + >4 Absence MI Alerts
// ============================================================================
attendanceAnalyticsRouter.get('/hub', authenticateJwt, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const cfgYear = String(db.academicSchoolConfig?.academic_year || db.settings.academicYear || '2569').trim();
  const cfgSemester = String(db.academicSchoolConfig?.semester || db.settings.semester || '1').trim();
  const threshold = Math.max(1, Math.min(20, Number(req.query.threshold) || 4));

  const { requestedTeacherId: initialTeacherId, isAdmin } = resolveTeacherIdScope(req);
  const allSlots = db.teacherTimetableSlots || [];
  const allDocs = db.academicDocuments || [];
  const allUsers = db.users || [];
  const userNameById = new Map(allUsers.map((u) => [u.id, u.fullName]));

  // Determine teacher list with slot counts
  const slotCountByTeacher = new Map<string, number>();
  for (const sl of allSlots) {
    slotCountByTeacher.set(sl.teacher_user_id, (slotCountByTeacher.get(sl.teacher_user_id) || 0) + 1);
  }
  const teachers = allUsers
    .filter((u) => u.isActive && u.role !== 'VIEWER_STUDENT')
    .map((u) => ({
      id: u.id,
      fullName: u.fullName,
      position: u.position,
      role: u.role,
      slotCount: slotCountByTeacher.get(u.id) || 0,
    }));

  // If admin didn't pass teacher_user_id and has 0 personal slots while other teachers have slots,
  // still honor personal slots first if they exist, else fallback to ALL so admin sees subjects immediately.
  let effectiveTeacherId = initialTeacherId;
  const hasExplicitTeacherParam = Boolean(String(req.query.teacher_user_id || '').trim());
  if (
    !hasExplicitTeacherParam &&
    isAdmin &&
    effectiveTeacherId !== 'ALL' &&
    (slotCountByTeacher.get(effectiveTeacherId) || 0) === 0 &&
    allSlots.length > 0
  ) {
    effectiveTeacherId = 'ALL';
  }

  const teacherScopedAllSlots =
    effectiveTeacherId === 'ALL'
      ? [...allSlots]
      : allSlots.filter((s) => s.teacher_user_id === effectiveTeacherId);

  const availableTerms = collectAvailableTerms(
    teacherScopedAllSlots.length > 0 ? teacherScopedAllSlots : allSlots,
    allDocs,
    cfgYear,
    cfgSemester
  );

  // Pick requested term OR smart default term that actually has timetable slots!
  let year = String(req.query.academic_year || '').trim();
  let semester = String(req.query.semester || '').trim();
  if (!year || !semester) {
    const cfgTermHasSlots = teacherScopedAllSlots.some(
      (s) =>
        String(s.academic_year || '').trim() === cfgYear &&
        String(s.semester || '').trim() === cfgSemester
    );
    if (cfgTermHasSlots) {
      year = cfgYear;
      semester = cfgSemester;
    } else {
      const termWithSlots = availableTerms.find((t) => t.slot_count > 0);
      year = termWithSlots?.academic_year || cfgYear;
      semester = termWithSlots?.semester || cfgSemester;
    }
  }

  const termSlots = teacherScopedAllSlots.filter(
    (s) =>
      String(s.academic_year || '').trim() === year &&
      String(s.semester || '').trim() === semester
  );

  const summaries = buildTimetableSubjectSummaries(db, termSlots);

  // Map linked academic documents in scope
  const linkedDocsMap = new Map<string, AcademicDocumentEntity>();
  const subjectCards: Array<{
    canonical_key: string;
    subject_code: string;
    subject_name: string;
    grade_level: string;
    room_number: string;
    learning_area: string;
    color_key: TimetableColorKey;
    icon_category: SubjectIconCategory;
    teacher_user_id: string;
    teacher_name: string;
    slot_count: number;
    hours_per_week: number;
    schedule_labels: string[];
    schedule_days: number[];
    slot_ids: string[];
    primary_slot_id: string;
    linked_academic_doc_id: string | null;
    linked_doc_title: string | null;
    student_count: number;
    sessions_count: number;
    present_count: number;
    late_count: number;
    sick_count: number;
    personal_count: number;
    absent_count: number;
    attendance_rate_pct: number;
    alert_students_count: number;
    warning_students_count: number;
    latest_session_date: string | null;
    recent_sessions: Array<{
      date: string;
      hours: number;
      present: number;
      late: number;
      sick: number;
      personal: number;
      absent: number;
    }>;
  }> = [];

  const dailyBuckets = new Map<
    string,
    { date: string; present: number; late: number; sick: number; personal: number; absent: number; total: number }
  >();

  let totalSessionsRecorded = 0;
  let totalPresent = 0;
  let totalLate = 0;
  let totalSick = 0;
  let totalPersonal = 0;
  let totalAbsent = 0;

  for (const sub of summaries) {
    const groupSlots = termSlots.filter((sl) => sub.slot_ids.includes(sl.id));
    const firstSlot = groupSlots[0];
    const teacherId = firstSlot?.teacher_user_id || effectiveTeacherId;
    const teacherName = userNameById.get(teacherId) || db.settings.creatorName || 'ครูผู้สอน';
    const scheduleDays = Array.from(new Set(groupSlots.map((sl) => sl.day_of_week))).sort(
      (a, b) => a - b
    );

    const doc = sub.linked_academic_doc_id
      ? allDocs.find((d) => d.id === sub.linked_academic_doc_id) || null
      : null;
    if (doc) linkedDocsMap.set(doc.id, doc);

    let sPresent = 0;
    let sLate = 0;
    let sSick = 0;
    let sPersonal = 0;
    let sAbsent = 0;
    const perStuAbsent = new Map<string, number>();
    const recentSessions: Array<{
      date: string;
      hours: number;
      present: number;
      late: number;
      sick: number;
      personal: number;
      absent: number;
    }> = [];

    if (doc) {
      const sortedSessions = [...(doc.attendance_sessions || [])].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      totalSessionsRecorded += sortedSessions.length;

      for (const sess of sortedSessions) {
        let dp = 0;
        let dl = 0;
        let ds = 0;
        let dper = 0;
        let da = 0;
        for (const [stuId, mark] of Object.entries(sess.marks || {})) {
          if (mark === 'PRESENT') dp += 1;
          else if (mark === 'LATE') dl += 1;
          else if (mark === 'SICK') ds += 1;
          else if (mark === 'PERSONAL') dper += 1;
          else if (mark === 'ABSENT') {
            da += 1;
            perStuAbsent.set(stuId, (perStuAbsent.get(stuId) || 0) + 1);
          }
        }
        sPresent += dp;
        sLate += dl;
        sSick += ds;
        sPersonal += dper;
        sAbsent += da;

        recentSessions.push({
          date: sess.date,
          hours: sess.hours || 1,
          present: dp,
          late: dl,
          sick: ds,
          personal: dper,
          absent: da,
        });

        const bucket = dailyBuckets.get(sess.date) || {
          date: sess.date,
          present: 0,
          late: 0,
          sick: 0,
          personal: 0,
          absent: 0,
          total: 0,
        };
        bucket.present += dp;
        bucket.late += dl;
        bucket.sick += ds;
        bucket.personal += dper;
        bucket.absent += da;
        bucket.total += dp + dl + ds + dper + da;
        dailyBuckets.set(sess.date, bucket);
      }
    }

    totalPresent += sPresent;
    totalLate += sLate;
    totalSick += sSick;
    totalPersonal += sPersonal;
    totalAbsent += sAbsent;

    const sTotalMarks = sPresent + sLate + sSick + sPersonal + sAbsent;
    const attendanceRatePct =
      sTotalMarks > 0 ? Math.round(((sPresent + sLate) / sTotalMarks) * 100) : 100;

    let alertStudentsCount = 0;
    let warningStudentsCount = 0;
    for (const absCnt of perStuAbsent.values()) {
      if (absCnt > threshold) alertStudentsCount += 1;
      else if (absCnt >= 2) warningStudentsCount += 1;
    }

    subjectCards.push({
      canonical_key: sub.canonical_key,
      subject_code: sub.subject_code,
      subject_name: sub.subject_name,
      grade_level: sub.grade_level,
      room_number: sub.room_number,
      learning_area: sub.learning_area,
      color_key: sub.color_key,
      icon_category: detectSubjectIconCategory(sub.learning_area, sub.subject_name, sub.grade_level),
      teacher_user_id: teacherId,
      teacher_name: teacherName,
      slot_count: sub.slot_count,
      hours_per_week: sub.hours_per_week,
      schedule_labels: sub.schedule_labels,
      schedule_days: scheduleDays,
      slot_ids: sub.slot_ids,
      primary_slot_id: sub.slot_ids[0] || '',
      linked_academic_doc_id: sub.linked_academic_doc_id,
      linked_doc_title: sub.linked_doc_title,
      student_count: sub.student_count,
      sessions_count: doc ? doc.attendance_sessions.length : 0,
      present_count: sPresent,
      late_count: sLate,
      sick_count: sSick,
      personal_count: sPersonal,
      absent_count: sAbsent,
      attendance_rate_pct: attendanceRatePct,
      alert_students_count: alertStudentsCount,
      warning_students_count: warningStudentsCount,
      latest_session_date: recentSessions[0]?.date || null,
      recent_sessions: recentSessions.slice(0, 10),
    });
  }

  // Collect all unique students across scoped linked docs AND grades taught in timetable
  const scopedDocs = Array.from(linkedDocsMap.values());
  const taughtGrades = new Set(subjectCards.map((s) => s.grade_level));
  const masterStudents = (db.schoolMasterStudents || []).filter((s) => s.status === 'ACTIVE');

  const masterByCode = new Map<string, SchoolMasterStudentEntity>();
  const masterByNormName = new Map<string, SchoolMasterStudentEntity>();
  const masterById = new Map<string, SchoolMasterStudentEntity>();
  for (const ms of masterStudents) {
    masterById.set(ms.id, ms);
    if (ms.student_code) masterByCode.set(ms.student_code.trim(), ms);
    masterByNormName.set(normalizeStudentMatchName(ms.full_name), ms);
  }

  const trackedCandidates = new Map<
    string,
    {
      masterStudent: SchoolMasterStudentEntity | null;
      fallback: {
        studentKey: string;
        studentCode: string;
        fullName: string;
        gradeLevel: string;
        roomNumber: string;
        studentNumber: number;
      };
    }
  >();

  // Add active master students in grades taught by this teacher/scope
  for (const ms of masterStudents) {
    if (taughtGrades.size === 0 || taughtGrades.has(ms.grade_level)) {
      trackedCandidates.set(ms.id, {
        masterStudent: ms,
        fallback: {
          studentKey: ms.id,
          studentCode: ms.student_code,
          fullName: ms.full_name,
          gradeLevel: ms.grade_level,
          roomNumber: ms.room_number,
          studentNumber: ms.student_number,
        },
      });
    }
  }

  // Also ensure any student appearing in scopedDocs is included
  for (const doc of scopedDocs) {
    for (const row of doc.students || []) {
      const strippedMasterId = row.id.startsWith('stu-') ? row.id.slice(4) : row.id;
      const ms =
        masterById.get(strippedMasterId) ||
        (row.studentCode ? masterByCode.get(row.studentCode.trim()) : undefined) ||
        masterByNormName.get(normalizeStudentMatchName(row.fullName)) ||
        null;
      const key = ms?.id || row.studentCode?.trim() || normalizeStudentMatchName(row.fullName);
      if (!trackedCandidates.has(key)) {
        trackedCandidates.set(key, {
          masterStudent: ms,
          fallback: {
            studentKey: key,
            studentCode: row.studentCode || '-',
            fullName: row.fullName,
            gradeLevel: doc.grade_level,
            roomNumber: doc.room_number || '1',
            studentNumber: row.no || 1,
          },
        });
      }
    }
  }

  const allStudentStats: StudentMiAnalysisProfile[] = [];
  for (const cand of trackedCandidates.values()) {
    allStudentStats.push(
      buildStudentMiAnalysisProfile({
        db,
        masterStudent: cand.masterStudent,
        fallbackIdentity: cand.fallback,
        scopedDocs,
        threshold,
      })
    );
  }

  allStudentStats.sort(
    (a, b) =>
      b.attendance.absentCount - a.attendance.absentCount ||
      a.attendance.attendancePct - b.attendance.attendancePct ||
      SCHOOL_GRADE_LEVELS.indexOf(a.gradeLevel as (typeof SCHOOL_GRADE_LEVELS)[number]) -
        SCHOOL_GRADE_LEVELS.indexOf(b.gradeLevel as (typeof SCHOOL_GRADE_LEVELS)[number]) ||
      a.studentNumber - b.studentNumber
  );

  const alerts = allStudentStats.filter((s) => s.attendance.isCriticalAlert);
  const watchlist = allStudentStats.filter((s) => s.attendance.isWarning);
  const msRiskCount = allStudentStats.filter((s) => s.attendance.msRisk).length;

  const totalMarks = totalPresent + totalLate + totalSick + totalPersonal + totalAbsent;
  const overallAttendancePct =
    totalMarks > 0 ? Math.round(((totalPresent + totalLate) / totalMarks) * 100) : 100;

  // Grade breakdown
  const byGrade = SCHOOL_GRADE_LEVELS.map((grade) => {
    const gradeSubjects = subjectCards.filter((s) => s.grade_level === grade);
    const gradeStudents = allStudentStats.filter((s) => s.gradeLevel === grade);
    const gPresent = gradeSubjects.reduce((s, x) => s + x.present_count + x.late_count, 0);
    const gTotal = gradeSubjects.reduce(
      (s, x) => s + x.present_count + x.late_count + x.sick_count + x.personal_count + x.absent_count,
      0
    );
    const gAbsent = gradeSubjects.reduce((s, x) => s + x.absent_count, 0);
    return {
      grade_level: grade,
      subject_count: gradeSubjects.length,
      student_count: gradeStudents.length,
      sessions_count: gradeSubjects.reduce((s, x) => s + x.sessions_count, 0),
      absent_count: gAbsent,
      alert_count: gradeStudents.filter((s) => s.attendance.isCriticalAlert).length,
      warning_count: gradeStudents.filter((s) => s.attendance.isWarning).length,
      attendance_rate_pct: gTotal > 0 ? Math.round((gPresent / gTotal) * 100) : 100,
    };
  }).filter((g) => g.subject_count > 0 || g.student_count > 0);

  const dailyTrend = Array.from(dailyBuckets.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14)
    .map((d) => ({
      date: d.date,
      presentPct: d.total > 0 ? Math.round(((d.present + d.late) / d.total) * 100) : 100,
      absentPct: d.total > 0 ? Math.round((d.absent / d.total) * 100) : 0,
      present: d.present,
      late: d.late,
      sick: d.sick,
      personal: d.personal,
      absent: d.absent,
      total: d.total,
    }));

  res.json({
    ok: true,
    school: {
      schoolName: db.academicSchoolConfig?.school_name || db.settings.schoolName || 'โรงเรียนบ้านหาดเค็ด',
      schoolCode: db.settings.schoolCode || '1055250417',
      affiliation:
        db.academicSchoolConfig?.affiliation ||
        db.settings.affiliation ||
        'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      directorName: db.academicSchoolConfig?.director_name || db.settings.directorName || '',
      academicHeadName: db.academicSchoolConfig?.academic_head_name || '',
    },
    activeTerm: { academic_year: year, semester },
    availableTerms,
    selectedTeacherId: effectiveTeacherId,
    selectedTeacherName:
      effectiveTeacherId === 'ALL'
        ? 'ทุกครูผู้สอนในโรงเรียน'
        : userNameById.get(effectiveTeacherId) || req.authUser?.fullName || 'ครูผู้สอน',
    isAdmin,
    teachers,
    threshold,
    subjects: subjectCards,
    dashboard: {
      kpis: {
        totalSubjects: subjectCards.length,
        totalStudentsTracked: allStudentStats.length,
        totalSessionsRecorded,
        overallAttendancePct,
        presentCount: totalPresent,
        lateCount: totalLate,
        sickCount: totalSick,
        personalCount: totalPersonal,
        absentCount: totalAbsent,
        criticalAbsentCount: alerts.length,
        warningAbsentCount: watchlist.length,
        msRiskCount,
      },
      bySubject: subjectCards.map((s) => ({
        canonical_key: s.canonical_key,
        subject_code: s.subject_code,
        subject_name: s.subject_name,
        grade_level: s.grade_level,
        color_key: s.color_key,
        sessions_count: s.sessions_count,
        attendance_rate_pct: s.attendance_rate_pct,
        absent_count: s.absent_count,
        alert_students_count: s.alert_students_count,
      })),
      byGrade,
      dailyTrend,
    },
    alerts,
    watchlist,
    allStudentStats,
  });
});

// ============================================================================
// 2. POST /api/classroom-attendance/ensure-subject-doc
//    Opens or creates the single canonical ปพ.5 doc for a timetable subject so
//    the teacher can immediately check attendance (today or retroactively!)
// ============================================================================
attendanceAnalyticsRouter.post(
  '/ensure-subject-doc',
  authenticateJwt,
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    const slotId = String(b.slot_id || '').trim();
    const existingDocId = String(b.linked_academic_doc_id || '').trim();

    let doc: AcademicDocumentEntity | null = existingDocId
      ? (db.academicDocuments || []).find((d) => d.id === existingDocId) || null
      : null;

    const slot = slotId
      ? (db.teacherTimetableSlots || []).find((s) => s.id === slotId) || null
      : null;

    if (!doc && slot) {
      doc = findExistingCanonicalPp5(db, {
        academic_year: slot.academic_year,
        semester: slot.semester,
        grade_level: slot.grade_level,
        room_number: slot.room_number,
        subject_code: slot.subject_code,
        subject_name: slot.subject_name,
      });
    }

    if (!doc && slot) {
      const teacherUser = db.users.find((u) => u.id === slot.teacher_user_id);
      const created = buildPp5FromTimetableSlot(
        db,
        slot,
        teacherUser?.fullName || req.authUser?.fullName || 'ครูผู้สอน',
        slot.teacher_user_id || req.authUser?.id || 'usr-super-admin'
      );
      db.academicDocuments = db.academicDocuments || [];
      db.academicDocuments.unshift(created);
      syncTimetableLinksAndHoursForDoc(db, created);
      saveDb(db);
      logAudit(
        req.authUser!,
        'CREATE',
        'ACADEMIC_DOCS',
        'AttendanceSubjectDoc',
        `เปิดทะเบียนเช็คชื่อรายวิชาเชื่อม ปพ.5 อัตโนมัติ: ${created.title_th}`,
        created.id
      );
      doc = created;
    }

    if (!doc) {
      res.status(404).json({ ok: false, error: 'ไม่พบรายวิชาหรือตารางสอนที่ต้องการเปิดเช็คชื่อ' });
      return;
    }

    // If the doc has 0 students yet, auto-sync from active master students of that grade
    if ((doc.students || []).length === 0) {
      const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
      const classStudents = (db.schoolMasterStudents || [])
        .filter(
          (s) =>
            s.status === 'ACTIVE' &&
            s.grade_level === doc!.grade_level &&
            (!showRoom || s.room_number === doc!.room_number)
        )
        .sort((a, b) => a.student_number - b.student_number);
      if (classStudents.length > 0) {
        const emptyInd: Record<string, number> = {};
        for (const ind of doc.indicators || []) emptyInd[ind.id] = 0;
        doc.students = classStudents.map((ms, idx) => ({
          id: `stu-${ms.id}`,
          no: ms.student_number || idx + 1,
          studentCode: ms.student_code,
          fullName: ms.full_name,
          attendedHours: 0,
          indicatorScores: { ...emptyInd },
          formativeScore: 0,
          midtermScore: 0,
          finalScore: 0,
          specialStatus: '',
          retest1: '',
          retest2: '',
          finalAfterRetest: '',
          traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
          rtwLevel: 3,
          note: '',
        }));
        doc.updated_at = new Date().toISOString();
        saveDb(db);
      }
    }

    res.json({ ok: true, item: doc });
  }
);

// ============================================================================
// 3. POST /api/classroom-attendance/ai-deep-analysis
//    Optional Gemini AI deep pedagogical narrative for a student's Multiple Intelligences
// ============================================================================
attendanceAnalyticsRouter.post(
  '/ai-deep-analysis',
  authenticateJwt,
  async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    const studentKey = String(b.student_key || '').trim();
    const apiKey = typeof b.api_key === 'string' ? b.api_key : undefined;
    const threshold = Math.max(1, Number(b.threshold) || 4);

    if (!studentKey) {
      res.status(400).json({ ok: false, error: 'กรุณาระบุรหัสนักเรียน' });
      return;
    }

    const ms =
      (db.schoolMasterStudents || []).find(
        (s) =>
          s.id === studentKey ||
          s.student_code === studentKey ||
          normalizeStudentMatchName(s.full_name) === normalizeStudentMatchName(studentKey)
      ) || null;

    const scopedDocs = (db.academicDocuments || []).filter(
      (d) =>
        (!b.academic_year || String(d.academic_year) === String(b.academic_year)) &&
        (!b.semester || String(d.semester) === String(b.semester))
    );

    const profile = buildStudentMiAnalysisProfile({
      db,
      masterStudent: ms,
      fallbackIdentity: ms
        ? undefined
        : {
            studentKey,
            studentCode: String(b.student_code || '-'),
            fullName: String(b.full_name || studentKey),
            gradeLevel: String(b.grade_level || '-'),
            roomNumber: '1',
            studentNumber: 1,
          },
      scopedDocs: scopedDocs.length > 0 ? scopedDocs : db.academicDocuments || [],
      threshold,
    });

    const result = await enrichStudentMiWithGemini(profile, apiKey);
    res.json({
      ok: true,
      mode: result.mode,
      narrativeTh: result.narrativeTh,
      weeklyMiniPlan: result.weeklyMiniPlan,
      profile,
    });
  }
);
