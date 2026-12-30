import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  confirmPasswordReset,
  fetchCampuses,
  loginUser,
  registerUser,
  requestPasswordReset,
  type CampusItem,
} from "../lib/api";
import { Button } from "../components/ui/Button";
import { Input, Select } from "../components/ui/FormFields";
import { LanguageSwitcher } from "../components/ui/LanguageSwitcher";
import { ErrorState, SuccessState } from "../components/ui/StateFeedback";

export function AuthLandingPage({ initialMode = "login" }: { initialMode?: "login" | "register" }) {
  const { t, locale, setLocale } = useLocale();
  const { accessToken, user, setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as { from?: string } | null)?.from ?? "/dashboard";

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [campuses, setCampuses] = useState<CampusItem[]>([]);

  const [loginType, setLoginType] = useState<"email" | "registration_number" | "phone_number">("email");
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetNewPass, setResetNewPass] = useState("");
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetErr, setResetErr] = useState<string | null>(null);

  const [regName, setRegName] = useState("");
  const [regRole, setRegRole] = useState<"student" | "staff">("student");
  const [regCampusId, setRegCampusId] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPass, setShowRegPass] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCampuses(controller.signal)
      .then((list) => {
        setCampuses(list);
        if (list.length > 0) setRegCampusId((prev) => prev || list[0].id);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (accessToken && user) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await loginUser({
        identifier_type: loginType,
        identifier: loginId,
        password: loginPassword,
      });
      setSession(res);
      setLocale(res.user.preferred_language);
      navigate(redirectTarget, { replace: true });
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegBusy(true);
    try {
      const res = await registerUser({
        full_name: regName,
        account_type: regRole,
        campus_id: regCampusId,
        email: regEmail,
        registration_number: regNumber || undefined,
        phone_number: regPhone || undefined,
        password: regPassword,
        preferred_language: locale,
      });
      setSession(res);
      navigate("/dashboard", { replace: true });
    } catch (err: unknown) {
      setRegError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="bg-hero-mesh flex min-h-screen flex-col text-white">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-electric-500 to-blue-700 text-base font-extrabold text-white shadow-lg shadow-electric-600/30 ring-1 ring-white/20">
            iF
          </span>
          <div>
            <span className="block text-lg font-extrabold tracking-tight text-white">
              {t("app.brand")}
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-blue-200">
              {t("app.institution")}
            </span>
          </div>
        </div>
        <LanguageSwitcher />
      </header>

      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        <section className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-100 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {t("app.institution")}
          </div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {t("auth.headline")}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-blue-100/90">
            {t("auth.subtitle")}
          </p>

          <ul className="space-y-3 pt-2 text-sm text-blue-100">
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-500/25 text-xs font-bold text-blue-200">
                ✓
              </span>
              <span>{t("auth.pillarPrivacy")}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-500/25 text-xs font-bold text-blue-200">
                ✓
              </span>
              <span>{t("auth.pillarCustody")}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-electric-500/25 text-xs font-bold text-blue-200">
                ✓
              </span>
              <span>{t("auth.pillarLang")}</span>
            </li>
          </ul>
          <p className="text-xs text-blue-200/80">{t("rule.noSms")}</p>
        </section>

        <section className="lg:col-span-6">
          <div className="mx-auto max-w-md rounded-3xl border border-white/15 bg-white p-6 text-slate-900 shadow-2xl shadow-navy-900/40 sm:p-8">
            <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === "login"
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t("action.login")}
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === "register"
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t("action.register")}
              </button>
            </div>

            {mode === "login" ? (
              <div className="space-y-4">
                <h2 className="text-xl font-bold text-slate-900">{t("auth.welcomeBack")}</h2>
                {loginError && <ErrorState message={loginError} />}
                <form onSubmit={handleLogin} className="space-y-4">
                  <Select
                    id="landing-login-type"
                    label={t("auth.identifierType")}
                    value={loginType}
                    onChange={(e) =>
                      setLoginType(e.target.value as "email" | "registration_number" | "phone_number")
                    }
                  >
                    <option value="email">{t("auth.email")}</option>
                    <option value="registration_number">{t("auth.regNumber")}</option>
                    <option value="phone_number">{t("auth.phoneNumber")}</option>
                  </Select>
                  <Input
                    id="landing-login-id"
                    label={
                      loginType === "email"
                        ? t("auth.email")
                        : loginType === "registration_number"
                          ? t("auth.regNumber")
                          : t("auth.phoneNumber")
                    }
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    required
                  />
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label htmlFor="landing-login-password" className="text-xs font-semibold text-slate-700">
                        {t("auth.password")}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowLoginPass((p) => !p)}
                        className="text-xs font-semibold text-electric-600 hover:underline"
                      >
                        {showLoginPass ? t("action.hide") : t("action.show")}
                      </button>
                    </div>
                    <input
                      id="landing-login-password"
                      type={showLoginPass ? "text" : "password"}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={loginBusy}>
                    {loginBusy ? t("auth.signingIn") : t("action.login")}
                  </Button>
                </form>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setShowReset((p) => !p)}
                    className="font-semibold text-electric-600 hover:underline"
                  >
                    {showReset ? t("auth.hideForgot") : t("auth.forgotPassword")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("register")}
                    className="font-semibold text-slate-600 hover:text-slate-900"
                  >
                    {t("auth.newHere")}
                  </button>
                </div>

                {showReset && (
                  <div className="space-y-3 border-t border-slate-200 pt-4">
                    <h3 className="text-sm font-bold text-slate-900">{t("auth.recoveryTitle")}</h3>
                    {resetErr && <ErrorState message={resetErr} />}
                    {resetMsg && <SuccessState message={resetMsg} />}
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <Input
                          id="landing-reset-email"
                          label={t("auth.email")}
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={async () => {
                            setResetErr(null);
                            setResetMsg(null);
                            try {
                              const res = await requestPasswordReset(resetEmail);
                              setResetMsg(res.message);
                            } catch (err: unknown) {
                              setResetErr(err instanceof Error ? err.message : t("state.error"));
                            }
                          }}
                        >
                          {t("auth.sendToken")}
                        </Button>
                      </div>
                    </div>
                    <Input
                      id="landing-reset-token"
                      label={t("auth.resetToken")}
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                    />
                    <Input
                      id="landing-reset-newpass"
                      label={t("auth.newPassword")}
                      type="password"
                      value={resetNewPass}
                      onChange={(e) => setResetNewPass(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full"
                      onClick={async () => {
                        setResetErr(null);
                        setResetMsg(null);
                        try {
                          const res = await confirmPasswordReset(resetToken, resetNewPass);
                          setResetMsg(res.message);
                          setResetToken("");
                          setResetNewPass("");
                        } catch (err: unknown) {
                          setResetErr(err instanceof Error ? err.message : t("state.error"));
                        }
                      }}
                    >
                      {t("auth.resetPassword")}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <h2 className="text-xl font-bold text-slate-900">{t("action.register")}</h2>
                {regError && <ErrorState message={regError} />}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select
                    id="landing-reg-campus"
                    label={t("auth.campus")}
                    value={regCampusId}
                    onChange={(e) => setRegCampusId(e.target.value)}
                    required
                  >
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    id="landing-reg-role"
                    label={t("auth.accountType")}
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as "student" | "staff")}
                  >
                    <option value="student">{t("auth.student")}</option>
                    <option value="staff">{t("auth.staff")}</option>
                  </Select>
                </div>
                <Input
                  id="landing-reg-name"
                  label={t("auth.fullName")}
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  required
                />
                <Input
                  id="landing-reg-email"
                  label={t("auth.email")}
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    id="landing-reg-number"
                    label={t("auth.regNumber")}
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                  />
                  <Input
                    id="landing-reg-phone"
                    label={t("auth.phoneNumber")}
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label htmlFor="landing-reg-password" className="text-xs font-semibold text-slate-700">
                      {t("auth.password")}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowRegPass((p) => !p)}
                      className="text-xs font-semibold text-electric-600 hover:underline"
                    >
                      {showRegPass ? t("action.hide") : t("action.show")}
                    </button>
                  </div>
                  <input
                    id="landing-reg-password"
                    type={showRegPass ? "text" : "password"}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    minLength={8}
                    required
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={regBusy || !regCampusId}>
                  {regBusy ? t("auth.creatingAccount") : t("action.register")}
                </Button>
                <div className="text-center text-xs">
                  <button
                    type="button"
                    onClick={() => setMode("login")}
                    className="font-semibold text-electric-600 hover:underline"
                  >
                    {t("auth.haveAccount")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
