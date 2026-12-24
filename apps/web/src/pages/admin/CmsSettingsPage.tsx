import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type CmsContentType,
  type CmsDisplayStyle,
  DEFAULT_HEADER_NAV_MENUS,
  DEFAULT_WELCOME_POPUP_QUICK_LINKS,
  getObecAcademicYearOptions,
  type HeaderNavMenuItem,
  type IosIconGradient,
  PHOTO_SLIDE_TARGET_ROUTES,
  type PhotoSlidePopupRule,
  resolveObecAcademicInfoFromDate,
  type SiteWelcomePopupConfig,
  type WelcomePopupQuickLink,
  type WelcomePopupSlide,
} from '@obec/shared';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layout,
  Link2,
  Loader2,
  Megaphone,
  Newspaper,
  Palette,
  Pin,
  Play,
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
import { WelcomeIntroModal } from '../../components/WelcomeIntroModal';
import { PhotoSlidePopupModal } from '../../components/PhotoSlidePopupModal';
import { AiVoiceSettingsPanel } from '../../components/admin/AiVoiceSettingsPanel';
import { DynamicLucideIcon } from '../../components/DynamicIcon';
import {
  IOS_APP_ICON_CHOICES,
  IOS_GRADIENT_OPTIONS,
} from '../../components/innovation/IosInnovationAppShelf';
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
  INNOVATION_APP: {
    label: 'แอป/ลิงก์คลังนวัตกรรม iOS (INNOVATION_APP)',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200',
    icon: <Sparkles className="w-3.5 h-3.5" />,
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
  icon_name: string;
  icon_gradient: IosIconGradient;
  display_style: CmsDisplayStyle;
  badge_text: string;
  category_tag: string;
  open_in_new_tab: boolean;
  sort_order: number;
  is_pinned: boolean;
  is_published: boolean;
}

