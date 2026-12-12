import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CloudUpload,
  Copy,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Landmark,
  ListChecks,
  Loader2,
  MoreVertical,
  PieChart,
  Plus,
  Printer,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../lib/apiClient';
import { uploadImageToGoogleDrive } from '../services/googleDriveUpload';
import { ProjectReportPreviewModal } from '../components/classroom/ProjectReportPreviewModal';
import {
  computeProjectReportMetrics,
  createBanHatKhetSampleProject,
  createEmptyProjectReport,
  PROBLEM_OPTIONS_Q11,
  PROJECT_EVAL_CRITERIA_10,
  SATISFACTION_CRITERIA_12,
  SCHOOL_DEPARTMENT_PRESETS,
  SCHOOL_PLAN_PRESETS,
  SUMMARY_IMPACT_CRITERIA_15,
  SUPERVISION_CRITERIA_13,
  type ProjectReportPayload,
  type ProjectReportRecordDto,
} from '../components/classroom/projectReportTypes';

interface ProjectReportsListResponse {
  ok: boolean;
  storageSource: 'supabase-postgres' | 'local-cache';
  supabaseConnected: boolean;
  schoolDefaults: {
    schoolName: string;
    district: string;
    province: string;
    educationArea: string;
    directorName: string;
    academicYear: string;
    semester: string;
    logoUrl: string;
    currentUserName: string;
    teachers: Array<{ id: string; fullName: string; position: string; subjectGroup: string }>;
  };
  kpis: {
    totalProjects: number;
    completedCount: number;
    draftCount: number;
    submittedCount: number;
    totalBudgetReceived: number;
    totalBudgetSpent: number;
    totalBudgetRemaining: number;
    avgSatisfaction: number;
  };
  items: ProjectReportRecordDto[];
}

const SECTION_STEPS = [
  { id: 1, title: 'หน้าปก & คำนำ', short: '1. หน้าปก/คำนำ', icon: BookOpen },
  { id: 2, title: 'บันทึกข้อความ', short: '2. บันทึกข้อความ', icon: Landmark },
  { id: 3, title: 'แบบรายงาน (13 ข้อ)', short: '3. แบบรายงาน', icon: ListChecks },
  { id: 4, title: 'เนื้อหา & งบประมาณ', short: '4. เนื้อหา/งบฯ', icon: Wallet },
  { id: 5, title: 'การประเมิน & สรุปผล', short: '5. ประเมิน/สรุป', icon: PieChart },
  { id: 6, title: 'ภาคผนวก (ภาพกิจกรรม)', short: '6. ภาคผนวก', icon: ImageIcon },
  { id: 7, title: 'แบบสรุปผล & นิเทศ', short: '7. สรุปผล/นิเทศ', icon: Award },
  { id: 8, title: 'ความก้าวหน้า & ประเมิน', short: '8. ก้าวหน้า/ประเมิน', icon: Star },
] as const;

const THAI_MONTHS_LIST = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

