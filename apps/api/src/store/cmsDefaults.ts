import {
  DEFAULT_HEADER_NAV_MENUS,
  DEFAULT_WELCOME_POPUP_QUICK_LINKS,
  resolveObecAcademicInfoFromDate,
} from '@obec/shared';
import type {
  CmsPublicContentEntity,
  PlatformDatabase,
  SiteSettingsEntity,
} from '../types/storeTypes.js';

export function createDefaultSiteSettings(existingDirectorName = ''): SiteSettingsEntity {
  const nowIso = new Date().toISOString();
  const obecNow = resolveObecAcademicInfoFromDate();
  return {
    id: 1,
    site_name_th: 'ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ',
    site_name_en: 'KRUPOCK.COM · Smart Teacher & Innovation Hub',
    tagline_th: 'นวัตกรรมการเรียนรู้สู่ความเป็นเลิศ · โรงเรียนขยายโอกาส (ป.1–ม.3)',
    organization_name_th: 'โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1',
    director_name_th: existingDirectorName,
    active_academic_year: obecNow.academicYear,
    active_semester: obecNow.semester,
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
      headerMenus: DEFAULT_HEADER_NAV_MENUS.map((m) => ({ ...m })),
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
      quickLinks: DEFAULT_WELCOME_POPUP_QUICK_LINKS.map((l) => ({ ...l })),
      slides: [],
      autoSlide: true,
      slideIntervalSec: 5,
      photoSlidePopups: [],
    },
    updated_by: 'usr-super-admin',
    updated_at: nowIso,
  };
}

