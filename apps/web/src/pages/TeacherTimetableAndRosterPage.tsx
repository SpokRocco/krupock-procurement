import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AttendancePenCode } from '@obec/shared';
import {
  Archive,
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Database,
  Edit3,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Library,
  ListOrdered,
  Plus,
  Printer,
  Save,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  AcademicDocumentDto,
  AcademicSchoolConfigDto,
  apiRequest,
  SchoolCurriculumSubjectDto,
  SchoolMasterStudentDto,
  TeacherTimetableSlotDto,
  TimetableColorKey,
  TimetableSubjectSummaryDto,
  TimetableTermOverviewDto,
} from '../lib/apiClient';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { DailyRetroactiveAttendanceModal } from '../components/classroom/DailyRetroactiveAttendanceModal';
import { WeeklyPenAttendanceModal } from '../components/classroom/WeeklyPenAttendanceModal';
import {
  downloadAuthenticatedAcademicFile,
  Pp5PrintSpoolModal,
} from '../components/classroom/Pp5PrintSpoolModal';
import { TimetableA4ExportModal } from '../components/classroom/TimetableA4ExportModal';
import {
  StudentIdQuickViewModal,
  type StudentQuickViewProfile,
} from '../components/classroom/StudentIdQuickViewModal';
import {
  TermYearGatekeeperModal,
  type TermOptionSummary,
} from '../components/classroom/TermYearGatekeeperModal';

interface TeacherTimetableAndRosterPageProps {
  onNavigate: (route: string) => void;
  initialTab?: 'timetable' | 'roster' | 'curriculum' | 'backoffice';
}

const DAYS: Array<{ id: 1 | 2 | 3 | 4 | 5; short: string; full: string; badgeCls: string }> = [
  { id: 1, short: 'จันทร์', full: 'วันจันทร์', badgeCls: 'bg-amber-400 text-slate-950' },
  { id: 2, short: 'อังคาร', full: 'วันอังคาร', badgeCls: 'bg-pink-500 text-white' },
  { id: 3, short: 'พุธ', full: 'วันพุธ', badgeCls: 'bg-emerald-500 text-white' },
  { id: 4, short: 'พฤหัสบดี', full: 'วันพฤหัสบดี', badgeCls: 'bg-orange-500 text-white' },
  { id: 5, short: 'ศุกร์', full: 'วันศุกร์', badgeCls: 'bg-sky-500 text-white' },
];

const PERIODS: Array<{
  no: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  label: string;
  time: string;
}> = [
  { no: 1, label: 'คาบที่ 1', time: '08:30–09:30' },
  { no: 2, label: 'คาบที่ 2', time: '09:30–10:30' },
  { no: 3, label: 'คาบที่ 3', time: '10:30–11:30' },
  { no: 4, label: 'คาบที่ 4', time: '12:30–13:30' },
  { no: 5, label: 'คาบที่ 5', time: '13:30–14:30' },
  { no: 6, label: 'คาบที่ 6', time: '14:30–15:30' },
  { no: 7, label: 'คาบที่ 7', time: '15:30–16:15' },
];

const GRADE_OPTIONS = [
  'อ.3',
  'ป.1',
  'ป.2',
  'ป.3',
  'ป.4',
  'ป.5',
  'ป.6',
  'ม.1',
  'ม.2',
  'ม.3',
];

const LEARNING_AREAS = [
  'วิทยาศาสตร์และเทคโนโลยี',
  'ภาษาไทย',
  'คณิตศาสตร์',
  'สังคมศึกษา ศาสนา และวัฒนธรรม',
  'ภาษาต่างประเทศ',
  'ศิลปะ',
  'สุขศึกษาและพลศึกษา',
  'การงานอาชีพ',
  'กิจกรรมพัฒนาผู้เรียน',
  'ปฐมวัย',
];

const COLOR_THEMES: Record<
  TimetableColorKey,
  { label: string; cardCls: string; chipCls: string; hex: string }
> = {
  emerald: {
    label: 'เขียว (วิทย์/คอม)',
    cardCls:
      'bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-emerald-400 shadow-emerald-500/20',
    chipCls: 'bg-emerald-500',
    hex: '#10b981',
  },
  sky: {
    label: 'ฟ้า (คณิตศาสตร์)',
    cardCls:
      'bg-gradient-to-br from-sky-500 to-blue-600 text-white border-sky-400 shadow-sky-500/20',
    chipCls: 'bg-sky-500',
    hex: '#0ea5e9',
  },
  rose: {
    label: 'ชมพู-แดง (ภาษาไทย)',
    cardCls:
      'bg-gradient-to-br from-rose-500 to-pink-600 text-white border-rose-400 shadow-rose-500/20',
    chipCls: 'bg-rose-500',
    hex: '#f43f5e',
  },
  amber: {
    label: 'เหลือง-ทอง (สังคมฯ)',
    cardCls:
      'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 border-amber-300 shadow-amber-500/20',
    chipCls: 'bg-amber-400',
    hex: '#f59e0b',
  },
  violet: {
    label: 'ม่วง (ภาษาอังกฤษ/AI)',
    cardCls:
      'bg-gradient-to-br from-violet-500 to-purple-600 text-white border-violet-400 shadow-violet-500/20',
    chipCls: 'bg-violet-500',
    hex: '#8b5cf6',
  },
  orange: {
    label: 'ส้ม (ศิลปะ/พลศึกษา)',
    cardCls:
      'bg-gradient-to-br from-[#FF5200] to-amber-500 text-white border-orange-400 shadow-orange-500/20',
    chipCls: 'bg-orange-500',
    hex: '#ff5200',
  },
  teal: {
    label: 'เขียวน้ำทะเล (การงานฯ)',
    cardCls:
      'bg-gradient-to-br from-teal-500 to-cyan-600 text-white border-teal-400 shadow-teal-500/20',
    chipCls: 'bg-teal-500',
    hex: '#14b8a6',
  },
  indigo: {
    label: 'น้ำเงินคราม (กิจกรรมฯ)',
    cardCls:
      'bg-gradient-to-br from-indigo-500 to-blue-700 text-white border-indigo-400 shadow-indigo-500/20',
    chipCls: 'bg-indigo-600',
    hex: '#4f46e5',
  },
};

