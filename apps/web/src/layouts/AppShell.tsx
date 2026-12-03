import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BRAND_CREATOR_INFO,
  PILLAR_METADATA,
  PillarGroup,
  ROLE_METADATA,
  RoleCode,
} from '@obec/shared';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Command,
  Eye,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sparkles,
  Sun,
  X,
  CheckSquare,
  Lightbulb,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { apiRequest, MenuNodeDto } from '../lib/apiClient';
import { DynamicLucideIcon } from '../components/DynamicIcon';
import { SiteFooter } from '../components/SiteFooter';
import {
  QuickCreatePopupModal,
  TeacherWelcomePopupModal,
} from '../components/TeacherPopupHub';

interface AppShellProps {
  currentRoute: string;
  onNavigate: (route: string, menuNode?: MenuNodeDto) => void;
  children: React.ReactNode;
}

const PILLAR_ORDER: PillarGroup[] = [
  'CLASSROOM',
  'INNOVATION',
  'PROCUREMENT',
  'GENERAL',
  'SYSTEM',
];

const TERMS = ['ภาคเรียนที่ 2/2569', 'ภาคเรียนที่ 1/2569', 'ภาคเรียนที่ 1/2570'];

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  children,
}) => {
  const {
    user,
    effectiveRole,
    previewRole,
    setPreviewRole,
    academicTerm,
    setAcademicTerm,
    theme,
    toggleTheme,
    logout,
  } = useAuth();
  const { siteSettings } = useSiteSettings();

  const [collapsed, setCollapsed] = useState(false);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [welcomePopupOpen, setWelcomePopupOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: menuTreeData, isLoading: menusLoading } = useQuery({
    queryKey: ['menus', 'tree', effectiveRole],
    queryFn: () =>
      apiRequest<{ ok: boolean; tree: MenuNodeDto[]; flat: MenuNodeDto[] }>('/menus/tree', {
        previewRole,
      }),
  });

  const { data: searchData } = useQuery({
    queryKey: ['global-search', cmdQuery, effectiveRole],
    queryFn: () =>
      apiRequest<{
        ok: boolean;
        menus: MenuNodeDto[];
        students: Array<{ id: string; studentCode: string; prefix: string; firstName: string; lastName: string }>;
        assets: Array<{ id: string; assetCode: string; name: string; location: string }>;
        innovations: Array<{ id: string; code: string; title: string }>;
        tasks: Array<{ id: string; code: string; title: string }>;
      }>(`/search?q=${encodeURIComponent(cmdQuery)}`, { previewRole }),
    enabled: cmdOpen,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        setQuickCreateOpen(false);
        setWelcomePopupOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const menuTree = menuTreeData?.tree || [];
  const flatMenus = menuTreeData?.flat || [];

  // Group roots under the 4 Pillars + SYSTEM
  const groupedMenus = useMemo(() => {
    const map = new Map<PillarGroup, MenuNodeDto[]>();
    PILLAR_ORDER.forEach((p) => map.set(p, []));
    menuTree.forEach((node) => {
      const list = map.get(node.pillar_group) || [];
      list.push(node);
      map.set(node.pillar_group, list);
    });
    return map;
  }, [menuTree]);

  const activeNode = useMemo(
    () => flatMenus.find((m) => m.route_path === currentRoute),
    [flatMenus, currentRoute]
  );

  const handleMenuClick = (node: MenuNodeDto) => {
    if (node.menu_type === 'EXTERNAL_LINK' && node.config_json?.externalUrl) {
      window.open(node.config_json.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onNavigate(node.route_path, node);
    setMobileDrawerOpen(false);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const roleMeta = ROLE_METADATA[effectiveRole];

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('/dashboard');
            setMobileDrawerOpen(false);
          }}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-2xs">
            KP
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                KRUPOCK.COM
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {BRAND_CREATOR_INFO.schoolName}
              </div>
            </div>
          )}
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Scrollable Dynamic Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {/* Static Home Dashboard Entry */}
        <button
          type="button"
          onClick={() => {
            onNavigate('/dashboard');
            setMobileDrawerOpen(false);
          }}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
            currentRoute === '/dashboard'
              ? 'bg-slate-900 text-white dark:bg-indigo-600 shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
          }`}
        >
          <LayoutDashboard className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>หน้าหลัก (Bento KPI)</span>}
        </button>

        {menusLoading && (
          <div className="space-y-2 px-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-8 rounded-xl bg-slate-200/70 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        )}

        {PILLAR_ORDER.map((pillarCode) => {
          const nodes = groupedMenus.get(pillarCode) || [];
          if (nodes.length === 0) return null;
          const pMeta = PILLAR_METADATA[pillarCode];

          return (
            <div key={pillarCode} className="space-y-1">
              {(!collapsed || isMobile) && (
                <div className="px-3 pb-1 flex items-center justify-between">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {pMeta.shortTitleTh}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: pMeta.accentHex }}
                  />
                </div>
              )}

              {nodes.map((node) => {
                const hasChildren = Boolean(node.children && node.children.length > 0);
                const isExpanded = expandedIds[node.id] ?? true;
                const isActive = currentRoute === node.route_path;

                return (
                  <div key={node.id} className="space-y-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMenuClick(node)}
                        title={collapsed && !isMobile ? node.title_th : undefined}
                        className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer min-w-0 ${
                          isActive
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive ? 'bg-white/15 dark:bg-slate-900/10' : pMeta.iconBgClass
                          }`}
                        >
                          <DynamicLucideIcon name={node.icon_name} className="w-3.5 h-3.5" />
                        </span>
                        {(!collapsed || isMobile) && (
                          <span className="truncate">{node.title_th}</span>
                        )}
                      </button>

                      {hasChildren && (!collapsed || isMobile) && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(node.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {hasChildren && isExpanded && (!collapsed || isMobile) && (
                      <div className="ml-5 pl-2.5 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                        {node.children!.map((child) => {
                          const childActive = currentRoute === child.route_path;
                          return (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => handleMenuClick(child)}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                                childActive
                                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-bold'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                              }`}
                            >
                              <DynamicLucideIcon name={child.icon_name} className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{child.title_th}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Creator Signature Footer */}
      {(!collapsed || isMobile) && (
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-2.5 text-[11px]">
            <div className="font-extrabold text-slate-900 dark:text-white">
              จัดทำโดย {BRAND_CREATOR_INFO.creatorName}
            </div>
            <div className="text-slate-500 dark:text-slate-400 truncate">
              {BRAND_CREATOR_INFO.brandName} · สพฐ.
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Live Role Preview Banner for SUPER_ADMIN */}
      {user?.role === 'SUPER_ADMIN' && previewRole && (
        <div className="bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 z-50">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4" />
            <span>
              Previewing as <strong>{ROLE_METADATA[previewRole].labelTh}</strong> ({previewRole}) — เมนูฝั่งซ้ายจำลองตามสิทธิ์นี้จริง
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={previewRole}
              onChange={(e) => setPreviewRole(e.target.value as RoleCode)}
              className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-bold border border-amber-500"
            >
              {(Object.keys(ROLE_METADATA) as RoleCode[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_METADATA[r].labelTh} ({r})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setPreviewRole(null)}
              className="px-3 py-1 rounded-lg bg-slate-950 text-white text-xs font-bold cursor-pointer"
            >
              ออกจากโหมดจำลอง
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar (260px / 72px) */}
        <aside
          className={`hidden md:block shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 transition-all duration-200 sticky top-0 h-screen ${
            collapsed ? 'w-[72px]' : 'w-[260px]'
          }`}
        >
          {renderSidebarBody(false)}
        </aside>

        {/* Mobile Slide-over Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative w-[275px] max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl z-10">
              {renderSidebarBody(true)}
            </aside>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
          {/* CMS Dynamic Announcement Top Bar */}
          {siteSettings.header_config.showTopBar &&
            siteSettings.header_config.announcementText &&
            !announcementDismissed && (
              <div
                className="px-4 py-1.5 text-white text-[11px] font-bold flex items-center justify-between gap-2"
                style={{
                  background: `linear-gradient(90deg, ${siteSettings.theme_config.primaryColor || '#4F46E5'}, ${siteSettings.theme_config.accentColor || '#FF5200'})`,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    const lnk = siteSettings.header_config.announcementLink || '/showcase';
                    if (lnk.startsWith('http')) window.open(lnk, '_blank', 'noopener,noreferrer');
                    else onNavigate(lnk);
                  }}
                  className="flex items-center gap-1.5 truncate hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                  <span className="truncate">{siteSettings.header_config.announcementText}</span>
                </button>
                <button
                  type="button"
                  aria-label="ปิดแถบประกาศ"
                  onClick={() => setAnnouncementDismissed(true)}
                  className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

          {/* Sticky Top Header (64px) */}
          <header className="h-16 sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3">
            {/* Left: Collapse Toggle + Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                className="hidden md:flex p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                title={collapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
              >
                {collapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0 truncate">
                <button
                  type="button"
                  onClick={() => onNavigate('/dashboard')}
                  className="font-bold text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  KRUPOCK.COM
                </button>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                {activeNode ? (
                  <>
                    <span className="hidden sm:inline text-slate-500">
                      {PILLAR_METADATA[activeNode.pillar_group].shortTitleTh}
                    </span>
                    <span className="hidden sm:inline text-slate-300 dark:text-slate-600">/</span>
                    <span className="font-extrabold truncate">{activeNode.title_th}</span>
                  </>
                ) : (
                  <span className="font-extrabold truncate">
                    {currentRoute === '/showcase' ? 'Public Innovation Showcase' : 'แดชบอร์ด 4 เสาหลัก'}
                  </span>
                )}
              </div>
            </div>

            {/* Center: Swiggy-Inspired Pill Search Bar (Cmd/Ctrl + K) */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden xl:flex items-center justify-between w-72 min-w-0 px-3.5 py-2 rounded-full border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-500 shadow-2xs hover:border-amber-400 transition cursor-pointer shrink-0"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate whitespace-nowrap">ค้นหาเมนู นักเรียน พัสดุ...</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0 ml-2">
                <Mic className="w-3.5 h-3.5 text-[#FF5200]" />
                <kbd className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-mono flex items-center gap-0.5">
                  <Command className="w-2.5 h-2.5" />K
                </kbd>
              </span>
            </button>

            {/* Right: Extended-School Guide + Term + Quick Create Pop-up + Notif + Theme + Profile */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setWelcomePopupOpen(true)}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-105 text-white text-[11px] font-extrabold shadow-xs cursor-pointer whitespace-nowrap"
                title="เปิดเมนูลัดครูโรงเรียนขยายโอกาส (ป.1–ม.3)"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>คู่มือครู ป.1–ม.3</span>
              </button>

              <div className="relative hidden sm:flex items-center shrink-0">
                <select
                  value={academicTerm}
                  onChange={(e) => setAcademicTerm(e.target.value)}
                  className="appearance-none rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-7 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus:border-amber-400"
                >
                  {TERMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
              </div>

              {/* Quick Create Colorful Modal Trigger */}
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="px-3 sm:px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 hover:brightness-105 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">สร้างด่วน</span>
              </button>

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 relative cursor-pointer"
                  title="การแจ้งเตือน"
                >
                  <Bell className="w-4 h-4" />
                  <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-50 text-xs space-y-2">
                    <div className="font-extrabold">การแจ้งเตือนระบบ</div>
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800">
                      พบคำขอจัดซื้อ 2/2570 และ 3/2570 รออนุมัติ
                    </div>
                    <div className="p-2.5 rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200/80 dark:border-violet-800">
                      นวัตกรรม "น้องลิ้นจี่" เผยแพร่บน Showcase แล้ว
                    </div>
                  </div>
                )}
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title={theme === 'light' ? 'เปลี่ยนเป็นโหมดมืด' : 'เปลี่ยนเป็นโหมดสว่าง'}
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>

              {/* User Profile Chip */}
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
                <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  {user?.fullName.slice(0, 2) || 'KP'}
                </div>
                <div className="hidden xl:block text-left leading-tight">
                  <div className="text-xs font-bold max-w-[135px] truncate">{user?.fullName}</div>
                  <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${roleMeta.pillClass}`}>
                    {roleMeta.labelTh}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  title="ออกจากระบบ"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Main Workspace Container */}
          <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6">
            {children}
            <SiteFooter compact />
          </main>
        </div>
      </div>

      {/* Swiggy-Inspired Mobile Bottom Tab Bar with Glowing Gradient CTA Pill */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 z-40 grid grid-cols-5 gap-1 items-center">
        <button
          type="button"
          onClick={() => onNavigate('/dashboard')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer ${
            currentRoute === '/dashboard' ? 'text-[#FF5200]' : 'text-slate-500'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>หน้าหลัก</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/classroom/attendance')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer ${
            currentRoute.startsWith('/classroom') ? 'text-indigo-600' : 'text-slate-500'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>ปพ.5</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/procurement/requests')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer relative ${
            currentRoute.startsWith('/procurement') ? 'text-amber-600' : 'text-slate-500'
          }`}
        >
          <span className="px-1 rounded bg-amber-500 text-white text-[8px] font-black -mt-1 mb-0.5">
            3 ส่วน
          </span>
          <PackageCheck className="w-4 h-4" />
          <span>e-GP</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/innovation/projects')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer relative ${
            currentRoute.startsWith('/innovation') ? 'text-violet-600' : 'text-slate-500'
          }`}
        >
          <span className="px-1 rounded bg-rose-500 text-white text-[8px] font-black -mt-1 mb-0.5">
            AI
          </span>
          <Lightbulb className="w-4 h-4" />
          <span>นวัตกรรม</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickCreateOpen(true)}
          className="flex flex-col items-center justify-center py-2 px-1 rounded-2xl bg-gradient-to-r from-fuchsia-600 via-pink-500 to-[#FF5200] text-white text-[10px] font-extrabold shadow-md cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>สร้างด่วน</span>
        </button>
      </nav>

      {/* Vibrant Teacher Pop-up Modals */}
      <QuickCreatePopupModal
        open={quickCreateOpen}
        onClose={() => setQuickCreateOpen(false)}
        onNavigate={(r) => onNavigate(r)}
      />
      <TeacherWelcomePopupModal
        open={welcomePopupOpen}
        onClose={() => setWelcomePopupOpen(false)}
        onNavigate={(r) => onNavigate(r)}
      />

      {/* Global Command Palette Modal (Cmd/Ctrl + K) */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-16 px-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="พิมพ์ค้นหาเมนู, นักเรียน, ครุภัณฑ์ หค., นวัตกรรม น้องลิ้นจี่, Sony TFP..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto p-3 space-y-3 text-xs">
              {searchData?.menus && searchData.menus.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">เมนูระบบ</div>
                  {searchData.menus.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        handleMenuClick(m);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold flex items-center gap-2">
                        <DynamicLucideIcon name={m.icon_name} className="w-4 h-4 text-indigo-500" />
                        {m.title_th}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-400">{m.route_path}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchData?.innovations && searchData.innovations.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">งานนวัตกรรม</div>
                  {searchData.innovations.map((i) => (
                    <button
                      key={i.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        onNavigate('/innovation/projects');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold">{i.title}</span>
                      <span className="text-violet-600 font-mono">{i.code}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchData?.assets && searchData.assets.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">ครุภัณฑ์ & พัสดุ</div>
                  {searchData.assets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        onNavigate('/procurement/assets');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold">{a.name} ({a.location})</span>
                      <span className="text-amber-600 font-mono">{a.assetCode}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchData?.students && searchData.students.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">นักเรียน</div>
                  {searchData.students.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        onNavigate('/classroom/attendance');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold">{s.prefix}{s.firstName} {s.lastName}</span>
                      <span className="text-indigo-600 font-mono">{s.studentCode}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchData?.tasks && searchData.tasks.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">งานอื่นๆ / Sony TFP</div>
                  {searchData.tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        onNavigate('/general/projects');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex justify-between cursor-pointer"
                    >
                      <span className="font-semibold">{t.title}</span>
                      <span className="text-emerald-600 font-mono">{t.code}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
