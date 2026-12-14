import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type CmsContentType,
  getObecAcademicYearOptions,
  resolveObecAcademicInfoFromDate,
} from '@obec/shared';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layout,
  Loader2,
  Megaphone,
  Newspaper,
  Palette,
  Pin,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import {
  apiRequest,
  CmsPublicContentDto,
  SiteSettingsDto,
} from '../../lib/apiClient';
import { SiteFooter } from '../../components/SiteFooter';
import { AiVoiceSettingsPanel } from '../../components/admin/AiVoiceSettingsPanel';
import {
  uploadImageToGoogleDrive,
  type GoogleDriveImageSubFolder,
} from '../../services/googleDriveUpload';

type CmsTab = 'SITE' | 'THEME_HEADER' | 'FOOTER' | 'SEO' | 'CONTENTS' | 'AI_VOICE';

const THEME_PRESETS = [
  {
    name: 'KRUPOCK Vivid (ค่าเริ่มต้น)',
    primaryColor: '#4F46E5',
    accentColor: '#FF5200',
  },
  {
    name: 'สพฐ. แดงเลือดหมู-ทอง (OBEC)',
    primaryColor: '#991B1B',
    accentColor: '#D97706',
  },
  {
    name: 'ม่วงนวัตกรรม-ส้มสดใส',
    primaryColor: '#7C3AED',
    accentColor: '#F59E0B',
  },
  {
    name: 'เขียวมรกต-ทองคำ',
    primaryColor: '#059669',
    accentColor: '#D97706',
  },
];

const CONTENT_TYPE_META: Record<
  CmsContentType,
  { label: string; badgeClass: string; icon: React.ReactNode }
> = {
  HERO_SLIDE: {
    label: 'สไลด์หน้าแรก (HERO_SLIDE)',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200',
    icon: <ImageIcon className="w-3.5 h-3.5" />,
  },
  NEWS: {
    label: 'ข่าวประชาสัมพันธ์ (NEWS)',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200',
    icon: <Newspaper className="w-3.5 h-3.5" />,
  },
  ANNOUNCEMENT: {
    label: 'ประกาศสำคัญ (ANNOUNCEMENT)',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200',
    icon: <Megaphone className="w-3.5 h-3.5" />,
  },
  QUICK_LINK: {
    label: 'ลิงก์ด่วน (QUICK_LINK)',
    badgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200',
    icon: <ExternalLink className="w-3.5 h-3.5" />,
  },
};

async function uploadCmsImageViaDrive(
  file: File,
  subFolder: GoogleDriveImageSubFolder
): Promise<string> {
  const res = await uploadImageToGoogleDrive(file, {
    subFolder,
    maxWidth: 1200,
    maxHeight: 1200,
    quality: 0.8,
  });
  return res.directUrl;
}

interface ContentFormState {
  id: string;
  content_type: CmsContentType;
  title_th: string;
  summary_th: string;
  body_html: string;
  cover_image_url: string;
  action_url: string;
  sort_order: number;
  is_pinned: boolean;
  is_published: boolean;
}

const EMPTY_CONTENT_FORM: ContentFormState = {
  id: '',
  content_type: 'NEWS',
  title_th: '',
  summary_th: '',
  body_html: '',
  cover_image_url: '',
  action_url: '',
  sort_order: 1,
  is_pinned: false,
  is_published: true,
};

