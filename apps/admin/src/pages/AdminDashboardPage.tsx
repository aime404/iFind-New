import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { HealthResponse, ReadinessResponse } from "@ifind/shared";
import {
  adminLogin,
  fetchAdminApiStatus,
  fetchAdminDashboardMetrics,
  fetchAdminReports,
  fetchSuperAdminOverview,
  type AdminDashboardMetrics,
  type AdminReportItem,
  type SuperAdminOverview,
} from "../lib/api";
import { useLocale } from "../i18n/LocaleContext";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";

const ADMIN_TOKEN_KEY = "ifind_admin_token";
const ADMIN_ROLE_KEY = "ifind_admin_role";

export function AdminDashboardPage() {
  const { t } = useLocale();
  const [token, setToken] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [role, setRole] = useState<string | null>(() => window.localStorage.getItem(ADMIN_ROLE_KEY));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<{
    health: HealthResponse;
    readiness: ReadinessResponse;
  } | null>(null);
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (authToken: string | null, authRole: string | null, signal?: AbortSignal) => {
    try {
      const apiStat = await fetchAdminApiStatus(signal);
      setStatus(apiStat);
      if (authToken) {
        const [m, reps] = await Promise.all([
          fetchAdminDashboardMetrics(authToken, signal),
          fetchAdminReports(authToken, signal),
        ]);
        setMetrics(m);
        setReports(reps);
        if (authRole === "super_admin") {
          fetchSuperAdminOverview(authToken, signal)
            .then((ov) => setOverview(ov))
            .catch(() => undefined);
        }
      }
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(token, role, controller.signal);
    return () => controller.abort();
  }, [loadDashboard, role, token]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminLogin(email, password);
      window.localStorage.setItem(ADMIN_TOKEN_KEY, res.access_token);
      window.localStorage.setItem(ADMIN_ROLE_KEY, res.user.role);
      setToken(res.access_token);
      setRole(res.user.role);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed.");
    }
  };

  const metricCards = metrics
    ? [
        { label: "Active Reports", value: metrics.active_reports },
        { label: "Open Claims", value: metrics.open_claims },
        { label: "Pending Verifications", value: metrics.pending_verifications },
        { label: "Custody Inventory", value: metrics.custody_inventory },
        { label: "Overdue Custody Items", value: metrics.overdue_custody_items },
        { label: "Pending Handovers", value: metrics.pending_handovers },
        { label: "Pending Claim Appeals", value: metrics.pending_claim_appeals },
        { label: "Pending Disciplinary Appeals", value: metrics.pending_disciplinary_appeals },
        { label: "Pending Message Reports", value: metrics.pending_message_reports },
      ]
    : [];

  const alerts: string[] = [];
  if (metrics) {
    if (metrics.overdue_custody_items > 0) {
      alerts.push(`${metrics.overdue_custody_items} custody item(s) past retention review date.`);
    }
    if (metrics.pending_verifications > 0) {
      alerts.push(`${metrics.pending_verifications} institutional verification application(s) awaiting review.`);
    }
    if (metrics.pending_claim_appeals + metrics.pending_disciplinary_appeals > 0) {
      alerts.push(
        `${metrics.pending_claim_appeals + metrics.pending_disciplinary_appeals} appeal(s) awaiting resolution.`
      );
    }
    if (metrics.pending_message_reports > 0) {
      alerts.push(`${metrics.pending_message_reports} reported message(s) awaiting moderation.`);
    }
  }

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {role === "super_admin" || overview ? "Super Admin · Institution-Wide" : "Campus Admin · Scoped"}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t("nav.dashboard")}
            </h1>
            <p className="text-sm text-blue-100/90">
              {overview
                ? "Institution-wide operational oversight, campus governance, and audit compliance."
                : "Real-time campus lost-and-found operations, custody tracking, and review queues."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {status && (
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                API {status.health.status} · DB {status.readiness.database}
              </span>
            )}
            {token && (
              <button
                type="button"
                onClick={() => {
                  window.localStorage.removeItem(ADMIN_TOKEN_KEY);
                  window.localStorage.removeItem(ADMIN_ROLE_KEY);
                  setToken(null);
                  setRole(null);
                  setMetrics(null);
                  setOverview(null);
                  setReports([]);
                }}
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      </section>

      {loading && (
        <Card>
          <p className="text-sm text-slate-500">{t("state.loading")}</p>
        </Card>
      )}
      {!loading && error && (
        <Card className="border-rose-200 bg-rose-50">
          <p className="text-sm font-medium text-rose-700">{error}</p>
        </Card>
      )}

      {!token ? (
        <Card>
          <form onSubmit={handleLogin} className="grid max-w-md gap-3">
            <h2 className="text-base font-bold text-slate-900">Admin / Super Admin Sign In</h2>
            <input
              type="email"
              placeholder="Institutional admin email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white hover:bg-electric-700"
            >
              Sign In
            </button>
          </form>
        </Card>
      ) : (
        <>
          {alerts.length > 0 && (
            <Card className="border-amber-200 bg-amber-50">
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Operational Alerts
              </h2>
              <ul className="mt-2 list-disc pl-5 text-xs text-amber-900 space-y-1">
                {alerts.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </Card>
          )}

          {metrics && (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
              {metricCards.map((item) => (
                <Card key={item.label}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
                </Card>
              ))}
            </div>
          )}

          {overview && (
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">
                Super Admin — Campus Breakdown ({overview.campuses.length})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="px-2 py-2">Campus</th>
                      <th className="px-2 py-2">Status</th>
                      <th className="px-2 py-2">Active Reports</th>
                      <th className="px-2 py-2">Open Claims</th>
                      <th className="px-2 py-2">Custody</th>
                      <th className="px-2 py-2">Overdue</th>
                      <th className="px-2 py-2">Active Admins</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.campuses.map((c) => (
                      <tr key={c.campus_id}>
                        <td className="px-2 py-2 font-semibold text-slate-800">
                          {c.campus_code} — {c.campus_name}
                        </td>
                        <td className="px-2 py-2">
                          <StatusBadge label={c.is_active ? "Active" : "Inactive"} tone={c.is_active ? "emerald" : "amber"} />
                        </td>
                        <td className="px-2 py-2">{c.active_reports}</td>
                        <td className="px-2 py-2">{c.open_claims}</td>
                        <td className="px-2 py-2">{c.custody_inventory}</td>
                        <td className="px-2 py-2">{c.overdue_custody_items}</td>
                        <td className="px-2 py-2">{c.active_admins}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Recent Lost &amp; Found Reports ({reports.length})
            </h2>
            {reports.length === 0 ? (
              <DataTable
                headers={["Type", "Title", "Location", "Status"]}
                emptyMessage="No reports found in your campus scope."
              />
            ) : (
              <div className="space-y-2">
                {reports.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900">{r.title}</span>
                      <span className="ml-2 text-slate-500">({r.approximate_location})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge label={r.report_type.toUpperCase()} tone="indigo" />
                      <StatusBadge label={r.listing_status} tone={r.is_frozen_by_suspension ? "amber" : "emerald"} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}