const EMPTY_CONTENT_FORM: ContentFormState = {
  id: '',
  content_type: 'INNOVATION_APP',
  title_th: '',
  summary_th: '',
  body_html: '',
  cover_image_url: '',
  action_url: '',
  icon_name: 'Globe',
  icon_gradient: 'ios-blue',
  display_style: 'BOTH',
  badge_text: '',
  category_tag: 'ลิงก์ภายนอก',
  open_in_new_tab: true,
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
        icon_name: contentForm.icon_name || 'Sparkles',
        icon_gradient: contentForm.icon_gradient || 'ios-blue',
        display_style: contentForm.display_style || 'BOTH',
        badge_text: contentForm.badge_text || '',
        category_tag: contentForm.category_tag || '',
        open_in_new_tab: Boolean(contentForm.open_in_new_tab),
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

  const [previewWelcomeOpen, setPreviewWelcomeOpen] = useState(false);
  const [newSlideUrl, setNewSlideUrl] = useState('');
  const [previewPhotoPopupRule, setPreviewPhotoPopupRule] = useState<PhotoSlidePopupRule | null>(null);
  const [photoSlideUrlByRule, setPhotoSlideUrlByRule] = useState<Record<string, string>>({});

  const getBaseWelcomePopup = (prevWp?: Partial<SiteWelcomePopupConfig>): SiteWelcomePopupConfig => ({
    enabled: true,
    badgeText: 'KRUPOCK.COM · SMART SCHOOL PLATFORM',
    titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
    subtitleTh: 'แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)',
    descriptionTh: '',
    creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
    creatorPositionTh: 'ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1',
    creatorPhotoUrl: '',
    primaryCtaLabel: 'เข้าสู่เว็บไซต์',
    secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
    ...(prevWp || {}),
    quickLinks: Array.isArray(prevWp?.quickLinks)
      ? prevWp.quickLinks
      : DEFAULT_WELCOME_POPUP_QUICK_LINKS.map((l) => ({ ...l })),
    slides: Array.isArray(prevWp?.slides) ? prevWp.slides : [],
    autoSlide: prevWp?.autoSlide ?? true,
    slideIntervalSec: prevWp?.slideIntervalSec ?? 5,
    photoSlidePopups: Array.isArray(prevWp?.photoSlidePopups) ? prevWp.photoSlidePopups : [],
  });

  const getPhotoSlidePopups = (): PhotoSlidePopupRule[] =>
    getBaseWelcomePopup(draft.welcome_popup).photoSlidePopups || [];

  const setPhotoSlidePopups = (nextList: PhotoSlidePopupRule[]) => {
    setDraft((prev) => ({
      ...prev,
      welcome_popup: {
        ...getBaseWelcomePopup(prev.welcome_popup),
        photoSlidePopups: nextList,
      },
    }));
  };

  const handleAddPhotoSlidePopup = (preset?: {
    titleTh: string;
    subtitleTh: string;
    targetRoute: string;
    matchMode?: 'EXACT' | 'PREFIX';
  }) => {
    const existing = getPhotoSlidePopups();
    const newRule: PhotoSlidePopupRule = {
      id: `pspop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      enabled: true,
      titleTh: preset?.titleTh || 'ประชาสัมพันธ์ภาพกิจกรรม (Photo Slide)',
      subtitleTh: preset?.subtitleTh || 'ภาพข่าวและกิจกรรมสำคัญประจำเมนูนี้',
      badgeText: 'PHOTO SLIDE · หน้าต่างที่ 2',
      targetRoute: preset?.targetRoute || '/',
      matchMode: preset?.matchMode || 'EXACT',
      showAfterWelcome: true,
      dismissMode: 'ONCE_PER_DAY',
      autoSlide: true,
      slideIntervalSec: 5,
      slides: [],
    };
    setPhotoSlidePopups([...existing, newRule]);
    showSuccessToast(`เพิ่มหน้าต่างป๊อปอัป Photo Slide (${newRule.targetRoute}) แล้ว — เพิ่มรูปภาพแล้วกดบันทึก!`);
  };

  const handleUpdatePhotoSlidePopup = (id: string, patch: Partial<PhotoSlidePopupRule>) => {
    setPhotoSlidePopups(getPhotoSlidePopups().map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleRemovePhotoSlidePopup = (id: string) => {
    setPhotoSlidePopups(getPhotoSlidePopups().filter((r) => r.id !== id));
  };

  const handleUploadSlideToPhotoPopup = async (
    ruleId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingField(`photo_popup_${ruleId}`);
    try {
      const uploaded: WelcomePopupSlide[] = [];
      for (const file of files) {
        const directUrl = await uploadCmsImageViaDrive(file, 'news');
        uploaded.push({
          id: `psl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          imageUrl: directUrl,
          titleTh: '',
          captionTh: '',
          linkUrl: '',
          openInNewTab: false,
        });
      }
      const target = getPhotoSlidePopups().find((r) => r.id === ruleId);
      if (target) {
        handleUpdatePhotoSlidePopup(ruleId, {
          slides: [...(target.slides || []), ...uploaded].slice(0, 20),
        });
      }
      showSuccessToast(`อัปโหลดภาพสไลด์ ${uploaded.length} ภาพเรียบร้อย (กดบันทึกการตั้งค่าเพื่อใช้งาน)`);
    } catch (err) {
      showSuccessToast(err instanceof Error ? err.message : 'อัปโหลดภาพสไลด์ไม่สำเร็จ');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleAddUrlSlideToPhotoPopup = (ruleId: string) => {
    const clean = (photoSlideUrlByRule[ruleId] || '').trim();
    if (!clean) return;
    const target = getPhotoSlidePopups().find((r) => r.id === ruleId);
    if (!target) return;
    handleUpdatePhotoSlidePopup(ruleId, {
      slides: [
        ...(target.slides || []),
        {
          id: `psl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          imageUrl: clean,
          titleTh: '',
          captionTh: '',
          linkUrl: '',
          openInNewTab: false,
        },
      ].slice(0, 20),
    });
    setPhotoSlideUrlByRule((prev) => ({ ...prev, [ruleId]: '' }));
    showSuccessToast('เพิ่มรูปภาพสไลด์ลงหน้าต่างที่ 2 แล้ว (กดบันทึกเพื่อยืนยัน)');
  };

  const quickUpdateShowcaseDefaultView = useMutation({
    mutationFn: (nextDefault: 'IOS_ICONS' | 'FLAT_CARDS') =>
      apiRequest<{ ok: boolean; siteSettings: SiteSettingsDto }>('/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          header_config: {
            ...draft.header_config,
            showcaseDefaultView: nextDefault,
          },
        }),
      }),
    onSuccess: async (res, nextDefault) => {
      if (res.siteSettings) setDraft(res.siteSettings);
      await qc.invalidateQueries({ queryKey: ['cms-admin-settings'] });
      await refreshSiteSettings();
      showSuccessToast(
        nextDefault === 'IOS_ICONS'
          ? 'ตั้งค่าเริ่มต้นคลังนวัตกรรมของระบบเป็น "ไอคอน iOS" เรียบร้อย!'
          : 'ตั้งค่าเริ่มต้นคลังนวัตกรรมของระบบเป็น "แฟลตการ์ด" เรียบร้อย!'
      );
    },
  });

  const patchWelcomePopup = (patch: Partial<SiteWelcomePopupConfig>) => {
    setDraft((prev) => ({
      ...prev,
      welcome_popup: {
        ...getBaseWelcomePopup(prev.welcome_popup),
        ...patch,
      },
    }));
  };

  const handleWelcomePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField('welcome_popup_photo');
    try {
      const directUrl = await uploadCmsImageViaDrive(file, 'welcome_popup');
      patchWelcomePopup({ creatorPhotoUrl: directUrl });
      showSuccessToast('อัปโหลดรูปภาพหน้า Welcome Popup ไปยัง Google Drive เรียบร้อยแล้ว!');
    } catch (err) {
      showSuccessToast(err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleWelcomeSlideUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingField('welcome_popup_slide');
    try {
      const addedSlides: WelcomePopupSlide[] = [];
      for (const file of files) {
        const directUrl = await uploadCmsImageViaDrive(file, 'welcome_popup');
        addedSlides.push({
          id: `wp-slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          imageUrl: directUrl,
          titleTh: '',
          captionTh: '',
          linkUrl: '',
          openInNewTab: false,
        });
      }
      setDraft((prev) => {
        const base = getBaseWelcomePopup(prev.welcome_popup);
        return {
          ...prev,
          welcome_popup: {
            ...base,
            slides: [...base.slides, ...addedSlides].slice(0, 20),
          },
        };
      });
      showSuccessToast(`อัปโหลดภาพสไลด์ป๊อปอัป ${addedSlides.length} ภาพ เรียบร้อยแล้ว! อย่าลืมกดบันทึก`);
    } catch (err) {
      showSuccessToast(err instanceof Error ? err.message : 'อัปโหลดภาพสไลด์ไม่สำเร็จ');
    } finally {
      setUploadingField(null);
      e.target.value = '';
    }
  };

  const handleAddWelcomeSlideByUrl = () => {
    const clean = newSlideUrl.trim();
    if (!clean) return;
    const newSlide: WelcomePopupSlide = {
      id: `wp-slide-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      imageUrl: clean,
      titleTh: '',
      captionTh: '',
      linkUrl: '',
      openInNewTab: false,
    };
    const base = getBaseWelcomePopup(draft.welcome_popup);
    patchWelcomePopup({ slides: [...base.slides, newSlide].slice(0, 20) });
    setNewSlideUrl('');
  };

  const handleAddQuickLink = (preset?: Partial<WelcomePopupQuickLink>) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    const nextItem: WelcomePopupQuickLink = {
      id: `wp-link-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      labelTh: preset?.labelTh || 'เมนูลัดใหม่',
      descriptionTh: preset?.descriptionTh || '',
      url: preset?.url || '/talent-kiosk',
      iconName: preset?.iconName || 'Sparkles',
      colorTheme: preset?.colorTheme || 'indigo',
      openInNewTab: preset?.openInNewTab ?? false,
      enabled: true,
    };
    patchWelcomePopup({ quickLinks: [...base.quickLinks, nextItem].slice(0, 12) });
  };

  const handleUpdateQuickLink = (id: string, patch: Partial<WelcomePopupQuickLink>) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    patchWelcomePopup({
      quickLinks: base.quickLinks.map((lnk) => (lnk.id === id ? { ...lnk, ...patch } : lnk)),
    });
  };

  const handleMoveQuickLink = (idx: number, dir: -1 | 1) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    const next = [...base.quickLinks];
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    patchWelcomePopup({ quickLinks: next });
  };

  const handleRemoveQuickLink = (id: string) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    patchWelcomePopup({ quickLinks: base.quickLinks.filter((lnk) => lnk.id !== id) });
  };

  const handleUpdateSlide = (id: string, patch: Partial<WelcomePopupSlide>) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    patchWelcomePopup({
      slides: base.slides.map((sl) => (sl.id === id ? { ...sl, ...patch } : sl)),
    });
  };

  const handleMoveSlide = (idx: number, dir: -1 | 1) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    const next = [...base.slides];
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    patchWelcomePopup({ slides: next });
  };

  const handleRemoveSlide = (id: string) => {
    const base = getBaseWelcomePopup(draft.welcome_popup);
    patchWelcomePopup({ slides: base.slides.filter((sl) => sl.id !== id) });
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
                  ตั้งค่าป๊อปอัปต้อนรับหน้าแรก (Welcome Intro Popup + ลิงก์ไม่ต้องล็อกอิน + สไลด์ภาพ)
                </h3>
                <p className="text-[11px] text-slate-500">
                  ปรับแต่งรูปภาพผู้จัดทำ ข้อความแนะนำ ลิงก์เข้าใช้งานด่วนที่ไม่ต้องเข้าระบบ (เช่น วัดแวว 8 ด้าน) และภาพสไลด์ Auto Slide ตั้งค่าวินาทีได้
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewWelcomeOpen(true)}
                  className="px-3.5 py-1.5 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>ดูตัวอย่างป๊อปอัปทันที</span>
                </button>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 cursor-pointer font-black text-indigo-800 dark:text-indigo-200">
                  <input
                    type="checkbox"
                    checked={draft.welcome_popup?.enabled ?? true}
                    onChange={(e) => patchWelcomePopup({ enabled: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>เปิดแสดงป๊อปอัปต้อนรับ</span>
                </label>
              </div>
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
                      onClick={() => patchWelcomePopup({ creatorPhotoUrl: '' })}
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
                    onChange={(e) => patchWelcomePopup({ titleTh: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ชื่อผู้จัดทำบนป๊อปอัป</span>
                  <input
                    value={draft.welcome_popup?.creatorNameTh || ''}
                    onChange={(e) => patchWelcomePopup({ creatorNameTh: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ตำแหน่ง/สังกัดผู้จัดทำ</span>
                  <input
                    value={draft.welcome_popup?.creatorPositionTh || ''}
                    onChange={(e) => patchWelcomePopup({ creatorPositionTh: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ข้อความแนะนำเว็บไซต์ krupock.com</span>
                  <textarea
                    rows={2}
                    value={draft.welcome_popup?.descriptionTh || ''}
                    onChange={(e) => patchWelcomePopup({ descriptionTh: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ปุ่ม CTA ที่ 1</span>
                  <input
                    value={draft.welcome_popup?.primaryCtaLabel || 'เข้าสู่เว็บไซต์'}
                    onChange={(e) => patchWelcomePopup({ primaryCtaLabel: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">ปุ่ม CTA ที่ 2 (ไปหน้าล็อกอิน)</span>
                  <input
                    value={draft.welcome_popup?.secondaryCtaLabel || 'เข้าสู่ระบบสำหรับคุณครู'}
                    onChange={(e) => patchWelcomePopup({ secondaryCtaLabel: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>
            </div>

            {/* SUB-SECTION A: Public Quick-Access Links (No Login Required) */}
            <div className="rounded-2xl border border-violet-200/80 dark:border-violet-900/60 bg-violet-50/40 dark:bg-slate-950/60 p-4 space-y-3">
              <div className="flex flex-col gap-2.5">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-violet-950 dark:text-violet-200 flex items-center gap-1.5">
                    <Link2 className="w-4 h-4 text-violet-600" />
                    ลิงก์เมนูด่วนบนป๊อปอัป (เข้าใช้งานได้ทันทีโดยไม่ต้องเข้าสู่ระบบ)
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    เพิ่ม แก้ไข หรือเปิด-ปิดลิงก์สาธารณะ เช่น วัดแวว 8 ด้าน (<code>/talent-kiosk</code>), Smart Farm IoT ม.3 (<code>/smart-farm</code>), น้องลิ้นจี่ AI (<code>/lychee</code>), คลังผลงาน (<code>/showcase</code>) หรือ URL ภายนอกใดก็ได้
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleAddQuickLink({
                        labelTh: 'วัดแววความสามารถพิเศษ 8 ด้าน',
                        descriptionTh: 'นักเรียนทำแบบสำรวจ สพฐ. เองได้ทันที มีเสียงอ่าน',
                        url: '/talent-kiosk',
                        iconName: 'Sparkles',
                        colorTheme: 'violet',
                        openInNewTab: false,
                      })
                    }
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> วัดแวว 8 ด้าน
                  </button>
                  <button
                    type="button"
                    data-testid="cms-add-smart-farm-quicklink-btn"
                    onClick={() =>
                      handleAddQuickLink({
                        labelTh: 'Smart Farm IoT ม.3 (เรียลไทม์)',
                        descriptionTh: 'ดูผลเซนเซอร์ วิเคราะห์พืช 7 วัน & ล็อกอินนักเรียนสั่งรดน้ำ',
                        url: '/smart-farm',
                        iconName: 'Sprout',
                        colorTheme: 'emerald',
                        openInNewTab: false,
                      })
                    }
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Smart Farm IoT ม.3
                  </button>
                  <button
                    type="button"
                    data-testid="cms-add-christmas-randomizer-quicklink-btn"
                    onClick={() =>
                      handleAddQuickLink({
                        labelTh: 'สุ่มคริสต์มาส & กิจกรรมบ้านหาดเค็ด',
                        descriptionTh: '14 ฉากคริสต์มาส-ปีใหม่ + วงล้อ/กาชาปอง ดึงชื่อนักเรียน & กลุ่มตัวอย่าง ไม่ต้องล็อกอิน',
                        url: '/randomizer',
                        iconName: 'Gift',
                        colorTheme: 'rose',
                        openInNewTab: false,
                      })
                    }
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> สุ่มคริสต์มาสบ้านหาดเค็ด
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddQuickLink({
                        labelTh: 'น้องลิ้นจี่ AI โรงเรียน',
                        descriptionTh: 'ถาม-ตอบด้วยเสียงและฐานความรู้โรงเรียน',
                        url: '/lychee',
                        iconName: 'Bot',
                        colorTheme: 'rose',
                        openInNewTab: true,
                      })
                    }
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> น้องลิ้นจี่ AI
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleAddQuickLink({
                        labelTh: 'ลิงก์เมนูด่วนใหม่',
                        descriptionTh: 'ระบุคำอธิบายสั้นๆ',
                        url: 'https://',
                        iconName: 'Globe',
                        colorTheme: 'indigo',
                        openInNewTab: true,
                      })
                    }
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-slate-900 dark:bg-indigo-600 hover:brightness-110 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> เพิ่มลิงก์กำหนดเอง
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      patchWelcomePopup({
                        quickLinks: DEFAULT_WELCOME_POPUP_QUICK_LINKS.map((l) => ({ ...l })),
                      });
                    }}
                    className="whitespace-nowrap px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-violet-300 dark:border-violet-700 text-violet-800 dark:text-violet-200 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer hover:bg-violet-50"
                  >
                    รีเซ็ตเมนูลัดมาตรฐาน
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {getBaseWelcomePopup(draft.welcome_popup).quickLinks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-violet-300 dark:border-slate-700 p-4 text-center text-[11px] text-slate-500">
                    ยังไม่มีลิงก์เมนูด่วนบนป๊อปอัป กดปุ่มด้านบนเพื่อเพิ่มลิงก์เข้าใช้งานโดยไม่ต้องล็อกอินได้เลย
                  </div>
                ) : (
                  getBaseWelcomePopup(draft.welcome_popup).quickLinks.map((lnk, idx, arr) => (
                    <div
                      key={lnk.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-700 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={lnk.enabled !== false}
                            onChange={(e) =>
                              handleUpdateQuickLink(lnk.id, { enabled: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-violet-600"
                          />
                          <span>ลิงก์ที่ {idx + 1} · {lnk.enabled !== false ? 'แสดงบนป๊อปอัป' : 'ซ่อนไว้ชั่วคราว'}</span>
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuickLink(idx, -1)}
                            className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-35 cursor-pointer"
                            title="เลื่อนขึ้น"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => handleMoveQuickLink(idx, 1)}
                            className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 disabled:opacity-35 cursor-pointer"
                            title="เลื่อนลง"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveQuickLink(lnk.id)}
                            className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="ลบลิงก์นี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          value={lnk.labelTh}
                          onChange={(e) => handleUpdateQuickLink(lnk.id, { labelTh: e.target.value })}
                          placeholder="ชื่อปุ่มลิงก์ เช่น วัดแววความสามารถพิเศษ 8 ด้าน"
                          className="sm:col-span-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-bold"
                        />
                        <input
                          value={lnk.url}
                          onChange={(e) => handleUpdateQuickLink(lnk.id, { url: e.target.value })}
                          placeholder="เส้นทาง /talent-kiosk หรือ https://..."
                          className="sm:col-span-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                        />
                        <select
                          value={lnk.colorTheme}
                          onChange={(e) =>
                            handleUpdateQuickLink(lnk.id, {
                              colorTheme: e.target.value as WelcomePopupQuickLink['colorTheme'],
                            })
                          }
                          className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 font-bold"
                        >
                          <option value="violet">สีม่วงนวัตกรรม</option>
                          <option value="indigo">สีน้ำเงินคราม</option>
                          <option value="emerald">สีเขียวมรกต</option>
                          <option value="amber">สีส้มอำพัน</option>
                          <option value="rose">สีชมพูกุหลาบ</option>
                          <option value="sky">สีฟ้าสดใส</option>
                        </select>
                        <select
                          value={lnk.iconName}
                          onChange={(e) => handleUpdateQuickLink(lnk.id, { iconName: e.target.value })}
                          className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 font-bold"
                        >
                          <option value="Sparkles">✨ ดาว/วัดแวว</option>
                          <option value="Sprout">🌱 Smart Farm IoT</option>
                          <option value="Droplets">💧 รดน้ำอัตโนมัติ</option>
                          <option value="Cpu">💻 บอร์ด KidBright</option>
                          <option value="Bot">🤖 น้องลิ้นจี่ AI</option>
                          <option value="Globe">🌐 เว็บ/ผลงาน</option>
                          <option value="BookOpenCheck">📘 การเรียนรู้</option>
                          <option value="Award">🏆 รางวัล</option>
                          <option value="Calendar">📅 ปฏิทิน</option>
                          <option value="Megaphone">📣 ประชาสัมพันธ์</option>
                          <option value="ExternalLink">🔗 ลิงก์ภายนอก</option>
                        </select>
                        <input
                          value={lnk.descriptionTh || ''}
                          onChange={(e) =>
                            handleUpdateQuickLink(lnk.id, { descriptionTh: e.target.value })
                          }
                          placeholder="คำอธิบายสั้นๆ ใต้ชื่อปุ่ม (ไม่บังคับ)"
                          className="sm:col-span-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
                        />
                        <label className="sm:col-span-3 inline-flex items-center gap-1.5 px-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(lnk.openInNewTab)}
                            onChange={(e) =>
                              handleUpdateQuickLink(lnk.id, { openInNewTab: e.target.checked })
                            }
                            className="w-3.5 h-3.5 accent-violet-600"
                          />
                          <span>เปิดแท็บใหม่</span>
                        </label>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* SUB-SECTION B: Welcome Popup Image Slideshow + Auto-Slide Interval */}
            <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-slate-950/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-amber-600" />
                    ภาพสไลด์เพิ่มเติมบนป๊อปอัป (Popup Image Slideshow &amp; Auto Slide)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    อัปโหลดภาพโปสเตอร์ กิจกรรม หรือประกาศสำคัญหลายภาพให้เลื่อนสไลด์บนป๊อปอัปหน้าแรก พร้อมตั้งค่า Auto Slide และกำหนดเวลาเป็นวินาทีได้
                  </p>
                </div>
                <label className="px-3.5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-black text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm">
                  {uploadingField === 'welcome_popup_slide' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploadingField === 'welcome_popup_slide'
                      ? 'กำลังอัปโหลดภาพสไลด์...'
                      : 'อัปโหลดภาพสไลด์ (เลือกได้หลายภาพ)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleWelcomeSlideUpload(e)}
                  />
                </label>
              </div>

              {/* Auto-Slide Controls + Seconds Interval + Paste URL */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-slate-800 p-3 items-center">
                <label className="lg:col-span-4 inline-flex items-center gap-2 font-black text-xs text-slate-800 dark:text-slate-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={getBaseWelcomePopup(draft.welcome_popup).autoSlide}
                    onChange={(e) => patchWelcomePopup({ autoSlide: e.target.checked })}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <Play className="w-3.5 h-3.5 text-amber-600" />
                  <span>เปิดเลื่อนสไลด์อัตโนมัติ (Auto Slide)</span>
                </label>

                <div className="lg:col-span-4 flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[11px] text-slate-600 dark:text-slate-300">
                    เปลี่ยนภาพทุก (วินาที):
                  </span>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    value={getBaseWelcomePopup(draft.welcome_popup).slideIntervalSec}
                    onChange={(e) =>
                      patchWelcomePopup({
                        slideIntervalSec: Math.max(2, Math.min(60, Number(e.target.value) || 5)),
                      })
                    }
                    className="w-16 rounded-xl border border-amber-300 dark:border-slate-700 bg-amber-50/50 dark:bg-slate-950 px-2.5 py-1 font-black text-center"
                  />
                  <div className="flex items-center gap-1">
                    {[3, 5, 8, 10, 15].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => patchWelcomePopup({ slideIntervalSec: sec })}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer transition ${
                          getBaseWelcomePopup(draft.welcome_popup).slideIntervalSec === sec
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100'
                        }`}
                      >
                        {sec}วิ
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-4 flex items-center gap-1.5">
                  <input
                    value={newSlideUrl}
                    onChange={(e) => setNewSlideUrl(e.target.value)}
                    placeholder="หรือวาง URL รูปภาพสไลด์..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={handleAddWelcomeSlideByUrl}
                    disabled={!newSlideUrl.trim()}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-black text-[11px] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    + เพิ่มภาพ
                  </button>
                </div>
              </div>

              {/* Slides List */}
              {getBaseWelcomePopup(draft.welcome_popup).slides.length === 0 ? (
                <div className="rounded-xl border border-dashed border-amber-300 dark:border-slate-700 p-4 text-center text-[11px] text-slate-500">
                  ยังไม่มีภาพสไลด์ (ป๊อปอัปจะแสดงข้อมูลผู้จัดทำและลิงก์ด่วนตามปกติ · หากเพิ่มภาพสไลด์อย่างน้อย 1 ภาพ แถบสไลด์จะปรากฏอัตโนมัติบนป๊อปอัป!)
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {getBaseWelcomePopup(draft.welcome_popup).slides.map((sl, idx, arr) => (
                    <div
                      key={sl.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex gap-3"
                    >
                      <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0 relative">
                        <img
                          src={sl.imageUrl}
                          alt={sl.titleTh || `สไลด์ที่ ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[9px] font-black">
                          #{idx + 1}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <input
                            value={sl.titleTh || ''}
                            onChange={(e) => handleUpdateSlide(sl.id, { titleTh: e.target.value })}
                            placeholder="หัวข้อภาพสไลด์ (ไม่บังคับ)"
                            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] font-bold"
                          />
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSlide(idx, -1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-35 cursor-pointer"
                            title="เลื่อนขึ้น"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => handleMoveSlide(idx, 1)}
                            className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-35 cursor-pointer"
                            title="เลื่อนลง"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveSlide(sl.id)}
                            className="p-1 rounded bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="ลบภาพสไลด์นี้"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <input
                          value={sl.captionTh || ''}
                          onChange={(e) => handleUpdateSlide(sl.id, { captionTh: e.target.value })}
                          placeholder="คำบรรยายใต้ภาพ (ไม่บังคับ)"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px]"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            value={sl.linkUrl || ''}
                            onChange={(e) => handleUpdateSlide(sl.id, { linkUrl: e.target.value })}
                            placeholder="ลิงก์เมื่อคลิกภาพ เช่น /talent-kiosk หรือ https://..."
                            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[10.5px] font-mono"
                          />
                          <label className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(sl.openInNewTab)}
                              onChange={(e) =>
                                handleUpdateSlide(sl.id, { openInNewTab: e.target.checked })
                              }
                              className="w-3 h-3 accent-amber-600"
                            />
                            <span>แท็บใหม่</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <WelcomeIntroModal
              open={previewWelcomeOpen}
              previewMode
              overrideConfig={getBaseWelcomePopup(draft.welcome_popup)}
              onClose={() => setPreviewWelcomeOpen(false)}
              onEnterWebsite={() => setPreviewWelcomeOpen(false)}
              onGoToTeacherLogin={() => setPreviewWelcomeOpen(false)}
              onNavigatePublic={(url, newTab) => {
                setPreviewWelcomeOpen(false);
                if (newTab || /^https?:\/\//i.test(url)) {
                  window.open(url, '_blank', 'noopener,noreferrer');
                } else if (onNavigate) {
                  onNavigate(url);
                }
              }}
            />
          </div>

          {/* ============================================================== */}
          {/* 2ND POPUP WINDOW MANAGER: PER-MENU / PER-TASK PHOTO SLIDE      */}
          {/* ============================================================== */}
          <div
            data-testid="cms-photo-slide-popups-panel"
            className="lg:col-span-12 rounded-[24px] border border-sky-200/80 dark:border-sky-900 bg-gradient-to-br from-sky-50/50 via-white to-indigo-50/40 dark:from-slate-900 dark:to-sky-950/25 p-5 space-y-4 shadow-xs"
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-[10.5px] font-black mb-1">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
                    หน้าต่างป๊อปอัปที่ 2 · Photo Slide ประชาสัมพันธ์เฉพาะเมนู / เฉพาะงาน
                  </div>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    จัดการป๊อปอัปสไลด์รูปภาพเพิ่มเติม (แสดงต่อจากป๊อปอัปข้อความ หรือเปิดเฉพาะเมนูที่เลือก)
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    สร้างหน้าต่างป๊อปอัปแบบ Photo Slide แยกเป็นรายเมนูได้อิสระ เช่น หน้าแรก (เด้งเป็นหน้าต่างที่ 2 หลังปิดป๊อปอัปข้อความ), คลังนวัตกรรม (<code>/showcase</code>), Smart Farm (<code>/smart-farm</code>), งานออมเงิน, งานพัสดุ ฯลฯ
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="cms-add-photo-popup-btn"
                  onClick={() => handleAddPhotoSlidePopup()}
                  className="px-4 py-2 rounded-full bg-gradient-to-r from-[#007AFF] to-[#5856D6] hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" /> เพิ่มหน้าต่าง Photo Slide ใหม่
                </button>
              </div>

              {/* Quick Preset Buttons by Task/Menu */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-slate-500">เพิ่มด่วนตามเมนู:</span>
                {[
                  {
                    label: '+ หน้าแรก (หน้าต่างที่ 2)',
                    titleTh: 'ภาพกิจกรรมเด่นโรงเรียนบ้านหาดเค็ด',
                    subtitleTh: 'แสดงต่อทันทีหลังปิดป๊อปอัปข้อความต้อนรับหลัก',
                    targetRoute: '/',
                    matchMode: 'EXACT' as const,
                  },
                  {
                    label: '+ คลังนวัตกรรม (/showcase)',
                    titleTh: 'ประชาสัมพันธ์ผลงานนวัตกรรม & สื่อการเรียน',
                    subtitleTh: 'เปิดแสดงให้ผู้เยี่ยมชมทั่วไปบนหน้าคลังนวัตกรรมสาธารณะ',
                    targetRoute: '/showcase',
                    matchMode: 'EXACT' as const,
                  },
                  {
                    label: '+ Smart Farm IoT (/smart-farm)',
                    titleTh: 'ภาพความคืบหน้าแปลงผัก IoT ม.3',
                    subtitleTh: 'แสดงเมื่อเข้าหน้าแดชบอร์ด Smart Farm',
                    targetRoute: '/smart-farm',
                    matchMode: 'EXACT' as const,
                  },
                  {
                    label: '+ งานธุรการชั้นเรียน',
                    titleTh: 'ประกาศและภาพกิจกรรมงานธุรการชั้นเรียน',
                    subtitleTh: 'แสดงในเมนูงานธุรการชั้นเรียน',
                    targetRoute: '/classroom',
                    matchMode: 'PREFIX' as const,
                  },
                  {
                    label: '+ งานพัสดุ & e-GP',
                    titleTh: 'แจ้งเตือนแนวปฏิบัติงานพัสดุ สพฐ.',
                    subtitleTh: 'แสดงเฉพาะเมนูงานพัสดุและครุภัณฑ์',
                    targetRoute: '/procurement',
                    matchMode: 'PREFIX' as const,
                  },
                ].map((pr) => (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => handleAddPhotoSlidePopup(pr)}
                    className="whitespace-nowrap px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-800 hover:border-indigo-400 text-sky-800 dark:text-sky-200 font-bold text-[11px] cursor-pointer transition"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            {getPhotoSlidePopups().length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sky-300 dark:border-slate-700 bg-white/70 dark:bg-slate-950/50 p-6 text-center text-xs text-slate-500">
                ยังไม่มีหน้าต่างป๊อปอัป Photo Slide เพิ่มเติม — กดปุ่ม &ldquo;+ เพิ่มหน้าต่าง Photo Slide ใหม่&rdquo; หรือเลือกจากปุ่มเพิ่มด่วนด้านบนเมื่อต้องการแสดงสไลด์ภาพเพิ่มเติมเฉพาะงาน/เฉพาะเมนู
              </div>
            ) : (
              <div className="space-y-4">
                {getPhotoSlidePopups().map((rule, ruleIdx) => {
                  const isKnownRoute = PHOTO_SLIDE_TARGET_ROUTES.some(
                    (r) => r.route === rule.targetRoute
                  );
                  return (
                    <div
                      key={rule.id}
                      data-testid={`cms-photo-popup-rule-${ruleIdx}`}
                      className={`rounded-2xl border p-4 space-y-3.5 transition ${
                        rule.enabled
                          ? 'border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 opacity-75'
                      }`}
                    >
                      {/* Rule Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-[10px] font-black">
                            หน้าต่างที่ 2 · #{ruleIdx + 1}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-mono text-[10.5px] font-bold">
                            {rule.targetRoute} ({rule.matchMode === 'PREFIX' ? 'รวมหน้าย่อย' : 'เฉพาะหน้านี้'})
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {rule.slides.length} ภาพสไลด์
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-black text-[11px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={(e) =>
                                handleUpdatePhotoSlidePopup(rule.id, { enabled: e.target.checked })
                              }
                              className="w-3.5 h-3.5 accent-emerald-600"
                            />
                            <span className={rule.enabled ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'}>
                              {rule.enabled ? 'เปิดแสดงผล' : 'ปิดไว้'}
                            </span>
                          </label>

                          <button
                            type="button"
                            data-testid={`cms-preview-photo-popup-btn-${ruleIdx}`}
                            disabled={rule.slides.length === 0}
                            onClick={() => setPreviewPhotoPopupRule(rule)}
                            className="px-3 py-1 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Eye className="w-3 h-3" /> ดูตัวอย่างหน้าต่างที่ 2
                          </button>

                          <button
                            type="button"
                            onClick={() => handleRemovePhotoSlidePopup(rule.id)}
                            className="p-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="ลบชุดป๊อปอัปนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Rule Config Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <label className="sm:col-span-5 space-y-1">
                          <span className="font-bold">เลือกเมนู/หน้าที่ต้องการให้แสดงผล</span>
                          <select
                            value={isKnownRoute ? rule.targetRoute : '__CUSTOM__'}
                            onChange={(e) => {
                              if (e.target.value !== '__CUSTOM__') {
                                handleUpdatePhotoSlidePopup(rule.id, {
                                  targetRoute: e.target.value,
                                });
                              }
                            }}
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-bold"
                          >
                            {PHOTO_SLIDE_TARGET_ROUTES.map((rt) => (
                              <option key={rt.route} value={rt.route}>
                                [{rt.group}] {rt.labelTh}
                              </option>
                            ))}
                            <option value="__CUSTOM__">กำหนดเส้นทางเมนูเอง (Custom Path)</option>
                          </select>
                        </label>

                        <label className="sm:col-span-3 space-y-1">
                          <span className="font-bold">เส้นทาง Route Path</span>
                          <input
                            value={rule.targetRoute}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, { targetRoute: e.target.value })
                            }
                            placeholder="/showcase หรือ /classroom/savings"
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono text-[11px]"
                          />
                        </label>

                        <label className="sm:col-span-2 space-y-1">
                          <span className="font-bold">ขอบเขตการแสดง</span>
                          <select
                            value={rule.matchMode}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, {
                                matchMode: e.target.value as 'EXACT' | 'PREFIX',
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-bold"
                          >
                            <option value="EXACT">เฉพาะหน้านี้</option>
                            <option value="PREFIX">รวมทุกหน้าย่อย</option>
                          </select>
                        </label>

                        <label className="sm:col-span-2 space-y-1">
                          <span className="font-bold">ความถี่การเด้ง</span>
                          <select
                            value={rule.dismissMode}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, {
                                dismissMode: e.target.value as 'ONCE_PER_DAY' | 'ALWAYS',
                              })
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-bold"
                          >
                            <option value="ONCE_PER_DAY">ติ๊กปิดได้ 1 วัน</option>
                            <option value="ALWAYS">แสดงทุกครั้ง</option>
                          </select>
                        </label>

                        <label className="sm:col-span-4 space-y-1">
                          <span className="font-bold">หัวข้อหน้าต่าง Photo Slide *</span>
                          <input
                            value={rule.titleTh}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, { titleTh: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                          />
                        </label>

                        <label className="sm:col-span-4 space-y-1">
                          <span className="font-bold">คำบรรยายรอง (Subtitle)</span>
                          <input
                            value={rule.subtitleTh || ''}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, { subtitleTh: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                          />
                        </label>

                        <label className="sm:col-span-4 space-y-1">
                          <span className="font-bold">ป้ายหัวมุม (Badge)</span>
                          <input
                            value={rule.badgeText || ''}
                            onChange={(e) =>
                              handleUpdatePhotoSlidePopup(rule.id, { badgeText: e.target.value })
                            }
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                          />
                        </label>
                      </div>

                      {/* Auto-Slide Controls + Upload / Add URL Bar */}
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule.autoSlide}
                              onChange={(e) =>
                                handleUpdatePhotoSlidePopup(rule.id, { autoSlide: e.target.checked })
                              }
                              className="w-3.5 h-3.5 accent-indigo-600"
                            />
                            Auto Slide
                          </label>
                          <div className="flex items-center gap-1">
                            {[3, 5, 8, 10, 15].map((sec) => (
                              <button
                                key={sec}
                                type="button"
                                onClick={() =>
                                  handleUpdatePhotoSlidePopup(rule.id, { slideIntervalSec: sec })
                                }
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-black cursor-pointer ${
                                  rule.slideIntervalSec === sec
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {sec}วิ
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end min-w-[240px]">
                          <input
                            data-testid={`cms-photo-popup-url-input-${ruleIdx}`}
                            value={photoSlideUrlByRule[rule.id] || ''}
                            onChange={(e) =>
                              setPhotoSlideUrlByRule((prev) => ({
                                ...prev,
                                [rule.id]: e.target.value,
                              }))
                            }
                            placeholder="วาง URL รูปภาพสไลด์..."
                            className="flex-1 min-w-[160px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px]"
                          />
                          <button
                            type="button"
                            data-testid={`cms-photo-popup-add-url-btn-${ruleIdx}`}
                            disabled={!(photoSlideUrlByRule[rule.id] || '').trim()}
                            onClick={() => handleAddUrlSlideToPhotoPopup(rule.id)}
                            className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-black text-[11px] disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            + เพิ่ม URL ภาพ
                          </button>
                          <label className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingField === `photo_popup_${rule.id}`
                                ? 'กำลังอัปโหลด...'
                                : 'อัปโหลดภาพ'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              className="hidden"
                              onChange={(e) => handleUploadSlideToPhotoPopup(rule.id, e)}
                            />
                          </label>
                        </div>
                      </div>

                      {/* Slides Inside This Rule */}
                      {rule.slides.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-3 text-center text-[11px] text-slate-400">
                          ยังไม่มีภาพในชุดสไลด์นี้ — กรุณาอัปโหลดรูปภาพหรือวาง URL รูปภาพอย่างน้อย 1 รูปเพื่อให้หน้าต่างที่ 2 แสดงผล
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {rule.slides.map((sl, sIdx) => (
                            <div
                              key={sl.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-2.5 flex gap-2.5"
                            >
                              <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-200 shrink-0 relative">
                                <img
                                  src={sl.imageUrl}
                                  alt={sl.titleTh || `ภาพ ${sIdx + 1}`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-black/70 text-white text-[9px] font-black">
                                  #{sIdx + 1}
                                </span>
                              </div>
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center gap-1">
                                  <input
                                    value={sl.titleTh || ''}
                                    onChange={(e) =>
                                      handleUpdatePhotoSlidePopup(rule.id, {
                                        slides: rule.slides.map((x) =>
                                          x.id === sl.id ? { ...x, titleTh: e.target.value } : x
                                        ),
                                      })
                                    }
                                    placeholder="หัวข้อภาพ (ไม่บังคับ)"
                                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-bold"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePhotoSlidePopup(rule.id, {
                                        slides: rule.slides.filter((x) => x.id !== sl.id),
                                      })
                                    }
                                    className="p-1 rounded bg-rose-50 text-rose-600 cursor-pointer"
                                    title="ลบภาพนี้"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                                <input
                                  value={sl.captionTh || ''}
                                  onChange={(e) =>
                                    handleUpdatePhotoSlidePopup(rule.id, {
                                      slides: rule.slides.map((x) =>
                                        x.id === sl.id ? { ...x, captionTh: e.target.value } : x
                                      ),
                                    })
                                  }
                                  placeholder="คำบรรยายใต้ภาพ"
                                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[10.5px]"
                                />
                                <input
                                  value={sl.linkUrl || ''}
                                  onChange={(e) =>
                                    handleUpdatePhotoSlidePopup(rule.id, {
                                      slides: rule.slides.map((x) =>
                                        x.id === sl.id ? { ...x, linkUrl: e.target.value } : x
                                      ),
                                    })
                                  }
                                  placeholder="ลิงก์เมื่อคลิกภาพ (ไม่บังคับ)"
                                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[10px] font-mono"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <PhotoSlidePopupModal
              open={Boolean(previewPhotoPopupRule)}
              rule={previewPhotoPopupRule}
              previewMode
              onClose={() => setPreviewPhotoPopupRule(null)}
            />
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="font-bold">มุมมองเริ่มต้นของคลังนวัตกรรม (สาธารณะ)</span>
                  <select
                    data-testid="cms-showcase-default-view-select"
                    value={draft.header_config.showcaseDefaultView || 'IOS_ICONS'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: {
                          ...draft.header_config,
                          showcaseDefaultView: e.target.value as 'IOS_ICONS' | 'FLAT_CARDS',
                        },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  >
                    <option value="IOS_ICONS">ไอคอน iOS (สไตล์หน้าจอ iPhone)</option>
                    <option value="FLAT_CARDS">แฟลตการ์ด iOS (Flat Glass Cards)</option>
                  </select>
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer self-end">
                  <span className="font-bold">รวมเมนูสาธารณะจาก Menu Builder ด้วย</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.header_config.showSystemPublicMenus)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        header_config: {
                          ...draft.header_config,
                          showSystemPublicMenus: e.target.checked,
                        },
                      })
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* FULL-WIDTH: SUPER ADMIN HEADER MENU MANAGER (header_config.headerMenus) */}
          {(() => {
            const headerMenus: HeaderNavMenuItem[] = Array.isArray(draft.header_config.headerMenus)
              ? draft.header_config.headerMenus
              : DEFAULT_HEADER_NAV_MENUS.map((m) => ({ ...m }));

            const setHeaderMenus = (nextMenus: HeaderNavMenuItem[]) => {
              setDraft((prev) => ({
                ...prev,
                header_config: {
                  ...prev.header_config,
                  headerMenus: nextMenus,
                },
              }));
            };

            const addHeaderMenuPreset = (preset: Omit<HeaderNavMenuItem, 'id' | 'enabled'>) => {
              setHeaderMenus([
                ...headerMenus,
                {
                  id: `hdr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                  enabled: true,
                  ...preset,
                },
              ]);
            };

            const updateHeaderMenu = (id: string, patch: Partial<HeaderNavMenuItem>) => {
              setHeaderMenus(headerMenus.map((m) => (m.id === id ? { ...m, ...patch } : m)));
            };

            const moveHeaderMenu = (idx: number, dir: -1 | 1) => {
              const target = idx + dir;
              if (target < 0 || target >= headerMenus.length) return;
              const copy = [...headerMenus];
              const tmp = copy[idx];
              copy[idx] = copy[target];
              copy[target] = tmp;
              setHeaderMenus(copy);
            };

            return (
              <div
                data-testid="cms-header-menus-editor"
                className="lg:col-span-12 rounded-[24px] border border-indigo-200/80 dark:border-indigo-900 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xs"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
                        <Layout className="w-4 h-4 text-indigo-600" />
                        จัดการเมนูแถบหัวเว็บสาธารณะ (header_config · เลือกเปิด/ปิด เพิ่ม แก้ไขเมนูได้อิสระ)
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Super Admin สามารถติ๊กเลือกกำหนดได้ว่าจะให้แสดงเมนูใดบ้างบนหัวเว็บหน้าสาธารณะ (<code>/showcase</code>) และเพิ่มลิงก์ภายนอกหรือเมนูระบบได้ไม่จำกัด (สูงสุด 20 เมนู)
                      </p>
                    </div>
                  </div>

                  {/* Quick-Add Header Menu Presets */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'คลังนวัตกรรม & สื่อเรียน',
                          url: '/showcase',
                          iconName: 'LayoutGrid',
                          badgeText: 'สาธารณะ',
                          colorTheme: 'indigo',
                          openInNewTab: false,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> คลังนวัตกรรม
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'วัดแวว 8 ด้าน สพฐ.',
                          url: '/talent-kiosk',
                          iconName: 'Sparkles',
                          badgeText: '',
                          colorTheme: 'violet',
                          openInNewTab: false,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-violet-600 hover:bg-violet-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> วัดแวว 8 ด้าน
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'Smart Farm IoT ม.3',
                          url: '/smart-farm',
                          iconName: 'Sprout',
                          badgeText: 'LIVE',
                          colorTheme: 'emerald',
                          openInNewTab: false,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Smart Farm IoT ม.3
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'สุ่มคริสต์มาส & กิจกรรม',
                          url: '/randomizer',
                          iconName: 'Gift',
                          badgeText: 'XMAS',
                          colorTheme: 'rose',
                          openInNewTab: false,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> สุ่มคริสต์มาสบ้านหาดเค็ด
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'น้องลิ้นจี่ AI',
                          url: '/lychee',
                          iconName: 'Bot',
                          badgeText: '',
                          colorTheme: 'rose',
                          openInNewTab: true,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> น้องลิ้นจี่ AI
                    </button>
                    <button
                      type="button"
                      data-testid="cms-add-custom-header-menu-btn"
                      onClick={() =>
                        addHeaderMenuPreset({
                          labelTh: 'ลิงก์ภายนอกใหม่',
                          url: 'https://',
                          iconName: 'ExternalLink',
                          badgeText: '',
                          colorTheme: 'sky',
                          openInNewTab: true,
                        })
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-slate-900 dark:bg-sky-600 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> เพิ่มเมนู / ลิงก์ภายนอก
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setHeaderMenus(DEFAULT_HEADER_NAV_MENUS.map((m) => ({ ...m })))
                      }
                      className="whitespace-nowrap px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-black text-[11px] cursor-pointer hover:bg-indigo-50"
                    >
                      รีเซ็ตเมนูมาตรฐาน
                    </button>
                  </div>
                </div>

                {/* Live Preview Strip */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-[10.5px] font-black text-slate-500">
                    ตัวอย่างเมนูหัวเว็บที่จะแสดงผลจริง ({headerMenus.filter((m) => m.enabled).length} เมนูที่เปิดแสดง):
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {headerMenus
                      .filter((m) => m.enabled)
                      .map((m) => (
                        <span
                          key={m.id}
                          className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-extrabold text-[11px] inline-flex items-center gap-1.5 shadow-2xs"
                        >
                          <DynamicLucideIcon name={m.iconName} className="w-3.5 h-3.5 text-indigo-600" />
                          <span>{m.labelTh}</span>
                          {m.badgeText && (
                            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black">
                              {m.badgeText}
                            </span>
                          )}
                          {m.openInNewTab && <ExternalLink className="w-3 h-3 text-slate-400" />}
                        </span>
                      ))}
                    {headerMenus.filter((m) => m.enabled).length === 0 && (
                      <span className="text-[11px] text-slate-400">
                        (ไม่ได้เปิดแสดงเมนูหัวเว็บ — แสดงเฉพาะโลโก้และปุ่มเข้าสู่ระบบ)
                      </span>
                    )}
                  </div>
                </div>

                {/* Editable Menu Rows */}
                <div className="space-y-2.5">
                  {headerMenus.map((m, idx) => (
                    <div
                      key={m.id}
                      data-testid={`cms-header-menu-row-${idx}`}
                      className={`rounded-2xl border p-3 transition ${
                        m.enabled
                          ? 'border-indigo-200/80 dark:border-slate-700 bg-white dark:bg-slate-950'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 opacity-70'
                      }`}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                        <div className="md:col-span-2 flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 font-black cursor-pointer">
                            <input
                              type="checkbox"
                              checked={m.enabled}
                              onChange={(e) => updateHeaderMenu(m.id, { enabled: e.target.checked })}
                              className="w-4 h-4 accent-indigo-600"
                            />
                            <span className={m.enabled ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-400'}>
                              {m.enabled ? 'แสดง' : 'ซ่อน'}
                            </span>
                          </label>
                          <div className="flex items-center gap-0.5 ml-auto md:ml-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveHeaderMenu(idx, -1)}
                              className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                              title="เลื่อนขึ้น"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === headerMenus.length - 1}
                              onClick={() => moveHeaderMenu(idx, 1)}
                              className="p-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-30 cursor-pointer"
                              title="เลื่อนลง"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <input
                          value={m.labelTh}
                          onChange={(e) => updateHeaderMenu(m.id, { labelTh: e.target.value })}
                          placeholder="ชื่อเมนูที่แสดงบนหัวเว็บ"
                          className="md:col-span-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold"
                        />

                        <input
                          value={m.url}
                          onChange={(e) => updateHeaderMenu(m.id, { url: e.target.value })}
                          placeholder="/showcase หรือ https://..."
                          className="md:col-span-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-[11px]"
                        />

                        <select
                          value={m.iconName}
                          onChange={(e) => updateHeaderMenu(m.id, { iconName: e.target.value })}
                          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-semibold"
                        >
                          {IOS_APP_ICON_CHOICES.map((ic) => (
                            <option key={ic} value={ic}>
                              {ic}
                            </option>
                          ))}
                          <option value="LayoutGrid">LayoutGrid</option>
                          <option value="Home">Home</option>
                        </select>

                        <div className="md:col-span-2 flex items-center justify-between gap-1.5">
                          <label className="inline-flex items-center gap-1 text-[10.5px] font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={m.openInNewTab}
                              onChange={(e) =>
                                updateHeaderMenu(m.id, { openInNewTab: e.target.checked })
                              }
                              className="w-3.5 h-3.5 accent-indigo-600"
                            />
                            แท็บใหม่
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setHeaderMenus(headerMenus.filter((item) => item.id !== m.id))
                            }
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="ลบเมนูนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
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
          {/* Super Admin System Default View Switcher for Innovation Showcase */}
          <div
            data-testid="cms-contents-default-view-card"
            className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900 bg-gradient-to-r from-indigo-50/70 via-white to-sky-50/70 dark:from-slate-900 dark:to-indigo-950/30 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs"
          >
            <div className="space-y-0.5">
              <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                ตั้งค่าการแสดงผลเริ่มต้นของคลังนวัตกรรม (System Default View · Super Admin)
              </div>
              <p className="text-[11px] text-slate-500">
                เลือกได้ว่าจะให้ผู้ใช้งานทั่วไปและคุณครูเปิดหน้าคลังนวัตกรรม (<code>/showcase</code> &amp; <code>/innovation</code>) มาเจอแบบ <b>ไอคอน iOS</b> หรือ <b>แฟลตการ์ด</b> เป็นค่าเริ่มต้นของระบบ (บันทึกทันที)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="cms-set-default-ios-icons-btn"
                disabled={quickUpdateShowcaseDefaultView.isPending}
                onClick={() => quickUpdateShowcaseDefaultView.mutate('IOS_ICONS')}
                className={`px-4 py-2 rounded-2xl border font-black text-xs inline-flex items-center gap-1.5 transition cursor-pointer ${
                  (draft.header_config.showcaseDefaultView || 'IOS_ICONS') === 'IOS_ICONS'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                <Layout className="w-3.5 h-3.5" />
                ไอคอน iOS (iPhone)
                {(draft.header_config.showcaseDefaultView || 'IOS_ICONS') === 'IOS_ICONS' && ' ✓'}
              </button>
              <button
                type="button"
                data-testid="cms-set-default-flat-cards-btn"
                disabled={quickUpdateShowcaseDefaultView.isPending}
                onClick={() => quickUpdateShowcaseDefaultView.mutate('FLAT_CARDS')}
                className={`px-4 py-2 rounded-2xl border font-black text-xs inline-flex items-center gap-1.5 transition cursor-pointer ${
                  draft.header_config.showcaseDefaultView === 'FLAT_CARDS'
                    ? 'bg-sky-600 text-white border-sky-600 shadow-md'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                }`}
              >
                <Newspaper className="w-3.5 h-3.5" />
                แฟลตการ์ด (Flat Cards)
                {draft.header_config.showcaseDefaultView === 'FLAT_CARDS' && ' ✓'}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { code: 'ALL', label: `ทั้งหมด (${allContents.length})` },
                  { code: 'INNOVATION_APP', label: 'แอป/ลิงก์คลังนวัตกรรม iOS' },
                  { code: 'QUICK_LINK', label: 'ลิงก์ด่วน' },
                  { code: 'HERO_SLIDE', label: 'Hero Slide' },
                  { code: 'NEWS', label: 'ข่าวประชาสัมพันธ์' },
                  { code: 'ANNOUNCEMENT', label: 'ประกาศสำคัญ' },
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
                            icon_name: item.icon_name || 'Globe',
                            icon_gradient: item.icon_gradient || 'ios-blue',
                            display_style: item.display_style || 'BOTH',
                            badge_text: item.badge_text || '',
                            category_tag: item.category_tag || '',
                            open_in_new_tab: item.open_in_new_tab ?? /^https?:\/\//i.test(item.action_url || ''),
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
                    <option value="INNOVATION_APP">INNOVATION_APP (แอป / ลิงก์คลังนวัตกรรม iOS)</option>
                    <option value="QUICK_LINK">QUICK_LINK (ลิงก์ด่วน / ลิงก์ภายนอก iOS)</option>
                    <option value="HERO_SLIDE">HERO_SLIDE (สไลด์หน้าแรก)</option>
                    <option value="NEWS">NEWS (ข่าวประชาสัมพันธ์)</option>
                    <option value="ANNOUNCEMENT">ANNOUNCEMENT (ประกาศสำคัญ)</option>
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

              {(contentForm.content_type === 'INNOVATION_APP' ||
                contentForm.content_type === 'QUICK_LINK') && (
                <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900 bg-sky-50/50 dark:bg-sky-950/20 p-3.5 space-y-3">
                  <div className="font-black text-sky-900 dark:text-sky-200 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-sky-600" />
                    ตั้งค่าสไตล์ไอคอน iOS &amp; แฟลตการ์ด (แสดงผลบนหน้าคลังนวัตกรรมสาธารณะทันที)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1">
                      <span className="font-bold">สัญลักษณ์ไอคอน</span>
                      <select
                        value={contentForm.icon_name}
                        onChange={(e) =>
                          setContentForm({ ...contentForm, icon_name: e.target.value })
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-semibold"
                      >
                        {IOS_APP_ICON_CHOICES.map((ic) => (
                          <option key={ic} value={ic}>
                            {ic}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold">หมวดหมู่ (Category Tag)</span>
                      <input
                        value={contentForm.category_tag}
                        onChange={(e) =>
                          setContentForm({ ...contentForm, category_tag: e.target.value })
                        }
                        placeholder="เช่น สื่อการสอน ป.1 / ลิงก์ภายนอก"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold">ป้ายมุมไอคอน (Badge)</span>
                      <input
                        value={contentForm.badge_text}
                        onChange={(e) =>
                          setContentForm({ ...contentForm, badge_text: e.target.value })
                        }
                        placeholder="เช่น ป.1, NEW, EXT"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {IOS_GRADIENT_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setContentForm({ ...contentForm, icon_gradient: g.id })}
                        className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          contentForm.icon_gradient === g.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded bg-gradient-to-br ${g.bg}`} />
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contentForm.open_in_new_tab}
                    onChange={(e) =>
                      setContentForm({ ...contentForm, open_in_new_tab: e.target.checked })
                    }
                    className="w-4 h-4 accent-sky-600"
                  />
                  เปิดลิงก์ในแท็บใหม่
                </label>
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
