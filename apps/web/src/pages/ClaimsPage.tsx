import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  confirmHandoverReceipt,
  confirmHandoverRelease,
  fetchMyClaims,
  fetchMyHandovers,
  submitClaimAppeal,
  type ClaimItem,
  type HandoverItem,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Dialog, EmptyState, ErrorState, LoadingState } from "../components/ui/StateFeedback";
import { StatusBadge } from "../components/ui/StatusBadge";

export function ClaimsPage() {
  const { t } = useLocale();
  const { accessToken, user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [claims, setClaims] = useState<ClaimItem[]>([]);
  const [handovers, setHandovers] = useState<HandoverItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appealReasonById, setAppealReasonById] = useState<Record<string, string>>({});
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      if (!accessToken) return;
      setLoading(true);
      try {
        const [claimsRes, handoversRes] = await Promise.all([
          fetchMyClaims(accessToken, signal),
          fetchMyHandovers(accessToken, signal),
        ]);
        setClaims(claimsRes.items);
        setHandovers(handoversRes);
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
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleConfirm = async (handoverId: string, action: "release" | "receipt") => {
    if (!accessToken) return;
    setError(null);
    try {
      if (action === "release") {
        await confirmHandoverRelease(accessToken, handoverId);
      } else {
        await confirmHandoverReceipt(accessToken, handoverId);
      }
      await loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              Ownership Verification &amp; Handovers
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {t("nav.claims")}
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">{t("claims.subtitle")}</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setDialogOpen(true)}
            className="border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            {t("claims.policyBtn")}
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge label="Direct Handover (Pathway A)" tone="indigo" />
          <StatusBadge label="Custodian Handover (Pathway B)" tone="emerald" />
        </div>
      </section>

      {!accessToken || !user ? (
        <Card className="space-y-3 text-center">
          <p className="text-sm text-slate-600">Sign in to view your ownership claims and handovers.</p>
          <Link
            to="/account"
            className="inline-block rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Go to {t("nav.account")}
          </Link>
        </Card>
      ) : (
        <>
          {loading && <LoadingState message={t("state.loading")} />}
          {error && <ErrorState message={error} />}

          <Card className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">{t("claims.myClaims")} ({claims.length})</h2>
            {claims.length === 0 ? (
              <EmptyState title={t("state.empty")} description="Submit a claim from any item in Discovery." />
            ) : (
              <div className="space-y-3">
                {claims.map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-600">Report: {c.report_id}</span>
                      <StatusBadge
                        label={c.status}
                        tone={c.status === "approved" ? "emerald" : c.status === "rejected" ? "amber" : "indigo"}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      Private evidence items: {c.evidence.length}
                    </p>
                    {(c.status === "rejected" || c.status === "inconclusive_held" || c.status === "disputed") && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder={t("claims.appealPlaceholder")}
                          value={appealReasonById[c.id] ?? ""}
                          onChange={(e) =>
                            setAppealReasonById((prev) => ({ ...prev, [c.id]: e.target.value }))
                          }
                          className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <Button
                          variant="secondary"
                          onClick={async () => {
                            const reason = (appealReasonById[c.id] ?? "").trim();
                            if (reason.length < 5) {
                              setError("Appeal reason must be at least 5 characters.");
                              return;
                            }
                            setError(null);
                            setAppealSuccess(null);
                            try {
                              await submitClaimAppeal(accessToken, c.id, reason);
                              setAppealReasonById((prev) => ({ ...prev, [c.id]: "" }));
                              setAppealSuccess("Claim appeal submitted for independent Admin review.");
                            } catch (err: unknown) {
                              setError(err instanceof Error ? err.message : t("state.error"));
                            }
                          }}
                        >
                          {t("claims.submitAppeal")}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {appealSuccess && <p className="text-xs font-semibold text-emerald-700">{appealSuccess}</p>}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">{t("claims.myHandovers")} ({handovers.length})</h2>
            {handovers.length === 0 ? (
              <p className="text-sm text-slate-500">No active or completed handovers yet.</p>
            ) : (
              <div className="space-y-3">
                {handovers.map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge label={h.pathway} tone="indigo" />
                      <StatusBadge
                        label={h.status}
                        tone={h.status === "completed" ? "emerald" : "amber"}
                      />
                    </div>
                    {h.receipt_number && (
                      <p className="text-xs font-semibold text-emerald-700">
                        Digital Receipt: {h.receipt_number}
                      </p>
                    )}
                    {h.status !== "completed" && h.status !== "cancelled" && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {h.expected_releaser_id === user.id && (
                          <Button onClick={() => void handleConfirm(h.id, "release")}>
                            {t("claims.confirmRelease")}
                          </Button>
                        )}
                        {h.expected_recipient_id === user.id && (
                          <Button variant="secondary" onClick={() => void handleConfirm(h.id, "receipt")}>
                            {t("claims.confirmReceipt")}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <Dialog
        open={dialogOpen}
        title="Ownership Verification & Handovers"
        onClose={() => setDialogOpen(false)}
      >
        <p className="text-sm text-slate-600">
          Claim evidence is private to the claimant and authorized Admin reviewers. Direct
          finder-to-owner handovers require no Custodian; Custodian-managed handovers require
          independent release and collection confirmations.
        </p>
      </Dialog>
    </div>
  );
}
