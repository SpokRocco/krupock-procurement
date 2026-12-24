import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type CmsDisplayStyle, type IosIconGradient } from '@obec/shared';
import {
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  LayoutGrid,
  List,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, type CmsPublicContentDto } from '../../lib/apiClient';
import { useSiteSettings } from '../../context/SiteSettingsContext';
import { DynamicLucideIcon } from '../DynamicIcon';
import { uploadImageToGoogleDrive } from '../../services/googleDriveUpload';

export const IOS_GRADIENT_OPTIONS: Array<{
  id: IosIconGradient;
  label: string;
  bg: string;
  glow: string;
  ring: string;
}> = [
  {
    id: 'ios-blue',
    label: 'iOS Blue',
    bg: 'from-[#007AFF] via-[#0A84FF] to-[#5AC8FA]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(0,122,255,0.55)]',
    ring: 'hover:border-sky-400/80',
  },
  {
    id: 'ios-emerald',
    label: 'iOS Green',
    bg: 'from-[#34C759] via-[#10B981] to-[#059669]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(16,185,129,0.55)]',
    ring: 'hover:border-emerald-400/80',
  },
  {
    id: 'ios-orange',
    label: 'iOS Orange',
    bg: 'from-[#FF9500] via-[#FF6B00] to-[#FF3B30]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(255,107,0,0.55)]',
    ring: 'hover:border-orange-400/80',
  },
  {
    id: 'ios-purple',
    label: 'iOS Purple',
    bg: 'from-[#AF52DE] via-[#9333EA] to-[#5856D6]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(147,51,234,0.55)]',
    ring: 'hover:border-purple-400/80',
  },
  {
    id: 'ios-pink',
    label: 'iOS Rose',
    bg: 'from-[#FF2D55] via-[#FF375F] to-[#EC4899]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(255,45,85,0.55)]',
    ring: 'hover:border-rose-400/80',
  },
  {
    id: 'ios-teal',
    label: 'iOS Teal',
    bg: 'from-[#30B0C7] via-[#06B6D4] to-[#0284C7]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(6,182,212,0.55)]',
    ring: 'hover:border-cyan-400/80',
  },
  {
    id: 'ios-amber',
    label: 'iOS Gold',
    bg: 'from-[#FFCC00] via-[#F59E0B] to-[#EA580C]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(245,158,11,0.55)]',
    ring: 'hover:border-amber-400/80',
  },
  {
    id: 'ios-indigo',
    label: 'iOS Indigo',
    bg: 'from-[#5856D6] via-[#4F46E5] to-[#6366F1]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(79,70,229,0.55)]',
    ring: 'hover:border-indigo-400/80',
  },
  {
    id: 'ios-slate',
    label: 'iOS Graphite',
    bg: 'from-[#48484A] via-[#2C2C2E] to-[#1C1C1E]',
    glow: 'shadow-[0_14px_30px_-8px_rgba(30,41,59,0.55)]',
    ring: 'hover:border-slate-500/80',
  },
];

export const IOS_APP_ICON_CHOICES = [
  'Gift',
  'Dices',
  'Snowflake',
  'PartyPopper',
  'Trophy',
  'Keyboard',
  'Sparkles',
  'Sprout',
  'Bot',
  'Globe',
  'BookOpen',
  'Gamepad2',
  'Cpu',
  'Code2',
  'Video',
  'Lightbulb',
  'Microscope',
  'Palette',
  'Music',
  'Rocket',
  'Compass',
  'GraduationCap',
  'Smartphone',
  'Monitor',
  'Award',
  'Star',
  'ExternalLink',
] as const;

