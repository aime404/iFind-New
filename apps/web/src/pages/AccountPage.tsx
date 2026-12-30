import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  cancelAccountDeactivation,
  confirmPasswordReset,
  fetchCampuses,
  fetchMyProfile,
  fetchMyReports,
  loginUser,
  registerUser,
  requestAccountDeactivation,
  requestPasswordReset,
  resendEmailVerification,
  submitDisciplinaryAppeal,
  submitVerificationApplication,
  updateMyProfile,
  verifyEmailToken,
  type CampusItem,
  type ReportOwn,
  type UserProfile,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { Input, Select } from "../components/ui/FormFields";
import { Button } from "../components/ui/Button";
import { StatusBadge } from "../components/ui/StatusBadge";
import { ErrorState, LoadingState, SuccessState } from "../components/ui/StateFeedback";

export function AccountPage() {
  const { t, locale, setLocale } = useLocale();
  const { accessToken, user, setSession, updateUser, signOut } = useAuth();

  const [campuses, setCampuses] = useState<CampusItem[]>([]);
  const [loginType, setLoginType] = useState<"email" | "registration_number" | "phone_number">("email");
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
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
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myReports, setMyReports] = useState<ReportOwn[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profileLang, setProfileLang] = useState<"en" | "rw" | "fr">(locale);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [verifyTokenInput, setVerifyTokenInput] = useState("");
  const [verifyStatusMsg, setVerifyStatusMsg] = useState<string | null>(null);
  const [instIdNumber, setInstIdNumber] = useState("");
  const [instFaculty, setInstFaculty] = useState("");
  const [instAppMsg, setInstAppMsg] = useState<string | null>(null);
  const [deactPassword, setDeactPassword] = useState("");
  const [deactMsg, setDeactMsg] = useState<string | null>(null);
  const [discActionId, setDiscActionId] = useState("");
  const [discAppealReason, setDiscAppealReason] = useState("");
  const [discAppealMsg, setDiscAppealMsg] = useState<string | null>(null);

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

  useEffect(() => {
    if (!accessToken) {
      setProfile(null);
      setMyReports([]);
      return;
    }
    const controller = new AbortController();
    setProfileLoading(true);
    Promise.all([fetchMyProfile(accessToken, controller.signal), fetchMyReports(accessToken, controller.signal)])
      .then(([prof, reps]) => {
        setProfile(prof);
        setProfileName(prof.full_name);
        setProfileLang(prof.preferred_language);
        setMyReports(reps.items);
        setProfileError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setProfileError(err instanceof Error ? err.message : t("state.error"));
      })
      .finally(() => setProfileLoading(false));
    return () => controller.abort();
  }, [accessToken, t]);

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
    } catch (err: unknown) {
      setRegError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setRegBusy(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setProfileBusy(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const updated = await updateMyProfile(accessToken, {
        full_name: profileName,
        preferred_language: profileLang,
      });
      setProfile(updated);
      updateUser(updated);
      setLocale(updated.preferred_language);
      setProfileSuccess("Profile updated.");
    } catch (err: unknown) {
      setProfileError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setProfileBusy(false);
    }
  };

  if (accessToken && user) {
    return (
      <div className="space-y-6">
        <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
                {user.role.toUpperCase()} · {t("app.institution")}
              </span>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {user.full_name}
              </h1>
              <div className="mt-3 flex flex-wrap gap-2">
                <StatusBadge label={`Account: ${user.account_status}`} tone="emerald" />
                <StatusBadge
                  label={`Eligibility: ${user.eligibility_status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`}
                  tone={user.eligibility_status === "verified_eligible" ? "emerald" : "amber"}
                />
              </div>
            </div>
            <Button
              variant="secondary"
              onClick={() => void signOut()}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              {t("action.logout")}
            </Button>
          </div>
        </section>

        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">{t("account.profileSettings")}</h2>

          {profileLoading && <LoadingState message={t("state.loading")} />}
          {profileError && <ErrorState message={profileError} />}
          {profileSuccess && <SuccessState message={profileSuccess} />}

          {profile && (
            <form onSubmit={handleProfileSave} className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
              <Input
                id="profile-name"
                label="Full Name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
              />
              <Select
                id="profile-lang"
                label="Preferred Language"
                value={profileLang}
                onChange={(e) => setProfileLang(e.target.value as "en" | "rw" | "fr")}
              >
                <option value="en">English (EN)</option>
                <option value="rw">Kinyarwanda (RW)</option>
                <option value="fr">Français (FR)</option>
              </Select>
              <div className="md:col-span-2">
                <Button type="submit" disabled={profileBusy}>
                  {profileBusy ? t("state.loading") : t("action.save")}
                </Button>
              </div>
            </form>
          )}

          {profile && profile.identifiers.length > 0 && (
            <div className="border-t border-slate-200 pt-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Registered Identifiers</h2>
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                {profile.identifiers.map((id) => (
                  <li key={`${id.identifier_type}-${id.identifier_raw}`}>
                    <span className="font-semibold">{id.identifier_type}:</span> {id.identifier_raw}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">{t("account.verificationTitle")}</h2>
          <p className="text-xs text-slate-500">
            Email verification confirms your email address only. Institutional eligibility is
            reviewed manually by Campus Admins; unlimited reapplications are supported.
          </p>
          {verifyStatusMsg && <SuccessState message={verifyStatusMsg} />}
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <Input
                id="verify-email-token"
                label="Email Verification Token"
                value={verifyTokenInput}
                onChange={(e) => setVerifyTokenInput(e.target.value)}
                placeholder="Paste verification token"
              />
            </div>
            <Button
              type="button"
              onClick={async () => {
                setVerifyStatusMsg(null);
                setProfileError(null);
                try {
                  const res = await verifyEmailToken(verifyTokenInput);
                  setVerifyStatusMsg(res.message);
                  setVerifyTokenInput("");
                  const refreshed = await fetchMyProfile(accessToken);
                  setProfile(refreshed);
                } catch (err: unknown) {
                  setProfileError(err instanceof Error ? err.message : t("state.error"));
                }
              }}
              disabled={!verifyTokenInput.trim()}
            >
              Verify Email
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                setVerifyStatusMsg(null);
                await resendEmailVerification(accessToken);
                setVerifyStatusMsg("Verification email queued.");
              }}
            >
              Resend Email
            </Button>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setInstAppMsg(null);
              setProfileError(null);
              try {
                const res = await submitVerificationApplication(accessToken, {
                  submitted_data: {
                    institutional_id: instIdNumber,
                    faculty_or_department: instFaculty,
                  },
                  supporting_docs: [],
                });
                setInstAppMsg(`Application submitted (${res.id}). You will be notified when decided.`);
                setInstIdNumber("");
                setInstFaculty("");
              } catch (err: unknown) {
                setProfileError(err instanceof Error ? err.message : t("state.error"));
              }
            }}
            className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 md:grid-cols-2"
          >
            <Input
              id="inst-id-number"
              label="Student / Staff ID Number"
              value={instIdNumber}
              onChange={(e) => setInstIdNumber(e.target.value)}
              required
            />
            <Input
              id="inst-faculty"
              label="Faculty / Department"
              value={instFaculty}
              onChange={(e) => setInstFaculty(e.target.value)}
              required
            />
            <div className="md:col-span-2">
              {instAppMsg && <SuccessState message={instAppMsg} />}
              <Button type="submit" variant="secondary">
                Submit Institutional Verification Application
              </Button>
            </div>
          </form>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">My Submitted Reports ({myReports.length})</h2>
          {myReports.length === 0 ? (
            <p className="text-sm text-slate-500">You have not submitted any lost or found reports yet.</p>
          ) : (
            <div className="space-y-3">
              {myReports.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{rep.title}</span>
                    <div className="flex gap-2">
                      <StatusBadge label={rep.report_type.toUpperCase()} tone="indigo" />
                      <StatusBadge label={rep.listing_status} tone="emerald" />
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{rep.description}</p>
                  <p className="mt-1 text-xs text-slate-500">Location: {rep.approximate_location}</p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 border border-rose-200">
          <h2 className="text-lg font-bold text-slate-900">{t("account.deactivationTitle")}</h2>
          <p className="text-xs text-slate-600">
            Account deletion enters a seven-calendar-day grace period before finalization, subject to
            unresolved obligations and legal holds.
          </p>
          {deactMsg && <SuccessState message={deactMsg} />}
          {profile?.account_status === "deactivation_pending" ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-amber-700">
                Deactivation pending (effective {profile.deactivation_effective_at ?? "in 7 days"}).
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  setProfileError(null);
                  setDeactMsg(null);
                  try {
                    const updated = await cancelAccountDeactivation(accessToken);
                    setProfile(updated);
                    setDeactMsg("Account deactivation cancelled. Normal access restored immediately.");
                  } catch (err: unknown) {
                    setProfileError(err instanceof Error ? err.message : t("state.error"));
                  }
                }}
              >
                Cancel Pending Deactivation
              </Button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setProfileError(null);
                setDeactMsg(null);
                try {
                  const updated = await requestAccountDeactivation(accessToken, deactPassword);
                  setProfile(updated);
                  setDeactPassword("");
                  setDeactMsg("Account deactivation scheduled with a 7-calendar-day grace period.");
                } catch (err: unknown) {
                  setProfileError(err instanceof Error ? err.message : t("state.error"));
                }
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <Input
                id="deact-password"
                label="Current Password"
                type="password"
                value={deactPassword}
                onChange={(e) => setDeactPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="secondary">
                Request Account Deactivation
              </Button>
            </form>
          )}
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">{t("account.appealsTitle")}</h2>
          <p className="text-xs text-slate-600">
            If you received a disciplinary notice, submit an appeal referencing the action ID for Admin review.
          </p>
          {discAppealMsg && <SuccessState message={discAppealMsg} />}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setProfileError(null);
              setDiscAppealMsg(null);
              try {
                const res = await submitDisciplinaryAppeal(
                  accessToken,
                  discActionId.trim(),
                  discAppealReason.trim()
                );
                setDiscActionId("");
                setDiscAppealReason("");
                setDiscAppealMsg(`Disciplinary appeal submitted (ID: ${res.id}).`);
              } catch (err: unknown) {
                setProfileError(err instanceof Error ? err.message : t("state.error"));
              }
            }}
            className="grid grid-cols-1 gap-3 md:grid-cols-3"
          >
            <Input
              id="disc-action-id"
              label="Disciplinary Action ID"
              value={discActionId}
              onChange={(e) => setDiscActionId(e.target.value)}
              placeholder="UUID"
              required
            />
            <Input
              id="disc-appeal-reason"
              label="Appeal Reason"
              value={discAppealReason}
              onChange={(e) => setDiscAppealReason(e.target.value)}
              minLength={5}
              required
            />
            <div className="flex items-end">
              <Button type="submit" variant="secondary" className="w-full">
                Submit Disciplinary Appeal
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Card>
        <form onSubmit={handleLogin} className="space-y-4">
          <h1 className="text-xl font-bold text-slate-900">{t("action.login")}</h1>
          <p className="text-xs text-slate-500">{t("rule.noSms")}</p>
          {loginError && <ErrorState message={loginError} />}
          <Select
            id="login-id-type"
            label="Login Identifier Type"
            value={loginType}
            onChange={(e) => setLoginType(e.target.value as "email" | "registration_number" | "phone_number")}
          >
            <option value="email">Email Address</option>
            <option value="registration_number">Registration Number</option>
            <option value="phone_number">Phone Number</option>
          </Select>
          <Input
            id="login-id"
            label="Identifier"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            placeholder="Enter selected identifier"
            required
          />
          <Input
            id="login-pw"
            label="Password"
            type="password"
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" disabled={loginBusy}>
            {loginBusy ? "Signing in..." : t("action.login")}
          </Button>
          <button
            type="button"
            onClick={() => setShowReset((p) => !p)}
            className="text-xs font-semibold text-electric-600 hover:underline"
          >
            {showReset ? "Hide Password Recovery" : "Forgot password?"}
          </button>
        </form>
        {showReset && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <h2 className="text-sm font-bold text-slate-900">Password Recovery</h2>
            {resetErr && <ErrorState message={resetErr} />}
            {resetMsg && <SuccessState message={resetMsg} />}
            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  id="reset-email"
                  label="Registered Email"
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
                  Send Token
                </Button>
              </div>
            </div>
            <Input
              id="reset-token"
              label="Reset Token"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
            />
            <Input
              id="reset-new-pass"
              label="New Password (min 8 chars)"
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
              Reset Password
            </Button>
          </div>
        )}
      </Card>

      <Card>
        <form onSubmit={handleRegister} className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">{t("action.register")}</h2>
          <p className="text-xs text-slate-500">
            Personal email addresses are accepted. Reporting is available immediately; institutional
            verification is reviewed manually by Campus Admins.
          </p>
          {regError && <ErrorState message={regError} />}
          <Select
            id="reg-campus"
            label="Campus"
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
            id="reg-role"
            label="Account Type"
            value={regRole}
            onChange={(e) => setRegRole(e.target.value as "student" | "staff")}
          >
            <option value="student">Student</option>
            <option value="staff">Staff</option>
          </Select>
          <Input
            id="reg-name"
            label="Full Name"
            value={regName}
            onChange={(e) => setRegName(e.target.value)}
            placeholder="e.g. Aline Mukamana"
            required
          />
          <Input
            id="reg-email"
            label="Email Address"
            type="email"
            value={regEmail}
            onChange={(e) => setRegEmail(e.target.value)}
            placeholder="name@example.com"
            required
          />
          <Input
            id="reg-number"
            label="Registration / Staff Number (Optional)"
            value={regNumber}
            onChange={(e) => setRegNumber(e.target.value)}
          />
          <Input
            id="reg-phone"
            label="Phone Number (Optional — No SMS)"
            value={regPhone}
            onChange={(e) => setRegPhone(e.target.value)}
          />
          <Input
            id="reg-password"
            label="Password (min 8 chars)"
            type="password"
            value={regPassword}
            onChange={(e) => setRegPassword(e.target.value)}
            minLength={8}
            required
          />
          <Button type="submit" variant="secondary" className="w-full" disabled={regBusy || !regCampusId}>
            {regBusy ? "Creating account..." : t("action.register")}
          </Button>
        </form>
      </Card>
    </div>
  );
}
