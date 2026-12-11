import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  Printer,
  Search,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { resizeImageFileToDataUrl } from '../lib/imageResizeHelper';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import {
  StudentIdQuickViewModal,
  type StudentQuickViewProfile,
} from '../components/classroom/StudentIdQuickViewModal';

interface MasterStudentDto {
  id: string;
  student_code: string;
  national_id?: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: 'M' | 'F';
  birth_date_th?: string;
  grade_level: string;
  room_number: string;
  student_number: number;
  academic_year: string;
  semester?: string;
  term_key?: string;
  address?: string;
  phone?: string;
  photo_url?: string;
  guardian_phone: string;
  status: 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED';
  note: string;
}

interface MasterTeacherDto {
  id: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  assigned_grades: string[];
  role_mode: 'SUPER_ADMIN' | 'HOMEROOM_TEACHER';
  position: string;
  subject_group: string;
  phone: string;
  email: string;
  line_id: string;
  employee_code: string;
  note: string;
  photo_url?: string;
  status: 'ACTIVE' | 'INACTIVE';
}

interface TermMetaDto {
  term_key: string;
  academic_year: string;
  semester: string;
  label_th: string;
  transition_type: string;
  source_term_key?: string;
  total_students: number;
  male_count: number;
  female_count: number;
  graduated_count: number;
  is_active: boolean;
  updated_at: string;
}

interface OverviewResponse {
  ok: boolean;
  accessScope: {
    isSuperAdmin: boolean;
    role: string;
    homeroomGrade: string;
    homeroomLevelGroup: string;
    homeroomLevelLabel: string;
    allowedGrades: string[];
  };
  grades: string[];
  activeTermKey: string;
  selectedTermKey: string;
  terms: TermMetaDto[];
  summary: {
    total: number;
    male: number;
    female: number;
    kindergarten: number;
    primary: number;
    secondary: number;
    graduated: number;
    transferred: number;
    byGrade: Array<{ grade_level: string; total: number; male: number; female: number }>;
  };
  students: MasterStudentDto[];
  teachers: MasterTeacherDto[];
}

interface PromotionAnalysisResponse {
  ok: boolean;
  sourceTermKey: string;
  sourceLabel: string;
  targetTermKey: string;
  targetLabel: string;
  transitionType: 'CLONE_SAME_YEAR' | 'AUTO_PROMOTE_NEW_YEAR';
  summary: {
    sourceActiveCount: number;
    projectedActiveCount: number;
    projectedGraduatedCount: number;
    retainedCount: number;
    transferredCount: number;
    needsNewKindergartenNote: string;
  };
  movements: Array<{
    from_grade: string;
    to_grade: string;
    is_graduating: boolean;
    source_count: number;
    moving_count: number;
    retained_count: number;
    transferred_count: number;
  }>;
}

function downloadUtf8Csv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const DEFAULT_GRADES = ['อ.3', 'ป.1', 'ป.2', 'ป.3', 'ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3'];

interface MasterDirectoryPageProps {
  onNavigate?: (route: string) => void;
}

