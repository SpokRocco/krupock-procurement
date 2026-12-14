import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getObecAcademicYearOptions, resolveObecAcademicInfoFromDate } from '@obec/shared';
import QRCode from 'qrcode';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  CloudUpload,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  Palette,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Rocket,
  Save,
  Sparkles,
  Target,
  ThumbsUp,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { apiRequest, downloadGenuineDocxFromHtml } from '../lib/apiClient';
import {
  exportInfographicPngFromIframe,
  generateA4PdfFromIframe,
  triggerBlobDownload,
} from '../lib/pdfGenerator';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { uploadImageToGoogleDrive } from '../services/googleDriveUpload';
import {
  createDefaultReportTemplateConfig,
  ReportTemplateSettingsPanel,
  type ReportTemplateConfig,
} from '../components/common/ReportTemplateSettingsPanel';
import {
  buildSoarColorfulThaiInfographicHtml,
  buildSoarOfficialA4BookHtml,
  SAR_STANDARD_LABELS,
  SOAR_DIM_META,
  SOAR_STAKEHOLDER_META,
  type SarStandardKey,
  type SoarActionPlanDto,
  type SoarAnalysisDto,
  type SoarDimensionKey,
  type SoarInfographicThemeKey,
  type SoarInnovationProposalDto,
  type SoarLiveSnapshotDto,
  type SoarStakeholderKey,
} from '../components/innovation/soarReportHtmlBuilders';

type SoarTabKey = 'DASHBOARD' | 'BOARD' | 'ROADMAP' | 'NOTEBOOKLM' | 'REPORT_A4';

interface SoarListResponse {
  ok: boolean;
  storageSource: string;
  defaultAcademicYear: string;
  defaultSemester: string;
  geminiConfigured: boolean;
  gasConfigured: boolean;
  liveSnapshot: SoarLiveSnapshotDto;
  items: SoarAnalysisDto[];
}

interface NotebookLmPackResponse {
  ok: boolean;
  markdown: string;
  fileName: string;
  liveSourceUrl: string;
  publicParticipateUrl: string;
  prompts: Array<{
    id: string;
    title_th: string;
    aspect_ratio: string;
    prompt: string;
  }>;
}

const THEME_OPTIONS: Array<{ key: SoarInfographicThemeKey; label: string; swatch: string }> = [
  {
    key: 'vibrant_editorial',
    label: 'สดใสพหุสีสัน (NotebookLM)',
    swatch: 'linear-gradient(135deg,#4f46e5,#0284c7,#059669)',
  },
  {
    key: 'emerald_gold',
    label: 'มรกต-ทอง แห่งการเรียนรู้',
    swatch: 'linear-gradient(135deg,#047857,#d97706)',
  },
  {
    key: 'violet_coral',
    label: 'ม่วง-คอรัล นวัตกรรม AI',
    swatch: 'linear-gradient(135deg,#7c3aed,#ec4899,#f97316)',
  },
  {
    key: 'sky_sunset',
    label: 'ฟ้า-ส้ม พลังชุมชน',
    swatch: 'linear-gradient(135deg,#0284c7,#f59e0b)',
  },
];

