import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";
import {
  adminLogin,
  decideAdminClaim,
  decideClaimAppeal,
  decideMessageReport,
  decideVerificationApplication,
  fetchAdminClaims,
  fetchAuditLogs,
  fetchClaimAppeals,
  fetchCustodyInventory,
  fetchGovernanceCampuses,
  fetchLegalHolds,
  fetchMessageReports,
  fetchVerificationQueue,
  releaseLegalHold,
  toggleCampusActive,
  toggleCustodyQr,
  type AdminClaim,
  type AdminMessageReport,
  type AuditLogItem,
  type ClaimAppealItem,
  type CustodyRecordItem,
  type GovernanceCampus,
  type LegalHoldItem,
  type VerificationAppAdmin,
} from "../lib/api";

const ADMIN_TOKEN_KEY = "ifind_admin_token";

export function VerificationQueuePage() {
  const [token, setToken] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [apps, setApps] = useState<VerificationAppAdmin[]>([]);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadQueue = useCallback(async (authToken: string, signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetchVerificationQueue(authToken, signal);
      setApps(res.items);
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load verification queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadQueue(token, controller.signal);
    return () => controller.abort();
  }, [loadQueue, token]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminLogin(email, password);
      window.localStorage.setItem(ADMIN_TOKEN_KEY, res.access_token);
      setToken(res.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed.");
    }
  };

  const handleDecide = async (id: string, decision: "approve" | "reject") => {
    if (!token) return;
    const reason = (reasonById[id] ?? "").trim() || (decision === "approve" ? "Verified against UNILAK records." : "Insufficient documentation.");
    try {
      await decideVerificationApplication(token, id, decision, reason);
      await loadQueue(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Decision failed.");
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Institutional Eligibility Review</h1>
        <div className="flex items-center gap-2">
          <StatusBadge label="Manual Admin Review" tone="indigo" />
          {token && (
            <button
              type="button"
              onClick={() => {
                window.localStorage.removeItem(ADMIN_TOKEN_KEY);
                setToken(null);
                setApps([]);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>
      <p className="text-sm text-slate-600">
        Separate from item ownership verification. Unlimited reapplications receive fresh review;
        applicants receive decision notifications only.
      </p>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {!token ? (
        <form onSubmit={handleLogin} className="grid max-w-md gap-3 rounded-lg border border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900">Admin Sign In</h2>
          <input
            type="email"
            placeholder="Admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white hover:bg-electric-700"
          >
            Sign In to Review Queue
          </button>
        </form>
      ) : loading ? (
        <p className="text-sm text-slate-500">Loading applications...</p>
      ) : apps.length === 0 ? (
        <DataTable
          headers={["Application ID", "Submitted Data", "Status", "Submitted", "Decision"]}
          emptyMessage="No institutional verification applications in your campus scope."
        />
      ) : (
        <div className="space-y-3">
          {apps.map((app) => (
            <div key={app.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600">{app.id}</span>
                <StatusBadge
                  label={app.status}
                  tone={app.status === "approved" ? "emerald" : app.status === "rejected" ? "amber" : "indigo"}
                />
              </div>
              <pre className="overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-700">
                {JSON.stringify(app.submitted_data)}
              </pre>
              {app.status === "pending_review" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Decision reason"
                    value={reasonById[app.id] ?? ""}
                    onChange={(e) => setReasonById((prev) => ({ ...prev, [app.id]: e.target.value }))}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecide(app.id, "approve")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecide(app.id, "reject")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function ClaimsReviewPage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadClaims = useCallback(async (authToken: string, signal?: AbortSignal) => {
    try {
      const res = await fetchAdminClaims(authToken, signal);
      setClaims(res.items);
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load claims.");
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadClaims(token, controller.signal);
    return () => controller.abort();
  }, [loadClaims, token]);

  const handleDecision = async (claimId: string, decision: "approved" | "rejected" | "inconclusive_held") => {
    if (!token) return;
    try {
      await decideAdminClaim(token, claimId, decision, `Admin decision: ${decision}`);
      await loadClaims(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to decide claim.");
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Claims, Ownership Decisions &amp; Appeals</h1>
        <StatusBadge label="Admin Final Authority" tone="amber" />
      </div>
      <p className="text-sm text-slate-600">
        Supports competing claims comparison, scoped Custodian physical verification requests, and
        independent ownership appeals (no fixed deadline).
      </p>
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}
      {!token ? (
        <p className="text-sm text-slate-500">Sign in on the Institutional Eligibility Review page first.</p>
      ) : claims.length === 0 ? (
        <DataTable
          headers={["Claim ID", "Report ID", "Evidence Count", "Status", "Action"]}
          emptyMessage="No claims in your campus scope."
        />
      ) : (
        <div className="space-y-3">
          {claims.map((c) => (
            <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600">Claim {c.id}</span>
                <StatusBadge label={c.status} tone={c.status === "approved" ? "emerald" : "indigo"} />
              </div>
              <ul className="space-y-1 text-xs text-slate-700">
                {c.evidence.map((e) => (
                  <li key={e.id}>
                    <span className="font-semibold">{e.evidence_type}:</span> {e.description}
                  </li>
                ))}
              </ul>
              {c.status === "submitted" && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDecision(c.id, "approved")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Approve Owner
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(c.id, "inconclusive_held")}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Hold Inconclusive
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecision(c.id, "rejected")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function CustodyConsolePage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [records, setRecords] = useState<CustodyRecordItem[]>([]);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCustody = useCallback(
    async (authToken: string, onlyOverdue: boolean, signal?: AbortSignal) => {
      try {
        const res = await fetchCustodyInventory(authToken, onlyOverdue, signal);
        setRecords(res);
        setError(null);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load custody inventory.");
      }
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadCustody(token, overdueOnly, controller.signal);
    return () => controller.abort();
  }, [loadCustody, overdueOnly, token]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Official Exchange Point &amp; Custody</h1>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            Overdue only
          </label>
          <StatusBadge label="Optional Admin QR (Opaque Ref Only)" tone="slate" />
        </div>
      </div>
      <p className="text-sm text-slate-600">
        Tracks intake registrar, validated physical receiver acknowledgement, permanent/temporary
        custody authorizations, independent handovers, and retention review.
      </p>
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}
      {!token ? (
        <p className="text-sm text-slate-500">Sign in on the Institutional Eligibility Review page first.</p>
      ) : records.length === 0 ? (
        <DataTable
          headers={["Item Ref", "Storage", "Receiver Ack", "Custody Status", "QR Enabled"]}
          emptyMessage="No custody records matching current filter."
        />
      ) : (
        <div className="space-y-3">
          {records.map((rec) => (
            <div key={rec.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-slate-800">{rec.item_reference_code}</span>
                <div className="flex gap-2">
                  {rec.is_overdue && <StatusBadge label="Overdue Retention" tone="amber" />}
                  <StatusBadge label={rec.custody_status} tone="indigo" />
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Storage: {rec.storage_location} • Receiver Ack: {rec.receiver_acknowledgement_status} (
                {rec.receiver_acknowledgement_method})
              </p>
              <button
                type="button"
                onClick={() =>
                  void toggleCustodyQr(token, rec.id, !rec.qr_enabled).then(() =>
                    loadCustody(token, overdueOnly)
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700"
              >
                {rec.qr_enabled ? "Disable QR" : "Enable Opaque QR"}
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function CampusPolicyPage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [reports, setReports] = useState<AdminMessageReport[]>([]);
  const [appeals, setAppeals] = useState<ClaimAppealItem[]>([]);
  const [campuses, setCampuses] = useState<GovernanceCampus[]>([]);
  const [holds, setHolds] = useState<LegalHoldItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (authToken: string, signal?: AbortSignal) => {
    try {
      const [reps, apps, camps, lhs, logs] = await Promise.all([
        fetchMessageReports(authToken, signal),
        fetchClaimAppeals(authToken, signal),
        fetchGovernanceCampuses(authToken, signal),
        fetchLegalHolds(authToken, signal),
        fetchAuditLogs(authToken, signal),
      ]);
      setReports(reps);
      setAppeals(apps.items);
      setCampuses(camps);
      setHolds(lhs);
      setAuditLogs(logs);
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load governance data.");
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadAll(token, controller.signal);
    return () => controller.abort();
  }, [loadAll, token]);

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Campus Moderation, Legal Holds &amp; Audit</h1>
          <StatusBadge label="Super Admin / Campus Admin" tone="indigo" />
        </div>
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        {!token ? (
          <p className="text-sm text-slate-500">Sign in on the Institutional Eligibility Review page first.</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="mb-2 text-sm font-bold text-slate-800">
                Independent Claim Appeals ({appeals.length})
              </h2>
              {appeals.length === 0 ? (
                <p className="text-xs text-slate-500">No claim appeals in scope.</p>
              ) : (
                <div className="space-y-2">
                  {appeals.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-slate-600">{a.id}</span>
                        <StatusBadge label={a.status} tone="amber" />
                      </div>
                      <p className="text-xs text-slate-700">{a.reason}</p>
                      {a.status === "pending" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void decideClaimAppeal(token, a.id, "overturned", "Independent review overturned.").then(
                                () => loadAll(token)
                              )
                            }
                            className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Overturn
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void decideClaimAppeal(token, a.id, "upheld", "Original decision upheld.").then(() =>
                                loadAll(token)
                              )
                            }
                            className="rounded-lg bg-slate-700 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Uphold
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {campuses.length > 0 && (
              <div>
                <h2 className="mb-2 text-sm font-bold text-slate-800">
                  Super Admin Campus Management ({campuses.length})
                </h2>
                <div className="space-y-2">
                  {campuses.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                      <span className="text-xs font-medium text-slate-800">
                        {c.code} — {c.name} ({c.city})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void toggleCampusActive(token, c.id, !c.is_active).then(() => loadAll(token))
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                      >
                        {c.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h2 className="mb-2 text-sm font-bold text-slate-800">Legal Holds ({holds.length})</h2>
              {holds.length === 0 ? (
                <p className="text-xs text-slate-500">No legal holds in campus scope.</p>
              ) : (
                <div className="space-y-2">
                  {holds.map((lh) => (
                    <div key={lh.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{lh.authority}</p>
                        <p className="text-xs text-slate-600">{lh.reason}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={lh.status} tone={lh.status === "active" ? "amber" : "emerald"} />
                        {lh.status === "active" && (
                          <button
                            type="button"
                            onClick={() =>
                              void releaseLegalHold(token, lh.id, "Released via Admin console").then(() =>
                                loadAll(token)
                              )
                            }
                            className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Release
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="mb-2 text-sm font-bold text-slate-800">
                Reported Messages ({reports.length})
              </h2>
              {reports.length === 0 ? (
                <p className="text-xs text-slate-500">No reported messages in your campus scope.</p>
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-slate-600">{r.id}</span>
                        <StatusBadge label={r.moderation_status} tone="amber" />
                      </div>
                      <p className="text-xs text-slate-700">
                        <span className="font-semibold">Reason:</span> {r.reason}
                      </p>
                      <p className="rounded bg-slate-50 p-2 text-xs text-slate-700">{r.message_body}</p>
                      {r.moderation_status === "pending" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void decideMessageReport(token, r.id, "action_taken").then(() => loadAll(token))
                            }
                            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Take Action
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void decideMessageReport(token, r.id, "dismissed").then(() => loadAll(token))
                            }
                            className="rounded-lg bg-slate-600 px-3 py-1 text-xs font-semibold text-white"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="mb-2 text-sm font-bold text-slate-800">
                Recent Audit Logs ({auditLogs.length})
              </h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No audit events yet.</p>
              ) : (
                <div className="space-y-1 text-xs text-slate-700">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="flex justify-between rounded border border-slate-100 px-3 py-1.5">
                      <span className="font-mono font-semibold">{log.action}</span>
                      <span className="text-slate-500">{log.entity_type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
