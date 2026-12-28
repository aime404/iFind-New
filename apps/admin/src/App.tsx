import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LocaleProvider } from "./i18n/LocaleContext";
import { AdminShell } from "./components/AdminShell";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import {
  CampusPolicyPage,
  ClaimsReviewPage,
  CustodyConsolePage,
  VerificationQueuePage,
} from "./pages/AdminSections";

export function App() {
  return (
    <LocaleProvider>
      <BrowserRouter>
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
      </BrowserRouter>
    </LocaleProvider>
  );
}