function fmtMoney(n: number): string {
  return Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const ClassroomProjectReportsPage: React.FC = () => {
  const qc = useQueryClient();
  const [viewMode, setViewMode] = useState<'editor' | 'library'>('editor');
  const [activeStep, setActiveStep] = useState<number>(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [docStatus, setDocStatus] = useState<'DRAFT' | 'SUBMITTED' | 'COMPLETED'>('DRAFT');
  const [form, setForm] = useState<ProjectReportPayload>(() => createEmptyProjectReport());
  const [initializedFromDefaults, setInitializedFromDefaults] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(null);

  // Library filters
  const [yearFilter, setYearFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    const closeMenu = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    if (moreMenuOpen) document.addEventListener('mousedown', closeMenu);
    return () => document.removeEventListener('mousedown', closeMenu);
  }, [moreMenuOpen]);

  const listQuery = useQuery({
    queryKey: ['project-implementation-reports', yearFilter],
    queryFn: () =>
      apiRequest<ProjectReportsListResponse>(
        `/project-reports?academic_year=${encodeURIComponent(yearFilter)}`
      ),
  });

  const schoolDefaults = listQuery.data?.schoolDefaults;

  // Auto-fill Ban Hat Khet school context on initial blank editor load
  useEffect(() => {
    if (!schoolDefaults || initializedFromDefaults || editingId) return;
    setForm(
      createEmptyProjectReport({
        schoolName: schoolDefaults.schoolName,
        district: schoolDefaults.district,
        province: schoolDefaults.province,
        educationArea: schoolDefaults.educationArea,
        academicYear: schoolDefaults.academicYear,
        semester: schoolDefaults.semester,
        directorName: schoolDefaults.directorName,
        responsibleName: schoolDefaults.currentUserName,
        logoUrl: schoolDefaults.logoUrl,
        projectCode: String((listQuery.data?.items?.length || 0) + 1).padStart(2, '0'),
      })
    );
    setInitializedFromDefaults(true);
  }, [schoolDefaults, initializedFromDefaults, editingId, listQuery.data?.items?.length]);

  const metrics = useMemo(() => computeProjectReportMetrics(form), [form]);

  // =========================================================================
  // MUTATIONS (100% SUPABASE CRUD)
  // =========================================================================
  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; persistedToSupabase: boolean; item: ProjectReportRecordDto }>(
        '/project-reports',
        {
          method: 'POST',
          body: JSON.stringify({
            id: editingId || undefined,
            status: docStatus,
            report_payload: form,
          }),
        }
      ),
    onSuccess: async (res) => {
      setEditingId(res.item.id);
      await qc.invalidateQueries({ queryKey: ['project-implementation-reports'] });
      showToast(
        `บันทึกรายงานโครงการ "${res.item.project_name}" ลงฐานข้อมูล Supabase เรียบร้อยแล้ว!`,
        'ok'
      );
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกรายงานโครงการไม่สำเร็จ', 'err'),
  });

  const loadOneMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean; item: ProjectReportRecordDto }>(`/project-reports/${encodeURIComponent(id)}`),
    onSuccess: (res, _id) => {
      const base = createEmptyProjectReport({
        schoolName: schoolDefaults?.schoolName,
        district: schoolDefaults?.district,
        province: schoolDefaults?.province,
        educationArea: schoolDefaults?.educationArea,
        academicYear: schoolDefaults?.academicYear,
        directorName: schoolDefaults?.directorName,
        responsibleName: schoolDefaults?.currentUserName,
        logoUrl: schoolDefaults?.logoUrl,
      });
      setForm({
        ...base,
        ...(res.item.report_payload || {}),
      });
      setEditingId(res.item.id);
      setDocStatus(res.item.status || 'DRAFT');
      setViewMode('editor');
      setActiveStep(1);
      showToast(`โหลดรายงานโครงการ "${res.item.project_name}" จาก Supabase พร้อมแก้ไขแล้ว!`, 'ok');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'โหลดข้อมูลโครงการไม่สำเร็จ', 'err'),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ ok: boolean; item: ProjectReportRecordDto }>(
        `/project-reports/${encodeURIComponent(id)}/duplicate`,
        { method: 'POST' }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['project-implementation-reports'] });
      showToast(`ทำสำเนาโครงการ "${res.item.project_name}" ลง Supabase เรียบร้อย!`, 'ok');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ทำสำเนาไม่สำเร็จ', 'err'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/project-reports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async (_res, deletedId) => {
      if (editingId === deletedId) setEditingId(null);
      await qc.invalidateQueries({ queryKey: ['project-implementation-reports'] });
      showToast('ลบรายงานโครงการออกจากฐานข้อมูล Supabase เรียบร้อยแล้ว', 'ok');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ลบรายงานโครงการไม่สำเร็จ', 'err'),
  });

  // =========================================================================
  // IMAGE UPLOAD (GOOGLE DRIVE GAS SERVICE) & JSON IMPORT/EXPORT
  // =========================================================================
  const handleImageUpload = async (
    file: File | undefined,
    slotKey: 'cover' | 'logo' | 'garuda' | 'appendix'
  ) => {
    if (!file) return;
    setUploadingSlot(slotKey);
    try {
      const up = await uploadImageToGoogleDrive(file, {
        subFolder: 'project_reports',
        maxWidth: slotKey === 'logo' || slotKey === 'garuda' ? 500 : 1200,
        quality: 0.82,
      });
      if (slotKey === 'cover') {
        setForm((p) => ({ ...p, coverImageUrl: up.directUrl }));
      } else if (slotKey === 'logo') {
        setForm((p) => ({ ...p, schoolLogoUrl: up.directUrl }));
      } else if (slotKey === 'garuda') {
        setForm((p) => ({ ...p, garudaImageUrl: up.directUrl }));
      } else {
        setForm((p) => ({
          ...p,
          appendixPhotos: [
            ...p.appendixPhotos,
            {
              id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              url: up.directUrl,
              caption: '',
            },
          ],
        }));
      }
      showToast(
        up.provider === 'google_drive'
          ? 'อัปโหลดรูปภาพไปยัง Google Drive เรียบร้อย!'
          : 'เตรียมรูปภาพเรียบร้อยแล้ว!',
        'ok'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ', 'err');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(form, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ProjectReport_${form.projectCode || '01'}_${form.academicYear || '2569'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMoreMenuOpen(false);
    showToast('ส่งออกไฟล์ข้อมูลโครงการ (.json) เรียบร้อยแล้ว!', 'ok');
  };

  const handleImportJson = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as Partial<ProjectReportPayload>;
        const base = createEmptyProjectReport({
          schoolName: schoolDefaults?.schoolName,
          district: schoolDefaults?.district,
          province: schoolDefaults?.province,
          educationArea: schoolDefaults?.educationArea,
          directorName: schoolDefaults?.directorName,
          responsibleName: schoolDefaults?.currentUserName,
          logoUrl: schoolDefaults?.logoUrl,
        });
        setForm({ ...base, ...parsed });
        setMoreMenuOpen(false);
        showToast('นำเข้าไฟล์ข้อมูลโครงการ (.json) เรียบร้อยแล้ว!', 'ok');
      } catch {
        showToast('ไฟล์ JSON ไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', 'err');
      }
    };
    reader.readAsText(file);
  };

  const handleStartNewReport = () => {
    setEditingId(null);
    setDocStatus('DRAFT');
    setForm(
      createEmptyProjectReport({
        schoolName: schoolDefaults?.schoolName,
        district: schoolDefaults?.district,
        province: schoolDefaults?.province,
        educationArea: schoolDefaults?.educationArea,
        academicYear: schoolDefaults?.academicYear,
        semester: schoolDefaults?.semester,
        directorName: schoolDefaults?.directorName,
        responsibleName: schoolDefaults?.currentUserName,
        logoUrl: schoolDefaults?.logoUrl,
        projectCode: String((listQuery.data?.items?.length || 0) + 1).padStart(2, '0'),
      })
    );
    setViewMode('editor');
    setActiveStep(1);
  };

  const handleLoadSample = () => {
    setForm(
      createBanHatKhetSampleProject({
        schoolName: schoolDefaults?.schoolName,
        directorName: schoolDefaults?.directorName,
        responsibleName: schoolDefaults?.currentUserName || 'นายปิยะพันธุ์ ขันไร่',
        logoUrl: schoolDefaults?.logoUrl,
        academicYear: schoolDefaults?.academicYear || '2569',
      })
    );
    showToast('เติมข้อมูลตัวอย่างโครงการโรงเรียนบ้านหาดเค็ดครบทั้ง 8 ส่วนแล้ว — กด "ดูเอกสาร / พิมพ์" เพื่อดูรูปเล่ม A4 ได้ทันที!', 'ok');
  };

  const handleResetAll = () => {
    if (!window.confirm('ต้องการล้างข้อมูลในแบบฟอร์มทั้งหมดและเริ่มกรอกใหม่หรือไม่?')) return;
    handleStartNewReport();
    setMoreMenuOpen(false);
    showToast('ล้างข้อมูลแบบฟอร์มเรียบร้อยแล้ว', 'ok');
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (listQuery.data?.items || []).filter((it) => {
      if (!q) return true;
      return (
        it.project_name.toLowerCase().includes(q) ||
        it.department_group.toLowerCase().includes(q) ||
        it.responsible_name.toLowerCase().includes(q) ||
        it.project_code.toLowerCase().includes(q)
      );
    });
  }, [listQuery.data?.items, searchQuery]);

  const teacherSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...(schoolDefaults?.teachers || []).map((t) => t.fullName),
            schoolDefaults?.currentUserName || '',
          ].filter(Boolean)
        )
      ),
    [schoolDefaults]
  );

  const inputCls =
    'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition';

  return (
    <div className="space-y-4 text-xs">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-5 py-3 rounded-full text-xs font-black shadow-2xl flex items-center gap-2 ${
            toast.tone === 'ok' ? 'bg-slate-900 text-white' : 'bg-rose-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Hidden JSON File Importer */}
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          handleImportJson(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Datalists for Ban Hat Khet School context */}
      <datalist id="krupock-dept-presets">
        {SCHOOL_DEPARTMENT_PRESETS.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="krupock-plan-presets">
        {SCHOOL_PLAN_PRESETS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <datalist id="krupock-teacher-presets">
        {teacherSuggestions.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      {/* =================================================================== */}
      {/* TOP HEADER BAR (100% FAITHFUL TO REFERENCE + SUPABASE REPO SWITCH)  */}
      {/* =================================================================== */}
      <div className="rounded-[24px] border border-blue-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 via-sky-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight">
                ระบบรายงานผลการดำเนินโครงการ
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[10px] font-black inline-flex items-center gap-1">
                <Database className="w-3 h-3" />
                Supabase 100% · {listQuery.data?.kpis.totalProjects ?? 0} โครงการ
              </span>
            </div>
            <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              รูปแบบมาตรฐานสถานศึกษา (พร้อมพิมพ์ A4) · {form.schoolName || 'โรงเรียนบ้านหาดเค็ด'}
              {editingId ? ' · กำลังแก้ไขเอกสารจากฐานข้อมูล' : ' · เอกสารใหม่'}
            </p>
          </div>
        </div>

        {/* Mode Switcher & Primary Toolbar Buttons (Matches Reference Screenshots!) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              data-testid="proj-tab-editor"
              onClick={() => setViewMode('editor')}
              className={`px-3 py-1 rounded-full font-black cursor-pointer transition inline-flex items-center gap-1 ${
                viewMode === 'editor'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> จัดทำรายงาน (8 ส่วน)
            </button>
            <button
              type="button"
              data-testid="proj-tab-library"
              onClick={() => setViewMode('library')}
              className={`px-3 py-1 rounded-full font-black cursor-pointer transition inline-flex items-center gap-1 ${
                viewMode === 'library'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" /> คลังโครงการ ({listQuery.data?.items.length ?? 0})
            </button>
          </div>

          <button
            type="button"
            data-testid="proj-sample-btn"
            onClick={handleLoadSample}
            className="px-3.5 py-2 rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-800 dark:text-sky-200 font-black inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> ข้อมูลตัวอย่าง
          </button>

          <button
            type="button"
            data-testid="proj-save-btn"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="px-4 py-2 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-800 dark:text-blue-200 font-black inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CloudUpload className="w-3.5 h-3.5" />
            )}
            บันทึก
          </button>

          {/* 3-Dot More Menu (Export JSON / Import JSON / Reset All — exact reference clone!) */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              data-testid="proj-more-menu-btn"
              onClick={() => setMoreMenuOpen((v) => !v)}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 flex items-center justify-center cursor-pointer text-slate-700 dark:text-slate-200"
              title="ตัวเลือกเพิ่มเติม"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {moreMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-50 w-52 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 overflow-hidden">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="w-full px-4 py-2.5 text-left font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-blue-600" /> ส่งออกไฟล์ (.json)
                </button>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="w-full px-4 py-2.5 text-left font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-sky-600" /> นำเข้าไฟล์ (.json)
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="w-full px-4 py-2.5 text-left font-black text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> ล้างข้อมูลทั้งหมด
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="proj-preview-print-btn"
            onClick={() => setPreviewOpen(true)}
            className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer transition"
          >
            <Printer className="w-4 h-4" /> ดูเอกสาร / พิมพ์
          </button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* VIEW 1: SUPABASE MULTI-PROJECT REPOSITORY & KPI DASHBOARD           */}
      {/* =================================================================== */}
      {viewMode === 'library' && (
        <div className="space-y-4">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-[11px] font-bold text-slate-500">โครงการทั้งหมดบน Supabase</div>
              <div className="text-2xl font-black text-blue-700 dark:text-blue-300 mt-1 tabular-nums">
                {listQuery.data?.kpis.totalProjects ?? 0} โครงการ
              </div>
              <div className="text-[10.5px] text-slate-400">
                เสร็จสมบูรณ์ {listQuery.data?.kpis.completedCount ?? 0} · ร่าง {listQuery.data?.kpis.draftCount ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-[11px] font-bold text-slate-500">งบประมาณได้รับรวม</div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                {fmtMoney(listQuery.data?.kpis.totalBudgetReceived ?? 0)} ฿
              </div>
              <div className="text-[10.5px] text-slate-400">รวม 4 แหล่งงบประมาณสถานศึกษา</div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-[11px] font-bold text-slate-500">เบิกจ่ายจริง / คงเหลือ</div>
              <div className="text-xl font-black text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
                {fmtMoney(listQuery.data?.kpis.totalBudgetSpent ?? 0)} ฿
              </div>
              <div className="text-[10.5px] text-emerald-600 font-bold">
                คงเหลือ {fmtMoney(listQuery.data?.kpis.totalBudgetRemaining ?? 0)} ฿
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-[11px] font-bold text-slate-500">ความพึงพอใจเฉลี่ยรวม</div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-300 mt-1 tabular-nums">
                {(listQuery.data?.kpis.avgSatisfaction ?? 0).toFixed(2)} / 5.00
              </div>
              <div className="text-[10.5px] text-slate-400">เกณฑ์มาตรฐาน สพฐ. ≥ 4.00</div>
            </div>
          </div>

          {/* Search & Action Toolbar */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อโครงการ, ลำดับโครงการ, ฝ่ายงาน หรือผู้รับผิดชอบ..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold"
                />
              </div>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-black"
              >
                <option value="ALL">ทุกปีการศึกษา</option>
                <option value="2569">ปีการศึกษา 2569</option>
                <option value="2570">ปีการศึกษา 2570</option>
                <option value="2568">ปีการศึกษา 2568</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleStartNewReport}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" /> สร้างรายงานโครงการใหม่
            </button>
          </div>

          {/* Saved Reports Table */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
            {listQuery.isLoading ? (
              <div className="p-10 text-center text-slate-400 font-bold flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                กำลังโหลดคลังรายงานโครงการจากฐานข้อมูล Supabase...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <FolderKanban className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="font-black text-slate-600 dark:text-slate-300">
                  ยังไม่มีรายงานโครงการที่บันทึกไว้ในฐานข้อมูล Supabase
                </div>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartNewReport}
                    className="px-4 py-2 rounded-full bg-blue-600 text-white font-black cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> เริ่มสร้างโครงการแรก
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleLoadSample();
                      setViewMode('editor');
                    }}
                    className="px-4 py-2 rounded-full bg-sky-100 text-sky-900 font-black cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4" /> โหลดข้อมูลตัวอย่าง
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-black">ลำดับ / ปี</th>
                      <th className="px-4 py-3 font-black">ชื่อโครงการ / ฝ่ายงาน</th>
                      <th className="px-4 py-3 font-black">ผู้รับผิดชอบ</th>
                      <th className="px-4 py-3 font-black text-right">งบได้รับ / จ่ายจริง</th>
                      <th className="px-4 py-3 font-black text-center">พึงพอใจ / คะแนนประเมิน</th>
                      <th className="px-4 py-3 font-black text-center">สถานะ</th>
                      <th className="px-4 py-3 font-black text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredItems.map((it) => (
                      <tr key={it.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 whitespace-nowrap font-black text-blue-700 dark:text-blue-300">
                          #{it.project_code} / {it.academic_year}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-black text-slate-900 dark:text-white">
                            {it.project_name}
                          </div>
                          <div className="text-[10.5px] text-slate-500">
                            {it.department_group || '-'} · {it.plan_name || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold">
                          {it.responsible_name || '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums">
                          <div className="font-black text-slate-900 dark:text-white">
                            {fmtMoney(it.budget_received)} ฿
                          </div>
                          <div className="text-[10.5px] text-emerald-700 font-bold">
                            ใช้จริง {fmtMoney(it.budget_spent)} ฿
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-black text-[10.5px]">
                            {Number(it.satisfaction_avg || 0).toFixed(2)} ({it.satisfaction_level})
                          </span>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            สรุป {it.summary_score_45}/45 · นิเทศ {it.supervision_score_65}/65 · ประเมิน {it.evaluation_score_30}/30
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                              it.status === 'COMPLETED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : it.status === 'SUBMITTED'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {it.status === 'COMPLETED'
                              ? 'เสร็จสมบูรณ์'
                              : it.status === 'SUBMITTED'
                              ? 'เสนอพิจารณา'
                              : 'ฉบับร่าง'}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => loadOneMutation.mutate(it.id)}
                              className="px-3 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-black cursor-pointer"
                            >
                              เปิดแก้ไข / พิมพ์
                            </button>
                            <button
                              type="button"
                              onClick={() => duplicateMutation.mutate(it.id)}
                              title="ทำสำเนาโครงการ"
                              className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`ต้องการลบรายงานโครงการ "${it.project_name}" ออกจาก Supabase?`)) {
                                  deleteMutation.mutate(it.id);
                                }
                              }}
                              title="ลบโครงการ"
                              className="p-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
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
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: 8-SECTION FORM EDITOR (100% CLONE OF REFERENCE LAYOUT!)     */}
      {/* =================================================================== */}
      {viewMode === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT SIDEBAR: 8 DOCUMENT SECTIONS NAVIGATION */}
          <aside className="lg:col-span-3 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3 lg:sticky lg:top-4">
            <div className="flex items-center justify-between px-1">
              <span className="font-black text-slate-700 dark:text-slate-200">ส่วนประกอบเอกสาร</span>
              <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[10px] font-black">
                8 ส่วน
              </span>
            </div>

            <div className="space-y-1">
              {SECTION_STEPS.map((st) => {
                const active = activeStep === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`proj-step-${st.id}`}
                    onClick={() => setActiveStep(st.id)}
                    className={`w-full px-3 py-2.5 rounded-2xl text-left flex items-center gap-2.5 transition cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-200 font-black ring-1 ring-blue-200 dark:ring-blue-800'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 font-bold'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {st.id}
                    </span>
                    <span className="truncate">{st.title}</span>
                  </button>
                );
              })}
            </div>

            {/* Status selector */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <label className="text-[10.5px] font-bold text-slate-500 block px-1">
                สถานะเอกสารบน Supabase:
              </label>
              <select
                value={docStatus}
                onChange={(e) => setDocStatus(e.target.value as 'DRAFT' | 'SUBMITTED' | 'COMPLETED')}
                className={inputCls}
              >
                <option value="DRAFT">ฉบับร่าง (กำลังจัดทำ)</option>
                <option value="SUBMITTED">เสนอผู้บริหารพิจารณา</option>
                <option value="COMPLETED">ดำเนินการเสร็จสมบูรณ์</option>
              </select>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 hover:brightness-105 text-white font-black inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Printer className="w-4 h-4" /> พรีวิวเอกสาร A4 &amp; สั่งพิมพ์
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="w-full py-1.5 text-center text-[11px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                ล้างข้อมูลทั้งหมด
              </button>
            </div>
          </aside>

          {/* RIGHT MAIN FORM PANEL */}
          <div className="lg:col-span-9 space-y-4">
            <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5">
              {/* =========================================================== */}
              {/* SECTION 1: COVER & PREFACE (ข้อมูลหน้าปก และ คำนำ)          */}
              {/* =========================================================== */}
              {activeStep === 1 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                      <BookOpen className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        ส่วนที่ 1: ข้อมูลหน้าปก และ คำนำ
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        ข้อมูลพื้นฐานของโครงการและสถานศึกษา (เชื่อมโยงไปแสดงในทุกหน้าของเอกสารอัตโนมัติ)
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    <label className="block space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        ชื่อโครงการ / กิจกรรม <span className="text-rose-500">*</span>
                      </span>
                      <input
                        data-testid="proj-name-input"
                        value={form.projectName}
                        onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                        placeholder="เช่น โครงการยกระดับผลสัมฤทธิ์ทางการเรียน..."
                        className={inputCls}
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <label className="sm:col-span-6 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">
                          ชื่องาน / กิจกรรมย่อย (ถ้ามี)
                        </span>
                        <input
                          value={form.subActivityName}
                          onChange={(e) => setForm({ ...form, subActivityName: e.target.value })}
                          placeholder="ระบุชื่องาน/กิจกรรม"
                          className={inputCls}
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">ลำดับโครงการ</span>
                        <input
                          value={form.projectCode}
                          onChange={(e) => setForm({ ...form, projectCode: e.target.value })}
                          placeholder="01"
                          className={`${inputCls} text-center`}
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">ภาคเรียนที่</span>
                        <input
                          value={form.semester}
                          onChange={(e) => setForm({ ...form, semester: e.target.value })}
                          placeholder="1 / 2"
                          className={`${inputCls} text-center`}
                        />
                      </label>
                      <label className="sm:col-span-2 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">ปีการศึกษา</span>
                        <input
                          value={form.academicYear}
                          onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                          placeholder="2569"
                          className={`${inputCls} text-center`}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">
                          ฝ่าย / กลุ่มสาระการเรียนรู้ / งาน
                        </span>
                        <input
                          list="krupock-dept-presets"
                          value={form.departmentGroup}
                          onChange={(e) => setForm({ ...form, departmentGroup: e.target.value })}
                          placeholder="เช่น กลุ่มบริหารวิชาการ / กลุ่มสาระฯ วิทยาศาสตร์"
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">แผนงาน</span>
                        <input
                          list="krupock-plan-presets"
                          value={form.planName}
                          onChange={(e) => setForm({ ...form, planName: e.target.value })}
                          placeholder="เช่น แผนงานบริหารจัดการศึกษา"
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <label className="sm:col-span-6 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">ชื่อโรงเรียน</span>
                        <input
                          value={form.schoolName}
                          onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                          placeholder="โรงเรียนบ้านหาดเค็ด"
                          className={inputCls}
                        />
                      </label>
                      <label className="sm:col-span-3 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">อำเภอ</span>
                        <input
                          value={form.district}
                          onChange={(e) => setForm({ ...form, district: e.target.value })}
                          placeholder="ภูเพียง"
                          className={inputCls}
                        />
                      </label>
                      <label className="sm:col-span-3 space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">จังหวัด</span>
                        <input
                          value={form.province}
                          onChange={(e) => setForm({ ...form, province: e.target.value })}
                          placeholder="น่าน"
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        สำนักงานเขตพื้นที่การศึกษา
                      </span>
                      <input
                        value={form.educationArea}
                        onChange={(e) => setForm({ ...form, educationArea: e.target.value })}
                        placeholder="เช่น สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1"
                        className={inputCls}
                      />
                    </label>

                    {/* Cover Photo & School Logo Upload Cards (Google Drive GAS) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-2xl border border-sky-200/80 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-950/50 p-4 space-y-3">
                        <div className="flex items-center gap-3">
                          {form.coverImageUrl ? (
                            <img
                              src={form.coverImageUrl}
                              alt="cover"
                              className="w-14 h-14 rounded-xl object-cover border border-sky-200 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                              <ImageIcon className="w-6 h-6" />
                            </div>
                          )}
                          <div>
                            <div className="font-black text-slate-800 dark:text-white">ภาพหน้าปกโครงการ</div>
                            <div className="text-[10.5px] text-slate-500">
                              อัปโหลดภาพเพื่อแสดงกลางหน้าปก (เก็บผ่าน Google Drive GAS)
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer">
                            {uploadingSlot === 'cover' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>เลือกภาพปก</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleImageUpload(e.target.files?.[0], 'cover')}
                            />
                          </label>
                          {form.coverImageUrl && (
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, coverImageUrl: '' })}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold cursor-pointer"
                            >
                              ลบรูป
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-sky-200/80 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-950/50 p-4 space-y-3">
                        <div className="flex items-center gap-3">
                          {form.schoolLogoUrl ? (
                            <img
                              src={form.schoolLogoUrl}
                              alt="logo"
                              className="w-14 h-14 rounded-xl object-contain bg-white p-1 border border-sky-200 shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-sky-200 flex items-center justify-center text-sky-600 shrink-0">
                              <Landmark className="w-6 h-6" />
                            </div>
                          )}
                          <div>
                            <div className="font-black text-slate-800 dark:text-white">ตรา/โลโก้โรงเรียน</div>
                            <div className="text-[10.5px] text-slate-500">
                              แสดงบนหัวแบบรายงานและหน้าเอกสาร (ดึงจาก CMS อัตโนมัติ)
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer">
                            {uploadingSlot === 'logo' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Upload className="w-3.5 h-3.5" />
                            )}
                            <span>เลือกโลโก้</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleImageUpload(e.target.files?.[0], 'logo')}
                            />
                          </label>
                          {form.schoolLogoUrl && (
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, schoolLogoUrl: '' })}
                              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold cursor-pointer"
                            >
                              ลบรูป
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Preface Fields ("ข้อความในหน้า คำนำ") */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <h3 className="font-black text-sm text-indigo-800 dark:text-indigo-300">
                        ✎ ข้อความในหน้า “คำนำ”
                      </h3>
                      <label className="block space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">จัดทำขึ้นเพื่อ...</span>
                        <textarea
                          rows={2}
                          value={form.prefacePurpose}
                          onChange={(e) => setForm({ ...form, prefacePurpose: e.target.value })}
                          placeholder="ระบุวัตถุประสงค์โดยสรุปในคำนำ..."
                          className={inputCls}
                        />
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="font-black text-slate-700 dark:text-slate-200">
                            ผลการดำเนินงานช่วยให้โรงเรียนได้พัฒนา...
                          </span>
                          <textarea
                            rows={2}
                            value={form.prefaceDeveloped}
                            onChange={(e) => setForm({ ...form, prefaceDeveloped: e.target.value })}
                            placeholder="ระบุสิ่งที่ได้รับการพัฒนา..."
                            className={inputCls}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-black text-slate-700 dark:text-slate-200">ส่งผลให้...</span>
                          <textarea
                            rows={2}
                            value={form.prefaceImpact}
                            onChange={(e) => setForm({ ...form, prefaceImpact: e.target.value })}
                            placeholder="ระบุผลลัพธ์ที่เกิดขึ้น..."
                            className={inputCls}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="font-black text-slate-700 dark:text-slate-200">
                            ผู้ลงนามคำนำ (หัวหน้ากลุ่มสาระฯ/งาน/โครงการ)
                          </span>
                          <input
                            list="krupock-teacher-presets"
                            value={form.prefaceSignerName}
                            onChange={(e) => setForm({ ...form, prefaceSignerName: e.target.value })}
                            placeholder="เช่น นายปิยะพันธุ์ ขันไร่"
                            className={inputCls}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-black text-slate-700 dark:text-slate-200">
                            ตำแหน่งผู้ลงนามคำนำ
                          </span>
                          <input
                            value={form.prefaceSignerPosition}
                            onChange={(e) => setForm({ ...form, prefaceSignerPosition: e.target.value })}
                            placeholder="หัวหน้ากลุ่มสาระฯ/งาน/โครงการ"
                            className={inputCls}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 2: OFFICIAL MEMORANDUM (บันทึกข้อความ)              */}
              {/* =========================================================== */}
              {activeStep === 2 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        ส่วนที่ 2: บันทึกข้อความเสนอรายงานผลการปฏิบัติงาน
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        บันทึกข้อความราชการพร้อมตราครุฑ และตารางลงนามความเห็นผู้บังคับบัญชา 3 ระดับ
                      </p>
                    </div>
                  </div>

                  {/* Garuda Upload Banner */}
                  <div className="rounded-2xl border border-sky-200/80 dark:border-slate-700 bg-sky-50/50 dark:bg-slate-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-white border border-sky-200 flex items-center justify-center overflow-hidden">
                        {form.garudaImageUrl ? (
                          <img src={form.garudaImageUrl} alt="garuda" className="w-9 h-9 object-contain" />
                        ) : (
                          <Landmark className="w-5 h-5 text-blue-700" />
                        )}
                      </div>
                      <div>
                        <div className="font-black text-slate-800 dark:text-white">
                          รูปตราครุฑ (สำหรับหัวบันทึกข้อความ)
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          หากไม่อัปโหลด ระบบจะแสดงตราครุฑมาตรฐานราชการให้อัตโนมัติ
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer">
                        {uploadingSlot === 'garuda' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        อัปโหลดตราครุฑ
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleImageUpload(e.target.files?.[0], 'garuda')}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, garudaImageUrl: '' })}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-bold cursor-pointer"
                      >
                        ใช้ค่าเริ่มต้น
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">ที่ (เลขที่หนังสือ)</span>
                      <input
                        value={form.memoDocNo}
                        onChange={(e) => setForm({ ...form, memoDocNo: e.target.value })}
                        placeholder="เช่น พิเศษ/2569"
                        className={inputCls}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">วันที่</span>
                      <input
                        value={form.memoDay}
                        onChange={(e) => setForm({ ...form, memoDay: e.target.value })}
                        placeholder="12"
                        className={`${inputCls} text-center`}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">เดือน</span>
                      <select
                        value={form.memoMonth}
                        onChange={(e) => setForm({ ...form, memoMonth: e.target.value })}
                        className={inputCls}
                      >
                        {THAI_MONTHS_LIST.map((mo) => (
                          <option key={mo} value={mo}>
                            {mo}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">พ.ศ.</span>
                      <input
                        value={form.memoYear}
                        onChange={(e) => setForm({ ...form, memoYear: e.target.value })}
                        placeholder="2569"
                        className={`${inputCls} text-center`}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-black text-slate-700 dark:text-slate-200">
                      หน่วยงานที่จัด (ด้วย...................................จัดดำเนินโครงการ/กิจกรรม)
                    </span>
                    <input
                      value={form.memoOrganizer}
                      onChange={(e) => setForm({ ...form, memoOrganizer: e.target.value })}
                      placeholder="เช่น กลุ่มบริหารวิชาการ ร่วมกับคณะครูโรงเรียนบ้านหาดเค็ด"
                      className={inputCls}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-black text-slate-700 dark:text-slate-200">
                      รายละเอียดการดำเนินโครงการในบันทึกข้อความ
                    </span>
                    <textarea
                      rows={3}
                      value={form.memoDetail}
                      onChange={(e) => setForm({ ...form, memoDetail: e.target.value })}
                      placeholder="ระบุวันเวลา สถานที่ และสาระสำคัญของการจัดกิจกรรม..."
                      className={inputCls}
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-black text-slate-700 dark:text-slate-200">
                      ชื่อผู้รับผิดชอบกิจกรรม (ผู้ลงนามบันทึกข้อความ)
                    </span>
                    <input
                      list="krupock-teacher-presets"
                      value={form.responsibleName}
                      onChange={(e) => setForm({ ...form, responsibleName: e.target.value })}
                      placeholder="เช่น นายปิยะพันธุ์ ขันไร่"
                      className={inputCls}
                    />
                  </label>

                  {/* 3-Column Signatory Table Config */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <h3 className="font-black text-sm text-indigo-800 dark:text-indigo-300">
                      ข้อมูลช่องลงนามผู้บังคับบัญชา (ตารางท้ายบันทึกข้อความ)
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-3.5 space-y-2">
                        <div className="font-black text-slate-800 dark:text-white">1. หัวหน้ากลุ่มสาระฯ/งาน</div>
                        <input
                          list="krupock-teacher-presets"
                          value={form.headName}
                          onChange={(e) => setForm({ ...form, headName: e.target.value })}
                          placeholder="ชื่อ-สกุล หัวหน้ากลุ่มสาระฯ/งาน"
                          className={inputCls}
                        />
                        <input
                          value={form.headComment}
                          onChange={(e) => setForm({ ...form, headComment: e.target.value })}
                          placeholder="ความเห็น (เว้นว่างได้)"
                          className={inputCls}
                        />
                      </div>

                      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-3.5 space-y-2">
                        <div className="font-black text-slate-800 dark:text-white">2. รองผู้อำนวยการ</div>
                        <input
                          value={form.deputyGroup}
                          onChange={(e) => setForm({ ...form, deputyGroup: e.target.value })}
                          placeholder="กลุ่มบริหาร... (เช่น วิชาการ)"
                          className={inputCls}
                        />
                        <input
                          list="krupock-teacher-presets"
                          value={form.deputyName}
                          onChange={(e) => setForm({ ...form, deputyName: e.target.value })}
                          placeholder="ชื่อ-สกุล รองผู้อำนวยการ (ถ้ามี)"
                          className={inputCls}
                        />
                        <input
                          value={form.deputyComment}
                          onChange={(e) => setForm({ ...form, deputyComment: e.target.value })}
                          placeholder="ความเห็น (เว้นว่างได้)"
                          className={inputCls}
                        />
                      </div>

                      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/60 p-3.5 space-y-2">
                        <div className="font-black text-slate-800 dark:text-white">3. ผู้อำนวยการโรงเรียน</div>
                        <input
                          value={form.directorName}
                          onChange={(e) => setForm({ ...form, directorName: e.target.value })}
                          placeholder="ชื่อ-สกุล ผู้อำนวยการโรงเรียน"
                          className={inputCls}
                        />
                        <input
                          value={form.directorComment}
                          onChange={(e) => setForm({ ...form, directorComment: e.target.value })}
                          placeholder="ความเห็น (เช่น ทราบ / อนุมัติ)"
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 3: 13-ITEM IMPLEMENTATION REPORT (แบบรายงาน 13 ข้อ) */}
              {/* =========================================================== */}
              {activeStep === 3 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 flex items-center justify-center shrink-0">
                      <ListChecks className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        ส่วนที่ 3: แบบรายงานการดำเนินงาน/กิจกรรม/โครงการ (13 รายการ)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        เลือกเครื่องหมาย ✓ และกรอกรายละเอียดตามแบบฟอร์มมาตรฐาน สพฐ.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-sky-100 dark:border-slate-800 bg-sky-50/40 dark:bg-slate-950/50 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">ประเภทงาน/กิจกรรม</span>
                        <select
                          value={form.activityType}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              activityType: e.target.value as ProjectReportPayload['activityType'],
                            })
                          }
                          className={inputCls}
                        >
                          <option value="งาน/กิจกรรมตามแผน">งาน/กิจกรรมตามแผน</option>
                          <option value="งาน/กิจกรรมเพิ่มเติม">งาน/กิจกรรมเพิ่มเติม</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">เริ่มดำเนินการ</span>
                        <input
                          value={form.startDateText}
                          onChange={(e) => setForm({ ...form, startDateText: e.target.value })}
                          placeholder="เช่น 1 พฤศจิกายน 2569"
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-black text-slate-700 dark:text-slate-200">สิ้นสุดการดำเนินการ</span>
                        <input
                          value={form.endDateText}
                          onChange={(e) => setForm({ ...form, endDateText: e.target.value })}
                          placeholder="เช่น 30 พฤศจิกายน 2569"
                          className={inputCls}
                        />
                      </label>
                    </div>
                    <label className="block space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">สรุปรายงานเมื่อวันที่</span>
                      <input
                        value={form.reportSummaryDateText}
                        onChange={(e) => setForm({ ...form, reportSummaryDateText: e.target.value })}
                        placeholder="เช่น 12 ธันวาคม 2569"
                        className={inputCls}
                      />
                    </label>
                  </div>

                  {/* Q1 */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                    <div className="font-black text-slate-800 dark:text-white">
                      1. การดำเนินงาน/กิจกรรม/โครงการ
                    </div>
                    <div className="flex flex-wrap gap-4">
                      {(['ดำเนินการเสร็จสิ้นแล้ว', 'อยู่ในระหว่างดำเนินการ', 'ยังไม่ได้ดำเนินการ'] as const).map(
                        (opt) => (
                          <label key={opt} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                            <input
                              type="radio"
                              name="q1Status"
                              checked={form.q1Status === opt}
                              onChange={() => setForm({ ...form, q1Status: opt })}
                              className="accent-blue-600"
                            />
                            {opt}
                          </label>
                        )
                      )}
                    </div>
                  </div>

                  {/* Q2 */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                    <div className="font-black text-slate-800 dark:text-white">
                      2. ผลการดำเนินการ เปรียบเทียบกับเป้าหมายด้านปริมาณ
                    </div>
                    <div className="flex flex-wrap gap-4">
                      {(['สูงกว่าเป้าหมาย', 'เท่ากับเป้าหมาย', 'ต่ำกว่าเป้าหมาย'] as const).map((opt) => (
                        <label key={opt} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                          <input
                            type="radio"
                            name="q2QuantityResult"
                            checked={form.q2QuantityResult === opt}
                            onChange={() => setForm({ ...form, q2QuantityResult: opt })}
                            className="accent-blue-600"
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-600">ระบุร้อยละ:</span>
                      <input
                        value={form.q2QuantityPct}
                        onChange={(e) => setForm({ ...form, q2QuantityPct: e.target.value })}
                        placeholder="95.50"
                        className="w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-center font-bold"
                      />
                      <span className="font-bold text-slate-600">%</span>
                    </div>
                  </div>

                  {/* Q3 */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                    <div className="font-black text-slate-800 dark:text-white">
                      3. ผลการดำเนินการ เปรียบเทียบกับเป้าหมายด้านคุณภาพ
                    </div>
                    <div className="flex flex-wrap gap-4">
                      {(['สูงกว่าเป้าหมาย', 'เท่ากับเป้าหมาย', 'ต่ำกว่าเป้าหมาย'] as const).map((opt) => (
                        <label key={opt} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                          <input
                            type="radio"
                            name="q3QualityResult"
                            checked={form.q3QualityResult === opt}
                            onChange={() => setForm({ ...form, q3QualityResult: opt })}
                            className="accent-blue-600"
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                    <input
                      value={form.q3QualityReason}
                      onChange={(e) => setForm({ ...form, q3QualityReason: e.target.value })}
                      placeholder="ระบุเหตุผล (กรณีสูงกว่าหรือต่ำกว่าเป้าหมาย)..."
                      className={inputCls}
                    />
                  </div>

                  {/* Q4 - Q9 (2-column grid matching screenshot!) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        4. จำนวนบุคลากรหรือผู้ดำเนินการมีความเหมาะสมเพียงใด
                      </span>
                      <select
                        value={form.q4StaffFit}
                        onChange={(e) =>
                          setForm({ ...form, q4StaffFit: e.target.value as ProjectReportPayload['q4StaffFit'] })
                        }
                        className={inputCls}
                      >
                        <option value="มากเกินไป">มากเกินไป</option>
                        <option value="เหมาะสมดี">เหมาะสมดี</option>
                        <option value="ยังต้องปรับปรุง">ยังต้องปรับปรุง</option>
                      </select>
                    </label>

                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        5. ความร่วมมือของผู้ร่วมงานในการดำเนินการ
                      </span>
                      <select
                        value={form.q5Cooperation}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            q5Cooperation: e.target.value as ProjectReportPayload['q5Cooperation'],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="ได้รับความร่วมมือดีมาก">ได้รับความร่วมมือดีมาก</option>
                        <option value="ได้รับความร่วมมือพอควร">ได้รับความร่วมมือพอควร</option>
                        <option value="ได้รับความร่วมมือน้อย">ได้รับความร่วมมือน้อย</option>
                      </select>
                    </label>

                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        6. งาน/กิจกรรมที่จัดขึ้นมีความเหมาะสม
                      </span>
                      <select
                        value={form.q6ActivityFit}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            q6ActivityFit: e.target.value as ProjectReportPayload['q6ActivityFit'],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="ดี">ดี</option>
                        <option value="พอใช้">พอใช้</option>
                        <option value="ต้องปรับปรุง">ต้องปรับปรุง</option>
                      </select>
                    </label>

                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        7. สถานที่ที่ใช้ในการดำเนินการ มีความเหมาะสมเพียงใด
                      </span>
                      <select
                        value={form.q7VenueFit}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            q7VenueFit: e.target.value as ProjectReportPayload['q7VenueFit'],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="มาก">มาก</option>
                        <option value="ปานกลาง">ปานกลาง</option>
                        <option value="น้อย">น้อย</option>
                      </select>
                    </label>

                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        8. ระยะเวลาในการดำเนินการ
                      </span>
                      <select
                        value={form.q8Timeline}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            q8Timeline: e.target.value as ProjectReportPayload['q8Timeline'],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="ตามที่ระบุไว้ในแผน">ตามที่ระบุไว้ในแผน</option>
                        <option value="เร็วกว่าที่ระบุไว้ในแผน">เร็วกว่าที่ระบุไว้ในแผน</option>
                        <option value="ช้ากว่าที่ระบุไว้ในแผน">ช้ากว่าที่ระบุไว้ในแผน</option>
                      </select>
                    </label>

                    <label className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-1.5">
                      <span className="font-black text-slate-800 dark:text-white block">
                        9. ค่าใช้จ่ายที่จ่ายจริง (ระบุ)
                      </span>
                      <select
                        value={form.q9CostCompare}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            q9CostCompare: e.target.value as ProjectReportPayload['q9CostCompare'],
                          })
                        }
                        className={inputCls}
                      >
                        <option value="สูงกว่าเป้าหมาย">สูงกว่าเป้าหมาย</option>
                        <option value="เท่ากับเป้าหมาย">เท่ากับเป้าหมาย</option>
                        <option value="ต่ำกว่าเป้าหมาย">ต่ำกว่าเป้าหมาย</option>
                      </select>
                    </label>
                  </div>

                  {/* Q10 */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                    <div className="font-black text-slate-800 dark:text-white">
                      10. เครื่องมือประเมินความสำเร็จของงาน (เลือกได้มากกว่า 1 ข้อ)
                    </div>
                    <div className="flex flex-wrap gap-4">
                      {['แบบประเมินผล', 'แบบสังเกต', 'ผลการประชุมสรุปงาน'].map((tool) => {
                        const checked = form.q10Tools.includes(tool);
                        return (
                          <label key={tool} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  q10Tools: e.target.checked
                                    ? [...form.q10Tools, tool]
                                    : form.q10Tools.filter((x) => x !== tool),
                                })
                              }
                              className="accent-blue-600"
                            />
                            {tool}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Q11 */}
                  <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
                    <div className="font-black text-slate-800 dark:text-white">
                      11. ปัญหาและอุปสรรค (เลือกได้มากกว่า 1 ข้อ)
                    </div>
                    <div className="space-y-2">
                      {PROBLEM_OPTIONS_Q11.map((p) => {
                        const checked = form.q11Problems.includes(p.key);
                        return (
                          <div key={p.key} className="space-y-1">
                            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    q11Problems: e.target.checked
                                      ? [...form.q11Problems, p.key]
                                      : form.q11Problems.filter((x) => x !== p.key),
                                  })
                                }
                                className="accent-blue-600"
                              />
                              {p.label}
                            </label>
                            {'detailField' in p && p.detailField && (
                              <input
                                value={form[p.detailField]}
                                onChange={(e) => setForm({ ...form, [p.detailField]: e.target.value })}
                                placeholder={
                                  p.key === 'other'
                                    ? 'ระบุปัญหาและอุปสรรคอื่นๆ (หรือพิมพ์ว่า ไม่มี)...'
                                    : 'ระบุรายละเอียด...'
                                }
                                className={inputCls}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Q12 & Q13 */}
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="font-black text-slate-800 dark:text-white">
                        12. ข้อเสนอแนะ แนวทางการปรับปรุงแก้ไข
                      </span>
                      <textarea
                        rows={2}
                        value={form.q12Suggestions}
                        onChange={(e) => setForm({ ...form, q12Suggestions: e.target.value })}
                        placeholder="ระบุข้อเสนอแนะและแนวทางการปรับปรุง..."
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-black text-slate-800 dark:text-white">
                        13. ความเหมาะสมและแนวทางดำเนินการในปีการศึกษาต่อไป (ควรดำเนินโครงการนี้ต่อหรือไม่ อย่างไร)
                      </span>
                      <textarea
                        rows={2}
                        value={form.q13Continuity}
                        onChange={(e) => setForm({ ...form, q13Continuity: e.target.value })}
                        placeholder="เช่น โครงการมีความเหมาะสมสอดคล้องกับสภาพโรงเรียน ควรดำเนินการในปีการศึกษาต่อไปอย่างต่อเนื่อง..."
                        className={inputCls}
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 4: CONTENT & BUDGET (หัวข้อ 1 - 5)                   */}
              {/* =========================================================== */}
              {activeStep === 4 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 flex items-center justify-center shrink-0">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        ส่วนที่ 4: รายงานผลการดำเนินโครงการ (หัวข้อ 1 – 5)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        หลักการและเหตุผล วัตถุประสงค์ ตัวชี้วัด ขั้นตอนการดำเนินงาน และงบประมาณ
                      </p>
                    </div>
                  </div>

                  {/* 1. Rationale */}
                  <label className="block space-y-1">
                    <span className="font-black text-slate-800 dark:text-white">1. หลักการและเหตุผล</span>
                    <textarea
                      rows={4}
                      value={form.rationale}
                      onChange={(e) => setForm({ ...form, rationale: e.target.value })}
                      placeholder="กรอกหลักการและเหตุผลของโครงการ..."
                      className={inputCls}
                    />
                  </label>

                  {/* 2. Objectives (auto-linked to 7.3) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-800 dark:text-white">
                        2. วัตถุประสงค์ (เชื่อมโยงไปตารางสรุปผลข้อ 7.3 อัตโนมัติ)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            objectives: [
                              ...form.objectives,
                              { text: '', achieved: true, resultText: 'บรรลุตามวัตถุประสงค์' },
                            ],
                          })
                        }
                        className="px-3 py-1 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-800 font-black text-[11px] cursor-pointer"
                      >
                        + เพิ่มข้อ
                      </button>
                    </div>
                    {form.objectives.map((obj, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-right font-bold text-slate-500">{idx + 1}.</span>
                        <input
                          value={obj.text}
                          onChange={(e) => {
                            const next = [...form.objectives];
                            next[idx] = { ...next[idx], text: e.target.value };
                            setForm({ ...form, objectives: next });
                          }}
                          placeholder={`วัตถุประสงค์ข้อที่ ${idx + 1}`}
                          className={inputCls}
                        />
                        {form.objectives.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                objectives: form.objectives.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 3. Targets / KPIs (auto-linked to 7.4) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-800 dark:text-white">
                        3. เป้าหมายของตัวชี้วัดความสำเร็จ (เชื่อมโยงไปตารางสรุปผลข้อ 7.4 อัตโนมัติ)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            targets: [
                              ...form.targets,
                              { text: '', achieved: true, resultText: 'เป็นไปตามเป้าหมายที่กำหนด' },
                            ],
                          })
                        }
                        className="px-3 py-1 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-800 font-black text-[11px] cursor-pointer"
                      >
                        + เพิ่มข้อ
                      </button>
                    </div>
                    {form.targets.map((tgt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-right font-bold text-slate-500">{idx + 1}.</span>
                        <input
                          value={tgt.text}
                          onChange={(e) => {
                            const next = [...form.targets];
                            next[idx] = { ...next[idx], text: e.target.value };
                            setForm({ ...form, targets: next });
                          }}
                          placeholder={`เป้าหมาย/ตัวชี้วัดข้อที่ ${idx + 1}`}
                          className={inputCls}
                        />
                        {form.targets.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                targets: form.targets.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 4. Procedures */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-800 dark:text-white">
                        4. ขั้นตอนการดำเนินการโครงการ/กิจกรรม
                      </span>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, procedures: [...form.procedures, ''] })}
                        className="px-3 py-1 rounded-full bg-sky-100 hover:bg-sky-200 text-sky-800 font-black text-[11px] cursor-pointer"
                      >
                        + เพิ่มขั้นตอน
                      </button>
                    </div>
                    {form.procedures.map((proc, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 text-right font-bold text-slate-500">{idx + 1}.</span>
                        <input
                          value={proc}
                          onChange={(e) => {
                            const next = [...form.procedures];
                            next[idx] = e.target.value;
                            setForm({ ...form, procedures: next });
                          }}
                          placeholder={`ขั้นตอนที่ ${idx + 1}`}
                          className={inputCls}
                        />
                        {form.procedures.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                procedures: form.procedures.filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 5. Budget Table (Auto-Sum & Remaining) */}
                  <div className="rounded-2xl border border-sky-200 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-950/60 p-4 space-y-3 overflow-x-auto">
                    <div className="font-black text-indigo-900 dark:text-indigo-200">
                      5. งบประมาณที่ได้รับ และ สรุปค่าใช้จ่ายจริง (คำนวณยอดรวมและคงเหลืออัตโนมัติ)
                    </div>
                    <table className="w-full min-w-[540px] text-xs">
                      <thead>
                        <tr className="text-slate-600 dark:text-slate-300 border-b border-sky-200 dark:border-slate-700">
                          <th className="py-2 text-left font-black">ประเภทงบประมาณ</th>
                          <th className="py-2 text-right font-black w-36">ได้รับ (บาท)</th>
                          <th className="py-2 text-right font-black w-36">ใช้ไปจริง (บาท)</th>
                          <th className="py-2 text-right font-black w-32">คงเหลือ (บาท)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sky-100 dark:divide-slate-800">
                        {(
                          [
                            ['subsidy', '1. เงินอุดหนุน', metrics.subRem],
                            ['revenue', '2. เงินรายได้สถานศึกษา / เงิน บก.ศ.', metrics.revRem],
                            ['free15', '3. เงินนโยบายเรียนฟรี 15 ปี', metrics.f15Rem],
                            ['other', '4. เงินอื่นๆ', metrics.othRem],
                          ] as const
                        ).map(([key, label, rem]) => (
                          <tr key={key}>
                            <td className="py-2 font-bold">{label}</td>
                            <td className="py-1.5 pl-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={form.budget[key].received}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    budget: {
                                      ...form.budget,
                                      [key]: {
                                        ...form.budget[key],
                                        received: Number(e.target.value) || 0,
                                      },
                                    },
                                  })
                                }
                                className={`${inputCls} text-right font-mono`}
                              />
                            </td>
                            <td className="py-1.5 pl-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={form.budget[key].spent}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    budget: {
                                      ...form.budget,
                                      [key]: {
                                        ...form.budget[key],
                                        spent: Number(e.target.value) || 0,
                                      },
                                    },
                                  })
                                }
                                className={`${inputCls} text-right font-mono`}
                              />
                            </td>
                            <td className="py-2 text-right font-mono font-black text-slate-800 dark:text-slate-100">
                              {fmtMoney(rem)}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-sky-100/70 dark:bg-sky-950/40 font-black">
                          <td className="py-2.5 px-2">รวมทั้งสิ้น</td>
                          <td className="py-2.5 px-2 text-right font-mono">{fmtMoney(metrics.totalReceived)}</td>
                          <td className="py-2.5 px-2 text-right font-mono">{fmtMoney(metrics.totalSpent)}</td>
                          <td className="py-2.5 px-2 text-right font-mono text-emerald-700 dark:text-emerald-300">
                            {fmtMoney(metrics.totalRemaining)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 5: EVALUATION & SUMMARY (หัวข้อ 6 - 8)              */}
              {/* =========================================================== */}
              {activeStep === 5 && (
                <div className="space-y-5">
                  <div className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 flex items-center justify-center shrink-0">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">
                        ส่วนที่ 5: การประเมินโครงการ และ สรุปผลการประเมิน (หัวข้อ 6 – 8)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        ระบบคำนวณค่าร้อยละ และค่าเฉลี่ยความพึงพอใจ 12 รายการให้อัตโนมัติ
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        6.1.1 ประชากร ได้แก่
                      </span>
                      <input
                        value={form.populationText}
                        onChange={(e) => setForm({ ...form, populationText: e.target.value })}
                        placeholder="เช่น คณะครูและนักเรียนโรงเรียนบ้านหาดเค็ด..."
                        className={inputCls}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        6.1.2 กลุ่มตัวอย่าง ได้แก่
                      </span>
                      <input
                        value={form.sampleText}
                        onChange={(e) => setForm({ ...form, sampleText: e.target.value })}
                        placeholder="เช่น ผู้เข้าร่วมโครงการจำนวน 48 คน"
                        className={inputCls}
                      />
                    </label>
                  </div>

                  {/* Table 1: Respondents */}
                  <div className="rounded-2xl border border-sky-200 dark:border-slate-700 bg-sky-50/40 dark:bg-slate-950/60 p-4 space-y-2.5">
                    <div className="font-black text-slate-800 dark:text-white">
                      ตารางที่ 1 ร้อยละของผู้ตอบแบบสอบถาม จำแนกตามสถานภาพ
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-600">จำนวนครู (คน)</span>
                        <input
                          type="number"
                          min="0"
                          value={form.respondentsTeachers}
                          onChange={(e) =>
                            setForm({ ...form, respondentsTeachers: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] font-bold text-slate-600">จำนวนนักเรียน (คน)</span>
                        <input
                          type="number"
                          min="0"
                          value={form.respondentsStudents}
                          onChange={(e) =>
                            setForm({ ...form, respondentsStudents: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className={inputCls}
                        />
                      </label>
                      <div className="rounded-xl border border-sky-200 bg-white dark:bg-slate-900 p-3 text-center">
                        <div className="font-black text-blue-700 dark:text-blue-300">
                          รวมทั้งสิ้น: {metrics.totalResp} คน (100%)
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          ครู <b>{metrics.teacherPct.toFixed(2)}%</b> | นักเรียน{' '}
                          <b>{metrics.studentPct.toFixed(2)}%</b>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Part 2: 12-Item Satisfaction Evaluation */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-slate-800 dark:text-white">
                        ตอนที่ 2 แบบประเมินความพึงพอใจ (คะแนน 1 – 5)
                      </span>
                      <span className="px-3.5 py-1 rounded-full bg-blue-600 text-white font-black text-[11px]">
                        ค่าเฉลี่ยรวม: {metrics.avgSatisfaction.toFixed(2)} ({metrics.satisfactionLevel})
                      </span>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <div className="grid grid-cols-12 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-black text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                        <div className="col-span-9 sm:col-span-10">รายการประเมิน (12 ข้อ)</div>
                        <div className="col-span-3 sm:col-span-2 text-center">คะแนน (1–5)</div>
                      </div>
                      {SATISFACTION_CRITERIA_12.map((crit, idx) => {
                        const showGroup =
                          idx === 0 || SATISFACTION_CRITERIA_12[idx - 1].group !== crit.group;
                        return (
                          <React.Fragment key={crit.code}>
                            {showGroup && (
                              <div className="bg-sky-50/70 dark:bg-sky-950/30 px-3.5 py-2 font-black text-indigo-900 dark:text-indigo-200 border-y border-slate-200/70 dark:border-slate-800">
                                {crit.group}
                              </div>
                            )}
                            <div className="grid grid-cols-12 items-center px-3.5 py-2 border-b border-slate-100 dark:border-slate-800/80 gap-2">
                              <div className="col-span-9 sm:col-span-10 text-slate-700 dark:text-slate-200 font-medium">
                                {crit.code} {crit.label}
                              </div>
                              <div className="col-span-3 sm:col-span-2">
                                <input
                                  type="number"
                                  min="1"
                                  max="5"
                                  step="0.05"
                                  value={form.satisfactionScores[idx] ?? 4.5}
                                  onChange={(e) => {
                                    const next = [...form.satisfactionScores];
                                    next[idx] = Math.max(1, Math.min(5, Number(e.target.value) || 1));
                                    setForm({ ...form, satisfactionScores: next });
                                  }}
                                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center font-black text-blue-700 dark:text-blue-300"
                                />
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  {/* Part 3: 3 Respondent Suggestions */}
                  <div className="space-y-2">
                    <div className="font-black text-slate-800 dark:text-white">
                      ตอนที่ 3 สรุปข้อเสนอแนะจากผู้ตอบแบบสอบถาม/ผู้ที่เกี่ยวข้อง (3 ข้อ)
                    </div>
                    {[0, 1, 2].map((i) => (
                      <input
                        key={i}
                        value={form.evalSuggestions[i] || ''}
                        onChange={(e) => {
                          const next: [string, string, string] = [...form.evalSuggestions];
                          next[i] = e.target.value;
                          setForm({ ...form, evalSuggestions: next });
                        }}
                        placeholder={`${i + 1}. ข้อเสนอแนะที่ ${i + 1}...`}
                        className={inputCls}
                      />
                    ))}
                  </div>

                  {/* 7.3 Objective Outcomes + 7.4 Target Outcomes */}
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-black text-slate-800 dark:text-white">
                      หัวข้อ 7.3 สรุปผลการดำเนินงานตามวัตถุประสงค์ (เชื่อมโยงจากส่วนที่ 4 อัตโนมัติ)
                    </div>
                    {form.objectives.map((o, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                        <div className="sm:col-span-5 font-semibold text-slate-700 dark:text-slate-200">
                          {idx + 1}. {o.text || '(ยังไม่ได้กรอกในส่วนที่ 4)'}
                        </div>
                        <div className="sm:col-span-3">
                          <select
                            value={o.achieved ? 'yes' : 'no'}
                            onChange={(e) => {
                              const next = [...form.objectives];
                              next[idx] = { ...next[idx], achieved: e.target.value === 'yes' };
                              setForm({ ...form, objectives: next });
                            }}
                            className={inputCls}
                          >
                            <option value="yes">✓ บรรลุ</option>
                            <option value="no">✗ ไม่บรรลุ</option>
                          </select>
                        </div>
                        <div className="sm:col-span-4">
                          <input
                            value={o.resultText}
                            onChange={(e) => {
                              const next = [...form.objectives];
                              next[idx] = { ...next[idx], resultText: e.target.value };
                              setForm({ ...form, objectives: next });
                            }}
                            placeholder="บรรลุตามวัตถุประสงค์"
                            className={inputCls}
                          />
                        </div>
                      </div>
                    ))}

                    <div className="font-black text-slate-800 dark:text-white pt-1">
                      หัวข้อ 7.4 สรุปผลการดำเนินงานตามเป้าหมาย / ตัวชี้วัด (เชื่อมโยงจากส่วนที่ 4 อัตโนมัติ)
                    </div>
                    {form.targets.map((t, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                        <div className="sm:col-span-5 font-semibold text-slate-700 dark:text-slate-200">
                          {idx + 1}. {t.text || '(ยังไม่ได้กรอกในส่วนที่ 4)'}
                        </div>
                        <div className="sm:col-span-3">
                          <select
                            value={t.achieved ? 'yes' : 'no'}
                            onChange={(e) => {
                              const next = [...form.targets];
                              next[idx] = { ...next[idx], achieved: e.target.value === 'yes' };
                              setForm({ ...form, targets: next });
                            }}
                            className={inputCls}
                          >
                            <option value="yes">✓ บรรลุ</option>
                            <option value="no">✗ ไม่บรรลุ</option>
                          </select>
                        </div>
                        <div className="sm:col-span-4">
                          <input
                            value={t.resultText}
                            onChange={(e) => {
                              const next = [...form.targets];
                              next[idx] = { ...next[idx], resultText: e.target.value };
                              setForm({ ...form, targets: next });
                            }}
                            placeholder="สูงกว่าเป้าหมายที่กำหนด"
                            className={inputCls}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Section 8 Final Recommendations */}
                  <label className="block space-y-1">
                    <span className="font-black text-slate-800 dark:text-white">
                      หัวข้อ 8. ข้อเสนอแนะท้ายรายงานผลการดำเนินโครงการ
                    </span>
                    <textarea
                      rows={3}
                      value={form.finalRecommendations}
                      onChange={(e) => setForm({ ...form, finalRecommendations: e.target.value })}
                      placeholder="ระบุข้อเสนอแนะเพื่อพัฒนาโครงการในปีการศึกษาต่อไป..."
                      className={inputCls}
                    />
                  </label>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 6: APPENDIX ACTIVITY PHOTOS (ภาคผนวก)               */}
              {/* =========================================================== */}
              {activeStep === 6 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-700 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-black text-slate-900 dark:text-white">
                          ส่วนที่ 6: ภาคผนวก (ภาพประกอบการดำเนินกิจกรรม)
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          อัปโหลดภาพถ่ายกิจกรรม (ผ่าน Google Drive GAS) พร้อมคำบรรยายใต้ภาพ สถานที่ และวันเดือนปี
                        </p>
                      </div>
                    </div>

                    <label className="px-4 py-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 hover:brightness-105 text-white font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer">
                      {uploadingSlot === 'appendix' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CloudUpload className="w-4 h-4" />
                      )}
                      <span>เพิ่มรูปภาพกิจกรรม</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleImageUpload(e.target.files?.[0], 'appendix');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  <div className="rounded-2xl border border-sky-100 dark:border-slate-800 bg-sky-50/40 dark:bg-slate-950/60 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        สถานที่จัดกิจกรรม (คำบรรยายท้ายภาคผนวก)
                      </span>
                      <input
                        value={form.appendixVenue}
                        onChange={(e) => setForm({ ...form, appendixVenue: e.target.value })}
                        placeholder="เช่น หอประชุมโรงเรียนบ้านหาดเค็ด..."
                        className={inputCls}
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        วัน เดือน พ.ศ. ที่ถ่ายภาพ
                      </span>
                      <input
                        value={form.appendixDateText}
                        onChange={(e) => setForm({ ...form, appendixDateText: e.target.value })}
                        placeholder="เช่น วันที่ 15 เดือน พฤศจิกายน พ.ศ. 2569"
                        className={inputCls}
                      />
                    </label>
                  </div>

                  {form.appendixPhotos.length === 0 ? (
                    <div className="rounded-3xl border-2 border-dashed border-sky-200 dark:border-slate-700 bg-sky-50/20 dark:bg-slate-950/30 p-12 text-center space-y-2">
                      <ImageIcon className="w-10 h-10 text-sky-400 mx-auto" />
                      <div className="font-black text-slate-600 dark:text-slate-300">ยังไม่มีภาพกิจกรรม</div>
                      <div className="text-[11px] text-slate-400">
                        ระบบจะแสดงกรอบว่าง 4 ช่องสำหรับติดภาพในเอกสาร A4 หากไม่ได้อัปโหลด
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {form.appendixPhotos.map((ph, idx) => (
                        <div
                          key={ph.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 space-y-2 shadow-2xs"
                        >
                          <div className="relative h-44 rounded-xl overflow-hidden bg-slate-100">
                            <img src={ph.url} alt={`กิจกรรม ${idx + 1}`} className="w-full h-full object-cover" />
                            <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-slate-900/75 text-white text-[10px] font-black">
                              ภาพที่ {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setForm({
                                  ...form,
                                  appendixPhotos: form.appendixPhotos.filter((p) => p.id !== ph.id),
                                })
                              }
                              className="absolute top-2 right-2 p-1.5 rounded-full bg-rose-600 text-white cursor-pointer hover:bg-rose-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            value={ph.caption}
                            onChange={(e) => {
                              const next = [...form.appendixPhotos];
                              next[idx] = { ...next[idx], caption: e.target.value };
                              setForm({ ...form, appendixPhotos: next });
                            }}
                            placeholder={`คำบรรยายใต้ภาพที่ ${idx + 1}...`}
                            className={inputCls}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 7: SUMMARY (45 PTS) & SUPERVISION (65 PTS)          */}
              {/* =========================================================== */}
              {activeStep === 7 && (
                <div className="space-y-6">
                  {/* 7.1 Summary Impact (15 items / 45 pts) */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2.5">
                        <Award className="w-5 h-5 text-blue-600" />
                        <div>
                          <h2 className="text-base font-black text-slate-900 dark:text-white">
                            ส่วนที่ 7.1: แบบสรุปผลการดำเนินงานโครงการ (เกณฑ์ 3, 2, 1)
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            ประเมินผลที่นักเรียน ครู และชุมชนได้รับ (15 รายการ รวม 45 คะแนน)
                          </p>
                        </div>
                      </div>
                      <span className="px-3.5 py-1 rounded-full bg-sky-100 text-sky-900 font-black">
                        รวม: {metrics.summaryScore45} / 45 คะแนน
                      </span>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <div className="grid grid-cols-12 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-black text-slate-600 border-b border-slate-200 dark:border-slate-800">
                        <div className="col-span-6">ผลที่เกิดจากการดำเนินการ</div>
                        <div className="col-span-3 text-center">ระดับ (3, 2, 1)</div>
                        <div className="col-span-3">หมายเหตุ</div>
                      </div>
                      {SUMMARY_IMPACT_CRITERIA_15.map((crit, idx) => {
                        const item = form.summaryImpactItems[idx] || { code: crit.code, score: 3 as const, note: '' };
                        const showGroup = idx === 0 || SUMMARY_IMPACT_CRITERIA_15[idx - 1].group !== crit.group;
                        return (
                          <React.Fragment key={crit.code}>
                            {showGroup && (
                              <div className="bg-sky-50/70 dark:bg-sky-950/30 px-3 py-1.5 font-black text-indigo-900 dark:text-indigo-200 border-y border-slate-200/70">
                                {crit.group}
                              </div>
                            )}
                            <div className="grid grid-cols-12 items-center gap-2 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <div className="col-span-6 font-medium">
                                {crit.code} {crit.label}
                              </div>
                              <div className="col-span-3">
                                <select
                                  value={item.score}
                                  onChange={(e) => {
                                    const next = [...form.summaryImpactItems];
                                    next[idx] = { ...item, score: Number(e.target.value) as 1 | 2 | 3 };
                                    setForm({ ...form, summaryImpactItems: next });
                                  }}
                                  className={inputCls}
                                >
                                  <option value={3}>3 (มาก)</option>
                                  <option value={2}>2 (ปานกลาง)</option>
                                  <option value={1}>1 (น้อย)</option>
                                </select>
                              </div>
                              <div className="col-span-3">
                                <input
                                  value={item.note}
                                  onChange={(e) => {
                                    const next = [...form.summaryImpactItems];
                                    next[idx] = { ...item, note: e.target.value };
                                    setForm({ ...form, summaryImpactItems: next });
                                  }}
                                  placeholder="หมายเหตุ"
                                  className={inputCls}
                                />
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  {/* 7.2 Supervision & Monitoring (13 items / 65 pts) */}
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ClipboardCheck className="w-5 h-5 text-blue-600" />
                        <div>
                          <h2 className="text-base font-black text-slate-900 dark:text-white">
                            ส่วนที่ 7.2: แบบกำกับติดตามและนิเทศโครงการ (เกณฑ์ 5 – 1)
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            13 รายการประเมิน (รวม 65 คะแนน · เกณฑ์ {metrics.supervisionLevel})
                          </p>
                        </div>
                      </div>
                      <span className="px-3.5 py-1 rounded-full bg-sky-100 text-sky-900 font-black">
                        รวม: {metrics.supervisionScore65} / 65 คะแนน
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">นิเทศติดตามครั้งที่</span>
                        <input
                          value={form.supervisionRound}
                          onChange={(e) => setForm({ ...form, supervisionRound: e.target.value })}
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">วันที่นิเทศ (วัน เดือน พ.ศ.)</span>
                        <input
                          value={form.supervisionDateText}
                          onChange={(e) => setForm({ ...form, supervisionDateText: e.target.value })}
                          placeholder="เช่น 20 พฤศจิกายน 2569"
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">ชื่อผู้นิเทศ/ติดตามประเมินผล</span>
                        <input
                          list="krupock-teacher-presets"
                          value={form.supervisorName}
                          onChange={(e) => setForm({ ...form, supervisorName: e.target.value })}
                          placeholder="ชื่อ-สกุล ผู้นิเทศ"
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <div className="grid grid-cols-12 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-black text-slate-600 border-b border-slate-200 dark:border-slate-800">
                        <div className="col-span-6">รายการนิเทศติดตาม</div>
                        <div className="col-span-3 text-center">คะแนน (1–5)</div>
                        <div className="col-span-3">หมายเหตุ</div>
                      </div>
                      {SUPERVISION_CRITERIA_13.map((crit, idx) => {
                        const item = form.supervisionItems[idx] || { code: crit.code, score: 5 as const, note: '' };
                        const showGroup = idx === 0 || SUPERVISION_CRITERIA_13[idx - 1].group !== crit.group;
                        return (
                          <React.Fragment key={crit.code}>
                            {showGroup && (
                              <div className="bg-sky-50/70 dark:bg-sky-950/30 px-3 py-1.5 font-black text-indigo-900 dark:text-indigo-200 border-y border-slate-200/70">
                                {crit.group}
                              </div>
                            )}
                            <div className="grid grid-cols-12 items-center gap-2 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800">
                              <div className="col-span-6 font-medium">{crit.label}</div>
                              <div className="col-span-3">
                                <select
                                  value={item.score}
                                  onChange={(e) => {
                                    const next = [...form.supervisionItems];
                                    next[idx] = { ...item, score: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 };
                                    setForm({ ...form, supervisionItems: next });
                                  }}
                                  className={inputCls}
                                >
                                  <option value={5}>5 (ดีเยี่ยม)</option>
                                  <option value={4}>4 (ดี)</option>
                                  <option value={3}>3 (ปานกลาง)</option>
                                  <option value={2}>2 (พอใช้)</option>
                                  <option value={1}>1 (ปรับปรุง)</option>
                                </select>
                              </div>
                              <div className="col-span-3">
                                <input
                                  value={item.note}
                                  onChange={(e) => {
                                    const next = [...form.supervisionItems];
                                    next[idx] = { ...item, note: e.target.value };
                                    setForm({ ...form, supervisionItems: next });
                                  }}
                                  placeholder="หมายเหตุ"
                                  className={inputCls}
                                />
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* =========================================================== */}
              {/* SECTION 8: PROGRESS REPORT & PROJECT EVALUATION (30 PTS)    */}
              {/* =========================================================== */}
              {activeStep === 8 && (
                <div className="space-y-6">
                  {/* 8.1 Progress Report */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <h2 className="text-base font-black text-slate-900 dark:text-white">
                          ส่วนที่ 8.1: แบบรายงานความก้าวหน้าในการดำเนินงาน
                        </h2>
                        <p className="text-[11px] text-slate-500">
                          รายการกิจกรรมย่อย สถานะ ผลการเปรียบเทียบ และค่าใช้จ่าย
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            progressItems: [
                              ...form.progressItems,
                              {
                                id: `pg-${Date.now()}`,
                                title: '',
                                status: 'เสร็จแล้ว',
                                comparison: 'เท่ากับเป้าหมาย',
                                cost: '',
                              },
                            ],
                          })
                        }
                        className="px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-black text-[11px] cursor-pointer"
                      >
                        + เพิ่มรายการกิจกรรม
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">รายงานครั้งที่</span>
                        <input
                          value={form.progressRound}
                          onChange={(e) => setForm({ ...form, progressRound: e.target.value })}
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">วันที่รายงาน (วัน เดือน พ.ศ.)</span>
                        <input
                          value={form.progressDateText}
                          onChange={(e) => setForm({ ...form, progressDateText: e.target.value })}
                          placeholder="เช่น 25 พฤศจิกายน 2569"
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <div className="space-y-2">
                      {form.progressItems.map((pg, idx) => (
                        <div
                          key={pg.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-2xl border border-slate-200 dark:border-slate-700 p-2.5 bg-slate-50/40 dark:bg-slate-950/40"
                        >
                          <div className="sm:col-span-5">
                            <input
                              value={pg.title}
                              onChange={(e) => {
                                const next = [...form.progressItems];
                                next[idx] = { ...pg, title: e.target.value };
                                setForm({ ...form, progressItems: next });
                              }}
                              placeholder={`รายการกิจกรรมที่ ${idx + 1}`}
                              className={inputCls}
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={pg.status}
                              onChange={(e) => {
                                const next = [...form.progressItems];
                                next[idx] = { ...pg, status: e.target.value as typeof pg.status };
                                setForm({ ...form, progressItems: next });
                              }}
                              className={inputCls}
                            >
                              <option value="เสร็จแล้ว">เสร็จแล้ว</option>
                              <option value="กำลังดำเนินการ">กำลังดำเนินการ</option>
                              <option value="ยังไม่ได้ดำเนินการ">ยังไม่ได้ดำเนินการ</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <select
                              value={pg.comparison}
                              onChange={(e) => {
                                const next = [...form.progressItems];
                                next[idx] = { ...pg, comparison: e.target.value as typeof pg.comparison };
                                setForm({ ...form, progressItems: next });
                              }}
                              className={inputCls}
                            >
                              <option value="สูงกว่าเป้าหมาย">สูงกว่าเป้าหมาย</option>
                              <option value="เท่ากับเป้าหมาย">เท่ากับเป้าหมาย</option>
                              <option value="ต่ำกว่าเป้าหมาย">ต่ำกว่าเป้าหมาย</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <input
                              value={pg.cost}
                              onChange={(e) => {
                                const next = [...form.progressItems];
                                next[idx] = { ...pg, cost: e.target.value };
                                setForm({ ...form, progressItems: next });
                              }}
                              placeholder="ค่าใช้จ่าย"
                              className={`${inputCls} text-right`}
                            />
                          </div>
                          <div className="sm:col-span-1 text-right">
                            {form.progressItems.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setForm({
                                    ...form,
                                    progressItems: form.progressItems.filter((_, i) => i !== idx),
                                  })
                                }
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 8.2 Project Evaluation (10 items / 30 pts) */}
                  <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Star className="w-5 h-5 text-blue-600" />
                        <div>
                          <h2 className="text-base font-black text-slate-900 dark:text-white">
                            ส่วนที่ 8.2: แบบประเมินโครงการ (10 รายการ รวม 30 คะแนน)
                          </h2>
                          <p className="text-[11px] text-slate-500">
                            เกณฑ์ดี (22–30), ควรปรับปรุง (15–21), ควรยุติโครงการ (14 ลงมา)
                          </p>
                        </div>
                      </div>
                      <span className="px-3.5 py-1 rounded-full bg-blue-600 text-white font-black">
                        รวม: {metrics.evalScore30} / 30 ({metrics.evalPct.toFixed(2)}%)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">ประเมินครั้งที่</span>
                        <input
                          value={form.projectEvalRound}
                          onChange={(e) => setForm({ ...form, projectEvalRound: e.target.value })}
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">วันที่ประเมิน (วัน เดือน พ.ศ.)</span>
                        <input
                          value={form.projectEvalDateText}
                          onChange={(e) => setForm({ ...form, projectEvalDateText: e.target.value })}
                          placeholder="เช่น 30 พฤศจิกายน 2569"
                          className={inputCls}
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600">ชื่อผู้ประเมิน</span>
                        <input
                          list="krupock-teacher-presets"
                          value={form.projectEvaluatorName}
                          onChange={(e) => setForm({ ...form, projectEvaluatorName: e.target.value })}
                          placeholder="ชื่อ-สกุล ผู้ประเมิน"
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <div className="grid grid-cols-12 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-black text-slate-600 border-b border-slate-200 dark:border-slate-800">
                        <div className="col-span-5">รายการประเมิน</div>
                        <div className="col-span-2 text-center">มี/ไม่มี</div>
                        <div className="col-span-2 text-center">ระดับ (3, 2, 1)</div>
                        <div className="col-span-3">หมายเหตุ</div>
                      </div>
                      {PROJECT_EVAL_CRITERIA_10.map((crit, idx) => {
                        const item = form.projectEvalItems[idx] || {
                          no: crit.no,
                          hasItem: 'มี' as const,
                          quality: 3 as const,
                          note: '',
                        };
                        return (
                          <div
                            key={crit.no}
                            className="grid grid-cols-12 items-center gap-2 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800"
                          >
                            <div className="col-span-5 font-medium">
                              {crit.no}. {crit.label}
                            </div>
                            <div className="col-span-2">
                              <select
                                value={item.hasItem}
                                onChange={(e) => {
                                  const next = [...form.projectEvalItems];
                                  next[idx] = { ...item, hasItem: e.target.value as 'มี' | 'ไม่มี' };
                                  setForm({ ...form, projectEvalItems: next });
                                }}
                                className={inputCls}
                              >
                                <option value="มี">มี</option>
                                <option value="ไม่มี">ไม่มี</option>
                              </select>
                            </div>
                            <div className="col-span-2">
                              <select
                                value={item.quality}
                                onChange={(e) => {
                                  const next = [...form.projectEvalItems];
                                  next[idx] = { ...item, quality: Number(e.target.value) as 1 | 2 | 3 };
                                  setForm({ ...form, projectEvalItems: next });
                                }}
                                className={inputCls}
                              >
                                <option value={3}>ดี (3)</option>
                                <option value={2}>พอใช้ (2)</option>
                                <option value={1}>ปรับปรุง (1)</option>
                              </select>
                            </div>
                            <div className="col-span-3">
                              <input
                                value={item.note}
                                onChange={(e) => {
                                  const next = [...form.projectEvalItems];
                                  next[idx] = { ...item, note: e.target.value };
                                  setForm({ ...form, projectEvalItems: next });
                                }}
                                placeholder="หมายเหตุ"
                                className={inputCls}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* BOTTOM STEP NAVIGATION BAR (Matches Reference Bottom Bar!) */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={activeStep <= 1}
                onClick={() => setActiveStep((s) => Math.max(1, s - 1))}
                className="px-5 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" /> ก่อนหน้า
              </button>

              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-500 hover:brightness-105 text-white font-black inline-flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Eye className="w-4 h-4" /> พรีวิว / พิมพ์ A4
              </button>

              <button
                type="button"
                disabled={activeStep >= 8}
                onClick={() => setActiveStep((s) => Math.min(8, s + 1))}
                className="px-5 py-2 rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 text-sky-800 dark:text-sky-200 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                ถัดไป <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Full-Book A4 Portrait Preview & PDF / Word 365 Modal */}
      <ProjectReportPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        data={form}
        teacherSuggestions={teacherSuggestions}
        onSaveToSupabase={() => saveMutation.mutate()}
        saving={saveMutation.isPending}
        onToast={(msg) => showToast(msg, 'ok')}
      />
    </div>
  );
};