export const CmsSettingsPage: React.FC<{
  onNavigate?: (route: string) => void;
  initialTab?: CmsTab;
}> = ({ onNavigate, initialTab }) => {
  const qc = useQueryClient();
  const { siteSettings, refreshSiteSettings } = useSiteSettings();

  const [activeTab, setActiveTab] = useState<CmsTab>(initialTab || 'SITE');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [draft, setDraft] = useState<SiteSettingsDto>(siteSettings);
  const [keywordInput, setKeywordInput] = useState('');
  const [saveToast, setSaveToast] = useState('');

  // Public contents state
  const [contentFilter, setContentFilter] = useState<'ALL' | CmsContentType>('ALL');
  const [contentModalOpen, setContentModalOpen] = useState(false);
  const [contentForm, setContentForm] = useState<ContentFormState>(EMPTY_CONTENT_FORM);

  const settingsQuery = useQuery({
    queryKey: ['cms-admin-settings'],
    queryFn: () => apiRequest<{ ok: boolean; siteSettings: SiteSettingsDto }>('/cms/settings'),
  });

  const contentsQuery = useQuery({
    queryKey: ['cms-admin-contents'],
    queryFn: () => apiRequest<{ ok: boolean; items: CmsPublicContentDto[] }>('/cms/contents'),
  });

  useEffect(() => {
    if (settingsQuery.data?.siteSettings) {
      setDraft(settingsQuery.data.siteSettings);
    }
  }, [settingsQuery.data]);

  useEffect(() => {
    if (!contentModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContentModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contentModalOpen]);

  const showSuccessToast = (msg: string) => {
    setSaveToast(msg);
    window.setTimeout(() => setSaveToast(''), 3500);
  };

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ ok: boolean; siteSettings: SiteSettingsDto }>('/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          site_name_th: draft.site_name_th,
          site_name_en: draft.site_name_en,
          tagline_th: draft.tagline_th,
          organization_name_th: draft.organization_name_th,
          director_name_th: draft.director_name_th,
          show_room_number: Boolean(draft.show_room_number ?? false),
          logo_light_url: draft.logo_light_url,
          logo_dark_url: draft.logo_dark_url,
          favicon_url: draft.favicon_url,
          og_image_url: draft.og_image_url,
          theme_config: draft.theme_config,
          header_config: draft.header_config,
          footer_config: draft.footer_config,
          seo_config: draft.seo_config,
          welcome_popup: draft.welcome_popup,
        }),
      }),
    onSuccess: async (res) => {
      if (res.siteSettings) setDraft(res.siteSettings);
      await qc.invalidateQueries({ queryKey: ['cms-admin-settings'] });
      await qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      await refreshSiteSettings();
      showSuccessToast('บันทึกการตั้งค่าเว็บไซต์ CMS & แบรนด์สำเร็จแล้ว!');
    },
  });

  const saveContentMutation = useMutation({
    mutationFn: () => {
      const payload = {
        content_type: contentForm.content_type,
        title_th: contentForm.title_th,
        summary_th: contentForm.summary_th,
        body_html: contentForm.body_html,
        cover_image_url: contentForm.cover_image_url,
        action_url: contentForm.action_url,
        sort_order: Number(contentForm.sort_order) || 0,
        is_pinned: contentForm.is_pinned,
        is_published: contentForm.is_published,
      };
      if (contentForm.id) {
        return apiRequest(`/cms/contents/${contentForm.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiRequest('/cms/contents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      setContentModalOpen(false);
      setContentForm(EMPTY_CONTENT_FORM);
      await qc.invalidateQueries({ queryKey: ['cms-admin-contents'] });
      await refreshSiteSettings();
      showSuccessToast('บันทึกเนื้อหาหน้าบ้าน (CMS Public Content) เรียบร้อย!');
    },
  });

  const toggleContentMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Pick<CmsPublicContentDto, 'is_pinned' | 'is_published'>>;
    }) =>
      apiRequest(`/cms/contents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['cms-admin-contents'] });
      await refreshSiteSettings();
    },
  });

  const deleteContentMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/cms/contents/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['cms-admin-contents'] });
      await refreshSiteSettings();
      showSuccessToast('ลบรายการเนื้อหาหน้าบ้านเรียบร้อยแล้ว');
    },
  });

  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const handleAssetUpload = async (
    field: 'logo_light_url' | 'logo_dark_url' | 'favicon_url' | 'og_image_url',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const directUrl = await uploadCmsImageViaDrive(file, 'branding');
      setDraft((prev) => ({ ...prev, [field]: directUrl }));
      showSuccessToast('อัปโหลดรูปภาพไปยัง Google Drive เรียบร้อยแล้ว (กดบันทึกการตั้งค่าเพื่อใช้งาน)');
    } catch (err) {
      showSuccessToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleWelcomePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField('welcome_popup_photo');
    try {
      const directUrl = await uploadCmsImageViaDrive(file, 'welcome_popup');
      setDraft((prev) => ({
        ...prev,
        welcome_popup: {
          enabled: true,
          badgeText: 'KRUPOCK.COM · SMART SCHOOL PLATFORM',
          titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
          subtitleTh: 'แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)',
          descriptionTh: '',
          creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
          creatorPositionTh: 'ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1',
          primaryCtaLabel: 'เข้าสู่เว็บไซต์',
          secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
          ...(prev.welcome_popup || {}),
          creatorPhotoUrl: directUrl,
        },
      }));
      showSuccessToast('อัปโหลดรูปภาพหน้า Welcome Popup ไปยัง Google Drive เรียบร้อยแล้ว!');
    } catch (err) {
      showSuccessToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const allContents = contentsQuery.data?.items || [];
  const filteredContents =
    contentFilter === 'ALL'
      ? allContents
      : allContents.filter((c) => c.content_type === contentFilter);

  const tabs: Array<{ id: CmsTab; label: string; badge: string; icon: React.ReactNode }> = [
    { id: 'SITE', label: 'ข้อมูลเว็บ & โลโก้', badge: 'Branding', icon: <Globe className="w-4 h-4" /> },
    { id: 'THEME_HEADER', label: 'ธีม & หัวเว็บ Header', badge: 'Theme', icon: <Palette className="w-4 h-4" /> },
    { id: 'FOOTER', label: 'ท้ายเว็บ & ผู้พัฒนา', badge: 'Footer', icon: <Layout className="w-4 h-4" /> },
    { id: 'SEO', label: 'SEO Metadata', badge: 'Google', icon: <Search className="w-4 h-4" /> },
    {
      id: 'CONTENTS',
      label: 'เนื้อหาหน้าบ้าน CMS',
      badge: `${allContents.length} รายการ`,
      icon: <Newspaper className="w-4 h-4" />,
    },
    {
      id: 'AI_VOICE',
      label: 'API Key & เสียงพากย์ AI',
      badge: 'วัดแวว + ลิ้นจี่',
      icon: <KeyRound className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Celebratory Save Toast */}
      {saveToast && (
        <div className="fixed bottom-20 md:bottom-6 right-5 z-50 px-4 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold shadow-xl flex items-center gap-2 animate-popup-spring">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Swiggy-Inspired Hero Header with Interlocking Folder Tabs */}
      <div className="rounded-[28px] bg-gradient-to-br from-indigo-700 via-violet-700 to-[#FF5200] text-white p-5 pb-3 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Section 8 · CMS Site Settings, Branding, Header, Footer & Public Portal
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              ตั้งค่าเว็บไซต์ CMS แบรนด์ หัวเว็บ–ท้ายเว็บ และเนื้อหาหน้าบ้าน
            </h1>
            <p className="text-xs text-white/85">
              จัดการข้อมูลโรงเรียน โลโก้ สีธีม ประกาศหน้าบ้าน เครดิตผู้พัฒนา SEO และข่าวสาร/สไลด์หน้าแรกแบบเรียลไทม์ (บันทึกซิงค์ขึ้นฐานข้อมูลทันที)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/showcase')}
                className="px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
              >
                <ExternalLink className="w-3.5 h-3.5" /> ดูหน้าบ้านจริง
              </button>
            )}
            {activeTab !== 'CONTENTS' && activeTab !== 'AI_VOICE' && (
              <button
                type="button"
                disabled={saveSettingsMutation.isPending}
                onClick={() => saveSettingsMutation.mutate()}
                className="px-5 py-2 rounded-full bg-white text-indigo-800 hover:bg-amber-50 text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition"
              >
                <Save className="w-3.5 h-3.5" />
                {saveSettingsMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
              </button>
            )}
          </div>
        </div>

        {/* 6 Swiggy Folder Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`swiggy-folder-tab -mb-3 pb-4 pt-2.5 px-3 text-left transition cursor-pointer flex flex-col gap-1 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-md'
                    : 'bg-white/15 hover:bg-white/25 text-white/95'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  {tab.icon}
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      active
                        ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                        : 'bg-black/20 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </div>
                <span className="text-xs font-extrabold truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 6: SUPER ADMIN AI API KEYS & VOICE CLONING (TALENT + NONG LYCHEE) */}
      {activeTab === 'AI_VOICE' && (
        <AiVoiceSettingsPanel onToast={showSuccessToast} />
      )}

      {/* TAB 1: SITE INFO & ASSETS */}
      {activeTab === 'SITE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
              <Globe className="w-4 h-4 text-indigo-600" /> ข้อมูลหลักเว็บไซต์และสถานศึกษา (site_settings)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อเว็บไซต์ภาษาไทย (site_name_th)</span>
                <input
                  value={draft.site_name_th}
                  onChange={(e) => setDraft({ ...draft, site_name_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 font-semibold"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อเว็บไซต์ภาษาอังกฤษ (site_name_en)</span>
                <input
                  value={draft.site_name_en}
                  onChange={(e) => setDraft({ ...draft, site_name_en: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold text-slate-700 dark:text-slate-300">คำขวัญ / สโลแกน (tagline_th)</span>
                <input
                  value={draft.tagline_th}
                  onChange={(e) => setDraft({ ...draft, tagline_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อหน่วยงาน / โรงเรียน (organization_name_th)</span>
                <input
                  value={draft.organization_name_th}
                  onChange={(e) => setDraft({ ...draft, organization_name_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อผู้อำนวยการสถานศึกษา (director_name_th)</span>
                <input
                  value={draft.director_name_th}
                  onChange={(e) => setDraft({ ...draft, director_name_th: e.target.value })}
                  placeholder="เว้นว่างไว้เพื่อกรอกภายหลังได้"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5"
                />
              </label>

              <label className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 px-4 py-3 cursor-pointer">
                <div>
                  <div className="font-black text-indigo-900 dark:text-indigo-200">
                    แสดงเลขทับ / ห้องเรียน (เช่น ป.4/1, ม.3/2)
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    ปิดไว้สำหรับโรงเรียนที่มีระดับชั้นละ 1 ห้อง (แสดงแค่ อ.3, ป.1, ป.4, ม.3) · เปิดได้เมื่อเผยแพร่ให้โรงเรียนที่มีหลายห้อง
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(draft.show_room_number ?? false)}
                  onChange={(e) => setDraft({ ...draft, show_room_number: e.target.checked })}
                  className="w-5 h-5 accent-indigo-600 shrink-0"
                />
              </label>

              {/* OBEC Academic Year & Semester Setting */}
              <div className="sm:col-span-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-emerald-900 dark:text-emerald-200">
                      ปีการศึกษาและภาคเรียนปัจจุบัน (ตามหลักสูตรแกนกลาง สพฐ.)
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      ภาคเรียนที่ 1: พ.ค. – ต.ค. (เปิด 16 พ.ค.) · ภาคเรียนที่ 2: พ.ย. – เม.ย. ของปี พ.ศ. ถัดไป (เดือน ม.ค.–เม.ย. ยังนับเป็นปีการศึกษาเดิม)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const obec = resolveObecAcademicInfoFromDate();
                      setDraft({
                        ...draft,
                        active_academic_year: obec.academicYear,
                        active_semester: obec.semester,
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] cursor-pointer"
                  >
                    ซิงค์ตามปฏิทิน สพฐ. อัตโนมัติ
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">ปีการศึกษา (พ.ศ.)</span>
                    <select
                      value={draft.active_academic_year || resolveObecAcademicInfoFromDate().academicYear}
                      onChange={(e) => setDraft({ ...draft, active_academic_year: e.target.value })}
                      className="w-full rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
                    >
                      {getObecAcademicYearOptions(draft.active_academic_year, 2, 6).map((y) => (
                        <option key={y} value={y}>
                          ปีการศึกษา {y} (พ.ค. {y} – เม.ย. {Number(y) + 1})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">ภาคเรียนปัจจุบัน</span>
                    <select
                      value={draft.active_semester || resolveObecAcademicInfoFromDate().semester}
                      onChange={(e) =>
                        setDraft({ ...draft, active_semester: e.target.value === '1' ? '1' : '2' })
                      }
                      className="w-full rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 px-3 py-2 font-black"
                    >
                      <option value="1">ภาคเรียนที่ 1 (พฤษภาคม – ตุลาคม)</option>
                      <option value="2">ภาคเรียนที่ 2 (พฤศจิกายน – เมษายน)</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
              <ImageIcon className="w-4 h-4 text-amber-500" /> โลโก้ & ไฟล์ภาพแบรนด์ (Supabase Bucket / URL / Upload)
            </h2>

            {(
              [
                { key: 'logo_light_url', label: 'โลโก้โหมดสว่าง (logo_light_url)' },
                { key: 'logo_dark_url', label: 'โลโก้โหมดมืด (logo_dark_url)' },
                { key: 'favicon_url', label: 'Favicon ไอคอนแท็บเว็บ (favicon_url)' },
                { key: 'og_image_url', label: 'ภาพแชร์ลิงก์ OG Image (og_image_url)' },
              ] as const
            ).map((asset) => (
              <div key={asset.key} className="space-y-1.5">
                <span className="font-bold text-slate-700 dark:text-slate-300 block">{asset.label}</span>
                <div className="flex items-center gap-2">
                  <input
                    value={draft[asset.key] || ''}
                    onChange={(e) => setDraft({ ...draft, [asset.key]: e.target.value })}
                    placeholder="วางลิงก์รูป Google Drive (lh3.googleusercontent.com/d/...) หรือกดอัปโหลด"
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-[11px]"
                  />
                  <label className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer hover:bg-indigo-100 flex items-center gap-1 shrink-0">
                    {uploadingField === asset.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    {uploadingField === asset.key ? 'กำลังอัปโหลด...' : 'อัปโหลด'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleAssetUpload(asset.key, e)}
                    />
                  </label>
                </div>
                {draft[asset.key] && (
                  <div className="flex items-center gap-2 pt-1">
                    <img
                      src={draft[asset.key]}
                      alt={asset.label}
                      className="h-10 w-auto max-w-[140px] rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-slate-50 dark:bg-slate-800 p-1"
                    />
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, [asset.key]: '' })}
                      className="text-rose-500 hover:underline font-bold text-[11px] cursor-pointer"
                    >
                      ลบรูปนี้
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Welcome Intro Popup Modal Configurator */}
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  ตั้งค่าป๊อปอัปต้อนรับก่อนเข้าสู่เว็บไซต์ (Welcome Intro Popup Modal)
                </h3>
                <p className="text-[11px] text-slate-500">
                  ปรับแต่งรูปภาพผู้จัดทำ ข้อความแนะนำเว็บไซต์ krupock.com และปุ่ม Call-to-Action ที่เด้งต้อนรับผู้เข้าชมครั้งแรก
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 cursor-pointer font-black text-indigo-800 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={draft.welcome_popup?.enabled ?? true}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      welcome_popup: {
                        badgeText: 'KRUPOCK.COM · SMART SCHOOL PLATFORM',
                        titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                        subtitleTh: 'แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)',
                        descriptionTh: '',
                        creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                        creatorPositionTh: 'ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1',
                        creatorPhotoUrl: '',
                        primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                        secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                        ...(prev.welcome_popup || {}),
                        enabled: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
                <span>เปิดแสดงป๊อปอัปต้อนรับ</span>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-2xl border border-indigo-200/70 dark:border-indigo-900/60 bg-gradient-to-br from-indigo-50/50 via-white to-amber-50/40 dark:from-slate-950 dark:to-slate-900 p-4">
              {/* Creator Portrait Upload Box */}
              <div className="lg:col-span-4 flex flex-col items-center justify-center gap-3 text-center">
                {draft.welcome_popup?.creatorPhotoUrl ? (
                  <img
                    src={draft.welcome_popup.creatorPhotoUrl}
                    alt="รูปภาพผู้จัดทำ Welcome Popup"
                    className="w-36 h-36 rounded-3xl object-cover border-4 border-white shadow-lg ring-2 ring-indigo-300"
                  />
                ) : (
                  <div className="w-36 h-36 rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-orange-500 text-white flex flex-col items-center justify-center shadow-lg border-4 border-white">
                    <span className="text-3xl font-black">KP</span>
                    <span className="text-[10px] font-bold opacity-90 mt-1">อัปโหลดรูปของคุณ</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <label className="px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm">
                    {uploadingField === 'welcome_popup_photo' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {uploadingField === 'welcome_popup_photo'
                        ? 'กำลังอัปโหลด...'
                        : 'อัปโหลดรูปผู้จัดทำ (Google Drive)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleWelcomePhotoUpload(e)}
                    />
                  </label>
                  {draft.welcome_popup?.creatorPhotoUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          welcome_popup: {
                            ...(prev.welcome_popup || {
                              enabled: true,
                              badgeText: '',
                              titleTh: '',
                              subtitleTh: '',
                              descriptionTh: '',
                              creatorNameTh: '',
                              creatorPositionTh: '',
                              primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                              secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                            }),
                            creatorPhotoUrl: '',
                          },
                        }))
                      }
                      className="text-rose-600 font-bold text-[11px] hover:underline cursor-pointer"
                    >
                      ลบรูป
                    </button>
                  )}
                </div>
                <span className="text-[10px] text-slate-500">
                  เก็บอัตโนมัติในโฟลเดอร์ Google Drive: <code>welcome_popup</code>
                </span>
              </div>

              {/* Welcome Copy Fields */}
              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">หัวข้อหลัก (Welcome Title)</span>
                  <input
                    value={draft.welcome_popup?.titleTh || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            subtitleTh: '',
                            descriptionTh: '',
                            creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                            creatorPositionTh: '',
                            creatorPhotoUrl: '',
                            primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                            secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                          }),
                          titleTh: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อผู้จัดทำบนป๊อปอัป</span>
                  <input
                    value={draft.welcome_popup?.creatorNameTh || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                            subtitleTh: '',
                            descriptionTh: '',
                            creatorPositionTh: '',
                            creatorPhotoUrl: '',
                            primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                            secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                          }),
                          creatorNameTh: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ตำแหน่ง/สังกัดผู้จัดทำ</span>
                  <input
                    value={draft.welcome_popup?.creatorPositionTh || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                            subtitleTh: '',
                            descriptionTh: '',
                            creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                            creatorPhotoUrl: '',
                            primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                            secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                          }),
                          creatorPositionTh: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ข้อความแนะนำเว็บไซต์ krupock.com</span>
                  <textarea
                    rows={2}
                    value={draft.welcome_popup?.descriptionTh || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                            subtitleTh: '',
                            creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                            creatorPositionTh: '',
                            creatorPhotoUrl: '',
                            primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                            secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                          }),
                          descriptionTh: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ปุ่ม CTA ที่ 1</span>
                  <input
                    value={draft.welcome_popup?.primaryCtaLabel || 'เข้าสู่เว็บไซต์'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                            subtitleTh: '',
                            descriptionTh: '',
                            creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                            creatorPositionTh: '',
                            creatorPhotoUrl: '',
                            secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
                          }),
                          primaryCtaLabel: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ปุ่ม CTA ที่ 2 (ไปหน้าล็อกอิน)</span>
                  <input
                    value={draft.welcome_popup?.secondaryCtaLabel || 'เข้าสู่ระบบสำหรับคุณครู'}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        welcome_popup: {
                          ...(prev.welcome_popup || {
                            enabled: true,
                            badgeText: 'KRUPOCK.COM',
                            titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
                            subtitleTh: '',
                            descriptionTh: '',
                            creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
                            creatorPositionTh: '',
                            creatorPhotoUrl: '',
                            primaryCtaLabel: 'เข้าสู่เว็บไซต์',
                          }),
                          secondaryCtaLabel: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: THEME & HEADER */}
      {activeTab === 'THEME_HEADER' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-6 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <Palette className="w-4 h-4 text-violet-600" /> ธีมสี & ฟอนต์หลัก (theme_config)
            </h2>

            <div className="space-y-2">
              <span className="font-bold text-slate-600 dark:text-slate-300">ชุดสีแนะนำ (คลิกเดียวเปลี่ยนทันที)</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {THEME_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        theme_config: {
                          ...draft.theme_config,
                          primaryColor: p.primaryColor,
                          accentColor: p.accentColor,
                        },
                      })
                    }
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-400 flex items-center gap-2.5 cursor-pointer text-left transition"
                  >
                    <span className="flex items-center -space-x-1.5 shrink-0">
                      <span
                        className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: p.primaryColor }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: p.accentColor }}
                      />
                    </span>
                    <span className="font-bold truncate">{p.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">สีหลัก (primaryColor)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.theme_config.primaryColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        theme_config: { ...draft.theme_config, primaryColor: e.target.value },
                      })
                    }
                    className="w-10 h-9 rounded-lg border cursor-pointer"
                  />
                  <input
                    value={draft.theme_config.primaryColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        theme_config: { ...draft.theme_config, primaryColor: e.target.value },
                      })
                    }
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-mono"
                  />
                </div>
              </label>

              <label className="space-y-1">
                <span className="font-bold">สีรองเน้นจุดเด่น (accentColor)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.theme_config.accentColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        theme_config: { ...draft.theme_config, accentColor: e.target.value },
                      })
                    }
                    className="w-10 h-9 rounded-lg border cursor-pointer"
                  />
                  <input
                    value={draft.theme_config.accentColor}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        theme_config: { ...draft.theme_config, accentColor: e.target.value },
                      })
                    }
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-mono"
                  />
                </div>
              </label>

              <label className="space-y-1">
                <span className="font-bold">สไตล์แถบหัวเว็บ (headerStyle)</span>
                <select
                  value={draft.theme_config.headerStyle}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      theme_config: {
                        ...draft.theme_config,
                        headerStyle: e.target.value as 'glass' | 'solid' | 'gradient',
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="glass">Glass (กระจกโปร่งใส iOS)</option>
                  <option value="solid">Solid (ทึบเรียบหรู)</option>
                  <option value="gradient">Gradient (ไล่เฉดสีแบรนด์)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">ฟอนต์ระบบ (fontFamily)</span>
                <select
                  value={draft.theme_config.fontFamily}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      theme_config: { ...draft.theme_config, fontFamily: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                >
                  <option value="Sukhumvit Set">Sukhumvit Set (ฟอนต์ iPhone / Apple)</option>
                  <option value="Noto Sans Thai">Noto Sans Thai</option>
                  <option value="Sarabun">Sarabun (ทางการ สพฐ.)</option>
                </select>
              </label>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#FF5200]" /> แถบประกาศและหัวเว็บ (header_config)
            </h2>

            <div className="space-y-3">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                <span className="font-bold">เปิดแถบประกาศด้านบนสุด (showTopBar)</span>
                <input
                  type="checkbox"
                  checked={draft.header_config.showTopBar}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      header_config: { ...draft.header_config, showTopBar: e.target.checked },
                    })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">ข้อความประกาศ (announcementText)</span>
                <input
                  value={draft.header_config.announcementText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      header_config: { ...draft.header_config, announcementText: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">ลิงก์เมื่อคลิกประกาศ (announcementLink)</span>
                  <input
                    value={draft.header_config.announcementLink}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: { ...draft.header_config, announcementLink: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ข้อความปุ่มเข้าสู่ระบบ (loginButtonLabel)</span>
                  <input
                    value={draft.header_config.loginButtonLabel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: { ...draft.header_config, loginButtonLabel: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-bold">แสดงช่องค้นหา (showSearch)</span>
                  <input
                    type="checkbox"
                    checked={draft.header_config.showSearch}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: { ...draft.header_config, showSearch: e.target.checked },
                      })
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-bold">ปุ่มโหมดมืด/สว่าง</span>
                  <input
                    type="checkbox"
                    checked={draft.header_config.showThemeToggle}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: {
                          ...draft.header_config,
                          showThemeToggle: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FOOTER & AUTHOR CREDIT */}
      {activeTab === 'FOOTER' && (
        <div className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5 shadow-xs">
              <h2 className="text-sm font-extrabold">ข้อมูลติดต่อ & โซเชียลท้ายเว็บ (footer_config)</h2>

              <label className="space-y-1 block">
                <span className="font-bold">คำอธิบายระบบ (aboutText)</span>
                <textarea
                  rows={2}
                  value={draft.footer_config.aboutText}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      footer_config: { ...draft.footer_config, aboutText: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">ที่อยู่สถานศึกษา (address)</span>
                <input
                  value={draft.footer_config.address}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      footer_config: { ...draft.footer_config, address: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">โทรศัพท์ (phone)</span>
                  <input
                    value={draft.footer_config.phone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        footer_config: { ...draft.footer_config, phone: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold">อีเมลติดต่อ (email)</span>
                  <input
                    value={draft.footer_config.email}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        footer_config: { ...draft.footer_config, email: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-bold">ลิงก์แผนที่ Google Maps (googleMapsUrl)</span>
                <input
                  value={draft.footer_config.googleMapsUrl}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      footer_config: { ...draft.footer_config, googleMapsUrl: e.target.value },
                    })
                  }
                  placeholder="https://maps.google.com/..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                {(['facebook', 'line', 'youtube', 'tiktok'] as const).map((soc) => (
                  <label key={soc} className="space-y-1">
                    <span className="font-bold uppercase text-[10px] text-slate-500">{soc}</span>
                    <input
                      value={draft.footer_config.socialLinks[soc]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            socialLinks: {
                              ...draft.footer_config.socialLinks,
                              [soc]: e.target.value,
                            },
                          },
                        })
                      }
                      placeholder={`https://${soc}.com/...`}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-[11px]"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-5">
              {/* Author / Developer Credit */}
              <div className="rounded-[24px] border border-amber-200/80 dark:border-amber-900 bg-amber-50/40 dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#FF5200]" /> เครดิตผู้พัฒนา (authorCredit)
                  </h2>
                  <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.footer_config.authorCredit.showCredit}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              showCredit: e.target.checked,
                            },
                          },
                        })
                      }
                      className="w-4 h-4 accent-[#FF5200]"
                    />
                    แสดงเครดิตท้ายเว็บ
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">คำนำหน้า (prefixText)</span>
                    <input
                      value={draft.footer_config.authorCredit.prefixText}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              prefixText: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">ชื่อผู้พัฒนา (authorName)</span>
                    <input
                      value={draft.footer_config.authorCredit.authorName}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              authorName: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold">ตำแหน่ง/สังกัด (authorRole)</span>
                    <input
                      value={draft.footer_config.authorCredit.authorRole}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              authorRole: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">ลิขสิทธิ์ (copyrightText)</span>
                    <input
                      value={draft.footer_config.authorCredit.copyrightText}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              copyrightText: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">เวอร์ชันระบบ (systemVersion)</span>
                    <input
                      value={draft.footer_config.authorCredit.systemVersion}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            authorCredit: {
                              ...draft.footer_config.authorCredit,
                              systemVersion: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                  </label>
                </div>
              </div>

              {/* External Official Links */}
              <div className="rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold">ลิงก์หน่วยงานต้นสังกัด (externalLinks)</h2>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        footer_config: {
                          ...draft.footer_config,
                          externalLinks: [
                            ...draft.footer_config.externalLinks,
                            { label: '', url: 'https://' },
                          ],
                        },
                      })
                    }
                    className="px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                  >
                    + เพิ่มลิงก์
                  </button>
                </div>

                {draft.footer_config.externalLinks.map((lnk, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      value={lnk.label}
                      onChange={(e) => {
                        const next = [...draft.footer_config.externalLinks];
                        next[idx] = { ...next[idx], label: e.target.value };
                        setDraft({
                          ...draft,
                          footer_config: { ...draft.footer_config, externalLinks: next },
                        });
                      }}
                      placeholder="ชื่อหน่วยงาน"
                      className="col-span-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                    />
                    <input
                      value={lnk.url}
                      onChange={(e) => {
                        const next = [...draft.footer_config.externalLinks];
                        next[idx] = { ...next[idx], url: e.target.value };
                        setDraft({
                          ...draft,
                          footer_config: { ...draft.footer_config, externalLinks: next },
                        });
                      }}
                      placeholder="https://..."
                      className="col-span-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          footer_config: {
                            ...draft.footer_config,
                            externalLinks: draft.footer_config.externalLinks.filter(
                              (_, i) => i !== idx
                            ),
                          },
                        })
                      }
                      className="col-span-1 text-rose-500 font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 mx-auto" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Preview of Footer */}
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-slate-500 px-1">
              ตัวอย่างท้ายเว็บจริงแบบเรียลไทม์ (Live Footer Preview)
            </div>
            <SiteFooter overrideSettings={draft} />
          </div>
        </div>
      )}

      {/* TAB 4: SEO METADATA */}
      {activeTab === 'SEO' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-extrabold flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" /> ตั้งค่า SEO Metadata (seo_config)
            </h2>

            <label className="space-y-1 block">
              <span className="font-bold">Meta Title (หัวข้อบนแท็บเบราว์เซอร์ & Google)</span>
              <input
                value={draft.seo_config.metaTitle}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    seo_config: { ...draft.seo_config, metaTitle: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 font-semibold"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold">Meta Description</span>
              <textarea
                rows={3}
                value={draft.seo_config.metaDescription}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    seo_config: { ...draft.seo_config, metaDescription: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5"
              />
            </label>

            <div className="space-y-2">
              <span className="font-bold block">คำค้นหา (keywords)</span>
              <div className="flex gap-2">
                <input
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && keywordInput.trim()) {
                      e.preventDefault();
                      setDraft({
                        ...draft,
                        seo_config: {
                          ...draft.seo_config,
                          keywords: [...draft.seo_config.keywords, keywordInput.trim()],
                        },
                      });
                      setKeywordInput('');
                    }
                  }}
                  placeholder="พิมพ์คำค้นหาแล้วกด Enter เช่น ปพ.5, นวัตกรรม สพฐ."
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!keywordInput.trim()) return;
                    setDraft({
                      ...draft,
                      seo_config: {
                        ...draft.seo_config,
                        keywords: [...draft.seo_config.keywords, keywordInput.trim()],
                      },
                    });
                    setKeywordInput('');
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                >
                  เพิ่มคำค้น
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {draft.seo_config.keywords.map((kw, i) => (
                  <span
                    key={`${kw}-${i}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-bold"
                  >
                    #{kw}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          seo_config: {
                            ...draft.seo_config,
                            keywords: draft.seo_config.keywords.filter((_, idx) => idx !== i),
                          },
                        })
                      }
                      className="hover:text-rose-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-[24px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold">ตัวอย่างผลค้นหาบน Google</h3>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-950 space-y-1">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                https://krupock-procurement.vercel.app
              </div>
              <div className="text-base font-bold text-indigo-700 dark:text-indigo-400">
                {draft.seo_config.metaTitle || draft.site_name_th}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {draft.seo_config.metaDescription || draft.tagline_th}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CMS PUBLIC CONTENTS CRUD */}
      {activeTab === 'CONTENTS' && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { code: 'ALL', label: `ทั้งหมด (${allContents.length})` },
                  { code: 'HERO_SLIDE', label: 'Hero Slide' },
                  { code: 'NEWS', label: 'ข่าวประชาสัมพันธ์' },
                  { code: 'ANNOUNCEMENT', label: 'ประกาศสำคัญ' },
                  { code: 'QUICK_LINK', label: 'ลิงก์ด่วน' },
                ] as const
              ).map((f) => (
                <button
                  key={f.code}
                  type="button"
                  onClick={() => setContentFilter(f.code)}
                  className={`px-3 py-1.5 rounded-full font-bold cursor-pointer transition ${
                    contentFilter === f.code
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setContentForm({
                  ...EMPTY_CONTENT_FORM,
                  content_type: contentFilter === 'ALL' ? 'NEWS' : contentFilter,
                  sort_order: allContents.length + 1,
                });
                setContentModalOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 text-white font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer hover:brightness-105 transition"
            >
              <Plus className="w-4 h-4" /> เพิ่มเนื้อหาหน้าบ้านใหม่
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredContents.map((item) => {
              const meta = CONTENT_TYPE_META[item.content_type];
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3 shadow-2xs"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${meta.badgeClass}`}
                      >
                        {meta.icon} {meta.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.is_pinned && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center gap-0.5">
                            <Pin className="w-3 h-3" /> ปักหมุด
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            item.is_published
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {item.is_published ? 'เผยแพร่แล้ว' : 'ฉบับร่าง'}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {item.title_th}
                    </h3>
                    {item.summary_th && (
                      <p className="text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {item.summary_th}
                      </p>
                    )}
                    {item.action_url && (
                      <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 truncate">
                        ลิงก์ปลายทาง: {item.action_url}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">ลำดับ #{item.sort_order}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          toggleContentMutation.mutate({
                            id: item.id,
                            patch: { is_pinned: !item.is_pinned },
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 cursor-pointer hover:bg-amber-50"
                      >
                        <Pin className="w-3 h-3" /> {item.is_pinned ? 'เลิกปักหมุด' : 'ปักหมุด'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          toggleContentMutation.mutate({
                            id: item.id,
                            patch: { is_published: !item.is_published },
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {item.is_published ? (
                          <>
                            <EyeOff className="w-3 h-3" /> ซ่อน
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3" /> เผยแพร่
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContentForm({
                            id: item.id,
                            content_type: item.content_type,
                            title_th: item.title_th,
                            summary_th: item.summary_th,
                            body_html: item.body_html,
                            cover_image_url: item.cover_image_url,
                            action_url: item.action_url,
                            sort_order: item.sort_order,
                            is_pinned: item.is_pinned,
                            is_published: item.is_published,
                          });
                          setContentModalOpen(true);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`ต้องการลบ "${item.title_th}" หรือไม่?`)) {
                            deleteContentMutation.mutate(item.id);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> ลบ
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Swiggy Spring Pop-up Modal: Create / Edit CMS Public Content */}
      {contentModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={() => setContentModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-t-[30px] sm:rounded-[28px] bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring my-auto"
          >
            <div className="bg-gradient-to-r from-indigo-700 via-violet-600 to-[#FF5200] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-extrabold">
                  {contentForm.id ? 'แก้ไขเนื้อหาหน้าบ้าน (cms_public_contents)' : 'เพิ่มเนื้อหาหน้าบ้านใหม่'}
                </h3>
                <p className="text-[11px] text-white/85">
                  แสดงผลบนหน้า Public Portal (/showcase) และแถบประกาศหน้าแรก
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setContentModalOpen(false)}
                className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">ประเภทเนื้อหา (content_type)</span>
                  <select
                    value={contentForm.content_type}
                    onChange={(e) =>
                      setContentForm({
                        ...contentForm,
                        content_type: e.target.value as CmsContentType,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="HERO_SLIDE">HERO_SLIDE (สไลด์หน้าแรก)</option>
                    <option value="NEWS">NEWS (ข่าวประชาสัมพันธ์)</option>
                    <option value="ANNOUNCEMENT">ANNOUNCEMENT (ประกาศสำคัญ)</option>
                    <option value="QUICK_LINK">QUICK_LINK (ลิงก์ด่วน)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ลำดับการแสดงผล (sort_order)</span>
                  <input
                    type="number"
                    value={contentForm.sort_order}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, sort_order: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-bold">หัวข้อภาษาไทย (title_th) *</span>
                <input
                  value={contentForm.title_th}
                  onChange={(e) => setContentForm({ ...contentForm, title_th: e.target.value })}
                  placeholder="เช่น เปิดรับสมัครโครงงานวิทยาศาสตร์และนวัตกรรม ป.1–ม.3"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">คำอธิบายย่อ (summary_th)</span>
                <textarea
                  rows={2}
                  value={contentForm.summary_th}
                  onChange={(e) => setContentForm({ ...contentForm, summary_th: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold">เนื้อหาเพิ่มเติม / HTML (body_html)</span>
                <textarea
                  rows={3}
                  value={contentForm.body_html}
                  onChange={(e) => setContentForm({ ...contentForm, body_html: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11px]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold">ลิงก์ปลายทาง (action_url)</span>
                  <input
                    value={contentForm.action_url}
                    onChange={(e) => setContentForm({ ...contentForm, action_url: e.target.value })}
                    placeholder="/showcase หรือ https://..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>

                <div className="space-y-1">
                  <span className="font-bold block">ภาพปก (cover_image_url)</span>
                  <div className="flex gap-1.5">
                    <input
                      value={contentForm.cover_image_url}
                      onChange={(e) =>
                        setContentForm({ ...contentForm, cover_image_url: e.target.value })
                      }
                      placeholder="URL หรืออัปโหลด"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-[11px]"
                    />
                    <label className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer flex items-center">
                      <Upload className="w-3.5 h-3.5" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploadingField('cms_content_cover');
                          try {
                            const url = await uploadCmsImageViaDrive(f, 'news');
                            setContentForm((prev) => ({ ...prev, cover_image_url: url }));
                            showSuccessToast('อัปโหลดภาพปกข่าวไปยัง Google Drive เรียบร้อย!');
                          } catch (err) {
                            showSuccessToast(
                              err instanceof Error ? err.message : 'อัปโหลดภาพปกไม่สำเร็จ'
                            );
                          } finally {
                            setUploadingField(null);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contentForm.is_pinned}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, is_pinned: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                  ปักหมุดไว้บนสุด (is_pinned)
                </label>

                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contentForm.is_published}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, is_published: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  เผยแพร่สู่หน้าบ้าน (is_published)
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200/80 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setContentModalOpen(false)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!contentForm.title_th.trim() || saveContentMutation.isPending}
                onClick={() => saveContentMutation.mutate()}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 text-white text-xs font-extrabold shadow-md cursor-pointer disabled:opacity-50"
              >
                {saveContentMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกเนื้อหาหน้าบ้าน'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
