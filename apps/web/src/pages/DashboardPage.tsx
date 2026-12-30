import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  fetchConversations,
  fetchMyClaims,
  fetchMyReports,
  fetchNotifications,
  type ClaimItem,
  type NotificationItem,
  type ReportOwn,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { StatusBadge } from "../components/ui/StatusBadge";
import { ErrorState, LoadingState } from "../components/ui/StateFeedback";

export function DashboardPage() {
  const { t } = useLocale();
  const { accessToken, user } = useAuth();
  const [reports, setReports] = useState<ReportOwn[]>([]);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      fetchMyReports(accessToken, controller.signal),
      fetchMyClaims(accessToken, controller.signal),
      fetchConversations(accessToken, controller.signal),
      fetchNotifications(accessToken, controller.signal),
    ])
      .then(([reps, clms, convs, notifs]) => {
        setReports(reps.items);
        setClaims(clms.items);
        setUnreadMsgs(convs.reduce((acc, c) => acc + c.unread_count, 0));
        setNotifications(notifs.items);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("state.error"));
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [accessToken, t]);

  const lostCount = reports.filter((r) => r.report_type === "lost").length;
  const foundCount = reports.filter((r) => r.report_type === "found").length;
  const activeClaimsCount = claims.filter((c) => c.status !== "rejected" && c.status !== "withdrawn").length;
  const unreadNotifsCount = notifications.filter((n) => !n.read_at).length;

  const stats = [
    { label: t("dash.lostReports"), value: lostCount, to: "/my-reports" },
    { label: t("dash.foundReports"), value: foundCount, to: "/my-reports" },
    { label: t("dash.activeClaims"), value: activeClaimsCount, to: "/claims" },
    { label: t("dash.unreadMessages"), value: unreadMsgs, to: "/messages" },
    { label: t("dash.unreadNotifs"), value: unreadNotifsCount, to: "/notifications" },
  ];

  return (
    <div className="space-y-8">
      <section className="bg-hero-mesh rounded-3xl p-7 text-white shadow-xl shadow-navy-900/15 sm:p-10">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-white/10 px-3.5 py-1 text-xs font-semibold text-blue-100">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {t("app.institution")}
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {t("dash.greeting")}, {user?.full_name}
            </h1>
            <p className="max-w-2xl text-sm text-blue-100/90 sm:text-base">{t("dash.subtitle")}</p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/report?type=lost"
              className="inline-flex min-h-[42px] items-center rounded-xl bg-electric-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-electric-600/30 transition hover:bg-electric-500"
            >
              + {t("dash.reportLost")}
            </Link>
            <Link
              to="/report?type=found"
              className="inline-flex min-h-[42px] items-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              + {t("dash.reportFound")}
            </Link>
            <Link
              to="/discover"
              className="inline-flex min-h-[42px] items-center rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              {t("dash.discoverItems")}
            </Link>
          </div>
        </div>
      </section>

      {loading && <LoadingState message={t("state.loading")} />}
      {error && <ErrorState message={error} />}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} to={s.to} className="group">
            <Card className="h-full transition-all group-hover:-translate-y-0.5 group-hover:border-electric-500/40 group-hover:shadow-md">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{s.label}</p>
              <p className="mt-2 text-3xl font-extrabold text-slate-900">{s.value}</p>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">{t("dash.recentActivity")}</h2>
            <Link to="/my-reports" className="text-xs font-semibold text-electric-600 hover:underline">
              {t("nav.myReports")} →
            </Link>
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500">{t("dash.noActivity")}</p>
          ) : (
            <div className="space-y-2.5">
              {reports.slice(0, 4).map((rep) => (
                <div
                  key={rep.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{rep.title}</p>
                    <p className="text-xs text-slate-500">{rep.approximate_location}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <StatusBadge
                      label={rep.report_type.toUpperCase()}
                      tone={rep.report_type === "found" ? "emerald" : "amber"}
                    />
                    <StatusBadge label={rep.listing_status} tone="indigo" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">{t("nav.notifications")}</h2>
            <Link to="/notifications" className="text-xs font-semibold text-electric-600 hover:underline">
              {t("nav.notifications")} →
            </Link>
          </div>
          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">{t("state.empty")}</p>
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 ${
                    n.read_at ? "border-slate-100 bg-white" : "border-electric-600/30 bg-blue-50/50"
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
