import React, { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getObecAcademicYearMonths,
  getObecAcademicYearOptions,
  resolveObecAcademicFromIsoDate,
  resolveObecAcademicInfoFromDate,
} from '@obec/shared';
import {
  Award,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  FileDown,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, downloadGenuineDocxFromHtml } from '../lib/apiClient';
import { generateA4PdfFromIframe, triggerBlobDownload } from '../lib/pdfGenerator';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { uploadImageToGoogleDrive } from '../services/googleDriveUpload';
import {
  buildAcademicCalendarPaA4Html,
  CATEGORY_LABELS_TH,
  createDefaultPaBookConfig,
  PA_DOMAIN_LABELS_TH,
  PA_PRESET_META,
  type AcademicCalendarEventDto,
  type AcademicCalendarPhotoDto,
  type CalendarCategoryKey,
  type PaBookConfig,
  type PaCoverThemeKey,
  type PaDocumentPresetKey,
  type PaDomainKey,
} from '../components/classroom/academicCalendarHtmlBuilder';
import {
  loadSavedReportTemplateConfig,
  ReportTemplateSettingsPanel,
  type ReportTemplateConfig,
} from '../components/common/ReportTemplateSettingsPanel';

interface CalendarApiResponse {
  ok: boolean;
  storageSource: 'supabase' | 'local';
  items: AcademicCalendarEventDto[];
  summary: {
    totalEvents: number;
    completedCount: number;
    plannedCount: number;
    inProgressCount: number;
    totalHours: number;
    totalPhotos: number;
    byPaDomain: Record<string, { count: number; completed: number; hours: number; photos: number }>;
    byCategory: Record<string, number>;
  };
  obecDefaults: {
    academicYear: string;
    semester: string;
    paFiscalYear: string;
    schoolName: string;
    affiliation: string;
    directorName: string;
    logoUrl: string;
  };
}

const CATEGORY_STYLES: Record<
  CalendarCategoryKey,
  { pill: string; dot: string; label: string }
> = {
  MEETING: {
    pill: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200',
    dot: 'bg-indigo-500',
    label: 'ประชุม / นิเทศ / PLC',
  },
  TRAINING: {
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200',
    dot: 'bg-emerald-500',
    label: 'อบรม / สัมมนา / พัฒนาตนเอง',
  },
  ACTIVITY: {
    pill: 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200',
    dot: 'bg-amber-500',
    label: 'กิจกรรมพัฒนาผู้เรียน / โครงการ',
  },
  TEACHING: {
    pill: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200',
    dot: 'bg-sky-500',
    label: 'การจัดการเรียนรู้ / สื่อนวัตกรรม',
  },
  DUTY: {
    pill: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200',
    dot: 'bg-rose-500',
    label: 'ปฏิบัติหน้าที่พิเศษ / คำสั่ง',
  },
  OTHER: {
    pill: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200',
    dot: 'bg-slate-500',
    label: 'งานอื่น ๆ',
  },
};

const PA_INDICATORS_BY_DOMAIN: Record<PaDomainKey, string[]> = {
  PA_1: [
    '1.1 สร้างและหรือพัฒนาหลักสูตร',
    '1.2 ออกแบบการจัดการเรียนรู้',
    '1.3 จัดกิจกรรมการเรียนรู้ (Active Learning)',
    '1.4 สร้างและหรือพัฒนาสื่อ นวัตกรรม เทคโนโลยีและแหล่งเรียนรู้',
    '1.5 วัดและประเมินผลการเรียนรู้',
    '1.6 ศึกษา วิเคราะห์ และสังเคราะห์ เพื่อแก้ปัญหาหรือพัฒนาการเรียนรู้',
    '1.7 จัดบรรยากาศที่ส่งเสริมและพัฒนาผู้เรียน',
    '1.8 อบรมและพัฒนาคุณลักษณะที่ดีของผู้เรียน',
  ],
  PA_2: [
    '2.1 จัดทำข้อมูลสารสนเทศของผู้เรียนและรายวิชา',
    '2.2 ดำเนินการตามระบบดูแลช่วยเหลือผู้เรียน',
    '2.3 ปฏิบัติงานวิชาการ และงานอื่น ๆ ของสถานศึกษา',
    '2.4 ประสานความร่วมมือกับผู้ปกครอง ภาคีเครือข่าย และหรือสถานประกอบการ',
  ],
  PA_3: [
    '3.1 พัฒนาตนเองอย่างเป็นระบบและต่อเนื่อง',
    '3.2 มีส่วนร่วมในการแลกเปลี่ยนเรียนรู้ทางวิชาชีพ (PLC)',
    '3.3 นำความรู้ ความสามารถ ทักษะที่ได้จากการพัฒนาตนเองและวิชาชีพมาใช้พัฒนาการจัดการเรียนรู้',
  ],
  PA_CHALLENGE: [
    'ประเด็นท้าทาย: พัฒนาผลสัมฤทธิ์ทางการเรียน / สมรรถนะสำคัญของผู้เรียน',
    'ประเด็นท้าทาย: พัฒนานวัตกรรมและสื่อการสอนดิจิทัล / AI เพื่อการศึกษา',
    'ประเด็นท้าทาย: ส่งเสริมทักษะชีวิตและระบบดูแลช่วยเหลือผู้เรียน',
  ],
  GENERAL: ['งานบริหารทั่วไป / กิจกรรมชุมชน / งานตามคำสั่งโรงเรียน'],
};

const WEEKDAY_HEADERS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

interface EventFormState {
  id?: string;
  title: string;
  event_date: string;
  end_date: string;
  start_time: string;
  end_time: string;
  category: CalendarCategoryKey;
  pa_domain: PaDomainKey;
  pa_indicator: string;
  location: string;
  organizer: string;
  command_ref: string;
  hours_count: string;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
  description: string;
  student_outcome: string;
  photos_json: AcademicCalendarPhotoDto[];
}

function createEmptyEventForm(defaultIsoDate?: string): EventFormState {
  const iso = defaultIsoDate || new Date().toISOString().slice(0, 10);
  return {
    title: '',
    event_date: iso,
    end_date: '',
    start_time: '08:30',
    end_time: '16:30',
    category: 'TRAINING',
    pa_domain: 'PA_3',
    pa_indicator: PA_INDICATORS_BY_DOMAIN.PA_3[0],
    location: 'โรงเรียนบ้านหาดเค็ด',
    organizer: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
    command_ref: '',
    hours_count: '6',
    status: 'COMPLETED',
    description: '',
    student_outcome: '',
    photos_json: [],
  };
}