export function createDefaultCmsContents(): CmsPublicContentEntity[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'cms-hero-1',
      content_type: 'HERO_SLIDE',
      title_th: 'คลังนวัตกรรมและระบบบริหารงานครูขยายโอกาส ป.1–ม.3',
      summary_th:
        'รวมงานธุรการชั้นเรียน ปพ.5 นวัตกรรม "น้องลิ้นจี่" งานพัสดุ e-GP 3 ส่วน และโครงการ Sony TFP ไว้ในหนึ่งเดียว',
      body_html:
        '<p>แพลตฟอร์มสารสนเทศทางการศึกษา โรงเรียนบ้านหาดเค็ด สังกัด สพป.น่าน เขต 1 รองรับการทำงานของครูประถมศึกษาและมัธยมศึกษาตอนต้นแบบครบวงจร</p>',
      cover_image_url: '',
      action_url: '/showcase#innovations',
      sort_order: 1,
      is_pinned: true,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-hero-2',
      content_type: 'HERO_SLIDE',
      title_th: 'โครงงานนวัตกรรม AI "น้องลิ้นจี่" & STEM โรงเรียนบ้านหาดเค็ด',
      summary_th:
        'ส่งเสริมผู้เรียนระดับประถม–มัธยมขยายโอกาส พัฒนาทักษะแห่งศตวรรษที่ 21 เชื่อมเกณฑ์ วPA และมาตรฐาน สพฐ. 3 ด้าน',
      body_html:
        '<p>ผลงานเด่นด้านนวัตกรรมการเรียนรู้และโครงงานนักเรียน เพื่อสร้างแรงบันดาลใจและเผยแพร่สู่สาธารณะ</p>',
      cover_image_url: '',
      action_url: '/showcase#news',
      sort_order: 2,
      is_pinned: false,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-ann-1',
      content_type: 'ANNOUNCEMENT',
      title_th: 'เปิดใช้งานระบบจัดซื้อจัดจ้าง e-GP ครบ 3 ส่วน & ออกเอกสาร TH Sarabun เลขไทย',
      summary_th:
        'คุณครูสามารถสแกนสมุดคุมเลข ใบส่งของแบ่ง 2 หน้า และออกใบสั่งซื้อ สพฐ. (.DOCX / PDF A4) ได้ทันที',
      body_html:
        '<p>รองรับการจัดเก็บประวัติโครงการ เพิ่ม ลบ แก้ไข และติดตามสถานะทั้ง 8 ขั้นตอนของ สพฐ.</p>',
      cover_image_url: '',
      action_url: '/procurement/requests',
      sort_order: 1,
      is_pinned: true,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-news-1',
      content_type: 'NEWS',
      title_th: 'กิจกรรมเตรียมความพร้อมแข่งขันทักษะวิชาการและศิลปหัตถกรรมนักเรียน ป.1–ม.3',
      summary_th:
        'โรงเรียนบ้านหาดเค็ดจัดอบรมเชิงปฏิบัติการโครงงานวิทยาศาสตร์ นวัตกรรม และสื่อสร้างสรรค์ สำหรับนักเรียนระดับประถมและมัธยมขยายโอกาส',
      body_html:
        '<p>คณะครูและนักเรียนร่วมกันพัฒนาชิ้นงานต้นแบบเพื่อเตรียมส่งประกวดระดับเขตพื้นที่การศึกษา สพป.น่าน เขต 1</p>',
      cover_image_url: '',
      action_url: '/showcase#innovations',
      sort_order: 1,
      is_pinned: true,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-news-2',
      content_type: 'NEWS',
      title_th: 'ความก้าวหน้าโครงการ Sony TFP และค่ายเยาวชนรักสิ่งแวดล้อม',
      summary_th:
        'บูรณาการการเรียนรู้ท้องถิ่นกับเทคโนโลยีดิจิทัลและการบันทึกผลการดำเนินงานตามมาตรฐาน สพฐ. ด้านผู้เรียน',
      body_html:
        '<p>ติดตามแผนการดำเนินงานและภาพกิจกรรมของนักเรียนโรงเรียนบ้านหาดเค็ดได้ตลอดภาคเรียนที่ 2/2569</p>',
      cover_image_url: '',
      action_url: '/showcase',
      sort_order: 2,
      is_pinned: false,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-ql-1',
      content_type: 'QUICK_LINK',
      title_th: 'คลังนวัตกรรมนักเรียน & น้องลิ้นจี่',
      summary_th: 'ชมผลงานโครงงาน STEM / AI ของนักเรียน ป.1–ม.3',
      body_html: '',
      cover_image_url: '',
      action_url: '/showcase#innovations',
      sort_order: 1,
      is_pinned: false,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-ql-2',
      content_type: 'QUICK_LINK',
      title_th: 'สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน (สพฐ.)',
      summary_th: 'เว็บไซต์หลัก สพฐ. กระทรวงศึกษาธิการ',
      body_html: '',
      cover_image_url: '',
      action_url: 'https://www.obec.go.th',
      sort_order: 2,
      is_pinned: false,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: 'cms-ql-3',
      content_type: 'QUICK_LINK',
      title_th: 'สพป.น่าน เขต 1',
      summary_th: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1',
      body_html: '',
      cover_image_url: '',
      action_url: 'https://www.nan1.go.th',
      sort_order: 3,
      is_pinned: false,
      is_published: true,
      published_at: nowIso,
      author_id: 'usr-super-admin',
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
}

