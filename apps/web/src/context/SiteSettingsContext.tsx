import React, { createContext, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_HEADER_NAV_MENUS,
  DEFAULT_WELCOME_POPUP_QUICK_LINKS,
  resolveObecAcademicInfoFromDate,
} from '@obec/shared';
import {
  apiRequest,
  CmsPublicBootstrapDto,
  CmsPublicContentDto,
  MenuNodeDto,
  SiteSettingsDto,
} from '../lib/apiClient';

const FALLBACK_SITE_SETTINGS: SiteSettingsDto = {
  id: 1,
  site_name_th: 'ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ',
  site_name_en: 'KRUPOCK.COM · Smart Teacher & Innovation Hub',
  tagline_th: 'นวัตกรรมการเรียนรู้สู่ความเป็นเลิศ · โรงเรียนขยายโอกาส (ป.1–ม.3)',
  organization_name_th: 'โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1',
  director_name_th: '',
  show_room_number: false,
  logo_light_url: '',
  logo_dark_url: '',
  favicon_url: '',
  og_image_url: '',
  theme_config: {
    primaryColor: '#4F46E5',
    accentColor: '#FF5200',
    headerStyle: 'glass',
    defaultMode: 'light',
    fontFamily: 'Sukhumvit Set',
  },
  header_config: {
    showTopBar: true,
    announcementText: 'ยินดีต้อนรับสู่ระบบคลังนวัตกรรมและสารสนเทศเพื่อการศึกษา KRUPOCK.COM',
    announcementLink: '/showcase',
    showSearch: true,
    showThemeToggle: true,
    loginButtonLabel: 'เข้าสู่ระบบบุคลากร',
    headerMenus: DEFAULT_HEADER_NAV_MENUS,
    showSystemPublicMenus: false,
    showcaseDefaultView: 'IOS_ICONS',
  },
  footer_config: {
    aboutText:
      'แพลตฟอร์มบูรณาการงานธุรการชั้นเรียน นวัตกรรมนักเรียน งานพัสดุ และรายงานมาตรฐาน สพฐ.',
    address: '207 หมู่ที่ 1 ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000',
    phone: '084-949-3448',
    email: 'piyapun.kh@gmail.com',
    googleMapsUrl: '',
    socialLinks: {
      facebook: 'https://facebook.com/hadketschool',
      line: '',
      youtube: '',
      tiktok: '',
    },
    externalLinks: [
      {
        label: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)',
        url: 'https://www.obec.go.th',
      },
      {
        label: 'สพป.น่าน เขต 1',
        url: 'https://www.nan1.go.th',
      },
    ],
    authorCredit: {
      showCredit: true,
      prefixText: 'ออกแบบและพัฒนาโดย',
      authorName: 'นายปิยะพันธุ์ ขันไร่',
      authorRole: 'ครูชำนาญการ โรงเรียนบ้านหาดเค็ด',
      authorUrl: '',
      copyrightText: 'สงวนลิขสิทธิ์',
      systemVersion: 'v3.0.0',
    },
  },
  seo_config: {
    metaTitle: 'KRUPOCK.COM | ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ',
    metaDescription:
      'แหล่งรวมผลงานนวัตกรรมนักเรียน งานวิชาการ ปพ.5 งานพัสดุ e-GP และระบบบริหารจัดการสถานศึกษา สพฐ.',
    keywords: ['นวัตกรรมการศึกษา', 'สพฐ.', 'โรงเรียนบ้านหาดเค็ด', 'KRUPOCK.COM'],
  },
  welcome_popup: {
    enabled: true,
    badgeText: 'KRUPOCK.COM · SMART SCHOOL PLATFORM',
    titleTh: 'ยินดีต้อนรับสู่ KRUPOCK.COM',
    subtitleTh: 'แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)',
    descriptionTh:
      'บูรณาการงานธุรการชั้นเรียน ปพ.5 บันทึกออมเงิน ดื่มนม-สุขภาพ เยี่ยมบ้าน GIS นวัตกรรมวัดแววความสามารถพิเศษ น้องลิ้นจี่ AI และงานพัสดุ e-GP ครบจบในระบบเดียว',
    creatorNameTh: 'นายปิยะพันธุ์ ขันไร่',
    creatorPositionTh: 'ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1',
    creatorPhotoUrl: '',
    primaryCtaLabel: 'เข้าสู่เว็บไซต์',
    secondaryCtaLabel: 'เข้าสู่ระบบสำหรับคุณครู',
    quickLinks: DEFAULT_WELCOME_POPUP_QUICK_LINKS,
    slides: [],
    autoSlide: true,
    slideIntervalSec: 5,
    photoSlidePopups: [],
  },
  updated_by: null,
  updated_at: '',
};

