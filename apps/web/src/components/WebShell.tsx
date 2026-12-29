import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import { LanguageSwitcher } from "./ui/LanguageSwitcher";

export function WebShell({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: "/", label: t("nav.discover") },
    { to: "/report", label: t("nav.report") },
    { to: "/claims", label: t("nav.claims") },
    { to: "/messages", label: "Messages" },
    { to: "/account", label: t("nav.account") },
  ];

  return (
    <div className="min-h-screen bg-surface-soft text-slate-900">
      <header className="sticky top-0 z-30 border-b border-navy-800 bg-navy-900 text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <NavLink to="/" className="text-lg font-bold tracking-tight">
              {t("app.brand")}{" "}
              <span className="text-xs font-normal text-blue-200">| {t("app.institution")}</span>
            </NavLink>
            <nav aria-label="Primary" className="hidden gap-5 md:flex">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    `text-sm font-medium transition ${
                      isActive
                        ? "border-b-2 border-electric-600 pb-0.5 text-white"
                        : "text-slate-300 hover:text-white"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <NavLink
                to="/account"
                className="hidden rounded-full bg-navy-800 px-3 py-1 text-xs font-medium text-blue-200 hover:text-white sm:inline-block"
              >
                {user.full_name}
              </NavLink>
            )}
            <LanguageSwitcher />
            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="rounded-lg border border-slate-700 bg-navy-800 px-3 py-1.5 text-xs font-semibold text-white md:hidden"
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav aria-label="Mobile" className="border-t border-navy-800 bg-navy-900 px-4 py-3 md:hidden">
            <div className="flex flex-col gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? "bg-electric-600 text-white" : "text-slate-200 hover:bg-navy-800"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
