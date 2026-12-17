import { Router } from 'express';
import {
  CmsContentTypeSchema,
  CreateCmsContentSchema,
  DEFAULT_HEADER_NAV_MENUS,
  DEFAULT_WELCOME_POPUP_QUICK_LINKS,
  UpdateCmsContentSchema,
  UpdateSiteSettingsSchema,
} from '@obec/shared';
import { getDb, logAudit, saveDb } from '../store/dataStore.js';
import {
  AuthenticatedRequest,
  authenticateJwt,
  requireRole,
} from '../middleware/authRbac.js';
import type { CmsPublicContentEntity, SiteSettingsEntity } from '../types/storeTypes.js';

export const cmsRouter = Router();

function sortCmsContents(items: CmsPublicContentEntity[]): CmsPublicContentEntity[] {
  return [...items].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
    return b.published_at.localeCompare(a.published_at);
  });
}

// ---------------------------------------------------------------------------
// PUBLIC (Unauthenticated) Bootstrap: Site Settings + Public Menus + Contents
// ---------------------------------------------------------------------------
cmsRouter.get('/public', (_req, res) => {
  const db = getDb();
  const siteSettings = db.siteSettings!;
  const publicMenus = [...db.navigationMenus]
    .filter((m) => m.is_visible && (m.menu_scope === 'PUBLIC' || m.menu_scope === 'BOTH'))
    .sort((a, b) => a.sort_order - b.sort_order);

  const publishedContents = sortCmsContents(
    (db.cmsPublicContents || []).filter((c) => c.is_published)
  );

  res.json({
    ok: true,
    siteSettings,
    publicMenus,
    contents: publishedContents,
    grouped: {
      heroSlides: publishedContents.filter((c) => c.content_type === 'HERO_SLIDE'),
      news: publishedContents.filter((c) => c.content_type === 'NEWS'),
      announcements: publishedContents.filter((c) => c.content_type === 'ANNOUNCEMENT'),
      quickLinks: publishedContents.filter((c) => c.content_type === 'QUICK_LINK'),
      innovationApps: publishedContents.filter(
        (c) => c.content_type === 'INNOVATION_APP' || c.content_type === 'QUICK_LINK'
      ),
    },
  });
});

// ---------------------------------------------------------------------------
// ADMIN: Site Settings Singleton (GET & PUT)
// ---------------------------------------------------------------------------
cmsRouter.get('/settings', authenticateJwt, (_req, res) => {
  const db = getDb();
  res.json({ ok: true, siteSettings: db.siteSettings });
});

