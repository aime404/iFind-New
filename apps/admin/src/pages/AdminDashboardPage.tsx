import { useEffect, useState } from "react";
import type { HealthResponse, ReadinessResponse } from "@ifind/shared";
import { fetchAdminApiStatus } from "../lib/api";
import { useLocale } from "../i18n/LocaleContext";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";

export function AdminDashboardPage() {
  const { t } = useLocale();
  const [status, setStatus] = useState<{
    health: HealthResponse;
    readiness: ReadinessResponse;
  } | null>(null);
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
    return () => controller.abort();
  }, [t]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t("nav.dashboard")}</h1>
          <p className="text-sm text-slate-500">
            Campus-isolated Admin Console · Super Admin cross-campus analytics in M10
          </p>
        </div>
        <StatusBadge label="Role: Campus Admin / Super Admin" tone="indigo" />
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

      <Card>
        <h2 className="mb-3 font-bold text-slate-900">Operational Queue Foundation</h2>
        <DataTable
          headers={["Item Ref", "Workflow", "Campus Scope", "Status"]}
          emptyMessage="Zero mock data: live operational queues will populate in Milestones 4–10."
        />
      </Card>
    </div>
  );
}
