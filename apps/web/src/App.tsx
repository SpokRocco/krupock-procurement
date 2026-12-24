import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, Home } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { AppShell } from './layouts/AppShell';
import { apiRequest, MenuNodeDto, type Pp5ExportMode } from './lib/apiClient';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MenuBuilderPage } from './pages/admin/MenuBuilderPage';
import { CmsSettingsPage } from './pages/admin/CmsSettingsPage';
import { AdminPermissionsPage } from './pages/admin/AdminPermissionsPage';
import { SuperAdminBackupPage } from './pages/admin/SuperAdminBackupPage';
import { DynamicCustomPage } from './pages/DynamicCustomPage';
import { ClassroomPage } from './pages/ClassroomPage';
import { Pp5DocumentsHubPage } from './pages/Pp5DocumentsHubPage';
import { TeacherTimetableAndRosterPage } from './pages/TeacherTimetableAndRosterPage';
import { SchoolReportCardPage } from './pages/SchoolReportCardPage';
import { ClassroomHealthMilkPage } from './pages/ClassroomHealthMilkPage';
import { ClassroomSavingsPage } from './pages/ClassroomSavingsPage';
import { ClassroomProjectReportsPage } from './pages/ClassroomProjectReportsPage';
import { ClassroomAcademicCalendarPage } from './pages/ClassroomAcademicCalendarPage';
import { MasterDirectoryPage } from './pages/MasterDirectoryPage';
import { StudentIdCardStudioPage } from './pages/StudentIdCardStudioPage';
import { PublicSharedPp5Page } from './pages/PublicSharedPp5Page';
import { PublicSharedSavingsInfographicPage } from './pages/PublicSharedSavingsInfographicPage';
import { PublicSoarParticipatePage } from './pages/PublicSoarParticipatePage';
import { InnovationShowcasePage } from './pages/InnovationShowcasePage';
import { InnovationIotFarmPage } from './pages/InnovationIotFarmPage';
import { InnovationSoarAnalysisPage } from './pages/InnovationSoarAnalysisPage';
import { TalentScreeningInnovationPage } from './pages/TalentScreeningInnovationPage';
import { StudentInteractiveTalentKiosk } from './components/talent/StudentInteractiveTalentKiosk';
import { PublicIotMobileAppPage } from './pages/PublicIotMobileAppPage';
import { PublicSmartFarmPage } from './pages/PublicSmartFarmPage';
import { PublicRandomizerPage } from './pages/PublicRandomizerPage';
import { PublicAssetQrPage } from './pages/PublicAssetQrPage';
import { LycheeStudioPage } from './pages/LycheeStudioPage';
import { ProcurementAssetPage } from './pages/ProcurementAssetPage';
import { GeneralSonyTfpPage } from './pages/GeneralSonyTfpPage';
import { ReportsCenterPage } from './pages/ReportsCenterPage';
import { UsersAuditPage } from './pages/UsersAuditPage';
import {
  NongLycheeAssistantCard,
  NongLycheeFloatingLauncher,
} from './components/NongLycheePopupWindow';
import { RoutePhotoSlideManager } from './components/PhotoSlidePopupModal';

