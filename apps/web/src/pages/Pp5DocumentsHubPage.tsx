import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ACADEMIC_DOC_CATALOG,
  type AcademicDocType,
  type AttendancePenCode,
  calculatePp5Grade,
  distributeFormativeScore,
  normalizeThaiStudentLine,
  OBEC_8_TRAITS_LABELS,
  SCORE_RATIO_PRESETS,
} from '@obec/shared';
import {
  Archive,
  ArrowLeft,
  Award,
  BookMarked,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Edit3,
  Eraser,
  FileDown,
  FileSpreadsheet,
  FileText,
  Globe,
  Layers,
  ListOrdered,
  Loader2,
  Plus,
  Printer,
  Save,
  Search,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useSiteSettings } from '../context/SiteSettingsContext';
import {
  AcademicDocumentDto,
  apiRequest,
  SchoolCurriculumSubjectDto,
} from '../lib/apiClient';
import { generateA4PdfFromHtmlString, triggerBlobDownload } from '../lib/pdfGenerator';
import { DailyRetroactiveAttendanceModal } from '../components/classroom/DailyRetroactiveAttendanceModal';
import { WeeklyPenAttendanceModal } from '../components/classroom/WeeklyPenAttendanceModal';
import {
  downloadAuthenticatedAcademicFile,
  PP5_REPORT_MODES,
  type Pp5ExportMode,
  Pp5PrintSpoolModal,
} from '../components/classroom/Pp5PrintSpoolModal';
import {
  StudentIdQuickViewModal,
  type StudentQuickViewProfile,
} from '../components/classroom/StudentIdQuickViewModal';
import {
  TermYearGatekeeperModal,
  type TermOptionSummary,
} from '../components/classroom/TermYearGatekeeperModal';

interface ObecIndicatorBankItemDto {
  id: string;
  grade_level: string;
  level_group: string;
  learning_area: string;
  subject_focus: string;
  standard_code: string;
  code: string;
  description: string;
  indicator_type: 'ระหว่างทาง' | 'ปลายทาง';
}

interface Pp5DocumentsHubPageProps {
  initialDocId?: string;
  onNavigate?: (route: string) => void;
}

