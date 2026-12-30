import { useCallback, useEffect, useState } from "react";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
  type NotificationItem,
  type NotificationPreferences,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateFeedback";

export function NotificationsPage() {
  const { t } = useLocale();
  const { accessToken } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return;
      setLoading(true);
      try {
        const [notifsRes, prefsRes] = await Promise.all([
          fetchNotifications(accessToken, signal),
          fetchNotificationPreferences(accessToken, signal),
        ]);
        setNotifications(notifsRes.items);
        setPrefs(prefsRes);
        setError(null);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : t("state.error"));
      } finally {
        setLoading(false);
      }
    },
    [accessToken, t]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const togglePref = async (key: keyof NotificationPreferences) => {
    if (!accessToken || !prefs) return;
    try {
      const updated = await updateNotificationPreferences(accessToken, { [key]: !prefs[key] });
      setPrefs(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t("notifs.title")}
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">{t("notifs.subtitle")}</p>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              if (!accessToken) return;
              await markAllNotificationsRead(accessToken);
              await loadAll();
            }}
            className="border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            {t("notifs.markAllRead")}
          </Button>
        </div>
      </section>

      {loading && <LoadingState message={t("state.loading")} />}
      {error && <ErrorState message={error} />}

      {prefs && (
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">{t("notifs.prefsTitle")}</h2>
          <p className="text-xs text-slate-500">{t("rule.noSms")}</p>
          <div className="flex flex-wrap gap-6 pt-1 text-sm">
            <label className="flex items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={prefs.in_app_enabled}
                onChange={() => void togglePref("in_app_enabled")}
              />
              {t("notifs.inAppEnabled")}
            </label>
            <label className="flex items-center gap-2 font-medium text-slate-800">
              <input
                type="checkbox"
                checked={prefs.email_enabled}
                onChange={() => void togglePref("email_enabled")}
              />
              {t("notifs.emailEnabled")}
            </label>
          </div>
        </Card>
      )}

      <Card className="space-y-3">
        {!loading && notifications.length === 0 ? (
          <EmptyState title={t("state.empty")} description={t("notifs.subtitle")} />
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                  n.read_at ? "border-slate-200 bg-white" : "border-electric-600/40 bg-blue-50/60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{n.title}</span>
                    {n.is_mandatory && <StatusBadge label="Mandatory" tone="amber" />}
                  </div>
                  <p className="text-xs text-slate-600">{n.body}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
                {!n.read_at && accessToken && (
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await markNotificationRead(accessToken, n.id);
                      await loadAll();
                    }}
                  >
                    {t("notifs.markRead")}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