function MainRouter() {
  const { user, effectiveRole, previewRole } = useAuth();
  const [route, setRoute] = useState<string>(() => {
    const p = window.location.pathname;
    const qs = window.location.search || '';
    return p && p !== '/' ? `${p}${qs}` : `/dashboard${qs}`;
  });
  const [publicShowcaseOpen, setPublicShowcaseOpen] = useState(
    () => window.location.pathname === '/showcase'
  );

  // Sync allowed dynamic menus for Frontend Route Guard
  const { data: guardedMenuData } = useQuery({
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
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const navigate = (nextRoute: string, _node?: MenuNodeDto) => {
    setRoute(nextRoute);
    window.history.pushState({}, '', nextRoute);
  };

  // Sync URL cleanly to /smart-farm when a logged-in student lands on /, /dashboard, or /login
  useEffect(() => {
    const cleanPath = route.split('?')[0];
    if (
      user?.role === 'VIEWER_STUDENT' &&
      (cleanPath === '/' || cleanPath === '/dashboard' || cleanPath === '/login')
    ) {
      window.history.replaceState({}, '', '/smart-farm');
      setRoute('/smart-farm');
    }
  }, [user?.role, route]);

  // Standalone Pop-out Window for Nong Lychee AI School Mascot (/lychee)
  if (route.split('?')[0] === '/lychee') {
    return <NongLycheeAssistantCard standalone />;
  }

  // Public Tokenized Read-Only Academic Report Viewer (/share/pp5/:token)
  const routePathOnly = route.split('?')[0];
  if (routePathOnly.startsWith('/share/pp5/')) {
    const shareToken = routePathOnly.replace('/share/pp5/', '').replace(/\/$/, '');
    const params = new URLSearchParams(window.location.search || route.split('?')[1] || '');
    const rawMode = (params.get('mode') || 'FULL_PP5').toUpperCase();
    const validModes: Pp5ExportMode[] = ['FULL_PP5', 'RANKING', 'INDIVIDUAL_PP6', 'TRAITS_SUMMARY'];
    const initialMode: Pp5ExportMode = (validModes as string[]).includes(rawMode)
      ? (rawMode as Pp5ExportMode)
      : 'FULL_PP5';
    return <PublicSharedPp5Page token={shareToken} initialMode={initialMode} />;
  }

  // Public Tokenized Savings Infographic Viewer via QR Code / Social Share (/share/savings/:token)
  if (routePathOnly.startsWith('/share/savings/')) {
    const shareToken = routePathOnly.replace('/share/savings/', '').replace(/\/$/, '');
    return <PublicSharedSavingsInfographicPage shareToken={shareToken} />;
  }

  // Public Tokenized Participatory SOAR Board via QR Code (/share/soar/:token)
  if (routePathOnly.startsWith('/share/soar/')) {
    const shareToken = routePathOnly.replace('/share/soar/', '').replace(/\/$/, '');
    return <PublicSoarParticipatePage shareToken={shareToken} />;
  }

  // Public Mobile QR Remote App for KidBright IoT Smart Farm (/iot-remote/:shareCode)
  if (routePathOnly.startsWith('/iot-remote/')) {
    const shareCode = routePathOnly.replace('/iot-remote/', '').replace(/\/$/, '');
    return <PublicIotMobileAppPage shareCode={shareCode} />;
  }

  // Public Ban Hadket Christmas Day & Multi-Mode Student Randomizer (/randomizer, /christmas-randomizer)
  if (
    routePathOnly === '/randomizer' ||
    routePathOnly === '/christmas-randomizer' ||
    routePathOnly.startsWith('/randomizer/')
  ) {
    return (
      <>
        <PublicRandomizerPage
          onNavigate={(nextUrl) => {
            if (/^https?:\/\//i.test(nextUrl)) {
              window.open(nextUrl, '_blank', 'noopener,noreferrer');
              return;
            }
            const normalized = nextUrl.startsWith('/') ? nextUrl : `/${nextUrl}`;
            setPublicShowcaseOpen(normalized === '/showcase' || normalized.startsWith('/showcase#'));
            navigate(normalized);
          }}
          onReturnHome={() => {
            setPublicShowcaseOpen(false);
            navigate(user && user.role !== 'VIEWER_STUDENT' ? '/dashboard' : '/');
          }}
        />
        <RoutePhotoSlideManager
          currentRoute="/randomizer"
          onNavigate={(url, newTab) => {
            if (newTab || /^https?:\/\//i.test(url)) {
              window.open(url, '_blank', 'noopener,noreferrer');
            } else {
              setPublicShowcaseOpen(url === '/showcase' || url.startsWith('/showcase#'));
              navigate(url);
            }
          }}
        />
      </>
    );
  }

  // Public Smart Farm Live Showcase & Student/Admin Login-Gated Control (/smart-farm)
  if (
    routePathOnly === '/smart-farm' ||
    routePathOnly === '/iot-farm-public' ||
    (user?.role === 'VIEWER_STUDENT' &&
      (routePathOnly === '/' || routePathOnly === '/dashboard' || routePathOnly === '/login'))
  ) {
    return (
      <>
        <PublicSmartFarmPage
          onReturnHome={() => {
            navigate(user && user.role !== 'VIEWER_STUDENT' ? '/dashboard' : '/');
          }}
        />
        <RoutePhotoSlideManager
          currentRoute="/smart-farm"
          onNavigate={(url, newTab) => {
            if (newTab || /^https?:\/\//i.test(url)) {
              window.open(url, '_blank', 'noopener,noreferrer');
            } else {
              navigate(url);
            }
          }}
        />
      </>
    );
  }

  // Public Interactive Student Self-Assessment Kiosk for OBEC Special Talent Screening (/talent-kiosk)
  if (routePathOnly === '/talent-kiosk' || routePathOnly.startsWith('/talent-kiosk/')) {
    return (
      <StudentInteractiveTalentKiosk
        standalone
        onExitStandalone={() => {
          if (window.opener && !window.opener.closed) {
            try {
              window.opener.focus();
              window.close();
            } catch {
              // fallback below
            }
            window.setTimeout(() => {
              if (!window.closed) {
                navigate(user ? '/dashboard' : '/');
              }
            }, 180);
            return;
          }
          navigate(user ? '/dashboard' : '/');
        }}
      />
    );
  }

  // Public Asset QR Code Sticker Info Pop-up Page (/asset-qr/:code)
  if (routePathOnly.startsWith('/asset-qr/')) {
    const rawCode = routePathOnly.replace('/asset-qr/', '').replace(/\/$/, '');
    let decoded = rawCode;
    try {
      decoded = decodeURIComponent(rawCode);
    } catch {
      /* keep raw */
    }
    return <PublicAssetQrPage assetCode={decoded} />;
  }

  if ((publicShowcaseOpen || routePathOnly === '/showcase' || routePathOnly.startsWith('/showcase/')) && !user) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 p-4 sm:p-8 max-w-6xl mx-auto">
        <InnovationShowcasePage
          showcaseMode
          onNavigate={(nextUrl) => {
            setPublicShowcaseOpen(nextUrl === '/showcase' || nextUrl.startsWith('/showcase#'));
            navigate(nextUrl);
          }}
          onExitShowcase={() => {
            setPublicShowcaseOpen(false);
            setRoute('/login');
            window.history.pushState({}, '', '/login');
          }}
        />
        <NongLycheeFloatingLauncher />
        <RoutePhotoSlideManager
          currentRoute="/showcase"
          onNavigate={(url, newTab) => {
            if (newTab || /^https?:\/\//i.test(url)) {
              window.open(url, '_blank', 'noopener,noreferrer');
            } else {
              setPublicShowcaseOpen(url === '/showcase' || url.startsWith('/showcase#'));
              navigate(url);
            }
          }}
        />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage
          onOpenShowcase={() => {
            setPublicShowcaseOpen(true);
            window.history.pushState({}, '', '/showcase');
          }}
          onNavigatePublic={(url, openInNewTab) => {
            const clean = url.trim();
            if (!clean) return;
            if (openInNewTab || /^https?:\/\//i.test(clean)) {
              const target = /^https?:\/\//i.test(clean)
                ? clean
                : `${window.location.origin}${clean.startsWith('/') ? clean : `/${clean}`}`;
              window.open(target, '_blank', 'noopener,noreferrer');
              return;
            }
            const normalized = clean.startsWith('/') ? clean : `/${clean}`;
            if (normalized === '/showcase' || normalized.startsWith('/showcase#')) {
              setPublicShowcaseOpen(true);
              window.history.pushState({}, '', normalized);
              return;
            }
            setPublicShowcaseOpen(false);
            navigate(normalized);
          }}
        />
        <NongLycheeFloatingLauncher />
      </>
    );
  }

  const basePath = route.split('?')[0];
  const queryString = route.split('?')[1] || '';
  const searchParams = new URLSearchParams(queryString);

  // Frontend Dynamic Route Guard for teachers with granular per-menu RBAC permissions
  const isRouteBlockedForTeacher = (() => {
    if (user.role === 'SUPER_ADMIN' && effectiveRole === 'SUPER_ADMIN') return false;
    if (!user.useCustomMenuPermissions) return false;
    if (basePath === '/' || basePath === '/dashboard' || basePath === '/showcase') return false;
    // Block all /system/* and /admin/* paths for non-super-admins
    if (basePath.startsWith('/system') || basePath.startsWith('/admin')) return true;
    const allowedFlat = guardedMenuData?.flat;
    if (!allowedFlat) return false; // still loading
    const allowedPaths = allowedFlat.map((m) => m.route_path.split('?')[0]);
    if (allowedPaths.some((p) => p === basePath || (p !== '/' && basePath.startsWith(`${p}/`)))) {
      return false;
    }
    // Strict exact route enforcement: if teacher typed a specific sub-route under a pillar,
    // allow only when they hold the root route of that pillar OR the exact sub-route!
    const allowedSet = new Set(allowedPaths);
    if (basePath.startsWith('/classroom') && allowedSet.has('/classroom')) return false;
    if (basePath.startsWith('/innovation') && allowedSet.has('/innovation')) return false;
    if (basePath.startsWith('/procurement') && allowedSet.has('/procurement')) return false;
    if (basePath.startsWith('/general') && allowedSet.has('/general')) return false;
    if (basePath.startsWith('/reports') && allowedSet.has('/reports')) return false;
    return true;
  })();

  const renderForbiddenGuard = (reason: string) => (
    <div className="max-w-xl mx-auto mt-10 rounded-[28px] border-2 border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 p-8 text-center shadow-lg space-y-4">
      <div className="w-16 h-16 mx-auto rounded-3xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center">
        <ShieldAlert className="w-8 h-8" />
      </div>
      <h2 className="text-xl font-black text-slate-900 dark:text-white">
        ไม่มีสิทธิ์เข้าถึงหน้านี้ (Access Restricted)
      </h2>
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {reason}
      </p>
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="px-6 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs inline-flex items-center gap-2 shadow-md cursor-pointer"
      >
        <Home className="w-4 h-4" /> กลับไปยังหน้าหลักแดชบอร์ด
      </button>
    </div>
  );

  const renderPage = () => {
    if (isRouteBlockedForTeacher) {
      return renderForbiddenGuard(
        `บัญชีของคุณ (@${user.username}) ยังไม่ได้รับการเปิดสิทธิ์เข้าใช้งานหน้า "${basePath}" กรุณาติดต่อผู้ดูแลระบบโรงเรียน (Super Admin) เพื่อเปิดสิทธิ์เมนูนี้ในหน้าจัดการสิทธิ์ครู`
      );
    }
    if (basePath === '/dashboard' || basePath === '/') {
      return <DashboardPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/system/permissions') || basePath.startsWith('/admin/permissions')) {
      if (user.role !== 'SUPER_ADMIN' || effectiveRole !== 'SUPER_ADMIN') {
        return renderForbiddenGuard(
          'หน้าจัดการสิทธิ์ครูและรหัสคำเชิญสงวนสิทธิ์เฉพาะระดับ SUPER_ADMIN เท่านั้น'
        );
      }
      return <AdminPermissionsPage />;
    }
    if (basePath.startsWith('/system/backup') || basePath.startsWith('/admin/backup')) {
      if (user.role !== 'SUPER_ADMIN' || effectiveRole !== 'SUPER_ADMIN') {
        return renderForbiddenGuard(
          'หน้าสำรองข้อมูลระบบและ Database Schema สงวนสิทธิ์เฉพาะบัญชี SUPER_ADMIN เท่านั้น'
        );
      }
      return <SuperAdminBackupPage />;
    }
    if (basePath.startsWith('/system/menus') || basePath.startsWith('/admin/menus')) {
      if (user.role !== 'SUPER_ADMIN' || effectiveRole !== 'SUPER_ADMIN') {
        return renderForbiddenGuard(
          `หน้าจัดการเมนูไดนามิกสงวนสิทธิ์เฉพาะระดับ SUPER_ADMIN เท่านั้น (ขณะนี้กำลังจำลองเป็น ${effectiveRole})`
        );
      }
      return <MenuBuilderPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/system/cms') || basePath.startsWith('/admin/cms')) {
      if (user.role !== 'SUPER_ADMIN' || effectiveRole !== 'SUPER_ADMIN') {
        return renderForbiddenGuard(
          `หน้าตั้งค่าเว็บไซต์ CMS & หน้าบ้านสงวนสิทธิ์เฉพาะระดับ SUPER_ADMIN เท่านั้น (ขณะนี้กำลังจำลองเป็น ${effectiveRole})`
        );
      }
      const rawTab = String(searchParams.get('tab') || '').toUpperCase();
      const validCmsTabs = ['SITE', 'THEME_HEADER', 'FOOTER', 'SEO', 'CONTENTS', 'AI_VOICE'] as const;
      const initialCmsTab = (validCmsTabs as readonly string[]).includes(rawTab)
        ? (rawTab as (typeof validCmsTabs)[number])
        : undefined;
      return <CmsSettingsPage onNavigate={navigate} initialTab={initialCmsTab} />;
    }
    if (basePath.startsWith('/system/audit') || basePath.startsWith('/admin/audit')) {
      if (user.role !== 'SUPER_ADMIN' && user.role !== 'EXECUTIVE') {
        return renderForbiddenGuard('หน้าผู้ใช้งานและ Audit Logs สงวนสิทธิ์เฉพาะผู้ดูแลระบบหรือผู้บริหารเท่านั้น');
      }
      return <UsersAuditPage />;
    }
    if (basePath.startsWith('/custom/')) {
      const slug = basePath.replace('/custom/', '').replace(/\/$/, '');
      return <DynamicCustomPage slug={slug} />;
    }
    if (basePath.startsWith('/classroom/student-id-cards')) {
      return <StudentIdCardStudioPage />;
    }
    if (basePath.startsWith('/classroom/master-directory')) {
      return <MasterDirectoryPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/classroom/academic-calendar')) {
      return <ClassroomAcademicCalendarPage />;
    }
    if (basePath.startsWith('/classroom/project-reports')) {
      return <ClassroomProjectReportsPage />;
    }
    if (basePath.startsWith('/classroom/savings')) {
      return <ClassroomSavingsPage />;
    }
    if (basePath.startsWith('/classroom/health-milk')) {
      return <ClassroomHealthMilkPage />;
    }
    if (basePath.startsWith('/classroom/school-report')) {
      return <SchoolReportCardPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/classroom/timetable') || basePath.startsWith('/classroom/roster')) {
      return (
        <TeacherTimetableAndRosterPage
          onNavigate={navigate}
          initialTab={
            basePath.startsWith('/classroom/roster')
              ? 'roster'
              : (searchParams.get('tab') as 'timetable' | 'roster' | 'curriculum' | 'backoffice') ||
                'timetable'
          }
        />
      );
    }
    if (basePath.startsWith('/classroom/pp5-hub') || basePath.startsWith('/classroom/gradebook')) {
      return (
        <Pp5DocumentsHubPage
          initialDocId={searchParams.get('docId') || undefined}
          onNavigate={navigate}
        />
      );
    }
    if (basePath.startsWith('/classroom')) {
      return <ClassroomPage initialRoute={basePath} onNavigate={navigate} />;
    }
    if (basePath === '/showcase') {
      return <InnovationShowcasePage showcaseMode onNavigate={navigate} />;
    }
    if (basePath.startsWith('/innovation/soar-analysis')) {
      return <InnovationSoarAnalysisPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/innovation/talent-screening')) {
      return <TalentScreeningInnovationPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/innovation/iot-farm')) {
      return <InnovationIotFarmPage />;
    }
    if (basePath.startsWith('/innovation/lychee')) {
      return <LycheeStudioPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/innovation')) {
      return <InnovationShowcasePage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/procurement')) {
      return <ProcurementAssetPage initialRoute={basePath} />;
    }
    if (basePath.startsWith('/general')) {
      return <GeneralSonyTfpPage />;
    }
    if (basePath.startsWith('/reports')) {
      return <ReportsCenterPage initialTemplate={searchParams.get('template') || 'OBEC_MEMO'} />;
    }
    return <DashboardPage onNavigate={navigate} />;
  };

  return (
    <>
      <AppShell currentRoute={basePath} onNavigate={navigate}>
        {renderPage()}
      </AppShell>
      <NongLycheeFloatingLauncher />
      <RoutePhotoSlideManager
        currentRoute={basePath}
        onNavigate={(url, newTab) => {
          if (newTab || /^https?:\/\//i.test(url)) {
            window.open(url, '_blank', 'noopener,noreferrer');
          } else {
            navigate(url);
          }
        }}
      />
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <SiteSettingsProvider>
        <MainRouter />
      </SiteSettingsProvider>
    </AuthProvider>
  );
}

export default App;