export const MasterDirectoryPage: React.FC<MasterDirectoryPageProps> = ({ onNavigate }) => {
  const qc = useQueryClient();
  const { user, effectiveRole, setPreviewRole } = useAuth();
  const { showRoomNumber, refreshSiteSettings } = useSiteSettings();
  const [subTab, setSubTab] = useState<'students' | 'teachers' | 'promotion' | 'templates'>('students');
  const [selectedTerm, setSelectedTerm] = useState<string>('');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [quickViewStudent, setQuickViewStudent] = useState<StudentQuickViewProfile | null>(null);

  // Teacher Modal
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    full_name: '',
    assigned_grades: ['ป.4'] as string[],
    role_mode: 'HOMEROOM_TEACHER' as 'SUPER_ADMIN' | 'HOMEROOM_TEACHER',
    position: 'ครูประจำชั้น',
    subject_group: '',
    phone: '',
    email: '',
    line_id: '',
    employee_code: '',
    note: '',
    photo_url: '',
  });

  // Student Modal
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    grade_level: 'อ.3',
    student_number: '',
    student_code: '',
    full_name: '',
    national_id: '',
    birth_date_th: '',
    address: '',
    phone: '',
    photo_url: '',
    status: 'ACTIVE' as 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED',
    note: '',
  });

  // Term Promotion Wizard state
  const [targetTermKey, setTargetTermKey] = useState('2570-1');
  const [promoMode, setPromoMode] = useState<'AUTO_PROMOTE_NEW_YEAR' | 'CLONE_SAME_YEAR'>(
    'AUTO_PROMOTE_NEW_YEAR'
  );
  const [activateAfter, setActivateAfter] = useState(false);
  const [analysis, setAnalysis] = useState<PromotionAnalysisResponse | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3800);
  };

  const overviewQuery = useQuery({
    queryKey: ['master-directory-overview', selectedTerm, effectiveRole],
    queryFn: () =>
      apiRequest<OverviewResponse>(
        `/master-directory/overview${selectedTerm ? `?term_key=${encodeURIComponent(selectedTerm)}` : ''}`
      ),
  });

  const d = overviewQuery.data;
  const isSuperAdmin = d?.accessScope.isSuperAdmin ?? effectiveRole === 'SUPER_ADMIN';
  const isRealSuperAdmin = user?.role === 'SUPER_ADMIN';
  const grades = d?.grades || DEFAULT_GRADES;

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (d?.students || []).filter((s) => {
      if (gradeFilter !== 'ALL' && s.grade_level !== gradeFilter) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        s.student_code.toLowerCase().includes(q) ||
        (s.national_id || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q)
      );
    });
  }, [d?.students, gradeFilter, search]);

  const invalidateAll = async () => {
    await qc.invalidateQueries({ queryKey: ['master-directory-overview'] });
    await qc.invalidateQueries({ queryKey: ['school-savings-monthly'] });
    await qc.invalidateQueries({ queryKey: ['school-savings-dashboard'] });
  };

  const toggleRoomDisplayMutation = useMutation({
    mutationFn: (nextVal: boolean) =>
      apiRequest('/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({ show_room_number: nextVal }),
      }),
    onSuccess: async (_r, nextVal) => {
      await refreshSiteSettings();
      showToast(
        nextVal
          ? 'เปิดแสดงเลขห้อง (/1, /2) ทั้งระบบแล้ว (สำหรับโรงเรียนที่มีหลายห้อง)'
          : 'ซ่อนเลขห้อง (/1) ทั้งระบบแล้ว — แสดงเฉพาะระดับชั้น เช่น อ.3, ป.4, ม.3'
      );
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'เปลี่ยนการตั้งค่าไม่สำเร็จ'),
  });

  const saveTeacherMutation = useMutation({
    mutationFn: () =>
      editingTeacherId
        ? apiRequest(`/master-directory/teachers/${editingTeacherId}`, {
            method: 'PUT',
            body: JSON.stringify(teacherForm),
          })
        : apiRequest('/master-directory/teachers', {
            method: 'POST',
            body: JSON.stringify(teacherForm),
          }),
    onSuccess: async () => {
      await invalidateAll();
      setTeacherModalOpen(false);
      setEditingTeacherId(null);
      showToast('บันทึกข้อมูลครูประจำชั้น & ซิงค์เข้าทุกเมนูธุรการชั้นเรียนเรียบร้อย!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'),
  });

  const deleteTeacherMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/master-directory/teachers/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidateAll();
      showToast('ลบรายชื่อครูเรียบร้อย');
    },
  });

  const saveStudentMutation = useMutation({
    mutationFn: () =>
      editingStudentId
        ? apiRequest(`/master-directory/students/${editingStudentId}`, {
            method: 'PUT',
            body: JSON.stringify(studentForm),
          })
        : apiRequest('/master-directory/students', {
            method: 'POST',
            body: JSON.stringify(studentForm),
          }),
    onSuccess: async () => {
      await invalidateAll();
      setStudentModalOpen(false);
      setEditingStudentId(null);
      showToast('บันทึกข้อมูลนักเรียนลงฐานข้อมูลกลางเรียบร้อย!');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ'),
  });

  const deleteStudentMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/master-directory/students/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await invalidateAll();
      showToast('ลบข้อมูลนักเรียนเรียบร้อย');
    },
  });

  const analyzePromoMutation = useMutation({
    mutationFn: () =>
      apiRequest<PromotionAnalysisResponse>('/master-directory/terms/analyze-promotion', {
        method: 'POST',
        body: JSON.stringify({
          source_term_key: d?.selectedTermKey || d?.activeTermKey || '2569-2',
          target_term_key: targetTermKey,
          mode: promoMode,
        }),
      }),
    onSuccess: (res) => {
      setAnalysis(res);
      showToast('วิเคราะห์การเลื่อนชั้นเสร็จสมบูรณ์ ตรวจสอบผลก่อนกดยืนยัน');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'วิเคราะห์ไม่สำเร็จ'),
  });

  const applyPromoMutation = useMutation({
    mutationFn: () =>
      apiRequest('/master-directory/terms/apply-transition', {
        method: 'POST',
        body: JSON.stringify({
          source_term_key: d?.selectedTermKey || d?.activeTermKey || '2569-2',
          target_term_key: targetTermKey,
          mode: promoMode,
          activate_now: activateAfter,
        }),
      }),
    onSuccess: async () => {
      await invalidateAll();
      showToast(`สร้างฐานข้อมูลภาคเรียน ${targetTermKey} เรียบร้อยแล้ว!`);
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ'),
  });

  const activateTermMutation = useMutation({
    mutationFn: (termKey: string) =>
      apiRequest('/master-directory/terms/activate', {
        method: 'POST',
        body: JSON.stringify({ term_key: termKey }),
      }),
    onSuccess: async (_r, termKey) => {
      setSelectedTerm(termKey);
      await invalidateAll();
      showToast(`เปิดใช้งานรายชื่อภาคเรียน ${termKey} เป็นฐานข้อมูลหลักทั้งเว็บแล้ว!`);
    },
  });

  const openAddTeacher = (presetGrade?: string) => {
    setEditingTeacherId(null);
    setTeacherForm({
      full_name: '',
      assigned_grades: presetGrade ? [presetGrade] : ['ป.4'],
      role_mode: 'HOMEROOM_TEACHER',
      position: 'ครูประจำชั้น',
      subject_group: '',
      phone: '',
      email: '',
      line_id: '',
      employee_code: '',
      note: '',
      photo_url: '',
    });
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: MasterTeacherDto) => {
    setEditingTeacherId(t.id);
    setTeacherForm({
      full_name: t.full_name,
      assigned_grades: [...t.assigned_grades],
      role_mode: t.role_mode,
      position: t.position,
      subject_group: t.subject_group,
      phone: t.phone,
      email: t.email,
      line_id: t.line_id,
      employee_code: t.employee_code,
      note: t.note,
      photo_url: t.photo_url || '',
    });
    setTeacherModalOpen(true);
  };

  const openAddStudent = () => {
    setEditingStudentId(null);
    setStudentForm({
      grade_level: gradeFilter !== 'ALL' ? gradeFilter : d?.accessScope.homeroomGrade || 'อ.3',
      student_number: '',
      student_code: '',
      full_name: '',
      national_id: '',
      birth_date_th: '',
      address: '',
      phone: '',
      photo_url: '',
      status: 'ACTIVE',
      note: '',
    });
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: MasterStudentDto) => {
    setEditingStudentId(s.id);
    setStudentForm({
      grade_level: s.grade_level,
      student_number: String(s.student_number),
      student_code: s.student_code,
      full_name: s.full_name,
      national_id: s.national_id || '',
      birth_date_th: s.birth_date_th || '',
      address: s.address || '',
      phone: s.phone || s.guardian_phone || '',
      photo_url: s.photo_url || '',
      status: s.status,
      note: s.note || '',
    });
    setStudentModalOpen(true);
  };

  const handleDownloadTeacherTemplate = () => {
    downloadUtf8Csv(
      'แบบฟอร์มข้อมูลครูประจำชั้น_ร.ร.บ้านหาดเค็ด.csv',
      [
        'ชื่อ-นามสกุล (บังคับ*)',
        'ชั้นที่รับผิดชอบ (บังคับ* เช่น ป.4 หรือ ป.4;ป.5)',
        'รูปแบบสิทธิ์ (SUPER_ADMIN หรือ HOMEROOM_TEACHER)',
        'ตำแหน่ง (ไม่บังคับ)',
        'เบอร์โทรศัพท์ (ไม่บังคับ)',
        'อีเมล (ไม่บังคับ)',
        'LINE ID (ไม่บังคับ)',
        'กลุ่มสาระฯ (ไม่บังคับ)',
        'หมายเหตุ/ข้อมูลส่วนตัวอื่นๆ (ไม่บังคับ)',
      ],
      [
        ['นายปิยะพันธุ์ ขันไร่', 'ม.3', 'SUPER_ADMIN', 'ครูประจำชั้น / ผู้ดูแลระบบสูงสุด', '', 'admin@hadket.ac.th', '', 'วิทยาศาสตร์และเทคโนโลยี', ''],
        ['(ตัวอย่าง) นางสาวสมศรี ใจดี', 'อ.3', 'HOMEROOM_TEACHER', 'ครูประจำชั้น', '', '', '', '', ''],
        ['(ตัวอย่าง) นายสมชาย รักสอน', 'ป.4', 'HOMEROOM_TEACHER', 'ครูประจำชั้น', '', '', '', '', ''],
      ]
    );
    showToast('ดาวน์โหลดแบบฟอร์มข้อมูลครู (.CSV เปิดด้วย Excel/Google Sheets) แล้ว!');
  };

  const handleDownloadStudentTemplate = () => {
    downloadUtf8Csv(
      'แบบฟอร์มรายชื่อนักเรียน_ร.ร.บ้านหาดเค็ด.csv',
      [
        'ระดับชั้น (อ.3-ม.3)*',
        'เลขที่*',
        'เลขประจำตัวนักเรียน*',
        'ชื่อ-สกุล*',
        'เลขประจำตัว 13 หลัก',
        'วัน/เดือน/ปีเกิด (พ.ศ.)',
        'ที่อยู่ปัจจุบัน (ไม่บังคับ)',
        'เบอร์โทรศัพท์ (ไม่บังคับ)',
      ],
      [
        ['อ.3', '1', '2800', 'เด็กชายธนิสร ไชยวงค์', '1-5599-00791-63-4', '13 ตุลาคม 2563', '', ''],
      ]
    );
    showToast('ดาวน์โหลดแบบฟอร์มข้อมูลนักเรียน (.CSV) แล้ว!');
  };

  const handleExportCurrentStudents = () => {
    downloadUtf8Csv(
      `ทะเบียนนักเรียนกลาง_บ้านหาดเค็ด_${d?.selectedTermKey || '2569-2'}.csv`,
      [
        'ระดับชั้น',
        'เลขที่',
        'เลขประจำตัวนักเรียน',
        'ชื่อ-สกุล',
        'เพศ',
        'เลขประจำตัว 13 หลัก',
        'วัน/เดือน/ปีเกิด',
        'ที่อยู่ปัจจุบัน',
        'เบอร์โทรศัพท์',
        'สถานะ',
      ],
      (d?.students || []).map((s) => [
        s.grade_level,
        s.student_number,
        s.student_code,
        s.full_name,
        s.gender === 'M' ? 'ชาย' : 'หญิง',
        s.national_id || '',
        s.birth_date_th || '',
        s.address || '',
        s.phone || s.guardian_phone || '',
        s.status,
      ])
    );
    showToast(`ส่งออกรายชื่อนักเรียน ${d?.students.length || 0} คน (.CSV) เรียบร้อย!`);
  };

  const handlePrintBlankTeacherForm = () => {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) return;
    const rowsHtml = DEFAULT_GRADES.map(
      (g, i) => `<tr>
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;font-weight:700;">${g}</td>
        <td></td>
        <td style="text-align:center;">☐ Super Admin<br/>☐ ครูประจำชั้น</td>
        <td></td>
        <td></td>
      </tr>`
    ).join('');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"/>
      <title>แบบสำรวจครูประจำชั้น โรงเรียนบ้านหาดเค็ด</title>
      <style>
        @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Regular.ttf") format("truetype"); font-weight: 100 500; font-style: normal; }
        @font-face { font-family: "TH Sarabun New"; src: url("/fonts/THSarabunNew-Bold.ttf") format("truetype"); font-weight: 600 900; font-style: normal; }
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: "TH Sarabun New","TH SarabunPSK",sans-serif; font-size: 16pt; color: #000; }
        h2 { text-align:center; font-size: 18pt; margin: 0 0 4pt; }
        p { text-align:center; margin: 0 0 10pt; font-size: 14pt; }
        table { width:100%; border-collapse:collapse; }
        th,td { border: 1px solid #000; padding: 5pt 6pt; height: 28pt; font-size: 13.5pt; }
        th { background: #f1f5f9; }
      </style></head><body>
      <h2>แบบฟอร์มจัดเก็บข้อมูลครูประจำชั้น (อ.3 – ม.3)</h2>
      <p>โรงเรียนบ้านหาดเค็ด · ภาคเรียนที่ 2 ปีการศึกษา 2569 (บังคับเฉพาะ <b>ชื่อ-นามสกุล</b> และ <b>ชั้นที่รับผิดชอบ</b> · ข้อมูลอื่นไม่บังคับ · รองรับครูหลายคน/ชั้น)</p>
      <table><thead><tr>
        <th style="width:7%;">ที่</th>
        <th style="width:10%;">ชั้น*</th>
        <th style="width:30%;">ชื่อ - นามสกุล ครูประจำชั้น*<br/>(ใส่ได้มากกว่า 1 ท่าน/ชั้น)</th>
        <th style="width:17%;">รูปแบบสิทธิ์*</th>
        <th style="width:18%;">เบอร์โทร / LINE ID<br/>(ไม่บังคับ)</th>
        <th style="width:18%;">อีเมล / หมายเหตุ<br/>(ไม่บังคับ)</th>
      </tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.onload=()=>window.print();</script>
      </body></html>`);
    w.document.close();
  };

  return (
    <div className="space-y-5 text-xs">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Hero Banner with Dual-Role Switcher */}
      <div className="rounded-[28px] bg-gradient-to-br from-indigo-700 via-blue-700 to-cyan-700 text-white p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/20 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-200" />
              Single Source of Truth · ซิงค์รายชื่อเข้าทุกซับเมนู (ออมเงิน · ดื่มนม/BMI · เช็คชื่อ · ปพ.5 · ตารางสอน)
            </span>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <Database className="w-6 h-6 text-amber-300" />
              ฐานข้อมูลกลางครูและนักเรียน โรงเรียนบ้านหาดเค็ด (อ.3 – ม.3)
            </h1>
            <p className="text-xs text-blue-100 leading-relaxed">
              ภาคเรียนปัจจุบัน: <b>{d?.terms.find((t) => t.is_active)?.label_th || 'ภาคเรียนที่ 2 ปีการศึกษา 2569'}</b> ·
              รองรับการแก้ไขแยกเทอม คัดลอกจากเทอมก่อน และวิเคราะห์เลื่อนชั้นอัตโนมัติทุกปีการศึกษา
            </p>
          </div>

          {/* Dual-Role Mode Switcher (Super Admin vs Homeroom Teacher) */}
          <div className="rounded-2xl bg-black/25 backdrop-blur-sm border border-white/20 p-3 space-y-1.5 min-w-[260px]">
            <div className="text-[10.5px] font-black text-amber-200 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> รูปแบบสิทธิ์ในระบบ (2 โหมดหลัก)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isRealSuperAdmin}
                onClick={() => {
                  setPreviewRole(null);
                  showToast('สลับเป็นโหมด Super Admin (เข้าถึงครบทั้งโรงเรียน อ.3–ม.3)');
                }}
                className={`px-2.5 py-1.5 rounded-xl font-black text-[11px] transition cursor-pointer ${
                  effectiveRole === 'SUPER_ADMIN'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                👑 Super Admin
              </button>
              <button
                type="button"
                disabled={!isRealSuperAdmin}
                onClick={() => {
                  setPreviewRole('TEACHER_STAFF');
                  showToast('จำลองโหมด ครูประจำชั้น (เข้าถึงเฉพาะช่วงชั้นที่รับผิดชอบ)');
                }}
                className={`px-2.5 py-1.5 rounded-xl font-black text-[11px] transition cursor-pointer ${
                  effectiveRole !== 'SUPER_ADMIN'
                    ? 'bg-emerald-400 text-slate-950 shadow'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                👩‍🏫 ครูประจำชั้น
              </button>
            </div>
            <div className="text-[10px] text-white/80">
              {isSuperAdmin
                ? 'สถานะ: เห็นและแก้ไขได้ครบ 10 ชั้น (อ.3–ม.3)'
                : `สถานะ: จำกัดเฉพาะ ${d?.accessScope.homeroomLevelLabel || 'ช่วงชั้นของฉัน'} (${(d?.accessScope.allowedGrades || []).join(', ')})`}
            </div>
            {isRealSuperAdmin && (
              <button
                type="button"
                disabled={toggleRoomDisplayMutation.isPending}
                onClick={() => toggleRoomDisplayMutation.mutate(!showRoomNumber)}
                className="w-full mt-1 pt-1.5 border-t border-white/15 flex items-center justify-between gap-2 text-[10.5px] font-bold text-white/95 hover:text-amber-200 cursor-pointer"
              >
                <span>แสดงเลขทับ/ห้อง (เช่น ป.4/1)</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[9.5px] font-black ${
                    showRoomNumber
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {showRoomNumber ? 'เปิดอยู่' : 'ซ่อนอยู่ (ห้องเดียว)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 4 Main Sub-Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'students' as const, icon: Users, label: `1. ฐานข้อมูลนักเรียน (${d?.summary.total ?? 0} คน)` },
            { id: 'teachers' as const, icon: UserCheck, label: `2. ฐานข้อมูลครูประจำชั้น (${d?.teachers.length ?? 0} ท่าน)` },
            { id: 'promotion' as const, icon: CalendarClock, label: `3. จัดการรายเทอม & เลื่อนชั้นอัตโนมัติ (${d?.terms.length ?? 1} เทอม)` },
            { id: 'templates' as const, icon: FileSpreadsheet, label: '4. แบบฟอร์มกรอกข้อมูลครู/นักเรียน (CSV & A4)' },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-4 py-2 rounded-full font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                  subTab === t.id
                    ? 'bg-white text-indigo-800 shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Summary Strip matching official report */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'นักเรียนทั้งหมด', val: `${d?.summary.total ?? 0} คน`, sub: 'อ.3 – ม.3 (10 ชั้น)', grad: 'from-slate-800 to-slate-950' },
          { label: 'นักเรียนชาย', val: `${d?.summary.male ?? 0} คน`, sub: 'เพศชาย', grad: 'from-sky-600 to-blue-700' },
          { label: 'นักเรียนหญิง', val: `${d?.summary.female ?? 0} คน`, sub: 'เพศหญิง', grad: 'from-pink-500 to-rose-600' },
          { label: 'อนุบาล (อ.3)', val: `${d?.summary.kindergarten ?? 0} คน`, sub: 'ปฐมวัย', grad: 'from-fuchsia-500 to-purple-600' },
          { label: 'ประถม (ป.1–ป.6)', val: `${d?.summary.primary ?? 0} คน`, sub: '6 ระดับชั้น', grad: 'from-amber-500 to-orange-600' },
          { label: 'มัธยม (ม.1–ม.3)', val: `${d?.summary.secondary ?? 0} คน`, sub: '3 ระดับชั้น', grad: 'from-emerald-600 to-teal-700' },
        ].map((k) => (
          <div key={k.label} className={`rounded-2xl bg-gradient-to-br ${k.grad} text-white p-3.5 shadow-sm`}>
            <div className="text-[10.5px] font-bold opacity-85">{k.label}</div>
            <div className="text-xl font-black mt-0.5">{k.val}</div>
            <div className="text-[10px] opacity-75">{k.sub}</div>
          </div>
        ))}
      </div>

      {/* TAB 1: MASTER STUDENTS DATABASE */}
      {subTab === 'students' && (
        <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อ / รหัสนักเรียน / เลข 13 หลัก / เบอร์โทร..."
                  className="w-64 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 font-bold"
                />
              </div>
              <select
                value={selectedTerm || d?.activeTermKey || '2569-2'}
                onChange={(e) => setSelectedTerm(e.target.value)}
                className="rounded-xl border border-indigo-300 bg-indigo-50 dark:bg-slate-950 px-3 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
              >
                {(d?.terms || []).map((t) => (
                  <option key={t.term_key} value={t.term_key}>
                    {t.label_th} ({t.total_students} คน){t.is_active ? ' ★ ใช้งานอยู่' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCurrentStudents}
                className="px-3.5 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 font-black inline-flex items-center gap-1 cursor-pointer hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> ส่งออก CSV ({d?.students.length ?? 0})
              </button>
              <button
                type="button"
                onClick={openAddStudent}
                className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มนักเรียนใหม่
              </button>
            </div>
          </div>

          {/* 10-Grade Quick Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGradeFilter('ALL')}
              className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                gradeFilter === 'ALL'
                  ? 'bg-slate-900 text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              ทุกชั้น ({d?.summary.total ?? 0})
            </button>
            {(d?.summary.byGrade || []).map((g) => {
              if (!isSuperAdmin && !(d?.accessScope.allowedGrades || []).includes(g.grade_level)) {
                return null;
              }
              return (
                <button
                  key={g.grade_level}
                  type="button"
                  onClick={() => setGradeFilter(g.grade_level)}
                  className={`px-3 py-1 rounded-full font-black text-[11px] cursor-pointer ${
                    gradeFilter === g.grade_level
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-indigo-50'
                  }`}
                >
                  {g.grade_level} ({g.total})
                </button>
              );
            })}
          </div>

          {/* Student Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[11.5px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-14">ชั้น</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-1.5 py-2 text-center w-12">เลขที่</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-20">รหัส นร.</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-left">ชื่อ - สกุล</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-36">เลข 13 หลัก</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-32">วัน/เดือน/ปีเกิด</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-left">ที่อยู่ปัจจุบัน</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-28">เบอร์โทรศัพท์</th>
                  <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-20">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/40">
                    <td className="border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center font-black">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10.5px]">
                        {s.grade_level}
                      </span>
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 text-center font-bold">
                      {s.student_number}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                      {s.student_code}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setQuickViewStudent(s)}
                        className="inline-flex items-center gap-2 text-left hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer group"
                        title="คลิกดูบัตรประจำตัวนักเรียน (Quick View)"
                      >
                        {s.photo_url ? (
                          <img
                            src={s.photo_url}
                            alt={s.full_name}
                            className="w-7 h-8 rounded-lg object-cover border border-slate-200 group-hover:border-indigo-400 shrink-0"
                          />
                        ) : (
                          <span className="w-7 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 group-hover:bg-indigo-100 group-hover:text-indigo-700 text-[10px] font-black inline-flex items-center justify-center shrink-0 border border-dashed border-slate-300">
                            {s.gender === 'M' ? 'ช' : 'ญ'}
                          </span>
                        )}
                        <span className="group-hover:underline">{s.full_name}</span>
                      </button>
                      {s.status === 'GRADUATED' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9.5px]">
                          จบการศึกษา
                        </span>
                      )}
                      {s.status === 'TRANSFERRED' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9.5px]">
                          ย้ายออก
                        </span>
                      )}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-2 text-center font-mono text-[10.5px]">
                      {s.national_id || '-'}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-2 text-center whitespace-nowrap">
                      {s.birth_date_th || '-'}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-2 text-[10.5px] text-slate-600 dark:text-slate-300">
                      {s.address || '-'}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-2 text-center font-mono text-[10.5px]">
                      {s.phone || s.guardian_phone || '-'}
                    </td>
                    <td className="border border-slate-200 dark:border-slate-800 px-1.5 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setQuickViewStudent(s)}
                          className="p-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 cursor-pointer"
                          title="ดูบัตรประจำตัวนักเรียน (Quick View)"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditStudent(s)}
                          className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-600 cursor-pointer"
                          title="แก้ไข"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`ยืนยันลบ ${s.full_name} ออกจากฐานข้อมูล?`)) {
                              deleteStudentMutation.mutate(s.id);
                            }
                          }}
                          className="p-1 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer"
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

      {/* TAB 2: MASTER TEACHERS & DUAL-ROLE ASSIGNMENTS */}
      {subTab === 'teachers' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-emerald-600" />
                  ฐานข้อมูลครูประจำชั้น &amp; สิทธิ์การใช้งาน (2 รูปแบบ)
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  <b>ฟิลด์บังคับ:</b> เฉพาะ <u>ชื่อ-นามสกุล</u> และ <u>ชั้นที่รับผิดชอบ</u> เท่านั้น ·
                  ส่วนเบอร์โทร, อีเมล, LINE ID, ตำแหน่ง, กลุ่มสาระฯ และข้อมูลส่วนตัวอื่นๆ <b>ไม่บังคับ (Optional)</b> · รองรับครูหลายคนต่อ 1 ชั้น และซิงค์ชื่อเข้าลายเซ็นแบบฟอร์ม A4 อัตโนมัติ!
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => openAddTeacher()}
                  className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <UserPlus className="w-4 h-4" /> เพิ่มรายชื่อครูใหม่
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <th className="border border-slate-200 dark:border-slate-700 px-3 py-2 text-left">ชื่อ - นามสกุล *</th>
                    <th className="border border-slate-200 dark:border-slate-700 px-3 py-2 text-center">ชั้นที่รับผิดชอบ *</th>
                    <th className="border border-slate-200 dark:border-slate-700 px-3 py-2 text-center">รูปแบบสิทธิ์ *</th>
                    <th className="border border-slate-200 dark:border-slate-700 px-3 py-2 text-left">เบอร์โทร / LINE ID (ไม่บังคับ)</th>
                    <th className="border border-slate-200 dark:border-slate-700 px-3 py-2 text-left">อีเมล / กลุ่มสาระฯ (ไม่บังคับ)</th>
                    {isSuperAdmin && (
                      <th className="border border-slate-200 dark:border-slate-700 px-2 py-2 text-center w-20">จัดการ</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(d?.teachers || []).map((t) => (
                    <tr key={t.id} className="hover:bg-emerald-50/30 dark:hover:bg-slate-800/40">
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          {t.photo_url ? (
                            <img
                              src={t.photo_url}
                              alt={t.full_name}
                              className="w-10 h-10 rounded-xl object-cover border border-emerald-200 shadow-2xs shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 font-black flex items-center justify-center shrink-0 text-xs">
                              {t.first_name?.slice(0, 1) || t.full_name.slice(0, 1) || 'ค'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-black text-slate-900 dark:text-white truncate">{t.full_name}</div>
                            <div className="text-[10.5px] text-slate-500">{t.position || 'ครูประจำชั้น'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-center">
                        <div className="flex flex-wrap justify-center gap-1">
                          {t.assigned_grades.map((g) => (
                            <span
                              key={g}
                              className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-black text-[10.5px]"
                            >
                              {g}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-center">
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-black text-[10.5px] ${
                            t.role_mode === 'SUPER_ADMIN'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {t.role_mode === 'SUPER_ADMIN' ? '👑 Super Admin' : '👩‍🏫 ครูประจำชั้น'}
                        </span>
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <div>{t.phone || '-'}</div>
                        {t.line_id && <div className="text-[10px] text-emerald-600">LINE: {t.line_id}</div>}
                      </td>
                      <td className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <div>{t.email || '-'}</div>
                        {t.subject_group && <div className="text-[10px] text-slate-400">{t.subject_group}</div>}
                      </td>
                      {isSuperAdmin && (
                        <td className="border border-slate-200 dark:border-slate-800 px-2 text-center">
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTeacher(t)}
                              className="p-1 rounded-lg hover:bg-indigo-100 text-indigo-600 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`ลบครู ${t.full_name}?`)) {
                                  deleteTeacherMutation.mutate(t.id);
                                }
                              }}
                              className="p-1 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 10-Grade Class-to-Teacher Matrix */}
          <div className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              ผังการจับคู่ครูประจำชั้นครบทั้ง 10 ระดับชั้น (อ.3 – ม.3)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {grades.map((g) => {
                const stat = d?.summary.byGrade.find((x) => x.grade_level === g);
                const matched = (d?.teachers || []).filter((t) => t.assigned_grades.includes(g));
                return (
                  <div
                    key={g}
                    className={`rounded-2xl border p-3 space-y-1.5 ${
                      matched.length > 0
                        ? 'border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm text-slate-900 dark:text-white">ชั้น {g}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-600 border border-slate-200 dark:border-slate-700">
                        {stat?.total ?? 0} คน
                      </span>
                    </div>
                    <div className="text-[10.5px] min-h-[28px] text-slate-600 dark:text-slate-300 space-y-1">
                      {matched.length > 0 ? (
                        matched.map((m) => (
                          <div key={m.id} className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                            {m.photo_url ? (
                              <img
                                src={m.photo_url}
                                alt={m.full_name}
                                className="w-5 h-5 rounded-full object-cover border border-emerald-300 shrink-0"
                              />
                            ) : (
                              <span className="w-5 h-5 rounded-full bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200 text-[9px] font-black flex items-center justify-center shrink-0">
                                {m.first_name?.slice(0, 1) || 'ค'}
                              </span>
                            )}
                            <span className="truncate">{m.full_name}</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-slate-400 italic">รอระบุครูประจำชั้น</span>
                      )}
                    </div>
                    {isSuperAdmin && (
                      <button
                        type="button"
                        onClick={() => openAddTeacher(g)}
                        className="w-full py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                      >
                        + เพิ่มครูชั้น {g}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TERM SNAPSHOTS & AUTO ACADEMIC YEAR PROMOTION */}
      {subTab === 'promotion' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-indigo-600" />
                ระบบจัดการข้อมูลรายเทอม &amp; วิเคราะห์การเลื่อนชั้นอัตโนมัติ (อ.3 → ม.3 → จบการศึกษา)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                ใช้ข้อมูลจากเทอมก่อนได้เลยหากไม่มีการเปลี่ยนแปลง หรือสั่งวิเคราะห์เลื่อนชั้นขึ้นปีการศึกษาใหม่อัตโนมัติ (อ.3→ป.1, ..., ป.6→ม.1, ม.1→ม.2, ม.2→ม.3, ม.3→จบการศึกษา)
              </p>
            </div>

            {isSuperAdmin ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                <label className="space-y-1">
                  <span className="font-bold">ภาคเรียนต้นทาง</span>
                  <input
                    disabled
                    value={d?.selectedTermKey || d?.activeTermKey || '2569-2'}
                    className="w-full rounded-xl border border-slate-300 bg-white/80 dark:bg-slate-900 px-3 py-2 font-mono font-black"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">ภาคเรียนปลายทาง (เช่น 2570-1)</span>
                  <input
                    value={targetTermKey}
                    onChange={(e) => setTargetTermKey(e.target.value)}
                    placeholder="2570-1"
                    className="w-full rounded-xl border border-indigo-300 bg-white dark:bg-slate-900 px-3 py-2 font-mono font-black"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">รูปแบบการยกยอด</span>
                  <select
                    value={promoMode}
                    onChange={(e) =>
                      setPromoMode(e.target.value as 'AUTO_PROMOTE_NEW_YEAR' | 'CLONE_SAME_YEAR')
                    }
                    className="w-full rounded-xl border border-indigo-300 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
                  >
                    <option value="AUTO_PROMOTE_NEW_YEAR">เลื่อนชั้นอัตโนมัติ (ขึ้นปีการศึกษาใหม่)</option>
                    <option value="CLONE_SAME_YEAR">คัดลอกชั้นเดิมจากเทอมก่อน (ปีเดียวกัน)</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={analyzePromoMutation.isPending}
                  onClick={() => analyzePromoMutation.mutate()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer shadow-sm"
                >
                  🔍 วิเคราะห์การเลื่อนชั้น
                </button>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                สงวนสิทธิ์เฉพาะ Super Admin สำหรับการเปิดภาคเรียนใหม่และเลื่อนชั้นทั้งโรงเรียน
              </div>
            )}

            {analysis && (
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                      ผลการวิเคราะห์: {analysis.sourceLabel} → {analysis.targetLabel}
                    </div>
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                      เดิม {analysis.summary.sourceActiveCount} คน · เลื่อนชั้นคงอยู่{' '}
                      <b>{analysis.summary.projectedActiveCount} คน</b> · จบการศึกษา ม.3{' '}
                      <b>{analysis.summary.projectedGraduatedCount} คน</b> ·{' '}
                      {analysis.summary.needsNewKindergartenNote}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activateAfter}
                        onChange={(e) => setActivateAfter(e.target.checked)}
                      />
                      สลับใช้งานเทอมใหม่ทันที
                    </label>
                    <button
                      type="button"
                      disabled={applyPromoMutation.isPending}
                      onClick={() => applyPromoMutation.mutate()}
                      className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer shadow"
                    >
                      ✅ ยืนยันสร้างภาคเรียน {analysis.targetTermKey}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {analysis.movements.map((m) => (
                    <div
                      key={m.from_grade}
                      className={`p-2.5 rounded-xl border text-center ${
                        m.is_graduating
                          ? 'bg-amber-50 border-amber-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="font-black text-xs flex items-center justify-center gap-1">
                        <span>{m.from_grade}</span>
                        <ArrowRight className="w-3 h-3 text-emerald-600" />
                        <span className={m.is_graduating ? 'text-amber-700' : 'text-emerald-700'}>
                          {m.to_grade}
                        </span>
                      </div>
                      <div className="text-lg font-black mt-0.5">{m.moving_count} คน</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Existing Term Snapshots */}
            <div className="space-y-2">
              <div className="font-black text-slate-700 dark:text-slate-200">
                ประวัติฐานข้อมูลนักเรียนแยกตามภาคเรียน ({d?.terms.length ?? 0} ภาคเรียน)
              </div>
              {(d?.terms || []).map((t) => (
                <div
                  key={t.term_key}
                  className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-black text-sm flex items-center gap-2">
                      <span>{t.label_th}</span>
                      <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {t.term_key}
                      </span>
                      {t.is_active && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                          กำลังใช้งานหลักทั้งระบบ
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      นักเรียน {t.total_students} คน (ชาย {t.male_count} / หญิง {t.female_count})
                      {t.graduated_count > 0 ? ` · จบการศึกษา ม.3 จำนวน ${t.graduated_count} คน` : ''}
                    </div>
                  </div>
                  {isSuperAdmin && !t.is_active && (
                    <button
                      type="button"
                      onClick={() => activateTermMutation.mutate(t.term_key)}
                      className="px-3.5 py-1.5 rounded-full bg-indigo-600 text-white font-black cursor-pointer"
                    >
                      ตั้งเป็นเทอมที่ใช้งานอยู่
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DOWNLOADABLE FORMS & TEMPLATES */}
      {subTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-[24px] border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <h3 className="text-base font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <UserCheck className="w-5 h-5" /> แบบฟอร์มกรอกข้อมูลครูประจำชั้น
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ออกแบบตามโครงสร้างที่กำหนด: <b>บังคับเฉพาะ ชื่อ-นามสกุล และ ชั้นที่รับผิดชอบ</b> (รองรับครู 1 ท่านหลายชั้น หรือ 1 ชั้นหลายท่าน) ส่วนเบอร์โทร, อีเมล, LINE ID, ตำแหน่ง, กลุ่มสาระฯ และหมายเหตุเป็นฟิลด์<b>ไม่บังคับ</b>
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadTeacherTemplate}
                className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> ดาวน์โหลดแบบฟอร์มครู (.CSV / Excel)
              </button>
              <button
                type="button"
                onClick={handlePrintBlankTeacherForm}
                className="px-4 py-2 rounded-full border border-emerald-400 text-emerald-800 font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> พิมพ์ใบสำรวจครูเปล่า (A4)
              </button>
            </div>
          </div>

          <div className="rounded-[24px] border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <h3 className="text-base font-black text-indigo-800 dark:text-indigo-300 flex items-center gap-2">
              <Users className="w-5 h-5" /> แบบฟอร์มข้อมูลนักเรียน (อ.3 – ม.3)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ตรงตามตารางทะเบียนจริงของโรงเรียนบ้านหาดเค็ดครบ 7 คอลัมน์ (`เลขที่`, `เลขประจำตัวนักเรียน`, `ชื่อ-สกุล`, `เลข 13 หลัก`, `วัน/เดือน/ปีเกิด`, `ที่อยู่ปัจจุบัน`, `เบอร์โทรศัพท์`) — โหลดเป็นไฟล์เปล่าหรือส่งออกข้อมูลทั้ง 74 คนได้ทันที
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadStudentTemplate}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> ดาวน์โหลดแบบฟอร์มเปล่า (.CSV)
              </button>
              <button
                type="button"
                onClick={handleExportCurrentStudents}
                className="px-4 py-2 rounded-full border border-indigo-400 text-indigo-800 font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" /> ส่งออกนักเรียนจริงทั้ง {d?.summary.total ?? 74} คน
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT TEACHER MODAL */}
      {teacherModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTeacherModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[26px] bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">
                {editingTeacherId ? 'แก้ไขข้อมูลครูประจำชั้น' : 'เพิ่มครูประจำชั้นเข้าฐานข้อมูลกลาง'}
              </h3>
              <button type="button" onClick={() => setTeacherModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
              <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300">
                ★ ส่วนที่ 1: ข้อมูลบังคับ (Required)
              </div>
              <label className="space-y-1 block">
                <span className="font-bold">ชื่อ - นามสกุล (รวมคำนำหน้า) *</span>
                <input
                  value={teacherForm.full_name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, full_name: e.target.value })}
                  placeholder="เช่น นางสาวสมศรี ใจดี"
                  className="w-full rounded-xl border border-emerald-300 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                />
              </label>
              <div className="space-y-1">
                <span className="font-bold block">ชั้นที่รับผิดชอบ * (เลือกได้มากกว่า 1 ชั้น)</span>
                <div className="flex flex-wrap gap-1.5">
                  {grades.map((g) => {
                    const checked = teacherForm.assigned_grades.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          setTeacherForm({
                            ...teacherForm,
                            assigned_grades: checked
                              ? teacherForm.assigned_grades.filter((x) => x !== g)
                              : [...teacherForm.assigned_grades, g],
                          })
                        }
                        className={`px-3 py-1 rounded-full font-black text-xs border cursor-pointer ${
                          checked
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-slate-800 border-slate-300'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="space-y-1 block">
                <span className="font-bold">รูปแบบสิทธิ์ในระบบ (2 รูปแบบ) *</span>
                <select
                  value={teacherForm.role_mode}
                  onChange={(e) =>
                    setTeacherForm({
                      ...teacherForm,
                      role_mode: e.target.value as 'SUPER_ADMIN' | 'HOMEROOM_TEACHER',
                    })
                  }
                  className="w-full rounded-xl border border-emerald-300 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                >
                  <option value="HOMEROOM_TEACHER">👩‍🏫 ครูประจำชั้น (เข้าถึงเฉพาะชั้น/ช่วงชั้นที่รับผิดชอบ)</option>
                  <option value="SUPER_ADMIN">👑 Super Admin (เข้าถึงและจัดการได้ครบทั้งโรงเรียน)</option>
                </select>
              </label>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="text-[11px] font-black text-slate-500">
                ส่วนที่ 2: ข้อมูลเพิ่มเติม &amp; รูปภาพครูประจำชั้น — ไม่บังคับ (Optional · เว้นว่างได้)
              </div>

              {/* Optional Teacher Profile Photo Upload */}
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900">
                {teacherForm.photo_url ? (
                  <img
                    src={teacherForm.photo_url}
                    alt="รูปภาพครูประจำชั้น"
                    className="w-16 h-20 rounded-xl object-cover border border-emerald-200 shadow-xs shrink-0"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-xl bg-emerald-50 dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 flex items-center justify-center text-[10px] font-bold text-slate-400 text-center px-1 shrink-0">
                    ยังไม่มีรูปครู
                  </div>
                )}
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="font-bold text-slate-700 dark:text-slate-200">
                    รูปภาพประจำตัวครูประจำชั้น (ไม่บังคับ)
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const dataUrl = await resizeImageFileToDataUrl(f, 600, 750, 0.8, 'teachers');
                        setTeacherForm((prev) => ({ ...prev, photo_url: dataUrl }));
                      } catch {
                        showToast('ไม่สามารถอ่านไฟล์รูปภาพครูได้');
                      }
                    }}
                    className="w-full text-[11px]"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>ย่อขนาดอัตโนมัติ (320×400px) เก็บลงฐานข้อมูล — เว้นว่างได้</span>
                    {teacherForm.photo_url && (
                      <button
                        type="button"
                        onClick={() => setTeacherForm((prev) => ({ ...prev, photo_url: '' }))}
                        className="text-rose-600 font-bold cursor-pointer hover:underline"
                      >
                        ลบรูป
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="font-bold">ตำแหน่ง</span>
                  <input
                    value={teacherForm.position}
                    onChange={(e) => setTeacherForm({ ...teacherForm, position: e.target.value })}
                    placeholder="ครูประจำชั้น / ครูประจำชั้นร่วม"
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">เบอร์โทรศัพท์</span>
                  <input
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    placeholder="08x-xxx-xxxx"
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">อีเมล</span>
                  <input
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                    placeholder="name@hadket.ac.th"
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">LINE ID</span>
                  <input
                    value={teacherForm.line_id}
                    onChange={(e) => setTeacherForm({ ...teacherForm, line_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">กลุ่มสาระการเรียนรู้</span>
                  <input
                    value={teacherForm.subject_group}
                    onChange={(e) => setTeacherForm({ ...teacherForm, subject_group: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">หมายเหตุ / ข้อมูลอื่นๆ</span>
                  <input
                    value={teacherForm.note}
                    onChange={(e) => setTeacherForm({ ...teacherForm, note: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTeacherModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={
                  !teacherForm.full_name.trim() ||
                  teacherForm.assigned_grades.length === 0 ||
                  saveTeacherMutation.isPending
                }
                onClick={() => saveTeacherMutation.mutate()}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-black disabled:opacity-50 cursor-pointer"
              >
                บันทึกข้อมูลครู
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT STUDENT MODAL */}
      {studentModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setStudentModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[26px] bg-white dark:bg-slate-900 p-5 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black">
                {editingStudentId ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียนใหม่เข้าฐานข้อมูลกลาง'}
              </h3>
              <button type="button" onClick={() => setStudentModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">ระดับชั้น *</span>
                <select
                  value={studentForm.grade_level}
                  onChange={(e) => setStudentForm({ ...studentForm, grade_level: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-bold"
                >
                  {(isSuperAdmin ? grades : d?.accessScope.allowedGrades || grades).map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold">เลขประจำตัวนักเรียน</span>
                <input
                  value={studentForm.student_code}
                  onChange={(e) => setStudentForm({ ...studentForm, student_code: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-bold">ชื่อ - สกุล (รวมคำนำหน้า) *</span>
                <input
                  value={studentForm.full_name}
                  onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })}
                  placeholder="เช่น เด็กชาย/เด็กหญิง ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-bold"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">เลขประจำตัว 13 หลัก</span>
                <input
                  value={studentForm.national_id}
                  onChange={(e) => setStudentForm({ ...studentForm, national_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">วัน/เดือน/ปีเกิด (พ.ศ.)</span>
                <input
                  value={studentForm.birth_date_th}
                  onChange={(e) => setStudentForm({ ...studentForm, birth_date_th: e.target.value })}
                  placeholder="เช่น 13 ตุลาคม 2563"
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-bold">รูปถ่ายประจำตัวนักเรียน — ไม่บังคับ (สำหรับต่อยอดทำบัตรประจำตัวนักเรียนโครงการต่างๆ)</span>
                <div className="flex items-center gap-3 p-2.5 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 dark:bg-slate-950">
                  {studentForm.photo_url ? (
                    <img
                      src={studentForm.photo_url}
                      alt="preview"
                      className="w-16 h-20 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-20 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-400 text-center px-1 shrink-0">
                      ยังไม่มีรูป
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const dataUrl = await resizeImageFileToDataUrl(f, 600, 750, 0.8, 'students');
                          setStudentForm((prev) => ({ ...prev, photo_url: dataUrl }));
                        } catch {
                          showToast('ไม่สามารถอ่านรูปภาพได้');
                        }
                      }}
                      className="w-full text-[11px]"
                    />
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span>ย่อขนาดอัตโนมัติ (320×400px) เก็บในฐานข้อมูล KRUPOCK.COM</span>
                      {studentForm.photo_url && (
                        <button
                          type="button"
                          onClick={() => setStudentForm((prev) => ({ ...prev, photo_url: '' }))}
                          className="text-rose-600 font-bold cursor-pointer hover:underline"
                        >
                          ลบรูป
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </label>
              <label className="space-y-1 col-span-2">
                <span className="font-bold">ที่อยู่ปัจจุบัน (ไม่บังคับ)</span>
                <input
                  value={studentForm.address}
                  onChange={(e) => setStudentForm({ ...studentForm, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">เบอร์โทรศัพท์ (ไม่บังคับ)</span>
                <input
                  value={studentForm.phone}
                  onChange={(e) => setStudentForm({ ...studentForm, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">สถานะ</span>
                <select
                  value={studentForm.status}
                  onChange={(e) =>
                    setStudentForm({
                      ...studentForm,
                      status: e.target.value as 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED',
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 font-bold"
                >
                  <option value="ACTIVE">กำลังศึกษา (ACTIVE)</option>
                  <option value="TRANSFERRED">ย้ายออก (TRANSFERRED)</option>
                  <option value="GRADUATED">จบการศึกษา (GRADUATED)</option>
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!studentForm.full_name.trim() || saveStudentMutation.isPending}
                onClick={() => saveStudentMutation.mutate()}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-black disabled:opacity-50 cursor-pointer"
              >
                บันทึกข้อมูลนักเรียน
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Smart Student ID Card Quick-View Modal */}
      <StudentIdQuickViewModal
        open={Boolean(quickViewStudent)}
        student={quickViewStudent}
        studentsList={filteredStudents}
        onSelectStudent={(s) => setQuickViewStudent(s)}
        onClose={() => setQuickViewStudent(null)}
        onEdit={(s) => {
          const found = (d?.students || []).find((x) => x.id === s.id);
          if (found) {
            setQuickViewStudent(null);
            openEditStudent(found);
          }
        }}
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
    </div>
  );
};
