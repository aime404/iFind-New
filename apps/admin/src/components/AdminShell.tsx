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
            `flex items-center rounded-xl px-3.5 py-2.5 font-medium transition-all ${
              isActive
                ? "bg-gradient-to-r from-electric-600 to-blue-600 text-white shadow-md shadow-electric-600/25"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F7FB] text-slate-900">
      <aside className="hidden w-68 flex-col border-r border-white/10 bg-navy-900 p-6 text-white shadow-xl md:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-blue-700 text-sm font-extrabold text-white shadow-md shadow-electric-600/30 ring-1 ring-white/20">
            iF
          </span>
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">
              {t("app.brand")} <span className="text-xs font-semibold uppercase text-blue-300">Admin</span>
            </div>
            <div className="text-[10px] font-medium uppercase tracking-wider text-blue-200/80">
              Governance Console
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-blue-100">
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
