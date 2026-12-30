import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LocaleProvider } from "./i18n/LocaleContext";
import { AdminAuthProvider, useAdminAuth } from "./auth/AdminAuthContext";
import { AdminShell } from "./components/AdminShell";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import {
  CampusPolicyPage,
  ClaimsReviewPage,
  CustodyConsolePage,
  VerificationQueuePage,
} from "./pages/AdminSections";

function AdminRoutes() {
  const { token } = useAdminAuth();

  if (!token) {
    return <AdminLoginPage />;
  }

  return (
    <AdminShell>
      <Routes>
        <Route path="/" element={<AdminDashboardPage />} />
        <Route path="/verification" element={<VerificationQueuePage />} />
        <Route path="/claims" element={<ClaimsReviewPage />} />
        <Route path="/custody" element={<CustodyConsolePage />} />
        <Route path="/policies" element={<CampusPolicyPage />} />
        <Route path="*" element={<AdminDashboardPage />} />
      </Routes>
    </AdminShell>
  );
}

export function App() {
  return (
    <LocaleProvider>
      <AdminAuthProvider>
        <BrowserRouter>
          <AdminRoutes />
        </BrowserRouter>
      </AdminAuthProvider>
    </LocaleProvider>
  );
}