export function ensureCmsDefaults(db: PlatformDatabase): void {
  const defaults = createDefaultSiteSettings(db.settings?.directorName || '');

  if (!db.siteSettings) {
    db.siteSettings = defaults;
  } else {
    db.siteSettings = {
      ...defaults,
      ...db.siteSettings,
      id: 1,
      theme_config: { ...defaults.theme_config, ...(db.siteSettings.theme_config || {}) },
      header_config: {
        ...defaults.header_config,
        ...(db.siteSettings.header_config || {}),
        headerMenus: Array.isArray(db.siteSettings.header_config?.headerMenus)
          ? db.siteSettings.header_config.headerMenus
          : DEFAULT_HEADER_NAV_MENUS.map((m) => ({ ...m })),
      },
      footer_config: {
        ...defaults.footer_config,
        ...(db.siteSettings.footer_config || {}),
        socialLinks: {
          ...defaults.footer_config.socialLinks,
          ...(db.siteSettings.footer_config?.socialLinks || {}),
        },
        authorCredit: {
          ...defaults.footer_config.authorCredit,
          ...(db.siteSettings.footer_config?.authorCredit || {}),
        },
        externalLinks: Array.isArray(db.siteSettings.footer_config?.externalLinks)
          ? db.siteSettings.footer_config.externalLinks
          : defaults.footer_config.externalLinks,
      },
      seo_config: {
        ...defaults.seo_config,
        ...(db.siteSettings.seo_config || {}),
        keywords: Array.isArray(db.siteSettings.seo_config?.keywords)
          ? db.siteSettings.seo_config.keywords
          : defaults.seo_config.keywords,
      },
      welcome_popup: {
        ...defaults.welcome_popup!,
        ...(db.siteSettings.welcome_popup || {}),
        quickLinks: Array.isArray(db.siteSettings.welcome_popup?.quickLinks)
          ? db.siteSettings.welcome_popup.quickLinks
          : defaults.welcome_popup!.quickLinks,
        slides: Array.isArray(db.siteSettings.welcome_popup?.slides)
          ? db.siteSettings.welcome_popup.slides
          : defaults.welcome_popup!.slides,
        autoSlide:
          typeof db.siteSettings.welcome_popup?.autoSlide === 'boolean'
            ? db.siteSettings.welcome_popup.autoSlide
            : defaults.welcome_popup!.autoSlide,
        slideIntervalSec:
          typeof db.siteSettings.welcome_popup?.slideIntervalSec === 'number'
            ? Math.max(2, Math.min(60, db.siteSettings.welcome_popup.slideIntervalSec))
            : defaults.welcome_popup!.slideIntervalSec,
        photoSlidePopups: Array.isArray(db.siteSettings.welcome_popup?.photoSlidePopups)
          ? db.siteSettings.welcome_popup.photoSlidePopups
          : [],
      },
    };
  }

  // One-time safe migration: add Smart Farm IoT public dashboard quick link to existing welcome_popup
  if (!db.smartFarmQuickLinkSeeded && db.siteSettings?.welcome_popup) {
    const links = Array.isArray(db.siteSettings.welcome_popup.quickLinks)
      ? db.siteSettings.welcome_popup.quickLinks
      : [];
    const hasSmartFarm = links.some(
      (l) => l.id === 'wp-link-smart-farm' || l.url === '/smart-farm'
    );
    if (!hasSmartFarm) {
      const smartFarmDef = DEFAULT_WELCOME_POPUP_QUICK_LINKS.find(
        (l) => l.id === 'wp-link-smart-farm'
      );
      if (smartFarmDef) {
        const insertAt = links.length > 0 ? 1 : 0;
        links.splice(insertAt, 0, { ...smartFarmDef });
        db.siteSettings.welcome_popup.quickLinks = links;
      }
    }
    db.smartFarmQuickLinkSeeded = true;
  }

  // One-time safe migration: add Ban Hadket Christmas Day Randomizer to existing welcome_popup quickLinks
  if (!db.christmasRandomizerQuickLinkSeeded && db.siteSettings?.welcome_popup) {
    const links = Array.isArray(db.siteSettings.welcome_popup.quickLinks)
      ? db.siteSettings.welcome_popup.quickLinks
      : [];
    const hasXmas = links.some(
      (l) => l.id === 'wp-link-christmas-randomizer' || l.url === '/randomizer'
    );
    if (!hasXmas) {
      const xmasDef = DEFAULT_WELCOME_POPUP_QUICK_LINKS.find(
        (l) => l.id === 'wp-link-christmas-randomizer'
      );
      if (xmasDef) {
        const insertAt = links.length > 0 ? 1 : 0;
        links.splice(insertAt, 0, { ...xmasDef });
        db.siteSettings.welcome_popup.quickLinks = links;
      }
    }
    db.christmasRandomizerQuickLinkSeeded = true;
  }

  // One-time safe migration: add Ban Hadket Christmas Day Randomizer to existing header_config.headerMenus
  if (!db.christmasRandomizerHeaderMenuSeeded && db.siteSettings?.header_config) {
    const menus = Array.isArray(db.siteSettings.header_config.headerMenus)
      ? db.siteSettings.header_config.headerMenus
      : [];
    const hasXmasHdr = menus.some(
      (m) => m.id === 'hdr-christmas-randomizer' || m.url === '/randomizer'
    );
    if (!hasXmasHdr) {
      const hdrDef = DEFAULT_HEADER_NAV_MENUS.find((m) => m.id === 'hdr-christmas-randomizer');
      if (hdrDef) {
        const insertAt = Math.min(menus.length, 3);
        menus.splice(insertAt, 0, { ...hdrDef });
        db.siteSettings.header_config.headerMenus = menus;
      }
    }
    db.christmasRandomizerHeaderMenuSeeded = true;
  }

  if (!Array.isArray(db.cmsPublicContents)) {
    db.cmsPublicContents = createDefaultCmsContents();
  }

  // Ensure menu_scope is populated on all navigation menus
  const nowIso = new Date().toISOString();
  for (const menu of db.navigationMenus) {
    if (!menu.menu_scope) {
      menu.menu_scope = menu.id === 'menu-inno-showcase' ? 'BOTH' : 'ADMIN';
    }
  }

  // Ensure System CMS Settings admin menu exists
  if (!db.navigationMenus.some((m) => m.id === 'menu-sys-cms' || m.route_path === '/system/cms')) {
    db.navigationMenus.push({
      id: 'menu-sys-cms',
      parent_id: null,
      pillar_group: 'SYSTEM',
      title_th: 'ตั้งค่าเว็บไซต์ CMS & หน้าบ้าน',
      title_en: 'CMS Branding & Footer',
      slug: 'system-cms',
      route_path: '/system/cms',
      icon_name: 'Globe',
      sort_order: 65,
      is_visible: true,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: null,
      updatedAt: nowIso,
    });
  }

  // Ensure default PUBLIC navigation menus exist for the public frontpage header
  if (!db.navigationMenus.some((m) => m.menu_scope === 'PUBLIC')) {
    db.navigationMenus.push(
      {
        id: 'menu-pub-news',
        parent_id: null,
        pillar_group: 'INNOVATION',
        title_th: 'ข่าวสารและประกาศ',
        title_en: 'News & Announcements',
        slug: 'public-news',
        route_path: '/showcase#news',
        icon_name: 'Bell',
        sort_order: 101,
        is_visible: true,
        is_system_locked: false,
        allowed_role_codes: [
          'SUPER_ADMIN',
          'EXECUTIVE',
          'MODULE_LEAD',
          'TEACHER_STAFF',
          'VIEWER_STUDENT',
        ],
        menu_type: 'INTERNAL',
        menu_scope: 'PUBLIC',
        config_json: null,
        updatedAt: nowIso,
      },
      {
        id: 'menu-pub-obec',
        parent_id: null,
        pillar_group: 'GENERAL',
        title_th: 'เว็บไซต์ สพฐ.',
        title_en: 'OBEC Official',
        slug: 'public-obec',
        route_path: 'https://www.obec.go.th',
        icon_name: 'ExternalLink',
        sort_order: 102,
        is_visible: true,
        is_system_locked: false,
        allowed_role_codes: [
          'SUPER_ADMIN',
          'EXECUTIVE',
          'MODULE_LEAD',
          'TEACHER_STAFF',
          'VIEWER_STUDENT',
        ],
        menu_type: 'EXTERNAL_LINK',
        menu_scope: 'PUBLIC',
        config_json: { externalUrl: 'https://www.obec.go.th', fields: [] },
        updatedAt: nowIso,
      }
    );
  }
}
