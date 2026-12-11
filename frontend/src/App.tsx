import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ReliefDataProvider } from './hooks/useReliefData';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { VillagesPage } from './pages/VillagesPage';
import { NgoPortalPage } from './pages/NgoPortalPage';
import { AllocationPage } from './pages/AllocationPage';
import { ShipmentsPage } from './pages/ShipmentsPage';
import { AlertsPage } from './pages/AlertsPage';

const DisasterMapPage = lazy(() =>
  import('./pages/DisasterMapPage').then((m) => ({ default: m.DisasterMapPage })),
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);

function RouteFallback() {
  return (
    <div className="border border-[#1C231A]/20 bg-white p-10 text-center font-mono text-xs uppercase tracking-[0.12em] text-[#5C635A]">
      Loading module…
    </div>
  );
}

function ProtectedLayout({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white font-mono text-xs uppercase tracking-[0.14em] text-[#1C231A]">
        Verifying operator session…
      </div>
    );
  }
  if (!profile) {
    return <Navigate to="/login" replace />;
  }
  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ReliefDataProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <ProtectedLayout>
                  <DashboardPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/map"
              element={
                <ProtectedLayout>
                  <Suspense fallback={<RouteFallback />}>
                    <DisasterMapPage />
                  </Suspense>
                </ProtectedLayout>
              }
            />
            <Route
              path="/villages"
              element={
                <ProtectedLayout>
                  <VillagesPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/ngo"
              element={
                <ProtectedLayout>
                  <NgoPortalPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/allocate"
              element={
                <ProtectedLayout>
                  <AllocationPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/shipments"
              element={
                <ProtectedLayout>
                  <ShipmentsPage />
                </ProtectedLayout>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedLayout>
                  <Suspense fallback={<RouteFallback />}>
                    <AnalyticsPage />
                  </Suspense>
                </ProtectedLayout>
              }
            />
            <Route
              path="/alerts"
              element={
                <ProtectedLayout>
                  <AlertsPage />
                </ProtectedLayout>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ReliefDataProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
