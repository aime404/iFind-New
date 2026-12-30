import { useState, type FormEvent } from "react";
import { SUPPORTED_LOCALES, type Locale } from "@ifind/shared";
import { useAdminAuth } from "../auth/AdminAuthContext";
import { useLocale } from "../i18n/LocaleContext";
import { Button, Input } from "../components/ui/AdminPrimitives";

export function AdminLoginPage() {
  const { signIn } = useAdminAuth();
  const { locale, setLocale, t } = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-hero-mesh flex min-h-screen flex-col justify-between p-4 text-white sm:p-8">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-blue-700 text-sm font-extrabold text-white shadow-lg shadow-electric-600/30 ring-1 ring-white/20">
            iF
          </span>
          <div>
            <div className="text-base font-extrabold tracking-tight text-white">
              {t("app.brand")} <span className="text-xs font-semibold uppercase text-blue-300">Admin</span>
            </div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-blue-200/80">
              {t("admin.consoleSubtitle")} · {t("app.institution")}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-sm">
          {SUPPORTED_LOCALES.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocale(loc as Locale)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold uppercase transition ${
                locale === loc ? "bg-electric-600 text-white shadow-sm" : "text-blue-100 hover:bg-white/10"
              }`}
            >
              {loc}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto my-8 grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-blue-100">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {t("app.institution")}
          </span>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {t("admin.signInTitle")}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-blue-100/90">
            {t("admin.signInSubtitle")}
          </p>
          <ul className="space-y-3 text-sm text-blue-100/90">
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
                ✓
              </span>
              {t("auth.pillarPrivacy")}
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
                ✓
              </span>
              {t("auth.pillarCustody")}
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
                ✓
              </span>
              {t("auth.pillarLang")}
            </li>
          </ul>
        </section>

        <section className="lg:col-span-6">
          <div className="mx-auto w-full max-w-md rounded-3xl border border-white/15 bg-white p-6 text-slate-900 shadow-2xl sm:p-8">
            <h2 className="text-xl font-extrabold text-navy-900">{t("action.login")}</h2>
            <p className="mt-1 text-xs text-slate-500">{t("admin.consoleSubtitle")}</p>

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
                  {t("auth.email")}
                </label>
                <Input
                  id="admin-email"
                  type="email"
                  placeholder={t("admin.emailPlaceholder")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                  {t("auth.password")}
                </label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-16"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    {showPassword ? t("action.hide") : t("action.show")}
                  </button>
                </div>
              </div>

              <Button type="submit" disabled={busy} className="w-full min-h-[42px] text-sm">
                {busy ? t("auth.signingIn") : t("action.login")}
              </Button>
            </form>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-blue-200/70">
        <span>{t("app.brand")} · {t("app.institution")}</span>
        <span>{t("rule.noSms")}</span>
      </footer>
    </div>
  );
}
