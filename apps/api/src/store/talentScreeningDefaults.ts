import type { PlatformDatabase } from '../types/storeTypes.js';

export function ensureTalentScreeningDefaults(db: PlatformDatabase): boolean {
  let changed = false;
  const nowIso = new Date().toISOString();

  if (!Array.isArray(db.talentScreeningSessions)) {
    db.talentScreeningSessions = [];
    changed = true;
  }

  // Ensure sidebar menu item exists under งานนวัตกรรม (INNOVATION Pillar)
  const hasMenu = (db.navigationMenus || []).some(
    (m) =>
      m.id === 'menu-inno-talent-screening' ||
      m.route_path === '/innovation/talent-screening'
  );

  if (!hasMenu && Array.isArray(db.navigationMenus)) {
    db.navigationMenus.push({
      id: 'menu-inno-talent-screening',
      parent_id: 'menu-inno-root',
      pillar_group: 'INNOVATION',
      title_th: 'วัดแววความสามารถพิเศษ สพฐ. (งานวิจัย)',
      title_en: 'OBEC Special Talent Screening & Research',
      slug: 'innovation-talent-screening',
      route_path: '/innovation/talent-screening',
      icon_name: 'Sparkles',
      sort_order: 20.5,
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
      config_json: null,
      updatedAt: nowIso,
    });
    changed = true;
  }

  return changed;
}
