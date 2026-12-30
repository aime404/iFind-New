import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  blockUser,
  fetchConversations,
  fetchMessages,
  fetchNotifications,
  getWsBaseUrl,
  issueConversationWsTicket,
  markAllNotificationsRead,
  markConversationRead,
  markNotificationRead,
  reportMessage,
  sendMessage,
  type ConversationItem,
  type MessageItem,
  type NotificationItem,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/FormFields";
import { StatusBadge } from "../components/ui/StatusBadge";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateFeedback";

export function MessagesPage() {
  const { t } = useLocale();
  const { accessToken, user } = useAuth();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConv, setSelectedConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [draft, setDraft] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return;
      setLoading(true);
      try {
        const [convs, notifs] = await Promise.all([
          fetchConversations(accessToken, signal),
          fetchNotifications(accessToken, signal),
        ]);
        setConversations(convs);
        setNotifications(notifs.items);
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

  const openConversation = async (conv: ConversationItem) => {
    if (!accessToken) return;
    setSelectedConv(conv);
    try {
      const msgs = await fetchMessages(accessToken, conv.id);
      setMessages(msgs.items);
      if (conv.unread_count > 0) {
        await markConversationRead(accessToken, conv.id);
        await loadAll();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  useEffect(() => {
    if (!accessToken || !selectedConv) {
      setWsConnected(false);
      return;
    }
    let cancelled = false;
    let socket: WebSocket | null = null;

    issueConversationWsTicket(accessToken, selectedConv.id)
      .then(({ ticket }) => {
        if (cancelled) return;
        const wsUrl = `${getWsBaseUrl()}/api/v1/ws/conversations/${selectedConv.id}?ticket=${encodeURIComponent(ticket)}`;
        socket = new WebSocket(wsUrl);
        wsRef.current = socket;
        socket.onopen = () => setWsConnected(true);
        socket.onclose = () => setWsConnected(false);
        socket.onerror = () => setWsConnected(false);
        socket.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(String(evt.data)) as { type?: string; data?: MessageItem };
            if (parsed.type === "message" && parsed.data) {
              const incoming = parsed.data;
              setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
            }
          } catch {
            // Ignore malformed frame
          }
        };
      })
      .catch(() => setWsConnected(false));

    return () => {
      cancelled = true;
      if (socket) socket.close();
      wsRef.current = null;
      setWsConnected(false);
    };
  }, [accessToken, selectedConv]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !selectedConv || !draft.trim()) return;
    const text = draft.trim();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ body: text }));
      setDraft("");
      return;
    }
    try {
      const msg = await sendMessage(accessToken, selectedConv.id, text);
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setDraft("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  if (!accessToken || !user) {
    return (
      <Card className="mx-auto max-w-xl space-y-3 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Messages &amp; Notifications</h1>
        <p className="text-sm text-slate-600">Sign in to view private conversations and alerts.</p>
        <Link
          to="/account"
          className="inline-block rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Go to {t("nav.account")}
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
          Encrypted Private Inbox
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {t("messages.title")}
        </h1>
        <p className="mt-1 text-sm text-blue-100/90">
          {t("messages.subtitle")}
        </p>
      </section>

      {loading && <LoadingState message={t("state.loading")} />}
      {error && <ErrorState message={error} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="space-y-3">
          <h1 className="text-lg font-bold text-slate-900">{t("messages.conversations")} ({conversations.length})</h1>
          {conversations.length === 0 ? (
            <EmptyState title={t("state.empty")} description="No private conversations yet." />
          ) : (
            <ul className="space-y-2">
              {conversations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => void openConversation(c)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      selectedConv?.id === c.id
                        ? "border-electric-600 bg-blue-50"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{c.other_participant_name}</span>
                      {c.unread_count > 0 && <StatusBadge label={`${c.unread_count} unread`} tone="indigo" />}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          {!selectedConv ? (
            <EmptyState title="Select a conversation" description="Choose a conversation on the left to view messages." />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{selectedConv.other_participant_name}</h2>
                  <StatusBadge
                    label={wsConnected ? t("messages.wsLive") : t("messages.restFallback")}
                    tone={wsConnected ? "emerald" : "slate"}
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await blockUser(accessToken, selectedConv.other_participant_id);
                    setError("User blocked. Future messaging between you is disabled.");
                  }}
                >
                  {t("messages.blockUser")}
                </Button>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg p-3 text-sm ${
                      m.sender_id === user.id ? "ml-8 bg-electric-600 text-white" : "mr-8 bg-slate-100 text-slate-900"
                    }`}
                  >
                    <p>{m.body}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] opacity-80">
                      <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                      {m.sender_id !== user.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await reportMessage(accessToken, m.id, "Inappropriate or abusive message");
                            setError("Message reported for Admin review.");
                          }}
                          className="underline"
                        >
                          {t("messages.reportMsg")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSend} className="flex gap-2">
                <div className="flex-1">
                  <Input
                    id="msg-draft"
                    label={t("nav.messages")}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t("messages.typePlaceholder")}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={!draft.trim()}>
                    {t("action.send")}
                  </Button>
                </div>
              </form>
            </>
          )}
        </Card>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">{t("notifs.title")} ({notifications.length})</h2>
          <Button
            variant="secondary"
            onClick={async () => {
              await markAllNotificationsRead(accessToken);
              await loadAll();
            }}
          >
            {t("notifs.markAllRead")}
          </Button>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500">{t("state.empty")}</p>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                  n.read_at ? "border-slate-200 bg-white" : "border-electric-600 bg-blue-50/70"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    {n.is_mandatory && <StatusBadge label="Mandatory" tone="amber" />}
                  </div>
                  <p className="text-xs text-slate-600">{n.body}</p>
                </div>
                {!n.read_at && (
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
