import { useEffect, useState } from "react";
import type { HealthResponse, ReadinessResponse } from "@ifind/shared";
import {
  fetchAdminApiStatus,
  fetchAdminDashboardMetrics,
  type AdminDashboardMetrics,
} from "../lib/api";
import { useLocale } from "../i18n/LocaleContext";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";

const ADMIN_TOKEN_KEY = "ifind_admin_token";

export function AdminDashboardPage() {
  const { t } = useLocale();
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [status, setStatus] = useState<{
    health: HealthResponse;
    readiness: ReadinessResponse;
  } | null>(null);
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminApiStatus(controller.signal)
      .then((data) => {
        setStatus(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("state.error"));
      })
      .finally(() => setLoading(false));
    if (token) {
      fetchAdminDashboardMetrics(token, controller.signal)
        .then((m) => setMetrics(m))
        .catch(() => undefined);
    }
    return () => controller.abort();
  }, [t, token]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("nav.dashboard")}</h1>
          <p className="text-sm text-slate-500">
            Campus-isolated Admin Console · Super Admin cross-campus analytics
          </p>
        </div>
        <div className="flex gap-2">
          <StatusBadge label="Role: Campus Admin / Super Admin" tone="indigo" />
        </div>
      </div>

      <Card>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Backend &amp; Neon Database Readiness
        </h2>
        {loading && <p className="mt-2 text-sm text-slate-500">{t("state.loading")}</p>}
        {!loading && error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
        {!loading && status && (
          <div className="mt-3 flex flex-wrap gap-3">
            <StatusBadge label={`API: ${status.health.status}`} tone="emerald" />
            <StatusBadge
              label={`DB: ${status.readiness.status} (${status.readiness.database})`}
              tone={status.readiness.status === "ready" ? "emerald" : "amber"}
            />
          </div>
        )}
      </Card>

      {metrics ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {metricCards.map((item) => (
            <Card key={item.label}>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <h2 className="mb-3 font-bold text-slate-900">Live Operational Metrics</h2>
          <DataTable
            headers={["Queue", "Scope", "Status"]}
            emptyMessage="Sign in on the Institutional Eligibility Review page to load live campus metrics."
          />
        </Card>
      )}
    </div>
  );
}