export function formatGradeRoom(
  grade: string,
  room?: string | null,
  showRoomNumber = false
): string {
  const g = String(grade || '').trim();
  const r = String(room || '').trim();
  if (showRoomNumber && r) return `${g}/${r}`;
  return g;
}

interface SiteSettingsContextValue {
  siteSettings: SiteSettingsDto;
  showRoomNumber: boolean;
  activeAcademicYear: string;
  activeSemester: '1' | '2';
  activeTermLabel: string;
  formatGrade: (grade: string, room?: string | null) => string;
  publicMenus: MenuNodeDto[];
  contents: CmsPublicContentDto[];
  grouped: CmsPublicBootstrapDto['grouped'];
  isLoading: boolean;
  refreshSiteSettings: () => Promise<void>;
}

const SiteSettingsContext = createContext<SiteSettingsContextValue | null>(null);

export const SiteSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['cms-public-bootstrap'],
    queryFn: () => apiRequest<CmsPublicBootstrapDto>('/cms/public'),
    staleTime: 60_000,
    retry: 1,
  });

  const siteSettings = data?.siteSettings || FALLBACK_SITE_SETTINGS;
  const obecNow = resolveObecAcademicInfoFromDate();
  const activeAcademicYear = siteSettings.active_academic_year || obecNow.academicYear;
  const activeSemester: '1' | '2' =
    siteSettings.active_semester === '1' || siteSettings.active_semester === '2'
      ? siteSettings.active_semester
      : obecNow.semester;
  const activeTermLabel = `ภาคเรียนที่ ${activeSemester} ปีการศึกษา ${activeAcademicYear}`;
  const showRoomNumber = Boolean(siteSettings.show_room_number ?? false);
  const formatGrade = (grade: string, room?: string | null) =>
    formatGradeRoom(grade, room, showRoomNumber);
  const publicMenus = data?.publicMenus || [];
  const contents = data?.contents || [];
  const grouped = data?.grouped
    ? {
        ...data.grouped,
        innovationApps:
          data.grouped.innovationApps ??
          contents.filter(
            (c) => c.content_type === 'INNOVATION_APP' || c.content_type === 'QUICK_LINK'
          ),
      }
    : {
        heroSlides: [],
        news: [],
        announcements: [],
        quickLinks: [],
        innovationApps: [],
      };

  useEffect(() => {
    const title = siteSettings.seo_config?.metaTitle || siteSettings.site_name_th;
    if (title) document.title = title;

    const desc = siteSettings.seo_config?.metaDescription;
    if (desc) {
      let meta = document.querySelector('meta[name="description"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute('name', 'description');
        document.head.appendChild(meta);
      }
      meta.setAttribute('content', desc);
    }

    if (siteSettings.favicon_url) {
      let link = document.querySelector('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'icon');
        document.head.appendChild(link);
      }
      link.setAttribute('href', siteSettings.favicon_url);
    }

    const root = document.documentElement;
    if (siteSettings.theme_config?.primaryColor) {
      root.style.setProperty('--krupock-primary', siteSettings.theme_config.primaryColor);
    }
    if (siteSettings.theme_config?.accentColor) {
      root.style.setProperty('--krupock-accent', siteSettings.theme_config.accentColor);
    }
  }, [siteSettings]);

  const refreshSiteSettings = async () => {
    await qc.invalidateQueries({ queryKey: ['cms-public-bootstrap'] });
  };

  return (
    <SiteSettingsContext.Provider
      value={{
        siteSettings,
        showRoomNumber,
        activeAcademicYear,
        activeSemester,
        activeTermLabel,
        formatGrade,
        publicMenus,
        contents,
        grouped,
        isLoading,
        refreshSiteSettings,
      }}
    >
      {children}
    </SiteSettingsContext.Provider>
  );
};

export function useSiteSettings(): SiteSettingsContextValue {
  const ctx = useContext(SiteSettingsContext);
  if (!ctx) {
    throw new Error('useSiteSettings must be used inside SiteSettingsProvider');
  }
  return ctx;
}
