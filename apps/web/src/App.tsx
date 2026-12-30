import type { ReactNode } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { LocaleProvider, useLocale } from "./i18n/LocaleContext";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { WebShell } from "./components/WebShell";
import { AuthLandingPage } from "./pages/AuthLandingPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { ReportPage } from "./pages/ReportPage";
import { MyReportsPage } from "./pages/MyReportsPage";
import { ClaimsPage } from "./pages/ClaimsPage";
import { MessagesPage } from "./pages/MessagesPage";
import { NotificationsPage } from "./pages/NotificationsPage";
import { AccountPage } from "./pages/AccountPage";
import { LoadingState } from "./components/ui/StateFeedback";

function RequireAuth({ children }: { children: ReactNode }) {
  const { accessToken, user, initializing } = useAuth();
  const { t } = useLocale();
  const location = useLocation();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB]">
        <LoadingState message={t("state.loading")} />
      </div>
    );
  }
  if (!accessToken || !user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }
  return <WebShell>{children}</WebShell>;
}

function HomeGate() {
  const { accessToken, user, initializing } = useAuth();
  const { t } = useLocale();
  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FB]">
        <LoadingState message={t("state.loading")} />
      </div>
    );
  }
  if (accessToken && user) {
    return <Navigate to="/dashboard" replace />;
  }
  return <AuthLandingPage initialMode="login" />;
}

function NotFoundPage() {
  const { t } = useLocale();
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold text-slate-900">404</h1>
      <Link
        to="/dashboard"
        className="mt-4 inline-block rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white hover:bg-electric-700"
      >
        {t("nav.dashboard")}
      </Link>
    </div>
  );
}

export function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeGate />} />
            <Route path="/login" element={<AuthLandingPage initialMode="login" />} />
            <Route path="/register" element={<AuthLandingPage initialMode="register" />} />
            <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
            <Route path="/discover" element={<RequireAuth><DiscoverPage /></RequireAuth>} />
            <Route path="/report" element={<RequireAuth><ReportPage /></RequireAuth>} />
            <Route path="/my-reports" element={<RequireAuth><MyReportsPage /></RequireAuth>} />
            <Route path="/claims" element={<RequireAuth><ClaimsPage /></RequireAuth>} />
            <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
            <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
            <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LocaleProvider>
  );
}
