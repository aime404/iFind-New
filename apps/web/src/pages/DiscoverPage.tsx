import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { HealthResponse } from "@ifind/shared";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  fetchApiHealth,
  fetchCategories,
  fetchPublicReportDetail,
  fetchPublicReports,
  fetchReportMatches,
  submitClaim,
  type CategoryItem,
  type MatchSuggestion,
  type ReportPublic,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState, SuccessState } from "../components/ui/StateFeedback";
import { Input, Select, Textarea } from "../components/ui/FormFields";
import { Button } from "../components/ui/Button";

const PAGE_SIZE = 10;

export function DiscoverPage() {
  const { t, locale } = useLocale();
  const { accessToken } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [reports, setReports] = useState<ReportPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [offset, setOffset] = useState(0);

  const [query, setQuery] = useState("");
  const [reportType, setReportType] = useState("all");
  const [categoryId, setCategoryId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<ReportPublic | null>(null);
  const [selectedMatches, setSelectedMatches] = useState<MatchSuggestion[]>([]);
  const [claimDesc, setClaimDesc] = useState("");
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const [claimErr, setClaimErr] = useState<string | null>(null);

  const loadReports = useCallback(
    async (nextOffset: number, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const res = await fetchPublicReports(
          {
            q: query,
            report_type: reportType,
            category_id: categoryId || undefined,
            limit: PAGE_SIZE,
            offset: nextOffset,
          },
          signal
        );
        setReports(res.items);
        setTotal(res.total);
        setHasNext(res.has_next);
        setOffset(res.offset);
        setError(null);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("state.error"));
      } finally {
        setLoading(false);
      }
    },
    [categoryId, query, reportType, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchApiHealth(controller.signal).then(setHealth).catch(() => undefined);
    fetchCategories(controller.signal).then(setCategories).catch(() => undefined);
    void loadReports(0, controller.signal);
    return () => controller.abort();
  }, [loadReports]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    void loadReports(0);
  };

  const categoryName = (id: string) => {
    const found = categories.find((c) => c.id === id);
    if (!found) return "Item";
    if (locale === "rw") return found.name_rw;
    if (locale === "fr") return found.name_fr;
    return found.name_en;
  };

  const openDetail = async (item: ReportPublic) => {
    try {
      const [detail, matches] = await Promise.all([
        fetchPublicReportDetail(item.id, item.campus_id),
        fetchReportMatches(item.id, item.campus_id).catch(() => []),
      ]);
      setSelectedReport(detail);
      setSelectedMatches(matches);
    } catch {
      setSelectedReport(item);
      setSelectedMatches([]);
    }
  };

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

        <form onSubmit={handleSearch} className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="md:col-span-2">
            <Input
              id="discover-q"
              label="Keyword"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. laptop charger, notebook..."
            />
          </div>
          <Select
            id="discover-type"
            label="Report Type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
          >
            <option value="all">Lost &amp; Found</option>
            <option value="found">Found</option>
            <option value="lost">Lost</option>
          </Select>
          <Select
            id="discover-cat"
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c.id)}
              </option>
            ))}
          </Select>
          <div className="flex items-end">
            <Button type="submit" className="w-full">
              Search
            </Button>
          </div>
        </form>
      </Card>

      {loading && <LoadingState message={t("state.loading")} />}
      {!loading && error && <ErrorState message={error} />}
      {!loading && !error && reports.length === 0 && (
        <EmptyState
          title={t("state.empty")}
          description="No active lost or found reports match your current filter."
        />
      )}

      {!loading && !error && reports.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {reports.map((rep) => (
              <Card key={rep.id} className="flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge
                      label={rep.report_type.toUpperCase()}
                      tone={rep.report_type === "found" ? "emerald" : "amber"}
                    />
                    <span className="text-xs text-slate-500">{categoryName(rep.category_id)}</span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">{rep.title}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{rep.description}</p>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span>{rep.approximate_location}</span>
                  <Button variant="secondary" onClick={() => void openDetail(rep)}>
                    View Details
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600">
              Showing {offset + 1}–{offset + reports.length} of {total}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={offset === 0}
                onClick={() => void loadReports(Math.max(0, offset - PAGE_SIZE))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={!hasNext}
                onClick={() => void loadReports(offset + PAGE_SIZE)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectedReport && (
        <Card className="border-2 border-electric-600 space-y-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <StatusBadge label={selectedReport.report_type.toUpperCase()} tone="indigo" />
              <h3 className="mt-2 text-xl font-bold text-slate-900">{selectedReport.title}</h3>
            </div>
            <Button variant="secondary" onClick={() => setSelectedReport(null)}>
              Close
            </Button>
          </div>
          <p className="text-sm text-slate-700">{selectedReport.description}</p>
          <div className="grid grid-cols-1 gap-2 text-xs text-slate-600 sm:grid-cols-3">
            <div>
              <span className="font-semibold">Category:</span> {categoryName(selectedReport.category_id)}
            </div>
            <div>
              <span className="font-semibold">Location:</span> {selectedReport.approximate_location}
            </div>
            <div>
              <span className="font-semibold">Date:</span>{" "}
              {new Date(selectedReport.event_date).toLocaleDateString()}
            </div>
          </div>
          <p className="text-xs italic text-slate-500">{t("rule.publicRedaction")}</p>
          {selectedReport.images && selectedReport.images.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-2">
              {selectedReport.images.map((img) => (
                <img
                  key={img.id}
                  src={img.image_url}
                  alt={selectedReport.title}
                  className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                />
              ))}
            </div>
          )}
          <div className="border-t border-slate-200 pt-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Advisory Smart Matching Suggestions (Never Proves Ownership)
            </h4>
            {selectedMatches.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No advisory matches computed yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {selectedMatches.map((m) => (
                  <li key={m.id} className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                    <span className="font-semibold">{m.matched_report_title}</span> (
                    {m.matched_report_type.toUpperCase()}) · {m.matched_approximate_location} ·
                    Score {(m.combined_score * 100).toFixed(0)}% ({m.algorithm_version})
                  </li>
                ))}
              </ul>
            )}
          </div>
          {accessToken && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setClaimMsg(null);
                setClaimErr(null);
                try {
                  const res = await submitClaim(accessToken, selectedReport.id, [
                    { evidence_type: "hidden_feature", description: claimDesc },
                  ]);
                  setClaimMsg(`Ownership claim submitted (ID: ${res.id}).`);
                  setClaimDesc("");
                } catch (err: unknown) {
                  setClaimErr(err instanceof Error ? err.message : t("state.error"));
                }
              }}
              className="space-y-3 border-t border-slate-200 pt-3"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Submit Private Ownership Claim (Verified Eligible Users Only)
              </h4>
              {claimErr && <ErrorState message={claimErr} />}
              {claimMsg && <SuccessState message={claimMsg} />}
              <Textarea
                id="claim-evidence-desc"
                label="Private Ownership Evidence"
                value={claimDesc}
                onChange={(e) => setClaimDesc(e.target.value)}
                placeholder="Describe hidden features, serial numbers, or proof of ownership..."
                rows={2}
                required
              />
              <Button type="submit" disabled={claimDesc.trim().length < 3}>
                Submit Claim
              </Button>
            </form>
          )}
        </Card>
      )}

      <Card>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Backend API Health
        </h2>
        <div className="mt-3">
          {health && (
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