export const InnovationSoarAnalysisPage: React.FC<{
  onNavigate?: (route: string) => void;
}> = ({ onNavigate }) => {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { siteSettings } = useSiteSettings();
  const obecNow = useMemo(() => resolveObecAcademicInfoFromDate(), []);
  const yearOptions = useMemo(
    () => getObecAcademicYearOptions(siteSettings.active_academic_year || obecNow.academicYear),
    [siteSettings.active_academic_year, obecNow.academicYear]
  );

  const [selectedYear, setSelectedYear] = useState<string>(
    () => siteSettings.active_academic_year || obecNow.academicYear
  );
  const [activeTab, setActiveTab] = useState<SoarTabKey>('DASHBOARD');
  const [stakeholderFilter, setStakeholderFilter] = useState<'ALL' | SoarStakeholderKey>('ALL');
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  // Editable core fields
  const [editTitle, setEditTitle] = useState('');
  const [editVision, setEditVision] = useState('');
  const [editNotebookUrl, setEditNotebookUrl] = useState('');

  // Add SOAR Item Modal
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [newDim, setNewDim] = useState<SoarDimensionKey>('A');
  const [newStakeholder, setNewStakeholder] = useState<SoarStakeholderKey>('TEACHER');
  const [newSarStd, setNewSarStd] = useState<SarStandardKey>('STD_1');
  const [newAuthor, setNewAuthor] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDetail, setNewDetail] = useState('');
  const [newEvidence, setNewEvidence] = useState('');

  // Add Action Plan / Innovation quick forms
  const [planFormOpen, setPlanFormOpen] = useState(false);
  const [planTitle, setPlanTitle] = useState('');
  const [planResp, setPlanResp] = useState('คณะครู + ผู้ปกครอง + ชุมชน');
  const [planKpi, setPlanKpi] = useState('');
  const [planTarget, setPlanTarget] = useState('ไม่น้อยกว่าร้อยละ 85');
  const [planSar, setPlanSar] = useState<SarStandardKey>('STD_1');

  const [innoFormOpen, setInnoFormOpen] = useState(false);
  const [innoTitle, setInnoTitle] = useState('');
  const [innoCat, setInnoCat] = useState<SoarInnovationProposalDto['category']>('AI');
  const [innoInspired, setInnoInspired] = useState('');
  const [innoImpact, setInnoImpact] = useState('');
  const [innoSar, setInnoSar] = useState<SarStandardKey>('STD_3');

  // QR Modal
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  // NotebookLM & Infographic Studio controls
  const [infogOrientation, setInfogOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [infogTheme, setInfogTheme] = useState<SoarInfographicThemeKey>('vibrant_editorial');
  const [selectedPromptId, setSelectedPromptId] = useState('editorial_colorful_a4');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [infogBusy, setInfogBusy] = useState(false);
  const [uploadingNlmImg, setUploadingNlmImg] = useState(false);
  const infogIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Official A4 Book Report controls
  const [bookOrientation, setBookOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [includeSwotBridge, setIncludeSwotBridge] = useState(true);
  const [includeActionPlans, setIncludeActionPlans] = useState(true);
  const [bookPdfBusy, setBookPdfBusy] = useState(false);
  const [bookDocxBusy, setBookDocxBusy] = useState(false);
  const bookIframeRef = useRef<HTMLIFrameElement | null>(null);

  const [reportTpl, setReportTpl] = useState<ReportTemplateConfig>(() =>
    createDefaultReportTemplateConfig({
      schoolName: siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      teacherName: user?.fullName || 'ครูผู้รับผิดชอบนวัตกรรม',
      teacherPosition: user?.position || 'ครูผู้สอน',
      directorName: siteSettings.director_name_th || 'ผู้อำนวยการสถานศึกษา',
      directorPosition: `ผู้อำนวยการ${siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด'}`,
      coverTitle: 'รายงานการวิเคราะห์ SOAR เชิงบวกและการต่อยอดนวัตกรรม SAR',
      headerText: 'รายงานการวิเคราะห์ SOAR เชิงบวกเพื่อพัฒนาคุณภาพสถานศึกษา (SAR)',
      footerText: `${siteSettings.organization_name_th || 'โรงเรียนบ้านหาดเค็ด'} · KRUPOCK.COM Smart Teacher Platform`,
    })
  );

  const showToast = (msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    window.setTimeout(() => setToast(null), 4500);
  };

  // 1) Load SOAR Analysis & Live School Snapshot
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['soar-analysis', selectedYear],
    queryFn: () =>
      apiRequest<SoarListResponse>(`/soar?academic_year=${encodeURIComponent(selectedYear)}`),
  });

  const activeSoar: SoarAnalysisDto | null = data?.items?.[0] || null;
  const liveSnapshot: SoarLiveSnapshotDto | null = data?.liveSnapshot || null;

  useEffect(() => {
    if (activeSoar) {
      setEditTitle(activeSoar.title_th || '');
      setEditVision(activeSoar.vision_statement || '');
      setEditNotebookUrl(activeSoar.notebooklm_sync_json?.notebook_url || '');
    }
  }, [activeSoar?.id, activeSoar?.updated_at]);

  // 2) Load NotebookLM Source Pack when activeSoar exists
  const { data: nlmPack, refetch: refetchNlmPack } = useQuery({
    queryKey: ['soar-notebooklm-pack', activeSoar?.id, activeSoar?.updated_at],
    queryFn: () =>
      apiRequest<NotebookLmPackResponse>(
        `/soar/${encodeURIComponent(activeSoar!.id)}/notebooklm-pack`
      ),
    enabled: Boolean(activeSoar?.id),
  });

  const publicShareUrl = useMemo(() => {
    if (!activeSoar?.share_token) return '';
    return `${window.location.origin}/share/soar/${encodeURIComponent(activeSoar.share_token)}`;
  }, [activeSoar?.share_token]);

  useEffect(() => {
    if (!publicShareUrl) return;
    void QRCode.toDataURL(publicShareUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((u) => setQrDataUrl(u))
      .catch(() => setQrDataUrl(''));
  }, [publicShareUrl]);

  // Mutations
  const saveSoarMutation = useMutation({
    mutationFn: (patch: Partial<SoarAnalysisDto>) =>
      apiRequest<{ ok: boolean; persistedToSupabase: boolean; item: SoarAnalysisDto }>('/soar', {
        method: 'POST',
        body: JSON.stringify({
          ...(activeSoar || {}),
          ...patch,
          academic_year: selectedYear,
        }),
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      void refetchNlmPack();
      showToast(
        res.persistedToSupabase
          ? 'บันทึกข้อมูล SOAR Analysis ลงฐานข้อมูล Supabase เรียบร้อย 100%'
          : 'บันทึกข้อมูล SOAR Analysis เรียบร้อย'
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'err'),
  });

  const autoSynthMutation = useMutation({
    mutationFn: (useGeminiAi: boolean) =>
      apiRequest<{ ok: boolean; aiEnhanced: boolean; item: SoarAnalysisDto }>(
        '/soar/auto-synthesize',
        {
          method: 'POST',
          body: JSON.stringify({
            id: activeSoar?.id,
            academic_year: selectedYear,
            use_gemini_ai: useGeminiAi,
          }),
        }
      ),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      void refetchNlmPack();
      showToast(
        res.aiEnhanced
          ? 'สังเคราะห์ข้อมูลจริงทั้งระบบ + เสริมพลัง Gemini AI เรียบร้อย!'
          : 'ดึงข้อมูลจริงทั้ง 10 โมดูลของโรงเรียนมาสังเคราะห์ SOAR ใหม่เรียบร้อย!'
      );
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'สังเคราะห์ไม่สำเร็จ', 'err'),
  });

  const addItemMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; item: SoarAnalysisDto }>(
        `/soar/${encodeURIComponent(activeSoar!.id)}/items`,
        {
          method: 'POST',
          body: JSON.stringify({
            dimension: newDim,
            stakeholder: newStakeholder,
            sar_standard: newSarStd,
            author_name: newAuthor.trim() || user?.fullName || SOAR_STAKEHOLDER_META[newStakeholder].label,
            title: newTitle.trim(),
            detail: newDetail.trim() || newTitle.trim(),
            evidence_metric: newEvidence.trim(),
          }),
        }
      ),
    onSuccess: () => {
      setAddItemOpen(false);
      setNewTitle('');
      setNewDetail('');
      setNewEvidence('');
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      void refetchNlmPack();
      showToast('เพิ่มประเด็น SOAR เชิงบวกลงฐานข้อมูล Supabase เรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'เพิ่มประเด็นไม่สำเร็จ', 'err'),
  });

  const voteMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiRequest(`/soar/${encodeURIComponent(activeSoar!.id)}/items/${encodeURIComponent(itemId)}/vote`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: (itemId: string) =>
      apiRequest(`/soar/${encodeURIComponent(activeSoar!.id)}/items/${encodeURIComponent(itemId)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      showToast('ลบประเด็น SOAR เรียบร้อย');
    },
  });

  const promoteInnoMutation = useMutation({
    mutationFn: (proposalId: string) =>
      apiRequest<{ ok: boolean; innovationId: string }>(
        `/soar/${encodeURIComponent(activeSoar!.id)}/promote-innovation/${encodeURIComponent(proposalId)}`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      void qc.invalidateQueries({ queryKey: ['innovations-list'] });
      showToast('ส่งต่อนวัตกรรมเข้า "คลังโครงงาน PDCA & Public Showcase" เรียบร้อย!');
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ส่งต่อไม่สำเร็จ', 'err'),
  });

  const syncDriveMutation = useMutation({
    mutationFn: () =>
      apiRequest<{
        ok: boolean;
        syncedToDrive: boolean;
        driveUrl?: string;
        fileName: string;
        notice?: string;
      }>(`/soar/${encodeURIComponent(activeSoar!.id)}/sync-drive`, { method: 'POST' }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      if (res.syncedToDrive) {
        showToast(`ซิงค์ไฟล์ ${res.fileName} ขึ้น Google Drive (Krupock_NotebookLM_Sources) เรียบร้อย!`);
      } else {
        showToast(res.notice || 'พร้อมใช้งานลิงก์ซิงค์ NotebookLM และดาวน์โหลด .md แล้ว');
      }
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'ซิงค์ Drive ไม่สำเร็จ', 'err'),
  });

  const generateAiInfogMutation = useMutation({
    mutationFn: () => {
      const promptObj = nlmPack?.prompts.find((p) => p.id === selectedPromptId);
      return apiRequest<{ ok: boolean; modelUsed: string }>(
        `/soar/${encodeURIComponent(activeSoar!.id)}/generate-ai-infographic`,
        {
          method: 'POST',
          body: JSON.stringify({
            style_id: selectedPromptId,
            aspect_ratio: promptObj?.aspect_ratio || (infogOrientation === 'landscape' ? '16:9' : '3:4'),
            title: promptObj?.title_th || 'อินโฟกราฟิก SOAR เชิงบวก',
          }),
        }
      );
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ['soar-analysis', selectedYear] });
      showToast(`สร้างภาพ AI Infographic ด้วย ${res.modelUsed} และบันทึกลงแกลเลอรีเรียบร้อย!`);
    },
    onError: (err) => showToast(err instanceof Error ? err.message : 'สร้างภาพ AI ไม่สำเร็จ', 'err'),
  });

  // Derived HTML Documents for Previews & Exports
  const infographicHtml = useMemo(() => {
    if (!activeSoar || !liveSnapshot) return '';
    return buildSoarColorfulThaiInfographicHtml({
      soar: activeSoar,
      snapshot: liveSnapshot,
      orientation: infogOrientation,
      themeKey: infogTheme,
      logoUrl: siteSettings.logo_light_url || undefined,
      qrDataUrl: qrDataUrl || undefined,
      publicShareUrl,
    });
  }, [
    activeSoar,
    liveSnapshot,
    infogOrientation,
    infogTheme,
    siteSettings.logo_light_url,
    qrDataUrl,
    publicShareUrl,
  ]);

  const officialBookHtml = useMemo(() => {
    if (!activeSoar || !liveSnapshot) return '';
    return buildSoarOfficialA4BookHtml({
      soar: activeSoar,
      snapshot: liveSnapshot,
      tpl: reportTpl,
      orientation: bookOrientation,
      logoUrl: siteSettings.logo_light_url || undefined,
      includeSwotBridge,
      includeActionPlans,
      forWord: false,
    });
  }, [
    activeSoar,
    liveSnapshot,
    reportTpl,
    bookOrientation,
    siteSettings.logo_light_url,
    includeSwotBridge,
    includeActionPlans,
  ]);

  const copyText = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast(`คัดลอก${label}เรียบร้อย! พร้อมวางใน NotebookLM`);
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาลากคลุมแล้วคัดลอก', 'err');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!nlmPack) return;
    const blob = new Blob([nlmPack.markdown], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, nlmPack.fileName);
    showToast(`ดาวน์โหลด ${nlmPack.fileName} เรียบร้อย! อัปโหลดเข้า NotebookLM ได้เลย`);
  };

  const handleUploadNotebookLmPng = async (file: File) => {
    if (!activeSoar) return;
    setUploadingNlmImg(true);
    try {
      const uploaded = await uploadImageToGoogleDrive(file, {
        subFolder: 'soar_infographics',
        maxWidth: 1800,
        maxHeight: 1800,
        quality: 0.9,
      });
      const entry = {
        id: `nlm-img-${Date.now().toString(36)}`,
        source: 'NOTEBOOKLM_UPLOAD' as const,
        title: `อินโฟกราฟิกจาก NotebookLM (${file.name})`,
        aspect_ratio: 'A4',
        image_url: uploaded.directUrl,
        created_at: new Date().toISOString(),
      };
      await saveSoarMutation.mutateAsync({
        ai_infographics_json: [entry, ...(activeSoar.ai_infographics_json || [])].slice(0, 10),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'อัปโหลดภาพไม่สำเร็จ', 'err');
    } finally {
      setUploadingNlmImg(false);
    }
  };

  const handleAddActionPlan = () => {
    if (!activeSoar || !planTitle.trim()) return;
    const nextPlan: SoarActionPlanDto = {
      id: `plan-${Date.now().toString(36)}`,
      title: planTitle.trim(),
      linked_aspiration: activeSoar.vision_statement.slice(0, 110),
      sar_standard: planSar,
      responsible_group: planResp.trim() || 'คณะครูและเครือข่ายชุมชน',
      timeline_th: `ปีการศึกษา ${selectedYear}`,
      kpi_metric: planKpi.trim() || 'ร้อยละความสำเร็จตามเป้าหมายโครงการ',
      target_value: planTarget.trim() || '≥ 85%',
      current_value: 'เริ่มดำเนินการ',
      progress_pct: 20,
      status: 'PLANNED',
    };
    saveSoarMutation.mutate({
      action_plans_json: [nextPlan, ...(activeSoar.action_plans_json || [])],
    });
    setPlanFormOpen(false);
    setPlanTitle('');
    setPlanKpi('');
  };

  const handleAddInnovationProposal = () => {
    if (!activeSoar || !innoTitle.trim()) return;
    const nextProp: SoarInnovationProposalDto = {
      id: `inno-prop-${Date.now().toString(36)}`,
      title: innoTitle.trim(),
      category: innoCat,
      inspired_by_soar: innoInspired.trim() || 'ต่อยอดจากผลวิเคราะห์ SOAR เชิงบวกของสถานศึกษา',
      target_students: `นักเรียน ${liveSnapshot?.moduleMetrics.totalStudents || 0} คน`,
      expected_impact: innoImpact.trim() || 'ยกระดับคุณภาพผู้เรียนและผลประเมิน SAR สู่ระดับยอดเยี่ยม',
      sar_standard: innoSar,
      promoted_innovation_id: null,
    };
    saveSoarMutation.mutate({
      innovation_proposals_json: [nextProp, ...(activeSoar.innovation_proposals_json || [])],
    });
    setInnoFormOpen(false);
    setInnoTitle('');
    setInnoInspired('');
    setInnoImpact('');
  };

  if (isLoading || !data || !activeSoar || !liveSnapshot) {
    return (
      <div className="space-y-4">
        <div className="h-44 rounded-3xl bg-gradient-to-r from-indigo-100 to-emerald-100 dark:from-slate-800 dark:to-slate-900 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const m = liveSnapshot.moduleMetrics;
  const allItems = Array.isArray(activeSoar.items_json) ? activeSoar.items_json : [];
  const filteredItems =
    stakeholderFilter === 'ALL'
      ? allItems
      : allItems.filter((i) => i.stakeholder === stakeholderFilter);

  const radarChartData = liveSnapshot.radarAxes.map((a) => ({
    subject: a.label,
    score: a.score,
    fullMark: 100,
  }));

  const stakeholderStats = (
    ['TEACHER', 'PARENT', 'COMMUNITY', 'STUDENT', 'SYSTEM_DATA'] as SoarStakeholderKey[]
  ).map((k) => ({
    key: k,
    ...SOAR_STAKEHOLDER_META[k],
    count: allItems.filter((i) => i.stakeholder === k).length,
  }));

  return (
    <div className="space-y-5 pb-10">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-2xl px-4 py-3 text-xs font-extrabold shadow-2xl border flex items-center gap-2 ${
            toast.kind === 'ok'
              ? 'bg-emerald-600 text-white border-emerald-400'
              : 'bg-rose-600 text-white border-rose-400'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* HERO BANNER */}
      <section className="rounded-[28px] bg-gradient-to-br from-indigo-900 via-violet-800 to-emerald-700 text-white p-5 sm:p-7 shadow-xl relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-14 w-56 h-56 rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-white/20 backdrop-blur text-[11px] font-black inline-flex items-center gap-1.5">
                <Rocket className="w-3.5 h-3.5 text-amber-300" />
                SOAR POSITIVE ANALYSIS · ต่อยอดจาก SWOT สู่ SAR สถานศึกษา
              </span>
              <span className="px-2.5 py-1 rounded-full bg-emerald-400/25 border border-emerald-300/40 text-[11px] font-bold">
                ฐานข้อมูลจริง 100% ({data.storageSource === 'supabase' ? 'Supabase Connected' : 'Synced'})
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight leading-snug">
              แดชบอร์ดวิเคราะห์ SOAR เชิงบวก & ต่อยอดนวัตกรรม SAR
            </h1>
            <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
              ผสานพลังเชิงบวกแบบมีส่วนร่วม 4 ฝ่าย (<strong>ครู · ผู้ปกครอง · ชุมชน · นักเรียน</strong>) วิเคราะห์จุดแข็ง (S) โอกาส (O) ความมุ่งฝัน (A) และผลลัพธ์ (R) จากข้อมูลจริงทั้งระบบของ <strong>{activeSoar.school_name}</strong> พร้อมรายงาน A4 และซิงค์ <strong>NotebookLM</strong> ออกแบบอินโฟกราฟิกภาษาไทย 100%
            </p>

            {/* Controls Bar */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-extrabold cursor-pointer backdrop-blur"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y} className="text-slate-900">
                    ปีการศึกษา {y} (สพฐ.)
                  </option>
                ))}
              </select>

              <button
                type="button"
                data-testid="soar-auto-synthesize-btn"
                disabled={autoSynthMutation.isPending}
                onClick={() => autoSynthMutation.mutate(false)}
                className="px-4 py-2 rounded-full bg-white text-indigo-900 hover:bg-indigo-50 text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${autoSynthMutation.isPending ? 'animate-spin' : ''}`} />
                สังเคราะห์ข้อมูลจริงทั้งระบบใหม่
              </button>

              <button
                type="button"
                disabled={autoSynthMutation.isPending}
                onClick={() => {
                  if (!data.geminiConfigured) {
                    showToast(
                      'กรุณาตั้งค่า GEMINI_API_KEY ในเมนู ตั้งค่าเว็บไซต์ → แท็บ AI & เสียงพากย์ เพื่อเปิดใช้งาน AI เสริมวิสัยทัศน์ (ขณะนี้ใช้ระบบสังเคราะห์ข้อมูลจริงอัตโนมัติได้ทันที!)',
                      'err'
                    );
                    return;
                  }
                  autoSynthMutation.mutate(true);
                }}
                className="px-4 py-2 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                เสริมพลัง AI Gemini
              </button>

              <button
                type="button"
                data-testid="soar-open-qr-btn"
                onClick={() => setQrModalOpen(true)}
                className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                QR ชวน 4 ฝ่ายร่วมวาดฝัน
              </button>
            </div>
          </div>

          {/* Vitality Index Score Card */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 shrink-0 lg:w-72">
            <div className="col-span-2 rounded-2xl bg-white/15 backdrop-blur border border-white/25 p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-white/85">ดัชนีพลังเชิงบวก (Vitality)</div>
                <div className="text-3xl font-black leading-none mt-1">
                  {liveSnapshot.vitalityIndex}
                  <span className="text-sm font-bold opacity-80">/100</span>
                </div>
                <div className="text-[11px] font-extrabold text-amber-200 mt-1">
                  {liveSnapshot.sarReadiness.overallGradeTh}
                </div>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-amber-400/25 border border-amber-300/40 flex items-center justify-center">
                <Award className="w-6 h-6 text-amber-300" />
              </div>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/20 px-3 py-2 text-center">
              <div className="text-[10px] opacity-85">SAR มฐ.1</div>
              <div className="text-base font-black text-emerald-200">{liveSnapshot.sarReadiness.std1Score}%</div>
            </div>
            <div className="rounded-xl bg-white/12 border border-white/20 px-3 py-2 text-center">
              <div className="text-[10px] opacity-85">SAR มฐ.2 / มฐ.3</div>
              <div className="text-base font-black text-sky-200">
                {liveSnapshot.sarReadiness.std2Score}% · {liveSnapshot.sarReadiness.std3Score}%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5 INTERACTIVE TABS */}
      <div className="flex flex-wrap gap-2 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        {(
          [
            { key: 'DASHBOARD', label: 'แดชบอร์ดข้อมูลจริง & เรดาร์', icon: Compass },
            { key: 'BOARD', label: `กระดาน SOAR 4 ฝ่าย (${allItems.length}) & SWOT→SOAR`, icon: Users },
            { key: 'ROADMAP', label: 'แผนพัฒนา & ต่อยอดนวัตกรรม SAR', icon: Target },
            { key: 'NOTEBOOKLM', label: 'NotebookLM Sync & อินโฟกราฟิกไทย 100%', icon: Palette },
            { key: 'REPORT_A4', label: 'รายงานรูปเล่มมาตรฐาน A4 (PDF/Word)', icon: FileText },
          ] as Array<{ key: SoarTabKey; label: string; icon: React.FC<{ className?: string }> }>
        ).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              data-testid={`soar-tab-${t.key.toLowerCase()}`}
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: LIVE MULTI-MODULE ANALYTICS DASHBOARD & 8-AXIS POSITIVE RADAR */}
      {/* =================================================================== */}
      {activeTab === 'DASHBOARD' && (
        <div className="space-y-5">
          {/* Shared Vision & Plan Header Editor */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                วิสัยทัศน์และภาพฝันเชิงบวกร่วมกัน (Shared Positive Vision — ปีการศึกษา {selectedYear})
              </h2>
              <button
                type="button"
                disabled={saveSoarMutation.isPending}
                onClick={() =>
                  saveSoarMutation.mutate({
                    title_th: editTitle,
                    vision_statement: editVision,
                  })
                }
                className="px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saveSoarMutation.isPending ? 'กำลังบันทึก…' : 'บันทึกวิสัยทัศน์ลง Supabase'}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">ชื่อแผนวิเคราะห์ SOAR / SAR</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  วิสัยทัศน์เชิงบวก (ใช้บนหน้าปก A4, อินโฟกราฟิก และซิงค์เข้า NotebookLM)
                </label>
                <textarea
                  rows={2}
                  value={editVision}
                  onChange={(e) => setEditVision(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-emerald-50/50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {/* Radar Chart + 4-Stakeholder Participation Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    แผนภูมิใยแมงมุมพลังเชิงบวก 8 มิติ (วิเคราะห์จากฐานข้อมูลจริงทั้งระบบ)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    เชื่อมโยงข้อมูลสดจาก ปพ.5, วัดแวว สพฐ., ออมเงิน, สุขภาวะ, เยี่ยมบ้าน GIS, โครงการ, ปฏิทิน ว PA, นวัตกรรม และพัสดุ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 text-slate-600 cursor-pointer"
                  title="รีเฟรชข้อมูลจริง"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarChartData}>
                    <PolarGrid stroke="#cbd5e1" />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Radar
                      name="ดัชนีพลังเชิงบวก"
                      dataKey="score"
                      stroke="#4f46e5"
                      strokeWidth={2.5}
                      fill="#6366f1"
                      fillOpacity={0.28}
                    />
                    <Tooltip
                      formatter={(val: number) => [`${val} / 100`, 'คะแนนดัชนี']}
                      contentStyle={{ borderRadius: 12, fontSize: 12, fontWeight: 700 }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              {/* SAR 3-Standard Readiness */}
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  ความพร้อมรายงานประเมินตนเอง (SAR สพฐ. 3 มาตรฐาน)
                </h3>
                {[
                  {
                    lbl: 'มาตรฐานที่ 1 คุณภาพของผู้เรียน',
                    val: liveSnapshot.sarReadiness.std1Score,
                    color: 'bg-emerald-500',
                    desc: 'ปพ.5 · แววความสามารถพิเศษ 9 ด้าน · ออมเงิน · สุขภาวะ',
                  },
                  {
                    lbl: 'มาตรฐานที่ 2 กระบวนการบริหารและการจัดการ',
                    val: liveSnapshot.sarReadiness.std2Score,
                    color: 'bg-sky-500',
                    desc: 'เยี่ยมบ้าน GIS · เครือข่ายชุมชน · โครงการ 8 ส่วน · พัสดุ e-GP',
                  },
                  {
                    lbl: 'มาตรฐานที่ 3 กระบวนการจัดการเรียนการสอนฯ',
                    val: liveSnapshot.sarReadiness.std3Score,
                    color: 'bg-violet-500',
                    desc: 'นวัตกรรม AI/IoT/น้องลิ้นจี่ · ปฏิทิน ว PA · PLC ครู',
                  },
                ].map((bar) => (
                  <div key={bar.lbl} className="space-y-1">
                    <div className="flex justify-between text-xs font-extrabold">
                      <span className="text-slate-800 dark:text-slate-200">{bar.lbl}</span>
                      <span className="text-indigo-700 dark:text-indigo-300">{bar.val}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${bar.val}%` }} />
                    </div>
                    <div className="text-[11px] text-slate-500">{bar.desc}</div>
                  </div>
                ))}
              </div>

              {/* 4-Stakeholder Voice Distribution */}
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-indigo-600" />
                    การมีส่วนร่วม 4 ฝ่าย + ข้อมูลระบบ
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('BOARD')}
                    className="text-[11px] font-extrabold text-indigo-600 hover:underline cursor-pointer"
                  >
                    เปิดกระดาน SOAR →
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {stakeholderStats.map((st) => (
                    <div
                      key={st.key}
                      className="rounded-2xl p-2.5 border border-slate-100"
                      style={{ backgroundColor: st.bg }}
                    >
                      <div className="text-[11px] font-extrabold" style={{ color: st.color }}>
                        {st.shortLabel}
                      </div>
                      <div className="text-lg font-black text-slate-900">{st.count} ประเด็น</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 8 Live School Evidence Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {liveSnapshot.radarAxes.map((ax) => (
              <div
                key={ax.key}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-900 dark:text-white">{ax.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-black">
                    {ax.score}/100
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {ax.metricText}
                </p>
                <div className="text-[10px] font-bold text-emerald-700">
                  เชื่อมโยง: {SAR_STANDARD_LABELS[ax.sarStandard]}
                </div>
              </div>
            ))}
          </div>

          {/* Live Raw Totals Strip */}
          <div className="rounded-2xl bg-slate-900 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="font-bold text-slate-200">
              ข้อมูลจริงในฐานข้อมูล ณ ปัจจุบัน: นักเรียน <strong>{m.totalStudents}</strong> คน · ครู <strong>{m.totalTeachers}</strong> ท่าน · ปพ.5 <strong>{m.pp5DocsCount}</strong> เล่ม · หลักสูตร <strong>{m.curriculumSubjectsCount}</strong> วิชา · พิกัด GIS <strong>{m.homeVisitTotal}</strong> หลัง · เงินออม <strong>{m.savingsCumulativeThb.toLocaleString('th-TH')}</strong> บ. · นวัตกรรม <strong>{m.innovationsCount}</strong> โครงงาน
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('NOTEBOOKLM')}
              className="px-4 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              สร้างอินโฟกราฟิกไทย 100% & ซิงค์ NotebookLM
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: 4-STAKEHOLDER SOAR BOARD + SWOT -> SOAR TRANSFORMATION       */}
      {/* =================================================================== */}
      {activeTab === 'BOARD' && (
        <div className="space-y-5">
          {/* SWOT -> SOAR Positive Reframing Comparison */}
          <section className="rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-indigo-50 dark:from-slate-900 dark:to-slate-900 border border-emerald-200 dark:border-slate-700 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600" />
                  การต่อยอดจาก SWOT แบบเดิม สู่ SOAR เชิงบวก (Appreciative Inquiry — 5-D Cycle)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {activeSoar.swot_bridge_json?.appreciative_theme ||
                    'เปลี่ยนจากการจมอยู่กับจุดอ่อนและอุปสรรค เป็นการปลุกพลังจุดแข็ง โอกาส ความมุ่งฝัน และผลลัพธ์ร่วมกันทั้งโรงเรียน'}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black">
                SWOT (แก้ปัญหา) → SOAR (สร้างอนาคตร่วมกัน)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(activeSoar.swot_bridge_json?.rows || []).map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2"
                >
                  <div className="flex items-start gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-[10px] shrink-0">
                      SWOT ({r.swot_origin_type})
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">{r.swot_statement}</span>
                  </div>
                  <div className="flex items-start gap-2 text-xs bg-emerald-50/80 dark:bg-emerald-950/40 rounded-xl p-2.5 border border-emerald-200/70">
                    <ArrowRight className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span
                        className="px-2 py-0.5 rounded-full text-white font-black text-[10px] mr-1.5"
                        style={{ backgroundColor: SOAR_DIM_META[r.soar_target_dim].accent }}
                      >
                        SOAR · {r.soar_target_dim} ({SOAR_DIM_META[r.soar_target_dim].en})
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {r.positive_reframe}
                      </span>
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold mt-1">
                        ผู้ขับเคลื่อนร่วม: {r.stakeholder_lead}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Filter & Add Card Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStakeholderFilter('ALL')}
                className={`px-3 py-1.5 rounded-full text-xs font-black cursor-pointer transition ${
                  stakeholderFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                ทุกฝ่าย ({allItems.length})
              </button>
              {stakeholderStats.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStakeholderFilter(st.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition border ${
                    stakeholderFilter === st.key
                      ? 'text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                  style={
                    stakeholderFilter === st.key
                      ? { backgroundColor: st.color, borderColor: st.color }
                      : undefined
                  }
                >
                  {st.shortLabel} ({st.count})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                className="px-3.5 py-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                เชิญผู้ปกครอง/ชุมชนสแกน QR
              </button>
              <button
                type="button"
                data-testid="soar-add-item-btn"
                onClick={() => setAddItemOpen(true)}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มประเด็น SOAR เชิงบวก
              </button>
            </div>
          </div>

          {/* 4-Quadrant SOAR Matrix */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['S', 'O', 'A', 'R'] as SoarDimensionKey[]).map((dim) => {
              const meta = SOAR_DIM_META[dim];
              const list = filteredItems
                .filter((i) => i.dimension === dim)
                .sort((a, b) => b.votes - a.votes);
              return (
                <div
                  key={dim}
                  className="rounded-3xl bg-white dark:bg-slate-900 border-2 overflow-hidden shadow-xs flex flex-col"
                  style={{ borderColor: meta.border }}
                >
                  <div
                    className="px-5 py-3.5 text-white flex items-center justify-between"
                    style={{ backgroundColor: meta.accent }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center text-lg font-black">
                        {meta.code}
                      </span>
                      <div>
                        <div className="text-sm font-black">
                          {meta.th} ({meta.en})
                        </div>
                        <div className="text-[11px] opacity-90">{meta.tagline}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNewDim(dim);
                        setAddItemOpen(true);
                      }}
                      className="px-3 py-1 rounded-full bg-white/20 hover:bg-white/30 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> เพิ่ม
                    </button>
                  </div>

                  <div className="p-4 space-y-2.5 flex-1">
                    {list.length === 0 ? (
                      <div className="text-center py-8 text-xs text-slate-400">
                        ยังไม่มีรายการในตัวกรองนี้ — กด “+ เพิ่ม” เพื่อบันทึกมุมมองเชิงบวก
                      </div>
                    ) : (
                      list.map((it) => (
                        <div
                          key={it.id}
                          className="rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700 space-y-1.5 transition hover:shadow-sm"
                          style={{ backgroundColor: meta.softBg }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-xs sm:text-sm font-black text-slate-900 leading-snug">
                              {it.title}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => voteMutation.mutate(it.id)}
                                className="px-2.5 py-1 rounded-full bg-white border border-slate-200 hover:border-indigo-400 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                                style={{ color: meta.accent }}
                                title="ส่งพลังเชิงบวก +1"
                              >
                                <ThumbsUp className="w-3 h-3" /> +{it.votes}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteItemMutation.mutate(it.id)}
                                className="p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-white cursor-pointer"
                                title="ลบรายการ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{it.detail}</p>
                          {it.evidence_metric && (
                            <div className="text-[11px] font-bold text-slate-700 bg-white/80 rounded-lg px-2.5 py-1 inline-block border border-slate-200/70">
                              หลักฐานข้อมูลจริง: {it.evidence_metric}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-extrabold">
                            <span
                              className="px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: SOAR_STAKEHOLDER_META[it.stakeholder].bg,
                                color: SOAR_STAKEHOLDER_META[it.stakeholder].color,
                              }}
                            >
                              {SOAR_STAKEHOLDER_META[it.stakeholder].shortLabel} · {it.author_name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200">
                              {SAR_STANDARD_LABELS[it.sar_standard]}
                            </span>
                            {it.source === 'PUBLIC_PARTICIPANT' && (
                              <span className="px-2 py-0.5 rounded-full bg-pink-100 text-pink-700">
                                จาก QR สาธารณะ
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: ACTION PLANS & NEXT-GEN INNOVATION PIPELINE                  */}
      {/* =================================================================== */}
      {activeTab === 'ROADMAP' && (
        <div className="space-y-6">
          {/* Action Plans */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-indigo-600" />
                  แผนปฏิบัติการพัฒนาเชิงกลยุทธ์และตัวชี้วัดความสำเร็จ (Action Plan & SAR KPIs)
                </h2>
                <p className="text-xs text-slate-500">
                  แปลงความมุ่งฝัน (Aspirations) และผลลัพธ์ (Results) สู่แผนงานที่มีผู้รับผิดชอบและตัวชี้วัดเชื่อมโยง SAR ทั้ง 3 มาตรฐาน
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanFormOpen((v) => !v)}
                className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เพิ่มแผนพัฒนา
              </button>
            </div>

            {planFormOpen && (
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-slate-800 border border-indigo-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="ชื่อโครงการ/แผนปฏิบัติการเชิงบวก *"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                />
                <input
                  value={planResp}
                  onChange={(e) => setPlanResp(e.target.value)}
                  placeholder="ผู้รับผิดชอบ (ครู / ผู้ปกครอง / ชุมชน)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <input
                  value={planKpi}
                  onChange={(e) => setPlanKpi(e.target.value)}
                  placeholder="ตัวชี้วัดความสำเร็จ (KPI)"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={planTarget}
                    onChange={(e) => setPlanTarget(e.target.value)}
                    placeholder="เป้าหมาย เช่น ≥ 85%"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  <select
                    value={planSar}
                    onChange={(e) => setPlanSar(e.target.value as SarStandardKey)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold"
                  >
                    {(Object.keys(SAR_STANDARD_LABELS) as SarStandardKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SAR_STANDARD_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddActionPlan}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black cursor-pointer"
                  >
                    บันทึก
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {(activeSoar.action_plans_json || []).map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-800/40"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">
                        {SAR_STANDARD_LABELS[p.sar_standard]}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{p.timeline_th}</span>
                    </div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">{p.title}</h3>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <strong>ผู้รับผิดชอบ:</strong> {p.responsible_group} · <strong>KPI:</strong> {p.kpi_metric}
                    </div>
                    <div className="text-xs font-bold text-emerald-700">
                      เป้าหมาย: {p.target_value} | ปัจจุบัน: {p.current_value}
                    </div>
                  </div>
                  <div className="w-full md:w-52 shrink-0 space-y-1.5">
                    <div className="flex justify-between text-xs font-black">
                      <span className="text-slate-600">ความก้าวหน้า</span>
                      <span className="text-indigo-700">{p.progress_pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={p.progress_pct}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        const nextPlans = (activeSoar.action_plans_json || []).map((x) =>
                          x.id === p.id
                            ? {
                                ...x,
                                progress_pct: pct,
                                status: (pct >= 100 ? 'ACHIEVED' : pct > 0 ? 'IN_PROGRESS' : 'PLANNED') as SoarActionPlanDto['status'],
                              }
                            : x
                        );
                        saveSoarMutation.mutate({ action_plans_json: nextPlans });
                      }}
                      className="w-full accent-indigo-600 cursor-pointer"
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Next-Gen Innovation Proposals Pipeline */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-500" />
                  แผนต่อยอดนวัตกรรมสถานศึกษาจากผล SOAR (Next-Gen Innovation Pipeline)
                </h2>
                <p className="text-xs text-slate-500">
                  กด “ส่งต่อเข้าคลังนวัตกรรม PDCA” เพื่อยกระดับข้อเสนอจาก SOAR เป็นโครงงานนวัตกรรมจริงของโรงเรียนได้ใน 1 คลิก!
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInnoFormOpen((v) => !v)}
                className="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เสนอนวัตกรรมใหม่
              </button>
            </div>

            {innoFormOpen && (
              <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  value={innoTitle}
                  onChange={(e) => setInnoTitle(e.target.value)}
                  placeholder="ชื่อนวัตกรรมที่ต้องการต่อยอด *"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                />
                <div className="flex gap-2">
                  <select
                    value={innoCat}
                    onChange={(e) => setInnoCat(e.target.value as SoarInnovationProposalDto['category'])}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="AI">AI / ดิจิทัล</option>
                    <option value="STEM">STEM / Coding</option>
                    <option value="TEACHING_MEDIA">สื่อนวัตกรรมการสอน</option>
                    <option value="LOCAL_WISDOM">ภูมิปัญญาท้องถิ่น</option>
                    <option value="NONG_LYCHEE">น้องลิ้นจี่ AI</option>
                  </select>
                  <select
                    value={innoSar}
                    onChange={(e) => setInnoSar(e.target.value as SarStandardKey)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold"
                  >
                    {(Object.keys(SAR_STANDARD_LABELS) as SarStandardKey[]).map((k) => (
                      <option key={k} value={k}>
                        {SAR_STANDARD_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  value={innoInspired}
                  onChange={(e) => setInnoInspired(e.target.value)}
                  placeholder="ต่อยอดจากจุดแข็ง/โอกาสใดใน SOAR"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={innoImpact}
                    onChange={(e) => setInnoImpact(e.target.value)}
                    placeholder="ผลลัพธ์เชิงบวกที่คาดว่าจะเกิดกับนักเรียนและ SAR"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddInnovationProposal}
                    className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-black cursor-pointer"
                  >
                    เพิ่ม
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(activeSoar.innovation_proposals_json || []).map((prop) => (
                <div
                  key={prop.id}
                  className="rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-4 flex flex-col justify-between gap-3 bg-gradient-to-b from-white to-slate-50/70 dark:from-slate-900 dark:to-slate-800/50"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-black">
                        {prop.category}
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700">
                        {SAR_STANDARD_LABELS[prop.sar_standard]}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {prop.title}
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong>ฐานต่อยอด SOAR:</strong> {prop.inspired_by_soar}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong>ผลลัพธ์ที่คาดหวัง:</strong> {prop.expected_impact}
                    </p>
                  </div>

                  {prop.promoted_innovation_id ? (
                    <button
                      type="button"
                      onClick={() => onNavigate?.('/innovation/projects')}
                      className="w-full py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      ส่งเข้าคลังนวัตกรรมแล้ว · เปิดดู
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={promoteInnoMutation.isPending}
                      onClick={() => promoteInnoMutation.mutate(prop.id)}
                      className="w-full py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      ส่งต่อเข้าคลังนวัตกรรม PDCA
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: NOTEBOOKLM SYNC HUB & 100% THAI COLORFUL A4 INFOGRAPHIC      */}
      {/* =================================================================== */}
      {activeTab === 'NOTEBOOKLM' && (
        <div className="space-y-5">
          {/* Top Row: NotebookLM Sync Bridge + Built-in Gemini Nano Banana */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* NotebookLM Live Sync Panel */}
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-200 dark:border-indigo-900 p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 via-sky-500 to-emerald-500 text-white flex items-center justify-center shadow">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                      ศูนย์ซิงค์ข้อมูลเข้า Google NotebookLM (Live Sync Hub)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      ซิงค์ข้อมูล SOAR + ฐานข้อมูลจริงทั้งระบบเข้าสู่ NotebookLM แบบอัตโนมัติ พร้อมคำสั่งสร้างอินโฟกราฟิกภาษาไทยไม่เพี้ยน 100%
                    </p>
                  </div>
                </div>
                <a
                  href={editNotebookUrl || 'https://notebooklm.google.com'}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                >
                  เปิด NotebookLM <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* 1) Live Website Source URL */}
              <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 p-3.5 space-y-2">
                <div className="text-xs font-black text-indigo-950 dark:text-indigo-200">
                  วิธีที่ 1 (แนะนำที่สุด): ซิงค์อัตโนมัติผ่านลิงก์ Website Source URL ของระบบ
                </div>
                <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
                  คัดลอกลิงก์ด้านล่างไปวางใน NotebookLM → <strong>Add Sources → Website</strong> ข้อมูลจากแดชบอร์ด SOAR และตัวเลขจริงทุกโมดูลจะซิงค์เป็นภาษาไทย UTF-8 ทันที!
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    readOnly
                    value={nlmPack?.liveSourceUrl || ''}
                    className="flex-1 min-w-[220px] rounded-xl border border-indigo-200 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                  />
                  <button
                    type="button"
                    data-testid="copy-notebooklm-url-btn"
                    onClick={() =>
                      nlmPack?.liveSourceUrl &&
                      void copyText(nlmPack.liveSourceUrl, 'nlm-url', 'ลิงก์ซิงค์ NotebookLM')
                    }
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'nlm-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    คัดลอกลิงก์ซิงค์
                  </button>
                  {nlmPack?.liveSourceUrl && (
                    <a
                      href={nlmPack.liveSourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      ดูหน้าซิงค์ <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* 2) Sync to Google Drive / Download Markdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => syncDriveMutation.mutate()}
                  disabled={syncDriveMutation.isPending}
                  className="rounded-2xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 p-3 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                    <CloudUpload className="w-4 h-4 text-emerald-600" />
                    {syncDriveMutation.isPending
                      ? 'กำลังซิงค์ขึ้น Google Drive…'
                      : 'วิธีที่ 2: ซิงค์ไฟล์ขึ้น Google Drive'}
                  </div>
                  <div className="text-[11px] text-emerald-800/80 mt-0.5">
                    ส่งไฟล์เข้าโฟลเดอร์ Krupock_NotebookLM_Sources เพื่อเลือกผ่าน Add Source → Google Drive
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="rounded-2xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 p-3 text-left transition cursor-pointer"
                >
                  <div className="text-xs font-black text-sky-900 flex items-center gap-1.5">
                    <FileDown className="w-4 h-4 text-sky-600" />
                    วิธีที่ 3: ดาวน์โหลด Source Pack (.md)
                  </div>
                  <div className="text-[11px] text-sky-800/80 mt-0.5">
                    ไฟล์ Markdown ภาษาไทยครบทุกมิติ ลากวางใน NotebookLM หรือคัดลอกข้อความได้ทันที
                  </div>
                </button>
              </div>

              {/* Save Teacher's NotebookLM URL */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  value={editNotebookUrl}
                  onChange={(e) => setEditNotebookUrl(e.target.value)}
                  placeholder="วางลิงก์สมุด NotebookLM ของโรงเรียน (https://notebooklm.google.com/notebook/...)"
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    saveSoarMutation.mutate({
                      notebooklm_sync_json: {
                        ...(activeSoar.notebooklm_sync_json || {}),
                        notebook_url: editNotebookUrl.trim(),
                      },
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> ผูกลิงก์ NotebookLM
                </button>
              </div>
            </div>

            {/* Thai Infographic Prompts + Built-in Gemini Nano Banana AI Studio */}
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Wand2 className="w-4 h-4 text-violet-600" />
                  ชุดคำสั่งสร้างอินโฟกราฟิกภาษาไทย 100%
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-black">
                  NotebookLM + Nano Banana
                </span>
              </div>

              <div className="space-y-1.5">
                {(nlmPack?.prompts || []).map((p) => {
                  const selected = selectedPromptId === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPromptId(p.id)}
                      className={`rounded-xl p-2.5 border transition cursor-pointer ${
                        selected
                          ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/30'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {p.title_th}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void copyText(p.prompt, p.id, 'คำสั่ง Prompt อินโฟกราฟิก');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedId === p.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          คัดลอก Prompt
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-gradient-to-r from-violet-50 to-pink-50 dark:from-slate-800 dark:to-slate-800 border border-violet-200 p-3 space-y-2">
                <div className="text-xs font-black text-violet-950 dark:text-violet-200">
                  สร้างภาพ AI Infographic ในระบบทันที (Gemini Nano Banana) หรือแนบภาพจาก NotebookLM
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={generateAiInfogMutation.isPending}
                    onClick={() => generateAiInfogMutation.mutate()}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {generateAiInfogMutation.isPending
                      ? 'AI กำลังวาดอินโฟกราฟิก…'
                      : 'สร้างภาพด้วย Gemini Nano Banana'}
                  </button>

                  <label className="px-3.5 py-2 rounded-xl bg-white border border-violet-300 text-violet-800 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-violet-50">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingNlmImg ? 'กำลังอัปโหลด…' : 'แนบภาพจาก NotebookLM'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadNotebookLmPng(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Saved AI / NotebookLM Infographic Gallery */}
          {(activeSoar.ai_infographics_json || []).length > 0 && (
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-pink-600" />
                คลังภาพอินโฟกราฟิกที่สร้างจาก AI / NotebookLM ({activeSoar.ai_infographics_json!.length} ภาพ)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeSoar.ai_infographics_json!.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50 flex flex-col"
                  >
                    <img
                      src={img.image_url}
                      alt={img.title}
                      className="w-full h-56 object-contain bg-white"
                    />
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 truncate">{img.title}</div>
                        <div className="text-[10px] text-slate-500">{img.source}</div>
                      </div>
                      <a
                        href={img.image_url}
                        download={`${img.id}.png`}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold shrink-0"
                      >
                        ดาวน์โหลด
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* LIVE 100% THAI COLORFUL A4 INFOGRAPHIC STUDIO (GUARANTEED 0% GARBLED THAI!) */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-200 dark:border-emerald-900 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-emerald-600" />
                  สตูดิโออินโฟกราฟิก SOAR ภาษาไทยถูกต้อง 100% (พอดี 1 หน้ากระดาษ A4 อัตโนมัติ)
                </h2>
                <p className="text-xs text-slate-500">
                  เรนเดอร์ด้วยฟอนต์ TH Sarabun New แท้ + กราฟิก SVG ความละเอียดสูง สระ-วรรณยุกต์ไม่เพี้ยนแม้แต่ตัวเดียว พร้อม QR Code ชวน 4 ฝ่ายร่วมวาดฝัน
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Orientation Toggle */}
                <div className="inline-flex rounded-full bg-slate-100 dark:bg-slate-800 p-1 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setInfogOrientation('portrait')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      infogOrientation === 'portrait'
                        ? 'bg-white dark:bg-slate-700 text-indigo-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    A4 แนวตั้ง
                  </button>
                  <button
                    type="button"
                    onClick={() => setInfogOrientation('landscape')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      infogOrientation === 'landscape'
                        ? 'bg-white dark:bg-slate-700 text-indigo-700 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    A4 แนวนอน
                  </button>
                </div>

                {/* Download 1-Page A4 PDF */}
                <button
                  type="button"
                  data-testid="soar-download-infographic-pdf-btn"
                  disabled={infogBusy}
                  onClick={async () => {
                    if (!infogIframeRef.current) return;
                    setInfogBusy(true);
                    try {
                      const res = await generateA4PdfFromIframe(
                        infogIframeRef.current,
                        `SOAR_Infographic_A4_${infogOrientation}_${selectedYear}.pdf`
                      );
                      triggerBlobDownload(res.blob, res.file.name);
                      showToast(
                        `ดาวน์โหลดอินโฟกราฟิก SOAR A4 (${res.pageCount} หน้าพอดีเป๊ะ ภาษาไทย 100%) เรียบร้อย!`
                      );
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้าง PDF ไม่สำเร็จ', 'err');
                    } finally {
                      setInfogBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {infogBusy ? 'กำลังสร้าง PDF A4…' : 'ดาวน์โหลดอินโฟกราฟิก PDF (1 หน้า A4)'}
                </button>

                {/* Download Crisp PNG */}
                <button
                  type="button"
                  disabled={infogBusy}
                  onClick={async () => {
                    if (!infogIframeRef.current) return;
                    setInfogBusy(true);
                    try {
                      const png = await exportInfographicPngFromIframe(
                        infogIframeRef.current,
                        '.a4-page',
                        2
                      );
                      triggerBlobDownload(
                        png.blob,
                        `SOAR_Infographic_${infogOrientation}_${selectedYear}.png`
                      );
                      showToast('ดาวน์โหลดภาพอินโฟกราฟิก PNG ความละเอียดสูงเรียบร้อย!');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'ส่งออก PNG ไม่สำเร็จ', 'err');
                    } finally {
                      setInfogBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  บันทึกภาพ PNG
                </button>

                <button
                  type="button"
                  onClick={() => infogIframeRef.current?.contentWindow?.print()}
                  className="px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์
                </button>
              </div>
            </div>

            {/* 4 Color Palette Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-600">โทนสีสันอินโฟกราฟิก:</span>
              {THEME_OPTIONS.map((th) => (
                <button
                  key={th.key}
                  type="button"
                  onClick={() => setInfogTheme(th.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-2 border cursor-pointer transition ${
                    infogTheme === th.key
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full inline-block" style={{ background: th.swatch }} />
                  {th.label}
                </button>
              ))}
            </div>

            {/* Live Infographic A4 Preview Iframe */}
            <div className="rounded-2xl border border-slate-200 bg-slate-200/70 p-3 overflow-x-auto">
              <iframe
                ref={infogIframeRef}
                title="SOAR Colorful Thai Infographic Preview"
                srcDoc={infographicHtml}
                className="mx-auto bg-white rounded-xl shadow-lg border-0"
                style={{
                  width: infogOrientation === 'landscape' ? '1145px' : '820px',
                  height: infogOrientation === 'landscape' ? '825px' : '1150px',
                  display: 'block',
                }}
              />
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: OFFICIAL GOVERNMENT A4 BOOK REPORT STUDIO (PDF & WORD 365)   */}
      {/* =================================================================== */}
      {activeTab === 'REPORT_A4' && (
        <div className="space-y-5">
          <ReportTemplateSettingsPanel
            storageKey="krupock_soar_report_tpl"
            value={reportTpl}
            onChange={setReportTpl}
          />

          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-indigo-600" />
                  รูปเล่มรายงานวิเคราะห์ SOAR เชิงบวก & แผนพัฒนา SAR (ขนาด A4 มาตรฐานราชการ TH Sarabun New)
                </h2>
                <p className="text-xs text-slate-500">
                  ครอบคลุมหน้าปกมาตรฐาน ปพ.5/สพฐ., ข้อมูลจริงทั้งระบบ + เรดาร์ 8 มิติ, เปรียบเทียบ SWOT→SOAR, ตาราง SOAR 4 ฝ่าย, แผนพัฒนา KPIs และลายเซ็นรับรอง
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full bg-slate-100 p-1 text-xs font-extrabold">
                  <button
                    type="button"
                    onClick={() => setBookOrientation('portrait')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      bookOrientation === 'portrait' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    A4 แนวตั้ง
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookOrientation('landscape')}
                    className={`px-3 py-1 rounded-full cursor-pointer ${
                      bookOrientation === 'landscape' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    A4 แนวนอน
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSwotBridge}
                    onChange={(e) => setIncludeSwotBridge(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  แนบตาราง SWOT→SOAR
                </label>

                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeActionPlans}
                    onChange={(e) => setIncludeActionPlans(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  แนบแผนพัฒนา KPI
                </label>

                <button
                  type="button"
                  data-testid="soar-download-book-pdf-btn"
                  disabled={bookPdfBusy}
                  onClick={async () => {
                    if (!bookIframeRef.current) return;
                    setBookPdfBusy(true);
                    try {
                      const res = await generateA4PdfFromIframe(
                        bookIframeRef.current,
                        `รายงานรูปเล่ม_SOAR_SAR_ปีการศึกษา_${selectedYear}.pdf`
                      );
                      triggerBlobDownload(res.blob, res.file.name);
                      showToast(`ดาวน์โหลดรูปเล่มรายงาน SOAR A4 (${res.pageCount} หน้า TH Sarabun New) เรียบร้อย!`);
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้าง PDF ไม่สำเร็จ', 'err');
                    } finally {
                      setBookPdfBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-slate-950 hover:bg-slate-800 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {bookPdfBusy ? 'กำลังสร้าง PDF รูปเล่ม…' : 'ดาวน์โหลด PDF มาตรฐาน A4'}
                </button>

                <button
                  type="button"
                  disabled={bookDocxBusy}
                  onClick={async () => {
                    setBookDocxBusy(true);
                    try {
                      const wordHtml = buildSoarOfficialA4BookHtml({
                        soar: activeSoar,
                        snapshot: liveSnapshot,
                        tpl: reportTpl,
                        orientation: bookOrientation,
                        logoUrl: siteSettings.logo_light_url || undefined,
                        includeSwotBridge,
                        includeActionPlans,
                        forWord: true,
                      });
                      await downloadGenuineDocxFromHtml(
                        wordHtml,
                        `รายงานรูปเล่ม_SOAR_SAR_ปีการศึกษา_${selectedYear}.docx`,
                        bookOrientation
                      );
                      showToast('ดาวน์โหลดไฟล์ Word (.docx) สำหรับ Office 365 เรียบร้อย!');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : 'สร้างไฟล์ Word ไม่สำเร็จ', 'err');
                    } finally {
                      setBookDocxBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  {bookDocxBusy ? 'กำลังสร้าง .docx…' : 'ดาวน์โหลด Word 365 (.docx)'}
                </button>

                <button
                  type="button"
                  onClick={() => bookIframeRef.current?.contentWindow?.print()}
                  className="px-3.5 py-2 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-200/70 p-3 overflow-x-auto">
              <iframe
                ref={bookIframeRef}
                title="SOAR Official A4 Book Preview"
                srcDoc={officialBookHtml}
                className="mx-auto bg-white rounded-xl shadow-lg border-0"
                style={{
                  width: bookOrientation === 'landscape' ? '1145px' : '820px',
                  height: '920px',
                  display: 'block',
                }}
              />
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: ADD NEW SOAR CARD                                          */}
      {/* =================================================================== */}
      {addItemOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                เพิ่มประเด็น SOAR เชิงบวกแบบมีส่วนร่วม
              </h3>
              <button
                type="button"
                onClick={() => setAddItemOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(['S', 'O', 'A', 'R'] as SoarDimensionKey[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setNewDim(d)}
                  className={`py-2 rounded-xl text-xs font-black border cursor-pointer ${
                    newDim === d ? 'text-white' : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                  style={
                    newDim === d
                      ? { backgroundColor: SOAR_DIM_META[d].accent, borderColor: SOAR_DIM_META[d].accent }
                      : undefined
                  }
                >
                  {d}: {SOAR_DIM_META[d].en}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                  มุมมองผู้มีส่วนร่วม (4 ฝ่าย)
                </label>
                <select
                  value={newStakeholder}
                  onChange={(e) => setNewStakeholder(e.target.value as SoarStakeholderKey)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  <option value="TEACHER">ครูและบุคลากร</option>
                  <option value="PARENT">ผู้ปกครอง</option>
                  <option value="COMMUNITY">ชุมชน / คณะกรรมการสถานศึกษา</option>
                  <option value="STUDENT">นักเรียน</option>
                  <option value="SYSTEM_DATA">ข้อมูลจริงจากระบบ</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 mb-1">
                  เชื่อมโยงมาตรฐาน SAR สพฐ.
                </label>
                <select
                  value={newSarStd}
                  onChange={(e) => setNewSarStd(e.target.value as SarStandardKey)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                >
                  {(Object.keys(SAR_STANDARD_LABELS) as SarStandardKey[]).map((k) => (
                    <option key={k} value={k}>
                      {SAR_STANDARD_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              <input
                data-testid="soar-new-title-input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="หัวข้อประเด็นจุดแข็ง / โอกาส / ความมุ่งฝัน / ผลลัพธ์ *"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold"
              />
              <textarea
                rows={3}
                value={newDetail}
                onChange={(e) => setNewDetail(e.target.value)}
                placeholder="รายละเอียดหรือพลังเชิงบวกที่ต้องการขับเคลื่อนร่วมกัน..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="ชื่อผู้เสนอ (เว้นว่างใช้ชื่อผู้ใช้)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={newEvidence}
                  onChange={(e) => setNewEvidence(e.target.value)}
                  placeholder="หลักฐาน/ตัวเลขจริง (ถ้ามี)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAddItemOpen(false)}
                className="px-4 py-2 rounded-full bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                data-testid="soar-submit-item-btn"
                disabled={!newTitle.trim() || addItemMutation.isPending}
                onClick={() => addItemMutation.mutate()}
                className="px-5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {addItemMutation.isPending ? 'กำลังบันทึก…' : 'บันทึกลงฐานข้อมูล'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: PUBLIC PARTICIPATORY QR CODE FOR 4 STAKEHOLDERS            */}
      {/* =================================================================== */}
      {qrModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-emerald-600" />
                QR Code ชวน 4 ฝ่ายร่วมวาดฝัน SOAR
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              ครู ผู้ปกครอง คณะกรรมการสถานศึกษา ชุมชน และนักเรียน สามารถสแกนผ่านมือถือโดยไม่ต้องล็อกอิน เพื่อร่วมส่งจุดแข็ง-ภาพฝัน (Aspiration) เข้าสู่ฐานข้อมูลโรงเรียนทันที!
            </p>
            {qrDataUrl && (
              <div className="p-3 bg-white border-2 border-emerald-200 rounded-2xl inline-block shadow-sm">
                <img src={qrDataUrl} alt="QR SOAR" className="w-52 h-52 mx-auto" />
              </div>
            )}
            <div className="text-[11px] font-mono bg-slate-100 dark:bg-slate-800 rounded-xl px-3 py-2 break-all text-slate-700 dark:text-slate-200">
              {publicShareUrl}
            </div>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(publicShareUrl, 'pub-qr', 'ลิงก์กระดานวาดฝันสาธารณะ')}
                className="px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> คัดลอกลิงก์
              </button>
              <a
                href={publicShareUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-black inline-flex items-center gap-1.5"
              >
                เปิดหน้าสาธารณะ <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
