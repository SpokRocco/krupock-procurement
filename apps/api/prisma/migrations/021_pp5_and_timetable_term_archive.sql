-- 021_pp5_and_timetable_term_archive.sql
-- Dedicated term & academic-year archive tables for:
-- 1. academic_pp5_documents: guarantees 1 canonical Pp.5 per (academic_year, semester, grade_level, subject)
--    with full JSONB payload archived across academic years for retroactive PDF/Word/Excel downloads.
-- 2. timetable_term_snapshots: preserves each teacher's timetable per (academic_year, semester)
--    so switching to a new term/year never overwrites historical timetables.

CREATE TABLE IF NOT EXISTS public.academic_pp5_documents (
  id TEXT PRIMARY KEY,
  canonical_key TEXT NOT NULL,
  doc_type TEXT NOT NULL DEFAULT 'PP5_SUBJECT',
  academic_year TEXT NOT NULL,
  semester TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  room_number TEXT NOT NULL DEFAULT '1',
  subject_code TEXT NOT NULL DEFAULT '',
  subject_name TEXT NOT NULL,
  learning_area TEXT NOT NULL DEFAULT '',
  title_th TEXT NOT NULL,
  teacher_name TEXT NOT NULL DEFAULT '',
  total_hours INTEGER NOT NULL DEFAULT 20,
  weekly_hours INTEGER NOT NULL DEFAULT 1,
  student_count INTEGER NOT NULL DEFAULT 0,
  attendance_sessions_count INTEGER NOT NULL DEFAULT 0,
  completion_pct INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  payload_json JSONB NOT NULL,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_academic_pp5_year_sem_grade
  ON public.academic_pp5_documents (academic_year DESC, semester DESC, grade_level);

CREATE INDEX IF NOT EXISTS idx_academic_pp5_canonical_key
  ON public.academic_pp5_documents (canonical_key);

ALTER TABLE public.academic_pp5_documents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.academic_pp5_documents FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.timetable_term_snapshots (
  term_key TEXT PRIMARY KEY,
  teacher_user_id TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  semester TEXT NOT NULL,
  term_label_th TEXT NOT NULL DEFAULT '',
  slot_count INTEGER NOT NULL DEFAULT 0,
  total_hours_per_week INTEGER NOT NULL DEFAULT 0,
  unique_subject_count INTEGER NOT NULL DEFAULT 0,
  linked_pp5_count INTEGER NOT NULL DEFAULT 0,
  slots_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_timetable_snapshots_year_sem
  ON public.timetable_term_snapshots (academic_year DESC, semester DESC, teacher_user_id);

ALTER TABLE public.timetable_term_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.timetable_term_snapshots FROM anon, authenticated;

-- Atomic Postgres 17 trigger mirroring krupock_state -> academic_pp5_documents & timetable_term_snapshots
CREATE OR REPLACE FUNCTION public.fn_sync_krupock_term_archives()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_docs JSONB := COALESCE(NEW.payload_json->'academicDocuments', '[]'::jsonb);
  v_slots JSONB := COALESCE(NEW.payload_json->'teacherTimetableSlots', '[]'::jsonb);
  v_snaps JSONB := COALESCE(NEW.payload_json->'timetableTermSnapshots', '[]'::jsonb);
BEGIN
  IF jsonb_typeof(v_docs) = 'array' THEN
    DELETE FROM public.academic_pp5_documents
    WHERE id NOT IN (
      SELECT COALESCE(d->>'id', '')
      FROM jsonb_array_elements(v_docs) d
      WHERE COALESCE(d->>'id', '') <> ''
    );
    INSERT INTO public.academic_pp5_documents (
      id, canonical_key, doc_type, academic_year, semester, grade_level, room_number,
      subject_code, subject_name, learning_area, title_th, teacher_name,
      total_hours, weekly_hours, student_count, attendance_sessions_count,
      completion_pct, status, payload_json, created_at, updated_at
    )
    SELECT
      d->>'id',
      LOWER(
        COALESCE(d->>'doc_type', 'PP5_SUBJECT') || '::' ||
        TRIM(COALESCE(d->>'academic_year', '2569')) || '::' ||
        TRIM(COALESCE(d->>'semester', '1')) || '::' ||
        TRIM(COALESCE(d->>'grade_level', '')) || '::' ||
        COALESCE(
          NULLIF(regexp_replace(COALESCE(d->>'subject_code', ''), '\s+', '', 'g'), ''),
          regexp_replace(COALESCE(d->>'subject_name', ''), '\s+', '', 'g')
        )
      ),
      COALESCE(d->>'doc_type', 'PP5_SUBJECT'),
      TRIM(COALESCE(d->>'academic_year', '2569')),
      TRIM(COALESCE(d->>'semester', '1')),
      TRIM(COALESCE(d->>'grade_level', '')),
      TRIM(COALESCE(d->>'room_number', '1')),
      TRIM(COALESCE(d->>'subject_code', '')),
      TRIM(COALESCE(d->>'subject_name', '')),
      TRIM(COALESCE(d->>'learning_area', '')),
      COALESCE(d->>'title_th', ''),
      COALESCE(d->>'teacher_name', ''),
      COALESCE(NULLIF(d->>'total_hours', '')::integer, 20),
      COALESCE(NULLIF(d->'extra_config'->>'weeklyHours', '')::integer, 1),
      CASE WHEN jsonb_typeof(d->'students') = 'array' THEN jsonb_array_length(d->'students') ELSE 0 END,
      CASE WHEN jsonb_typeof(d->'attendance_sessions') = 'array' THEN jsonb_array_length(d->'attendance_sessions') ELSE 0 END,
      COALESCE(NULLIF(d->>'completion_pct', '')::integer, 0),
      COALESCE(d->>'status', 'DRAFT'),
      d,
      COALESCE(NULLIF(d->>'created_at', '')::timestamptz, NOW()),
      COALESCE(NULLIF(d->>'updated_at', '')::timestamptz, NOW())
    FROM jsonb_array_elements(v_docs) d
    WHERE COALESCE(d->>'id', '') <> ''
    ON CONFLICT (id) DO UPDATE SET
      canonical_key = EXCLUDED.canonical_key,
      doc_type = EXCLUDED.doc_type,
      academic_year = EXCLUDED.academic_year,
      semester = EXCLUDED.semester,
      grade_level = EXCLUDED.grade_level,
      room_number = EXCLUDED.room_number,
      subject_code = EXCLUDED.subject_code,
      subject_name = EXCLUDED.subject_name,
      learning_area = EXCLUDED.learning_area,
      title_th = EXCLUDED.title_th,
      teacher_name = EXCLUDED.teacher_name,
      total_hours = EXCLUDED.total_hours,
      weekly_hours = EXCLUDED.weekly_hours,
      student_count = EXCLUDED.student_count,
      attendance_sessions_count = EXCLUDED.attendance_sessions_count,
      completion_pct = EXCLUDED.completion_pct,
      status = EXCLUDED.status,
      payload_json = EXCLUDED.payload_json,
      updated_at = EXCLUDED.updated_at;
  END IF;

  IF jsonb_typeof(v_snaps) = 'array' AND jsonb_array_length(v_snaps) > 0 THEN
    INSERT INTO public.timetable_term_snapshots (
      term_key, teacher_user_id, academic_year, semester, term_label_th,
      slot_count, total_hours_per_week, unique_subject_count, linked_pp5_count,
      slots_json, saved_at, updated_at
    )
    SELECT
      sn->>'term_key',
      COALESCE(sn->>'teacher_user_id', 'usr-super-admin'),
      TRIM(COALESCE(sn->>'academic_year', '2569')),
      TRIM(COALESCE(sn->>'semester', '1')),
      COALESCE(sn->>'term_label_th', ''),
      COALESCE(NULLIF(sn->>'slot_count', '')::integer, 0),
      COALESCE(NULLIF(sn->>'total_hours_per_week', '')::integer, 0),
      COALESCE(NULLIF(sn->>'unique_subject_count', '')::integer, 0),
      COALESCE(NULLIF(sn->>'linked_pp5_count', '')::integer, 0),
      COALESCE(sn->'slots', '[]'::jsonb),
      COALESCE(NULLIF(sn->>'saved_at', '')::timestamptz, NOW()),
      COALESCE(NULLIF(sn->>'updated_at', '')::timestamptz, NOW())
    FROM jsonb_array_elements(v_snaps) sn
    WHERE COALESCE(sn->>'term_key', '') <> ''
    ON CONFLICT (term_key) DO UPDATE SET
      term_label_th = EXCLUDED.term_label_th,
      slot_count = EXCLUDED.slot_count,
      total_hours_per_week = EXCLUDED.total_hours_per_week,
      unique_subject_count = EXCLUDED.unique_subject_count,
      linked_pp5_count = EXCLUDED.linked_pp5_count,
      slots_json = EXCLUDED.slots_json,
      saved_at = EXCLUDED.saved_at,
      updated_at = EXCLUDED.updated_at;
  END IF;

  IF jsonb_typeof(v_slots) = 'array' AND jsonb_array_length(v_slots) > 0 THEN
    INSERT INTO public.timetable_term_snapshots (
      term_key, teacher_user_id, academic_year, semester, term_label_th,
      slot_count, total_hours_per_week, unique_subject_count, linked_pp5_count,
      slots_json, saved_at, updated_at
    )
    SELECT
      grp.teacher_user_id || '::' || grp.academic_year || '::' || grp.semester,
      grp.teacher_user_id,
      grp.academic_year,
      grp.semester,
      'Term ' || grp.semester || '/' || grp.academic_year,
      grp.slot_count,
      grp.total_hours_per_week,
      grp.unique_subject_count,
      grp.linked_pp5_count,
      grp.slots_json,
      NOW(),
      NOW()
    FROM (
      SELECT
        COALESCE(sl->>'teacher_user_id', 'usr-super-admin') AS teacher_user_id,
        TRIM(COALESCE(sl->>'academic_year', '2569')) AS academic_year,
        TRIM(COALESCE(sl->>'semester', '1')) AS semester,
        COUNT(*)::integer AS slot_count,
        SUM(COALESCE(NULLIF(sl->>'period_span', '')::integer, 1))::integer AS total_hours_per_week,
        COUNT(DISTINCT (
          TRIM(COALESCE(sl->>'grade_level', '')) || '::' ||
          LOWER(COALESCE(
            NULLIF(regexp_replace(COALESCE(sl->>'subject_code', ''), '\s+', '', 'g'), ''),
            regexp_replace(COALESCE(sl->>'subject_name', ''), '\s+', '', 'g')
          ))
        ))::integer AS unique_subject_count,
        COUNT(DISTINCT NULLIF(sl->>'linked_academic_doc_id', ''))::integer AS linked_pp5_count,
        jsonb_agg(sl ORDER BY COALESCE(NULLIF(sl->>'day_of_week', '')::integer, 1), COALESCE(NULLIF(sl->>'period_no', '')::integer, 1)) AS slots_json
      FROM jsonb_array_elements(v_slots) sl
      GROUP BY 1, 2, 3
    ) grp
    ON CONFLICT (term_key) DO UPDATE SET
      slot_count = EXCLUDED.slot_count,
      total_hours_per_week = EXCLUDED.total_hours_per_week,
      unique_subject_count = EXCLUDED.unique_subject_count,
      linked_pp5_count = EXCLUDED.linked_pp5_count,
      slots_json = EXCLUDED.slots_json,
      updated_at = NOW();
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE TRIGGER trg_sync_krupock_term_archives
AFTER INSERT OR UPDATE OF payload_json ON public.krupock_state
FOR EACH ROW
EXECUTE FUNCTION public.fn_sync_krupock_term_archives();

REVOKE EXECUTE ON FUNCTION public.fn_sync_krupock_term_archives() FROM PUBLIC, anon, authenticated;