export function inferSmartVisualForItem(item: {
  title_th?: string;
  action_url?: string;
  icon_name?: string;
  icon_gradient?: IosIconGradient;
}): { iconName: string; gradient: (typeof IOS_GRADIENT_OPTIONS)[number] } {
  const txt = `${item.title_th || ''} ${item.action_url || ''}`.toLowerCase();
  let iconName = item.icon_name || '';
  let gradId: IosIconGradient | '' = item.icon_gradient || '';

  if (!iconName || iconName === 'Sparkles') {
    if (txt.includes('พิมพ์') || txt.includes('typing') || txt.includes('keyboard')) {
      iconName = 'Keyboard';
      if (!gradId) gradId = 'ios-blue';
    } else if (txt.includes('farm') || txt.includes('รดน้ำ') || txt.includes('iot')) {
      iconName = 'Sprout';
      if (!gradId) gradId = 'ios-emerald';
    } else if (txt.includes('ลิ้นจี่') || txt.includes('lychee') || txt.includes('bot')) {
      iconName = 'Bot';
      if (!gradId) gradId = 'ios-pink';
    } else if (txt.includes('แวว') || txt.includes('talent')) {
      iconName = 'Sparkles';
      if (!gradId) gradId = 'ios-purple';
    } else if (
      txt.includes('คริสต์มาส') ||
      txt.includes('xmas') ||
      txt.includes('random') ||
      txt.includes('สุ่ม')
    ) {
      iconName = 'Gift';
      if (!gradId) gradId = 'ios-pink';
    } else if (txt.includes('เกม') || txt.includes('game') || txt.includes('quiz')) {
      iconName = 'Gamepad2';
      if (!gradId) gradId = 'ios-orange';
    } else if (txt.includes('youtube') || txt.includes('วิดีโอ') || txt.includes('คลิป')) {
      iconName = 'Video';
      if (!gradId) gradId = 'ios-pink';
    } else if (txt.includes('canva') || txt.includes('ศิลป') || txt.includes('ออกแบบ')) {
      iconName = 'Palette';
      if (!gradId) gradId = 'ios-teal';
    } else if (txt.includes('สพฐ') || txt.includes('obec') || txt.includes('nan1')) {
      iconName = 'Globe';
      if (!gradId) gradId = 'ios-amber';
    } else if (!iconName) {
      iconName = /^https?:\/\//i.test(item.action_url || '') ? 'Globe' : 'Sparkles';
    }
  }

  const gradient =
    IOS_GRADIENT_OPTIONS.find((g) => g.id === (gradId || 'ios-indigo')) || IOS_GRADIENT_OPTIONS[7];
  return { iconName: iconName || 'Sparkles', gradient };
}

function extractDomainLabel(url: string): string {
  const clean = (url || '').trim();
  if (!clean) return 'KRUPOCK.COM';
  if (/^https?:\/\//i.test(clean)) {
    try {
      return new URL(clean).hostname.replace(/^www\./, '');
    } catch {
      return clean;
    }
  }
  return `krupock.com${clean.startsWith('/') ? clean : `/${clean}`}`;
}

interface UnifiedIosAppItem {
  id: string;
  title_th: string;
  summary_th: string;
  action_url: string;
  cover_image_url: string;
  icon_name?: string;
  icon_gradient?: IosIconGradient;
  display_style?: CmsDisplayStyle;
  badge_text?: string;
  category_tag?: string;
  open_in_new_tab?: boolean;
  isExternal: boolean;
  isBuiltIn?: boolean;
  rawCmsItem?: CmsPublicContentDto;
}

const BUILTIN_SCHOOL_PUBLIC_APPS: UnifiedIosAppItem[] = [
  {
    id: 'builtin-talent-kiosk',
    title_th: 'วัดแววความสามารถพิเศษ 8 ด้าน',
    summary_th: 'แบบสำรวจแวว สพฐ. สำหรับนักเรียน ป.1–ม.3 มีเสียงอ่านอัตโนมัติ ไม่ต้องล็อกอิน',
    action_url: '/talent-kiosk',
    cover_image_url: '',
    icon_name: 'Sparkles',
    icon_gradient: 'ios-purple',
    badge_text: 'สพฐ.',
    category_tag: 'แอปโรงเรียน',
    open_in_new_tab: false,
    isExternal: false,
    isBuiltIn: true,
  },
  {
    id: 'builtin-smart-farm',
    title_th: 'Smart Farm IoT ม.3',
    summary_th: 'แดชบอร์ดรดน้ำผัก KidBright เรียลไทม์ กราฟวิเคราะห์ 7 วัน & Gemini AI',
    action_url: '/smart-farm',
    cover_image_url: '',
    icon_name: 'Sprout',
    icon_gradient: 'ios-emerald',
    badge_text: 'LIVE',
    category_tag: 'แอปโรงเรียน',
    open_in_new_tab: false,
    isExternal: false,
    isBuiltIn: true,
  },
  {
    id: 'builtin-christmas-randomizer',
    title_th: 'สุ่มคริสต์มาส & กิจกรรม',
    summary_th:
      '14 ฉากคริสต์มาส-ปีใหม่ + วงล้อ กาชาปอง แบ่งกลุ่ม ดึงชื่อนักเรียนบ้านหาดเค็ด & ติ๊กกลุ่มตัวอย่าง ไม่ต้องล็อกอิน',
    action_url: '/randomizer',
    cover_image_url: '',
    icon_name: 'Gift',
    icon_gradient: 'ios-pink',
    badge_text: 'XMAS',
    category_tag: 'แอปโรงเรียน',
    open_in_new_tab: false,
    isExternal: false,
    isBuiltIn: true,
  },
  {
    id: 'builtin-lychee-ai',
    title_th: 'น้องลิ้นจี่ AI โรงเรียน',
    summary_th: 'ผู้ช่วย AI ประจำโรงเรียนบ้านหาดเค็ด ถาม-ตอบข้อมูลและเสียงภาษาไทย 100%',
    action_url: '/lychee',
    cover_image_url: '',
    icon_name: 'Bot',
    icon_gradient: 'ios-pink',
    badge_text: 'AI',
    category_tag: 'แอปโรงเรียน',
    open_in_new_tab: true,
    isExternal: false,
    isBuiltIn: true,
  },
];