cmsRouter.put(
  '/settings',
  authenticateJwt,
  requireRole('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateSiteSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลการตั้งค่าเว็บไซต์ไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const current = db.siteSettings!;
    const data = parsed.data;
    const nowIso = new Date().toISOString();

    const updated: SiteSettingsEntity = {
      ...current,
      site_name_th: data.site_name_th ?? current.site_name_th,
      site_name_en: data.site_name_en ?? current.site_name_en,
      tagline_th: data.tagline_th ?? current.tagline_th,
      organization_name_th: data.organization_name_th ?? current.organization_name_th,
      director_name_th:
        data.director_name_th !== undefined ? data.director_name_th : current.director_name_th,
      active_academic_year:
        data.active_academic_year !== undefined
          ? data.active_academic_year
          : current.active_academic_year || db.settings.academicYear,
      active_semester:
        data.active_semester !== undefined
          ? data.active_semester
          : current.active_semester || (db.settings.semester === '1' ? '1' : '2'),
      show_room_number:
        data.show_room_number !== undefined
          ? Boolean(data.show_room_number)
          : Boolean(current.show_room_number ?? false),
      logo_light_url:
        data.logo_light_url !== undefined ? data.logo_light_url || '' : current.logo_light_url,
      logo_dark_url:
        data.logo_dark_url !== undefined ? data.logo_dark_url || '' : current.logo_dark_url,
      favicon_url:
        data.favicon_url !== undefined ? data.favicon_url || '' : current.favicon_url,
      og_image_url:
        data.og_image_url !== undefined ? data.og_image_url || '' : current.og_image_url,
      theme_config: {
        ...current.theme_config,
        ...(data.theme_config || {}),
      },
      header_config: {
        ...current.header_config,
        ...(data.header_config || {}),
        headerMenus:
          data.header_config?.headerMenus !== undefined
            ? data.header_config.headerMenus
            : Array.isArray(current.header_config?.headerMenus)
            ? current.header_config.headerMenus
            : DEFAULT_HEADER_NAV_MENUS.map((m) => ({ ...m })),
        showSystemPublicMenus:
          data.header_config?.showSystemPublicMenus !== undefined
            ? Boolean(data.header_config.showSystemPublicMenus)
            : Boolean(current.header_config?.showSystemPublicMenus ?? false),
        showcaseDefaultView:
          data.header_config?.showcaseDefaultView ||
          current.header_config?.showcaseDefaultView ||
          'IOS_ICONS',
      },
      footer_config: {
        ...current.footer_config,
        ...(data.footer_config || {}),
        socialLinks: {
          ...current.footer_config.socialLinks,
          ...(data.footer_config?.socialLinks || {}),
        },
        authorCredit: {
          ...current.footer_config.authorCredit,
          ...(data.footer_config?.authorCredit || {}),
        },
        externalLinks:
          data.footer_config?.externalLinks !== undefined
            ? data.footer_config.externalLinks
            : current.footer_config.externalLinks,
      },
      seo_config: {
        ...current.seo_config,
        ...(data.seo_config || {}),
        keywords:
          data.seo_config?.keywords !== undefined
            ? data.seo_config.keywords
            : current.seo_config.keywords,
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
        ...(current.welcome_popup || {}),
        ...(data.welcome_popup || {}),
        quickLinks:
          data.welcome_popup?.quickLinks !== undefined
            ? data.welcome_popup.quickLinks
            : Array.isArray(current.welcome_popup?.quickLinks)
            ? current.welcome_popup.quickLinks
            : DEFAULT_WELCOME_POPUP_QUICK_LINKS.map((l) => ({ ...l })),
        slides:
          data.welcome_popup?.slides !== undefined
            ? data.welcome_popup.slides
            : Array.isArray(current.welcome_popup?.slides)
            ? current.welcome_popup.slides
            : [],
        autoSlide:
          data.welcome_popup?.autoSlide !== undefined
            ? data.welcome_popup.autoSlide
            : current.welcome_popup?.autoSlide ?? true,
        slideIntervalSec:
          data.welcome_popup?.slideIntervalSec !== undefined
            ? Math.max(2, Math.min(60, Number(data.welcome_popup.slideIntervalSec) || 5))
            : current.welcome_popup?.slideIntervalSec ?? 5,
        photoSlidePopups:
          data.welcome_popup?.photoSlidePopups !== undefined
            ? data.welcome_popup.photoSlidePopups
            : Array.isArray(current.welcome_popup?.photoSlidePopups)
            ? current.welcome_popup.photoSlidePopups
            : [],
      },
      updated_by: req.authUser!.id,
      updated_at: nowIso,
    };

    db.siteSettings = updated;

    // Keep legacy school settings fields synced cleanly
    if (data.director_name_th !== undefined) {
      db.settings.directorName = data.director_name_th;
    }
    if (data.active_academic_year !== undefined) {
      db.settings.academicYear = data.active_academic_year;
      if (db.academicSchoolConfig) {
        db.academicSchoolConfig.academic_year = data.active_academic_year;
      }
    }
    if (data.active_semester !== undefined) {
      db.settings.semester = data.active_semester;
      if (db.academicSchoolConfig) {
        db.academicSchoolConfig.semester = data.active_semester;
      }
    }
    if ((data.active_academic_year !== undefined || data.active_semester !== undefined) && db.academicSchoolConfig) {
      db.academicSchoolConfig.timetable_term_label = `ภาคเรียนที่ ${db.settings.semester} ปีการศึกษา ${db.settings.academicYear}`;
    }
    if (data.footer_config?.address !== undefined && data.footer_config.address.trim()) {
      db.settings.address = data.footer_config.address;
    }
    if (data.footer_config?.authorCredit?.authorName) {
      db.settings.creatorName = data.footer_config.authorCredit.authorName;
    }

    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'CMS_SETTINGS',
      'SiteSetting',
      `อัปเดตการตั้งค่าเว็บไซต์ CMS: ${updated.site_name_th}`,
      '1'
    );

    res.json({ ok: true, siteSettings: updated });
  }
);

