import type {
  AcademicDocumentEntity,
  PlatformDatabase,
  TeacherTimetableSlotEntity,
  TimetableColorKey,
  TimetableTermSnapshotEntity,
} from '../types/storeTypes.js';
import { computeAcademicDocCompletion, recalculateStudentAttendanceFromSessions } from '../store/pp5Defaults.js';

const THAI_DAY_SHORT: Record<number, string> = {
  1: 'จ.',
  2: 'อ.',
  3: 'พ.',
  4: 'พฤ.',
  5: 'ศ.',
};

export function normalizeSubjectCode(code?: string | null): string {
  return String(code || '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

export function normalizeSubjectName(name?: string | null): string {
  return String(name || '')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

export function isSingleBookDocType(docType?: string): boolean {
  return !docType || docType === 'PP5_SUBJECT' || docType === 'OB1_DEV';
}

export function isSameSubjectIdentity(
  a: { subject_code?: string | null; subject_name?: string | null },
  b: { subject_code?: string | null; subject_name?: string | null }
): boolean {
  const codeA = normalizeSubjectCode(a.subject_code);
  const codeB = normalizeSubjectCode(b.subject_code);
  if (codeA && codeB) {
    return codeA === codeB;
  }
  const nameA = normalizeSubjectName(a.subject_name);
  const nameB = normalizeSubjectName(b.subject_name);
  return Boolean(nameA && nameB && nameA === nameB);
}

/**
 * Canonical 1-term × 1-subject × 1-grade identity key for ปพ.5 / อบ.1
 * Guarantees that teaching a subject multiple hours/week (e.g., Math ป.5 4 hrs/week)
 * maps to ONE single ปพ.5 book per semester/academic year.
 */
export function buildPp5CanonicalKey(input: {
  doc_type?: string;
  academic_year: string;
  semester: string;
  grade_level: string;
  room_number?: string;
  subject_code?: string | null;
  subject_name?: string | null;
  includeRoom?: boolean;
}): string {
  const docType = String(input.doc_type || 'PP5_SUBJECT').trim().toUpperCase();
  const year = String(input.academic_year || '2569').trim();
  const sem = String(input.semester || '1').trim();
  const grade = String(input.grade_level || '').trim();
  const room = input.includeRoom ? `::r${String(input.room_number || '1').trim()}` : '';
  const subjectKey =
    normalizeSubjectCode(input.subject_code) || normalizeSubjectName(input.subject_name);
  return `${docType}::${year}::${sem}::${grade}${room}::${subjectKey}`;
}

export function findExistingCanonicalPp5(
  db: PlatformDatabase,
  params: {
    academic_year: string;
    semester: string;
    grade_level: string;
    room_number?: string;
    subject_code?: string | null;
    subject_name?: string | null;
    doc_type?: string;
  }
): AcademicDocumentEntity | null {
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
  const year = String(params.academic_year || '2569').trim();
  const sem = String(params.semester || '1').trim();
  const grade = String(params.grade_level || '').trim();
  const room = String(params.room_number || '1').trim() || '1';
  const targetDocType = params.doc_type || (grade.startsWith('อ.') ? 'OB1_DEV' : 'PP5_SUBJECT');

  const docs = db.academicDocuments || [];
  const matches = docs.filter((d) => {
    if (d.doc_type !== targetDocType) return false;
    if (String(d.academic_year || '').trim() !== year) return false;
    if (String(d.semester || '').trim() !== sem) return false;
    if (String(d.grade_level || '').trim() !== grade) return false;
    if (showRoom && String(d.room_number || '1').trim() !== room) return false;
    return isSameSubjectIdentity(d, params);
  });

  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  return pickRichestPp5Doc(matches);
}

function scoreDocRichness(doc: AcademicDocumentEntity): number {
  const attSessions = (doc.attendance_sessions || []).length;
  const scoredStudents = (doc.students || []).filter(
    (s) =>
      Number(s.formativeScore || 0) > 0 ||
      Number(s.midtermScore || 0) > 0 ||
      Number(s.finalScore || 0) > 0 ||
      Object.values(s.indicatorScores || {}).some((v) => Number(v) > 0)
  ).length;
  return (
    scoredStudents * 1000 +
    attSessions * 200 +
    Number(doc.completion_pct || 0) * 10 +
    (doc.students || []).length +
    (doc.share_enabled ? 50 : 0)
  );
}

function pickRichestPp5Doc(docs: AcademicDocumentEntity[]): AcademicDocumentEntity {
  return [...docs].sort((a, b) => {
    const diff = scoreDocRichness(b) - scoreDocRichness(a);
    if (diff !== 0) return diff;
    return (a.created_at || '').localeCompare(b.created_at || '');
  })[0];
}

function mergeDonorIntoSurvivor(
  survivor: AcademicDocumentEntity,
  donor: AcademicDocumentEntity
): void {
  // 1. Merge any missing students from donor
  const stuMap = new Map(
    (survivor.students || []).map((s) => [
      s.studentCode?.trim() || s.fullName.replace(/\s+/g, ''),
      s,
    ])
  );
  for (const ds of donor.students || []) {
    const key = ds.studentCode?.trim() || ds.fullName.replace(/\s+/g, '');
    const existing = stuMap.get(key);
    if (!existing) {
      survivor.students.push({
        ...ds,
        no: survivor.students.length + 1,
        indicatorScores: { ...(ds.indicatorScores || {}) },
        traitsScores: [...(ds.traitsScores || [3, 3, 3, 3, 3, 3, 3, 3])],
      });
      stuMap.set(key, survivor.students[survivor.students.length - 1]);
    } else {
      // Preserve non-zero scores from donor if survivor still has 0
      if (!existing.formativeScore && ds.formativeScore) existing.formativeScore = ds.formativeScore;
      if (!existing.midtermScore && ds.midtermScore) existing.midtermScore = ds.midtermScore;
      if (!existing.finalScore && ds.finalScore) existing.finalScore = ds.finalScore;
      for (const [k, v] of Object.entries(ds.indicatorScores || {})) {
        if (!existing.indicatorScores[k] && v) existing.indicatorScores[k] = v;
      }
      if (!existing.note && ds.note) existing.note = ds.note;
    }
  }

  // 2. Merge any attendance sessions on dates not present in survivor
  const existingDates = new Set((survivor.attendance_sessions || []).map((a) => a.date));
  let mergedSessions = false;
  for (const sess of donor.attendance_sessions || []) {
    if (!existingDates.has(sess.date)) {
      survivor.attendance_sessions.push({
        date: sess.date,
        hours: sess.hours,
        marks: { ...(sess.marks || {}) },
      });
      existingDates.add(sess.date);
      mergedSessions = true;
    }
  }
  if (mergedSessions) {
    survivor.attendance_sessions.sort((a, b) => a.date.localeCompare(b.date));
    recalculateStudentAttendanceFromSessions(survivor);
  }

  // 3. Preserve active share token if survivor doesn't have one
  if (!survivor.share_token && donor.share_token) {
    survivor.share_token = donor.share_token;
    survivor.share_enabled = donor.share_enabled;
    survivor.share_views = (survivor.share_views || 0) + (donor.share_views || 0);
  }

  survivor.completion_pct = computeAcademicDocCompletion(survivor).pct;
}

/**
 * Re-links ALL timetable slots in the same (academic_year, semester, grade_level, subject)
 * to the single canonical ปพ.5 doc and records accurate weekly hours & schedule labels.
 */
export function syncTimetableLinksAndHoursForDoc(
  db: PlatformDatabase,
  doc: AcademicDocumentEntity
): { weeklyHours: number; linkedSlotCount: number; scheduleLabels: string[]; scheduleDays: number[] } {
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
  const matchingSlots = (db.teacherTimetableSlots || [])
    .filter((sl) => {
      if (sl.linked_academic_doc_id === doc.id) {
        // Ensure it still matches term/grade/subject
        return (
          String(sl.academic_year || '').trim() === String(doc.academic_year || '').trim() &&
          String(sl.semester || '').trim() === String(doc.semester || '').trim() &&
          String(sl.grade_level || '').trim() === String(doc.grade_level || '').trim() &&
          isSameSubjectIdentity(sl, doc)
        );
      }
      if (String(sl.academic_year || '').trim() !== String(doc.academic_year || '').trim()) return false;
      if (String(sl.semester || '').trim() !== String(doc.semester || '').trim()) return false;
      if (String(sl.grade_level || '').trim() !== String(doc.grade_level || '').trim()) return false;
      if (showRoom && String(sl.room_number || '1').trim() !== String(doc.room_number || '1').trim()) {
        return false;
      }
      return isSameSubjectIdentity(sl, doc);
    })
    .sort((a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no);

  for (const sl of matchingSlots) {
    sl.linked_academic_doc_id = doc.id;
  }

  const weeklyHours = matchingSlots.reduce((sum, s) => sum + (s.period_span === 2 ? 2 : 1), 0);
  const scheduleDays = Array.from(new Set(matchingSlots.map((s) => s.day_of_week))).sort(
    (a, b) => a - b
  );
  const scheduleLabels = matchingSlots.map((s) => {
    const dayTh = THAI_DAY_SHORT[s.day_of_week] || `ว.${s.day_of_week}`;
    const spanText = s.period_span === 2 ? `${s.period_no}-${s.period_no + 1}` : `${s.period_no}`;
    return `${dayTh} คาบ ${spanText}`;
  });

  const canonicalKey = buildPp5CanonicalKey({
    doc_type: doc.doc_type,
    academic_year: doc.academic_year,
    semester: doc.semester,
    grade_level: doc.grade_level,
    room_number: doc.room_number,
    subject_code: doc.subject_code,
    subject_name: doc.subject_name,
    includeRoom: showRoom,
  });

  doc.extra_config = {
    ...(doc.extra_config || {}),
    canonicalKey,
    weeklyHours: weeklyHours > 0 ? weeklyHours : Number(doc.extra_config?.weeklyHours || 0) || undefined,
    linkedSlotCount: matchingSlots.length,
    weeklyScheduleDays: scheduleDays,
    weeklyScheduleLabels: scheduleLabels,
  };

  return {
    weeklyHours,
    linkedSlotCount: matchingSlots.length,
    scheduleLabels,
    scheduleDays,
  };
}

/**
 * Safely deduplicates any duplicate ปพ.5 / อบ.1 documents that share the same
 * (academic_year, semester, grade_level, subject_code/subject_name) into ONE canonical book
 * and re-links all matching timetable slots. Non-destructive: merges scores & attendance first.
 */
export function deduplicatePp5DocumentsInPlace(db: PlatformDatabase): {
  mergedGroupsCount: number;
  removedDocIds: string[];
  relinkedSlotCount: number;
  mergedSummaries: string[];
} {
  const docs = db.academicDocuments || [];
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);

  const groups = new Map<string, AcademicDocumentEntity[]>();
  const nonDedupDocs: AcademicDocumentEntity[] = [];

  for (const doc of docs) {
    if (!isSingleBookDocType(doc.doc_type)) {
      nonDedupDocs.push(doc);
      continue;
    }
    const key = buildPp5CanonicalKey({
      doc_type: doc.doc_type,
      academic_year: doc.academic_year,
      semester: doc.semester,
      grade_level: doc.grade_level,
      room_number: doc.room_number,
      subject_code: doc.subject_code,
      subject_name: doc.subject_name,
      includeRoom: showRoom,
    });
    // Also merge if same (doc_type, year, sem, grade) and same normalized subject_name when one lacks code
    let matchedGroupKey = key;
    if (!groups.has(key)) {
      for (const [existingKey, existingList] of groups.entries()) {
        const sample = existingList[0];
        if (
          sample.doc_type === doc.doc_type &&
          String(sample.academic_year || '').trim() === String(doc.academic_year || '').trim() &&
          String(sample.semester || '').trim() === String(doc.semester || '').trim() &&
          String(sample.grade_level || '').trim() === String(doc.grade_level || '').trim() &&
          (!showRoom || String(sample.room_number || '1').trim() === String(doc.room_number || '1').trim()) &&
          isSameSubjectIdentity(sample, doc)
        ) {
          matchedGroupKey = existingKey;
          break;
        }
      }
    }
    const arr = groups.get(matchedGroupKey) || [];
    arr.push(doc);
    groups.set(matchedGroupKey, arr);
  }

  const survivors: AcademicDocumentEntity[] = [];
  const removedIdToSurvivorId = new Map<string, string>();
  const mergedSummaries: string[] = [];
  let mergedGroupsCount = 0;

  for (const groupDocs of groups.values()) {
    if (groupDocs.length === 1) {
      survivors.push(groupDocs[0]);
      continue;
    }
    mergedGroupsCount += 1;
    const survivor = pickRichestPp5Doc(groupDocs);
    const donors = groupDocs.filter((d) => d.id !== survivor.id);
    for (const donor of donors) {
      mergeDonorIntoSurvivor(survivor, donor);
      removedIdToSurvivorId.set(donor.id, survivor.id);
    }
    survivor.updated_at = new Date().toISOString();
    survivors.push(survivor);
    mergedSummaries.push(
      `รวมเล่มซ้ำ ${survivor.subject_code ? `${survivor.subject_code} ` : ''}${survivor.subject_name} (${survivor.grade_level} ภาค ${survivor.semester}/${survivor.academic_year}): ${groupDocs.length} เล่ม → 1 เล่ม`
    );
  }

  let relinkedSlotCount = 0;
  if (removedIdToSurvivorId.size > 0) {
    db.academicDocuments = [...survivors, ...nonDedupDocs];
    for (const slot of db.teacherTimetableSlots || []) {
      if (slot.linked_academic_doc_id && removedIdToSurvivorId.has(slot.linked_academic_doc_id)) {
        slot.linked_academic_doc_id = removedIdToSurvivorId.get(slot.linked_academic_doc_id)!;
        relinkedSlotCount += 1;
      }
    }
  }

  // Always sync weekly hours & links across all surviving PP5/OB1 docs
  for (const doc of survivors) {
    const prevSlots = (db.teacherTimetableSlots || []).filter(
      (s) => s.linked_academic_doc_id === doc.id
    ).length;
    const synced = syncTimetableLinksAndHoursForDoc(db, doc);
    if (synced.linkedSlotCount > prevSlots) {
      relinkedSlotCount += synced.linkedSlotCount - prevSlots;
    }
  }

  return {
    mergedGroupsCount,
    removedDocIds: Array.from(removedIdToSurvivorId.keys()),
    relinkedSlotCount,
    mergedSummaries,
  };
}

export interface TimetableSubjectSummaryDto {
  canonical_key: string;
  subject_code: string;
  subject_name: string;
  grade_level: string;
  room_number: string;
  learning_area: string;
  color_key: TimetableColorKey;
  slot_count: number;
  hours_per_week: number;
  schedule_labels: string[];
  slot_ids: string[];
  linked_academic_doc_id: string | null;
  linked_doc_title: string | null;
  student_count: number;
  attendance_sessions_count: number;
  completion_pct: number;
}

export function buildTimetableSubjectSummaries(
  db: PlatformDatabase,
  slots: TeacherTimetableSlotEntity[]
): TimetableSubjectSummaryDto[] {
  const showRoom = Boolean(db.siteSettings?.show_room_number ?? false);
  const map = new Map<string, TeacherTimetableSlotEntity[]>();

  for (const sl of slots) {
    const key = buildPp5CanonicalKey({
      doc_type: sl.grade_level.startsWith('อ.') ? 'OB1_DEV' : 'PP5_SUBJECT',
      academic_year: sl.academic_year,
      semester: sl.semester,
      grade_level: sl.grade_level,
      room_number: sl.room_number,
      subject_code: sl.subject_code,
      subject_name: sl.subject_name,
      includeRoom: showRoom,
    });
    const list = map.get(key) || [];
    list.push(sl);
    map.set(key, list);
  }

  const out: TimetableSubjectSummaryDto[] = [];
  for (const [key, group] of map.entries()) {
    const ordered = [...group].sort(
      (a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no
    );
    const first = ordered[0];
    const hoursPerWeek = ordered.reduce((sum, s) => sum + (s.period_span === 2 ? 2 : 1), 0);
    const scheduleLabels = ordered.map((s) => {
      const dayTh = THAI_DAY_SHORT[s.day_of_week] || `ว.${s.day_of_week}`;
      const spanText = s.period_span === 2 ? `${s.period_no}-${s.period_no + 1}` : `${s.period_no}`;
      return `${dayTh} คาบ ${spanText}`;
    });

    // Resolve single canonical ปพ.5 doc
    const linkedDocId = ordered.find((s) => s.linked_academic_doc_id)?.linked_academic_doc_id || null;
    const doc =
      (linkedDocId && (db.academicDocuments || []).find((d) => d.id === linkedDocId)) ||
      findExistingCanonicalPp5(db, {
        academic_year: first.academic_year,
        semester: first.semester,
        grade_level: first.grade_level,
        room_number: first.room_number,
        subject_code: first.subject_code,
        subject_name: first.subject_name,
      });

    const rosterCount = (db.schoolMasterStudents || []).filter(
      (s) =>
        s.status === 'ACTIVE' &&
        s.grade_level === first.grade_level &&
        (!showRoom || s.room_number === first.room_number)
    ).length;

    out.push({
      canonical_key: key,
      subject_code: first.subject_code,
      subject_name: first.subject_name,
      grade_level: first.grade_level,
      room_number: first.room_number,
      learning_area: first.learning_area,
      color_key: first.color_key,
      slot_count: ordered.length,
      hours_per_week: hoursPerWeek,
      schedule_labels: scheduleLabels,
      slot_ids: ordered.map((s) => s.id),
      linked_academic_doc_id: doc?.id || null,
      linked_doc_title: doc?.title_th || null,
      student_count: doc ? doc.students.length : rosterCount,
      attendance_sessions_count: doc ? doc.attendance_sessions.length : 0,
      completion_pct: doc ? doc.completion_pct : 0,
    });
  }

  return out.sort(
    (a, b) =>
      b.hours_per_week - a.hours_per_week ||
      a.grade_level.localeCompare(b.grade_level) ||
      a.subject_name.localeCompare(b.subject_name)
  );
}

/**
 * Persists/updates a term-level timetable snapshot for (teacher_user_id, academic_year, semester)
 * inside db.timetableTermSnapshots (mirrored atomically to Supabase public.timetable_term_snapshots).
 */
export function upsertTimetableTermSnapshot(
  db: PlatformDatabase,
  teacherUserId: string,
  academicYear: string,
  semester: string,
  termLabelTh?: string
): TimetableTermSnapshotEntity {
  const year = String(academicYear || '2569').trim();
  const sem = String(semester || '1').trim();
  const termKey = `${teacherUserId}::${year}::${sem}`;
  const nowIso = new Date().toISOString();

  const slots = (db.teacherTimetableSlots || [])
    .filter(
      (s) =>
        s.teacher_user_id === teacherUserId &&
        String(s.academic_year || '').trim() === year &&
        String(s.semester || '').trim() === sem
    )
    .sort((a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no);

  const summaries = buildTimetableSubjectSummaries(db, slots);
  const totalHoursPerWeek = slots.reduce((sum, s) => sum + (s.period_span === 2 ? 2 : 1), 0);
  const linkedPp5Ids = new Set(
    summaries.map((s) => s.linked_academic_doc_id).filter((id): id is string => Boolean(id))
  );

  const list = db.timetableTermSnapshots || [];
  const existingIdx = list.findIndex((x) => x.term_key === termKey);
  const snapshot: TimetableTermSnapshotEntity = {
    term_key: termKey,
    teacher_user_id: teacherUserId,
    academic_year: year,
    semester: sem,
    term_label_th:
      termLabelTh?.trim() ||
      (existingIdx >= 0 ? list[existingIdx].term_label_th : '') ||
      `ภาคเรียนที่ ${sem} ปีการศึกษา ${year}`,
    slot_count: slots.length,
    total_hours_per_week: totalHoursPerWeek,
    unique_subject_count: summaries.length,
    linked_pp5_count: linkedPp5Ids.size,
    slots: slots.map((s) => ({ ...s })),
    saved_at: nowIso,
    updated_at: nowIso,
  };

  if (existingIdx >= 0) {
    list[existingIdx] = snapshot;
  } else {
    list.unshift(snapshot);
  }
  db.timetableTermSnapshots = list;
  return snapshot;
}

export function ensureTimetableTermSnapshotsSync(db: PlatformDatabase): void {
  db.timetableTermSnapshots = db.timetableTermSnapshots || [];
  const seenKeys = new Set(db.timetableTermSnapshots.map((s) => s.term_key));
  const groups = new Set<string>();
  for (const sl of db.teacherTimetableSlots || []) {
    const k = `${sl.teacher_user_id}::${String(sl.academic_year || '2569').trim()}::${String(sl.semester || '1').trim()}`;
    groups.add(k);
  }
  for (const key of groups) {
    if (!seenKeys.has(key)) {
      const [teacherId, year, sem] = key.split('::');
      upsertTimetableTermSnapshot(db, teacherId, year, sem);
    }
  }
}
