import { useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { SUPPORTED_LOCALES, type Locale } from "@ifind/shared";
import { useLocale } from "../i18n/LocaleContext";

export function AdminShell({ children }: { children: ReactNode }) {
  const { locale, setLocale, t } = useLocale();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    { to: "/", label: t("nav.dashboard") },
    { to: "/verification", label: t("nav.verification") },
    { to: "/claims", label: t("nav.claimsAppeals") },
    { to: "/custody", label: t("nav.custody") },
    { to: "/policies", label: t("nav.policies") },
  ];

  const navList = (
    <nav aria-label="Admin Navigation" className="mt-6 space-y-1.5 text-sm">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === "/"}
          onClick={() => setDrawerOpen(false)}
          className={({ isActive }) =>
            `block rounded-lg px-3 py-2 font-medium transition ${
              isActive ? "bg-electric-600 text-white" : "text-slate-300 hover:bg-navy-800 hover:text-white"
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-surface-soft text-slate-900">
      <aside className="hidden w-64 flex-col border-r border-navy-800 bg-navy-900 p-6 text-white md:flex">
        <div className="text-lg font-bold tracking-tight">
          {t("app.brand")} <span className="text-xs font-semibold uppercase text-blue-300">Admin</span>
        </div>
        <div className="mt-2 rounded-md bg-navy-800 px-2.5 py-1 text-xs text-blue-200">
          Scope: {t("app.institution")}
        </div>
        {navList}
        <div className="mt-auto pt-6 border-t border-navy-800">
          <label className="block text-[11px] uppercase text-slate-400 mb-1">Language</label>
          <select
            aria-label="Language"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="w-full rounded-lg border border-slate-700 bg-navy-800 px-2.5 py-1.5 text-xs font-semibold uppercase text-white"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>
                {loc.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <div>
            <span className="font-bold text-navy-900">iFind Admin</span>
            <span className="ml-2 rounded bg-surface-tint px-1.5 py-0.5 text-[10px] font-semibold text-electric-700">
              {t("app.institution")}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen((p) => !p)}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
          >
            {drawerOpen ? "Close" : "Menu"}
          </button>
        </header>
        {drawerOpen && (
          <div className="border-b border-navy-800 bg-navy-900 px-4 pb-4 text-white md:hidden">
            {navList}
            <div className="mt-4 border-t border-navy-800 pt-3">
              <label className="mb-1 block text-[11px] uppercase text-slate-400">Language</label>
              <select
                aria-label="Mobile Language"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="w-full rounded-lg border border-slate-700 bg-navy-800 px-2.5 py-1.5 text-xs font-semibold uppercase text-white"
              >
                {SUPPORTED_LOCALES.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <main className="p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}
