import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BRAND_CREATOR_INFO,
  getObecAcademicYearOptions,
  PILLAR_METADATA,
  PillarGroup,
  resolveObecAcademicInfoFromDate,
  ROLE_METADATA,
} from '@obec/shared';
import {
  AlertTriangle,
  Bell,
  ChevronDown,
  ChevronRight,
  Command,
  ExternalLink,
  Home,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Mic,
  Moon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  X,
  CheckSquare,
  Lightbulb,
} from 'lucide-react';
import { SCHOOL_GRADES_LIST, useAuth } from '../context/AuthContext';
import { useSiteSettings } from '../context/SiteSettingsContext';
import { apiRequest, MenuNodeDto } from '../lib/apiClient';
import { DynamicLucideIcon } from '../components/DynamicIcon';
import { SiteFooter } from '../components/SiteFooter';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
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

const PILLAR_VISUAL: Record<
  PillarGroup,
  { gradient: string; glow: string; softBg: string; icon: string }
> = {
  CLASSROOM: {
    gradient: 'from-indigo-500 via-blue-600 to-violet-600',
    glow: 'shadow-indigo-500/30',
    softBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200',
    icon: 'GraduationCap',
  },
  INNOVATION: {
    gradient: 'from-fuchsia-500 via-purple-600 to-rose-500',
    glow: 'shadow-fuchsia-500/30',
    softBg: 'bg-fuchsia-50 dark:bg-fuchsia-950/50 text-fuchsia-700 dark:text-fuchsia-200',
    icon: 'Sparkles',
  },
  PROCUREMENT: {
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    glow: 'shadow-amber-500/30',
    softBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200',
    icon: 'PackageCheck',
  },
  GENERAL: {
    gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
    glow: 'shadow-emerald-500/30',
    softBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200',
    icon: 'Briefcase',
  },
  SYSTEM: {
    gradient: 'from-slate-700 via-slate-800 to-cyan-700',
    glow: 'shadow-cyan-500/25',
    softBg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200',
    icon: 'Settings',
  },
};

const ICON_GRADIENT_MAP: Record<string, string> = {
  indigo: 'from-indigo-500 to-violet-600',
  emerald: 'from-emerald-500 to-teal-600',
  amber: 'from-amber-500 to-orange-500',
  rose: 'from-rose-500 to-pink-600',
  sky: 'from-sky-500 to-cyan-600',
  violet: 'from-violet-500 to-fuchsia-600',
};

