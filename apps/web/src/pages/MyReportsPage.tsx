import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import { fetchMyReports, type ReportOwn } from "../lib/api";
import { Card } from "../components/ui/Card";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateFeedback";

export function MyReportsPage() {
  const { t } = useLocale();
  const { accessToken } = useAuth();
  const [reports, setReports] = useState<ReportOwn[]>([]);
  const [filterType, setFilterType] = useState<"all" | "lost" | "found">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    const controller = new AbortController();
    setLoading(true);
    fetchMyReports(accessToken, controller.signal)
      .then((res) => {
        setReports(res.items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("state.error"));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [accessToken, t]);

  const filtered =
    filterType === "all" ? reports : reports.filter((r) => r.report_type === filterType);

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t("myReports.title")}
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">{t("myReports.subtitle")}</p>
          </div>
          <Link
            to="/report"
            className="inline-flex min-h-[40px] items-center rounded-xl bg-electric-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-electric-500"
          >
            + {t("nav.report")}
          </Link>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        {(["all", "lost", "found"] as const).map((typ) => (
          <button
            key={typ}
            type="button"
            onClick={() => setFilterType(typ)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              filterType === typ
                ? "bg-navy-900 text-white shadow-sm"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {typ === "all"
              ? t("discover.allTypes")
              : typ === "lost"
                ? t("discover.lostItems")
                : t("discover.foundItems")}
          </button>
        ))}
      </div>

      {loading && <LoadingState message={t("state.loading")} />}
      {error && <ErrorState message={error} />}
      {!loading && !error && filtered.length === 0 && (
        <EmptyState title={t("state.empty")} description={t("myReports.empty")} />
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((rep) => (
            <Card key={rep.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-bold text-slate-900">{rep.title}</span>
                <div className="flex gap-1.5">
                  <StatusBadge
                    label={rep.report_type.toUpperCase()}
                    tone={rep.report_type === "found" ? "emerald" : "amber"}
                  />
                  <StatusBadge label={rep.listing_status} tone="indigo" />
                </div>
              </div>
              <p className="text-sm text-slate-600">{rep.description}</p>
              {rep.distinguishing_features && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                  <span className="font-semibold">{t("report.privateFeatures")}: </span>
                  {rep.distinguishing_features}
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                <span>{rep.approximate_location}</span>
                <span>{new Date(rep.created_at).toLocaleDateString()}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