// ---------------------------------------------------------------------------
// ADMIN: CMS Public Contents CRUD (HERO_SLIDE, NEWS, ANNOUNCEMENT, QUICK_LINK)
// ---------------------------------------------------------------------------
cmsRouter.get('/contents', authenticateJwt, (req, res) => {
  const db = getDb();
  const typeParam = typeof req.query.content_type === 'string' ? req.query.content_type : '';
  const typeCheck = CmsContentTypeSchema.safeParse(typeParam);

  let items = db.cmsPublicContents || [];
  if (typeCheck.success) {
    items = items.filter((c) => c.content_type === typeCheck.data);
  }

  res.json({ ok: true, items: sortCmsContents(items) });
});

cmsRouter.post(
  '/contents',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req: AuthenticatedRequest, res) => {
    const parsed = CreateCmsContentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลเนื้อหาไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const created: CmsPublicContentEntity = {
      id: `cms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      content_type: parsed.data.content_type,
      title_th: parsed.data.title_th,
      summary_th: parsed.data.summary_th || '',
      body_html: parsed.data.body_html || '',
      cover_image_url: parsed.data.cover_image_url || '',
      action_url: parsed.data.action_url || '',
      icon_name: parsed.data.icon_name || 'Sparkles',
      icon_gradient: parsed.data.icon_gradient || 'ios-indigo',
      display_style: parsed.data.display_style || 'BOTH',
      badge_text: parsed.data.badge_text || '',
      category_tag: parsed.data.category_tag || '',
      open_in_new_tab: parsed.data.open_in_new_tab ?? true,
      sort_order: parsed.data.sort_order ?? 0,
      is_pinned: parsed.data.is_pinned ?? false,
      is_published: parsed.data.is_published ?? true,
      published_at: parsed.data.published_at || nowIso,
      author_id: req.authUser!.id,
      created_at: nowIso,
      updated_at: nowIso,
    };

    db.cmsPublicContents = [created, ...(db.cmsPublicContents || [])];
    saveDb(db);

    logAudit(
      req.authUser!,
      'CREATE',
      'CMS_CONTENT',
      'CmsPublicContent',
      `เพิ่มเนื้อหาหน้าบ้าน [${created.content_type}]: ${created.title_th}`,
      created.id
    );

    res.status(201).json({ ok: true, item: created });
  }
);

cmsRouter.patch(
  '/contents/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req: AuthenticatedRequest, res) => {
    const parsed = UpdateCmsContentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: parsed.error.issues[0]?.message || 'ข้อมูลแก้ไขเนื้อหาไม่ถูกต้อง',
      });
      return;
    }

    const db = getDb();
    const list = db.cmsPublicContents || [];
    const idx = list.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ ok: false, error: 'ไม่พบเนื้อหาที่ระบุ' });
      return;
    }

    const updated: CmsPublicContentEntity = {
      ...list[idx],
      ...parsed.data,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    db.cmsPublicContents = list;
    saveDb(db);

    logAudit(
      req.authUser!,
      'UPDATE',
      'CMS_CONTENT',
      'CmsPublicContent',
      `แก้ไขเนื้อหาหน้าบ้าน [${updated.content_type}]: ${updated.title_th}`,
      updated.id
    );

    res.json({ ok: true, item: updated });
  }
);

cmsRouter.delete(
  '/contents/:id',
  authenticateJwt,
  requireRole('SUPER_ADMIN', 'MODULE_LEAD'),
  (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const list = db.cmsPublicContents || [];
    const target = list.find((c) => c.id === req.params.id);
    if (!target) {
      res.status(404).json({ ok: false, error: 'ไม่พบเนื้อหาที่ระบุ' });
      return;
    }

    db.cmsPublicContents = list.filter((c) => c.id !== req.params.id);
    saveDb(db);

    logAudit(
      req.authUser!,
      'DELETE',
      'CMS_CONTENT',
      'CmsPublicContent',
      `ลบเนื้อหาหน้าบ้าน [${target.content_type}]: ${target.title_th}`,
      target.id
    );

    res.json({ ok: true, deletedId: target.id });
  }
);
