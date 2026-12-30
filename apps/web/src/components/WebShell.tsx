import { useEffect, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import { fetchUnreadNotificationCount } from "../lib/api";
import { LanguageSwitcher } from "./ui/LanguageSwitcher";

export function WebShell({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const { user, accessToken } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!accessToken) {
      setUnreadCount(0);
      return;
    }
    const controller = new AbortController();
    fetchUnreadNotificationCount(accessToken, controller.signal)
      .then((res) => setUnreadCount(res.unread_count))
      .catch(() => undefined);
    return () => controller.abort();
  }, [accessToken]);

  const navItems = [
    { to: "/", label: t("nav.discover") },
    { to: "/report", label: t("nav.report") },
    { to: "/claims", label: t("nav.claims") },
    { to: "/messages", label: "Messages" },
    { to: "/account", label: t("nav.account") },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F7FB] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-900/95 text-white shadow-lg shadow-navy-900/10 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <NavLink to="/" className="group flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-blue-700 text-sm font-extrabold text-white shadow-md shadow-electric-600/30 ring-1 ring-white/20 transition group-hover:scale-105">
                iF
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-base font-extrabold tracking-tight text-white">
                  {t("app.brand")}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-wider text-blue-300/90">
                  {t("app.institution")}
                </span>
              </span>
            </NavLink>

            <nav aria-label="Primary" className="hidden items-center gap-1.5 md:flex">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    `rounded-lg px-3.5 py-2 text-sm font-medium transition-all ${
                      isActive
                        ? "bg-electric-600/20 text-white ring-1 ring-electric-500/40 shadow-sm"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`
                  }
                >
                  {item.label}
                  {item.to === "/messages" && unreadCount > 0 && (
                    <span className="ml-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-electric-500 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <NavLink
                to="/account"
                className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-blue-100 transition hover:bg-white/10 sm:inline-flex"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {user.full_name}
              </NavLink>
            )}
            <LanguageSwitcher />
            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10 md:hidden"
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav aria-label="Mobile" className="border-t border-white/10 bg-navy-900 px-4 py-3 md:hidden">
            <div className="flex flex-col gap-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3.5 py-2.5 text-sm font-medium transition ${
                      isActive ? "bg-electric-600 text-white" : "text-slate-200 hover:bg-white/5"
                    }`
                  }
                >
                  {item.label}
                  {item.to === "/messages" && unreadCount > 0 && (
                    <span className="ml-1.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-electric-500 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>

      <footer className="border-t border-slate-200/80 bg-white/70 py-5 text-center text-xs text-slate-500 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <span className="font-medium text-slate-600">
            iFind · University of Lay Adventists of Kigali (UNILAK)
          </span>
          <span>Privacy-Protected Campus Recovery · No SMS</span>
        </div>
      </footer>
    </div>
  );
}