interface AppEditorDraft {
  id: string;
  title_th: string;
  summary_th: string;
  action_url: string;
  cover_image_url: string;
  icon_name: string;
  icon_gradient: IosIconGradient;
  display_style: CmsDisplayStyle;
  badge_text: string;
  category_tag: string;
  open_in_new_tab: boolean;
  sort_order: number;
}

const EMPTY_APP_DRAFT: AppEditorDraft = {
  id: '',
  title_th: '',
  summary_th: '',
  action_url: 'https://',
  cover_image_url: '',
  icon_name: 'Globe',
  icon_gradient: 'ios-blue',
  display_style: 'BOTH',
  badge_text: '',
  category_tag: 'ลิงก์ภายนอก',
  open_in_new_tab: true,
  sort_order: 1,
};

export const IosInnovationAppShelf: React.FC<{
  cmsItems: CmsPublicContentDto[];
  defaultView?: 'IOS_ICONS' | 'FLAT_CARDS';
  canManage?: boolean;
  isSuperAdmin?: boolean;
  onNavigateInternal?: (route: string) => void;
}> = ({
  cmsItems,
  defaultView = 'IOS_ICONS',
  canManage = false,
  isSuperAdmin = false,
  onNavigateInternal,
}) => {
  const qc = useQueryClient();
  const { siteSettings, refreshSiteSettings } = useSiteSettings();
  const [viewMode, setViewMode] = useState<'IOS_ICONS' | 'FLAT_CARDS'>(defaultView);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<AppEditorDraft>(EMPTY_APP_DRAFT);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    setViewMode(defaultView);
  }, [defaultView]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const unifiedApps = useMemo<UnifiedIosAppItem[]>(() => {
    const fromCms: UnifiedIosAppItem[] = cmsItems
      .filter((c) => c.is_published !== false)
      .map((c) => {
        const url = (c.action_url || '').trim();
        const isExternal = /^https?:\/\//i.test(url);
        return {
          id: c.id,
          title_th: c.title_th,
          summary_th:
            c.summary_th ||
            (isExternal
              ? `เปิดเว็บไซต์ภายนอก ${extractDomainLabel(url)}`
              : 'สื่อและแหล่งเรียนรู้นวัตกรรมโรงเรียนบ้านหาดเค็ด'),
          action_url: url || '/showcase',
          cover_image_url: c.cover_image_url || '',
          icon_name: c.icon_name,
          icon_gradient: c.icon_gradient,
          display_style: c.display_style || 'BOTH',
          badge_text: c.badge_text || (isExternal ? 'EXT' : ''),
          category_tag: c.category_tag || (isExternal ? 'ลิงก์ภายนอก' : 'สื่อการเรียนรู้'),
          open_in_new_tab: c.open_in_new_tab ?? isExternal,
          isExternal,
          isBuiltIn: false,
          rawCmsItem: c,
        };
      });

    // Deduplicate built-in public apps if admin already created a CMS entry pointing to the same path
    const cmsUrls = new Set(fromCms.map((x) => x.action_url.trim().toLowerCase()));
    const extras = BUILTIN_SCHOOL_PUBLIC_APPS.filter(
      (b) => !cmsUrls.has(b.action_url.trim().toLowerCase())
    );
    return [...fromCms, ...extras];
  }, [cmsItems]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    unifiedApps.forEach((a) => {
      if (a.category_tag) set.add(a.category_tag);
    });
    return ['ALL', ...Array.from(set)];
  }, [unifiedApps]);

  const filteredApps = useMemo(() => {
    if (categoryFilter === 'ALL') return unifiedApps;
    return unifiedApps.filter((a) => a.category_tag === categoryFilter);
  }, [unifiedApps, categoryFilter]);

  const saveAppMutation = useMutation({
    mutationFn: () => {
      const payload = {
        content_type: 'INNOVATION_APP' as const,
        title_th: draft.title_th.trim(),
        summary_th: draft.summary_th.trim(),
        body_html: '',
        cover_image_url: draft.cover_image_url.trim(),
        action_url: draft.action_url.trim(),
        icon_name: draft.icon_name || 'Globe',
        icon_gradient: draft.icon_gradient || 'ios-blue',
        display_style: draft.display_style || 'BOTH',
        badge_text: draft.badge_text.trim(),
        category_tag: draft.category_tag.trim() || 'ลิงก์ภายนอก',
        open_in_new_tab: Boolean(draft.open_in_new_tab),
        sort_order: Number(draft.sort_order) || 1,
        is_pinned: false,
        is_published: true,
      };
      if (draft.id) {
        return apiRequest(`/cms/contents/${draft.id}`, {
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
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['cms-public-bootstrap'] }),
        qc.invalidateQueries({ queryKey: ['cms-admin-contents'] }),
      ]);
      setModalOpen(false);
      setDraft(EMPTY_APP_DRAFT);
      showToast('บันทึกลิงก์/แอปนวัตกรรมลงคลังสาธารณะเรียบร้อย!');
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    },
  });

  const setSystemDefaultViewMutation = useMutation({
    mutationFn: (nextDefault: 'IOS_ICONS' | 'FLAT_CARDS') =>
      apiRequest('/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          header_config: {
            ...siteSettings.header_config,
            showcaseDefaultView: nextDefault,
          },
        }),
      }),
    onSuccess: async (_res, nextDefault) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['cms-admin-settings'] }),
        refreshSiteSettings(),
      ]);
      showToast(
        nextDefault === 'IOS_ICONS'
          ? 'บันทึกค่าเริ่มต้นระบบเป็น "ไอคอน iOS" เรียบร้อย! (ผู้ใช้งานทุกคนจะเห็นมุมมองนี้ทันที)'
          : 'บันทึกค่าเริ่มต้นระบบเป็น "แฟลตการ์ด" เรียบร้อย! (ผู้ใช้งานทุกคนจะเห็นมุมมองนี้ทันที)'
      );
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : 'บันทึกค่าเริ่มต้นระบบไม่สำเร็จ');
    },
  });

  const deleteAppMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/cms/contents/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['cms-public-bootstrap'] }),
        qc.invalidateQueries({ queryKey: ['cms-admin-contents'] }),
      ]);
      showToast('ลบรายการออกจากคลังนวัตกรรมแล้ว');
    },
  });

  const handleOpenApp = (app: UnifiedIosAppItem, e: React.MouseEvent) => {
    const clean = (app.action_url || '').trim();
    if (!clean) return;
    if (app.isExternal || app.open_in_new_tab) {
      e.preventDefault();
      const target = /^https?:\/\//i.test(clean)
        ? clean
        : `${window.location.origin}${clean.startsWith('/') ? clean : `/${clean}`}`;
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    if (onNavigateInternal) {
      e.preventDefault();
      onNavigateInternal(clean.startsWith('/') ? clean : `/${clean}`);
    }
  };

  const openEditModal = (item: CmsPublicContentDto) => {
    const inferred = inferSmartVisualForItem(item);
    setDraft({
      id: item.id,
      title_th: item.title_th,
      summary_th: item.summary_th || '',
      action_url: item.action_url || 'https://',
      cover_image_url: item.cover_image_url || '',
      icon_name: item.icon_name || inferred.iconName,
      icon_gradient: item.icon_gradient || inferred.gradient.id,
      display_style: item.display_style || 'BOTH',
      badge_text: item.badge_text || '',
      category_tag:
        item.category_tag ||
        (/^https?:\/\//i.test(item.action_url || '') ? 'ลิงก์ภายนอก' : 'สื่อการเรียนรู้'),
      open_in_new_tab: item.open_in_new_tab ?? /^https?:\/\//i.test(item.action_url || ''),
      sort_order: item.sort_order ?? 1,
    });
    setModalOpen(true);
  };

  const previewGrad =
    IOS_GRADIENT_OPTIONS.find((g) => g.id === draft.icon_gradient) || IOS_GRADIENT_OPTIONS[0];

  return (
    <section
      id="ios-innovation-apps"
      data-testid="ios-innovation-app-shelf"
      className="space-y-4"
    >
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[90] px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-extrabold shadow-2xl">
          {toast}
        </div>
      )}

      {/* iOS Glass Header Bar + View Mode Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[10.5px] font-black">
            <Sparkles className="w-3 h-3" />
            iOS App Launcher · เปิดใช้งานได้ทันทีโดยไม่ต้องเข้าสู่ระบบ
          </div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            คลังแอปนวัตกรรม สื่อการเรียนรู้ &amp; ลิงก์ภายนอก ({filteredApps.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Authentic Apple iOS Segmented Control */}
          <div
            className="inline-flex items-center p-1 rounded-2xl bg-slate-200/80 dark:bg-slate-800/90 backdrop-blur-md border border-white/60 dark:border-slate-700 shadow-inner text-xs font-extrabold"
            role="tablist"
            aria-label="รูปแบบการแสดงผลคลังนวัตกรรม"
          >
            <button
              type="button"
              role="tab"
              data-testid="ios-view-mode-icons"
              aria-selected={viewMode === 'IOS_ICONS'}
              onClick={() => setViewMode('IOS_ICONS')}
              className={`px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'IOS_ICONS'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 text-indigo-600" />
              <span>ไอคอน iOS</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="ios-view-mode-cards"
              aria-selected={viewMode === 'FLAT_CARDS'}
              onClick={() => setViewMode('FLAT_CARDS')}
              className={`px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'FLAT_CARDS'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5 text-sky-600" />
              <span>แฟลตการ์ด</span>
            </button>
          </div>

          {/* Super Admin 1-Click Set System Default View Control */}
          {isSuperAdmin && (
            <div className="inline-flex items-center gap-1.5">
              {viewMode === defaultView ? (
                <span
                  data-testid="ios-current-default-badge"
                  className="px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-black text-[11px] inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ค่าเริ่มต้นระบบ: {defaultView === 'IOS_ICONS' ? 'ไอคอน iOS' : 'แฟลตการ์ด'}
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="ios-set-system-default-btn"
                  disabled={setSystemDefaultViewMutation.isPending}
                  onClick={() => setSystemDefaultViewMutation.mutate(viewMode)}
                  className="px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 shadow-sm cursor-pointer disabled:opacity-50 transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {setSystemDefaultViewMutation.isPending
                    ? 'กำลังบันทึก...'
                    : `ตั้ง "${viewMode === 'IOS_ICONS' ? 'ไอคอน iOS' : 'แฟลตการ์ด'}" เป็นค่าเริ่มต้นระบบ`}
                </button>
              )}
            </div>
          )}

          {canManage && (
            <button
              type="button"
              data-testid="ios-add-external-app-btn"
              onClick={() => {
                setDraft({ ...EMPTY_APP_DRAFT, sort_order: cmsItems.length + 1 });
                setModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-full bg-gradient-to-r from-[#007AFF] to-[#5856D6] hover:brightness-110 text-white font-black text-xs inline-flex items-center gap-1.5 shadow-md cursor-pointer transition"
            >
              <Plus className="w-4 h-4" /> เพิ่มลิงก์ภายนอก / แอป iOS
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      {categories.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 rounded-full font-extrabold transition cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                  : 'bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
              }`}
            >
              {cat === 'ALL' ? `ทั้งหมด (${unifiedApps.length})` : cat}
            </button>
          ))}
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 1: APPLE iOS iPHONE SPRINGBOARD APP ICON GRID                */}
      {/* ================================================================= */}
      {viewMode === 'IOS_ICONS' && (
        <div
          data-testid="ios-icons-grid"
          className="relative overflow-hidden rounded-[34px] border border-white/80 dark:border-slate-800 bg-gradient-to-br from-sky-50/90 via-white/80 to-indigo-50/90 dark:from-slate-900/95 dark:via-slate-900/90 dark:to-indigo-950/60 backdrop-blur-2xl p-5 sm:p-7 shadow-[0_24px_60px_-24px_rgba(79,70,229,0.28)]"
        >
          {/* Ambient iOS Wallpaper Glow Orbs */}
          <div className="pointer-events-none absolute -top-24 -left-16 w-64 h-64 rounded-full bg-sky-300/25 dark:bg-sky-600/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full bg-violet-300/25 dark:bg-violet-600/15 blur-3xl" />

          <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-4 gap-y-6">
            {filteredApps.map((app) => {
              const { iconName, gradient } = inferSmartVisualForItem(app);
              const isHovered = hoveredId === app.id;
              return (
                <div
                  key={app.id}
                  className="relative flex flex-col items-center group"
                  onMouseEnter={() => setHoveredId(app.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === app.id ? null : prev))}
                >
                  {/* Floating iOS Mouseover Tooltip Card */}
                  <AnimatePresence>
                    {isHovered && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.95 }}
                        transition={{ duration: 0.16 }}
                        className="pointer-events-none hidden sm:block absolute -top-24 left-1/2 -translate-x-1/2 z-30 w-56 rounded-2xl bg-slate-900/92 dark:bg-white/95 text-white dark:text-slate-900 px-3 py-2.5 shadow-2xl backdrop-blur-xl border border-white/15"
                      >
                        <div className="font-black text-[11px] leading-snug line-clamp-1">
                          {app.title_th}
                        </div>
                        <p className="text-[10px] text-slate-300 dark:text-slate-600 line-clamp-2 mt-0.5 leading-relaxed">
                          {app.summary_th}
                        </p>
                        <div className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-mono font-bold text-sky-300 dark:text-indigo-600">
                          <Globe className="w-2.5 h-2.5" />
                          <span className="truncate max-w-[175px]">
                            {extractDomainLabel(app.action_url)}
                          </span>
                          {app.isExternal && <ArrowUpRight className="w-2.5 h-2.5 shrink-0" />}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Admin Quick Edit/Delete Pills on Hover (CMS items only) */}
                  {canManage && app.rawCmsItem && (
                    <div className="absolute -top-2 right-1 z-20 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        title="แก้ไขแอปนี้"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(app.rawCmsItem!);
                        }}
                        className="w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 shadow-md flex items-center justify-center cursor-pointer hover:scale-110 transition"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="ลบแอปนี้"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`ต้องการลบ "${app.title_th}" ออกจากคลังหรือไม่?`)) {
                            deleteAppMutation.mutate(app.rawCmsItem!.id);
                          }
                        }}
                        className="w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-rose-200 text-rose-600 shadow-md flex items-center justify-center cursor-pointer hover:scale-110 transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  <motion.a
                    href={app.action_url}
                    target={app.isExternal || app.open_in_new_tab ? '_blank' : undefined}
                    rel={app.isExternal || app.open_in_new_tab ? 'noopener noreferrer' : undefined}
                    onClick={(e) => handleOpenApp(app, e)}
                    whileHover={{ y: -9, scale: 1.09 }}
                    whileTap={{ scale: 0.93 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 22 }}
                    data-testid={`ios-app-icon-${app.id}`}
                    className="flex flex-col items-center gap-2.5 w-full cursor-pointer focus:outline-none"
                  >
                    {/* Authentic Apple iOS Squircle Icon */}
                    <div className="relative">
                      <div
                        className={`relative w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] rounded-[22px] sm:rounded-[24px] bg-gradient-to-br ${gradient.bg} ${gradient.glow} flex items-center justify-center overflow-hidden ring-1 ring-white/40 transition-shadow duration-300 group-hover:ring-2 group-hover:ring-white/80`}
                        style={{
                          boxShadow:
                            'inset 0 1.5px 1px rgba(255,255,255,0.48), inset 0 -2px 4px rgba(0,0,0,0.16), 0 14px 28px -10px rgba(15,23,42,0.35)',
                        }}
                      >
                        {/* Glossy Apple Top Specular Reflection */}
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
                        {/* Mouseover Light Shimmer */}
                        <div className="pointer-events-none absolute -inset-full bg-gradient-to-tr from-transparent via-white/30 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />

                        {app.cover_image_url ? (
                          <img
                            src={app.cover_image_url}
                            alt={app.title_th}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <DynamicLucideIcon
                            name={iconName}
                            className="w-9 h-9 sm:w-10 sm:h-10 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)] relative z-10"
                          />
                        )}
                      </div>

                      {/* iOS Floating Corner Badge */}
                      {app.badge_text && (
                        <span className="absolute -top-1.5 -right-2 z-10 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9.5px] font-black tracking-wide shadow-md ring-2 ring-white dark:ring-slate-900">
                          {app.badge_text}
                        </span>
                      )}

                      {/* External Link Mini Indicator */}
                      {app.isExternal && !app.badge_text && (
                        <span className="absolute -bottom-1 -right-1 z-10 w-6 h-6 rounded-full bg-white dark:bg-slate-900 text-indigo-600 shadow-md flex items-center justify-center border border-slate-200/80 dark:border-slate-700">
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    {/* App Label Underneath Icon (iOS SpringBoard Style) */}
                    <div className="text-center max-w-[128px] space-y-0.5">
                      <div className="text-[11.5px] sm:text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight line-clamp-2 group-hover:text-indigo-700 dark:group-hover:text-sky-300 transition-colors">
                        {app.title_th}
                      </div>
                      <div className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 truncate">
                        {app.category_tag}
                      </div>
                    </div>
                  </motion.a>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* VIEW 2: APPLE iOS FLAT GLASS CARDS (WIDGET STYLE)                 */}
      {/* ================================================================= */}
      {viewMode === 'FLAT_CARDS' && (
        <div
          data-testid="ios-flat-cards-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5"
        >
          {filteredApps.map((app) => {
            const { iconName, gradient } = inferSmartVisualForItem(app);
            return (
              <motion.div
                key={app.id}
                whileHover={{ y: -5, scale: 1.015 }}
                whileTap={{ scale: 0.99 }}
                transition={{ type: 'spring', stiffness: 380, damping: 24 }}
                className={`group relative rounded-[26px] border border-slate-200/85 dark:border-slate-800 ${gradient.ring} bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl p-4 shadow-xs hover:shadow-[0_20px_45px_-18px_rgba(79,70,229,0.28)] transition-all`}
              >
                {canManage && app.rawCmsItem && (
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(app.rawCmsItem!);
                      }}
                      className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 hover:bg-indigo-100 cursor-pointer"
                      title="แก้ไข"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`ต้องการลบ "${app.title_th}" หรือไม่?`)) {
                          deleteAppMutation.mutate(app.rawCmsItem!.id);
                        }
                      }}
                      className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      title="ลบ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <a
                  href={app.action_url}
                  target={app.isExternal || app.open_in_new_tab ? '_blank' : undefined}
                  rel={app.isExternal || app.open_in_new_tab ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleOpenApp(app, e)}
                  data-testid={`ios-flat-card-${app.id}`}
                  className="flex items-start gap-3.5 cursor-pointer"
                >
                  {/* Squircle Mini Icon */}
                  <div
                    className={`relative w-14 h-14 rounded-[18px] bg-gradient-to-br ${gradient.bg} ${gradient.glow} flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-300 group-hover:scale-105`}
                    style={{
                      boxShadow:
                        'inset 0 1px 1px rgba(255,255,255,0.45), 0 10px 20px -8px rgba(15,23,42,0.25)',
                    }}
                  >
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
                    {app.cover_image_url ? (
                      <img
                        src={app.cover_image_url}
                        alt={app.title_th}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <DynamicLucideIcon
                        name={iconName}
                        className="w-7 h-7 text-white drop-shadow-xs relative z-10"
                      />
                    )}
                  </div>

                  {/* Card Text */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px] font-black">
                        {app.category_tag}
                      </span>
                      {app.badge_text && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-[9.5px] font-black">
                          {app.badge_text}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug group-hover:text-indigo-700 dark:group-hover:text-sky-300 transition-colors line-clamp-1">
                      {app.title_th}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                      {app.summary_th}
                    </p>
                    <div className="pt-1 flex items-center justify-between text-[10.5px] font-mono text-indigo-600 dark:text-sky-400">
                      <span className="truncate max-w-[180px]">
                        {extractDomainLabel(app.action_url)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-sans font-black transition-transform group-hover:translate-x-0.5">
                        {app.isExternal ? 'เปิดลิงก์' : 'เข้าใช้งาน'}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </a>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUPER ADMIN QUICK MODAL: ADD / EDIT EXTERNAL LINK / iOS APP CARD  */}
      {/* ================================================================= */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            data-testid="ios-app-editor-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-[30px] bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-slate-700 shadow-2xl overflow-hidden my-auto"
          >
            <div className="bg-gradient-to-r from-[#007AFF] via-[#5856D6] to-[#AF52DE] text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm sm:text-base font-black">
                  {draft.id ? 'แก้ไขลิงก์/แอปคลังนวัตกรรม (iOS)' : 'เพิ่มลิงก์ภายนอก / แอปนวัตกรรม (สไตล์ iOS)'}
                </h3>
                <p className="text-[11px] text-white/85">
                  บันทึกลง CMS ทันที · แสดงผลให้ผู้ใช้งานทั่วไปเปิดใช้งานได้โดยไม่ต้องเข้าสู่ระบบ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs max-h-[76vh] overflow-y-auto">
              {/* Live iOS Icon & Flat Card Preview */}
              <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-white to-indigo-50 dark:from-slate-950 dark:to-indigo-950/40 border border-indigo-200/70 dark:border-slate-800 p-4 flex flex-wrap items-center gap-5">
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <div className="relative">
                    <div
                      className={`w-16 h-16 rounded-[18px] bg-gradient-to-br ${previewGrad.bg} ${previewGrad.glow} flex items-center justify-center overflow-hidden`}
                    >
                      {draft.cover_image_url ? (
                        <img src={draft.cover_image_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <DynamicLucideIcon name={draft.icon_name} className="w-8 h-8 text-white" />
                      )}
                    </div>
                    {draft.badge_text && (
                      <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black ring-2 ring-white">
                        {draft.badge_text}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 max-w-[90px] truncate">
                    {draft.title_th || 'ตัวอย่างไอคอน'}
                  </span>
                </div>

                <div className="flex-1 min-w-[200px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-3 space-y-0.5 shadow-2xs">
                  <div className="text-[10px] font-black text-indigo-600">
                    ตัวอย่างแฟลตการ์ด · {draft.category_tag || 'ลิงก์ภายนอก'}
                  </div>
                  <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                    {draft.title_th || 'ชื่อแอป / สื่อการเรียนรู้'}
                  </div>
                  <div className="text-[11px] text-slate-500 line-clamp-1">
                    {draft.summary_th || 'คำอธิบายสั้น ๆ สำหรับนักเรียนและผู้เยี่ยมชม'}
                  </div>
                  <div className="text-[10px] font-mono text-sky-600 truncate">
                    {draft.action_url || 'https://...'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold">ชื่อแอป / ชื่อลิงก์นวัตกรรม *</span>
                  <input
                    data-testid="ios-app-title-input"
                    value={draft.title_th}
                    onChange={(e) => setDraft({ ...draft, title_th: e.target.value })}
                    placeholder="เช่น โปรแกรมฝึกพิมพ์ ป.1, เว็บฝึกคณิตคิดเร็ว, Canva เพื่อการศึกษา"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-bold"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold">ลิงก์ปลายทาง External URL หรือเส้นทางภายใน *</span>
                  <input
                    data-testid="ios-app-url-input"
                    value={draft.action_url}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDraft({
                        ...draft,
                        action_url: v,
                        open_in_new_tab: /^https?:\/\//i.test(v) ? true : draft.open_in_new_tab,
                      });
                    }}
                    placeholder="https://rianthai.pro/... หรือ /smart-farm"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-[11px]"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold">คำอธิบายสั้น ๆ (แสดงตอนเมาส์โอเวอร์ &amp; แฟลตการ์ด)</span>
                  <input
                    value={draft.summary_th}
                    onChange={(e) => setDraft({ ...draft, summary_th: e.target.value })}
                    placeholder="เช่น แบบฝึกหัดฝึกพิมพ์ภาษาไทยสำหรับนักเรียน ป.1–ป.3"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">หมวดหมู่ (Category Tag)</span>
                  <input
                    value={draft.category_tag}
                    onChange={(e) => setDraft({ ...draft, category_tag: e.target.value })}
                    placeholder="ลิงก์ภายนอก / สื่อการเรียนรู้ / STEM"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">ป้ายมุมไอคอน iOS (เช่น ป.1, NEW, AI)</span>
                  <input
                    value={draft.badge_text}
                    onChange={(e) => setDraft({ ...draft, badge_text: e.target.value })}
                    placeholder="(เว้นว่างได้)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
              </div>

              {/* Apple iOS Gradient Swatches */}
              <div className="space-y-1.5">
                <span className="font-bold block">เลือกสีพื้นหลังไอคอน iOS</span>
                <div className="flex flex-wrap gap-2">
                  {IOS_GRADIENT_OPTIONS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, icon_gradient: g.id })}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        draft.icon_gradient === g.id
                          ? 'border-slate-900 dark:border-white bg-slate-900 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-md bg-gradient-to-br ${g.bg}`} />
                      <span>{g.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Icon Picker */}
              <div className="space-y-1.5">
                <span className="font-bold block">เลือกสัญลักษณ์ไอคอน (หรืออัปโหลดรูปภาพไอคอนเองด้านล่าง)</span>
                <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
                  {IOS_APP_ICON_CHOICES.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setDraft({ ...draft, icon_name: ic })}
                      className={`h-9 rounded-xl border flex items-center justify-center cursor-pointer transition ${
                        draft.icon_name === ic
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                      }`}
                      title={ic}
                    >
                      <DynamicLucideIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom App Icon Image Upload (Optional) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-8 space-y-1">
                  <span className="font-bold block">รูปภาพไอคอน/โลโก้เว็บ (ไม่บังคับ)</span>
                  <div className="flex gap-1.5">
                    <input
                      value={draft.cover_image_url}
                      onChange={(e) => setDraft({ ...draft, cover_image_url: e.target.value })}
                      placeholder="วาง URL รูปภาพ หรือกดปุ่มอัปโหลด"
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-[11px]"
                    />
                    <label className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer hover:bg-indigo-50">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? '...' : 'อัปโหลด'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          setUploading(true);
                          try {
                            const res = await uploadImageToGoogleDrive(f, {
                              subFolder: 'news',
                              maxWidth: 512,
                              maxHeight: 512,
                              quality: 0.85,
                            });
                            setDraft((prev) => ({ ...prev, cover_image_url: res.directUrl }));
                            showToast('อัปโหลดรูปไอคอนเรียบร้อย!');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ');
                          } finally {
                            setUploading(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <label className="sm:col-span-4 inline-flex items-center gap-2 font-bold cursor-pointer py-2">
                  <input
                    type="checkbox"
                    checked={draft.open_in_new_tab}
                    onChange={(e) => setDraft({ ...draft, open_in_new_tab: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  เปิดในแท็บใหม่
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-xs cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                data-testid="ios-app-save-btn"
                disabled={!draft.title_th.trim() || !draft.action_url.trim() || saveAppMutation.isPending}
                onClick={() => saveAppMutation.mutate()}
                className="px-6 py-2 rounded-full bg-gradient-to-r from-[#007AFF] to-[#5856D6] text-white font-black text-xs shadow-md cursor-pointer disabled:opacity-50"
              >
                {saveAppMutation.isPending ? 'กำลังบันทึก...' : 'บันทึกลงคลังนวัตกรรม'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
