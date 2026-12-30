import { useCallback, useEffect, useMemo, useState } from "react";
import type { HealthResponse, ReadinessResponse } from "@ifind/shared";
import {
  fetchAdminApiStatus,
  fetchAdminDashboardMetrics,
  fetchAdminReports,
  fetchSuperAdminOverview,
  type AdminDashboardMetrics,
  type AdminReportItem,
  type SuperAdminOverview,
} from "../lib/api";
import { useLocale } from "../i18n/LocaleContext";
import { useAdminAuth } from "../auth/AdminAuthContext";
import { Card, DataTable, Input, PageHero, StatCard, StatusBadge } from "../components/ui/AdminPrimitives";

export function AdminDashboardPage() {
  const { t } = useLocale();
  const { token, role } = useAdminAuth();
  const [status, setStatus] = useState<{
    health: HealthResponse;
    readiness: ReadinessResponse;
  } | null>(null);
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [overview, setOverview] = useState<SuperAdminOverview | null>(null);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [reportFilter, setReportFilter] = useState("");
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

  const metricCards = metrics
    ? [
        { label: t("admin.activeReports"), value: metrics.active_reports, tone: "indigo" as const },
        { label: t("admin.openClaims"), value: metrics.open_claims, tone: metrics.open_claims > 0 ? ("amber" as const) : ("slate" as const) },
        { label: t("admin.pendingVerifications"), value: metrics.pending_verifications, tone: metrics.pending_verifications > 0 ? ("amber" as const) : ("slate" as const) },
        { label: t("admin.custodyInventory"), value: metrics.custody_inventory, tone: "emerald" as const },
        { label: t("admin.overdueCustody"), value: metrics.overdue_custody_items, tone: metrics.overdue_custody_items > 0 ? ("crimson" as const) : ("slate" as const) },
        { label: t("admin.pendingHandovers"), value: metrics.pending_handovers, tone: metrics.pending_handovers > 0 ? ("indigo" as const) : ("slate" as const) },
        { label: t("admin.claimAppeals"), value: metrics.pending_claim_appeals, tone: metrics.pending_claim_appeals > 0 ? ("amber" as const) : ("slate" as const) },
        { label: t("admin.discAppeals"), value: metrics.pending_disciplinary_appeals, tone: metrics.pending_disciplinary_appeals > 0 ? ("amber" as const) : ("slate" as const) },
        { label: t("admin.msgReports"), value: metrics.pending_message_reports, tone: metrics.pending_message_reports > 0 ? ("crimson" as const) : ("slate" as const) },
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

  const queueBars = useMemo(() => {
    if (!metrics) return [];
    const items = [
      { label: t("admin.activeReports"), value: metrics.active_reports, color: "bg-electric-600" },
      { label: t("admin.custodyInventory"), value: metrics.custody_inventory, color: "bg-emerald-500" },
      { label: t("admin.overdueCustody"), value: metrics.overdue_custody_items, color: "bg-rose-500" },
      { label: t("admin.openClaims"), value: metrics.open_claims, color: "bg-amber-500" },
      { label: t("admin.pendingVerifications"), value: metrics.pending_verifications, color: "bg-indigo-500" },
      { label: t("admin.claimAppeals"), value: metrics.pending_claim_appeals + metrics.pending_disciplinary_appeals, color: "bg-orange-500" },
    ];
    const maxVal = Math.max(1, ...items.map((i) => i.value));
    return items.map((item) => ({
      ...item,
      pct: Math.round((item.value / maxVal) * 100),
    }));
  }, [metrics, t]);

  const filteredReports = useMemo(() => {
    const q = reportFilter.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.approximate_location.toLowerCase().includes(q) ||
        r.listing_status.toLowerCase().includes(q) ||
        r.report_type.toLowerCase().includes(q)
    );
  }, [reportFilter, reports]);

  return (
    <div className="space-y-6">
      <PageHero
        badge={role === "super_admin" || overview ? t("admin.superAdminScope") : t("admin.campusScoped")}
        title={t("nav.dashboard")}
        subtitle={overview ? t("admin.dashboardDescSuper") : t("admin.dashboardDescCampus")}
        actions={
          status ? (
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
              API {status.health.status} · DB {status.readiness.database}
            </span>
          ) : undefined
        }
      />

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

      {alerts.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/90">
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800">
            {t("admin.alertsTitle")}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900">
            {alerts.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Card>
      )}

      {metrics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metricCards.map((item) => (
            <StatCard key={item.label} label={item.label} value={item.value} tone={item.tone} />
          ))}
        </div>
      )}

      {queueBars.length > 0 && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">{t("admin.queueBreakdown")}</h2>
          <div className="space-y-3">
            {queueBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{bar.label}</span>
                  <span className="font-bold text-slate-900">{bar.value}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${bar.color}`}
                    style={{ width: `${bar.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {overview && (
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            {t("admin.campusBreakdown")} ({overview.campuses.length})
          </h2>
          <DataTable
            headers={["Campus", "Status", "Active Reports", "Open Claims", "Custody", "Overdue", "Active Admins"]}
            rows={overview.campuses.map((c) => [
              <span key="name" className="font-semibold text-slate-900">
                {c.campus_code} — {c.campus_name}
              </span>,
              <StatusBadge
                key="status"
                label={c.is_active ? "Active" : "Inactive"}
                tone={c.is_active ? "emerald" : "amber"}
              />,
              c.active_reports,
              c.open_claims,
              c.custody_inventory,
              c.overdue_custody_items,
              c.active_admins,
            ])}
            emptyMessage={t("state.empty")}
          />
        </Card>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            {t("admin.recentReports")} ({filteredReports.length})
          </h2>
          <div className="w-full sm:w-72">
            <Input
              type="search"
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
              placeholder={t("admin.filterReports")}
              aria-label={t("admin.filterReports")}
            />
          </div>
        </div>
        <DataTable
          headers={["Title", "Location", "Type", "Status"]}
          rows={filteredReports.map((r) => [
            <span key="title" className="font-semibold text-slate-900">{r.title}</span>,
            <span key="loc" className="text-slate-600">{r.approximate_location}</span>,
            <StatusBadge
              key="type"
              label={r.report_type.toUpperCase()}
              tone={r.report_type === "found" ? "emerald" : "indigo"}
            />,
            <StatusBadge
              key="status"
              label={r.listing_status}
              tone={r.is_frozen_by_suspension ? "amber" : "emerald"}
            />,
          ])}
          emptyMessage={t("state.empty")}
        />
      </Card>
    </div>
  );
}