export const ClassroomAcademicCalendarPage: React.FC = () => {
  const qc = useQueryClient();
  const { user, effectiveRole } = useAuth();
  const { siteSettings, activeAcademicYear } = useSiteSettings();
  const obecNow = useMemo(() => resolveObecAcademicInfoFromDate(), []);

  const [selectedYear, setSelectedYear] = useState<string>(activeAcademicYear || obecNow.academicYear);
  const [semesterFilter, setSemesterFilter] = useState<'ALL' | '1' | '2'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CalendarCategoryKey>('ALL');
  const [paDomainFilter, setPaDomainFilter] = useState<'ALL' | PaDomainKey>('ALL');
  const [scope, setScope] = useState<'MINE' | 'SCHOOL'>('MINE');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'calendar' | 'list' | 'pa_plan'>('calendar');

  // OBEC 12-month sequence for selected academic year (May AY -> Apr AY+1)
  const obecMonths = useMemo(() => getObecAcademicYearMonths(selectedYear), [selectedYear]);
  const [activeMonthKey, setActiveMonthKey] = useState<string>(() => {
    const found = getObecAcademicYearMonths(activeAcademicYear || obecNow.academicYear).find(
      (m) => m.monthKey === obecNow.monthKey
    );
    return found ? found.monthKey : `${activeAcademicYear || obecNow.academicYear}-12`;
  });

  // Ensure activeMonthKey stays inside selectedYear's OBEC 12 months
  const currentMonthSlice = useMemo(() => {
    return obecMonths.find((m) => m.monthKey === activeMonthKey) || obecMonths[0];
  }, [obecMonths, activeMonthKey]);

  // Add/Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<EventFormState>(() => createEmptyEventForm());
  const [photoUploading, setPhotoUploading] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState('');

  // A4 Print / PA Summary Modal State + Cover & วPA Book Designer Config
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [paDesignerExpanded, setPaDesignerExpanded] = useState(true);
  const [coverPhotoUploading, setCoverPhotoUploading] = useState(false);
  const [paBook, setPaBook] = useState<PaBookConfig>(() => {
    const base = createDefaultPaBookConfig(activeAcademicYear || obecNow.academicYear, {
      academicStanding: user?.academicStanding,
      learningArea: user?.learningArea,
      avatarUrl: user?.avatarUrl,
    });
    try {
      const raw = localStorage.getItem('krupock_pa_book_config_v1');
      if (raw) return { ...base, ...(JSON.parse(raw) as Partial<PaBookConfig>) };
    } catch {
      // ignore storage errors
    }
    return base;
  });
  const [pdfBusy, setPdfBusy] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' } | null>(null);

  const updatePaBook = (patch: Partial<PaBookConfig>) => {
    setPaBook((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('krupock_pa_book_config_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleCoverPhotoUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setCoverPhotoUploading(true);
    try {
      const up = await uploadImageToGoogleDrive(file, {
        subFolder: 'pa_calendar',
        maxWidth: 900,
        maxHeight: 1100,
        quality: 0.85,
      });
      updatePaBook({ coverPhotoUrl: up.directUrl });
      showToast('อัปโหลดภาพปก / รูปครูลงเล่ม ว PA เรียบร้อย!', 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ', 'err');
    } finally {
      setCoverPhotoUploading(false);
    }
  };

  const showToast = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    window.setTimeout(() => setToast(null), 4200);
  };

  const canViewSchoolScope = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'EXECUTIVE';

  const calQuery = useQuery({
    queryKey: [
      'academic-calendar-events',
      selectedYear,
      semesterFilter,
      categoryFilter,
      paDomainFilter,
      scope,
      searchQuery,
    ],
    queryFn: () => {
      const sp = new URLSearchParams();
      sp.set('academic_year', selectedYear);
      if (semesterFilter !== 'ALL') sp.set('semester', semesterFilter);
      if (categoryFilter !== 'ALL') sp.set('category', categoryFilter);
      if (paDomainFilter !== 'ALL') sp.set('pa_domain', paDomainFilter);
      sp.set('scope', scope);
      if (searchQuery.trim()) sp.set('search', searchQuery.trim());
      return apiRequest<CalendarApiResponse>(`/academic-calendar?${sp.toString()}`);
    },
  });

  const events = calQuery.data?.items || [];
  const summary = calQuery.data?.summary;
  const defaults = calQuery.data?.obecDefaults;

  const [tpl, setTpl] = useState<ReportTemplateConfig>(() =>
    loadSavedReportTemplateConfig('academic_calendar_pa', {
      schoolName: 'โรงเรียนบ้านหาดเค็ด',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพฐ.)',
      teacherName: user?.fullName || '',
      teacherPosition: user?.position || 'ครู',
      directorName: siteSettings.director_name_th || '',
      directorPosition: 'ผู้อำนวยการสถานศึกษา',
      headerText: 'แบบสรุปปฏิทินการปฏิบัติงาน การประชุมอบรม และหลักฐานประกอบการประเมิน ว PA',
      showDirectorSign: true,
      showReportDate: true,
    })
  );

  const saveMutation = useMutation({
    mutationFn: (payload: EventFormState) => {
      const ob = resolveObecAcademicFromIsoDate(payload.event_date);
      const body = {
        ...payload,
        academic_year: ob.academicYear,
        semester: ob.semester,
        hours_count: Number(payload.hours_count) || 0,
      };
      if (payload.id) {
        return apiRequest<{ ok: boolean; persistedToSupabase: boolean; item: AcademicCalendarEventDto }>(
          `/academic-calendar/${encodeURIComponent(payload.id)}`,
          { method: 'PUT', body: JSON.stringify(body) }
        );
      }
      return apiRequest<{ ok: boolean; persistedToSupabase: boolean; item: AcademicCalendarEventDto }>(
        '/academic-calendar',
        { method: 'POST', body: JSON.stringify(body) }
      );
    },
    onSuccess: async (res) => {
      setModalOpen(false);
      await qc.invalidateQueries({ queryKey: ['academic-calendar-events'] });
      showToast(
        res.persistedToSupabase
          ? `บันทึก "${res.item.title}" ลงฐานข้อมูล Supabase เรียบร้อยแล้ว!`
          : `บันทึก "${res.item.title}" เรียบร้อยแล้ว!`,
        'ok'
      );
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', 'err'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/academic-calendar/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: async () => {
      setModalOpen(false);
      await qc.invalidateQueries({ queryKey: ['academic-calendar-events'] });
      showToast('ลบรายการออกจากปฏิทินปีการศึกษาแล้ว', 'ok');
    },
    onError: (e) => showToast(e instanceof Error ? e.message : 'ลบรายการไม่สำเร็จ', 'err'),
  });

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPhotoUploading(true);
    try {
      const added: AcademicCalendarPhotoDto[] = [];
      for (const file of Array.from(files).slice(0, 6)) {
        const up = await uploadImageToGoogleDrive(file, {
          subFolder: 'pa_calendar',
          maxWidth: 1200,
          maxHeight: 1200,
          quality: 0.82,
        });
        added.push({
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: up.directUrl,
          caption: form.title.trim() || file.name.replace(/\.[^.]+$/, ''),
          uploadedAt: new Date().toISOString(),
        });
      }
      setForm((prev) => ({
        ...prev,
        photos_json: [...prev.photos_json, ...added],
      }));
      showToast(`แนบรูปภาพหลักฐาน ${added.length} ภาพเรียบร้อย!`, 'ok');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ', 'err');
    } finally {
      setPhotoUploading(false);
    }
  };

  // Build calendar cells for currentMonthSlice
  const calendarGrid = useMemo(() => {
    const ceY = currentMonthSlice.ceYear;
    const m0 = currentMonthSlice.monthInt - 1;
    const firstDow = new Date(ceY, m0, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(ceY, m0 + 1, 0).getDate();

    const byIso = new Map<string, AcademicCalendarEventDto[]>();
    for (const ev of events) {
      const list = byIso.get(ev.event_date) || [];
      list.push(ev);
      byIso.set(ev.event_date, list);
    }

    const cells: Array<{
      day: number | null;
      isoDate: string;
      events: AcademicCalendarEventDto[];
    }> = [];
    for (let i = 0; i < firstDow; i += 1) {
      cells.push({ day: null, isoDate: '', events: [] });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${ceY}-${String(m0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, isoDate: iso, events: byIso.get(iso) || [] });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, isoDate: '', events: [] });
    }
    return cells;
  }, [currentMonthSlice, events]);

  // Event counts per OBEC month
  const eventCountByMonthKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const ev of events) {
      const ob = resolveObecAcademicFromIsoDate(ev.event_date);
      map[ob.monthKey] = (map[ob.monthKey] || 0) + 1;
    }
    return map;
  }, [events]);

  const previewHtml = useMemo(() => {
    if (!printModalOpen) return '';
    return buildAcademicCalendarPaA4Html({
      academicYear: selectedYear,
      semesterFilter,
      events,
      tpl: {
        ...tpl,
        schoolName: tpl.schoolName || defaults?.schoolName || 'โรงเรียนบ้านหาดเค็ด',
        affiliation: tpl.affiliation || defaults?.affiliation || 'สพป.น่าน เขต 1',
        teacherName: tpl.teacherName || user?.fullName || '',
        directorName: tpl.directorName || defaults?.directorName || siteSettings.director_name_th || '',
      },
      logoUrl: defaults?.logoUrl || siteSettings.logo_light_url || '',
      includePhotoAppendix: paBook.includePhotoAppendix,
      paBook,
      forWord: false,
    });
  }, [
    printModalOpen,
    selectedYear,
    semesterFilter,
    events,
    tpl,
    defaults,
    user?.fullName,
    siteSettings.director_name_th,
    siteSettings.logo_light_url,
    paBook,
  ]);

  const openNewEvent = (isoDate?: string) => {
    const baseIso =
      isoDate ||
      `${currentMonthSlice.ceYear}-${currentMonthSlice.monthNum}-${String(
        Math.min(28, new Date().getDate())
      ).padStart(2, '0')}`;
    setForm(createEmptyEventForm(baseIso));
    setModalOpen(true);
  };

  const openEditEvent = (ev: AcademicCalendarEventDto) => {
    setForm({
      id: ev.id,
      title: ev.title,
      event_date: ev.event_date,
      end_date: ev.end_date || '',
      start_time: ev.start_time || '',
      end_time: ev.end_time || '',
      category: ev.category,
      pa_domain: ev.pa_domain,
      pa_indicator: ev.pa_indicator || '',
      location: ev.location || '',
      organizer: ev.organizer || '',
      command_ref: ev.command_ref || '',
      hours_count: String(ev.hours_count ?? 0),
      status: ev.status,
      description: ev.description || '',
      student_outcome: ev.student_outcome || '',
      photos_json: Array.isArray(ev.photos_json) ? ev.photos_json : [],
    });
    setModalOpen(true);
  };

  const yearOptions = getObecAcademicYearOptions(selectedYear, 2, 4);

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed top-20 right-5 z-[90] px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-black flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-400'
              : 'bg-rose-600 text-white border-rose-400'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Hero Header */}
      <div className="rounded-[26px] bg-gradient-to-r from-violet-700 via-indigo-700 to-sky-700 text-white p-5 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/15 text-amber-200 text-[11px] font-black mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              งานธุรการชั้นเรียน · ปีการศึกษาตามหลักสูตร สพฐ. (พ.ค.–เม.ย.) &amp; เตรียมคลังหลักฐาน ว PA
            </div>
            <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <Calendar className="w-5 h-5 text-amber-300" />
              ปฏิทินปีการศึกษา &amp; บันทึกการปฏิบัติงานเพื่อจัดทำ PA (สพฐ.)
            </h1>
            <p className="text-xs text-white/90 mt-0.5">
              บันทึกตารางงาน ประชุม อบรม สัมมนา กิจกรรม พร้อมแนบภาพถ่ายหลักฐานลง Supabase 100% เพื่อวางแผนและเตรียมออกเล่มรายงานผลการปฏิบัติงาน ว PA (ว 9/2564)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              data-testid="cal-year-select"
              value={selectedYear}
              onChange={(e) => {
                const nextY = e.target.value;
                setSelectedYear(nextY);
                const nextMonths = getObecAcademicYearMonths(nextY);
                setActiveMonthKey(nextMonths[0].monthKey);
              }}
              className="rounded-full bg-white/15 border border-white/30 text-white px-3.5 py-2 text-xs font-black cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y} className="text-slate-900">
                  ปีการศึกษา {y} (พ.ค. {y} – เม.ย. {Number(y) + 1})
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="cal-print-pa-btn"
              onClick={() => setPrintModalOpen(true)}
              className="px-4 py-2 rounded-full bg-white text-indigo-800 hover:bg-amber-50 font-black text-xs inline-flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์สรุป &amp; หลักฐาน PA (A4)
            </button>

            <button
              type="button"
              data-testid="cal-add-event-btn"
              onClick={() => openNewEvent()}
              className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Plus className="w-4 h-4" /> เพิ่มตารางงาน / กิจกรรม
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip + OBEC PA 4 Domains Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">รายการงานทั้งหมด (ปีการศึกษา {selectedYear})</div>
          <div className="text-2xl font-black text-indigo-700 dark:text-indigo-300 mt-1">
            {summary?.totalEvents ?? 0} <span className="text-xs font-bold">รายการ</span>
          </div>
          <div className="text-[11px] text-emerald-600 font-bold mt-0.5">
            เสร็จสิ้นแล้ว {summary?.completedCount ?? 0} · วางแผน {summary?.plannedCount ?? 0}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">ชั่วโมงอบรม / ประชุม PLC สะสม</div>
          <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
            {(summary?.totalHours ?? 0).toFixed(1)} <span className="text-xs font-bold">ชม.</span>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
            เก็บสะสมสำหรับ ว PA ด้านที่ 3
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">ภาพถ่ายหลักฐานประกอบ PA</div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-300 mt-1">
            {summary?.totalPhotos ?? 0} <span className="text-xs font-bold">ภาพ</span>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
            จัดเก็บบน Google Drive + Supabase
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">รอบการประเมิน ว PA (ว 9/2564)</div>
          <div className="text-lg font-black text-violet-700 dark:text-violet-300 mt-1">
            1 ต.ค. – 30 ก.ย.
          </div>
          <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
            สถานะฐานข้อมูล: {calQuery.data?.storageSource === 'supabase' ? 'Supabase Cloud ✓' : 'Local Mirror'}
          </div>
        </div>
      </div>

      {/* View Switcher & Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'calendar' as const, label: 'ปฏิทินรายเดือน (สพฐ.)', icon: <Calendar className="w-3.5 h-3.5" /> },
            { id: 'list' as const, label: 'รายการงาน & คลังภาพ', icon: <ListChecks className="w-3.5 h-3.5" /> },
            { id: 'pa_plan' as const, label: 'แผนจัดกลุ่มเตรียมทำเล่ม ว PA', icon: <Award className="w-3.5 h-3.5" /> },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`cal-tab-${t.id}`}
              onClick={() => setViewMode(t.id)}
              className={`px-3.5 py-1.5 rounded-full font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
                viewMode === t.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value as 'ALL' | '1' | '2')}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
          >
            <option value="ALL">ทั้งปีการศึกษา {selectedYear}</option>
            <option value="1">ภาคเรียนที่ 1 (พ.ค.–ต.ค.)</option>
            <option value="2">ภาคเรียนที่ 2 (พ.ย.–เม.ย.)</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | CalendarCategoryKey)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
          >
            <option value="ALL">ทุกประเภทงาน</option>
            {(Object.keys(CATEGORY_LABELS_TH) as CalendarCategoryKey[]).map((k) => (
              <option key={k} value={k}>
                {CATEGORY_LABELS_TH[k]}
              </option>
            ))}
          </select>

          <select
            value={paDomainFilter}
            onChange={(e) => setPaDomainFilter(e.target.value as 'ALL' | PaDomainKey)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
          >
            <option value="ALL">ทุกด้าน ว PA</option>
            {(Object.keys(PA_DOMAIN_LABELS_TH) as PaDomainKey[]).map((k) => (
              <option key={k} value={k}>
                {PA_DOMAIN_LABELS_TH[k]}
              </option>
            ))}
          </select>

          {canViewSchoolScope && (
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as 'MINE' | 'SCHOOL')}
              className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1.5 font-black text-indigo-800 dark:text-indigo-200"
            >
              <option value="MINE">เฉพาะงานของฉัน</option>
              <option value="SCHOOL">รวมครูทั้งโรงเรียน</option>
            </select>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหางาน/สถานที่/คำสั่ง..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-44"
            />
          </div>
        </div>
      </div>

      {/* VIEW 1: INTERACTIVE OBEC ACADEMIC CALENDAR */}
      {viewMode === 'calendar' && (
        <div className="space-y-3">
          {/* OBEC 12-Month Academic Year Ribbon (May -> Apr) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="flex items-center justify-between mb-2 text-[11px] font-black text-slate-500">
              <span>ลำดับเดือนตามปีการศึกษา สพฐ. {selectedYear} (พ.ค. {selectedYear} – เม.ย. {Number(selectedYear) + 1})</span>
              <span className="text-indigo-600 dark:text-indigo-300">
                กำลังดู: {currentMonthSlice.monthName} พ.ศ. {currentMonthSlice.calendarBeYear} (ภาคเรียนที่ {currentMonthSlice.semester}/{currentMonthSlice.academicYear})
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
              {obecMonths.map((mo) => {
                const active = mo.monthKey === currentMonthSlice.monthKey;
                const cnt = eventCountByMonthKey[mo.monthKey] || 0;
                return (
                  <button
                    key={mo.monthKey}
                    type="button"
                    onClick={() => setActiveMonthKey(mo.monthKey)}
                    className={`rounded-xl px-2 py-2 text-center border transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : mo.semester === '1'
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900 text-slate-700 dark:text-slate-200 hover:bg-emerald-100/70'
                        : 'bg-sky-50/50 dark:bg-sky-950/20 border-sky-200/70 dark:border-sky-900 text-slate-700 dark:text-slate-200 hover:bg-sky-100/70'
                    }`}
                  >
                    <div className="text-[10px] font-bold opacity-80">
                      เทอม {mo.semester} · {mo.calendarBeYear.slice(-2)}
                    </div>
                    <div className="text-xs font-black">{mo.monthShort}</div>
                    {cnt > 0 && (
                      <span
                        className={`inline-block mt-0.5 px-1.5 rounded-full text-[10px] font-black ${
                          active ? 'bg-amber-400 text-slate-950' : 'bg-indigo-600 text-white'
                        }`}
                      >
                        {cnt}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7-Column Calendar Grid */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
            <div className="grid grid-cols-7 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-center text-xs font-black">
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`py-2.5 ${idx === 0 || idx === 6 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {calendarGrid.map((cell, idx) => {
                const isToday = cell.isoDate === new Date().toISOString().slice(0, 10);
                return (
                  <div
                    key={idx}
                    onClick={() => cell.day && openNewEvent(cell.isoDate)}
                    className={`min-h-[104px] border-r border-b border-slate-100 dark:border-slate-800 p-1.5 transition ${
                      cell.day
                        ? 'hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 cursor-pointer'
                        : 'bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    {cell.day && (
                      <>
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-black inline-flex items-center justify-center ${
                              isToday
                                ? 'bg-indigo-600 text-white shadow'
                                : idx % 7 === 0 || idx % 7 === 6
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {cell.events.length === 0 && (
                            <span className="text-[10px] text-slate-300 dark:text-slate-700 font-bold opacity-0 hover:opacity-100">
                              + เพิ่ม
                            </span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {cell.events.slice(0, 3).map((ev) => {
                            const st = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES.OTHER;
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditEvent(ev);
                                }}
                                className={`w-full text-left px-1.5 py-0.5 rounded-md border text-[10.5px] font-bold truncate flex items-center gap-1 cursor-pointer ${st.pill}`}
                                title={`${ev.title} (${PA_DOMAIN_LABELS_TH[ev.pa_domain]})`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                                <span className="truncate">{ev.title}</span>
                                {ev.photos_json?.length > 0 && (
                                  <Camera className="w-2.5 h-2.5 shrink-0 opacity-75" />
                                )}
                              </button>
                            );
                          })}
                          {cell.events.length > 3 && (
                            <div className="text-[10px] font-black text-indigo-600 pl-1">
                              +{cell.events.length - 3} รายการ
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: LIST & PHOTO EVIDENCE GALLERY */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          {calQuery.isLoading ? (
            <div className="p-10 text-center text-xs font-bold text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> กำลังโหลดปฏิทินงานจาก Supabase...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Calendar className="w-10 h-10 mx-auto text-slate-300" />
              <div className="text-sm font-black text-slate-700 dark:text-slate-200">
                ยังไม่มีบันทึกตารางงานในปีการศึกษา {selectedYear}
              </div>
              <p className="text-xs text-slate-500">
                กดปุ่ม &ldquo;เพิ่มตารางงาน / กิจกรรม&rdquo; เพื่อเริ่มเก็บข้อมูลการประชุม อบรม กิจกรรม และภาพหลักฐานสำหรับทำ PA
              </p>
            </div>
          ) : (
            events.map((ev) => {
              const cat = CATEGORY_STYLES[ev.category] || CATEGORY_STYLES.OTHER;
              const ob = resolveObecAcademicFromIsoDate(ev.event_date);
              return (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black ${cat.pill}`}>
                          {cat.label}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-200 text-[11px] font-black">
                          {PA_DOMAIN_LABELS_TH[ev.pa_domain]}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                          ภาคเรียนที่ {ob.semester}/{ob.academicYear}
                        </span>
                        {ev.hours_count > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-black inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {ev.hours_count} ชม.
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                        {ev.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-semibold">
                        <span>📅 {ev.event_date}{ev.end_date ? ` ถึง ${ev.end_date}` : ''} {ev.start_time ? `(${ev.start_time}${ev.end_time ? `–${ev.end_time}` : ''})` : ''}</span>
                        {ev.location && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" /> {ev.location}
                          </span>
                        )}
                        {ev.command_ref && <span>📄 อ้างอิง: {ev.command_ref}</span>}
                        <span>👤 {ev.teacher_name}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditEvent(ev)}
                        className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 font-black text-xs inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> แก้ไข / แนบภาพ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`ต้องการลบรายการ "${ev.title}" ใช่หรือไม่?`)) {
                            deleteMutation.mutate(ev.id);
                          }
                        }}
                        className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {(ev.pa_indicator || ev.description || ev.student_outcome) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-950/60 rounded-xl p-3">
                      <div>
                        {ev.pa_indicator && (
                          <div className="font-bold text-violet-700 dark:text-violet-300 mb-1">
                            ตัวชี้วัด ว PA: {ev.pa_indicator}
                          </div>
                        )}
                        <div className="text-slate-700 dark:text-slate-300 whitespace-pre-line">
                          {ev.description || '-'}
                        </div>
                      </div>
                      <div className="border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-2 md:pt-0 md:pl-3">
                        <div className="font-bold text-emerald-700 dark:text-emerald-300 mb-1">
                          ผลลัพธ์ที่เกิดกับผู้เรียน / ร่องรอยหลักฐาน PA:
                        </div>
                        <div className="text-slate-700 dark:text-slate-300 whitespace-pre-line">
                          {ev.student_outcome || 'ยังไม่ได้บันทึกผลลัพธ์'}
                        </div>
                      </div>
                    </div>
                  )}

                  {ev.photos_json?.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {ev.photos_json.map((ph) => (
                        <button
                          key={ph.id}
                          type="button"
                          onClick={() => setLightboxUrl(ph.url)}
                          className="group relative w-28 h-20 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                        >
                          <img
                            src={ph.url}
                            alt={ph.caption}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                          {ph.caption && (
                            <div className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[9.5px] px-1.5 py-0.5 truncate">
                              {ph.caption}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 3: OBEC PA PLANNING MATRIX (READY FOR FUTURE PA BOOK TEMPLATE!) */}
      {viewMode === 'pa_plan' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 p-4 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-black text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                โครงสร้างคลังหลักฐานเตรียมจัดทำรายงานผลการปฏิบัติงาน ว PA (ว 9/2564 สพฐ.)
              </div>
              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                ข้อมูลงาน ประชุม อบรม กิจกรรม และภาพหลักฐานที่ครูบันทึกไว้ทั้งหมดถูกจัดหมวดตามองค์ประกอบ ว PA ครบ 3 ด้าน + ประเด็นท้าทาย บนฐานข้อมูล Supabase พร้อมเชื่อมต่อเข้าต้นแบบเล่ม PA ของสถานศึกษาได้ทันที
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> ส่งออกรายงานสรุปหลักฐาน PA (A4)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(['PA_1', 'PA_2', 'PA_3', 'PA_CHALLENGE'] as PaDomainKey[]).map((domKey) => {
              const domEvents = events.filter((e) => e.pa_domain === domKey);
              const domStats = summary?.byPaDomain?.[domKey] || {
                count: domEvents.length,
                completed: domEvents.filter((e) => e.status === 'COMPLETED').length,
                hours: domEvents.reduce((s, e) => s + Number(e.hours_count || 0), 0),
                photos: domEvents.reduce((s, e) => s + (e.photos_json?.length || 0), 0),
              };
              return (
                <div
                  key={domKey}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 text-[10.5px] font-black">
                        {domKey}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white mt-1">
                        {PA_DOMAIN_LABELS_TH[domKey]}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const f = createEmptyEventForm();
                        f.pa_domain = domKey;
                        f.pa_indicator = PA_INDICATORS_BY_DOMAIN[domKey][0] || '';
                        setForm(f);
                        setModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-black cursor-pointer inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> เพิ่มงานด้านนี้
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2">
                      <div className="text-slate-500 font-bold">รายการ</div>
                      <div className="text-base font-black text-indigo-700 dark:text-indigo-300">
                        {domStats.count}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2">
                      <div className="text-slate-500 font-bold">ชม. สะสม</div>
                      <div className="text-base font-black text-emerald-700 dark:text-emerald-300">
                        {domStats.hours}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2">
                      <div className="text-slate-500 font-bold">ภาพหลักฐาน</div>
                      <div className="text-base font-black text-amber-600 dark:text-amber-300">
                        {domStats.photos}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {domEvents.length === 0 ? (
                      <div className="text-[11px] text-slate-400 italic py-2">
                        ยังไม่มีกิจกรรมในด้านนี้ — กด &ldquo;เพิ่มงานด้านนี้&rdquo; เพื่อเก็บหลักฐาน
                      </div>
                    ) : (
                      domEvents.slice(0, 6).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => openEditEvent(ev)}
                          className="w-full text-left rounded-xl border border-slate-100 dark:border-slate-800 hover:border-indigo-300 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {ev.title}
                            </div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {ev.event_date} · {ev.pa_indicator || CATEGORY_LABELS_TH[ev.category]}
                            </div>
                          </div>
                          {ev.photos_json?.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black shrink-0">
                              📷 {ev.photos_json.length}
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADD / EDIT EVENT MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] rounded-[26px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-700 to-violet-700 text-white flex items-center justify-between">
              <div className="font-black text-sm flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-300" />
                {form.id ? 'แก้ไขตารางงาน & หลักฐาน PA' : 'เพิ่มตารางงาน ประชุม อบรม กิจกรรม (ปฏิทินปีการศึกษา / PA)'}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="sm:col-span-2 space-y-1">
                  <span className="font-black text-slate-700 dark:text-slate-200">
                    ชื่อเรื่อง / การประชุม / การอบรม / กิจกรรม *
                  </span>
                  <input
                    data-testid="cal-input-title"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="เช่น อบรมเชิงปฏิบัติการพัฒนาสื่อการสอน Active Learning และ AI เพื่อการศึกษา"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">วันที่เริ่มต้น *</span>
                  <input
                    data-testid="cal-input-date"
                    type="date"
                    value={form.event_date}
                    onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                  <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                    สพฐ. อัตโนมัติ: {resolveObecAcademicFromIsoDate(form.event_date).termFullLabel}
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">วันที่สิ้นสุด (ถ้าจัดหลายวัน)</span>
                  <input
                    type="date"
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">เวลาเริ่ม</span>
                    <input
                      value={form.start_time}
                      onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                      placeholder="08:30"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">เวลาสิ้นสุด</span>
                    <input
                      value={form.end_time}
                      onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                      placeholder="16:30"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">จำนวนชั่วโมง (อบรม/PLC)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={form.hours_count}
                      onChange={(e) => setForm({ ...form, hours_count: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">สถานะการปฏิบัติงาน</span>
                    <select
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value as EventFormState['status'],
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                    >
                      <option value="PLANNED">วางแผนไว้</option>
                      <option value="IN_PROGRESS">กำลังดำเนินการ</option>
                      <option value="COMPLETED">ดำเนินการเสร็จสิ้นแล้ว</option>
                    </select>
                  </label>
                </div>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ประเภทงาน</span>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as CalendarCategoryKey })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  >
                    {(Object.keys(CATEGORY_LABELS_TH) as CalendarCategoryKey[]).map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_LABELS_TH[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-violet-700 dark:text-violet-300">
                    เชื่อมโยงองค์ประกอบ ว PA (สพฐ.)
                  </span>
                  <select
                    value={form.pa_domain}
                    onChange={(e) => {
                      const nextDom = e.target.value as PaDomainKey;
                      setForm({
                        ...form,
                        pa_domain: nextDom,
                        pa_indicator: PA_INDICATORS_BY_DOMAIN[nextDom]?.[0] || '',
                      });
                    }}
                    className="w-full rounded-xl border border-violet-300 dark:border-violet-700 bg-violet-50/40 dark:bg-slate-950 px-3 py-2 font-bold"
                  >
                    {(Object.keys(PA_DOMAIN_LABELS_TH) as PaDomainKey[]).map((k) => (
                      <option key={k} value={k}>
                        {PA_DOMAIN_LABELS_TH[k]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    ตัวชี้วัด ว PA / ประเด็นการพัฒนาที่สอดคล้อง
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={
                        PA_INDICATORS_BY_DOMAIN[form.pa_domain]?.includes(form.pa_indicator)
                          ? form.pa_indicator
                          : ''
                      }
                      onChange={(e) => e.target.value && setForm({ ...form, pa_indicator: e.target.value })}
                      className="sm:w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    >
                      <option value="">-- เลือกตัวชี้วัดมาตรฐาน ว 9/2564 --</option>
                      {(PA_INDICATORS_BY_DOMAIN[form.pa_domain] || []).map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                    <input
                      value={form.pa_indicator}
                      onChange={(e) => setForm({ ...form, pa_indicator: e.target.value })}
                      placeholder="หรือพิมพ์ระบุตัวชี้วัดเพิ่มเติม..."
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">สถานที่จัดงาน</span>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="เช่น ห้องประชุมโรงเรียนบ้านหาดเค็ด / ออนไลน์ Zoom"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">หน่วยงานผู้จัด / เลขที่คำสั่งหรือเกียรติบัตร</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      value={form.organizer}
                      onChange={(e) => setForm({ ...form, organizer: e.target.value })}
                      placeholder="หน่วยงานผู้จัด"
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                    />
                    <input
                      value={form.command_ref}
                      onChange={(e) => setForm({ ...form, command_ref: e.target.value })}
                      placeholder="เลขที่คำสั่ง/วุฒิบัตร"
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                    />
                  </div>
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">รายละเอียดการปฏิบัติงาน / เนื้อหาการประชุมอบรม</span>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="สรุปสาระสำคัญของกิจกรรมหรือสิ่งที่ได้เรียนรู้จากการอบรม..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="sm:col-span-2 space-y-1">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    ผลลัพธ์ที่เกิดกับผู้เรียน / ร่องรอยหลักฐานสำหรับนำไปเขียนเล่ม PA
                  </span>
                  <textarea
                    rows={2}
                    value={form.student_outcome}
                    onChange={(e) => setForm({ ...form, student_outcome: e.target.value })}
                    placeholder="เช่น นำความรู้มาออกแบบแผนการจัดการเรียนรู้ Active Learning ส่งผลให้นักเรียนร้อยละ 90 มีผลการประเมินระดับดีขึ้นไป..."
                    className="w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              {/* Multi-Photo Evidence Upload */}
              <div className="rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-700 bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4" /> แนบรูปภาพประกอบ / ภาพกิจกรรม / เกียรติบัตร ({form.photos_json.length} ภาพ)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      อัปโหลดอัตโนมัติผ่าน Google Drive พร้อมเก็บลิงก์ลงฐานข้อมูล Supabase เพื่อนำไปพิมพ์ภาคผนวกเล่ม PA
                    </div>
                  </div>
                  <label className="px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 cursor-pointer">
                    {photoUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{photoUploading ? 'กำลังอัปโหลด...' : 'เลือกอัปโหลดรูปภาพ'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void handlePhotoUpload(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>

                {form.photos_json.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {form.photos_json.map((ph, pIdx) => (
                      <div
                        key={ph.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 flex items-center gap-2.5"
                      >
                        <img
                          src={ph.url}
                          alt={ph.caption}
                          className="w-16 h-14 rounded-lg object-cover border shrink-0"
                        />
                        <input
                          value={ph.caption}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              photos_json: prev.photos_json.map((item, i) =>
                                i === pIdx ? { ...item, caption: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="คำบรรยายใต้ภาพ..."
                          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              photos_json: prev.photos_json.filter((_, i) => i !== pIdx),
                            }))
                          }
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              {form.id ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('ต้องการลบรายการนี้ใช่หรือไม่?')) {
                      deleteMutation.mutate(form.id!);
                    }
                  }}
                  className="px-3.5 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ลบรายการ
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  data-testid="cal-save-event-btn"
                  disabled={saveMutation.isPending || !form.title.trim()}
                  onClick={() => saveMutation.mutate(form)}
                  className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center gap-1.5 shadow cursor-pointer disabled:opacity-50"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  บันทึกข้อมูลลง Supabase
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* A4 PRINT / PA REPORT PREVIEW MODAL */}
      {printModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          onClick={() => setPrintModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-7xl h-[93vh] rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            <div className="px-5 py-3 bg-gradient-to-r from-violet-700 via-indigo-700 to-sky-700 text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-300" />
                  รายงานสรุปปฏิทินปีการศึกษา &amp; หลักฐานประกอบการประเมิน ว PA (A4 แนวนอน · TH Sarabun New)
                </h3>
                <p className="text-[11px] text-white/90">
                  ปีการศึกษา {selectedYear} · จำนวน {events.length} รายการ · ภาพหลักฐาน {summary?.totalPhotos ?? 0} ภาพ
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="toggle-pa-cover-designer-btn"
                  onClick={() => setPaDesignerExpanded((v) => !v)}
                  className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  {paDesignerExpanded ? 'ซ่อนแผงออกแบบปก ว PA' : 'ออกแบบหน้าปก & ตั้งค่าเล่ม ว PA'}
                </button>
                <button
                  type="button"
                  data-testid="cal-download-pdf-btn"
                  disabled={pdfBusy}
                  onClick={async () => {
                    if (!iframeRef.current) return;
                    setPdfBusy(true);
                    try {
                      const res = await generateA4PdfFromIframe(
                        iframeRef.current,
                        `ปฏิทินงาน_หลักฐานPA_ปีการศึกษา_${selectedYear}.pdf`
                      );
                      triggerBlobDownload(res.blob, res.file.name);
                      showToast(`ดาวน์โหลด PDF (${res.pageCount} หน้า A4 แนวนอน) เรียบร้อย!`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้าง PDF ไม่สำเร็จ', 'err');
                    } finally {
                      setPdfBusy(false);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-slate-950 hover:bg-slate-800 text-white font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                  PDF (.pdf)
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadGenuineDocxFromHtml(
                        previewHtml,
                        `ปฏิทินงาน_หลักฐานPA_ปีการศึกษา_${selectedYear}`,
                        'landscape'
                      );
                      showToast('ดาวน์โหลดไฟล์ Word Office 365 (.docx) เรียบร้อย!');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้างไฟล์ Word ไม่สำเร็จ', 'err');
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-white font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> Word 365 (.docx)
                </button>
                <button
                  type="button"
                  onClick={() => iframeRef.current?.contentWindow?.print()}
                  className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                </button>
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <ReportTemplateSettingsPanel
              value={tpl}
              onChange={setTpl}
              storageKey="academic_calendar_pa"
              teacherSuggestions={user?.fullName ? [user.fullName] : []}
              showCoverFields={true}
              onSavedToast={(m) => showToast(m, 'ok')}
            />

            {/* Cover Page & วPA Standard Book Configurator */}
            {paDesignerExpanded && (
              <div
                data-testid="pa-book-cover-designer"
                className="px-4 py-3 bg-indigo-50/70 dark:bg-slate-950 border-b border-indigo-200 dark:border-slate-800 space-y-2.5 text-[11px] max-h-[34vh] overflow-y-auto"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-black text-indigo-900 dark:text-indigo-200">
                      รูปแบบเอกสาร ว PA:
                    </span>
                    {(
                      [
                        { k: 'PA_AGREEMENT', label: '1. รายงานผล ว PA (ก.ค.ศ.)' },
                        { k: 'SALARY_PROMOTION', label: '2. รายงานเลื่อนเงินเดือน' },
                        { k: 'ANNUAL_PORTFOLIO', label: '3. แฟ้มปฏิทินงานประจำปี' },
                      ] as Array<{ k: PaDocumentPresetKey; label: string }>
                    ).map((p) => (
                      <button
                        key={p.k}
                        type="button"
                        onClick={() => {
                          const meta = PA_PRESET_META[p.k];
                          updatePaBook({ docPreset: p.k, prefaceText: meta.preface });
                          setTpl((prev) => ({
                            ...prev,
                            coverTitle: meta.title,
                            coverSubtitle: meta.subtitle,
                          }));
                        }}
                        className={`px-2.5 py-1 rounded-full font-black cursor-pointer transition ${
                          paBook.docPreset === p.k
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 border border-indigo-200 text-indigo-800 dark:text-indigo-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Sections Checkboxes */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-slate-600 dark:text-slate-300">ส่วนประกอบในเล่ม:</span>
                    {(
                      [
                        { k: 'includeCover', l: 'หน้าปก ว PA' },
                        { k: 'includePrefaceAndPaSummary', l: 'คำนำ/สารบัญ/สรุป 3 ด้าน 15 ตัวชี้วัด' },
                        { k: 'includeEventTable', l: 'ตารางปฏิทินงาน' },
                        { k: 'includePhotoAppendix', l: 'ภาคผนวกภาพถ่าย' },
                      ] as const
                    ).map((sec) => (
                      <label
                        key={sec.k}
                        className="inline-flex items-center gap-1 font-bold cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full"
                      >
                        <input
                          type="checkbox"
                          checked={paBook[sec.k]}
                          onChange={(e) => updatePaBook({ [sec.k]: e.target.checked })}
                          className="accent-indigo-600"
                        />
                        <span>{sec.l}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <label className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">ดีไซน์ปกหน้า</span>
                    <select
                      value={paBook.coverTheme}
                      onChange={(e) => updatePaBook({ coverTheme: e.target.value as PaCoverThemeKey })}
                      className="w-full rounded-xl border border-indigo-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
                    >
                      <option value="obec_pa_official">ปกกรอบคู่ราชการ ว PA (ขาว-กรมท่า · แนะนำ)</option>
                      <option value="royal_navy_gold">ปกสีกรมท่า-ทอง (วิทยฐานะ คศ.2/คศ.3)</option>
                      <option value="emerald_school">ปกสีเขียวมรกต-ทอง (โรงเรียนบ้านหาดเค็ด)</option>
                      <option value="indigo_innovation">ปกสีคราม-ม่วง (นวัตกรรมการศึกษา)</option>
                      <option value="maroon_obec">ปกสีแดงเลือดหมู-ทอง (สพฐ.)</option>
                    </select>
                  </label>

                  <label className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">วิทยฐานะ / ตำแหน่ง ว PA</span>
                    <input
                      value={paBook.academicStanding}
                      onChange={(e) => updatePaBook({ academicStanding: e.target.value })}
                      placeholder="เช่น ครู วิทยฐานะครูชำนาญการ (คศ.2)"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
                    />
                  </label>

                  <label className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">กลุ่มสาระฯ / ภาระงานสอน</span>
                    <div className="flex gap-1">
                      <input
                        value={paBook.learningArea}
                        onChange={(e) => updatePaBook({ learningArea: e.target.value })}
                        placeholder="กลุ่มสาระฯ"
                        className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      />
                      <input
                        value={paBook.teachingHoursPerWeek}
                        onChange={(e) => updatePaBook({ teachingHoursPerWeek: e.target.value })}
                        placeholder="ชม./สัปดาห์"
                        className="w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                      />
                    </div>
                  </label>

                  <label className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">รอบการประเมิน ว PA</span>
                    <input
                      value={paBook.paCycleLabel}
                      onChange={(e) => updatePaBook({ paCycleLabel: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>

                  <label className="space-y-0.5 lg:col-span-2">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      ประเด็นท้าทาย (ส่วนที่ 2 ข้อตกลง ว PA)
                    </span>
                    <input
                      value={paBook.challengeTitle}
                      onChange={(e) => updatePaBook({ challengeTitle: e.target.value })}
                      placeholder="ระบุชื่อเรื่องประเด็นท้าทายในการพัฒนาผลลัพธ์การเรียนรู้ของผู้เรียน..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>

                  <label className="space-y-0.5">
                    <span className="font-bold text-slate-700 dark:text-slate-300">ระดับการปฏิบัติที่คาดหวัง</span>
                    <input
                      value={paBook.expectedLevel}
                      onChange={(e) => updatePaBook({ expectedLevel: e.target.value })}
                      placeholder="เช่น แก้ไขปัญหา / ริเริ่ม พัฒนา"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </label>

                  <div className="space-y-0.5 flex flex-col justify-end">
                    <span className="font-bold text-slate-700 dark:text-slate-300">ภาพครู/ภาพปกบนหน้าปก</span>
                    <div className="flex items-center gap-1.5">
                      <label className="flex-1 px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black inline-flex items-center justify-center gap-1 cursor-pointer">
                        {coverPhotoUploading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{paBook.coverPhotoUrl ? 'เปลี่ยนรูปปก' : 'อัปโหลดรูปปก'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleCoverPhotoUpload(e.target.files)}
                        />
                      </label>
                      {paBook.coverPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => updatePaBook({ coverPhotoUrl: '' })}
                          className="px-2 py-1.5 rounded-xl bg-rose-50 text-rose-600 font-bold cursor-pointer"
                        >
                          ลบ
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex-1 bg-slate-200 dark:bg-slate-950 p-2.5 overflow-hidden">
              <iframe
                ref={iframeRef}
                title="พรีวิวสรุปปฏิทินปีการศึกษาและหลักฐาน PA A4"
                srcDoc={previewHtml}
                className="w-full h-full rounded-xl bg-white shadow-inner border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}
        >
          <img
            src={lightboxUrl}
            alt="ภาพหลักฐาน PA"
            className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