const OBEC_DEFAULT_INFO = resolveObecAcademicInfoFromDate();
const OBEC_YEAR_RANGE = getObecAcademicYearOptions(OBEC_DEFAULT_INFO.academicYear, 1, 2);
const TERMS = OBEC_YEAR_RANGE.flatMap((y) => [
  `ภาคเรียนที่ 2/${y}`,
  `ภาคเรียนที่ 1/${y}`,
]);

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  children,
}) => {
  const {
    user,
    effectiveRole,
    previewRole,
    activeHomeroomGrade,
    switchToSuperAdminMode,
    switchToHomeroomMode,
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
  const [popoverPillar, setPopoverPillar] = useState<PillarGroup | null>(null);
  const [popoverTop, setPopoverTop] = useState<number>(84);
  const popoverCloseTimer = useRef<number | null>(null);

  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [welcomePopupOpen, setWelcomePopupOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [defaultPwBannerDismissed, setDefaultPwBannerDismissed] = useState(false);

  const { data: menuTreeData, isLoading: menusLoading } = useQuery({
    queryKey: [
      'menus',
      'tree',
      effectiveRole,
      user?.id || 'anon',
      (user?.allowedMenuIds || []).length,
    ],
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
        setPopoverPillar(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const menuTree = menuTreeData?.tree || [];
  const flatMenus = menuTreeData?.flat || [];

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
    () => flatMenus.find((m) => m.route_path === currentRoute.split('?')[0]),
    [flatMenus, currentRoute]
  );

  const handleMenuClick = (node: MenuNodeDto) => {
    setPopoverPillar(null);
    if (node.menu_type === 'EXTERNAL_LINK' && node.config_json?.externalUrl) {
      window.open(node.config_json.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (node.config_json?.openInNewTab) {
      const targetPath = node.route_path.split('?')[0];
      if (currentRoute.split('?')[0] !== targetPath) {
        const url = node.route_path.startsWith('http')
          ? node.route_path
          : `${window.location.origin}${node.route_path}`;
        window.open(url, '_blank');
        setMobileDrawerOpen(false);
        return;
      }
    }
    onNavigate(node.route_path, node);
    setMobileDrawerOpen(false);
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const openPillarPopover = (pillar: PillarGroup, triggerEl: HTMLElement | null) => {
    if (popoverCloseTimer.current) {
      window.clearTimeout(popoverCloseTimer.current);
      popoverCloseTimer.current = null;
    }
    if (triggerEl) {
      const rect = triggerEl.getBoundingClientRect();
      const clampedTop = Math.max(68, Math.min(rect.top - 12, window.innerHeight - 430));
      setPopoverTop(clampedTop);
    }
    setPopoverPillar(pillar);
  };

  const scheduleClosePopover = () => {
    if (popoverCloseTimer.current) window.clearTimeout(popoverCloseTimer.current);
    popoverCloseTimer.current = window.setTimeout(() => {
      setPopoverPillar(null);
    }, 240);
  };

  const cancelClosePopover = () => {
    if (popoverCloseTimer.current) {
      window.clearTimeout(popoverCloseTimer.current);
      popoverCloseTimer.current = null;
    }
  };

  const roleMeta = ROLE_METADATA[effectiveRole];

  const getNodeGradient = (node: MenuNodeDto, pillarCode: PillarGroup) => {
    const custom = node.config_json?.iconGradient as string | undefined;
    if (custom && ICON_GRADIENT_MAP[custom]) return ICON_GRADIENT_MAP[custom];
    return PILLAR_VISUAL[pillarCode].gradient;
  };

  const getPopoverFlatItems = (pillarCode: PillarGroup): MenuNodeDto[] => {
    const roots = groupedMenus.get(pillarCode) || [];
    const list: MenuNodeDto[] = [];
    for (const root of roots) {
      list.push(root);
      if (root.children && root.children.length > 0) {
        list.push(...root.children);
      }
    }
    return list;
  };

  const renderSidebarBody = (isMobile = false) => {
    const isRail = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div className="h-16 px-3.5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              onNavigate('/dashboard');
              setMobileDrawerOpen(false);
            }}
            className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/30 group-hover:scale-105 transition-transform">
              KP
            </div>
            {!isRail && (
              <div className="min-w-0">
                <div className="font-black text-sm tracking-tight text-slate-900 dark:text-white truncate">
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

        {/* Scrollable React Icon Navigation */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-4">
          {/* Home Dashboard Bento Entry */}
          <button
            type="button"
            onClick={() => {
              onNavigate('/dashboard');
              setMobileDrawerOpen(false);
              setPopoverPillar(null);
            }}
            title={isRail ? 'หน้าหลัก (Bento KPI)' : undefined}
            className={`w-full flex items-center ${
              isRail ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-2'
            } rounded-2xl text-xs font-extrabold transition-all cursor-pointer ${
              currentRoute === '/dashboard'
                ? 'bg-gradient-to-r from-slate-900 to-indigo-900 dark:from-indigo-600 dark:to-violet-600 text-white shadow-md'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                currentRoute === '/dashboard'
                  ? 'bg-white/20 text-white'
                  : 'bg-gradient-to-br from-slate-800 to-indigo-700 text-white shadow-sm'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
            </span>
            {!isRail && <span className="truncate">หน้าหลัก (Bento KPI)</span>}
          </button>

          {menusLoading && (
            <div className="space-y-2 px-1">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-9 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          )}

          {/* Compact React Icon Rail Mode OR Full Expanded Sidebar with Popover Launcher */}
          {isRail ? (
            <div className="space-y-2.5 flex flex-col items-center">
              {PILLAR_ORDER.map((pillarCode) => {
                const nodes = groupedMenus.get(pillarCode) || [];
                if (nodes.length === 0) return null;
                const pMeta = PILLAR_METADATA[pillarCode];
                const vis = PILLAR_VISUAL[pillarCode];
                const flatCount = getPopoverFlatItems(pillarCode).length;
                const hasActive = getPopoverFlatItems(pillarCode).some(
                  (n) => currentRoute.split('?')[0] === n.route_path
                );
                const isOpen = popoverPillar === pillarCode;

                return (
                  <button
                    key={pillarCode}
                    type="button"
                    onMouseEnter={(e) => openPillarPopover(pillarCode, e.currentTarget)}
                    onMouseLeave={scheduleClosePopover}
                    onClick={(e) =>
                      setPopoverPillar((cur) => {
                        if (cur === pillarCode) return null;
                        openPillarPopover(pillarCode, e.currentTarget);
                        return pillarCode;
                      })
                    }
                    title={pMeta.shortTitleTh}
                    className={`relative w-12 h-12 rounded-2xl bg-gradient-to-br ${vis.gradient} text-white flex items-center justify-center shadow-lg ${vis.glow} cursor-pointer transition-all duration-200 hover:scale-110 ${
                      hasActive || isOpen ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-slate-900 scale-105' : 'opacity-90 hover:opacity-100'
                    }`}
                  >
                    <DynamicLucideIcon name={vis.icon} className="w-5 h-5" />
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-white text-slate-900 text-[9.5px] font-black shadow flex items-center justify-center">
                      {flatCount}
                    </span>
                  </button>
                );
              })}

              {effectiveRole === 'SUPER_ADMIN' && (
                <button
                  type="button"
                  onClick={() => onNavigate('/system/menus')}
                  title="เพิ่มเมนู LMS / CMS"
                  className="w-11 h-11 rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 flex items-center justify-center cursor-pointer transition hover:scale-105"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}

              {user?.role === 'SUPER_ADMIN' && effectiveRole === 'SUPER_ADMIN' && (
                <a
                  href="https://imsook-dorm-billing-njak.vercel.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="ระบบจัดการหอพักอิ่มสุข (เฉพาะ Super Admin)"
                  className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm hover:brightness-110 flex items-center justify-center cursor-pointer transition hover:scale-105"
                >
                  <Home className="w-5 h-5" />
                </a>
              )}
            </div>
          ) : (
            PILLAR_ORDER.map((pillarCode) => {
              const nodes = groupedMenus.get(pillarCode) || [];
              if (nodes.length === 0) return null;
              const pMeta = PILLAR_METADATA[pillarCode];
              const vis = PILLAR_VISUAL[pillarCode];
              const flatCount = getPopoverFlatItems(pillarCode).length;

              return (
                <div key={pillarCode} className="space-y-1">
                  {/* Pillar Header + Floating React Popover Trigger */}
                  <div className="px-2 pb-1 flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-lg bg-gradient-to-br ${vis.gradient} text-white flex items-center justify-center shadow-xs shrink-0`}
                      >
                        <DynamicLucideIcon name={vis.icon} className="w-3 h-3" />
                      </span>
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                        {pMeta.shortTitleTh}
                      </span>
                    </div>
                    {!isMobile && (
                      <button
                        type="button"
                        onMouseEnter={(e) => openPillarPopover(pillarCode, e.currentTarget)}
                        onMouseLeave={scheduleClosePopover}
                        onClick={(e) =>
                          setPopoverPillar((cur) => {
                            if (cur === pillarCode) return null;
                            openPillarPopover(pillarCode, e.currentTarget);
                            return pillarCode;
                          })
                        }
                        title={`เปิดป๊อปอัปเมนูด่วน ${pMeta.shortTitleTh} (${flatCount})`}
                        className="px-1.5 py-0.5 rounded-lg bg-slate-100 hover:bg-indigo-100 dark:bg-slate-800 dark:hover:bg-indigo-950 text-slate-500 hover:text-indigo-700 dark:hover:text-indigo-300 text-[9.5px] font-black inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <LayoutGrid className="w-3 h-3" />
                        <span>{flatCount}</span>
                      </button>
                    )}
                  </div>

                  {nodes.map((node) => {
                    const hasChildren = Boolean(node.children && node.children.length > 0);
                    const isExpanded = expandedIds[node.id] ?? true;
                    const isActive = currentRoute.split('?')[0] === node.route_path;
                    const grad = getNodeGradient(node, pillarCode);

                    return (
                      <div key={node.id} className="space-y-0.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMenuClick(node)}
                            className={`flex-1 flex items-center gap-2.5 px-2.5 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer min-w-0 group ${
                              isActive
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center shrink-0 shadow-xs group-hover:scale-110 transition-transform`}
                            >
                              <DynamicLucideIcon name={node.icon_name} className="w-3.5 h-3.5" />
                            </span>
                            <span className="truncate flex-1 text-left">{node.title_th}</span>
                            {node.config_json?.badgeText && (
                              <span className="px-1.5 py-0.5 rounded-md bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-200 text-[9px] font-black shrink-0">
                                {node.config_json.badgeText}
                              </span>
                            )}
                          </button>

                          {hasChildren && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(node.id)}
                              className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {hasChildren && isExpanded && (
                          <div className="ml-4 pl-2.5 border-l-2 border-slate-200/80 dark:border-slate-800 space-y-0.5">
                            {node.children!.map((child) => {
                              const childActive = currentRoute.split('?')[0] === child.route_path;
                              const childGrad = getNodeGradient(child, pillarCode);
                              return (
                                <button
                                  key={child.id}
                                  type="button"
                                  onClick={() => handleMenuClick(child)}
                                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-xl text-xs transition-all cursor-pointer group ${
                                    childActive
                                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200 font-extrabold shadow-2xs'
                                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                                  }`}
                                >
                                  <span
                                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${
                                      childActive
                                        ? `bg-gradient-to-br ${childGrad} text-white shadow-xs`
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                                    }`}
                                  >
                                    <DynamicLucideIcon name={child.icon_name} className="w-3.5 h-3.5" />
                                  </span>
                                  <span className="truncate flex-1 text-left">{child.title_th}</span>
                                  {Boolean(child.config_json?.openInNewTab) && (
                                    <ExternalLink
                                      className="w-3 h-3 opacity-60 shrink-0"
                                      aria-label="เปิดในแท็บใหม่"
                                    />
                                  )}
                                  {child.config_json?.pageTemplate && (
                                    <span className="px-1 py-0.5 rounded bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-200 text-[8.5px] font-black shrink-0">
                                      {child.config_json.pageTemplate === 'LMS_COURSE'
                                        ? 'LMS'
                                        : child.config_json.pageTemplate === 'CMS_ARTICLE'
                                        ? 'CMS'
                                        : 'APP'}
                                    </span>
                                  )}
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
            })
          )}
        </div>

        {/* Footer: Quick LMS/CMS Menu Add + Creator Signature */}
        {!isRail && (
          <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
            {effectiveRole === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => {
                  onNavigate('/system/menus');
                  setMobileDrawerOpen(false);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 hover:brightness-105 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มเมนู / LMS / CMS
              </button>
            )}
            {user?.role === 'SUPER_ADMIN' && effectiveRole === 'SUPER_ADMIN' && (
              <a
                href="https://imsook-dorm-billing-njak.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>ระบบจัดการหอพักอิ่มสุข</span>
                <ExternalLink className="w-3 h-3 opacity-85" />
              </a>
            )}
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
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Security Alert Strip if account is still using factory default password */}
      {user?.usingDefaultPassword && !defaultPwBannerDismissed && (
        <div
          data-testid="default-password-security-banner"
          className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 z-50 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>แจ้งเตือนความปลอดภัยบัญชี (@{user.username}):</strong> ขณะนี้ยังใช้รหัสผ่านเริ่มต้นของระบบ กรุณาตั้งรหัสผ่านใหม่ส่วนตัวของคุณทันที
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setChangePasswordOpen(true)}
              className="px-3.5 py-1 rounded-full bg-white text-rose-700 hover:bg-amber-50 font-black text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>ตั้งรหัสผ่านใหม่เดี๋ยวนี้</span>
            </button>
            {user.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                onClick={() => onNavigate('/system/permissions')}
                className="px-3 py-1 rounded-full bg-slate-950/30 hover:bg-slate-950/45 text-white font-bold text-xs cursor-pointer hidden sm:inline-flex"
              >
                จัดการบัญชีแอดมินทั้งหมด
              </button>
            )}
            <button
              type="button"
              onClick={() => setDefaultPwBannerDismissed(true)}
              aria-label="ซ่อนแถบแจ้งเตือนชั่วคราว"
              className="p-1 rounded-full hover:bg-white/20 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Homeroom Teacher Scope Banner (when Super Admin switches to Homeroom Teacher Mode) */}
      {user?.role === 'SUPER_ADMIN' && effectiveRole !== 'SUPER_ADMIN' && (
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 z-50">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 shrink-0" />
            <span>
              กำลังใช้งาน <strong>โหมดครูประจำชั้น ({activeHomeroomGrade || 'ป.4'})</strong> — ทุกเมนูแสดงผลเฉพาะข้อมูลชั้น{' '}
              <strong>{activeHomeroomGrade || 'ป.4'}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={activeHomeroomGrade || 'ป.4'}
              onChange={(e) => switchToHomeroomMode(e.target.value)}
              className="rounded-lg bg-white text-slate-900 px-2.5 py-1 text-xs font-black cursor-pointer"
            >
              {SCHOOL_GRADES_LIST.map((g) => (
                <option key={g} value={g}>
                  ครูประจำชั้น {g}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={switchToSuperAdminMode}
              className="px-3 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-white text-xs font-black cursor-pointer inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> กลับโหมด Super Admin
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Left Sidebar (268px expanded / 76px React Icon Rail) */}
        <aside
          className={`hidden md:block shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 transition-all duration-200 sticky top-0 h-screen z-30 ${
            collapsed ? 'w-[76px]' : 'w-[268px]'
          }`}
        >
          {renderSidebarBody(false)}
        </aside>

        {/* Floating Glassmorphic React Popover Submenu Card (Left Sidebar Flyout) */}
        {popoverPillar && (
          <div
            onMouseEnter={cancelClosePopover}
            onMouseLeave={scheduleClosePopover}
            style={{
              left: collapsed ? 84 : 276,
              top: popoverTop,
            }}
            className="hidden md:flex fixed z-50 w-[330px] max-h-[75vh] flex-col rounded-[24px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-700 shadow-2xl overflow-hidden animate-popup-spring"
          >
            <div
              className={`p-3.5 bg-gradient-to-r ${PILLAR_VISUAL[popoverPillar].gradient} text-white flex items-center justify-between gap-2`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                  <DynamicLucideIcon name={PILLAR_VISUAL[popoverPillar].icon} className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-black truncate">
                    {PILLAR_METADATA[popoverPillar].titleTh}
                  </div>
                  <div className="text-[10px] opacity-90 truncate">
                    เลือกฟังก์ชันหรือโมดูลด้านล่าง ({getPopoverFlatItems(popoverPillar).length} รายการ)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopoverPillar(null)}
                className="p-1 rounded-full bg-white/20 hover:bg-white/30 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 grid grid-cols-1 gap-1.5">
              {getPopoverFlatItems(popoverPillar).map((item) => {
                const active = currentRoute.split('?')[0] === item.route_path;
                const grad = getNodeGradient(item, popoverPillar);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMenuClick(item)}
                    className={`w-full text-left p-2 rounded-2xl flex items-center gap-2.5 transition-all cursor-pointer group ${
                      active
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 ring-1 ring-indigo-300 dark:ring-indigo-700'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span
                      className={`w-9 h-9 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform`}
                    >
                      <DynamicLucideIcon name={item.icon_name} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                          {item.title_th}
                        </span>
                        {Boolean(item.config_json?.openInNewTab) && (
                          <ExternalLink className="w-3 h-3 text-indigo-500 shrink-0" />
                        )}
                        {item.config_json?.pageTemplate && (
                          <span className="px-1.5 py-0.5 rounded-md bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-200 text-[9px] font-black">
                            {item.config_json.pageTemplate === 'LMS_COURSE'
                              ? 'LMS'
                              : item.config_json.pageTemplate === 'CMS_ARTICLE'
                              ? 'CMS'
                              : 'APP'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {item.config_json?.subtitle || item.title_en || item.route_path}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-500 shrink-0" />
                  </button>
                );
              })}
            </div>

            {effectiveRole === 'SUPER_ADMIN' && (
              <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => {
                    setPopoverPillar(null);
                    onNavigate('/system/menus');
                  }}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มเมนูใหม่ในกลุ่มนี้ (LMS / CMS)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mobile Slide-over Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-xs"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside className="relative w-[280px] max-w-[86vw] bg-white dark:bg-slate-900 h-full shadow-2xl z-10">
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
          <header className="h-16 sticky top-0 z-30 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2.5">
            {/* Left: Collapse Rail Toggle + Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setCollapsed((v) => !v);
                  setPopoverPillar(null);
                }}
                className="hidden md:flex p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                title={collapsed ? 'ขยายแถบเมนูเต็ม' : 'ย่อเป็นแถบไอคอน React Popover'}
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
                  <span className="font-extrabold truncate">{activeNode.title_th}</span>
                ) : (
                  <span className="font-extrabold truncate">
                    {currentRoute === '/showcase' ? 'Public Showcase' : 'แดชบอร์ด 4 เสาหลัก'}
                  </span>
                )}
              </div>
            </div>

            {/* Center: 2-Mode Switcher Pill (Super Admin ↔ ครูประจำชั้น + เลือกชั้น) */}
            {user?.role === 'SUPER_ADMIN' && (
              <div className="hidden lg:flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-[11px] font-black shrink-0">
                <button
                  type="button"
                  onClick={switchToSuperAdminMode}
                  className={`px-3 py-1 rounded-full inline-flex items-center gap-1 transition cursor-pointer ${
                    effectiveRole === 'SUPER_ADMIN'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Super Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchToHomeroomMode(activeHomeroomGrade || 'ป.4')}
                  className={`px-3 py-1 rounded-full inline-flex items-center gap-1 transition cursor-pointer ${
                    effectiveRole !== 'SUPER_ADMIN'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>ครูประจำชั้น</span>
                </button>
                {effectiveRole !== 'SUPER_ADMIN' && (
                  <select
                    value={activeHomeroomGrade || 'ป.4'}
                    onChange={(e) => switchToHomeroomMode(e.target.value)}
                    className="rounded-full bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 text-[11px] font-black cursor-pointer"
                  >
                    {SCHOOL_GRADES_LIST.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Right Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="hidden 2xl:flex items-center justify-between w-48 px-3 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-500 hover:border-amber-400 transition cursor-pointer"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Search className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">ค้นหาด่วน...</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-mono flex items-center gap-0.5">
                  <Command className="w-2.5 h-2.5" />K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="2xl:hidden p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="ค้นหาด่วน (Cmd/Ctrl+K)"
              >
                <Search className="w-4 h-4" />
              </button>

              <div className="relative hidden sm:flex items-center shrink-0">
                <select
                  value={academicTerm}
                  onChange={(e) => setAcademicTerm(e.target.value)}
                  title="ปีการศึกษาและภาคเรียนตามหลักสูตร สพฐ. (เทอม 1: พ.ค.–ต.ค. · เทอม 2: พ.ย.–เม.ย.)"
                  className="appearance-none rounded-full border border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-7 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus:border-amber-400"
                >
                  {Array.from(new Set([academicTerm, ...TERMS])).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5" />
              </div>

              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="px-3 py-1.5 rounded-full bg-gradient-to-r from-[#FF5200] to-amber-500 hover:brightness-105 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">สร้างด่วน</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 relative cursor-pointer"
                  title="การแจ้งเตือน"
                >
                  <Bell className="w-4 h-4" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-3 z-50 text-xs space-y-2">
                    <div className="font-extrabold">สถานะระบบ KRUPOCK.COM</div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800">
                      เชื่อมต่อฐานข้อมูลกลาง Supabase Postgres 17 พร้อมบันทึกข้อมูลจริง
                    </div>
                  </div>
                )}
              </div>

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
                  <div className="text-xs font-bold max-w-[130px] truncate">{user?.fullName}</div>
                  <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${roleMeta.pillClass}`}>
                    {effectiveRole === 'SUPER_ADMIN'
                      ? 'Super Admin'
                      : `ครูประจำชั้น ${activeHomeroomGrade || ''}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setChangePasswordOpen(true)}
                  className={`p-1.5 rounded-lg cursor-pointer transition ${
                    user?.usingDefaultPassword
                      ? 'text-amber-600 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 ring-1 ring-amber-300'
                      : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40'
                  }`}
                  title="ตั้งค่ารหัสผ่าน / เปลี่ยนชื่อผู้ใช้"
                >
                  <KeyRound className="w-4 h-4" />
                </button>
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

      {/* Mobile Bottom Tab Bar */}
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
          onClick={() => onNavigate('/classroom/timetable')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer ${
            currentRoute.startsWith('/classroom') ? 'text-indigo-600' : 'text-slate-500'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>ตาราง/ปพ.5</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/procurement/requests')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer ${
            currentRoute.startsWith('/procurement') ? 'text-amber-600' : 'text-slate-500'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>พัสดุ</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/innovation/projects')}
          className={`flex flex-col items-center py-1 rounded-xl text-[10.5px] font-bold cursor-pointer ${
            currentRoute.startsWith('/innovation') ? 'text-violet-600' : 'text-slate-500'
          }`}
        >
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

      {/* Global Command Palette (Cmd/Ctrl + K) */}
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
                placeholder="พิมพ์ค้นหาเมนู LMS/CMS, นักเรียน, ครุภัณฑ์..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <Mic className="w-4 h-4 text-[#FF5200]" />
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
              {searchData?.assets && searchData.assets.length > 0 && (
                <div>
                  <div className="text-[10.5px] font-bold text-slate-400 uppercase px-2 mb-1">ครุภัณฑ์ &amp; พัสดุ</div>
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
            </div>
          </div>
        </div>
      )}

      <ChangePasswordModal
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
      />
    </div>
  );
};
