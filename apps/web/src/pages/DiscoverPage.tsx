import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { HealthResponse } from "@ifind/shared";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  createConversation,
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

const PAGE_SIZE = 9;

export function DiscoverPage() {
  const { t, locale } = useLocale();
  const { accessToken } = useAuth();
  const navigate = useNavigate();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [reports, setReports] = useState<ReportPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [offset, setOffset] = useState(0);

  const [query, setQuery] = useState("");
  const [reportType, setReportType] = useState("all");
  const [categoryId, setCategoryId] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<ReportPublic | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);
  const [selectedMatches, setSelectedMatches] = useState<MatchSuggestion[]>([]);
  const [claimEvidenceType, setClaimEvidenceType] = useState<
    "description" | "hidden_feature" | "photograph" | "receipt" | "serial_number" | "purchase_record" | "identifying_mark"
  >("hidden_feature");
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
    setClaimMsg(null);
    setClaimErr(null);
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
    requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="bg-hero-mesh relative overflow-hidden rounded-3xl p-7 text-white shadow-xl shadow-navy-900/15 sm:p-10">
        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-100 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {health
                ? health.campus.startsWith(health.institution)
                  ? health.campus
                  : `${health.institution} · ${health.campus}`
                : t("app.institution")}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {t("discover.title")}
            </h1>
            <p className="text-sm leading-relaxed text-blue-100/90 sm:text-base">
              {t("rule.publicRedaction")}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/report"
                className="inline-flex min-h-[42px] items-center rounded-xl bg-electric-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-electric-600/30 transition hover:bg-electric-500"
              >
                + {t("nav.report")}
              </Link>
              <Link
                to="/claims"
                className="inline-flex min-h-[42px] items-center rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
              >
                {t("nav.claims")}
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:min-w-[280px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">
                {t("discover.activeListings")}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-white">{total}</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-200">
                {t("discover.systemStatus")}
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-300">
                {health ? `API ${health.status.toUpperCase()}` : t("state.loading")}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Category Filter Bar */}
      <Card className="border-slate-200/90 shadow-md shadow-slate-200/40">
        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <Input
              id="discover-q"
              label={t("discover.searchLabel")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("discover.searchPlaceholder")}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              id="discover-type"
              label={t("discover.reportType")}
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
            >
              <option value="all">{t("discover.allTypes")}</option>
              <option value="found">{t("discover.foundItems")}</option>
              <option value="lost">{t("discover.lostItems")}</option>
            </Select>
          </div>
          <div className="md:col-span-3">
            <Select
              id="discover-cat"
              label={t("discover.category")}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">{t("discover.allCategories")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryName(c.id)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex items-end md:col-span-2">
            <Button type="submit" className="w-full">
              {t("action.search")}
            </Button>
          </div>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          {categories.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategoryId("")}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  categoryId === ""
                    ? "bg-navy-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {t("discover.allCategories")}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryId(c.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    categoryId === c.id
                      ? "bg-electric-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {categoryName(c.id)}
                </button>
              ))}
            </div>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="discover-sort" className="text-xs font-semibold text-slate-500">
              {t("discover.sortLabel")}
            </label>
            <select
              id="discover-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "title")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-electric-600"
            >
              <option value="newest">{t("discover.sortNewest")}</option>
              <option value="oldest">{t("discover.sortOldest")}</option>
              <option value="title">{t("discover.sortTitle")}</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Item Detail & Claim Panel */}
      {selectedReport && (
        <div ref={detailRef} className="scroll-mt-20">
        <Card className="border-2 border-electric-600/80 bg-white shadow-xl shadow-electric-600/10">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  label={selectedReport.report_type.toUpperCase()}
                  tone={selectedReport.report_type === "found" ? "emerald" : "amber"}
                />
                <StatusBadge label={categoryName(selectedReport.category_id)} tone="indigo" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">{selectedReport.title}</h2>
            </div>
            <Button variant="secondary" onClick={() => setSelectedReport(null)}>
              {t("discover.closePreview")}
            </Button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              {selectedReport.images && selectedReport.images.length > 0 ? (
                <div className="grid grid-cols-2 gap-3">
                  {selectedReport.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.image_url}
                      alt={selectedReport.title}
                      className="h-44 w-full rounded-xl border border-slate-200 object-cover"
                    />
                  ))}
                </div>
              ) : (
                <div className="flex h-40 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs font-medium text-slate-500">
                  {t("discover.noPhotos")}
                </div>
              )}

              <p className="text-sm leading-relaxed text-slate-700">{selectedReport.description}</p>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                <div>
                  <span className="block font-semibold text-slate-900">Campus Location</span>
                  {selectedReport.approximate_location}
                </div>
                <div>
                  <span className="block font-semibold text-slate-900">Reported Date</span>
                  {new Date(selectedReport.event_date).toLocaleDateString()}
                </div>
              </div>
              <p className="text-xs italic text-slate-500">{t("rule.publicRedaction")}</p>
            </div>

            <div className="space-y-5 lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {t("discover.matchesTitle")}
                </h3>
                {selectedMatches.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No advisory matches computed yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {selectedMatches.map((m) => (
                      <li
                        key={m.id}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{m.matched_report_title}</span>
                          <StatusBadge
                            label={`${(m.combined_score * 100).toFixed(0)}% Match`}
                            tone="indigo"
                          />
                        </div>
                        <p className="mt-1 text-slate-500">
                          {m.matched_report_type.toUpperCase()} · {m.matched_approximate_location} ·{" "}
                          {m.algorithm_version}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {accessToken ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setClaimMsg(null);
                    setClaimErr(null);
                    try {
                      const res = await submitClaim(accessToken, selectedReport.id, [
                        { evidence_type: claimEvidenceType, description: claimDesc },
                      ]);
                      setClaimMsg(`Ownership claim submitted (ID: ${res.id}).`);
                      setClaimDesc("");
                    } catch (err: unknown) {
                      setClaimErr(err instanceof Error ? err.message : t("state.error"));
                    }
                  }}
                  className="space-y-3 rounded-2xl border border-electric-600/20 bg-blue-50/40 p-4"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
                    {t("discover.claimTitle")}
                  </h3>
                  {claimErr && <ErrorState message={claimErr} />}
                  {claimMsg && <SuccessState message={claimMsg} />}
                  <Select
                    id="claim-evidence-type"
                    label={t("discover.evidenceType")}
                    value={claimEvidenceType}
                    onChange={(e) => setClaimEvidenceType(e.target.value as typeof claimEvidenceType)}
                  >
                    <option value="hidden_feature">Hidden Feature</option>
                    <option value="serial_number">Serial Number</option>
                    <option value="receipt">Purchase Receipt</option>
                    <option value="identifying_mark">Identifying Mark</option>
                    <option value="photograph">Ownership Photograph</option>
                    <option value="purchase_record">Purchase Record</option>
                    <option value="description">Detailed Description</option>
                  </Select>
                  <Textarea
                    id="claim-evidence-desc"
                    label={t("discover.evidenceDesc")}
                    value={claimDesc}
                    onChange={(e) => setClaimDesc(e.target.value)}
                    placeholder="Describe hidden features, serial numbers, or proof of ownership..."
                    rows={3}
                    required
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={claimDesc.trim().length < 3} className="flex-1">
                      {t("discover.submitClaim")}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={async () => {
                        setClaimErr(null);
                        try {
                          await createConversation(accessToken, selectedReport.id);
                          navigate("/messages");
                        } catch (err: unknown) {
                          setClaimErr(err instanceof Error ? err.message : t("state.error"));
                        }
                      }}
                    >
                      {t("discover.messageReporter")}
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-600">
                  <p className="font-medium">Want to claim this item or message the reporter?</p>
                  <Link
                    to="/account"
                    className="mt-2 inline-block font-semibold text-electric-600 hover:underline"
                  >
                    Sign in on your Account page →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </Card>
        </div>
      )}

      {/* Marketplace Feed */}
      {loading && <LoadingState message={t("state.loading")} />}
      {!loading && error && <ErrorState message={error} />}
      {!loading && !error && reports.length === 0 && (
        <EmptyState
          title={t("state.empty")}
          description="No active lost or found reports match your current filter. Be the first to post a report!"
        />
      )}

      {!loading && !error && reports.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[...reports]
              .sort((a, b) => {
                if (sortBy === "title") return a.title.localeCompare(b.title);
                if (sortBy === "oldest") return new Date(a.event_date).getTime() - new Date(b.event_date).getTime();
                return new Date(b.event_date).getTime() - new Date(a.event_date).getTime();
              })
              .map((rep) => {
              const coverImg = rep.images?.[0]?.image_url;
              return (
                <article
                  key={rep.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-electric-500/40 hover:shadow-lg hover:shadow-slate-200/60"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-gradient-to-br from-slate-100 via-blue-50/70 to-indigo-50">
                    {coverImg ? (
                      <img
                        src={coverImg}
                        alt={rep.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400">
                        <svg
                          className="h-9 w-9 opacity-60"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={1.5}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 104.5 4.5a7.5 7.5 0 0012.15 12.15z"
                          />
                        </svg>
                        <span className="text-[11px] font-medium uppercase tracking-wider">
                          {categoryName(rep.category_id)}
                        </span>
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex gap-1.5">
                      <StatusBadge
                        label={rep.report_type.toUpperCase()}
                        tone={rep.report_type === "found" ? "emerald" : "amber"}
                      />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-electric-700">
                        {categoryName(rep.category_id)}
                      </p>
                      <h2 className="mt-1 line-clamp-1 text-lg font-bold text-slate-900">
                        {rep.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{rep.description}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                      <span className="truncate pr-2 font-medium text-slate-600">
                        {rep.approximate_location}
                      </span>
                      <Button variant="secondary" onClick={() => void openDetail(rep)}>
                        {t("action.inspect")}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5">
            <span className="text-xs font-medium text-slate-600">
              {t("discover.showing")} {offset + 1}–{offset + reports.length} {t("discover.of")} {total}{" "}
              {t("discover.items")}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={offset === 0}
                onClick={() => void loadReports(Math.max(0, offset - PAGE_SIZE))}
              >
                {t("discover.previous")}
              </Button>
              <Button
                variant="secondary"
                disabled={!hasNext}
                onClick={() => void loadReports(offset + PAGE_SIZE)}
              >
                {t("discover.next")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
