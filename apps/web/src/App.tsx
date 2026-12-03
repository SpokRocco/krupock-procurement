import { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SiteSettingsProvider } from './context/SiteSettingsContext';
import { AppShell } from './layouts/AppShell';
import { MenuNodeDto } from './lib/apiClient';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { MenuBuilderPage } from './pages/admin/MenuBuilderPage';
import { CmsSettingsPage } from './pages/admin/CmsSettingsPage';
import { DynamicCustomPage } from './pages/DynamicCustomPage';
import { ClassroomPage } from './pages/ClassroomPage';
import { InnovationShowcasePage } from './pages/InnovationShowcasePage';
import { ProcurementAssetPage } from './pages/ProcurementAssetPage';
import { GeneralSonyTfpPage } from './pages/GeneralSonyTfpPage';
import { ReportsCenterPage } from './pages/ReportsCenterPage';
import { UsersAuditPage } from './pages/UsersAuditPage';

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
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onOpenShowcase={() => {
          setPublicShowcaseOpen(true);
          window.history.pushState({}, '', '/showcase');
        }}
      />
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
      return <CmsSettingsPage onNavigate={navigate} />;
    }
    if (basePath.startsWith('/system/audit') || basePath.startsWith('/admin/audit')) {
      return <UsersAuditPage />;
    }
    if (basePath.startsWith('/custom/')) {
      const slug = basePath.replace('/custom/', '').replace(/\/$/, '');
      return <DynamicCustomPage slug={slug} />;
    }
    if (basePath.startsWith('/classroom')) {
      return <ClassroomPage initialRoute={basePath} />;
    }
    if (basePath === '/showcase') {
      return <InnovationShowcasePage showcaseMode />;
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
    <AppShell currentRoute={basePath} onNavigate={navigate}>
      {renderPage()}
    </AppShell>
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
