import { useEffect, useState } from "react";
import type { HealthResponse } from "@ifind/shared";
import { useLocale } from "../i18n/LocaleContext";
import { fetchApiHealth } from "../lib/api";
import { Card } from "../components/ui/Card";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateFeedback";
import { Input, Select } from "../components/ui/FormFields";
import { Button } from "../components/ui/Button";

export function DiscoverPage() {
  const { t } = useLocale();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchApiHealth(controller.signal)
      .then((data) => {
        setHealth(data);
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
      <Card className="border-t-4 border-t-electric-600">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t("nav.discover")}</h1>
            <p className="mt-1 text-sm text-slate-600">{t("rule.publicRedaction")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge label={t("status.listing.active")} tone="emerald" />
            <StatusBadge label={t("status.custody.in_custody")} tone="indigo" />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <Input
              id="discover-q"
              label="Keyword"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. laptop charger, notebook..."
            />
          </div>
          <Select id="discover-type" label="Report Type">
            <option value="all">Lost &amp; Found</option>
            <option value="found">Found</option>
            <option value="lost">Lost</option>
          </Select>
          <div className="flex items-end">
            <Button className="w-full" disabled>
              Search (M6)
            </Button>
          </div>
        </div>
      </Card>

      <EmptyState
        title={t("state.empty")}
        description="Live lost & found listings will appear once Milestone 5 reporting endpoints are connected."
      />

      <Card>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Backend API Health (Milestone 1/2 Connectivity)
        </h2>
        <div className="mt-3">
          {loading && <LoadingState message={t("state.loading")} />}
          {!loading && error && <ErrorState message={error} />}
          {!loading && health && (
            <div className="flex flex-wrap gap-4 text-sm">
              <StatusBadge label={`API: ${health.status}`} tone="emerald" />
              <span className="text-slate-700">
                {health.institution} · {health.campus} ({health.environment})
              </span>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