export const Pp5DocumentsHubPage: React.FC<Pp5DocumentsHubPageProps> = ({
  initialDocId,
  onNavigate,
}) => {
  const qc = useQueryClient();
  const { siteSettings, showRoomNumber, formatGrade } = useSiteSettings();

  // Master student roster picker state (by level group or single grade)
  const [rosterScopePicker, setRosterScopePicker] = useState<string>('GRADE:ม.1');
  const [selectedRosterIds, setSelectedRosterIds] = useState<string[]>([]);
  const [singleStudentPickId, setSingleStudentPickId] = useState<string>('');

  // Hub filters (defaults directly to active current school semester & academic year — no blocking popup!)
  const [searchQ, setSearchQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('2569');
  const [semesterFilter, setSemesterFilter] = useState<string>('1');
  const [customYears, setCustomYears] = useState<string[]>([]);
  const [hasUserChangedTerm, setHasUserChangedTerm] = useState<boolean>(false);
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [groupByAcademicYear, setGroupByAcademicYear] = useState<boolean>(true);
  const [termGateOpen, setTermGateOpen] = useState<boolean>(false);
  const [hasPickedTermOnce, setHasPickedTermOnce] = useState<boolean>(true);

  // Active editor state
  const [editingDoc, setEditingDoc] = useState<AcademicDocumentDto | null>(null);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [weeklyModalOpen, setWeeklyModalOpen] = useState(false);
  const [printModal, setPrintModal] = useState<{
    open: boolean;
    docId: string;
    title: string;
    mode: Pp5ExportMode;
    openShare?: boolean;
  }>({ open: false, docId: '', title: '', mode: 'FULL_PP5', openShare: false });
  const [pdfDownloadingKey, setPdfDownloadingKey] = useState<string>('');
  const [showTraitsGrid, setShowTraitsGrid] = useState<boolean>(false);
  const [autoSyncIndicatorsOnRatioChange, setAutoSyncIndicatorsOnRatioChange] = useState<boolean>(true);
  const [obecBrowserOpen, setObecBrowserOpen] = useState<boolean>(false);
  const [obecFilterGrade, setObecFilterGrade] = useState<string>('ป.5');
  const [obecFilterArea, setObecFilterArea] = useState<string>('ALL');
  const [obecFilterType, setObecFilterType] = useState<'ALL' | 'ระหว่างทาง' | 'ปลายทาง'>('ALL');
  const [obecSearchQ, setObecSearchQ] = useState<string>('');
  const [obecSelectedIds, setObecSelectedIds] = useState<string[]>([]);
  const [obecApplyMode, setObecApplyMode] = useState<'replace' | 'append'>('replace');
  const [quickViewStudent, setQuickViewStudent] = useState<StudentQuickViewProfile | null>(null);
  const [createWizardOpen, setCreateWizardOpen] = useState(false);
  const [wizardForm, setWizardForm] = useState({
    grade_level: 'ป.6',
    room_number: '1',
    semester: '1',
    academic_year: '2569',
    subject_code: '',
    subject_name: '',
    learning_area: 'วิทยาศาสตร์และเทคโนโลยี',
    subject_kind: 'CORE' as 'CORE' | 'ADDITIONAL' | 'ACTIVITY',
    credits: 1.0,
    total_hours: 40,
    autoPullRoster: true,
  });
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  const handleQuickPdfDownload = async (
    docId: string,
    fallbackTitle: string,
    mode: Pp5ExportMode
  ) => {
    const key = `${docId}:${mode}`;
    setPdfDownloadingKey(key);
    try {
      const res = await apiRequest<{ ok: boolean; html: string; file_base_name?: string }>(
        `/academic-docs/${docId}/export/html?mode=${mode}`
      );
      const out = await generateA4PdfFromHtmlString(
        res.html,
        `${res.file_base_name || fallbackTitle}.pdf`
      );
      triggerBlobDownload(out.blob, out.file.name);
      showToast(`สร้างและดาวน์โหลดไฟล์ PDF (${out.pageCount} หน้า A4) สำเร็จ!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'สร้างไฟล์ PDF ไม่สำเร็จ');
    } finally {
      setPdfDownloadingKey('');
    }
  };

  const docsQuery = useQuery({
    queryKey: ['academic-docs-list'],
    queryFn: () =>
      apiRequest<{ ok: boolean; availableYears?: string[]; items: AcademicDocumentDto[] }>(
        '/academic-docs'
      ),
  });

  const schoolConfigQuery = useQuery({
    queryKey: ['academic-school-config'],
    staleTime: 60_000,
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        config: { academic_year: string; semester: string };
      }>('/school-academic/config'),
  });

  const activeSchoolYear = schoolConfigQuery.data?.config?.academic_year || '2569';
  const activeSchoolSemester = schoolConfigQuery.data?.config?.semester || '1';

  useEffect(() => {
    if (schoolConfigQuery.data?.config && !hasUserChangedTerm) {
      const yr = schoolConfigQuery.data.config.academic_year || '2569';
      const sem = schoolConfigQuery.data.config.semester || '1';
      setYearFilter(yr);
      setSemesterFilter(sem);
      setWizardForm((p) => ({ ...p, academic_year: yr, semester: sem }));
    }
  }, [schoolConfigQuery.data?.config, hasUserChangedTerm]);

  const deduplicateDocsMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        mergedGroupsCount: number;
        removedDocIds: string[];
        relinkedSlotCount: number;
        mergedSummaries: string[];
        totalDocsRemaining: number;
      }>('/academic-docs/deduplicate', { method: 'POST' }),
    onSuccess: async (res) => {
      await invalidateDocs();
      await qc.invalidateQueries({ queryKey: ['teacher-timetable'] });
      if (res.mergedGroupsCount > 0) {
        showToast(
          `รวมเล่ม ปพ.5 ซ้ำซ้อนสำเร็จ ${res.mergedGroupsCount} รายวิชา (ลดเล่มซ้ำ ${res.removedDocIds.length} เล่ม · เชื่อมตารางสอน ${res.relinkedSlotCount} คาบ)`
        );
      } else {
        showToast('ตรวจสอบแล้ว: ไม่พบเล่ม ปพ.5 ซ้ำซ้อน (ทุกรายวิชา = 1 เล่ม/ชั้น/เทอม เรียบร้อย!)');
      }
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ตรวจสอบเล่มซ้ำไม่สำเร็จ'),
  });

  const curriculumQuery = useQuery({
    queryKey: ['school-curriculum-subjects'],
    queryFn: () =>
      apiRequest<{ ok: boolean; items: SchoolCurriculumSubjectDto[] }>(
        '/school-academic/curriculum'
      ),
  });

  const masterRosterQuery = useQuery({
    queryKey: ['master-directory-overview-for-pp5'],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        grades: string[];
        students: Array<{
          id: string;
          student_code: string;
          national_id?: string;
          prefix?: string;
          first_name?: string;
          last_name?: string;
          full_name: string;
          gender?: 'M' | 'F';
          birth_date_th?: string;
          grade_level: string;
          room_number: string;
          student_number: number;
          academic_year?: string;
          address?: string;
          phone?: string;
          guardian_phone?: string;
          photo_url?: string;
          status: string;
        }>;
      }>('/master-directory/overview'),
  });

  // Auto-Fetch OBEC Core Curriculum indicators matching the currently opened ปพ.5 document
  const obecRecommendedQuery = useQuery({
    queryKey: [
      'obec-indicators-recommended',
      editingDoc?.grade_level || '',
      editingDoc?.learning_area || '',
      editingDoc?.subject_code || '',
      editingDoc?.subject_name || '',
    ],
    enabled: Boolean(editingDoc),
    queryFn: () => {
      const qs = new URLSearchParams();
      if (editingDoc?.grade_level) qs.set('grade_level', editingDoc.grade_level);
      if (editingDoc?.learning_area) qs.set('learning_area', editingDoc.learning_area);
      if (editingDoc?.subject_code) qs.set('subject_code', editingDoc.subject_code);
      if (editingDoc?.subject_name) qs.set('subject_name', editingDoc.subject_name);
      return apiRequest<{
        ok: boolean;
        totalCount: number;
        recommendedCount: number;
        learningAreas: string[];
        grades: string[];
        recommendedForSubject: ObecIndicatorBankItemDto[];
        items: ObecIndicatorBankItemDto[];
      }>(`/school-academic/obec-indicators?${qs.toString()}`);
    },
  });

  // Full searchable OBEC Core Curriculum indicator picker query (when modal is open)
  const obecBrowserQuery = useQuery({
    queryKey: [
      'obec-indicators-browser',
      obecFilterGrade,
      obecFilterArea,
      obecFilterType,
      obecSearchQ,
    ],
    enabled: obecBrowserOpen,
    queryFn: () => {
      const qs = new URLSearchParams();
      if (obecFilterGrade && obecFilterGrade !== 'ALL') {
        if (obecFilterGrade.startsWith('LEVEL:')) {
          qs.set('level_group', obecFilterGrade.replace('LEVEL:', ''));
        } else {
          qs.set('grade_level', obecFilterGrade);
        }
      }
      if (obecFilterArea && obecFilterArea !== 'ALL') qs.set('learning_area', obecFilterArea);
      if (obecFilterType && obecFilterType !== 'ALL') qs.set('indicator_type', obecFilterType);
      if (obecSearchQ.trim()) qs.set('q', obecSearchQ.trim());
      return apiRequest<{
        ok: boolean;
        totalCount: number;
        learningAreas: string[];
        grades: string[];
        items: ObecIndicatorBankItemDto[];
      }>(`/school-academic/obec-indicators?${qs.toString()}`);
    },
  });

  const masterStudentsActive = useMemo(
    () => (masterRosterQuery.data?.students || []).filter((s) => s.status === 'ACTIVE'),
    [masterRosterQuery.data?.students]
  );

  const pp5LevelGroups = useMemo(
    () => [
      { key: 'EARLY_CHILDHOOD', label: 'ช่วงชั้นปฐมวัย (อ.3)', grades: ['อ.3'] },
      { key: 'LOWER_PRIMARY', label: 'ช่วงชั้นประถมศึกษาตอนต้น (ป.1–ป.3)', grades: ['ป.1', 'ป.2', 'ป.3'] },
      { key: 'UPPER_PRIMARY', label: 'ช่วงชั้นประถมศึกษาตอนปลาย (ป.4–ป.6)', grades: ['ป.4', 'ป.5', 'ป.6'] },
      { key: 'LOWER_SECONDARY', label: 'ช่วงชั้นมัธยมศึกษาตอนต้น (ม.1–ม.3)', grades: ['ม.1', 'ม.2', 'ม.3'] },
    ],
    []
  );

  const gradeCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of masterStudentsActive) {
      map[s.grade_level] = (map[s.grade_level] || 0) + 1;
    }
    return map;
  }, [masterStudentsActive]);

  // Keep picker defaulted to the currently open document's grade
  useEffect(() => {
    if (editingDoc?.grade_level) {
      setRosterScopePicker(`GRADE:${editingDoc.grade_level}`);
    }
  }, [editingDoc?.id, editingDoc?.grade_level]);

  const pickerMatchedStudents = useMemo(() => {
    if (rosterScopePicker === 'ALL') return masterStudentsActive;
    if (rosterScopePicker.startsWith('LEVEL:')) {
      const lk = rosterScopePicker.replace('LEVEL:', '');
      const grp = pp5LevelGroups.find((g) => g.key === lk);
      return grp ? masterStudentsActive.filter((s) => grp.grades.includes(s.grade_level)) : [];
    }
    const g = rosterScopePicker.replace('GRADE:', '');
    return masterStudentsActive.filter((s) => s.grade_level === g);
  }, [rosterScopePicker, masterStudentsActive, pp5LevelGroups]);

  useEffect(() => {
    setSelectedRosterIds(pickerMatchedStudents.map((s) => s.id));
  }, [pickerMatchedStudents]);

  const wizardGradeCurriculum = useMemo(
    () =>
      (curriculumQuery.data?.items || []).filter(
        (c) => c.grade_level === wizardForm.grade_level
      ),
    [curriculumQuery.data, wizardForm.grade_level]
  );

  const createFromWizardMutation = useMutation({
    mutationFn: async () => {
      const isPrimary = wizardForm.grade_level.startsWith('ป.') || wizardForm.grade_level.startsWith('อ.');
      const res = await apiRequest<{
        ok: boolean;
        reusedExisting?: boolean;
        item: AcademicDocumentDto;
      }>('/academic-docs', {
        method: 'POST',
        body: JSON.stringify({
          doc_type: wizardForm.grade_level.startsWith('อ.') ? 'OB1_DEV' : 'PP5_SUBJECT',
          title_th: `ปพ.5 ${wizardForm.subject_name} ${formatGrade(wizardForm.grade_level, wizardForm.room_number)} ภาค ${wizardForm.semester}/${wizardForm.academic_year}`,
          school_name: 'โรงเรียนบ้านหาดเค็ด',
          affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
          academic_year: wizardForm.academic_year,
          semester: wizardForm.semester,
          grade_level: wizardForm.grade_level,
          room_number: wizardForm.room_number,
          subject_code: wizardForm.subject_code,
          subject_name: wizardForm.subject_name,
          learning_area: wizardForm.learning_area,
          subject_kind: wizardForm.subject_kind,
          credits: Number(wizardForm.credits) || 1,
          total_hours: Number(wizardForm.total_hours) || 40,
          teacher_name: siteSettings.footer_config.authorCredit.authorName || 'นายปิยะพันธุ์ ขันไร่',
          director_name: siteSettings.director_name_th || '',
          eval_period_mode: isPrimary ? 'YEARLY' : 'SEMESTER',
          rounding_policy: 'NO_ROUND',
          score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
          indicators: [
            { id: 'ind1', orderNo: 1, code: `${wizardForm.subject_code || 'ตชว.'} ข้อ 1`, description: 'ความรู้ความเข้าใจและหลักการสำคัญ', maxScore: 30 },
            { id: 'ind2', orderNo: 2, code: `${wizardForm.subject_code || 'ตชว.'} ข้อ 2`, description: 'ทักษะกระบวนการปฏิบัติและชิ้นงาน', maxScore: 30 },
          ],
          students: [],
          attendance_sessions: [],
        }),
      });
      if (!res.reusedExisting && wizardForm.autoPullRoster) {
        try {
          const synced = await apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
            `/academic-docs/${res.item.id}/sync-roster`,
            {
              method: 'POST',
              body: JSON.stringify({
                grade_level: wizardForm.grade_level,
                room_number: wizardForm.room_number,
                mode: 'merge',
              }),
            }
          );
          return { doc: synced.item, reusedExisting: false };
        } catch {
          return { doc: res.item, reusedExisting: false };
        }
      }
      return { doc: res.item, reusedExisting: Boolean(res.reusedExisting) };
    },
    onSuccess: async ({ doc: createdDoc, reusedExisting }) => {
      setCreateWizardOpen(false);
      await invalidateDocs();
      setEditingDoc(createdDoc);
      showToast(
        reusedExisting
          ? `พบเล่ม ปพ.5 "${createdDoc.title_th}" ในภาคเรียนนี้แล้ว เปิดเล่มเดิมให้ทันที (ไม่สร้างซ้ำ)`
          : `สร้างเล่ม "${createdDoc.title_th}" (ดึงนักเรียน ${createdDoc.students.length} คน) สำเร็จ!`
      );
    },
  });

  useEffect(() => {
    if (!initialDocId || !docsQuery.data?.items) return;
    const found = docsQuery.data.items.find((d) => d.id === initialDocId);
    if (found) setEditingDoc(found);
  }, [initialDocId, docsQuery.data]);

  const invalidateDocs = async () => {
    await qc.invalidateQueries({ queryKey: ['academic-docs-list'] });
  };

  const createDocMutation = useMutation({
    mutationFn: (docType: AcademicDocType) => {
      const meta = ACADEMIC_DOC_CATALOG.find((c) => c.type === docType);
      const isOb = docType.startsWith('OB');
      return apiRequest<{ ok: boolean; item: AcademicDocumentDto }>('/academic-docs', {
        method: 'POST',
        body: JSON.stringify({
          doc_type: docType,
          title_th: `${meta?.code || docType} ${isOb ? 'อ.3/1' : 'ม.1/1'} ภาค 2/2569`,
          school_name: 'โรงเรียนบ้านหาดเค็ด',
          affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
          academic_year: '2569',
          semester: '2',
          grade_level: isOb ? 'อ.3' : 'ม.1',
          room_number: '1',
          subject_code: isOb ? '' : 'ว21202',
          subject_name: isOb ? 'พัฒนาการ 4 ด้านปฐมวัย' : 'วิทยาการคำนวณ (ว)',
          learning_area: isOb ? 'ปฐมวัย' : 'วิทยาศาสตร์และเทคโนโลยี',
          subject_kind: 'ADDITIONAL',
          credits: 0.5,
          total_hours: 20,
          teacher_name: siteSettings.footer_config.authorCredit.authorName || 'นายปิยะพันธุ์ ขันไร่',
          director_name: siteSettings.director_name_th || '',
          eval_period_mode: 'SEMESTER',
          rounding_policy: 'NO_ROUND',
          score_ratio: { formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 },
          indicators: [
            { id: 'ind1', orderNo: 1, code: 'ตัวชี้วัดที่ 1', description: 'ความรู้ความเข้าใจและการประยุกต์ใช้', maxScore: 30 },
            { id: 'ind2', orderNo: 2, code: 'ตัวชี้วัดที่ 2', description: 'ทักษะกระบวนการปฏิบัติและชิ้นงาน', maxScore: 30 },
          ],
          students: [],
          attendance_sessions: [],
        }),
      });
    },
    onSuccess: async (res) => {
      await invalidateDocs();
      setEditingDoc(res.item);
      showToast(`สร้างเอกสารใหม่ "${res.item.title_th}" แล้วค่ะ`);
    },
  });

  const saveDocMutation = useMutation({
    mutationFn: (doc: AcademicDocumentDto) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(`/academic-docs/${doc.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title_th: doc.title_th,
          school_name: doc.school_name,
          affiliation: doc.affiliation,
          academic_year: doc.academic_year,
          semester: doc.semester,
          grade_level: doc.grade_level,
          room_number: doc.room_number,
          subject_code: doc.subject_code,
          subject_name: doc.subject_name,
          learning_area: doc.learning_area,
          subject_kind: doc.subject_kind,
          credits: Number(doc.credits) || 0,
          total_hours: Number(doc.total_hours) || 20,
          teacher_name: doc.teacher_name,
          head_dept_name: doc.head_dept_name,
          registrar_name: doc.registrar_name || '',
          academic_head_name: doc.academic_head_name || '',
          director_name: doc.director_name,
          eval_period_mode: doc.eval_period_mode,
          rounding_policy: doc.rounding_policy,
          score_ratio: doc.score_ratio,
          indicators: doc.indicators,
          students: doc.students,
          attendance_sessions: doc.attendance_sessions,
        }),
      }),
    onSuccess: async (res) => {
      setEditingDoc(res.item);
      await invalidateDocs();
      showToast(`บันทึกเอกสารเรียบร้อย (ความสำเร็จ ${res.item.completion_pct}%)`);
    },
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
      setEditingDoc(res.item);
      await invalidateDocs();
    },
  });

  const saveDayAttMutation = useMutation({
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
      setEditingDoc(res.item);
      await invalidateDocs();
      showToast('บันทึก/แก้ไขเช็คชื่อเรียบร้อยแล้ว!');
    },
  });

  const deleteDayAttMutation = useMutation({
    mutationFn: (payload: { docId: string; date: string }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${payload.docId}/attendance-day/${payload.date}`,
        { method: 'DELETE' }
      ),
    onSuccess: async (res) => {
      setEditingDoc(res.item);
      await invalidateDocs();
      showToast('ลบวันที่เช็คชื่อเรียบร้อย');
    },
  });

  const autoGenAttMutation = useMutation({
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
      setEditingDoc(res.item);
      await invalidateDocs();
      showToast(
        `สร้างวันเช็คชื่ออัตโนมัติตามตารางสอนเพิ่ม ${res.addedSessions} คาบ (รวม ${res.totalSessions} คาบ) เรียบร้อย!`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'สร้างวันเช็คชื่ออัตโนมัติไม่สำเร็จ'),
  });

  const syncMasterRosterMutation = useMutation({
    mutationFn: (payload: {
      docId: string;
      grade?: string;
      room?: string;
      levelGroup?: string;
      studentIds?: string[];
      mode: 'merge' | 'replace';
    }) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto; addedCount: number; totalStudents: number }>(
        `/academic-docs/${payload.docId}/sync-roster`,
        {
          method: 'POST',
          body: JSON.stringify({
            grade_level: payload.grade,
            room_number: payload.room,
            level_group: payload.levelGroup,
            student_ids: payload.studentIds,
            mode: payload.mode,
          }),
        }
      ),
    onSuccess: async (res) => {
      setEditingDoc(res.item);
      await invalidateDocs();
      showToast(
        `ดึงรายชื่อจากฐานข้อมูลโรงเรียนสำเร็จ! เพิ่มใหม่ ${res.addedCount} คน (รวม ${res.totalStudents} คน)`
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ไม่พบรายชื่อนักเรียนชั้นนี้ในฐานข้อมูลโรงเรียน'),
  });

  const genPp6Mutation = useMutation({
    mutationFn: (docId: string) =>
      apiRequest<{ ok: boolean; item: AcademicDocumentDto }>(
        `/academic-docs/${docId}/generate-pp6`,
        { method: 'POST' }
      ),
    onSuccess: async (res) => {
      await invalidateDocs();
      showToast(`สร้างร่าง "${res.item.title_th}" เข้าคลังเอกสารแล้ว!`);
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) =>
      apiRequest(`/academic-docs/${docId}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidateDocs();
      showToast('ลบเอกสารออกจากคลังแล้ว');
    },
  });

  const allDocs = docsQuery.data?.items || [];

  const availableYears = useMemo(() => {
    const activeNum = Number(activeSchoolYear) || 2569;
    const set = new Set<string>([
      activeSchoolYear,
      String(activeNum + 1),
      ...customYears,
      ...(yearFilter !== 'ALL' ? [yearFilter] : []),
      ...allDocs.map((d) => String(d.academic_year || '').trim()).filter(Boolean),
    ]);
    return Array.from(set).sort((a, b) => Number(b) - Number(a) || b.localeCompare(a));
  }, [allDocs, activeSchoolYear, customYears, yearFilter]);

  const dropdownYears = useMemo(() => {
    const activeNum = Number(activeSchoolYear) || 2569;
    const futureSpan = Array.from({ length: 7 }, (_, i) => String(activeNum - 1 + i));
    const set = new Set<string>([...availableYears, ...futureSpan]);
    return Array.from(set).sort((a, b) => Number(b) - Number(a) || b.localeCompare(a));
  }, [availableYears, activeSchoolYear]);

  const pp5TermOptions = useMemo<TermOptionSummary[]>(() => {
    const map = new Map<string, TermOptionSummary>();
    for (const d of allDocs) {
      const y = String(d.academic_year || '2569').trim();
      const s = String(d.semester || '1').trim();
      const k = `${y}-${s}`;
      const cur = map.get(k) || { academic_year: y, semester: s, count: 0, countUnit: 'เล่ม' };
      cur.count += 1;
      map.set(k, cur);
    }
    return Array.from(map.values());
  }, [allDocs]);

  const availableGrades = useMemo(() => {
    const order = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];
    const set = new Set<string>(allDocs.map((d) => d.grade_level).filter(Boolean));
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [allDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return allDocs.filter((d) => {
      if (typeFilter !== 'ALL' && d.doc_type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (yearFilter !== 'ALL' && String(d.academic_year || '').trim() !== yearFilter) return false;
      if (semesterFilter !== 'ALL' && String(d.semester || '').trim() !== semesterFilter) return false;
      if (gradeFilter !== 'ALL' && d.grade_level !== gradeFilter) return false;
      if (
        q &&
        !d.title_th.toLowerCase().includes(q) &&
        !d.subject_name.toLowerCase().includes(q) &&
        !d.subject_code.toLowerCase().includes(q) &&
        !d.grade_level.toLowerCase().includes(q) &&
        !d.academic_year.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allDocs, searchQ, typeFilter, statusFilter, yearFilter, semesterFilter, gradeFilter]);

  const archiveYearGroups = useMemo(() => {
    const yearMap = new Map<
      string,
      {
        year: string;
        total: number;
        semesters: Map<string, AcademicDocumentDto[]>;
      }
    >();
    for (const d of filteredDocs) {
      const yr = String(d.academic_year || '2569').trim();
      const sem = String(d.semester || '1').trim();
      let yg = yearMap.get(yr);
      if (!yg) {
        yg = { year: yr, total: 0, semesters: new Map() };
        yearMap.set(yr, yg);
      }
      yg.total += 1;
      const list = yg.semesters.get(sem) || [];
      list.push(d);
      yg.semesters.set(sem, list);
    }
    return Array.from(yearMap.values())
      .sort((a, b) => b.year.localeCompare(a.year))
      .map((yg) => ({
        year: yg.year,
        total: yg.total,
        semesters: Array.from(yg.semesters.entries())
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([semester, docs]) => ({ semester, docs })),
      }));
  }, [filteredDocs]);

  const existingWizardMatch = useMemo(() => {
    const nc = wizardForm.subject_code.replace(/\s+/g, '').trim().toLowerCase();
    const nn = wizardForm.subject_name.replace(/\s+/g, '').trim().toLowerCase();
    if (!nc && !nn) return null;
    return (
      allDocs.find((d) => {
        if (d.doc_type !== 'PP5_SUBJECT' && d.doc_type !== 'OB1_DEV') return false;
        if (String(d.academic_year || '').trim() !== String(wizardForm.academic_year || '').trim()) {
          return false;
        }
        if (String(d.semester || '').trim() !== String(wizardForm.semester || '').trim()) {
          return false;
        }
        if (d.grade_level !== wizardForm.grade_level) return false;
        const dc = d.subject_code.replace(/\s+/g, '').trim().toLowerCase();
        const dn = d.subject_name.replace(/\s+/g, '').trim().toLowerCase();
        if (nc && dc && nc === dc) return true;
        return Boolean(nn && dn && nn === dn);
      }) || null
    );
  }, [
    allDocs,
    wizardForm.academic_year,
    wizardForm.semester,
    wizardForm.grade_level,
    wizardForm.subject_code,
    wizardForm.subject_name,
  ]);

  const handleBulkAddStudents = () => {
    if (!editingDoc || !bulkPasteText.trim()) return;
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const startNo = editingDoc.students.length + 1;
    const added = lines.map((line, idx) => {
      const parsed = normalizeThaiStudentLine(line);
      return {
        id: `stu-${Date.now()}-${idx}`,
        no: startNo + idx,
        studentCode: parsed.studentCode,
        fullName: parsed.fullName,
        attendedHours: editingDoc.total_hours || 20,
        indicatorScores: Object.fromEntries(editingDoc.indicators.map((i) => [i.id, 0])),
        formativeScore: 0,
        midtermScore: 0,
        finalScore: 0,
        specialStatus: '' as const,
        retest1: '',
        retest2: '',
        finalAfterRetest: '',
        traitsScores: [3, 3, 3, 3, 3, 3, 3, 3],
        rtwLevel: 3,
        note: '',
      };
    });
    setEditingDoc({ ...editingDoc, students: [...editingDoc.students, ...added] });
    setBulkPasteText('');
    showToast(`เพิ่มรายชื่อนักเรียน ${added.length} คนเรียบร้อย (แปลงคำนำหน้าคำเต็มแล้ว)`);
  };

  const handleCopyStudentsFromLatestDoc = () => {
    if (!editingDoc) return;
    const donor = allDocs.find((d) => d.id !== editingDoc.id && d.students.length > 0);
    if (!donor) {
      showToast('ยังไม่พบเอกสารเดิมที่มีรายชื่อนักเรียน');
      return;
    }
    const cloned = donor.students.map((s, idx) => ({
      ...s,
      id: `stu-copy-${Date.now()}-${idx}`,
      no: idx + 1,
      attendedHours: editingDoc.total_hours || 20,
      indicatorScores: Object.fromEntries(editingDoc.indicators.map((i) => [i.id, 0])),
      formativeScore: 0,
      midtermScore: 0,
      finalScore: 0,
    }));
    setEditingDoc({ ...editingDoc, students: cloned });
    showToast(`ดึงรายชื่อ ${cloned.length} คนจาก "${donor.title_th}" สำเร็จ!`);
  };

  // Detect whether current indicators are generic default placeholders
  const isGenericPlaceholderIndicators = (
    indicators: AcademicDocumentDto['indicators']
  ): boolean => {
    if (!indicators || indicators.length === 0) return true;
    return indicators.every(
      (ind) =>
        /^(ตัวชี้วัด|ตชว\.|ข้อ\s*\d|ind)/i.test((ind.code || '').trim()) ||
        (ind.code || '').includes('ข้อ 1') ||
        (ind.code || '').includes('ข้อ 2') ||
        (ind.description || '').includes('คำอธิบายตัวชี้วัด/ผลการเรียนรู้')
    );
  };

  // Build StudentQuickViewProfile from a ปพ.5 student row enriched with Master Roster DB
  const buildQuickViewFromDocStudent = (
    stu: AcademicDocumentDto['students'][number],
    doc: AcademicDocumentDto
  ): StudentQuickViewProfile => {
    const codeNorm = (stu.studentCode || '').trim();
    const nameNorm = (stu.fullName || '').replace(/\s+/g, '').trim();
    const matched = (masterRosterQuery.data?.students || []).find(
      (m) =>
        (codeNorm && m.student_code === codeNorm) ||
        (nameNorm && m.full_name.replace(/\s+/g, '').trim() === nameNorm)
    );
    return {
      id: matched?.id || stu.id,
      student_code: matched?.student_code || stu.studentCode || '-',
      full_name: matched?.full_name || stu.fullName || '-',
      prefix: matched?.prefix,
      first_name: matched?.first_name,
      last_name: matched?.last_name,
      gender: matched?.gender,
      national_id: matched?.national_id,
      birth_date_th: matched?.birth_date_th,
      grade_level: matched?.grade_level || doc.grade_level,
      room_number: matched?.room_number || doc.room_number,
      student_number: stu.no || matched?.student_number,
      academic_year: matched?.academic_year || doc.academic_year,
      status: matched?.status || 'ACTIVE',
      address: matched?.address,
      phone: matched?.phone,
      guardian_phone: matched?.guardian_phone,
      photo_url: matched?.photo_url,
    };
  };

  const docQuickViewList = useMemo<StudentQuickViewProfile[]>(() => {
    if (!editingDoc) return [];
    return editingDoc.students.map((s) => buildQuickViewFromDocStudent(s, editingDoc));
  }, [editingDoc, masterRosterQuery.data?.students]);

  const applyObecItemsToDoc = (
    items: ObecIndicatorBankItemDto[],
    targetFormative: number,
    mode: 'replace' | 'append' = 'replace',
    overrideRatio?: { formative: number; midterm: number; final: number }
  ) => {
    if (!editingDoc) return;
    const baseList = mode === 'append' ? [...editingDoc.indicators] : [];
    const existingCodes = new Set(baseList.map((b) => b.code.trim()));
    const incoming = items
      .filter((it) => mode === 'replace' || !existingCodes.has(it.code.trim()))
      .map((it, idx) => ({
        id: `ind-obec-${it.id}-${idx + 1}`,
        orderNo: baseList.length + idx + 1,
        code: it.code,
        description: `[${it.indicator_type}] ${it.description}`,
        maxScore: 0,
      }));
    const merged = [...baseList, ...incoming].map((ind, idx) => ({
      ...ind,
      orderNo: idx + 1,
    }));
    const splits = distributeFormativeScore(Math.max(0, targetFormative), merged.length);
    const finalIndicators = merged.map((ind, idx) => ({
      ...ind,
      maxScore: splits[idx] ?? 0,
    }));
    const nextStudents = editingDoc.students.map((stu) => {
      const nextScores: Record<string, number> = {};
      for (const ind of finalIndicators) {
        nextScores[ind.id] = Number(stu.indicatorScores?.[ind.id] || 0);
      }
      return { ...stu, indicatorScores: nextScores };
    });

    setEditingDoc({
      ...editingDoc,
      score_ratio: overrideRatio
        ? {
            ...editingDoc.score_ratio,
            formative: overrideRatio.formative,
            midterm: overrideRatio.midterm,
            final: overrideRatio.final,
          }
        : editingDoc.score_ratio,
      indicators: finalIndicators,
      students: nextStudents,
    });

    showToast(
      `ดึงตัวชี้วัดหลักสูตรแกนกลาง สพฐ. ${finalIndicators.length} ข้อ · แบ่งคะแนน ${splits.join('+')} = ${targetFormative} คะแนน เรียบร้อย!`
    );
  };

  const handleScoreRatioChangeWithSync = (
    nextRatio: { formative: number; midterm: number; final: number },
    forceAutoFetchIfGeneric = true
  ) => {
    if (!editingDoc) return;
    const updatedRatio = {
      ...editingDoc.score_ratio,
      formative: nextRatio.formative,
      midterm: nextRatio.midterm,
      final: nextRatio.final,
    };

    if (!autoSyncIndicatorsOnRatioChange) {
      setEditingDoc({ ...editingDoc, score_ratio: updatedRatio });
      return;
    }

    const recommended = obecRecommendedQuery.data?.recommendedForSubject || [];
    const fallbackAll = obecRecommendedQuery.data?.items || [];
    const pool = recommended.length > 0 ? recommended : fallbackAll;

    if (
      forceAutoFetchIfGeneric &&
      isGenericPlaceholderIndicators(editingDoc.indicators) &&
      pool.length > 0
    ) {
      const idealCount = Math.min(
        pool.length,
        Math.max(4, Math.min(6, Math.round(Math.max(40, nextRatio.formative) / 14)))
      );
      applyObecItemsToDoc(pool.slice(0, idealCount), nextRatio.formative, 'replace', nextRatio);
      return;
    }

    if (editingDoc.indicators.length > 0) {
      const splits = distributeFormativeScore(
        Math.max(0, nextRatio.formative),
        editingDoc.indicators.length
      );
      const rescaled = editingDoc.indicators.map((ind, idx) => ({
        ...ind,
        orderNo: idx + 1,
        maxScore: splits[idx] ?? 0,
      }));
      setEditingDoc({
        ...editingDoc,
        score_ratio: updatedRatio,
        indicators: rescaled,
      });
      showToast(
        `ปรับสัดส่วน ${nextRatio.formative}:${nextRatio.midterm}:${nextRatio.final} และแบ่งคะแนนตัวชี้วัด ${rescaled.length} ข้อ (${splits.join('+')} = ${nextRatio.formative}) อัตโนมัติแล้ว!`
      );
      return;
    }

    setEditingDoc({ ...editingDoc, score_ratio: updatedRatio });
  };

  const handleRebalanceCurrentIndicators = (overrideIndicators?: AcademicDocumentDto['indicators']) => {
    if (!editingDoc) return;
    const targetList = overrideIndicators || editingDoc.indicators;
    if (targetList.length === 0) return;
    const targetTotal = Math.max(0, Number(editingDoc.score_ratio.formative) || 0);
    const splits = distributeFormativeScore(targetTotal, targetList.length);
    const next = targetList.map((ind, idx) => ({
      ...ind,
      orderNo: idx + 1,
      maxScore: splits[idx] ?? 0,
    }));
    setEditingDoc({ ...editingDoc, indicators: next });
    showToast(
      `จัดแบ่งคะแนนตัวชี้วัด ${next.length} ข้อให้ลงตัว ${splits.join('+')} = ${targetTotal} คะแนนแล้ว!`
    );
  };

  const openObecIndicatorBrowser = () => {
    if (!editingDoc) return;
    setObecFilterGrade(editingDoc.grade_level || 'ป.5');
    setObecFilterArea(editingDoc.learning_area || 'ALL');
    setObecFilterType('ALL');
    setObecSearchQ('');
    const preRec = obecRecommendedQuery.data?.recommendedForSubject || [];
    const defaultCount = Math.min(preRec.length, 5);
    setObecSelectedIds(preRec.slice(0, defaultCount).map((i) => i.id));
    setObecApplyMode('replace');
    setObecBrowserOpen(true);
  };

  // =========================================================================
  // VIEW B: ACTIVE DOCUMENT EDITOR WORKBENCH (ปพ.5 & อบ.)
  // =========================================================================
  if (editingDoc) {
    const indTotalMax = editingDoc.indicators.reduce((s, i) => s + (i.maxScore || 0), 0);
    const totalHours = Math.max(1, editingDoc.total_hours || 20);

    return (
      <div className="space-y-5 text-xs">
        {toast && (
          <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toast}</span>
          </div>
        )}

        {/* Top Sticky Editor Command Bar */}
        <div className="rounded-[24px] border border-indigo-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="px-3 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" /> ศูนย์เอกสาร
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {editingDoc.title_th}
                </h1>
                <div className="flex items-center gap-2 mt-1">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                    ความสำเร็จ {editingDoc.completion_pct}%
                  </span>
                  <div className="w-32 sm:w-48 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-emerald-500 transition-all"
                      style={{ width: `${editingDoc.completion_pct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setDailyModalOpen(true)}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 text-white font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer hover:brightness-105"
              >
                <CalendarCheck className="w-4 h-4" /> เช็คชื่อรายวัน / ย้อนหลัง
              </button>

              <button
                type="button"
                onClick={() => setWeeklyModalOpen(true)}
                className="px-3.5 py-2 rounded-full border-2 border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-extrabold inline-flex items-center gap-1.5 cursor-pointer hover:bg-emerald-100"
              >
                <CalendarDays className="w-4 h-4" /> ปากการายสัปดาห์
              </button>

              <button
                type="button"
                onClick={() =>
                  setPrintModal({
                    open: true,
                    docId: editingDoc.id,
                    title: editingDoc.title_th,
                    mode: 'FULL_PP5',
                  })
                }
                className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" /> พิมพ์ A4 (Spooling / PDF)
              </button>

              <button
                type="button"
                disabled={saveDocMutation.isPending}
                onClick={() => saveDocMutation.mutate(editingDoc)}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saveDocMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกเอกสาร'}
              </button>
            </div>
          </div>

          {/* PDPA Banner */}
          <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-4 py-2.5 text-[11.5px] text-amber-950 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <b>ข้อมูลนักเรียนเป็นข้อมูลส่วนบุคคล (PDPA)</b> — ครูผู้สอนเป็นผู้ควบคุมข้อมูล: กรอกเท่าที่จำเป็นต่อเอกสาร ปพ.4–8 และจัดเก็บอย่างปลอดภัยในบัญชี KRUPOCK.COM ของโรงเรียนบ้านหาดเค็ดเท่านั้น
            </span>
          </div>

          {/* Section 1: Metadata Grid (Screenshot 4) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-bold">โรงเรียน</span>
              <input
                value={editingDoc.school_name}
                onChange={(e) => setEditingDoc({ ...editingDoc, school_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1 lg:col-span-2">
              <span className="font-bold">สังกัด / เขตพื้นที่</span>
              <input
                value={editingDoc.affiliation}
                onChange={(e) => setEditingDoc({ ...editingDoc, affiliation: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">ปีการศึกษา</span>
              <input
                value={editingDoc.academic_year}
                onChange={(e) => setEditingDoc({ ...editingDoc, academic_year: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">ภาคเรียนที่</span>
              <input
                value={editingDoc.semester}
                onChange={(e) => setEditingDoc({ ...editingDoc, semester: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold">{showRoomNumber ? 'ระดับชั้น / ห้อง' : 'ระดับชั้น (ดึงจากฐานข้อมูล)'}</span>
              <div className="flex gap-1.5">
                <select
                  value={editingDoc.grade_level}
                  onChange={(e) => setEditingDoc({ ...editingDoc, grade_level: e.target.value })}
                  className={`${showRoomNumber ? 'w-2/3' : 'w-full'} rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-bold`}
                >
                  {pp5LevelGroups.map((grp) => (
                    <optgroup key={grp.key} label={grp.label}>
                      {grp.grades.map((g) => (
                        <option key={g} value={g}>
                          ชั้น {g} ({gradeCountMap[g] ?? 0} คน)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {showRoomNumber && (
                  <input
                    value={editingDoc.room_number}
                    onChange={(e) => setEditingDoc({ ...editingDoc, room_number: e.target.value })}
                    placeholder="1"
                    className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-center"
                  />
                )}
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-bold">ครูผู้สอน / ประจำชั้น</span>
              <input
                value={editingDoc.teacher_name}
                onChange={(e) => setEditingDoc({ ...editingDoc, teacher_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">นายทะเบียน</span>
              <input
                value={editingDoc.registrar_name || ''}
                onChange={(e) => setEditingDoc({ ...editingDoc, registrar_name: e.target.value })}
                placeholder="ตั้งค่าจากหลังบ้านหรือกรอกเอง"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">หัวหน้าฝ่ายวิชาการ</span>
              <input
                value={editingDoc.academic_head_name || ''}
                onChange={(e) =>
                  setEditingDoc({ ...editingDoc, academic_head_name: e.target.value })
                }
                placeholder="ตั้งค่าจากหลังบ้านหรือกรอกเอง"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">ผู้อำนวยการ</span>
              <input
                value={editingDoc.director_name}
                onChange={(e) => setEditingDoc({ ...editingDoc, director_name: e.target.value })}
                placeholder="เว้นว่างไว้กรอกภายหลังได้"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">รายวิชา</span>
              <input
                value={editingDoc.subject_name}
                onChange={(e) => setEditingDoc({ ...editingDoc, subject_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">รหัสวิชา</span>
              <input
                value={editingDoc.subject_code}
                onChange={(e) => setEditingDoc({ ...editingDoc, subject_code: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
              />
            </label>

            <label className="space-y-1">
              <span className="font-bold">หน่วยกิต</span>
              <input
                type="number"
                step="0.5"
                value={editingDoc.credits}
                onChange={(e) =>
                  setEditingDoc({ ...editingDoc, credits: Number(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">เวลาเรียนเต็ม (ชม.)</span>
              <input
                type="number"
                value={editingDoc.total_hours}
                onChange={(e) =>
                  setEditingDoc({ ...editingDoc, total_hours: Number(e.target.value) || 20 })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">สัดส่วนระหว่างเรียน</span>
              <input
                type="number"
                value={editingDoc.score_ratio.formative}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  handleScoreRatioChangeWithSync(
                    {
                      formative: val,
                      midterm: editingDoc.score_ratio.midterm,
                      final: editingDoc.score_ratio.final,
                    },
                    false
                  );
                }}
                className="w-full rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 px-3 py-2 font-black text-indigo-700 dark:text-indigo-300"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">สัดส่วนกลางภาค</span>
              <input
                type="number"
                value={editingDoc.score_ratio.midterm}
                onChange={(e) =>
                  setEditingDoc({
                    ...editingDoc,
                    score_ratio: { ...editingDoc.score_ratio, midterm: Number(e.target.value) || 0 },
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">สัดส่วนปลายภาค</span>
              <input
                type="number"
                value={editingDoc.score_ratio.final}
                onChange={(e) =>
                  setEditingDoc({
                    ...editingDoc,
                    score_ratio: { ...editingDoc.score_ratio, final: Number(e.target.value) || 0 },
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
              />
            </label>
          </div>

          {/* Interactive Score-Ratio Preset Strip + Auto-Fetch OBEC Indicators Control */}
          {(() => {
            const ratioSum =
              Number(editingDoc.score_ratio.formative || 0) +
              Number(editingDoc.score_ratio.midterm || 0) +
              Number(editingDoc.score_ratio.final || 0);
            const recCount =
              obecRecommendedQuery.data?.recommendedForSubject?.length ||
              obecRecommendedQuery.data?.items?.length ||
              0;
            return (
              <div className="rounded-2xl border-2 border-indigo-200/90 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/90 via-sky-50/70 to-emerald-50/80 dark:from-indigo-950/40 dark:via-slate-900 dark:to-emerald-950/30 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-black text-indigo-900 dark:text-indigo-200">
                      <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
                      เลือกสัดส่วนคะแนนมาตรฐาน สพฐ. (คลิกเพื่อ Auto-Fetch ตัวชี้วัด &amp; แบ่งคะแนนทันที)
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                        ratioSum === 100
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
                      }`}
                    >
                      รวม {editingDoc.score_ratio.formative}:{editingDoc.score_ratio.midterm}:
                      {editingDoc.score_ratio.final} = {ratioSum}/100{' '}
                      {ratioSum === 100 ? '✓' : '⚠ ควรรวม 100'}
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSyncIndicatorsOnRatioChange}
                      onChange={(e) => setAutoSyncIndicatorsOnRatioChange(e.target.checked)}
                      className="rounded accent-indigo-600"
                    />
                    <span>Auto-Fetch &amp; แบ่งคะแนนตัวชี้วัดอัตโนมัติเมื่อปรับสัดส่วน</span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {SCORE_RATIO_PRESETS.map((p) => {
                    const isActive =
                      editingDoc.score_ratio.formative === p.formative &&
                      editingDoc.score_ratio.midterm === p.midterm &&
                      editingDoc.score_ratio.final === p.final;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() =>
                          handleScoreRatioChangeWithSync(
                            {
                              formative: p.formative,
                              midterm: p.midterm,
                              final: p.final,
                            },
                            true
                          )
                        }
                        className={`px-3 py-1.5 rounded-full text-[11px] font-black border transition cursor-pointer ${
                          isActive
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-indigo-200 dark:border-slate-700 hover:bg-indigo-50'
                        }`}
                      >
                        {p.shortCode || `${p.formative}:${p.midterm}:${p.final}`}
                      </button>
                    );
                  })}

                  <div className="flex-1" />

                  <button
                    type="button"
                    onClick={() => {
                      const pool =
                        (obecRecommendedQuery.data?.recommendedForSubject?.length || 0) > 0
                          ? obecRecommendedQuery.data!.recommendedForSubject
                          : obecRecommendedQuery.data?.items || [];
                      if (pool.length === 0) {
                        openObecIndicatorBrowser();
                        return;
                      }
                      const ideal = Math.min(
                        pool.length,
                        Math.max(4, Math.min(6, Math.round(Math.max(40, editingDoc.score_ratio.formative) / 14)))
                      );
                      applyObecItemsToDoc(pool.slice(0, ideal), editingDoc.score_ratio.formative, 'replace');
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Auto-Fetch ตัวชี้วัด สพฐ. {editingDoc.grade_level} ({recCount} ข้อ)
                  </button>

                  <button
                    type="button"
                    onClick={openObecIndicatorBrowser}
                    className="px-3.5 py-1.5 rounded-full bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 text-white text-[11px] font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5" />
                    เลือกตัวชี้วัด สพฐ. เอง / กำหนดจำนวนข้อ
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Preset Ratio + Rounding Policy */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <label className="space-y-1">
              <span className="font-bold">ช่วงการตัดสินผล</span>
              <select
                value={editingDoc.eval_period_mode}
                onChange={(e) =>
                  setEditingDoc({
                    ...editingDoc,
                    eval_period_mode: e.target.value as 'SEMESTER' | 'YEARLY',
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="SEMESTER">รายภาคเรียน — มัธยมขยายโอกาส (1 นก. = 40 ชม./ภาค)</option>
                <option value="YEARLY">รายปี — ประถมศึกษา ป.1–ป.6 (รวมภาค 1 + ภาค 2)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold">สัดส่วนคะแนนยอดนิยม (ดึงตัวชี้วัด + แบ่งคะแนนอัตโนมัติ)</span>
              <select
                value=""
                onChange={(e) => {
                  const chosen = SCORE_RATIO_PRESETS[Number(e.target.value)];
                  if (!chosen) return;
                  handleScoreRatioChangeWithSync(
                    {
                      formative: chosen.formative,
                      midterm: chosen.midterm,
                      final: chosen.final,
                    },
                    true
                  );
                }}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="">— เลือกเพื่อเติม 3 ช่อง &amp; ซิงค์ตัวชี้วัด —</option>
                {SCORE_RATIO_PRESETS.map((p, idx) => (
                  <option key={p.label} value={idx}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-bold">ปัดคะแนนรวมก่อนตัดสินระดับผล</span>
              <select
                value={editingDoc.rounding_policy}
                onChange={(e) =>
                  setEditingDoc({
                    ...editingDoc,
                    rounding_policy: e.target.value as 'NO_ROUND' | 'ROUND_HALF_UP',
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                <option value="NO_ROUND">ไม่ปัด (79.5 = 3.5)</option>
                <option value="ROUND_HALF_UP">ปัดเศษตั้งแต่ 0.5 ขึ้น (79.5 = 4)</option>
              </select>
            </label>
          </div>
        </div>

        {/* Section 2: ผลการประเมินตามตัวชี้วัดรายบุคคล (หัวข้อ ๑.๑ — Screenshot 3) */}
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ผลการประเมินตามตัวชี้วัดรายบุคคล (พิมพ์ลงเล่ม ปพ.5 หัวข้อ ๑.๑)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                พิมพ์คะแนนที่ได้ในแต่ละตัวชี้วัด · ช่องรวมคำนวณสด (แดง = เกินคะแนนเต็ม) · กดนำผลรวมไปใส่ช่อง &quot;เก็บ&quot; ได้ทันที
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                  indTotalMax === editingDoc.score_ratio.formative
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                }`}
              >
                ตัวชี้วัด {editingDoc.indicators.length} ข้อ · รวม {indTotalMax}/
                {editingDoc.score_ratio.formative} คะแนน{' '}
                {indTotalMax === editingDoc.score_ratio.formative ? '✓ ตรงสัดส่วน' : '⚠ ยังไม่ตรงสัดส่วน'}
              </span>
              {indTotalMax !== editingDoc.score_ratio.formative && editingDoc.indicators.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleRebalanceCurrentIndicators()}
                  className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black cursor-pointer shadow-xs"
                >
                  แบ่งให้ครบ {editingDoc.score_ratio.formative} คะแนน
                </button>
              )}
              <button
                type="button"
                onClick={openObecIndicatorBrowser}
                className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <BookMarked className="w-3.5 h-3.5" /> คลังตัวชี้วัด สพฐ.
              </button>
              <label className="inline-flex items-center gap-1.5 font-bold">
                <span>เกณฑ์ผ่าน (%)</span>
                <input
                  type="number"
                  value={editingDoc.score_ratio.passIndicatorPct}
                  onChange={(e) =>
                    setEditingDoc({
                      ...editingDoc,
                      score_ratio: {
                        ...editingDoc.score_ratio,
                        passIndicatorPct: Number(e.target.value) || 50,
                      },
                    })
                  }
                  className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-bold"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const nextIdx = editingDoc.indicators.length + 1;
                  const appended = [
                    ...editingDoc.indicators,
                    {
                      id: `ind-${Date.now()}`,
                      orderNo: nextIdx,
                      code: `ตัวชี้วัด ${nextIdx}`,
                      description: 'คำอธิบายตัวชี้วัด/ผลการเรียนรู้',
                      maxScore: 10,
                    },
                  ];
                  if (autoSyncIndicatorsOnRatioChange) {
                    handleRebalanceCurrentIndicators(appended);
                  } else {
                    setEditingDoc({ ...editingDoc, indicators: appended });
                  }
                }}
                className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold cursor-pointer"
              >
                + เพิ่มตัวชี้วัด
              </button>
            </div>
          </div>

          {/* Indicator Config Pills */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {editingDoc.indicators.map((ind, idx) => (
              <div
                key={ind.id}
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-2"
              >
                <span className="font-black text-indigo-700 dark:text-indigo-300 w-5 text-center">
                  {idx + 1}
                </span>
                <input
                  value={ind.code}
                  onChange={(e) => {
                    const next = [...editingDoc.indicators];
                    next[idx] = { ...next[idx], code: e.target.value };
                    setEditingDoc({ ...editingDoc, indicators: next });
                  }}
                  placeholder="รหัส"
                  className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-bold"
                />
                <input
                  value={ind.description}
                  onChange={(e) => {
                    const next = [...editingDoc.indicators];
                    next[idx] = { ...next[idx], description: e.target.value };
                    setEditingDoc({ ...editingDoc, indicators: next });
                  }}
                  placeholder="คำอธิบายตัวชี้วัด"
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1"
                />
                <input
                  type="number"
                  value={ind.maxScore}
                  onChange={(e) => {
                    const next = [...editingDoc.indicators];
                    next[idx] = { ...next[idx], maxScore: Number(e.target.value) || 0 };
                    setEditingDoc({ ...editingDoc, indicators: next });
                  }}
                  className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-center font-bold"
                  title="คะแนนเต็มตัวชี้วัด"
                />
                <button
                  type="button"
                  onClick={() => {
                    const remaining = editingDoc.indicators.filter((x) => x.id !== ind.id);
                    if (autoSyncIndicatorsOnRatioChange && remaining.length > 0) {
                      handleRebalanceCurrentIndicators(remaining);
                    } else {
                      setEditingDoc({ ...editingDoc, indicators: remaining });
                    }
                  }}
                  className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                  title="ลบตัวชี้วัดนี้"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const updatedStudents = editingDoc.students.map((stu) => {
                  const sum = editingDoc.indicators.reduce(
                    (acc, ind) => acc + Number(stu.indicatorScores?.[ind.id] || 0),
                    0
                  );
                  return { ...stu, formativeScore: sum };
                });
                setEditingDoc({ ...editingDoc, students: updatedStudents });
                showToast('นำผลรวมคะแนนรายตัวชี้วัดไปใส่ช่อง "เก็บ" ครบทุกคนแล้ว!');
              }}
              className="px-4 py-2 rounded-full border-2 border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 font-extrabold cursor-pointer hover:bg-indigo-100 transition"
            >
              นำผลรวมไปใส่ช่อง &quot;เก็บ&quot; ทุกคน
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('ล้างคะแนนรายตัวชี้วัดทั้งหมดในตารางนี้หรือไม่?')) return;
                const cleared = editingDoc.students.map((stu) => ({
                  ...stu,
                  indicatorScores: Object.fromEntries(editingDoc.indicators.map((i) => [i.id, 0])),
                }));
                setEditingDoc({ ...editingDoc, students: cleared });
              }}
              className="px-4 py-2 rounded-full border-2 border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" /> ล้างทั้งตาราง
            </button>
          </div>

          {/* Indicator Scores Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-indigo-50/70 dark:bg-slate-800/80">
                <tr>
                  <th className="p-2.5 text-center w-12">เลขที่</th>
                  <th className="p-2.5 text-left min-w-[180px]">ชื่อ - สกุล</th>
                  {editingDoc.indicators.map((ind, idx) => (
                    <th key={ind.id} className="p-2 text-center w-20">
                      <div>{idx + 1}</div>
                      <div className="text-[10px] font-normal text-slate-500">({ind.maxScore})</div>
                    </th>
                  ))}
                  <th className="p-2.5 text-center w-20">รวม/{indTotalMax}</th>
                  <th className="p-2.5 text-center w-14">ผล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {editingDoc.students.map((stu, sIdx) => {
                  const indSum = editingDoc.indicators.reduce(
                    (acc, ind) => acc + Number(stu.indicatorScores?.[ind.id] || 0),
                    0
                  );
                  const overMax = editingDoc.indicators.some(
                    (ind) => Number(stu.indicatorScores?.[ind.id] || 0) > ind.maxScore
                  );
                  const passed =
                    indTotalMax > 0
                      ? (indSum / indTotalMax) * 100 >= (editingDoc.score_ratio.passIndicatorPct || 50)
                      : true;
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="p-2 text-center font-mono text-slate-500">{stu.no}</td>
                      <td className="p-2 font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            setQuickViewStudent(buildQuickViewFromDocStudent(stu, editingDoc))
                          }
                          className="inline-flex items-center gap-1.5 text-left hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer group"
                          title="คลิกดูบัตรประจำตัวนักเรียน (Quick View)"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-indigo-500 opacity-70 group-hover:opacity-100 shrink-0" />
                          <span className="group-hover:underline">{stu.fullName}</span>
                        </button>
                      </td>
                      {editingDoc.indicators.map((ind) => {
                        const val = stu.indicatorScores?.[ind.id] ?? 0;
                        const cellOver = val > ind.maxScore;
                        return (
                          <td key={ind.id} className="p-1 text-center">
                            <input
                              type="number"
                              value={val}
                              onChange={(e) => {
                                const nextStus = [...editingDoc.students];
                                nextStus[sIdx] = {
                                  ...nextStus[sIdx],
                                  indicatorScores: {
                                    ...nextStus[sIdx].indicatorScores,
                                    [ind.id]: Number(e.target.value) || 0,
                                  },
                                };
                                setEditingDoc({ ...editingDoc, students: nextStus });
                              }}
                              className={`w-14 rounded-lg border px-1.5 py-1 text-center font-semibold tabular-nums ${
                                cellOver
                                  ? 'border-rose-500 bg-rose-50 text-rose-700'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td
                        className={`p-2 text-center font-black tabular-nums ${
                          overMax ? 'text-rose-600' : 'text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        {indSum}
                      </td>
                      <td className="p-2 text-center font-extrabold">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] ${
                            passed
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {passed ? 'ผ' : 'มผ'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {editingDoc.students.length > 0 && (
                  <tr className="bg-indigo-50/70 dark:bg-slate-800/70 font-black">
                    <td colSpan={2} className="p-2.5 text-slate-800 dark:text-slate-100">
                      คะแนนเฉลี่ยของห้อง ({editingDoc.students.length} คน)
                    </td>
                    {editingDoc.indicators.map((ind) => {
                      const avg =
                        editingDoc.students.reduce(
                          (acc, s) => acc + Number(s.indicatorScores?.[ind.id] || 0),
                          0
                        ) / editingDoc.students.length;
                      return (
                        <td
                          key={ind.id}
                          className="p-2 text-center tabular-nums text-indigo-700 dark:text-indigo-300"
                        >
                          {avg.toFixed(1)}
                        </td>
                      );
                    })}
                    <td className="p-2 text-center tabular-nums text-indigo-800 dark:text-indigo-200">
                      {(
                        editingDoc.students.reduce(
                          (acc, s) =>
                            acc +
                            editingDoc.indicators.reduce(
                              (t, ind) => t + Number(s.indicatorScores?.[ind.id] || 0),
                              0
                            ),
                          0
                        ) / editingDoc.students.length
                      ).toFixed(1)}
                    </td>
                    <td className="p-2 text-center text-[10px] text-slate-400">Mean</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Section 3: รายชื่อนักเรียน · เวลาเรียน · คะแนน (เกรดคำนวณสด — Screenshot 5) */}
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
          <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            รายชื่อนักเรียน · เวลาเรียน · คะแนน (เกรดคำนวณสด)
          </h2>

          {/* Bulk Paste Box */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className="lg:col-span-9 space-y-1">
              <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                วางรายชื่อทั้งห้องทีเดียว (บรรทัดละ 1 คน: ชื่อ หรือ เลขประจำตัว[เว้นวรรค]ชื่อ — ด.ช./ด.ญ./น.ส. แปลงเป็นคำเต็มให้อัตโนมัติ)
              </span>
              <textarea
                rows={3}
                value={bulkPasteText}
                onChange={(e) => setBulkPasteText(e.target.value)}
                placeholder={'2717 ด.ช.สมชาย ใจดี\n2718 ด.ญ.สมหญิง มีสุข'}
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3.5 py-2.5"
              />
            </div>
            <div className="lg:col-span-3 flex flex-col justify-end gap-2">
              <button
                type="button"
                onClick={handleBulkAddStudents}
                className="py-2.5 px-4 rounded-full border-2 border-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-indigo-100"
              >
                <UserPlus className="w-4 h-4" /> + เพิ่มรายชื่อ
              </button>
              <button
                type="button"
                disabled={syncMasterRosterMutation.isPending}
                onClick={() =>
                  syncMasterRosterMutation.mutate({
                    docId: editingDoc.id,
                    grade: editingDoc.grade_level,
                    room: showRoomNumber ? editingDoc.room_number : '',
                    mode: 'merge',
                  })
                }
                className="py-2.5 px-4 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Database className="w-4 h-4" />
                <span>
                  ดึงจากฐานข้อมูลโรงเรียน ({formatGrade(editingDoc.grade_level, editingDoc.room_number)})
                </span>
              </button>
              <button
                type="button"
                onClick={handleCopyStudentsFromLatestDoc}
                className="py-2 px-4 rounded-full border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50"
              >
                <Copy className="w-3.5 h-3.5 text-indigo-600" /> ดึงรายชื่อจากเอกสารเดิม
              </button>
            </div>
          </div>

          {/* Live Database Dropdown & Level-Group Student Picker (ดึงรายชื่อจากฐานข้อมูลกลาง 74 คนเป็นช่วงชั้น) */}
          <div className="rounded-2xl border-2 border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-600" />
                เลือกเพิ่มรายชื่อนักเรียนจากฐานข้อมูลกลาง (แบ่งตามช่วงชั้น · {masterStudentsActive.length} คน)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  aria-label="เลือกช่วงชั้นหรือระดับชั้นจากฐานข้อมูล"
                  value={rosterScopePicker}
                  onChange={(e) => setRosterScopePicker(e.target.value)}
                  className="rounded-xl border border-emerald-300 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-black text-slate-900 dark:text-white"
                >
                  <optgroup label="★ ดึงทั้งช่วงชั้น (Level Groups)">
                    {pp5LevelGroups.map((grp) => {
                      const cnt = masterStudentsActive.filter((s) =>
                        grp.grades.includes(s.grade_level)
                      ).length;
                      return (
                        <option key={`LEVEL:${grp.key}`} value={`LEVEL:${grp.key}`}>
                          ทั้ง{grp.label} ({cnt} คน)
                        </option>
                      );
                    })}
                    <option value="ALL">ทุกชั้นทั้งโรงเรียน อ.3–ม.3 ({masterStudentsActive.length} คน)</option>
                  </optgroup>
                  {pp5LevelGroups.map((grp) => (
                    <optgroup key={grp.key} label={grp.label}>
                      {grp.grades.map((g) => (
                        <option key={`GRADE:${g}`} value={`GRADE:${g}`}>
                          เฉพาะชั้น {g} ({gradeCountMap[g] ?? 0} คน)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={selectedRosterIds.length === 0 || syncMasterRosterMutation.isPending}
                  onClick={() =>
                    syncMasterRosterMutation.mutate({
                      docId: editingDoc.id,
                      studentIds: selectedRosterIds,
                      mode: 'merge',
                    })
                  }
                  className="px-3.5 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  + ดึงที่เลือก ({selectedRosterIds.length} คน)
                </button>
                <button
                  type="button"
                  disabled={selectedRosterIds.length === 0 || syncMasterRosterMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `แทนที่รายชื่อทั้งหมดในเล่มนี้ด้วยนักเรียนที่เลือก ${selectedRosterIds.length} คนใช่หรือไม่?`
                      )
                    ) {
                      syncMasterRosterMutation.mutate({
                        docId: editingDoc.id,
                        studentIds: selectedRosterIds,
                        mode: 'replace',
                      });
                    }
                  }}
                  className="px-3 py-1.5 rounded-full border border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  แทนที่ทั้งเล่ม
                </button>
              </div>
            </div>

            {/* Single-student quick dropdown + live preview pills grouped by grade */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <select
                value={singleStudentPickId}
                onChange={(e) => setSingleStudentPickId(e.target.value)}
                className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-bold"
              >
                <option value="">-- หรือเลือกเพิ่มนักเรียนทีละคนจากดรอปดาวน์ --</option>
                {pp5LevelGroups.map((grp) => (
                  <optgroup key={grp.key} label={grp.label}>
                    {masterStudentsActive
                      .filter((s) => grp.grades.includes(s.grade_level))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.grade_level}] เลขที่ {s.student_number} · {s.student_code} {s.full_name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                disabled={!singleStudentPickId || syncMasterRosterMutation.isPending}
                onClick={() => {
                  syncMasterRosterMutation.mutate({
                    docId: editingDoc.id,
                    studentIds: [singleStudentPickId],
                    mode: 'merge',
                  });
                  setSingleStudentPickId('');
                }}
                className="px-3 py-1 rounded-full bg-indigo-600 text-white font-black cursor-pointer disabled:opacity-40"
              >
                + เพิ่มคนนี้
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedRosterIds(
                    selectedRosterIds.length === pickerMatchedStudents.length
                      ? []
                      : pickerMatchedStudents.map((s) => s.id)
                  )
                }
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-emerald-300 font-bold text-emerald-800 cursor-pointer"
              >
                {selectedRosterIds.length === pickerMatchedStudents.length
                  ? 'ยกเลิกเลือกทั้งหมด'
                  : 'เลือกทั้งหมด'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-0.5">
              {pickerMatchedStudents.map((s) => {
                const checked = selectedRosterIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                      checked
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedRosterIds(
                          e.target.checked
                            ? [...selectedRosterIds, s.id]
                            : selectedRosterIds.filter((x) => x !== s.id)
                        )
                      }
                      className="hidden"
                    />
                    <span className="opacity-80">[{s.grade_level}]</span>
                    <span>{s.full_name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Main Student Gradebook Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-indigo-50/70 dark:bg-slate-800/80">
                <tr>
                  <th className="p-2 text-center w-11">เลขที่</th>
                  <th className="p-2 text-center w-24">เลขประจำตัว</th>
                  <th className="p-2 text-left min-w-[180px]">ชื่อ - สกุล</th>
                  <th className="p-2 text-center w-20">เวลาเรียน</th>
                  <th className="p-2 text-center w-14">%</th>
                  <th className="p-2 text-center w-16">เก็บ</th>
                  <th className="p-2 text-center w-16">กลางภาค</th>
                  <th className="p-2 text-center w-16">ปลายภาค</th>
                  <th className="p-2 text-center w-14">รวม</th>
                  <th className="p-2 text-center w-16">เกรด</th>
                  <th className="p-2 text-center w-20">อ่านคิดฯ</th>
                  <th className="p-2 text-center w-10">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {editingDoc.students.map((stu, idx) => {
                  const attPct = Math.min(100, Math.round((stu.attendedHours / totalHours) * 100));
                  const sum =
                    Number(stu.formativeScore || 0) +
                    Number(stu.midtermScore || 0) +
                    Number(stu.finalScore || 0);
                  const grade = calculatePp5Grade({
                    totalScore: sum,
                    attendancePct: attPct,
                    roundingPolicy: editingDoc.rounding_policy,
                    specialStatus: stu.specialStatus,
                  });
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="p-1.5 text-center font-mono text-slate-500">{stu.no}</td>
                      <td className="p-1.5">
                        <input
                          value={stu.studentCode}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], studentCode: e.target.value };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-mono"
                        />
                      </td>
                      <td className="p-1.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickViewStudent(buildQuickViewFromDocStudent(stu, editingDoc))
                            }
                            className="p-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 cursor-pointer shrink-0"
                            title="ดูบัตรประจำตัวนักเรียน (Quick View)"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                          </button>
                          <input
                            value={stu.fullName}
                            onChange={(e) => {
                              const next = [...editingDoc.students];
                              next[idx] = { ...next[idx], fullName: e.target.value };
                              setEditingDoc({ ...editingDoc, students: next });
                            }}
                            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 font-bold"
                          />
                        </div>
                      </td>
                      <td className="p-1.5 text-center">
                        <input
                          type="number"
                          value={stu.attendedHours}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], attendedHours: Number(e.target.value) || 0 };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="w-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center tabular-nums"
                        />
                      </td>
                      <td
                        className={`p-1.5 text-center font-extrabold tabular-nums ${
                          attPct < 80 ? 'text-rose-600' : 'text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        {attPct}
                      </td>
                      <td className="p-1.5 text-center">
                        <input
                          type="number"
                          value={stu.formativeScore}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], formativeScore: Number(e.target.value) || 0 };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center tabular-nums"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <input
                          type="number"
                          value={stu.midtermScore}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], midtermScore: Number(e.target.value) || 0 };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center tabular-nums"
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <input
                          type="number"
                          value={stu.finalScore}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], finalScore: Number(e.target.value) || 0 };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center tabular-nums"
                        />
                      </td>
                      <td className="p-1.5 text-center font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {sum}
                      </td>
                      <td className="p-1.5 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full font-black text-[11px] ${
                            grade === '4' || grade === '3.5'
                              ? 'bg-emerald-100 text-emerald-800'
                              : grade === '0' || grade === 'มส' || grade === 'ร'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {grade}
                        </span>
                      </td>
                      <td className="p-1.5 text-center">
                        <select
                          value={stu.rtwLevel}
                          onChange={(e) => {
                            const next = [...editingDoc.students];
                            next[idx] = { ...next[idx], rtwLevel: Number(e.target.value) };
                            setEditingDoc({ ...editingDoc, students: next });
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-[11px] font-bold"
                        >
                          <option value={3}>3 ดีเยี่ยม</option>
                          <option value={2}>2 ดี</option>
                          <option value={1}>1 ผ่าน</option>
                          <option value={0}>0 ไม่ผ่าน</option>
                        </select>
                      </td>
                      <td className="p-1.5 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDoc({
                              ...editingDoc,
                              students: editingDoc.students.filter((x) => x.id !== stu.id),
                            })
                          }
                          className="text-rose-500 hover:text-rose-700 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bottom Utility Bar (Exact Screenshot 5) */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                setEditingDoc({
                  ...editingDoc,
                  students: [
                    ...editingDoc.students,
                    {
                      id: `stu-${Date.now()}`,
                      no: editingDoc.students.length + 1,
                      studentCode: '',
                      fullName: '',
                      attendedHours: editingDoc.total_hours || 20,
                      indicatorScores: Object.fromEntries(editingDoc.indicators.map((i) => [i.id, 0])),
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
                    },
                  ],
                })
              }
              className="px-4 py-2 rounded-full border-2 border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-extrabold cursor-pointer"
            >
              + เพิ่มนักเรียน 1 แถว
            </button>

            <button
              type="button"
              onClick={() => {
                const filled = editingDoc.students.map((s) =>
                  s.attendedHours > 0 ? s : { ...s, attendedHours: editingDoc.total_hours || 20 }
                );
                setEditingDoc({ ...editingDoc, students: filled });
                showToast('เติมเวลาเรียนเต็มให้ช่องที่ยังว่างเรียบร้อย');
              }}
              className="px-4 py-2 rounded-full border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-extrabold cursor-pointer"
            >
              เติมเวลาเรียนเต็มให้ช่องที่ยังว่าง
            </button>

            <button
              type="button"
              disabled={genPp6Mutation.isPending}
              onClick={() => genPp6Mutation.mutate(editingDoc.id)}
              className="px-4 py-2 rounded-full border-2 border-orange-400 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-200 font-extrabold cursor-pointer"
            >
              สร้างร่าง ปพ.6 รายคนทั้งห้อง
            </button>

            <button
              type="button"
              onClick={() => {
                const renumbered = editingDoc.students.map((s, i) => ({ ...s, no: i + 1 }));
                setEditingDoc({ ...editingDoc, students: renumbered });
                showToast('รันเลขที่ 1 ถึง ' + renumbered.length + ' ใหม่เรียบร้อย');
              }}
              className="px-4 py-2 rounded-full border-2 border-sky-400 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <ListOrdered className="w-3.5 h-3.5" /> รันเลขที่ใหม่
            </button>
          </div>
        </div>

        {/* Section 3.5: คุณลักษณะอันพึงประสงค์ 8 ข้อ (จำนวนข้อ 3/2/1/0 สด) */}
        <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-violet-600" />
                คุณลักษณะอันพึงประสงค์ 8 ข้อ (คำนวณ จำนวนข้อ 3/2/1/0 อัตโนมัติลง ปพ.5 และ Excel)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {OBEC_8_TRAITS_LABELS.join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTraitsGrid((v) => !v)}
              className="px-4 py-1.5 rounded-full border-2 border-violet-300 bg-violet-50 dark:bg-violet-950/40 text-violet-800 dark:text-violet-200 font-extrabold cursor-pointer"
            >
              {showTraitsGrid ? 'ซ่อนตารางคุณลักษณะฯ 8 ข้อ' : 'เปิดแก้ไขคะแนนคุณลักษณะฯ 8 ข้อ'}
            </button>
          </div>

          {showTraitsGrid && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="bg-violet-50/70 dark:bg-slate-800/80">
                  <tr>
                    <th className="p-2 text-center w-11">เลขที่</th>
                    <th className="p-2 text-left min-w-[170px]">ชื่อ - สกุล</th>
                    {Array.from({ length: 8 }, (_, i) => (
                      <th key={i} className="p-1.5 text-center w-14">
                        ข้อ {i + 1}
                      </th>
                    ))}
                    <th className="p-2 text-center w-24">จำนวนข้อ 3/2/1/0</th>
                    <th className="p-2 text-center w-20">สรุปผล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {editingDoc.students.map((stu, sIdx) => {
                    const arr = Array.from({ length: 8 }, (_, i) => Number(stu.traitsScores?.[i] ?? 3));
                    const c3 = arr.filter((v) => v === 3).length;
                    const c2 = arr.filter((v) => v === 2).length;
                    const c1 = arr.filter((v) => v === 1).length;
                    const c0 = arr.filter((v) => v === 0).length;
                    const summaryLabel =
                      c0 > 0
                        ? 'ไม่ผ่าน'
                        : c3 >= 5 && c1 === 0
                        ? 'ดีเยี่ยม'
                        : c3 + c2 >= 5
                        ? 'ดี'
                        : 'ผ่าน';
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                        <td className="p-1.5 text-center font-mono text-slate-500">{stu.no}</td>
                        <td className="p-1.5 font-bold">{stu.fullName}</td>
                        {arr.map((val, tIdx) => (
                          <td key={tIdx} className="p-1 text-center">
                            <select
                              value={val}
                              onChange={(e) => {
                                const nextStus = [...editingDoc.students];
                                const nextTraits = [...arr];
                                nextTraits[tIdx] = Number(e.target.value);
                                nextStus[sIdx] = { ...nextStus[sIdx], traitsScores: nextTraits };
                                setEditingDoc({ ...editingDoc, students: nextStus });
                              }}
                              className="w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-1 text-center font-bold"
                            >
                              <option value={3}>3</option>
                              <option value={2}>2</option>
                              <option value={1}>1</option>
                              <option value={0}>0</option>
                            </select>
                          </td>
                        ))}
                        <td className="p-1.5 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                          {c3}/{c2}/{c1}/{c0}
                        </td>
                        <td className="p-1.5 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                              summaryLabel === 'ดีเยี่ยม'
                                ? 'bg-emerald-100 text-emerald-800'
                                : summaryLabel === 'ดี'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {summaryLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Section 4: ศูนย์ดาวน์โหลด Word / PDF / Excel · ตัวอย่าง A4 · แชร์โซเชียล ครบทุกรูปแบบ */}
        <div className="rounded-[24px] border-2 border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                ดาวน์โหลดไฟล์ Word (.doc) · PDF (.pdf) · Excel (.xlsx) · ตัวอย่างก่อนพิมพ์ A4 &amp; แชร์โซเชียล
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ออกรายงานได้ครบทั้ง 4 รูปแบบตามเอกสาร สพฐ. ล็อกขนาด A4 เป๊ะทุกหน้า พร้อมสร้างไฟล์ .pdf จริง และแชร์เข้า LINE / Facebook / X / อีเมล / QR Code
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadAuthenticatedAcademicFile(
                    `/academic-docs/${editingDoc.id}/export/excel`,
                    `${editingDoc.title_th}.xlsx`
                  )
                }
                className="px-4 py-2 rounded-full bg-gradient-to-b from-emerald-500 to-teal-700 hover:brightness-105 text-white font-black shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel (.xlsx ครบ 5 ชีต)
              </button>
              <button
                type="button"
                onClick={() =>
                  setPrintModal({
                    open: true,
                    docId: editingDoc.id,
                    title: editingDoc.title_th,
                    mode: 'FULL_PP5',
                    openShare: true,
                  })
                }
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[#06C755] to-emerald-600 hover:brightness-105 text-white font-black shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4" /> แชร์โซเชียล / LINE / QR
              </button>
            </div>
          </div>

          {/* 4-Card Report Export Matrix (Every format has .doc + .pdf + Preview A4 + Share!) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PP5_REPORT_MODES.map((rm) => {
              const pdfKey = `${editingDoc.id}:${rm.id}`;
              const isPdfBusy = pdfDownloadingKey === pdfKey;
              return (
                <div
                  key={rm.id}
                  className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between gap-3 hover:border-indigo-300 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs sm:text-[13px] font-black text-slate-900 dark:text-white">
                        {rm.shortLabel}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {rm.label}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-extrabold shrink-0">
                      {rm.orientationTh}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAuthenticatedAcademicFile(
                          `/academic-docs/${editingDoc.id}/export/word?mode=${rm.id}`,
                          `${editingDoc.title_th}_${rm.id}.doc`
                        )
                      }
                      className="px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer text-[11px]"
                    >
                      <FileText className="w-3.5 h-3.5" /> Word (.doc)
                    </button>

                    <button
                      type="button"
                      disabled={isPdfBusy}
                      onClick={() =>
                        void handleQuickPdfDownload(editingDoc.id, editingDoc.title_th, rm.id)
                      }
                      className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer text-[11px] disabled:opacity-60"
                    >
                      {isPdfBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>{isPdfBusy ? 'กำลังสร้าง...' : 'PDF (.pdf)'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPrintModal({
                          open: true,
                          docId: editingDoc.id,
                          title: editingDoc.title_th,
                          mode: rm.id,
                          openShare: false,
                        })
                      }
                      className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-extrabold inline-flex items-center gap-1 cursor-pointer text-[11px]"
                    >
                      <Printer className="w-3.5 h-3.5" /> ตัวอย่าง A4 / พิมพ์
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPrintModal({
                          open: true,
                          docId: editingDoc.id,
                          title: editingDoc.title_th,
                          mode: rm.id,
                          openShare: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-full border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-extrabold inline-flex items-center gap-1 cursor-pointer text-[11px] hover:bg-emerald-100"
                    >
                      <Share2 className="w-3.5 h-3.5" /> แชร์
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-500">
            เกรด · ร้อยละเวลาเรียน · ค่าเฉลี่ยห้อง · จำนวนข้อ 3/2/1/0 คำนวณให้อัตโนมัติจากข้อมูลที่กรอก — รองรับทั้ง Google Docs / MS Word (.doc), ไฟล์ PDF ภาษาไทย (.pdf), Excel 5 ชีต (.xlsx), สั่งพิมพ์ Spooling และแชร์ผ่าน LINE / Facebook / X / อีเมล / QR Code
          </p>
        </div>

        {/* Modals */}
        <DailyRetroactiveAttendanceModal
          open={dailyModalOpen}
          doc={editingDoc}
          isSaving={saveDayAttMutation.isPending || autoGenAttMutation.isPending}
          onClose={() => setDailyModalOpen(false)}
          onSaveDay={(date, hours, marks) =>
            saveDayAttMutation.mutate({ docId: editingDoc.id, date, hours, marks })
          }
          onDeleteDay={(date) => deleteDayAttMutation.mutate({ docId: editingDoc.id, date })}
          onAutoGenerate={(payload) =>
            autoGenAttMutation.mutate({ docId: editingDoc.id, ...payload })
          }
          onOpenWeeklyPen={() => {
            setDailyModalOpen(false);
            setWeeklyModalOpen(true);
          }}
        />

        <WeeklyPenAttendanceModal
          open={weeklyModalOpen}
          doc={editingDoc}
          isSaving={penAttMutation.isPending}
          onClose={() => setWeeklyModalOpen(false)}
          onMarkCell={(date, studentId, mark) =>
            penAttMutation.mutate({ docId: editingDoc.id, date, studentId, mark })
          }
          onMarkAllPresent={(date) =>
            penAttMutation.mutate({ docId: editingDoc.id, date, markAll: 'PRESENT' })
          }
        />

        {/* Student ID Card Quick-View Modal */}
        <StudentIdQuickViewModal
          open={Boolean(quickViewStudent)}
          student={quickViewStudent}
          studentsList={docQuickViewList}
          onSelectStudent={(s) => setQuickViewStudent(s)}
          onClose={() => setQuickViewStudent(null)}
          onOpenGisMap={
            onNavigate
              ? () => {
                  setQuickViewStudent(null);
                  onNavigate('/classroom/home-visits');
                }
              : undefined
          }
          onOpenIdCardStudio={
            onNavigate
              ? () => {
                  setQuickViewStudent(null);
                  onNavigate('/classroom/student-id-cards');
                }
              : undefined
          }
        />

        {/* OBEC Core Curriculum Indicator Picker Modal */}
        {obecBrowserOpen && (() => {
          const browserItems = obecBrowserQuery.data?.items || [];
          const selectedItems = browserItems.filter((it) => obecSelectedIds.includes(it.id));
          const targetTotal = Math.max(0, Number(editingDoc.score_ratio.formative) || 0);
          const effectiveCount =
            obecApplyMode === 'append'
              ? editingDoc.indicators.length + selectedItems.length
              : selectedItems.length;
          const previewSplits = distributeFormativeScore(targetTotal, effectiveCount);
          const selectedScoreMap = new Map<string, number>();
          selectedItems.forEach((it, idx) => {
            const pos = obecApplyMode === 'append' ? editingDoc.indicators.length + idx : idx;
            selectedScoreMap.set(it.id, previewSplits[pos] ?? 0);
          });

          return (
            <div
              className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
              onClick={() => setObecBrowserOpen(false)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
              >
                {/* Modal Header */}
                <div className="bg-gradient-to-r from-indigo-700 via-blue-700 to-emerald-600 text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-emerald-200">
                      <BookMarked className="w-3.5 h-3.5" />
                      คลังตัวชี้วัดหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน สพฐ. (อ.3 – ม.3)
                    </div>
                    <h3 className="text-base font-black mt-0.5">
                      เลือกตัวชี้วัดแยกตามระดับชั้น / รายวิชา · แบ่งสัดส่วนคะแนนอัตโนมัติ ({targetTotal} คะแนน)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setObecBrowserOpen(false)}
                    className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Filters */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-2.5 shrink-0">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={obecFilterGrade}
                      onChange={(e) => setObecFilterGrade(e.target.value)}
                      className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-black"
                    >
                      <option value="ALL">ทุกระดับชั้น (อ.3 – ม.3)</option>
                      <optgroup label="ตามช่วงชั้น">
                        <option value="LEVEL:EARLY_CHILDHOOD">ช่วงชั้นปฐมวัย (อ.3)</option>
                        <option value="LEVEL:LOWER_PRIMARY">ประถมต้น (ป.1–ป.3)</option>
                        <option value="LEVEL:UPPER_PRIMARY">ประถมปลาย (ป.4–ป.6)</option>
                        <option value="LEVEL:LOWER_SECONDARY">มัธยมต้น (ม.1–ม.3)</option>
                      </optgroup>
                      <optgroup label="แยกตามระดับชั้น">
                        {['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'].map(
                          (g) => (
                            <option key={g} value={g}>
                              ชั้น {g}
                            </option>
                          )
                        )}
                      </optgroup>
                    </select>

                    <select
                      value={obecFilterArea}
                      onChange={(e) => setObecFilterArea(e.target.value)}
                      className="rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                    >
                      <option value="ALL">ทุกกลุ่มสาระการเรียนรู้</option>
                      {(obecBrowserQuery.data?.learningAreas || [
                        'ภาษาไทย',
                        'คณิตศาสตร์',
                        'วิทยาศาสตร์และเทคโนโลยี',
                        'สังคมศึกษา ศาสนา และวัฒนธรรม',
                        'สุขศึกษาและพลศึกษา',
                        'ศิลปะ',
                        'การงานอาชีพ',
                        'ภาษาต่างประเทศ',
                        'ปฐมวัย',
                      ]).map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-1">
                      {(['ALL', 'ระหว่างทาง', 'ปลายทาง'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setObecFilterType(t)}
                          className={`flex-1 py-1 rounded-lg text-[11px] font-black cursor-pointer transition ${
                            obecFilterType === t
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {t === 'ALL' ? 'ทั้งหมด' : t}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        value={obecSearchQ}
                        onChange={(e) => setObecSearchQ(e.target.value)}
                        placeholder="ค้นหารหัส ค 1.1, ว 4.2, คำสำคัญ..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs font-semibold"
                      />
                    </div>
                  </div>

                  {/* Quick Count Selection Strip + Live Split Preview */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-black text-slate-600 dark:text-slate-300">
                        เลือกจำนวนข้อด่วน:
                      </span>
                      {[3, 4, 5, 6, 8].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={browserItems.length === 0}
                          onClick={() =>
                            setObecSelectedIds(browserItems.slice(0, n).map((i) => i.id))
                          }
                          className="px-2.5 py-1 rounded-full border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 text-[11px] font-black text-indigo-700 dark:text-indigo-300 cursor-pointer disabled:opacity-40"
                        >
                          {n} ข้อ
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={browserItems.length === 0}
                        onClick={() => setObecSelectedIds(browserItems.map((i) => i.id))}
                        className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black cursor-pointer disabled:opacity-40"
                      >
                        เลือกทั้งหมด ({browserItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setObecSelectedIds([])}
                        className="px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        ล้างที่เลือก
                      </button>
                    </div>

                    <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-full">
                      {effectiveCount > 0
                        ? `แบ่ง ${targetTotal} คะแนน ÷ ${effectiveCount} ข้อ = ${previewSplits.join(' + ')}`
                        : `กรุณาเลือกอย่างน้อย 1 ตัวชี้วัด (เป้าหมาย ${targetTotal} คะแนน)`}
                    </div>
                  </div>
                </div>

                {/* Indicator List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {obecBrowserQuery.isLoading ? (
                    <div className="py-12 text-center text-slate-500 font-bold">
                      กำลังโหลดคลังตัวชี้วัดหลักสูตรแกนกลาง สพฐ....
                    </div>
                  ) : browserItems.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 font-bold">
                      ไม่พบตัวชี้วัดที่ตรงกับตัวกรอง ลองเปลี่ยนกลุ่มสาระฯ หรือคำค้นหา
                    </div>
                  ) : (
                    browserItems.map((item) => {
                      const checked = obecSelectedIds.includes(item.id);
                      const assignedMax = selectedScoreMap.get(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-start gap-3 p-3 rounded-2xl border-2 cursor-pointer transition ${
                            checked
                              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30 shadow-xs'
                              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setObecSelectedIds(
                                e.target.checked
                                  ? [...obecSelectedIds, item.id]
                                  : obecSelectedIds.filter((id) => id !== item.id)
                              )
                            }
                            className="mt-1 rounded accent-indigo-600 shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-indigo-600 text-white font-mono font-black text-[11px]">
                                {item.code}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-[10.5px]">
                                ชั้น {item.grade_level}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-800 dark:text-violet-200 font-bold text-[10.5px]">
                                {item.subject_focus}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full font-black text-[10.5px] ${
                                  item.indicator_type === 'ปลายทาง'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
                                    : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
                                }`}
                              >
                                ตัวชี้วัด{item.indicator_type}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                          {checked && assignedMax !== undefined && (
                            <div className="shrink-0 text-right">
                              <div className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-black text-xs">
                                {assignedMax} คะแนน
                              </div>
                            </div>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={obecApplyMode === 'replace'}
                        onChange={() => setObecApplyMode('replace')}
                        className="accent-indigo-600"
                      />
                      <span>แทนที่ตัวชี้วัดเดิมทั้งหมด</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={obecApplyMode === 'append'}
                        onChange={() => setObecApplyMode('append')}
                        className="accent-indigo-600"
                      />
                      <span>เพิ่มต่อท้ายตัวชี้วัดเดิม</span>
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setObecBrowserOpen(false)}
                      className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 font-bold cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={selectedItems.length === 0}
                      onClick={() => {
                        applyObecItemsToDoc(selectedItems, targetTotal, obecApplyMode);
                        setObecBrowserOpen(false);
                      }}
                      className="px-5 py-2 rounded-full bg-gradient-to-r from-indigo-600 to-emerald-600 hover:brightness-105 text-white font-black shadow-sm cursor-pointer disabled:opacity-40"
                    >
                      นำ {selectedItems.length} ตัวชี้วัดไปใช้ &amp; แบ่ง {targetTotal} คะแนน
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Smart Create ปพ.5 Wizard Modal (Pick from School Curriculum DB OR Any Custom Subject!) */}
      {createWizardOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreateWizardOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 animate-popup-spring"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  สร้างเล่ม ปพ.5 ใหม่ (เชื่อมโครงสร้างรายวิชาโรงเรียน)
                </h3>
                <p className="text-[11px] text-slate-500">
                  เลือกรายวิชาตามโครงสร้างหลักสูตรแต่ละชั้น หรือพิมพ์รายวิชาอื่นเพิ่มเติมได้เอง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateWizardOpen(false)}
                className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ปิด
              </button>
            </div>

            <div className={`grid ${showRoomNumber ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5`}>
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้น (แยกช่วงชั้นจากฐานข้อมูล)</span>
                <select
                  value={wizardForm.grade_level}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, grade_level: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  {pp5LevelGroups.map((grp) => (
                    <optgroup key={grp.key} label={grp.label}>
                      {grp.grades.map((g) => (
                        <option key={g} value={g}>
                          ชั้น {g} ({gradeCountMap[g] ?? 0} คน)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {showRoomNumber && (
                <label className="space-y-1">
                  <span className="font-bold">ห้อง</span>
                  <input
                    value={wizardForm.room_number}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, room_number: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                  />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-bold">ภาค / ปีการศึกษา</span>
                <div className="flex gap-1">
                  <input
                    value={wizardForm.semester}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, semester: e.target.value })
                    }
                    className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-2 text-center font-bold"
                  />
                  <input
                    value={wizardForm.academic_year}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, academic_year: e.target.value })
                    }
                    className="w-2/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                </div>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                เลือกรายวิชาจากโครงสร้างหลักสูตรโรงเรียน (ชั้น {wizardForm.grade_level})
              </span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const picked = wizardGradeCurriculum.find((c) => c.id === e.target.value);
                  if (!picked) return;
                  setWizardForm({
                    ...wizardForm,
                    subject_code: picked.subject_code,
                    subject_name: picked.subject_name,
                    learning_area: picked.learning_area,
                    subject_kind: picked.subject_kind,
                    credits: picked.credits,
                    total_hours: picked.hours_per_semester,
                  });
                }}
                className="w-full rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 px-3 py-2 font-extrabold"
              >
                <option value="">
                  — เลือกวิชาจากโครงสร้างโรงเรียน ({wizardGradeCurriculum.length} วิชา) หรือกรอกวิชาอื่นด้านล่าง —
                </option>
                {wizardGradeCurriculum.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject_code} · {c.subject_name} ({c.hours_per_semester} ชม./ภาค · {c.credits} นก.)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">รหัสวิชา</span>
                <input
                  value={wizardForm.subject_code}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, subject_code: e.target.value })
                  }
                  placeholder="เช่น ท 16101 หรือ ว 21201"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ชื่อรายวิชา *</span>
                <input
                  value={wizardForm.subject_name}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, subject_name: e.target.value })
                  }
                  placeholder="ชื่อรายวิชา (รวมถึงวิชาที่ไม่อยู่ในตารางสอน)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">เวลาเรียนเต็ม (ชม./ภาค)</span>
                <input
                  type="number"
                  value={wizardForm.total_hours}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, total_hours: Number(e.target.value) || 20 })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">หน่วยกิต / น้ำหนัก</span>
                <input
                  type="number"
                  step="0.5"
                  value={wizardForm.credits}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, credits: Number(e.target.value) || 0.5 })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={wizardForm.autoPullRoster}
                onChange={(e) =>
                  setWizardForm({ ...wizardForm, autoPullRoster: e.target.checked })
                }
              />
              <span className="font-bold text-emerald-900 dark:text-emerald-200">
                ดึงรายชื่อนักเรียนชั้น {formatGrade(wizardForm.grade_level, wizardForm.room_number)} จากฐานข้อมูลโรงเรียนเข้าเล่มทันที ({gradeCountMap[wizardForm.grade_level] ?? 0} คน)
              </span>
            </label>

            {existingWizardMatch && (
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 p-3 text-[11px] text-teal-900 dark:text-teal-200 font-bold">
                พบเล่ม ปพ.5 &ldquo;{existingWizardMatch.title_th}&rdquo; สำหรับภาคเรียนที่{' '}
                {wizardForm.semester}/{wizardForm.academic_year} อยู่แล้ว — ระบบยึดหลัก 1 รายวิชา/ชั้น = 1 เล่ม/เทอม (กดปุ่มด้านล่างเพื่อเปิดเล่มเดิมทันที ไม่สร้างซ้ำ)
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateWizardOpen(false)}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!wizardForm.subject_name.trim() || createFromWizardMutation.isPending}
                onClick={() => createFromWizardMutation.mutate()}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {createFromWizardMutation.isPending
                  ? 'กำลังดำเนินการ...'
                  : existingWizardMatch
                  ? 'เปิดเล่ม ปพ.5 เดิม (ไม่สร้างซ้ำ)'
                  : 'สร้างเล่ม ปพ.5 ทันที'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Pp5PrintSpoolModal
          open={printModal.open}
          documentId={printModal.docId}
          documentTitle={printModal.title}
          initialMode={printModal.mode}
          initialOpenShare={printModal.openShare}
          onClose={() => setPrintModal({ ...printModal, open: false })}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW A: ศูนย์เอกสารประเมินผล ปพ. / อบ. & เอกสารของฉัน (Screenshots 6 & 7)
  // =========================================================================
  return (
    <div className="space-y-6 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="rounded-[28px] bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-600 text-white p-5 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-extrabold">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            เสาหลักที่ 1 · งานธุรการชั้นเรียน &amp; วิชาการ สพฐ. (อ.3 – ป.6 – ม.3)
          </span>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">
            ศูนย์เอกสารประเมินผล ปพ. / อบ. &amp; ตารางเช็คชื่อรายสัปดาห์
          </h1>
          <p className="text-xs text-white/90">
            สร้างและจัดเก็บเอกสาร ปพ.4–8 และ อบ.1–3 ครบวงจร พร้อมปากกาจิ้มเช็คชื่อรายสัปดาห์ คำนวณเกรด/ตัวชี้วัดสด ส่งออก Google Docs / Word / Excel และสั่งพิมพ์ A4 เป๊ะทุกหน้าผ่าน Spooler
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Top Icon Menu + Inline Dropdowns for Academic Year & Semester (Unlimited Years!) */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-full bg-slate-950/35 backdrop-blur border border-white/25 px-2.5 py-1.5 shadow-sm">
            <span
              title="เลือกปีการศึกษาและภาคเรียนของคลัง ปพ."
              className="w-7 h-7 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
            </span>
            <select
              aria-label="เลือกปีการศึกษาคลัง ปพ."
              value={yearFilter}
              onChange={(e) => {
                if (e.target.value === '__NEW_YEAR__') {
                  setTermGateOpen(true);
                  return;
                }
                setHasUserChangedTerm(true);
                setYearFilter(e.target.value);
                if (e.target.value !== 'ALL') {
                  setWizardForm((p) => ({ ...p, academic_year: e.target.value }));
                }
              }}
              className="rounded-full bg-white text-slate-900 px-3 py-1 font-black text-xs cursor-pointer shadow-xs"
            >
              {dropdownYears.map((yr) => (
                <option key={yr} value={yr}>
                  ปีการศึกษา {yr}
                  {yr === activeSchoolYear ? ' (ปัจจุบัน)' : ''}
                </option>
              ))}
              <option value="ALL">ทุกปีการศึกษา ({allDocs.length} เล่ม)</option>
              <option value="__NEW_YEAR__">+ สร้างปีการศึกษาใหม่ (ไม่จำกัด)...</option>
            </select>
            <select
              aria-label="เลือกภาคเรียนคลัง ปพ."
              value={semesterFilter}
              onChange={(e) => {
                setHasUserChangedTerm(true);
                setSemesterFilter(e.target.value);
                if (e.target.value !== 'ALL') {
                  setWizardForm((p) => ({ ...p, semester: e.target.value }));
                }
              }}
              className="rounded-full bg-white text-slate-900 px-3 py-1 font-black text-xs cursor-pointer shadow-xs"
            >
              <option value="1">ภาคเรียนที่ 1</option>
              <option value="2">ภาคเรียนที่ 2</option>
              <option value="ฤดูร้อน">ภาคฤดูร้อน</option>
              <option value="ALL">ทุกภาคเรียน</option>
            </select>
            <button
              type="button"
              onClick={() => setTermGateOpen(true)}
              title="เปิดหน้าต่างสร้างปีการศึกษา / ภาคเรียนใหม่ (ไม่จำกัดปี พ.ศ.)"
              className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> ปี/เทอมใหม่
            </button>
          </div>
          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('/classroom/timetable')}
                className="px-4 py-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-md inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarDays className="w-4 h-4" /> ตารางสอน &amp; โครงสร้างรายวิชา
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/classroom/school-report')}
                className="px-4 py-2.5 rounded-full bg-white/20 hover:bg-white/30 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Award className="w-4 h-4" /> รายงานผลโรงเรียน (A4 1 แผ่น)
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setWizardForm((p) => ({
                ...p,
                academic_year: yearFilter === 'ALL' ? activeSchoolYear : yearFilter,
                semester: semesterFilter === 'ALL' ? activeSchoolSemester : semesterFilter,
              }));
              setCreateWizardOpen(true);
            }}
            className="px-5 py-2.5 rounded-full bg-white text-indigo-800 hover:bg-amber-50 text-xs font-black shadow-md inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> สร้างเล่ม ปพ.5 (เลือกจากรายวิชาโรงเรียน / วิชาอื่น)
          </button>
        </div>
      </div>

      {/* My Documents Retroactive Archive Grouped by Academic Year & Semester */}
      <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Archive className="w-5 h-5 text-indigo-600" />
              คลังเอกสาร ปพ.5 ย้อนหลังแยกตามปีการศึกษา &amp; ภาคเรียน ({filteredDocs.length} / {allDocs.length} เล่ม)
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              เก็บถาวรในฐานข้อมูล Supabase แยกตามปีการศึกษาและภาคเรียน (1 รายวิชา × 1 ชั้น = 1 เล่ม/เทอม) — สามารถสลับปีการศึกษาเพื่อดาวน์โหลด PDF / Word / Excel ย้อนหลังได้ตลอดเวลา
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setGroupByAcademicYear((v) => !v)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-black border inline-flex items-center gap-1.5 cursor-pointer transition ${
                groupByAcademicYear
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {groupByAcademicYear ? 'จัดกลุ่มตามปีการศึกษา (เปิดอยู่)' : 'แสดงแบบรายการรวม'}
            </button>
            <button
              type="button"
              disabled={deduplicateDocsMutation.isPending}
              onClick={() => deduplicateDocsMutation.mutate()}
              className="px-3 py-1.5 rounded-full border border-emerald-300 dark:border-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {deduplicateDocsMutation.isPending
                ? 'กำลังตรวจสอบ...'
                : 'ตรวจรวมเล่มซ้ำ (1 วิชา/ชั้น/เทอม)'}
            </button>
          </div>
        </div>

        {/* Academic Year Quick Archive Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          <button
            type="button"
            onClick={() => {
              setHasUserChangedTerm(true);
              setYearFilter('ALL');
            }}
            className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer transition ${
              yearFilter === 'ALL'
                ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            ทุกปีการศึกษา ({allDocs.length})
          </button>
          {availableYears.map((yr) => {
            const cnt = allDocs.filter((d) => String(d.academic_year || '').trim() === yr).length;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setHasUserChangedTerm(true);
                  setYearFilter(yr);
                  setWizardForm((p) => ({ ...p, academic_year: yr }));
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer transition ${
                  yearFilter === yr
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100'
                }`}
              >
                ปีการศึกษา {yr} ({cnt} เล่ม)
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setTermGateOpen(true)}
            className="px-3 py-1 rounded-full text-[11px] font-black bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-dashed border-emerald-300 dark:border-emerald-700 inline-flex items-center gap-1 cursor-pointer transition"
          >
            <Plus className="w-3 h-3" /> เพิ่มปีการศึกษาใหม่
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2">
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="ค้นหาชื่อวิชา รหัสวิชา ระดับชั้น หรือปีการศึกษา..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-3 py-2"
            />
          </div>
          <select
            value={semesterFilter}
            onChange={(e) => {
              setHasUserChangedTerm(true);
              setSemesterFilter(e.target.value);
            }}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            <option value="ALL">ทุกภาคเรียน</option>
            <option value="1">ภาคเรียนที่ 1</option>
            <option value="2">ภาคเรียนที่ 2</option>
            <option value="ฤดูร้อน">ภาคฤดูร้อน</option>
          </select>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            <option value="ALL">ทุกระดับชั้น</option>
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                ชั้น {g}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            <option value="ALL">ทุกประเภทเอกสาร</option>
            {ACADEMIC_DOC_CATALOG.map((c) => (
              <option key={c.type} value={c.type}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-3 py-2 font-semibold"
          >
            <option value="ALL">ทุกสถานะ</option>
            <option value="COMPLETED">ครบ 100%</option>
            <option value="DRAFT">กำลังจัดทำ</option>
          </select>
        </div>

        {filteredDocs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2.5">
            <div className="text-slate-500 font-bold">
              {yearFilter !== 'ALL'
                ? `ยังไม่มีเอกสาร ปพ.5 ในภาคเรียนที่ ${semesterFilter === 'ALL' ? 'ทั้งหมด' : semesterFilter} / ปีการศึกษา ${yearFilter}`
                : 'ไม่พบเอกสาร ปพ.5 ที่ตรงกับเงื่อนไขการค้นหา'}
            </div>
            <button
              type="button"
              onClick={() => {
                setWizardForm((p) => ({
                  ...p,
                  academic_year: yearFilter === 'ALL' ? activeSchoolYear : yearFilter,
                  semester: semesterFilter === 'ALL' ? activeSchoolSemester : semesterFilter,
                }));
                setCreateWizardOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> สร้างเล่ม ปพ.5 สำหรับภาคเรียนที่{' '}
              {semesterFilter === 'ALL' ? activeSchoolSemester : semesterFilter} /{' '}
              {yearFilter === 'ALL' ? activeSchoolYear : yearFilter}
            </button>
          </div>
        ) : groupByAcademicYear ? (
          <div className="space-y-4">
            {archiveYearGroups.map((yg) => (
              <div
                key={yg.year}
                className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/60 bg-indigo-50/30 dark:bg-slate-950/40 overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black text-xs sm:text-sm flex items-center gap-2">
                    <Database className="w-4 h-4 text-amber-300" />
                    คลังเอกสารปีการศึกษา {yg.year}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-black">
                    ทั้งหมด {yg.total} เล่ม (ดาวน์โหลดย้อนหลังได้ตลอดเวลา)
                  </span>
                </div>

                <div className="p-3 space-y-3">
                  {yg.semesters.map((semGroup) => (
                    <div
                      key={`${yg.year}-${semGroup.semester}`}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11.5px] font-black text-slate-700 dark:text-slate-200">
                        <span>
                          ภาคเรียนที่ {semGroup.semester} / ปีการศึกษา {yg.year}
                        </span>
                        <span className="text-indigo-600 dark:text-indigo-300">
                          {semGroup.docs.length} เล่ม
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 px-2">
                        {semGroup.docs.map((doc) => {
                          const cat = ACADEMIC_DOC_CATALOG.find((c) => c.type === doc.doc_type);
                          const isComplete = doc.completion_pct >= 100;
                          const extra = (doc.extra_config || {}) as Record<string, unknown>;
                          const weeklyHrs = Number(extra.weeklyHours || 0);
                          const schedLabels = Array.isArray(extra.weeklyScheduleLabels)
                            ? (extra.weeklyScheduleLabels as string[])
                            : [];
                          return (
                            <div
                              key={doc.id}
                              className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 rounded-xl px-2 transition"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                      cat?.badgeColor || 'bg-indigo-100 text-indigo-800'
                                    }`}
                                  >
                                    {cat?.code || doc.doc_type}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-black">
                                    {formatGrade(doc.grade_level, doc.room_number)}
                                  </span>
                                  {doc.subject_code && (
                                    <span className="font-mono text-[10.5px] font-bold text-indigo-600 dark:text-indigo-300">
                                      {doc.subject_code}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setEditingDoc(doc)}
                                    className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white hover:text-indigo-600 text-left cursor-pointer truncate"
                                  >
                                    {doc.title_th}
                                  </button>
                                </div>
                                <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                  <span>นักเรียน {doc.students.length} คน</span>
                                  <span>ตัวชี้วัด {doc.indicators.length} ข้อ</span>
                                  <span>เช็คชื่อแล้ว {doc.attendance_sessions.length} คาบ</span>
                                  {weeklyHrs > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 font-bold text-[10px]">
                                      สอน {weeklyHrs} ชม./สัปดาห์
                                      {schedLabels.length > 0 ? ` (${schedLabels.join(', ')})` : ''}
                                      {' · 1 เล่มเดียว'}
                                    </span>
                                  )}
                                  {doc.share_enabled && (
                                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                                      <Globe className="w-3 h-3" /> เปิดแชร์ ({doc.share_views || 0} วิว)
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                <div className="flex items-center gap-1.5 mr-1">
                                  <span
                                    className={`text-[11px] font-extrabold tabular-nums ${
                                      isComplete ? 'text-emerald-600' : 'text-indigo-600'
                                    }`}
                                  >
                                    {isComplete ? '✓ ครบ 100%' : `${doc.completion_pct}%`}
                                  </span>
                                  <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        isComplete ? 'bg-emerald-500' : 'bg-indigo-500'
                                      }`}
                                      style={{ width: `${doc.completion_pct}%` }}
                                    />
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setEditingDoc(doc)}
                                  className="px-3 py-1.5 rounded-full border-2 border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                                >
                                  <Edit3 className="w-3.5 h-3.5" /> {isComplete ? 'เปิดแก้ไข' : 'ทำต่อ'}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadAuthenticatedAcademicFile(
                                      `/academic-docs/${doc.id}/export/word?mode=FULL_PP5`,
                                      `${doc.title_th}.docx`
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-full border-2 border-violet-300 bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-violet-50"
                                >
                                  <FileText className="w-3.5 h-3.5" /> Word
                                </button>

                                <button
                                  type="button"
                                  disabled={pdfDownloadingKey === `${doc.id}:FULL_PP5`}
                                  onClick={() => void handleQuickPdfDownload(doc.id, doc.title_th, 'FULL_PP5')}
                                  className="px-3 py-1.5 rounded-full border-2 border-rose-300 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-rose-100 disabled:opacity-60"
                                >
                                  {pdfDownloadingKey === `${doc.id}:FULL_PP5` ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <FileDown className="w-3.5 h-3.5" />
                                  )}
                                  <span>PDF</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void downloadAuthenticatedAcademicFile(
                                      `/academic-docs/${doc.id}/export/excel`,
                                      `${doc.title_th}.xlsx`
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-full border-2 border-emerald-300 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-50"
                                >
                                  <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintModal({
                                      open: true,
                                      docId: doc.id,
                                      title: doc.title_th,
                                      mode: 'FULL_PP5',
                                      openShare: false,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-full border-2 border-amber-300 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-amber-100"
                                >
                                  <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrintModal({
                                      open: true,
                                      docId: doc.id,
                                      title: doc.title_th,
                                      mode: 'FULL_PP5',
                                      openShare: true,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-full border-2 border-sky-300 bg-sky-50/70 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-sky-100"
                                >
                                  <Share2 className="w-3.5 h-3.5" /> แชร์
                                </button>

                                <button
                                  type="button"
                                  aria-label="ลบเอกสาร"
                                  onClick={() => {
                                    if (window.confirm(`ต้องการลบเอกสาร "${doc.title_th}" หรือไม่?`)) {
                                      deleteDocMutation.mutate(doc.id);
                                    }
                                  }}
                                  className="w-8 h-8 rounded-full border-2 border-rose-200 text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredDocs.map((doc) => {
              const cat = ACADEMIC_DOC_CATALOG.find((c) => c.type === doc.doc_type);
              const isComplete = doc.completion_pct >= 100;
              return (
                <div
                  key={doc.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 rounded-xl px-2 transition"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          cat?.badgeColor || 'bg-indigo-100 text-indigo-800'
                        }`}
                      >
                        {cat?.code || doc.doc_type}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-200 text-[10px] font-black">
                        ภาค {doc.semester}/{doc.academic_year}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingDoc(doc)}
                        className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white hover:text-indigo-600 text-left cursor-pointer truncate"
                      >
                        {doc.title_th}
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>นักเรียน {doc.students.length} คน</span>
                      <span>ตัวชี้วัด {doc.indicators.length} ข้อ</span>
                      <span>เช็คชื่อแล้ว {doc.attendance_sessions.length} คาบ</span>
                      {doc.share_enabled && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                          <Globe className="w-3 h-3" /> เปิดแชร์ ({doc.share_views || 0} วิว)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <div className="flex items-center gap-1.5 mr-1">
                      <span
                        className={`text-[11px] font-extrabold tabular-nums ${
                          isComplete ? 'text-emerald-600' : 'text-indigo-600'
                        }`}
                      >
                        {isComplete ? '✓ ครบ 100%' : `${doc.completion_pct}%`}
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isComplete ? 'bg-emerald-500' : 'bg-indigo-500'
                          }`}
                          style={{ width: `${doc.completion_pct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingDoc(doc)}
                      className="px-3 py-1.5 rounded-full border-2 border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> {isComplete ? 'เปิดแก้ไข' : 'ทำต่อ'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void downloadAuthenticatedAcademicFile(
                          `/academic-docs/${doc.id}/export/word?mode=FULL_PP5`,
                          `${doc.title_th}.docx`
                        )
                      }
                      className="px-3 py-1.5 rounded-full border-2 border-violet-300 bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-violet-50"
                    >
                      <FileText className="w-3.5 h-3.5" /> Word
                    </button>

                    <button
                      type="button"
                      disabled={pdfDownloadingKey === `${doc.id}:FULL_PP5`}
                      onClick={() => void handleQuickPdfDownload(doc.id, doc.title_th, 'FULL_PP5')}
                      className="px-3 py-1.5 rounded-full border-2 border-rose-300 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-rose-100 disabled:opacity-60"
                    >
                      {pdfDownloadingKey === `${doc.id}:FULL_PP5` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      <span>PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPrintModal({
                          open: true,
                          docId: doc.id,
                          title: doc.title_th,
                          mode: 'FULL_PP5',
                          openShare: false,
                        })
                      }
                      className="px-3 py-1.5 rounded-full border-2 border-amber-300 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-amber-100"
                    >
                      <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPrintModal({
                          open: true,
                          docId: doc.id,
                          title: doc.title_th,
                          mode: 'FULL_PP5',
                          openShare: true,
                        })
                      }
                      className="px-3 py-1.5 rounded-full border-2 border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-extrabold inline-flex items-center gap-1 cursor-pointer hover:bg-emerald-100"
                    >
                      <Share2 className="w-3.5 h-3.5" /> แชร์
                    </button>

                    <button
                      type="button"
                      aria-label="ลบเอกสาร"
                      onClick={() => {
                        if (window.confirm(`ต้องการลบเอกสาร "${doc.title_th}" หรือไม่?`)) {
                          deleteDocMutation.mutate(doc.id);
                        }
                      }}
                      className="w-8 h-8 rounded-full border-2 border-rose-200 text-rose-500 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create New Document Grid (Exact Screenshot 7 — 14 OBEC Types!) */}
      <div className="space-y-3">
        <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white px-1">
          + สร้างเอกสารใหม่ — เลือกประเภท (ปพ.4–8 และ อบ.1–3 ครบชุด)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {ACADEMIC_DOC_CATALOG.map((item) => (
            <button
              key={item.type}
              type="button"
              disabled={createDocMutation.isPending}
              onClick={() => createDocMutation.mutate(item.type)}
              className={`text-left rounded-[22px] border p-4 bg-white dark:bg-slate-900 hover:border-indigo-400 hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-2 ${
                item.highlight
                  ? 'border-indigo-400 ring-2 ring-indigo-500/15'
                  : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${item.badgeColor}`}>
                    {item.code}
                  </span>
                  <span className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400">
                    + สร้างใหม่
                  </span>
                </div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
                  {item.titleTh}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {item.subtitleTh}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Smart Create ปพ.5 Wizard Modal (Pick from School Curriculum DB OR Any Custom Subject!) */}
      {createWizardOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCreateWizardOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 shadow-2xl p-5 space-y-4 animate-popup-spring"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  สร้างเล่ม ปพ.5 ใหม่ (เชื่อมโครงสร้างรายวิชาโรงเรียน)
                </h3>
                <p className="text-[11px] text-slate-500">
                  เลือกรายวิชาตามโครงสร้างหลักสูตรแต่ละชั้น หรือพิมพ์รายวิชาอื่นเพิ่มเติมได้เอง
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateWizardOpen(false)}
                className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ปิด
              </button>
            </div>

            <div className={`grid ${showRoomNumber ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5`}>
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้น (แยกช่วงชั้นจากฐานข้อมูล)</span>
                <select
                  value={wizardForm.grade_level}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, grade_level: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  {pp5LevelGroups.map((grp) => (
                    <optgroup key={grp.key} label={grp.label}>
                      {grp.grades.map((g) => (
                        <option key={g} value={g}>
                          ชั้น {g} ({gradeCountMap[g] ?? 0} คน)
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {showRoomNumber && (
                <label className="space-y-1">
                  <span className="font-bold">ห้อง</span>
                  <input
                    value={wizardForm.room_number}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, room_number: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                  />
                </label>
              )}
              <label className="space-y-1">
                <span className="font-bold">ภาค / ปีการศึกษา</span>
                <div className="flex gap-1">
                  <input
                    value={wizardForm.semester}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, semester: e.target.value })
                    }
                    className="w-1/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-2 text-center font-bold"
                  />
                  <input
                    value={wizardForm.academic_year}
                    onChange={(e) =>
                      setWizardForm({ ...wizardForm, academic_year: e.target.value })
                    }
                    className="w-2/3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-center font-bold"
                  />
                </div>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-indigo-700 dark:text-indigo-300">
                เลือกรายวิชาจากโครงสร้างหลักสูตรโรงเรียน (ชั้น {wizardForm.grade_level})
              </span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const picked = wizardGradeCurriculum.find((c) => c.id === e.target.value);
                  if (!picked) return;
                  setWizardForm({
                    ...wizardForm,
                    subject_code: picked.subject_code,
                    subject_name: picked.subject_name,
                    learning_area: picked.learning_area,
                    subject_kind: picked.subject_kind,
                    credits: picked.credits,
                    total_hours: picked.hours_per_semester,
                  });
                }}
                className="w-full rounded-xl border-2 border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/50 px-3 py-2 font-extrabold"
              >
                <option value="">
                  — เลือกวิชาจากโครงสร้างโรงเรียน ({wizardGradeCurriculum.length} วิชา) หรือกรอกวิชาอื่นด้านล่าง —
                </option>
                {wizardGradeCurriculum.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject_code} · {c.subject_name} ({c.hours_per_semester} ชม./ภาค · {c.credits} นก.)
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">รหัสวิชา</span>
                <input
                  value={wizardForm.subject_code}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, subject_code: e.target.value })
                  }
                  placeholder="เช่น ท 16101 หรือ ว 21201"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">ชื่อรายวิชา *</span>
                <input
                  value={wizardForm.subject_name}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, subject_name: e.target.value })
                  }
                  placeholder="ชื่อรายวิชา (รวมถึงวิชาที่ไม่อยู่ในตารางสอน)"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">เวลาเรียนเต็ม (ชม./ภาค)</span>
                <input
                  type="number"
                  value={wizardForm.total_hours}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, total_hours: Number(e.target.value) || 20 })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">หน่วยกิต / น้ำหนัก</span>
                <input
                  type="number"
                  step="0.5"
                  value={wizardForm.credits}
                  onChange={(e) =>
                    setWizardForm({ ...wizardForm, credits: Number(e.target.value) || 0.5 })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-center font-bold"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={wizardForm.autoPullRoster}
                onChange={(e) =>
                  setWizardForm({ ...wizardForm, autoPullRoster: e.target.checked })
                }
              />
              <span className="font-bold text-emerald-900 dark:text-emerald-200">
                ดึงรายชื่อนักเรียนชั้น {formatGrade(wizardForm.grade_level, wizardForm.room_number)} จากฐานข้อมูลโรงเรียนเข้าเล่มทันที ({gradeCountMap[wizardForm.grade_level] ?? 0} คน)
              </span>
            </label>

            {existingWizardMatch && (
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-300 dark:border-teal-800 p-3 text-[11px] text-teal-900 dark:text-teal-200 font-bold">
                พบเล่ม ปพ.5 &ldquo;{existingWizardMatch.title_th}&rdquo; สำหรับภาคเรียนที่{' '}
                {wizardForm.semester}/{wizardForm.academic_year} อยู่แล้ว — ระบบยึดหลัก 1 รายวิชา/ชั้น = 1 เล่ม/เทอม (กดปุ่มด้านล่างเพื่อเปิดเล่มเดิมทันที ไม่สร้างซ้ำ)
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreateWizardOpen(false)}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!wizardForm.subject_name.trim() || createFromWizardMutation.isPending}
                onClick={() => createFromWizardMutation.mutate()}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50"
              >
                {createFromWizardMutation.isPending
                  ? 'กำลังดำเนินการ...'
                  : existingWizardMatch
                  ? 'เปิดเล่ม ปพ.5 เดิม (ไม่สร้างซ้ำ)'
                  : 'สร้างเล่ม ปพ.5 ทันที'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Pp5PrintSpoolModal
        open={printModal.open}
        documentId={printModal.docId}
        documentTitle={printModal.title}
        initialMode={printModal.mode}
        initialOpenShare={printModal.openShare}
        onClose={() => setPrintModal({ ...printModal, open: false })}
      />

      <TermYearGatekeeperModal
        open={termGateOpen && !editingDoc}
        section="pp5"
        currentYear={yearFilter}
        currentSemester={semesterFilter}
        terms={pp5TermOptions}
        canDismiss={hasPickedTermOnce}
        allowViewAll
        totalAllCount={allDocs.length}
        onSelectTerm={(yr, sem) => {
          setHasUserChangedTerm(true);
          setCustomYears((prev) => (prev.includes(yr) ? prev : [...prev, yr]));
          setYearFilter(yr);
          setSemesterFilter(sem);
          setWizardForm((p) => ({ ...p, academic_year: yr, semester: sem }));
          setHasPickedTermOnce(true);
          setTermGateOpen(false);
          showToast(`เปิดคลัง ปพ. ภาคเรียนที่ ${sem} / ปีการศึกษา ${yr} เรียบร้อย`);
        }}
        onSelectAll={() => {
          setHasUserChangedTerm(true);
          setYearFilter('ALL');
          setSemesterFilter('ALL');
          setHasPickedTermOnce(true);
          setTermGateOpen(false);
        }}
        onSwitchSection={
          onNavigate
            ? () => {
                setTermGateOpen(false);
                onNavigate('/classroom/timetable');
              }
            : undefined
        }
        onClose={() => setTermGateOpen(false)}
      />
    </div>
  );
};