export const TeacherTimetableAndRosterPage: React.FC<TeacherTimetableAndRosterPageProps> = ({
  onNavigate,
  initialTab = 'timetable',
}) => {
  const qc = useQueryClient();
  const { user, effectiveRole, refreshMe } = useAuth();
  const { formatGrade } = useSiteSettings();

  const [activeTab, setActiveTab] = useState<'timetable' | 'roster' | 'curriculum' | 'backoffice'>(
    initialTab
  );
  const [toast, setToast] = useState('');
  const [quickViewStudent, setQuickViewStudent] = useState<StudentQuickViewProfile | null>(null);

  // Curriculum Subject DB states
  const [curGradeFilter, setCurGradeFilter] = useState<string>('ป.1');
  const [curSearch, setCurSearch] = useState('');
  const [slotPickerSearch, setSlotPickerSearch] = useState('');
  const [slotPickerGrade, setSlotPickerGrade] = useState<string>('ALL');
  const [curModal, setCurModal] = useState<{
    open: boolean;
    editingId?: string;
    grade_level: string;
    subject_code: string;
    subject_name: string;
    learning_area: string;
    subject_kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
    hours_per_semester: number;
    hours_per_year: number;
    credits: number;
    color_key: TimetableColorKey;
  }>({
    open: false,
    grade_level: 'ป.1',
    subject_code: '',
    subject_name: '',
    learning_area: 'ภาษาไทย',
    subject_kind: 'CORE',
    hours_per_semester: 40,
    hours_per_year: 80,
    credits: 1.0,
    color_key: 'emerald',
  });

  // Timetable modals & term archive selector (defaults immediately to active current term — no blocking popup!)
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [customYears, setCustomYears] = useState<string[]>([]);
  const [termGateOpen, setTermGateOpen] = useState<boolean>(false);
  const [hasPickedTermOnce, setHasPickedTermOnce] = useState<boolean>(true);
  const [cloneTermModal, setCloneTermModal] = useState<{
    open: boolean;
    targetYear: string;
    targetSemester: string;
    autoCreatePp5: boolean;
  }>({
    open: false,
    targetYear: '2569',
    targetSemester: '2',
    autoCreatePp5: true,
  });
  const [timetableExportOpen, setTimetableExportOpen] = useState(false);
  const [editingTermHeader, setEditingTermHeader] = useState(false);
  const [termHeaderDraft, setTermHeaderDraft] = useState({
    semester: '1',
    academic_year: '2569',
    timetable_term_label: '',
  });
  const [slotFormModal, setSlotFormModal] = useState<{
    open: boolean;
    editingId?: string;
    day_of_week: 1 | 2 | 3 | 4 | 5;
    period_no: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    period_span: 1 | 2;
    subject_code: string;
    subject_name: string;
    learning_area: string;
    grade_level: string;
    room_number: string;
    classroom_location: string;
    color_key: TimetableColorKey;
    autoCreatePp5: boolean;
  }>({
    open: false,
    day_of_week: 1,
    period_no: 1,
    period_span: 1,
    subject_code: '',
    subject_name: '',
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    grade_level: 'ม.1',
    room_number: '1',
    classroom_location: 'ห้องคอมพิวเตอร์',
    color_key: 'emerald',
    autoCreatePp5: true,
  });

  const [selectedSlotPopup, setSelectedSlotPopup] = useState<TeacherTimetableSlotDto | null>(null);

  // Active linked ปพ.5 doc for Daily/Retroactive Attendance, Weekly Pen, or Print/Share
  const [activeAttendanceDoc, setActiveAttendanceDoc] = useState<AcademicDocumentDto | null>(null);
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [printModal, setPrintModal] = useState<{
    open: boolean;
    docId: string;
    title: string;
    openShare?: boolean;
  }>({ open: false, docId: '', title: '', openShare: false });

  // Master Student Roster states
  const [rosterGradeFilter, setRosterGradeFilter] = useState<string>('ALL');
  const [rosterSearch, setRosterSearch] = useState('');
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkGrade, setBulkGrade] = useState('ม.1');
  const [bulkRoom, setBulkRoom] = useState('1');
  const [bulkMode, setBulkMode] = useState<'append' | 'replace_class'>('append');
  const [bulkRawText, setBulkRawText] = useState('');

  const [studentModal, setStudentModal] = useState<{
    open: boolean;
    editingId?: string;
    student_code: string;
    prefix: string;
    first_name: string;
    last_name: string;
    grade_level: string;
    room_number: string;
    student_number: number;
    guardian_name: string;
    guardian_phone: string;
  }>({
    open: false,
    student_code: '',
    prefix: 'เด็กชาย',
    first_name: '',
    last_name: '',
    grade_level: 'ม.1',
    room_number: '1',
    student_number: 1,
    guardian_name: '',
    guardian_phone: '',
  });

  // Back-Office Config form state
  const [cfgForm, setCfgForm] = useState<AcademicSchoolConfigDto | null>(null);
  const [myProfileForm, setMyProfileForm] = useState({
    fullName: '',
    position: '',
    academicStanding: '',
    email: '',
  });
  const [applyOfficialsToDocs, setApplyOfficialsToDocs] = useState(true);
  const [inviteCopied, setInviteCopied] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  // =========================================================================
  // QUERIES
  // =========================================================================
  const timetableQuery = useQuery({
    queryKey: ['teacher-timetable', user?.id, selectedYear, selectedSemester],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (selectedYear) qs.set('academic_year', selectedYear);
      if (selectedSemester) qs.set('semester', selectedSemester);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return apiRequest<{
        ok: boolean;
        activeTerm: { academic_year: string; semester: string };
        availableTerms: TimetableTermOverviewDto[];
        currentSnapshot: {
          term_key: string;
          term_label_th: string;
          slot_count: number;
          total_hours_per_week: number;
          unique_subject_count: number;
          linked_pp5_count: number;
          saved_at: string;
        } | null;
        subjectSummaries: TimetableSubjectSummaryDto[];
        items: TeacherTimetableSlotDto[];
        teachers: Array<{ id: string; fullName: string; position: string; role: string }>;
      }>(`/school-academic/timetable${suffix}`);
    },
  });

  const rosterQuery = useQuery({
    queryKey: ['master-students', rosterGradeFilter, rosterSearch],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (rosterGradeFilter !== 'ALL') qs.set('grade_level', rosterGradeFilter);
      if (rosterSearch.trim()) qs.set('q', rosterSearch.trim());
      return apiRequest<{
        ok: boolean;
        totalCount: number;
        gradeSummary: Array<{ grade_level: string; room_number: string; count: number }>;
        items: SchoolMasterStudentDto[];
      }>(`/school-academic/students?${qs.toString()}`);
    },
  });

  const configQuery = useQuery({
    queryKey: ['academic-school-config'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        config: AcademicSchoolConfigDto;
        myProfile: {
          id: string;
          username: string;
          fullName: string;
          email: string;
          position: string;
          academicStanding: string;
          role: string;
        };
        teachers: Array<{
          id: string;
          username: string;
          fullName: string;
          position: string;
          academicStanding: string;
          role: string;
          slotCount: number;
          docCount: number;
        }>;
      }>('/school-academic/config'),
  });

  const curriculumQuery = useQuery({
    queryKey: ['school-curriculum-subjects'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        totalCount: number;
        gradeCounts: Record<string, number>;
        items: SchoolCurriculumSubjectDto[];
      }>('/school-academic/curriculum'),
  });

  const allCurriculumSubjects = curriculumQuery.data?.items || [];
  const filteredCurriculumSubjects = useMemo(() => {
    const q = curSearch.trim().toLowerCase();
    return allCurriculumSubjects.filter((s) => {
      if (curGradeFilter !== 'ALL' && s.grade_level !== curGradeFilter) return false;
      if (
        q &&
        !s.subject_code.toLowerCase().includes(q) &&
        !s.subject_name.toLowerCase().includes(q) &&
        !s.learning_area.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allCurriculumSubjects, curGradeFilter, curSearch]);

  const searchableSlotCurriculum = useMemo(() => {
    const q = slotPickerSearch.trim().toLowerCase();
    return allCurriculumSubjects.filter((s) => {
      if (slotPickerGrade !== 'ALL' && s.grade_level !== slotPickerGrade) return false;
      if (
        q &&
        !s.subject_name.toLowerCase().includes(q) &&
        !s.subject_code.toLowerCase().includes(q) &&
        !s.grade_level.toLowerCase().includes(q) &&
        !s.learning_area.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allCurriculumSubjects, slotPickerSearch, slotPickerGrade]);

  const saveCurSubjectMutation = useMutation({
    mutationFn: () => {
      const payload = {
        grade_level: curModal.grade_level,
        subject_code: curModal.subject_code,
        subject_name: curModal.subject_name,
        learning_area: curModal.learning_area,
        subject_kind: curModal.subject_kind,
        hours_per_semester: Number(curModal.hours_per_semester) || 40,
        hours_per_year: Number(curModal.hours_per_year) || 80,
        credits: Number(curModal.credits) || 1,
        color_key: curModal.color_key,
      };
      if (curModal.editingId) {
        return apiRequest(`/school-academic/curriculum/${curModal.editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest('/school-academic/curriculum', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      setCurModal((p) => ({ ...p, open: false }));
      await qc.invalidateQueries({ queryKey: ['school-curriculum-subjects'] });
      showToast('บันทึกรายวิชาลงฐานข้อมูลโครงสร้างหลักสูตรเรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกรายวิชาไม่สำเร็จ'),
  });

  const deleteCurSubjectMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/school-academic/curriculum/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['school-curriculum-subjects'] });
      showToast('ลบรายวิชาออกจากโครงสร้างหลักสูตรแล้ว');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ลบรายวิชาไม่สำเร็จ'),
  });

  useEffect(() => {
    if (configQuery.data?.config) {
      setCfgForm(configQuery.data.config);
      setTermHeaderDraft({
        semester: configQuery.data.config.semester || '1',
        academic_year: configQuery.data.config.academic_year || '2569',
        timetable_term_label: configQuery.data.config.timetable_term_label || '',
      });
      setSelectedYear((prev) => prev || configQuery.data!.config.academic_year || '2569');
      setSelectedSemester((prev) => prev || configQuery.data!.config.semester || '1');
    }
    if (configQuery.data?.myProfile) {
      setMyProfileForm({
        fullName: configQuery.data.myProfile.fullName || '',
        position: configQuery.data.myProfile.position || '',
        academicStanding: configQuery.data.myProfile.academicStanding || '',
        email: configQuery.data.myProfile.email || '',
      });
    }
  }, [configQuery.data]);

  // =========================================================================
  // MUTATIONS
  // =========================================================================
  const saveTermHeaderMutation = useMutation({
    mutationFn: () =>
      apiRequest('/school-academic/config', {
        method: 'PUT',
        body: JSON.stringify({
          config: {
            semester: termHeaderDraft.semester.trim() || '1',
            academic_year: termHeaderDraft.academic_year.trim() || '2569',
            timetable_term_label: termHeaderDraft.timetable_term_label.trim(),
          },
        }),
      }),
    onSuccess: async () => {
      setEditingTermHeader(false);
      await qc.invalidateQueries({ queryKey: ['academic-school-config'] });
      showToast('อัปเดตข้อความภาคเรียน/ปีการศึกษาบนหัวตารางสอนเรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกภาคเรียนไม่สำเร็จ'),
  });

  const effectiveYear =
    selectedYear || timetableQuery.data?.activeTerm?.academic_year || cfgForm?.academic_year || '2569';
  const effectiveSemester =
    selectedSemester || timetableQuery.data?.activeTerm?.semester || cfgForm?.semester || '1';

  const saveSlotMutation = useMutation({
    mutationFn: () => {
      const canSpan2 = slotFormModal.period_no !== 3 && slotFormModal.period_no !== 7;
      const payload = {
        academic_year: effectiveYear,
        semester: effectiveSemester,
        day_of_week: slotFormModal.day_of_week,
        period_no: slotFormModal.period_no,
        period_span: slotFormModal.period_span === 2 && canSpan2 ? 2 : 1,
        subject_code: slotFormModal.subject_code,
        subject_name: slotFormModal.subject_name,
        learning_area: slotFormModal.learning_area,
        grade_level: slotFormModal.grade_level,
        room_number: slotFormModal.room_number.trim() || '1',
        classroom_location: slotFormModal.classroom_location,
        color_key: slotFormModal.color_key,
        autoCreatePp5: slotFormModal.autoCreatePp5,
      };
      if (slotFormModal.editingId) {
        return apiRequest<{
          ok: boolean;
          pp5Action?: 'REUSED_EXISTING' | 'CREATED_NEW' | 'NONE';
          subjectWeeklyHours?: number;
        }>(`/school-academic/timetable/${slotFormModal.editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest<{
        ok: boolean;
        pp5Action?: 'REUSED_EXISTING' | 'CREATED_NEW' | 'NONE';
        subjectWeeklyHours?: number;
        subjectSlotCount?: number;
      }>('/school-academic/timetable', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async (res) => {
      setSlotFormModal((prev) => ({ ...prev, open: false }));
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-archive'] });
      if (res?.pp5Action === 'REUSED_EXISTING') {
        showToast(
          `บันทึกคาบสอนเรียบร้อย · เชื่อมเข้าเล่ม ปพ.5 เดิมของวิชานี้อัตโนมัติ (ไม่สร้างซ้ำ · รวมสอน ${res.subjectWeeklyHours ?? 1} ชม./สัปดาห์)`
        );
      } else if (res?.pp5Action === 'CREATED_NEW') {
        showToast('บันทึกคาบสอนและสร้างเล่ม ปพ.5 ประจำภาคเรียน (1 เล่ม/วิชา/ชั้น) เรียบร้อย!');
      } else {
        showToast('บันทึกรายวิชาลงตารางสอนเรียบร้อยแล้ว!');
      }
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกคาบสอนไม่สำเร็จ'),
  });

  const saveTermSnapshotMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; snapshot: { slot_count: number; total_hours_per_week: number; unique_subject_count: number; saved_at: string } }>(
        '/school-academic/timetable/save-term-snapshot',
        {
          method: 'POST',
          body: JSON.stringify({
            academic_year: effectiveYear,
            semester: effectiveSemester,
            term_label_th: `ภาคเรียนที่ ${effectiveSemester} ปีการศึกษา ${effectiveYear}`,
          }),
        }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast(
        `บันทึกตารางสอน ภาค ${effectiveSemester}/${effectiveYear} ลง Supabase แล้ว (${res.snapshot.slot_count} คาบ · ${res.snapshot.total_hours_per_week} ชม./สัปดาห์ · ${res.snapshot.unique_subject_count} วิชา)`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกตารางสอนรายเทอมไม่สำเร็จ'),
  });

  const cloneTermMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; clonedSlotsCount: number; createdPp5Count: number }>(
        '/school-academic/timetable/clone-term',
        {
          method: 'POST',
          body: JSON.stringify({
            source_academic_year: effectiveYear,
            source_semester: effectiveSemester,
            target_academic_year: cloneTermModal.targetYear.trim(),
            target_semester: cloneTermModal.targetSemester.trim(),
            autoCreatePp5: cloneTermModal.autoCreatePp5,
          }),
        }
      ),
    onSuccess: async (res) => {
      const nextY = cloneTermModal.targetYear.trim();
      const nextS = cloneTermModal.targetSemester.trim();
      setCloneTermModal((p) => ({ ...p, open: false }));
      setSelectedYear(nextY);
      setSelectedSemester(nextS);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-archive'] });
      showToast(
        `คัดลอกตารางสอนไป ภาค ${nextS}/${nextY} สำเร็จ (${res.clonedSlotsCount} คาบ · สร้าง ปพ.5 ใหม่ ${res.createdPp5Count} เล่ม ไม่ซ้ำซ้อน · เก็บเทอมเดิมไว้ครบ)`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'คัดลอกตารางสอนไม่สำเร็จ'),
  });

  const deleteSlotMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/school-academic/timetable/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setSelectedSlotPopup(null);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast('ลบคาบสอนออกจากตารางแล้ว');
    },
  });

  const ensurePp5Mutation = useMutation({
    mutationFn: (slotId: string) =>
      apiRequest<{ ok: boolean; created: boolean; doc: AcademicDocumentDto }>(
        `/school-academic/timetable/${slotId}/ensure-pp5`,
        { method: 'POST' }
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
    },
  });

  const syncCurToPp5Mutation = useMutation({
    mutationFn: (subjectId: string) =>
      apiRequest<{ ok: boolean; created: boolean; doc: AcademicDocumentDto }>(
        `/school-academic/curriculum/${subjectId}/sync-pp5`,
        {
          method: 'POST',
          body: JSON.stringify({
            academic_year: cfgForm?.academic_year || '2569',
            semester: cfgForm?.semester || '2',
            room_number: '1',
          }),
        }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      showToast(
        res.created
          ? `ซิงค์สร้างเล่ม ปพ.5 "${res.doc.subject_code} ${res.doc.subject_name}" (${res.doc.indicators.length} ตัวชี้วัด · ${res.doc.students.length} คน) เรียบร้อย!`
          : `เปิดเล่ม ปพ.5 "${res.doc.subject_code} ${res.doc.subject_name}" ที่มีอยู่แล้ว`
      );
      onNavigate(`/classroom/pp5-hub?docId=${encodeURIComponent(res.doc.id)}`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ซิงค์ ปพ.5 ไม่สำเร็จ'),
  });

  const saveDayAttendanceMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      date: string;
      hours: number;
      marks: Record<string, AttendancePenCode>;
    }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-day`,
        {
          method: 'PUT',
          body: JSON.stringify({
            date: payload.date,
            hours: payload.hours,
            marks: payload.marks,
          }),
        }
      ),
    onSuccess: async (res) => {
      setActiveAttendanceDoc(res.item);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      showToast('บันทึก/อัปเดตเช็คชื่อลง ปพ.5 เรียบร้อยแล้ว!');
    },
  });

  const deleteDayAttendanceMutation = useMutation({
    mutationFn: (payload: { docId: string; date: string }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-day/${payload.date}`,
        { method: 'DELETE' }
      ),
    onSuccess: async (res) => {
      setActiveAttendanceDoc(res.item);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast('ลบประวัติวันเช็คชื่อเรียบร้อย');
    },
  });

  const autoGenAttendanceMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      startDate: string;
      endDate: string;
      daysOfWeek: number[];
      hoursPerSession: number;
    }) =>
      apiRequest<{ ok: boolean; addedSessions: number; totalSessions: number; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/auto-generate-attendance`,
        {
          method: 'POST',
          body: JSON.stringify({
            startDate: payload.startDate,
            endDate: payload.endDate,
            daysOfWeek: payload.daysOfWeek,
            hoursPerSession: payload.hoursPerSession,
          }),
        }
      ),
    onSuccess: async (res) => {
      setActiveAttendanceDoc(res.item);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      showToast(
        `สร้างวันเช็คชื่ออัตโนมัติตามตารางสอนเพิ่ม ${res.addedSessions} คาบ (รวม ${res.totalSessions} คาบ) ลง ปพ.5 เรียบร้อย!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'สร้างวันเช็คชื่ออัตโนมัติไม่สำเร็จ'),
  });

  const penAttMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      date: string;
      studentId?: string;
      mark?: AttendancePenCode;
      markAll?: AttendancePenCode;
    }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-pen`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            date: payload.date,
            hours: 1,
            studentId: payload.studentId,
            mark: payload.mark,
            markAll: payload.markAll,
          }),
        }
      ),
    onSuccess: async (res) => {
      setActiveAttendanceDoc(res.item);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
    },
  });

  const saveStudentMutation = useMutation({
    mutationFn: () => {
      const body = {
        student_code: studentModal.student_code,
        prefix: studentModal.prefix,
        first_name: studentModal.first_name,
        last_name: studentModal.last_name,
        grade_level: studentModal.grade_level,
        room_number: studentModal.room_number,
        student_number: Number(studentModal.student_number) || 1,
        guardian_name: studentModal.guardian_name,
        guardian_phone: studentModal.guardian_phone,
      };
      if (studentModal.editingId) {
        return apiRequest(`/school-academic/students/${studentModal.editingId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
      }
      return apiRequest('/school-academic/students', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    onSuccess: async () => {
      setStudentModal((prev) => ({ ...prev, open: false }));
      await qc.invalidateQueries({ queryKey: ['master-students'] });
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast('บันทึกข้อมูลนักเรียนรายบุคคลเรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ'),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/school-academic/students/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['master-students'] });
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast('ลบข้อมูลนักเรียนออกจากฐานข้อมูลแล้ว');
    },
  });

  const bulkImportMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; addedCount: number; updatedCount: number; totalInSchool: number }>(
        '/school-academic/students/bulk-import',
        {
          method: 'POST',
          body: JSON.stringify({
            grade_level: bulkGrade,
            room_number: bulkRoom,
            mode: bulkMode,
            rawText: bulkRawText,
          }),
        }
      ),
    onSuccess: async (res) => {
      setBulkModalOpen(false);
      setBulkRawText('');
      await qc.invalidateQueries({ queryKey: ['master-students'] });
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast(
        `นำเข้าสำเร็จ! เพิ่มใหม่ ${res.addedCount} คน · อัปเดต ${res.updatedCount} คน (ทั้งโรงเรียน ${res.totalInSchool} คน)`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'นำเข้ารายชื่อไม่สำเร็จ'),
  });

  const renumberClassMutation = useMutation({
    mutationFn: (payload: { grade_level: string; room_number: string }) =>
      apiRequest('/school-academic/students/renumber', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['master-students'] });
      showToast('จัดลำดับเลขที่ 1–N ใหม่เรียบร้อย!');
    },
  });

  const saveConfigMutation = useMutation({
    mutationFn: () =>
      apiRequest('/school-academic/config', {
        method: 'PUT',
        body: JSON.stringify({
          myProfile: myProfileForm,
          config: cfgForm,
          applyToAllDocs: applyOfficialsToDocs,
        }),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['academic-school-config'] });
      await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
      await refreshMe();
      showToast('บันทึกการตั้งค่าหลังบ้านและตำแหน่งผู้ลงนามเรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกตั้งค่าไม่สำเร็จ'),
  });

  // =========================================================================
  // HELPERS
  // =========================================================================
  const slots = timetableQuery.data?.items || [];
  const subjectSummaries = timetableQuery.data?.subjectSummaries || [];
  const availableTerms = timetableQuery.data?.availableTerms || [];
  const currentSnapshot = timetableQuery.data?.currentSnapshot || null;

  const yearChoices = useMemo(() => {
    const activeNum = Number(cfgForm?.academic_year || effectiveYear || 2569) || 2569;
    const dynamicBase = Array.from({ length: 8 }, (_, idx) => String(activeNum - 1 + idx));
    const set = new Set<string>([
      ...dynamicBase,
      effectiveYear,
      ...customYears,
      ...availableTerms.map((t) => t.academic_year),
    ]);
    return Array.from(set)
      .filter(Boolean)
      .sort((a, b) => Number(b) - Number(a) || b.localeCompare(a));
  }, [availableTerms, effectiveYear, cfgForm?.academic_year, customYears]);

  // Live check inside Add Subject modal: detect if this subject+grade already has a slot / ปพ.5 in this term
  const modalExistingSubjectMatch = useMemo(() => {
    const normCode = slotFormModal.subject_code.replace(/\s+/g, '').trim().toLowerCase();
    const normName = slotFormModal.subject_name.replace(/\s+/g, '').trim().toLowerCase();
    if (!normCode && !normName) return null;
    return (
      subjectSummaries.find((sum) => {
        if (sum.grade_level !== slotFormModal.grade_level) return false;
        const sc = sum.subject_code.replace(/\s+/g, '').trim().toLowerCase();
        const sn = sum.subject_name.replace(/\s+/g, '').trim().toLowerCase();
        if (normCode && sc && normCode === sc) return true;
        return Boolean(normName && sn && normName === sn);
      }) || null
    );
  }, [
    subjectSummaries,
    slotFormModal.grade_level,
    slotFormModal.subject_code,
    slotFormModal.subject_name,
  ]);
  const { slotMap, coveredSlotSet, totalPeriodsCount } = useMemo(() => {
    const map = new Map<string, TeacherTimetableSlotDto>();
    const covered = new Set<string>();
    let total = 0;
    for (const s of slots) {
      const span = s.period_span === 2 && s.period_no !== 3 && s.period_no !== 7 ? 2 : 1;
      map.set(`${s.day_of_week}-${s.period_no}`, s);
      total += span;
      if (span === 2) {
        covered.add(`${s.day_of_week}-${s.period_no + 1}`);
      }
    }
    return { slotMap: map, coveredSlotSet: covered, totalPeriodsCount: total };
  }, [slots]);

  const quickToggleSpanMutation = useMutation({
    mutationFn: (slot: TeacherTimetableSlotDto) => {
      const nextSpan: 1 | 2 = (slot.period_span || 1) === 2 ? 1 : 2;
      return apiRequest(`/school-academic/timetable/${slot.id}`, {
        method: 'PUT',
        body: JSON.stringify({ period_span: nextSpan }),
      });
    },
    onSuccess: async () => {
      setSelectedSlotPopup(null);
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      showToast('ปรับช่วงเวลาสอน (1 ชม. / 2 ชม.ติดกัน) เรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ปรับช่วงเวลาสอนไม่สำเร็จ'),
  });

  const displayTermText =
    effectiveYear === (cfgForm?.academic_year || '2569') &&
    effectiveSemester === (cfgForm?.semester || '1') &&
    cfgForm?.timetable_term_label?.trim()
      ? cfgForm.timetable_term_label.trim()
      : `ภาคเรียนที่ ${effectiveSemester}/${effectiveYear}`;

  const handleLaunchFromSlot = async (
    slot: TeacherTimetableSlotDto,
    action: 'daily' | 'weekly' | 'pp5' | 'print' | 'share'
  ) => {
    try {
      const res = await ensurePp5Mutation.mutateAsync(slot.id);
      setSelectedSlotPopup(null);
      if (action === 'pp5') {
        onNavigate(`/classroom/pp5-hub?docId=${encodeURIComponent(res.doc.id)}`);
      } else if (action === 'daily') {
        setActiveAttendanceDoc(res.doc);
        setDailyModalOpen(true);
      } else if (action === 'weekly') {
        setActiveAttendanceDoc(res.doc);
        setWeeklyModalOpen(true);
      } else if (action === 'print' || action === 'share') {
        setPrintModal({
          open: true,
          docId: res.doc.id,
          title: res.doc.title_th,
          openShare: action === 'share',
        });
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'เปิดเอกสารรายวิชาไม่สำเร็จ');
    }
  };

  const handleCsvFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setBulkRawText(String(reader.result || ''));
    };
    reader.readAsText(file, 'UTF-8');
  };

  const inviteSignupUrl = `${window.location.origin}/?mode=signup${
    cfgForm?.signup_invite_code ? `&invite=${encodeURIComponent(cfgForm.signup_invite_code)}` : ''
  }`;

  const isAdminOrExec =
    effectiveRole === 'SUPER_ADMIN' ||
    effectiveRole === 'EXECUTIVE' ||
    effectiveRole === 'MODULE_LEAD';

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Header + 3 Tabs */}
      <div className="rounded-[28px] bg-gradient-to-br from-[#FF5200] via-rose-500 to-indigo-700 text-white p-5 sm:p-6 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              เสาหลักที่ 1 · ตารางสอนครูสีสัน สพฐ. · ฐานข้อมูลนักเรียนทั้งโรงเรียน · เช็คชื่อย้อนหลัง
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              ตารางสอนสีสัน &amp; ฐานข้อมูลนักเรียนทั้งโรงเรียน (เชื่อม ปพ.5 อัตโนมัติ)
            </h1>
            <p className="text-xs text-white/90">
              คลิกที่รายวิชาบนตารางสอนเพื่อเช็คชื่อรายวัน/ย้อนหลัง หรือสร้างเล่ม ปพ.5 ฟอนต์ TH Sarabun 16pt พร้อมดึงรายชื่อนักเรียนทั้งโรงเรียนได้ทันที
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Top Icon Menu & Dropdown: Switch Term/Year or Create Unlimited New Academic Year */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-full bg-slate-950/35 backdrop-blur border border-white/25 px-2.5 py-1.5 shadow-sm">
              <span
                title="ภาคเรียนและปีการศึกษาที่แสดงอยู่"
                className="w-7 h-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5" />
              </span>
              <select
                aria-label="เลือกปีการศึกษาตารางสอน"
                value={effectiveYear}
                onChange={(e) => {
                  if (e.target.value === '__NEW_YEAR__') {
                    setTermGateOpen(true);
                    return;
                  }
                  setSelectedYear(e.target.value);
                }}
                className="rounded-full bg-white text-slate-900 px-3 py-1 font-black text-xs cursor-pointer shadow-xs"
              >
                {yearChoices.map((y) => (
                  <option key={y} value={y}>
                    ปี {y}
                  </option>
                ))}
                <option value="__NEW_YEAR__">+ สร้างปีการศึกษาใหม่ (ไม่จำกัด)...</option>
              </select>
              <select
                aria-label="เลือกภาคเรียนตารางสอน"
                value={effectiveSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                className="rounded-full bg-white text-slate-900 px-3 py-1 font-black text-xs cursor-pointer shadow-xs"
              >
                <option value="1">ภาคเรียนที่ 1</option>
                <option value="2">ภาคเรียนที่ 2</option>
                <option value="ฤดูร้อน">ภาคฤดูร้อน</option>
              </select>
              <button
                type="button"
                onClick={() => setTermGateOpen(true)}
                title="เลือกหรือสร้างปีการศึกษา/ภาคเรียนใหม่ (ไม่จำกัดปี พ.ศ.)"
                className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> ปี/เทอมใหม่
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/classroom/school-report')}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Award className="w-4 h-4" /> รายงานผลโรงเรียน (A4 1 แผ่น)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/classroom/pp5-hub')}
              className="px-4 py-2 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> ศูนย์เอกสาร ปพ.5 / อบ.
            </button>
            <button
              type="button"
              onClick={() => setTimetableExportOpen(true)}
              className="px-4 py-2 rounded-full bg-white text-indigo-800 hover:bg-amber-50 font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Printer className="w-4 h-4" /> พิมพ์ตารางสอน (2 เวอร์ชัน · อินโฟกราฟิกสีสัน / A4)
            </button>
          </div>
        </div>

        {/* 4 Main Tabs */}
        <div className="flex flex-wrap gap-2 pt-1">
          {[
            {
              id: 'timetable' as const,
              icon: CalendarDays,
              label: `ตารางสอนของฉัน (${totalPeriodsCount} คาบ/สัปดาห์)`,
            },
            {
              id: 'roster' as const,
              icon: Users,
              label: `ฐานข้อมูลนักเรียนทั้งโรงเรียน (${rosterQuery.data?.totalCount ?? 0} คน)`,
            },
            {
              id: 'curriculum' as const,
              icon: Library,
              label: `โครงสร้างรายวิชาโรงเรียน (${curriculumQuery.data?.totalCount ?? 0} วิชา)`,
            },
            {
              id: 'backoffice' as const,
              icon: Settings,
              label: 'ตั้งค่าหลังบ้าน · นายทะเบียน/ผอ. & แชร์ระบบครู',
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 rounded-full font-black inline-flex items-center gap-2 cursor-pointer transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: COLORFUL TEACHER TIMETABLE (MON–FRI × PERIODS 1–7 + LUNCH)   */}
      {/* =================================================================== */}
      {activeTab === 'timetable' && (
        <div className="space-y-4">
          {/* Term & Academic Year Archive Selector Bar */}
          <div className="rounded-[24px] border border-indigo-200/80 dark:border-indigo-900/70 bg-gradient-to-r from-indigo-50/90 via-white to-emerald-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-600 text-white font-black text-[11px]">
                <Archive className="w-3.5 h-3.5" /> คลังตารางสอนรายเทอม (Supabase)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-600 dark:text-slate-300">ปีการศึกษา:</span>
                <select
                  value={effectiveYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-black text-indigo-800 dark:text-indigo-200 cursor-pointer"
                >
                  {yearChoices.map((y) => {
                    const yrSlots = availableTerms
                      .filter((t) => t.academic_year === y)
                      .reduce((sum, t) => sum + t.slot_count, 0);
                    return (
                      <option key={y} value={y}>
                        ปีการศึกษา {y} {yrSlots > 0 ? `(${yrSlots} คาบ)` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                {(['1', '2'] as const).map((sem) => {
                  const stat = availableTerms.find(
                    (t) => t.academic_year === effectiveYear && t.semester === sem
                  );
                  const active = effectiveSemester === sem;
                  return (
                    <button
                      key={sem}
                      type="button"
                      onClick={() => setSelectedSemester(sem)}
                      className={`px-3 py-1 rounded-lg font-black text-[11px] transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                      }`}
                    >
                      ภาคเรียนที่ {sem}
                      {stat && stat.slot_count > 0 ? ` (${stat.slot_count})` : ''}
                    </button>
                  );
                })}
              </div>
              {currentSnapshot?.saved_at && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                  <Database className="w-3 h-3" />
                  เก็บใน Supabase ล่าสุด {new Date(currentSnapshot.saved_at).toLocaleString('th-TH')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTermGateOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" /> เลือกปีการศึกษา / ภาคเรียน (ป๊อปอัป)
              </button>
              <button
                type="button"
                disabled={saveTermSnapshotMutation.isPending}
                onClick={() => saveTermSnapshotMutation.mutate()}
                className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saveTermSnapshotMutation.isPending
                  ? 'กำลังบันทึก...'
                  : `บันทึกตารางสอน ภาค ${effectiveSemester}/${effectiveYear} ลงฐานข้อมูล`}
              </button>
              <button
                type="button"
                disabled={slots.length === 0}
                onClick={() =>
                  setCloneTermModal({
                    open: true,
                    targetYear:
                      effectiveSemester === '2'
                        ? String(Number(effectiveYear) + 1 || 2570)
                        : effectiveYear,
                    targetSemester: effectiveSemester === '1' ? '2' : '1',
                    autoCreatePp5: true,
                  })
                }
                className="px-3.5 py-1.5 rounded-full border border-violet-300 dark:border-violet-800 bg-violet-50 hover:bg-violet-100 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Copy className="w-3.5 h-3.5" /> คัดลอกไปเทอม/ปีการศึกษาใหม่
              </button>
            </div>
          </div>

          {/* Quick Action Strip & Editable Term Header */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-black text-slate-800 dark:text-slate-100">
                ครูผู้สอน: {user?.fullName}
              </span>

              {!editingTermHeader ? (
                <button
                  type="button"
                  onClick={() => {
                    setTermHeaderDraft({
                      semester: cfgForm?.semester || '1',
                      academic_year: cfgForm?.academic_year || '2569',
                      timetable_term_label: cfgForm?.timetable_term_label || '',
                    });
                    setEditingTermHeader(true);
                  }}
                  title="คลิกเพื่อแก้ไขภาคเรียน / ปีการศึกษาประจำตารางสอน"
                  className="px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-200 font-black inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <span>{displayTermText}</span>
                  <Edit3 className="w-3 h-3" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-300 dark:border-indigo-700">
                  <span className="text-[11px] font-black text-indigo-800 dark:text-indigo-200 pl-1">
                    ภาคเรียนที่
                  </span>
                  <select
                    value={termHeaderDraft.semester}
                    onChange={(e) =>
                      setTermHeaderDraft({ ...termHeaderDraft, semester: e.target.value })
                    }
                    className="rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold text-xs"
                  >
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="ฤดูร้อน">ฤดูร้อน</option>
                  </select>
                  <span className="text-[11px] font-bold text-slate-500">/ ปีการศึกษา</span>
                  <input
                    value={termHeaderDraft.academic_year}
                    onChange={(e) =>
                      setTermHeaderDraft({ ...termHeaderDraft, academic_year: e.target.value })
                    }
                    placeholder="2569"
                    className="w-16 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold text-center text-xs"
                  />
                  <input
                    value={termHeaderDraft.timetable_term_label}
                    onChange={(e) =>
                      setTermHeaderDraft({
                        ...termHeaderDraft,
                        timetable_term_label: e.target.value,
                      })
                    }
                    placeholder="หรือพิมพ์ข้อความหัวภาคเรียนเอง เช่น ภาคเรียนที่ 2 ปีการศึกษา 2569"
                    className="w-60 rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    disabled={saveTermHeaderMutation.isPending}
                    onClick={() => saveTermHeaderMutation.mutate()}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" /> บันทึก
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTermHeader(false)}
                    className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                </div>
              )}

              <span className="text-slate-500">
                · กดที่ช่องว่างเพื่อเพิ่มวิชา (รองรับ 1 ชม. หรือ 2 ชม.ติดกัน) หรือคลิกที่รายวิชาเพื่อเช็คชื่อ/ทำ ปพ.5
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTimetableExportOpen(true)}
                className="px-3.5 py-2 rounded-full border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> พิมพ์ 2 เวอร์ชัน (อินโฟกราฟิกสีสัน / A4)
              </button>
              <button
                type="button"
                onClick={() =>
                  setSlotFormModal({
                    open: true,
                    day_of_week: 1,
                    period_no: 1,
                    period_span: 1,
                    subject_code: '',
                    subject_name: '',
                    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
                    grade_level: 'ม.1',
                    room_number: '1',
                    classroom_location: 'ห้องคอมพิวเตอร์',
                    color_key: 'emerald',
                    autoCreatePp5: true,
                  })
                }
                className="px-4 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เพิ่มรายวิชาลงตารางสอน
              </button>
            </div>
          </div>

          {/* Colorful Weekly Timetable Grid */}
          <div className="rounded-[26px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-4 shadow-sm overflow-x-auto">
            <table className="w-full min-w-[1040px] border-separate border-spacing-1.5">
              <thead>
                <tr>
                  <th className="w-24 p-2.5 rounded-2xl bg-slate-900 text-white font-black text-center">
                    วัน / คาบ
                  </th>
                  {PERIODS.slice(0, 3).map((p) => (
                    <th
                      key={p.no}
                      className="p-2 rounded-2xl bg-indigo-50 dark:bg-slate-800 text-indigo-900 dark:text-indigo-200 text-center"
                    >
                      <div className="font-black text-xs">{p.label}</div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        {p.time}
                      </div>
                    </th>
                  ))}
                  <th className="w-20 p-2 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-center">
                    <div className="font-black text-[11px] flex items-center justify-center gap-1">
                      <Utensils className="w-3.5 h-3.5" /> พักกลางวัน
                    </div>
                    <div className="text-[10px] font-mono">11:30–12:30</div>
                  </th>
                  {PERIODS.slice(3).map((p) => (
                    <th
                      key={p.no}
                      className="p-2 rounded-2xl bg-violet-50 dark:bg-slate-800 text-violet-900 dark:text-violet-200 text-center"
                    >
                      <div className="font-black text-xs">{p.label}</div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                        {p.time}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map((day, dIdx) => (
                  <tr key={day.id}>
                    <td className="p-1.5 align-middle">
                      <div
                        className={`rounded-2xl py-5 px-2 text-center font-black shadow-xs ${day.badgeCls}`}
                      >
                        {day.short}
                      </div>
                    </td>

                    {/* Periods 1..3 */}
                    {([1, 2, 3] as const).map((pNo) => {
                      if (coveredSlotSet.has(`${day.id}-${pNo}`)) return null;
                      const slot = slotMap.get(`${day.id}-${pNo}`);
                      if (!slot) {
                        return (
                          <td key={pNo} className="p-0.5 align-top">
                            <button
                              type="button"
                              onClick={() =>
                                setSlotFormModal({
                                  open: true,
                                  day_of_week: day.id,
                                  period_no: pNo,
                                  period_span: 1,
                                  subject_code: '',
                                  subject_name: '',
                                  learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
                                  grade_level: 'ม.1',
                                  room_number: '1',
                                  classroom_location: '',
                                  color_key: 'emerald',
                                  autoCreatePp5: true,
                                })
                              }
                              className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800/40 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-indigo-600 transition cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span className="text-[10.5px] font-bold">เพิ่มวิชา</span>
                            </button>
                          </td>
                        );
                      }
                      const span = slot.period_span === 2 && pNo !== 3 ? 2 : 1;
                      const theme = COLOR_THEMES[slot.color_key] || COLOR_THEMES.emerald;
                      return (
                        <td key={pNo} colSpan={span} className="p-0.5 align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedSlotPopup(slot)}
                            className={`w-full min-h-[96px] text-left rounded-2xl border p-2.5 shadow-md hover:scale-[1.01] hover:brightness-105 transition cursor-pointer flex flex-col justify-between ${theme.cardCls}`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded-md bg-black/20 text-[10px] font-black">
                                  {formatGrade(slot.grade_level, slot.room_number)}
                                </span>
                                {span === 2 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-white text-slate-900 text-[9.5px] font-black shadow-xs">
                                    2 ชม.ติดกัน ({slot.start_time}–{slot.end_time})
                                  </span>
                                )}
                                <span className="text-[10px] font-mono opacity-90 truncate">
                                  {slot.subject_code}
                                </span>
                              </div>
                              <div className="font-black text-[12.5px] leading-tight line-clamp-2 pt-0.5">
                                {slot.subject_name}
                              </div>
                            </div>
                            <div className="pt-1.5 flex items-center justify-between gap-1 text-[10px] opacity-95">
                              <span className="truncate">{slot.classroom_location || 'ห้องเรียน'}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {(slot.subject_slot_count || 1) > 1 && (
                                  <span
                                    title={`วิชานี้สอนรวม ${slot.subject_weekly_hours} ชม./สัปดาห์ (เชื่อม ปพ.5 เล่มเดียว)`}
                                    className="px-1.5 py-0.5 rounded-full bg-black/25 font-black"
                                  >
                                    รวม {slot.subject_weekly_hours} ชม.
                                  </span>
                                )}
                                {slot.linked_doc_summary ? (
                                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 font-black">
                                    ปพ.5 ✓
                                  </span>
                                ) : (
                                  <span className="opacity-80">
                                    {slot.roster_student_count || 0} คน
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </td>
                      );
                    })}

                    {/* Center Lunch Column (Rowspan 5 rendered on Monday row) */}
                    {dIdx === 0 && (
                      <td
                        rowSpan={5}
                        className="rounded-2xl bg-gradient-to-b from-amber-50 via-yellow-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border border-amber-200 dark:border-amber-900 text-center align-middle"
                      >
                        <div className="flex flex-col items-center justify-center gap-2 text-amber-800 dark:text-amber-300 font-black tracking-widest py-4">
                          <Utensils className="w-5 h-5" />
                          <span className="[writing-mode:vertical-rl] text-sm">
                            พักรับประทานอาหารกลางวัน
                          </span>
                        </div>
                      </td>
                    )}

                    {/* Periods 4..7 */}
                    {([4, 5, 6, 7] as const).map((pNo) => {
                      if (coveredSlotSet.has(`${day.id}-${pNo}`)) return null;
                      const slot = slotMap.get(`${day.id}-${pNo}`);
                      if (!slot) {
                        return (
                          <td key={pNo} className="p-0.5 align-top">
                            <button
                              type="button"
                              onClick={() =>
                                setSlotFormModal({
                                  open: true,
                                  day_of_week: day.id,
                                  period_no: pNo,
                                  period_span: 1,
                                  subject_code: '',
                                  subject_name: '',
                                  learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
                                  grade_level: 'ม.1',
                                  room_number: '1',
                                  classroom_location: '',
                                  color_key: 'violet',
                                  autoCreatePp5: true,
                                })
                              }
                              className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800/40 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-indigo-600 transition cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span className="text-[10.5px] font-bold">เพิ่มวิชา</span>
                            </button>
                          </td>
                        );
                      }
                      const span = slot.period_span === 2 && pNo !== 7 ? 2 : 1;
                      const theme = COLOR_THEMES[slot.color_key] || COLOR_THEMES.emerald;
                      return (
                        <td key={pNo} colSpan={span} className="p-0.5 align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedSlotPopup(slot)}
                            className={`w-full min-h-[96px] text-left rounded-2xl border p-2.5 shadow-md hover:scale-[1.01] hover:brightness-105 transition cursor-pointer flex flex-col justify-between ${theme.cardCls}`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded-md bg-black/20 text-[10px] font-black">
                                  {formatGrade(slot.grade_level, slot.room_number)}
                                </span>
                                {span === 2 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-white text-slate-900 text-[9.5px] font-black shadow-xs">
                                    2 ชม.ติดกัน ({slot.start_time}–{slot.end_time})
                                  </span>
                                )}
                                <span className="text-[10px] font-mono opacity-90 truncate">
                                  {slot.subject_code}
                                </span>
                              </div>
                              <div className="font-black text-[12.5px] leading-tight line-clamp-2 pt-0.5">
                                {slot.subject_name}
                              </div>
                            </div>
                            <div className="pt-1.5 flex items-center justify-between gap-1 text-[10px] opacity-95">
                              <span className="truncate">{slot.classroom_location || 'ห้องเรียน'}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {(slot.subject_slot_count || 1) > 1 && (
                                  <span
                                    title={`วิชานี้สอนรวม ${slot.subject_weekly_hours} ชม./สัปดาห์ (เชื่อม ปพ.5 เล่มเดียว)`}
                                    className="px-1.5 py-0.5 rounded-full bg-black/25 font-black"
                                  >
                                    รวม {slot.subject_weekly_hours} ชม.
                                  </span>
                                )}
                                {slot.linked_doc_summary ? (
                                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 font-black">
                                    ปพ.5 ✓
                                  </span>
                                ) : (
                                  <span className="opacity-80">
                                    {slot.roster_student_count || 0} คน
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Grouped Subject -> Single ปพ.5 Summary Card (1 Subject × 1 Grade × 1 Term = 1 Book!) */}
          <div className="rounded-[24px] border border-emerald-200/80 dark:border-emerald-900 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600" />
                  สรุปรายวิชาในภาคเรียนที่ {effectiveSemester}/{effectiveYear} &amp; เล่ม ปพ.5 (1 รายวิชา × 1 ระดับชั้น = 1 เล่ม/เทอม)
                </h3>
                <p className="text-[11px] text-slate-500">
                  รายวิชาที่สอนหลายชั่วโมง/สัปดาห์ (เช่น คณิตศาสตร์ ป.5) จะถูกรวมชั่วโมงและเชื่อมเข้าเล่ม ปพ.5 เดียวกันอัตโนมัติ ไม่สร้างเล่มซ้ำ
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-black">
                <span className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200">
                  {subjectSummaries.length} รายวิชา (ไม่ซ้ำ)
                </span>
                <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-200">
                  รวม {totalPeriodsCount} ชม./สัปดาห์
                </span>
              </div>
            </div>

            {subjectSummaries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-slate-400">
                ยังไม่มีรายวิชาในตารางสอนภาคเรียนที่ {effectiveSemester}/{effectiveYear} — กดที่ช่องว่างบนตารางหรือกด &ldquo;คัดลอกไปเทอม/ปีการศึกษาใหม่&rdquo; จากภาคเรียนเดิมได้ทันที
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {subjectSummaries.map((sub) => {
                  const theme = COLOR_THEMES[sub.color_key] || COLOR_THEMES.emerald;
                  return (
                    <div
                      key={sub.canonical_key}
                      className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${theme.chipCls}`} />
                            <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-black text-[10.5px]">
                              {formatGrade(sub.grade_level, sub.room_number)}
                            </span>
                            <span className="font-mono font-bold text-slate-500 text-[10.5px] truncate">
                              {sub.subject_code || '-'}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 font-black text-[10px] shrink-0">
                            {sub.hours_per_week} ชม./สัปดาห์ · ปพ.5 1 เล่ม
                          </span>
                        </div>
                        <div className="font-black text-slate-900 dark:text-white text-xs truncate">
                          {sub.subject_name}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {sub.schedule_labels.map((lbl) => (
                            <span
                              key={lbl}
                              className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                            >
                              {lbl}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10.5px] text-slate-500">
                          นักเรียน {sub.student_count} คน · คืบหน้า {sub.completion_pct}%
                        </span>
                        <div className="flex items-center gap-1">
                          {sub.linked_academic_doc_id ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate(
                                    `/classroom/pp5-hub?docId=${encodeURIComponent(sub.linked_academic_doc_id!)}`
                                  )
                                }
                                className="px-2.5 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <BookOpen className="w-3 h-3" /> เปิด ปพ.5
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPrintModal({
                                    open: true,
                                    docId: sub.linked_academic_doc_id!,
                                    title: sub.linked_doc_title || sub.subject_name,
                                    openShare: false,
                                  })
                                }
                                className="px-2 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3 h-3" /> PDF
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadAuthenticatedAcademicFile(
                                    `/academic-docs/${sub.linked_academic_doc_id}/export/word?mode=FULL_PP5`,
                                    `${sub.linked_doc_title || sub.subject_name}.docx`
                                  )
                                }
                                className="px-2 py-1 rounded-full bg-violet-100 hover:bg-violet-200 text-violet-900 font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FileText className="w-3 h-3" /> Word
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={ensurePp5Mutation.isPending}
                              onClick={async () => {
                                if (!sub.slot_ids[0]) return;
                                const res = await ensurePp5Mutation.mutateAsync(sub.slot_ids[0]);
                                showToast(`สร้างเล่ม ปพ.5 "${res.doc.title_th}" (1 เล่ม/เทอม) เรียบร้อย!`);
                              }}
                              className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" /> สร้าง ปพ.5 (1 เล่ม)
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Learning Area Color Legend */}
          <div className="flex flex-wrap items-center gap-2 px-2">
            {(Object.entries(COLOR_THEMES) as Array<[TimetableColorKey, typeof COLOR_THEMES.emerald]>).map(
              ([key, val]) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${val.chipCls}`} />
                  {val.label}
                </span>
              )
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: SCHOOL-WIDE MASTER STUDENT ROSTER (อ.2 – ม.3)                */}
      {/* =================================================================== */}
      {activeTab === 'roster' && (
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-indigo-600" />
                ฐานข้อมูลรายชื่อนักเรียนทั้งโรงเรียน (นำเข้าครั้งเดียว ใช้สร้าง ปพ.5 ได้ทุกรายวิชา)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                รองรับนำเข้าทีเดียวทั้งชั้นหรือทั้งโรงเรียนด้วย CSV / วางรายชื่อ พร้อมเพิ่ม ลบ แก้ไขรายบุคคลได้ตลอดเวลา
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBulkModalOpen(true)}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Upload className="w-4 h-4" /> นำเข้าทั้งชั้น / ทั้งโรงเรียน (CSV / วางรายชื่อ)
              </button>
              <button
                type="button"
                onClick={() =>
                  setStudentModal({
                    open: true,
                    student_code: '',
                    prefix: 'เด็กชาย',
                    first_name: '',
                    last_name: '',
                    grade_level: rosterGradeFilter === 'ALL' ? 'ม.1' : rosterGradeFilter,
                    room_number: '1',
                    student_number: (rosterQuery.data?.items.length || 0) + 1,
                    guardian_name: '',
                    guardian_phone: '',
                  })
                }
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <UserPlus className="w-4 h-4" /> เพิ่มนักเรียนรายบุคคล
              </button>
            </div>
          </div>

          {/* Grade Summary Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRosterGradeFilter('ALL')}
              className={`px-3 py-1.5 rounded-full font-extrabold cursor-pointer transition ${
                rosterGradeFilter === 'ALL'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              ทุกชั้น ({rosterQuery.data?.totalCount ?? 0} คน)
            </button>
            {(rosterQuery.data?.gradeSummary || []).map((gs) => (
              <button
                key={`${gs.grade_level}/${gs.room_number}`}
                type="button"
                onClick={() => setRosterGradeFilter(gs.grade_level)}
                className={`px-3 py-1.5 rounded-full font-extrabold cursor-pointer transition ${
                  rosterGradeFilter === gs.grade_level
                    ? 'bg-indigo-600 text-white'
                    : 'bg-indigo-50/80 dark:bg-slate-800 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100'
                }`}
              >
                {formatGrade(gs.grade_level, gs.room_number)} ({gs.count})
              </button>
            ))}
          </div>

          {/* Search & Renumber Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="ค้นหาชื่อ-สกุล หรือเลขประจำตัวนักเรียน..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-3 py-2"
              />
            </div>

            {rosterGradeFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() =>
                  renumberClassMutation.mutate({
                    grade_level: rosterGradeFilter,
                    room_number: '1',
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5" /> รันเลขที่ {rosterGradeFilter}/1 ใหม่ (1–N)
              </button>
            )}
          </div>

          {/* Master Student Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-indigo-50/70 dark:bg-slate-800/80">
                <tr>
                  <th className="p-2.5 text-center w-20">ชั้น/ห้อง</th>
                  <th className="p-2.5 text-center w-14">เลขที่</th>
                  <th className="p-2.5 text-center w-28">เลขประจำตัว</th>
                  <th className="p-2.5 text-left">ชื่อ - นามสกุล</th>
                  <th className="p-2.5 text-left">ผู้ปกครอง / เบอร์โทร</th>
                  <th className="p-2.5 text-center w-28">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(rosterQuery.data?.items || []).map((stu) => (
                  <tr key={stu.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="p-2 text-center">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 font-extrabold">
                        {formatGrade(stu.grade_level, stu.room_number)}
                      </span>
                    </td>
                    <td className="p-2 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                      {stu.student_number}
                    </td>
                    <td className="p-2 text-center font-mono">{stu.student_code || '-'}</td>
                    <td className="p-2 font-bold text-slate-900 dark:text-white">
                      <button
                        type="button"
                        onClick={() => setQuickViewStudent(stu)}
                        className="inline-flex items-center gap-1.5 text-left hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer group"
                        title="คลิกดูบัตรประจำตัวนักเรียน (Quick View)"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-sky-600 opacity-75 group-hover:opacity-100 shrink-0" />
                        <span className="group-hover:underline">{stu.full_name}</span>
                      </button>
                    </td>
                    <td className="p-2 text-slate-500">
                      {stu.guardian_name || stu.guardian_phone
                        ? `${stu.guardian_name} ${stu.guardian_phone}`.trim()
                        : '—'}
                    </td>
                    <td className="p-2 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQuickViewStudent(stu)}
                          className="p-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 cursor-pointer"
                          title="ดูบัตรประจำตัวนักเรียน (Quick View)"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setStudentModal({
                              open: true,
                              editingId: stu.id,
                              student_code: stu.student_code,
                              prefix: stu.prefix,
                              first_name: stu.first_name,
                              last_name: stu.last_name,
                              grade_level: stu.grade_level,
                              room_number: stu.room_number,
                              student_number: stu.student_number,
                              guardian_name: stu.guardian_name,
                              guardian_phone: stu.guardian_phone,
                            })
                          }
                          className="p-1.5 rounded-lg border border-indigo-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                          title="แก้ไข"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`ลบ "${stu.full_name}" ออกจากฐานข้อมูลโรงเรียนหรือไม่?`)) {
                              deleteStudentMutation.mutate(stu.id);
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="ลบ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2.5: SCHOOL CURRICULUM SUBJECT DATABASE (ป.1–ป.6 & ม.1–ม.3)     */}
      {/* =================================================================== */}
      {activeTab === 'curriculum' && (
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Library className="w-5 h-5 text-violet-600" />
                โครงสร้างรายวิชาโรงเรียนบ้านหาดเค็ด (ป.1–ป.6 &amp; ม.1–ม.3)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                รหัสวิชา ชื่อวิชา ชั่วโมง/ภาค ชั่วโมง/ปี และหน่วยกิตตั้งต้นของโรงเรียน — เชื่อมตรงไปยังตารางสอน ปพ.5 และรายงานผลโรงเรียน (แอดมินจัดการรายวิชาหลัก · ครูเพิ่ม/แก้ไขรายวิชาของตนเองได้)
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setCurModal({
                  open: true,
                  grade_level: curGradeFilter === 'ALL' ? 'ป.1' : curGradeFilter,
                  subject_code: '',
                  subject_name: '',
                  learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
                  subject_kind: 'ADDITIONAL',
                  hours_per_semester: 20,
                  hours_per_year: 40,
                  credits: 1.0,
                  color_key: 'emerald',
                })
              }
              className="px-4 py-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มรายวิชาใหม่ลงโครงสร้าง
            </button>
          </div>

          {/* Grade Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'] as const).map(
              (g) => {
                const cnt =
                  g === 'ALL'
                    ? curriculumQuery.data?.totalCount ?? 0
                    : curriculumQuery.data?.gradeCounts?.[g] ?? 0;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setCurGradeFilter(g)}
                    className={`px-3 py-1.5 rounded-full font-extrabold cursor-pointer transition ${
                      curGradeFilter === g
                        ? 'bg-violet-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-violet-50'
                    }`}
                  >
                    {g === 'ALL' ? `ทุกชั้น (${cnt})` : `${g} (${cnt})`}
                  </button>
                );
              }
            )}
          </div>

          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              value={curSearch}
              onChange={(e) => setCurSearch(e.target.value)}
              placeholder="ค้นหารหัสวิชา ชื่อวิชา หรือกลุ่มสาระ..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-3 py-2"
            />
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-violet-50/70 dark:bg-slate-800/80">
                <tr>
                  <th className="p-2.5 text-center w-16">ชั้น</th>
                  <th className="p-2.5 text-center w-24">รหัสวิชา</th>
                  <th className="p-2.5 text-left">ชื่อรายวิชา</th>
                  <th className="p-2.5 text-left">กลุ่มสาระการเรียนรู้</th>
                  <th className="p-2.5 text-center w-20">ประเภท</th>
                  <th className="p-2.5 text-center w-24">ชม./ภาค · ปี</th>
                  <th className="p-2.5 text-center w-16">นก.</th>
                  <th className="p-2.5 text-center w-24">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCurriculumSubjects.map((sub) => {
                  const canEdit = isAdminOrExec || !sub.is_school_standard || sub.created_by === user?.id;
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="p-2 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 font-extrabold">
                          {sub.grade_level}
                        </span>
                      </td>
                      <td className="p-2 text-center font-mono font-black text-indigo-700 dark:text-indigo-300">
                        {sub.subject_code}
                      </td>
                      <td className="p-2 font-bold text-slate-900 dark:text-white">
                        <div>
                          {sub.subject_name}
                          {!sub.is_school_standard && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px]">
                              วิชาเพิ่มเติมครู
                            </span>
                          )}
                        </div>
                        {sub.obec_indicators && sub.obec_indicators.length > 0 && (
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-[9.5px] font-bold">
                              สพฐ. {sub.obec_indicators.length} ตัวชี้วัด ({sub.obec_indicators[0].code}–{sub.obec_indicators[sub.obec_indicators.length - 1].code.split(' ').pop()})
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="p-2 text-slate-500">{sub.learning_area}</td>
                      <td className="p-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                            sub.subject_kind === 'CORE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {sub.subject_kind === 'CORE'
                            ? 'พื้นฐาน'
                            : sub.subject_kind === 'ADDITIONAL'
                            ? 'เพิ่มเติม'
                            : 'กิจกรรม'}
                        </span>
                      </td>
                      <td className="p-2 text-center font-mono">
                        {sub.hours_per_semester} / {sub.hours_per_year}
                      </td>
                      <td className="p-2 text-center font-mono font-bold">{sub.credits}</td>
                      <td className="p-2 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={syncCurToPp5Mutation.isPending}
                            onClick={() => syncCurToPp5Mutation.mutate(sub.id)}
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-black cursor-pointer whitespace-nowrap"
                            title="ซิงค์รายวิชานี้พร้อมตัวชี้วัด สพฐ. และรายชื่อนักเรียนเข้าสู่เล่ม ปพ.5"
                          >
                            ออก ปพ.5
                          </button>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setCurModal({
                                    open: true,
                                    editingId: sub.id,
                                    grade_level: sub.grade_level,
                                    subject_code: sub.subject_code,
                                    subject_name: sub.subject_name,
                                    learning_area: sub.learning_area,
                                    subject_kind: sub.subject_kind,
                                    hours_per_semester: sub.hours_per_semester,
                                    hours_per_year: sub.hours_per_year,
                                    credits: sub.credits,
                                    color_key: sub.color_key,
                                  })
                                }
                                className="p-1.5 rounded-lg border border-indigo-200 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                                title="แก้ไขรายวิชา"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`ลบรายวิชา "${sub.subject_code} ${sub.subject_name}" หรือไม่?`)) {
                                    deleteCurSubjectMutation.mutate(sub.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="ลบรายวิชา"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: BACK-OFFICE CONFIG & MULTI-TEACHER SCHOOL ONBOARDING         */}
      {/* =================================================================== */}
      {activeTab === 'backoffice' && cfgForm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Teacher Profile + School Officials + Sarabun 16pt Standard */}
          <div className="lg:col-span-7 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 shadow-xs">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-indigo-600" />
                ตั้งค่าข้อมูลครูผู้สอน · ผู้ลงนามรายงาน ปพ.5 &amp; ฟอนต์ TH Sarabun 16pt
              </h2>
              <p className="text-[11px] text-slate-500">
                ปรับแต่งชื่อครูผู้สอน นายทะเบียน หัวหน้าฝ่ายวิชาการ และผู้อำนวยการ เพื่อเชื่อมลงท้ายเอกสาร ปพ.5 / Word / PDF ทุกฉบับโดยอัตโนมัติ
              </p>
            </div>

            {/* Personal Teacher Profile */}
            <div className="rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900 p-4 space-y-3">
              <div className="font-black text-indigo-900 dark:text-indigo-200">
                1. ข้อมูลครูผู้สอน (บัญชีของฉัน: @{configQuery.data?.myProfile?.username})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">ชื่อ - นามสกุลครูผู้สอน</span>
                  <input
                    value={myProfileForm.fullName}
                    onChange={(e) =>
                      setMyProfileForm({ ...myProfileForm, fullName: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">วิทยฐานะ</span>
                  <input
                    value={myProfileForm.academicStanding}
                    onChange={(e) =>
                      setMyProfileForm({ ...myProfileForm, academicStanding: e.target.value })
                    }
                    placeholder="เช่น ครูชำนาญการ"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold">ตำแหน่ง / กลุ่มสาระที่รับผิดชอบ</span>
                  <input
                    value={myProfileForm.position}
                    onChange={(e) =>
                      setMyProfileForm({ ...myProfileForm, position: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>
            </div>

            {/* School Officials */}
            <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="font-black text-slate-900 dark:text-white">
                2. รายชื่อผู้ลงนามท้ายรายงาน ปพ.5 &amp; มาตรฐานฟอนต์รายงาน
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">ชื่อโรงเรียน</span>
                  <input
                    value={cfgForm.school_name}
                    onChange={(e) => setCfgForm({ ...cfgForm, school_name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">ภาคเรียน / ปีการศึกษา</span>
                  <div className="flex gap-2">
                    <input
                      value={cfgForm.semester}
                      onChange={(e) => setCfgForm({ ...cfgForm, semester: e.target.value })}
                      placeholder="1"
                      className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-center font-bold"
                    />
                    <input
                      value={cfgForm.academic_year}
                      onChange={(e) => setCfgForm({ ...cfgForm, academic_year: e.target.value })}
                      placeholder="2569"
                      className="w-2/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-center font-bold"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">นายทะเบียน</span>
                  <input
                    value={cfgForm.registrar_name}
                    onChange={(e) => setCfgForm({ ...cfgForm, registrar_name: e.target.value })}
                    placeholder="กรอกชื่อ-สกุล นายทะเบียน"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                    หัวหน้าฝ่ายวิชาการ
                  </span>
                  <input
                    value={cfgForm.academic_head_name}
                    onChange={(e) =>
                      setCfgForm({ ...cfgForm, academic_head_name: e.target.value })
                    }
                    placeholder="กรอกชื่อ-สกุล หัวหน้าฝ่ายวิชาการ"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                    ผู้อำนวยการโรงเรียน
                  </span>
                  <input
                    value={cfgForm.director_name}
                    onChange={(e) => setCfgForm({ ...cfgForm, director_name: e.target.value })}
                    placeholder="เว้นว่างไว้กรอกภายหลังได้ หรือกรอกชื่อผู้อำนวยการ"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ฟอนต์มาตรฐานรายงาน</span>
                  <select
                    value={cfgForm.default_report_font}
                    onChange={(e) =>
                      setCfgForm({ ...cfgForm, default_report_font: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                  >
                    <option value="TH SarabunPSK">TH SarabunPSK (มาตรฐานราชการไทย)</option>
                    <option value="TH Sarabun New">TH Sarabun New</option>
                    <option value="Sarabun">Sarabun (Google Fonts)</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-bold">ขนาดตัวอักษรมาตรฐาน (pt)</span>
                  <input
                    type="number"
                    min={12}
                    max={20}
                    value={cfgForm.default_report_font_size_pt}
                    onChange={(e) =>
                      setCfgForm({
                        ...cfgForm,
                        default_report_font_size_pt: Number(e.target.value) || 16,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold text-center"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyOfficialsToDocs}
                  onChange={(e) => setApplyOfficialsToDocs(e.target.checked)}
                  className="rounded"
                />
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  ซิงค์ชื่อนายทะเบียน · หัวหน้าฝ่ายวิชาการ · ผู้อำนวยการ ไปยังเล่ม ปพ.5 เดิมทั้งหมดทันที
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={saveConfigMutation.isPending}
              onClick={() => saveConfigMutation.mutate()}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {saveConfigMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าหลังบ้าน'}
              </span>
            </button>
          </div>

          {/* Right: Multi-Teacher School Onboarding & Share Link */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-[24px] border-2 border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-emerald-600" />
                    แชร์ระบบต้นแบบให้ครูในโรงเรียนสมัครใช้งาน
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    ครูแต่ละท่านสามารถสมัครบัญชี ตั้งตารางสอน รายวิชา และทำ ปพ.5 ของตนเองได้ทันที
                  </p>
                </div>

                {isAdminOrExec && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cfgForm.allow_teacher_self_signup}
                    onClick={() =>
                      setCfgForm({
                        ...cfgForm,
                        allow_teacher_self_signup: !cfgForm.allow_teacher_self_signup,
                      })
                    }
                    className={`relative w-12 h-6 rounded-full transition shrink-0 cursor-pointer ${
                      cfgForm.allow_teacher_self_signup ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        cfgForm.allow_teacher_self_signup ? 'translate-x-6' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                )}
              </div>

              <label className="block space-y-1">
                <span className="font-bold">รหัสเชิญครูประจำโรงเรียน (Invite Code)</span>
                <input
                  disabled={!isAdminOrExec}
                  value={cfgForm.signup_invite_code}
                  onChange={(e) =>
                    setCfgForm({ ...cfgForm, signup_invite_code: e.target.value })
                  }
                  placeholder="เช่น HADKET2569"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-black tracking-wider uppercase"
                />
              </label>

              <div className="space-y-1.5">
                <span className="font-bold text-slate-600 dark:text-slate-300">
                  ลิงก์ชวนครูในโรงเรียนเข้ามาสมัครใช้งาน:
                </span>
                <div className="flex gap-1.5">
                  <input
                    readOnly
                    value={inviteSignupUrl}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(inviteSignupUrl);
                      setInviteCopied(true);
                      showToast('คัดลอกลิงก์ชวนครูสมัครใช้งานแล้ว ส่งเข้ากลุ่ม LINE โรงเรียนได้เลย!');
                      window.setTimeout(() => setInviteCopied(false), 2500);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{inviteCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Active Teachers Roster in System */}
            <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" />
                รายชื่อบุคลากรครูในระบบ ({configQuery.data?.teachers.length ?? 0} ท่าน)
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {(configQuery.data?.teachers || []).map((t) => (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-white truncate">
                        {t.fullName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        @{t.username} · {t.position}
                      </div>
                    </div>
                    <div className="text-right text-[10.5px] shrink-0">
                      <div className="font-bold text-indigo-600">{t.slotCount} คาบสอน</div>
                      <div className="text-slate-400">{t.docCount} เล่ม ปพ.5</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POP-UP 1: SUBJECT QUICK-ACTION LAUNCHER (ON TIMETABLE CARD CLICK)   */}
      {/* =================================================================== */}
      {selectedSlotPopup && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedSlotPopup(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] flex flex-col rounded-[26px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            <div
              className={`shrink-0 p-4 sm:p-5 ${
                (COLOR_THEMES[selectedSlotPopup.color_key] || COLOR_THEMES.emerald).cardCls
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-black/20 text-[11px] font-black">
                    {DAYS.find((d) => d.id === selectedSlotPopup.day_of_week)?.full} · คาบ{' '}
                    {selectedSlotPopup.period_span === 2
                      ? `${selectedSlotPopup.period_no}–${selectedSlotPopup.period_no + 1} (2 ชม.ติดกัน)`
                      : selectedSlotPopup.period_no}{' '}
                    ({selectedSlotPopup.start_time}–{selectedSlotPopup.end_time})
                  </span>
                  <h3 className="text-lg font-black mt-2 leading-snug">
                    {selectedSlotPopup.subject_name}
                  </h3>
                  <p className="text-xs opacity-90">
                    รหัสวิชา {selectedSlotPopup.subject_code || '-'} · ชั้น{' '}
                    {formatGrade(selectedSlotPopup.grade_level, selectedSlotPopup.room_number)} ·{' '}
                    {selectedSlotPopup.classroom_location || 'ห้องเรียน'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSlotPopup(null)}
                  className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              <button
                type="button"
                disabled={ensurePp5Mutation.isPending}
                onClick={() => void handleLaunchFromSlot(selectedSlotPopup, 'daily')}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black flex items-center justify-between shadow-sm cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4" /> เช็คชื่อรายวัน / แก้ไขเช็คชื่อย้อนหลัง
                </span>
                <span className="text-[11px] opacity-90">
                  {selectedSlotPopup.linked_doc_summary
                    ? `${selectedSlotPopup.linked_doc_summary.attendance_sessions_count} คาบแล้ว`
                    : 'สร้างอัตโนมัติ'}
                </span>
              </button>

              <button
                type="button"
                disabled={ensurePp5Mutation.isPending}
                onClick={() => void handleLaunchFromSlot(selectedSlotPopup, 'weekly')}
                className="w-full py-2.5 px-4 rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 font-extrabold flex items-center justify-between cursor-pointer hover:bg-emerald-100"
              >
                <span className="inline-flex items-center gap-2">
                  <CalendarDays className="w-4 h-4" /> ตารางเช็คชื่อรายสัปดาห์ (ปากกาจิ้มช่อง)
                </span>
              </button>

              <button
                type="button"
                disabled={ensurePp5Mutation.isPending}
                onClick={() => void handleLaunchFromSlot(selectedSlotPopup, 'pp5')}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white font-black flex items-center justify-between shadow-sm cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4" /> เปิด / จัดทำเล่ม ปพ.5 ประจำรายวิชานี้
                </span>
                <span className="text-[11px] opacity-90">
                  {selectedSlotPopup.linked_doc_summary
                    ? `สำเร็จ ${selectedSlotPopup.linked_doc_summary.completion_pct}%`
                    : `ดึง ${selectedSlotPopup.roster_student_count || 0} คน`}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={ensurePp5Mutation.isPending}
                  onClick={() => void handleLaunchFromSlot(selectedSlotPopup, 'print')}
                  className="py-2.5 px-3 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-200"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ A4 / PDF
                </button>
                <button
                  type="button"
                  disabled={ensurePp5Mutation.isPending}
                  onClick={() => void handleLaunchFromSlot(selectedSlotPopup, 'share')}
                  className="py-2.5 px-3 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-sky-200"
                >
                  <Share2 className="w-3.5 h-3.5" /> แชร์โซเชียล
                </button>
              </div>

              {selectedSlotPopup.period_no !== 3 && selectedSlotPopup.period_no !== 7 && (
                <button
                  type="button"
                  disabled={quickToggleSpanMutation.isPending}
                  onClick={() => quickToggleSpanMutation.mutate(selectedSlotPopup)}
                  className="w-full py-2 px-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-indigo-100"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {(selectedSlotPopup.period_span || 1) === 2
                      ? 'ปรับกลับเป็นสอน 1 ชั่วโมง (1 คาบ)'
                      : `ปรับเป็นสอน 2 ชั่วโมงติดกัน (คาบ ${selectedSlotPopup.period_no}–${selectedSlotPopup.period_no + 1})`}
                  </span>
                </button>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const s = selectedSlotPopup;
                    setSelectedSlotPopup(null);
                    setSlotFormModal({
                      open: true,
                      editingId: s.id,
                      day_of_week: s.day_of_week,
                      period_no: s.period_no,
                      period_span: s.period_span === 2 ? 2 : 1,
                      subject_code: s.subject_code,
                      subject_name: s.subject_name,
                      learning_area: s.learning_area,
                      grade_level: s.grade_level,
                      room_number: s.room_number,
                      classroom_location: s.classroom_location,
                      color_key: s.color_key,
                      autoCreatePp5: false,
                    });
                  }}
                  className="text-indigo-600 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <Edit3 className="w-3.5 h-3.5" /> แก้ไขคาบสอนนี้
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`ลบวิชา "${selectedSlotPopup.subject_name}" ออกจากตารางสอนหรือไม่?`)) {
                      deleteSlotMutation.mutate(selectedSlotPopup.id);
                    }
                  }}
                  className="text-rose-600 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ลบคาบสอน
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POP-UP 2: ADD / EDIT TIMETABLE SLOT MODAL                           */}
      {/* =================================================================== */}
      {slotFormModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
          onClick={() => setSlotFormModal((p) => ({ ...p, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-[24px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            {/* Fixed Modal Header */}
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                  {slotFormModal.editingId ? 'แก้ไขรายวิชาในตารางสอน' : 'เพิ่มรายวิชาลงตารางสอนสีสัน'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  เลือกจากโครงสร้างหลักสูตรโรงเรียน หรือพิมพ์ชื่อรายวิชาเองแล้วกดบันทึกด้านล่าง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlotFormModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Compact Form Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold">วันสอน</span>
                  <select
                    value={slotFormModal.day_of_week}
                    onChange={(e) =>
                      setSlotFormModal({
                        ...slotFormModal,
                        day_of_week: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                  >
                    {DAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold">คาบเรียนเริ่มต้น</span>
                  <select
                    value={slotFormModal.period_no}
                    onChange={(e) => {
                      const nextP = Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
                      setSlotFormModal({
                        ...slotFormModal,
                        period_no: nextP,
                        period_span: nextP === 3 || nextP === 7 ? 1 : slotFormModal.period_span,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                  >
                    {PERIODS.map((p) => (
                      <option key={p.no} value={p.no}>
                        {p.label} ({p.time})
                      </option>
                    ))}
                  </select>
                </label>

                {/* 1-Hour vs 2-Consecutive-Hours Teaching Duration Selector */}
                <div className="col-span-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 space-y-1.5">
                  <div className="font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5 text-[11px]">
                    <Clock className="w-3.5 h-3.5" />
                    ช่วงเวลาที่สอน (รองรับรายวิชาที่สอน 2 ชั่วโมงติดกัน)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSlotFormModal({ ...slotFormModal, period_span: 1 })}
                      className={`py-1.5 px-2.5 rounded-lg font-black text-[11px] border-2 transition cursor-pointer ${
                        slotFormModal.period_span === 1
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                      }`}
                    >
                      1 คาบ (1 ชม.) · คาบ {slotFormModal.period_no}
                    </button>
                    <button
                      type="button"
                      disabled={slotFormModal.period_no === 3 || slotFormModal.period_no === 7}
                      onClick={() => setSlotFormModal({ ...slotFormModal, period_span: 2 })}
                      className={`py-1.5 px-2.5 rounded-lg font-black text-[11px] border-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        slotFormModal.period_span === 2
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {slotFormModal.period_no === 3 || slotFormModal.period_no === 7
                        ? '2 ชม.ติดกัน (ข้ามพักไม่ได้)'
                        : `2 คาบติดกัน · คาบ ${slotFormModal.period_no}–${slotFormModal.period_no + 1}`}
                    </button>
                  </div>
                </div>

                {/* Smart Searchable School Curriculum Subject Picker (by Name, Grade, or Code!) */}
                <div className="col-span-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 p-2.5 space-y-1.5">
                  <div className="font-black text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5 text-[11px]">
                    <Library className="w-3.5 h-3.5" />
                    เลือกจากฐานข้อมูลรายวิชาโรงเรียน (ชื่อวิชา · รหัสวิชา · ระดับชั้น)
                  </div>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        value={slotPickerSearch}
                        onChange={(e) => setSlotPickerSearch(e.target.value)}
                        placeholder="พิมพ์ชื่อวิชา รหัสวิชา หรือชั้น เช่น ว 21201, รักษ์ป่าน่าน..."
                        className="w-full rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <select
                      value={slotPickerGrade}
                      onChange={(e) => setSlotPickerGrade(e.target.value)}
                      className="rounded-lg border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold text-xs"
                    >
                      <option value="ALL">ทุกชั้น</option>
                      {['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'].map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="max-h-24 overflow-y-auto divide-y divide-indigo-100 dark:divide-slate-800 bg-white dark:bg-slate-900 rounded-lg border border-indigo-100 dark:border-slate-800">
                    {searchableSlotCurriculum.length === 0 ? (
                      <div className="p-2 text-center text-[11px] text-slate-400">
                        ไม่พบรายวิชาที่ค้นหา — สามารถพิมพ์ชื่อรายวิชาเองด้านล่างได้เลย
                      </div>
                    ) : (
                      searchableSlotCurriculum.slice(0, 30).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setSlotFormModal({
                              ...slotFormModal,
                              grade_level: c.grade_level,
                              subject_code: c.subject_code,
                              subject_name: c.subject_name,
                              learning_area: c.learning_area,
                              color_key: c.color_key,
                            })
                          }
                          className="w-full text-left px-2.5 py-1 hover:bg-indigo-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer text-[11px]"
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 font-black shrink-0">
                              {c.grade_level}
                            </span>
                            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                              {c.subject_code}
                            </span>
                            <span className="font-bold truncate">{c.subject_name}</span>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {c.hours_per_semester} ชม.
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <label className="space-y-1 col-span-2">
                  <span className="font-bold">ชื่อรายวิชา *</span>
                  <input
                    value={slotFormModal.subject_name}
                    onChange={(e) =>
                      setSlotFormModal({ ...slotFormModal, subject_name: e.target.value })
                    }
                    placeholder="เช่น วิทยาการคำนวณ (ว)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-bold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">รหัสวิชา</span>
                  <input
                    value={slotFormModal.subject_code}
                    onChange={(e) =>
                      setSlotFormModal({ ...slotFormModal, subject_code: e.target.value })
                    }
                    placeholder="เช่น ว21201"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">กลุ่มสาระการเรียนรู้</span>
                  <select
                    value={slotFormModal.learning_area}
                    onChange={(e) =>
                      setSlotFormModal({ ...slotFormModal, learning_area: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    {LEARNING_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ระดับชั้น</span>
                  <div className="flex gap-1.5">
                    <select
                      value={slotFormModal.grade_level}
                      onChange={(e) =>
                        setSlotFormModal({ ...slotFormModal, grade_level: e.target.value })
                      }
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                    >
                      {GRADE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <input
                      value={slotFormModal.room_number}
                      onChange={(e) =>
                        setSlotFormModal({ ...slotFormModal, room_number: e.target.value })
                      }
                      placeholder="1"
                      title="เลขห้อง (ค่าเริ่มต้น 1)"
                      className="w-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1.5 text-center font-bold"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ห้องเรียน / สถานที่</span>
                  <input
                    value={slotFormModal.classroom_location}
                    onChange={(e) =>
                      setSlotFormModal({ ...slotFormModal, classroom_location: e.target.value })
                    }
                    placeholder="เช่น ห้องคอมพิวเตอร์"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  />
                </label>
              </div>

              {/* Color Swatches */}
              <div className="space-y-1">
                <span className="font-bold">เลือกโทนสีการ์ดรายวิชา</span>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.entries(COLOR_THEMES) as Array<[TimetableColorKey, typeof COLOR_THEMES.emerald]>).map(
                    ([key, theme]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSlotFormModal({ ...slotFormModal, color_key: key })}
                        className={`px-2 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer border-2 ${
                          slotFormModal.color_key === key
                            ? 'border-slate-900 dark:border-white scale-105'
                            : 'border-transparent bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${theme.chipCls}`} />
                        <span>{theme.label.split(' ')[0]}</span>
                      </button>
                    )
                  )}
                </div>
              </div>

              {!slotFormModal.editingId && modalExistingSubjectMatch ? (
                <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 p-2.5 space-y-1">
                  <div className="font-black text-[11px] text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                    ตรวจพบวิชานี้ในภาคเรียนที่ {effectiveSemester}/{effectiveYear} แล้ว (สอนอยู่แล้ว{' '}
                    {modalExistingSubjectMatch.hours_per_week} ชม./สัปดาห์)
                  </div>
                  <p className="text-[10.5px] text-teal-800/90 dark:text-teal-300/90 leading-snug">
                    ระบบจะ<b>เชื่อมคาบนี้เข้ากับเล่ม ปพ.5 เดิมอัตโนมัติ (ออก ปพ.5 เพียง 1 เล่ม/เทอม ไม่สร้างซ้ำ)</b>{' '}
                    และรวมเวลาสอนเป็น{' '}
                    {modalExistingSubjectMatch.hours_per_week + slotFormModal.period_span} ชม./สัปดาห์
                  </p>
                </div>
              ) : (
                !slotFormModal.editingId && (
                  <label className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slotFormModal.autoCreatePp5}
                      onChange={(e) =>
                        setSlotFormModal({ ...slotFormModal, autoCreatePp5: e.target.checked })
                      }
                    />
                    <span className="font-bold text-[11px] text-emerald-900 dark:text-emerald-200">
                      สร้างเล่ม ปพ.5 ประจำภาคเรียน {effectiveSemester}/{effectiveYear} (1 เล่มต่อวิชา/ชั้น — หากมีอยู่แล้วระบบจะเชื่อมเล่มเดิมให้อัตโนมัติ)
                    </span>
                  </label>
                )
              )}
            </div>

            {/* Pinned Sticky Footer — Always Visible */}
            <div className="shrink-0 flex items-center justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/95">
              <button
                type="button"
                onClick={() => setSlotFormModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-100"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!slotFormModal.subject_name.trim() || saveSlotMutation.isPending}
                onClick={() => saveSlotMutation.mutate()}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saveSlotMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกลงตารางสอน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POP-UP 3: BULK IMPORT STUDENTS (CLASS / WHOLE SCHOOL CSV)           */}
      {/* =================================================================== */}
      {bulkModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setBulkModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-[24px] bg-white dark:bg-slate-900 border border-emerald-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-emerald-600" />
                นำเข้ารายชื่อนักเรียนทั้งชั้น / ทั้งโรงเรียน
              </h3>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5 space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้นเริ่มต้น</span>
                <select
                  value={bulkGrade}
                  onChange={(e) => setBulkGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">ห้อง</span>
                <input
                  value={bulkRoom}
                  onChange={(e) => setBulkRoom(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold text-center"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">รูปแบบการนำเข้า</span>
                <select
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value as 'append' | 'replace_class')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold"
                >
                  <option value="append">เพิ่มต่อ / อัปเดต</option>
                  <option value="replace_class">แทนที่ทั้งห้องนี้</option>
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  วางรายชื่อ (1 คน/บรรทัด) หรือ CSV 5 คอลัมน์ (`ชั้น,ห้อง,เลขที่,รหัส,ชื่อ-สกุล`)
                </span>
                <label className="px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-extrabold cursor-pointer hover:bg-indigo-100">
                  เลือกไฟล์ .CSV
                  <input
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleCsvFileUpload(f);
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={7}
                value={bulkRawText}
                onChange={(e) => setBulkRawText(e.target.value)}
                placeholder={
                  'ตัวอย่างแบบวางรายชื่อทีละห้อง:\n2901 ด.ช.สมชาย ใจดี\n2902 ด.ญ.สมหญิง มีสุข\n\nหรือ CSV หลายชั้นพร้อมกัน:\nป.4,1,1,2911,ด.ช.ต้นกล้า หาดเค็ด\nป.5,1,1,2921,ด.ญ.ใบเฟิร์น เมืองจัง'
                }
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs"
              />
            </div>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!bulkRawText.trim() || bulkImportMutation.isPending}
                onClick={() => bulkImportMutation.mutate()}
                className="px-5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {bulkImportMutation.isPending ? 'กำลังนำเข้า...' : 'นำเข้าสู่ฐานข้อมูลโรงเรียน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POP-UP 4: ADD / EDIT INDIVIDUAL STUDENT MODAL                       */}
      {/* =================================================================== */}
      {studentModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setStudentModal((p) => ({ ...p, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] flex flex-col rounded-[24px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {studentModal.editingId ? 'แก้ไขข้อมูลนักเรียนรายบุคคล' : 'เพิ่มนักเรียนรายบุคคล'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้น</span>
                <select
                  value={studentModal.grade_level}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, grade_level: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">ห้อง / เลขที่</span>
                <div className="flex gap-1.5">
                  <input
                    value={studentModal.room_number}
                    onChange={(e) =>
                      setStudentModal({ ...studentModal, room_number: e.target.value })
                    }
                    placeholder="ห้อง"
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                  <input
                    type="number"
                    value={studentModal.student_number}
                    onChange={(e) =>
                      setStudentModal({
                        ...studentModal,
                        student_number: Number(e.target.value) || 1,
                      })
                    }
                    placeholder="เลขที่"
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                </div>
              </label>

              <label className="space-y-1">
                <span className="font-bold">เลขประจำตัว</span>
                <input
                  value={studentModal.student_code}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, student_code: e.target.value })
                  }
                  placeholder="เช่น 2901"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">คำนำหน้า</span>
                <select
                  value={studentModal.prefix}
                  onChange={(e) => setStudentModal({ ...studentModal, prefix: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  <option value="เด็กชาย">เด็กชาย</option>
                  <option value="เด็กหญิง">เด็กหญิง</option>
                  <option value="นาย">นาย</option>
                  <option value="นางสาว">นางสาว</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">ชื่อ *</span>
                <input
                  value={studentModal.first_name}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, first_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">นามสกุล</span>
                <input
                  value={studentModal.last_name}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, last_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">ชื่อผู้ปกครอง</span>
                <input
                  value={studentModal.guardian_name}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, guardian_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">เบอร์โทรผู้ปกครอง</span>
                <input
                  value={studentModal.guardian_phone}
                  onChange={(e) =>
                    setStudentModal({ ...studentModal, guardian_phone: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setStudentModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!studentModal.first_name.trim() || saveStudentMutation.isPending}
                onClick={() => saveStudentMutation.mutate()}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {saveStudentMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกนักเรียน'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* POP-UP 5: ADD / EDIT SCHOOL CURRICULUM SUBJECT MODAL                */}
      {/* =================================================================== */}
      {curModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCurModal((p) => ({ ...p, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-[24px] bg-white dark:bg-slate-900 border border-violet-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {curModal.editingId ? 'แก้ไขรายวิชาในโครงสร้างหลักสูตร' : 'เพิ่มรายวิชาใหม่ลงโครงสร้างหลักสูตร'}
              </h3>
              <button
                type="button"
                onClick={() => setCurModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้น</span>
                <select
                  value={curModal.grade_level}
                  onChange={(e) => setCurModal({ ...curModal, grade_level: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">รหัสวิชา *</span>
                <input
                  value={curModal.subject_code}
                  onChange={(e) => setCurModal({ ...curModal, subject_code: e.target.value })}
                  placeholder="เช่น ท 11101 หรือ ว 21201"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                />
              </label>

              <label className="space-y-1 col-span-2">
                <span className="font-bold">ชื่อรายวิชา *</span>
                <input
                  value={curModal.subject_name}
                  onChange={(e) => setCurModal({ ...curModal, subject_name: e.target.value })}
                  placeholder="เช่น ภาษาไทย, รักษ์ป่าน่าน, วิทยาการคำนวณ (ว)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">กลุ่มสาระการเรียนรู้</span>
                <select
                  value={curModal.learning_area}
                  onChange={(e) => setCurModal({ ...curModal, learning_area: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  {LEARNING_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">ประเภทรายวิชา</span>
                <select
                  value={curModal.subject_kind}
                  onChange={(e) =>
                    setCurModal({
                      ...curModal,
                      subject_kind: e.target.value as 'CORE' | 'ADDITIONAL' | 'ACTIVITY',
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  <option value="CORE">รายวิชาพื้นฐาน</option>
                  <option value="ADDITIONAL">รายวิชาเพิ่มเติม</option>
                  <option value="ACTIVITY">กิจกรรมพัฒนาผู้เรียน</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">ชั่วโมง/ภาค · ชั่วโมง/ปี</span>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={curModal.hours_per_semester}
                    onChange={(e) => {
                      const v = Number(e.target.value) || 20;
                      setCurModal({ ...curModal, hours_per_semester: v, hours_per_year: v * 2 });
                    }}
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                  <input
                    type="number"
                    value={curModal.hours_per_year}
                    onChange={(e) =>
                      setCurModal({ ...curModal, hours_per_year: Number(e.target.value) || 40 })
                    }
                    className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                </div>
              </label>

              <label className="space-y-1">
                <span className="font-bold">น้ำหนักหน่วยกิต</span>
                <input
                  type="number"
                  step="0.5"
                  value={curModal.credits}
                  onChange={(e) => setCurModal({ ...curModal, credits: Number(e.target.value) || 0.5 })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                />
              </label>
            </div>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setCurModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={
                  !curModal.subject_code.trim() ||
                  !curModal.subject_name.trim() ||
                  saveCurSubjectMutation.isPending
                }
                onClick={() => saveCurSubjectMutation.mutate()}
                className="px-5 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {saveCurSubjectMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกรายวิชา'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ATTENDANCE & PRINT/SHARE MODALS LINKED DIRECTLY TO TIMETABLE SLOTS  */}
      {/* =================================================================== */}
      <DailyRetroactiveAttendanceModal
        open={dailyModalOpen}
        doc={activeAttendanceDoc}
        isSaving={saveDayAttendanceMutation.isPending || autoGenAttendanceMutation.isPending}
        defaultDaysOfWeek={
          activeAttendanceDoc
            ? Array.from(
                new Set(
                  slots
                    .filter(
                      (s) =>
                        s.linked_academic_doc_id === activeAttendanceDoc.id ||
                        (s.grade_level === activeAttendanceDoc.grade_level &&
                          s.room_number === activeAttendanceDoc.room_number &&
                          s.subject_name === activeAttendanceDoc.subject_name)
                    )
                    .map((s) => s.day_of_week)
                )
              )
            : undefined
        }
        onClose={() => setDailyModalOpen(false)}
        onSaveDay={(date, hours, marks) => {
          if (!activeAttendanceDoc) return;
          saveDayAttendanceMutation.mutate({
            docId: activeAttendanceDoc.id,
            date,
            hours,
            marks,
          });
        }}
        onDeleteDay={(date) => {
          if (!activeAttendanceDoc) return;
          deleteDayAttendanceMutation.mutate({ docId: activeAttendanceDoc.id, date });
        }}
        onAutoGenerate={(payload) => {
          if (!activeAttendanceDoc) return;
          autoGenAttendanceMutation.mutate({
            docId: activeAttendanceDoc.id,
            ...payload,
          });
        }}
        onOpenWeeklyPen={() => {
          setDailyModalOpen(false);
          setWeeklyModalOpen(true);
        }}
      />

      {activeAttendanceDoc && (
        <WeeklyPenAttendanceModal
          open={weeklyModalOpen}
          doc={activeAttendanceDoc}
          isSaving={penAttMutation.isPending}
          onClose={() => setWeeklyModalOpen(false)}
          onMarkCell={(date, studentId, mark) =>
            penAttMutation.mutate({ docId: activeAttendanceDoc.id, date, studentId, mark })
          }
          onMarkAllPresent={(date) =>
            penAttMutation.mutate({ docId: activeAttendanceDoc.id, date, markAll: 'PRESENT' })
          }
        />
      )}

      <Pp5PrintSpoolModal
        open={printModal.open}
        documentId={printModal.docId}
        documentTitle={printModal.title}
        initialMode="FULL_PP5"
        initialOpenShare={printModal.openShare}
        onClose={() => setPrintModal({ ...printModal, open: false })}
      />

      {/* Clone Timetable to New Term / Academic Year Modal */}
      {cloneTermModal.open && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCloneTermModal((p) => ({ ...p, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[26px] bg-white dark:bg-slate-900 border border-violet-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 animate-popup-spring"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Copy className="w-4 h-4 text-violet-600" />
                  คัดลอกตารางสอนไปภาคเรียน / ปีการศึกษาใหม่
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ตารางสอนและ ปพ.5 เดิมของภาคเรียนที่ {effectiveSemester}/{effectiveYear} จะถูกเก็บไว้ในฐานข้อมูล Supabase ครบถ้วนเพื่อดาวน์โหลดย้อนหลัง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCloneTermModal((p) => ({ ...p, open: false }))}
                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="font-bold">ภาคเรียนปลายทาง</span>
                <select
                  value={cloneTermModal.targetSemester}
                  onChange={(e) =>
                    setCloneTermModal({ ...cloneTermModal, targetSemester: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                <option value="1">ภาคเรียนที่ 1</option>
                <option value="2">ภาคเรียนที่ 2</option>
                <option value="ฤดูร้อน">ภาคฤดูร้อน</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">ปีการศึกษาปลายทาง (ไม่จำกัดปี พ.ศ.)</span>
                <input
                  type="number"
                  min={2500}
                  max={2999}
                  value={cloneTermModal.targetYear}
                  onChange={(e) =>
                    setCloneTermModal({ ...cloneTermModal, targetYear: e.target.value })
                  }
                  placeholder="เช่น 2570, 2576, 2580"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-black text-center"
                />
              </label>
            </div>

            <label className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={cloneTermModal.autoCreatePp5}
                onChange={(e) =>
                  setCloneTermModal({ ...cloneTermModal, autoCreatePp5: e.target.checked })
                }
                className="mt-0.5"
              />
              <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                สร้างเล่ม ปพ.5 สำหรับภาคเรียนใหม่ให้อัตโนมัติ (สร้างเพียง 1 เล่มต่อ 1 รายวิชา/ชั้น ไม่สร้างซ้ำแม้สอนหลายชั่วโมง/สัปดาห์)
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCloneTermModal((p) => ({ ...p, open: false }))}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={cloneTermMutation.isPending || !cloneTermModal.targetYear.trim()}
                onClick={() => cloneTermMutation.mutate()}
                className="px-5 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {cloneTermMutation.isPending ? 'กำลังคัดลอก...' : 'ยืนยันคัดลอกตารางสอน'}
              </button>
            </div>
          </div>
        </div>
      )}

      <TimetableA4ExportModal
        open={timetableExportOpen}
        onClose={() => setTimetableExportOpen(false)}
        slots={slots}
        teacherName={user?.fullName || 'ครูผู้สอน'}
        teacherPosition={myProfileForm.position || user?.position || ''}
        schoolName={cfgForm?.school_name || 'โรงเรียนบ้านหาดเค็ด'}
        affiliation={cfgForm?.affiliation || 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1'}
        semester={effectiveSemester}
        academicYear={effectiveYear}
        termLabel={
          effectiveYear === (cfgForm?.academic_year || '2569') &&
          effectiveSemester === (cfgForm?.semester || '1')
            ? cfgForm?.timetable_term_label || ''
            : `ภาคเรียนที่ ${effectiveSemester} ปีการศึกษา ${effectiveYear}`
        }
        academicHeadName={cfgForm?.academic_head_name || ''}
        directorName={cfgForm?.director_name || ''}
        onToast={showToast}
      />

      <StudentIdQuickViewModal
        open={Boolean(quickViewStudent)}
        student={quickViewStudent}
        studentsList={rosterQuery.data?.items || []}
        onSelectStudent={(s) => setQuickViewStudent(s)}
        onClose={() => setQuickViewStudent(null)}
        onEdit={(s) => {
          const stu = (rosterQuery.data?.items || []).find((x) => x.id === s.id);
          if (stu) {
            setQuickViewStudent(null);
            setStudentModal({
              open: true,
              editingId: stu.id,
              student_code: stu.student_code,
              prefix: stu.prefix,
              first_name: stu.first_name,
              last_name: stu.last_name,
              grade_level: stu.grade_level,
              room_number: stu.room_number,
              student_number: stu.student_number,
              guardian_name: stu.guardian_name,
              guardian_phone: stu.guardian_phone,
            });
          }
        }}
        onOpenGisMap={() => {
          setQuickViewStudent(null);
          onNavigate('/classroom/home-visits');
        }}
        onOpenIdCardStudio={() => {
          setQuickViewStudent(null);
          onNavigate('/classroom/student-id-cards');
        }}
      />

      <TermYearGatekeeperModal
        open={termGateOpen && activeTab === 'timetable'}
        section="timetable"
        currentYear={effectiveYear}
        currentSemester={effectiveSemester}
        terms={availableTerms.map(
          (t): TermOptionSummary => ({
            academic_year: t.academic_year,
            semester: t.semester,
            count: t.slot_count,
            countUnit: 'คาบ',
          })
        )}
        canDismiss={hasPickedTermOnce}
        onSelectTerm={(yr, sem) => {
          setCustomYears((prev) => (prev.includes(yr) ? prev : [...prev, yr]));
          setSelectedYear(yr);
          setSelectedSemester(sem);
          setHasPickedTermOnce(true);
          setTermGateOpen(false);
          showToast(`สลับตารางสอนเป็นภาคเรียนที่ ${sem} / ปีการศึกษา ${yr} เรียบร้อย`);
        }}
        onSwitchSection={() => {
          setTermGateOpen(false);
          onNavigate('/classroom/pp5-hub');
        }}
        onClose={() => setTermGateOpen(false)}
      />
    </div>
  );
};
