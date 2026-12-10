import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { AppShell } from './layouts/AppShell';
import { MenuNodeDto, type Pp5ExportMode } from './lib/apiClient';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MenuBuilderPage } from './pages/admin/MenuBuilderPage';
import { CmsSettingsPage } from './pages/admin/CmsSettingsPage';
import { DynamicCustomPage } from './pages/DynamicCustomPage';
import { ClassroomPage } from './pages/ClassroomPage';
import { Pp5DocumentsHubPage } from './pages/Pp5DocumentsHubPage';
import { TeacherTimetableAndRosterPage } from './pages/TeacherTimetableAndRosterPage';
import { SchoolReportCardPage } from './pages/SchoolReportCardPage';
import { ClassroomHealthMilkPage } from './pages/ClassroomHealthMilkPage';
import { ClassroomSavingsPage } from './pages/ClassroomSavingsPage';
import { MasterDirectoryPage } from './pages/MasterDirectoryPage';
import { StudentIdCardStudioPage } from './pages/StudentIdCardStudioPage';
import { PublicSharedPp5Page } from './pages/PublicSharedPp5Page';
import { PublicSharedSavingsInfographicPage } from './pages/PublicSharedSavingsInfographicPage';
import { InnovationShowcasePage } from './pages/InnovationShowcasePage';
import { InnovationIotFarmPage } from './pages/InnovationIotFarmPage';
import { TalentScreeningInnovationPage } from './pages/TalentScreeningInnovationPage';
import { StudentInteractiveTalentKiosk } from './components/talent/StudentInteractiveTalentKiosk';
import { PublicIotMobileAppPage } from './pages/PublicIotMobileAppPage';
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

function MainRouter() {
  const { user, effectiveRole } = useAuth();
  const [route, setRoute] = useState<string>(() => {
    const p = window.location.pathname;
    return p && p !== '/' ? p : '/dashboard';
  });
  const [publicShowcaseOpen, setPublicShowcaseOpen] = useState(
    () => window.location.pathname === '/showcase'
  );

  const navigate = (nextRoute: string, _node?: MenuNodeDto) => {
    setRoute(nextRoute);
    window.history.pushState({}, '', nextRoute);
  };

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

  // Public Mobile QR Remote App for KidBright IoT Smart Farm (/iot-remote/:shareCode)
  if (routePathOnly.startsWith('/iot-remote/')) {
    const shareCode = routePathOnly.replace('/iot-remote/', '').replace(/\/$/, '');
    return <PublicIotMobileAppPage shareCode={shareCode} />;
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

  if (publicShowcaseOpen && !user) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-slate-950 p-4 sm:p-8 max-w-6xl mx-auto">
        <InnovationShowcasePage
          showcaseMode
          onExitShowcase={() => {
            setPublicShowcaseOpen(false);
            window.history.pushState({}, '', '/');
          }}
        />
        <NongLycheeFloatingLauncher />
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
        />
        <NongLycheeFloatingLauncher />
      </>
    );
  }

  const basePath = route.split('?')[0];
  const queryString = route.split('?')[1] || '';
  const searchParams = new URLSearchParams(queryString);

  const renderPage = () => {
    if (basePath === '/dashboard' || basePath === '/') {
      return <DashboardPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/system/menus') || basePath.startsWith('/admin/menus')) {
      if (effectiveRole !== 'SUPER_ADMIN') {
        return (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-6 text-sm font-bold text-amber-800 dark:text-amber-200">
            หน้าจัดการเมนูไดนามิกสงวนสิทธิ์เฉพาะระดับ SUPER_ADMIN เท่านั้น (ขณะนี้กำลังจำลองเป็น {effectiveRole})
          </div>
        );
      }
      return <MenuBuilderPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/system/cms') || basePath.startsWith('/admin/cms')) {
      if (effectiveRole !== 'SUPER_ADMIN') {
        return (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/40 p-6 text-sm font-bold text-amber-800 dark:text-amber-200">
            หน้าตั้งค่าเว็บไซต์ CMS &amp; หน้าบ้านสงวนสิทธิ์เฉพาะระดับ SUPER_ADMIN เท่านั้น (ขณะนี้กำลังจำลองเป็น {effectiveRole})
          </div>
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
      return <InnovationShowcasePage showcaseMode />;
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
      return <InnovationShowcasePage />;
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
