import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { LocaleProvider } from "./i18n/LocaleContext";
import { AuthProvider } from "./auth/AuthContext";
import { WebShell } from "./components/WebShell";
import { DiscoverPage } from "./pages/DiscoverPage";
import { ReportPage } from "./pages/ReportPage";
import { ClaimsPage } from "./pages/ClaimsPage";
import { MessagesPage } from "./pages/MessagesPage";
import { AccountPage } from "./pages/AccountPage";

function NotFoundPage() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold text-slate-900">Page Not Found</h1>
      <Link
        to="/"
        className="mt-4 inline-block rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white hover:bg-electric-700"
      >
        Return to Discovery
      </Link>
    </div>
  );
}

export function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <BrowserRouter>
          <WebShell>
            <Routes>
              <Route path="/" element={<DiscoverPage />} />
              <Route path="/report" element={<ReportPage />} />
              <Route path="/claims" element={<ClaimsPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/account" element={<AccountPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </WebShell>
        </BrowserRouter>
      </AuthProvider>
    </LocaleProvider>
  );
}
