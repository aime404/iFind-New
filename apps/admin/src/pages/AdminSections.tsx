import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";
import {
  acknowledgeCustodyReceipt,
  adminLogin,
  cancelAdminHandover,
  confirmAdminHandoverRelease,
  createCampus,
  decideAdminClaim,
  decideClaimAppeal,
  decideDisciplinaryAppeal,
  decideMessageReport,
  decideVerificationApplication,
  fetchAdminAssignments,
  fetchAdminClaims,
  fetchAdminHandovers,
  fetchAdminUsers,
  fetchAuditLogs,
  fetchClaimAppeals,
  fetchCustodianAssignments,
  fetchCustodyInventory,
  fetchDisciplinaryActions,
  fetchDisciplinaryAppeals,
  fetchGovernanceCampuses,
  fetchLegalHolds,
  fetchMessageReports,
  fetchTempCustodyAuths,
  fetchVerificationQueue,
  grantAdminAssignment,
  grantCustodianAssignment,
  grantTempCustodyAuth,
  issueDisciplinaryAction,
  placeLegalHold,
  registerCustodyIntake,
  reinstateAdminUser,
  releaseLegalHold,
  revokeAdminAssignment,
  revokeCustodianAssignment,
  revokeTempCustodyAuth,
  toggleCampusActive,
  type AdminAssignmentItem,
  type AdminClaim,
  type AdminHandoverItem,
  type AdminMessageReport,
  type AdminUserSummary,
  type AuditLogItem,
  type ClaimAppealItem,
  type CustodianAssignmentItem,
  type CustodyRecordItem,
  type DisciplinaryActionItem,
  type DisciplinaryAppealItem,
  type GovernanceCampus,
  type LegalHoldItem,
  type TempCustodyAuthItem,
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
      window.localStorage.setItem("ifind_admin_role", res.user.role);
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
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
              Manual Admin Review
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
              Institutional Eligibility Review
            </h1>
            <p className="mt-1 text-sm text-blue-100/90">
              Separate from item ownership verification. Unlimited reapplications receive fresh review.
            </p>
          </div>
          {token && (
            <button
              type="button"
              onClick={() => {
                window.localStorage.removeItem(ADMIN_TOKEN_KEY);
                setToken(null);
                setApps([]);
              }}
              className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Sign Out
            </button>
          )}
        </div>
      </section>
      <Card className="space-y-4">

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
    </div>
  );
}

export function ClaimsReviewPage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [reasonByClaimId, setReasonByClaimId] = useState<Record<string, string>>({});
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
    const reason = (reasonByClaimId[claimId] ?? "").trim() || `Admin decision: ${decision}`;
    try {
      await decideAdminClaim(token, claimId, decision, reason);
      await loadClaims(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to decide claim.");
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <span className="inline-flex items-center rounded-full border border-amber-300/40 bg-amber-500/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-100">
          Admin Final Authority
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
          Claims, Ownership Decisions &amp; Appeals
        </h1>
        <p className="mt-1 text-sm text-blue-100/90">
          Compare competing claims, verify private evidence, and enforce independent appeal review.
        </p>
      </section>
      <Card className="space-y-4">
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
              {(c.status === "submitted" || c.status === "under_review") && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Decision rationale (required for audit)"
                    value={reasonByClaimId[c.id] ?? ""}
                    onChange={(e) => setReasonByClaimId((prev) => ({ ...prev, [c.id]: e.target.value }))}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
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
    </div>
  );
}

export function CustodyConsolePage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [records, setRecords] = useState<CustodyRecordItem[]>([]);
  const [handovers, setHandovers] = useState<AdminHandoverItem[]>([]);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [reportId, setReportId] = useState("");
  const [exchangePointId, setExchangePointId] = useState("");
  const [storageLocation, setStorageLocation] = useState("");
  const [intakeCondition, setIntakeCondition] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadCustody = useCallback(
    async (authToken: string, onlyOverdue: boolean, signal?: AbortSignal) => {
      try {
        const [res, ho] = await Promise.all([
          fetchCustodyInventory(authToken, onlyOverdue, signal),
          fetchAdminHandovers(authToken, signal),
        ]);
        setRecords(res);
        setHandovers(ho);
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

  const handleIntake = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      await registerCustodyIntake(token, {
        report_id: reportId.trim(),
        exchange_point_id: exchangePointId.trim(),
        storage_location: storageLocation.trim(),
        intake_condition: intakeCondition.trim(),
      });
      setReportId("");
      setExchangePointId("");
      setStorageLocation("");
      setIntakeCondition("");
      await loadCustody(token, overdueOnly);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Intake registration failed.");
    }
  };

  return (
    <div className="space-y-6">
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
            <StatusBadge label="Custody &amp; Handover Oversight" tone="slate" />
          </div>
        </div>
        <p className="text-sm text-slate-600">
          Tracks intake registrar, validated physical receiver acknowledgement, custody inventory,
          independent handovers, and retention review.
        </p>
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        {!token ? (
          <p className="text-sm text-slate-500">Sign in on the Dashboard or Verification page first.</p>
        ) : (
          <>
            <form onSubmit={handleIntake} className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Found Report UUID"
                value={reportId}
                onChange={(e) => setReportId(e.target.value)}
                required
                className="min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Exchange Point UUID"
                value={exchangePointId}
                onChange={(e) => setExchangePointId(e.target.value)}
                required
                className="min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                placeholder="Storage Location (e.g. Shelf B2)"
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                required
                className="min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
              <div className="flex min-w-0 gap-2">
                <input
                  type="text"
                  placeholder="Intake Condition"
                  value={intakeCondition}
                  onChange={(e) => setIntakeCondition(e.target.value)}
                  required
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" className="shrink-0 rounded-lg bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Intake
                </button>
              </div>
            </form>

            {records.length === 0 ? (
              <DataTable
                headers={["Item Ref", "Storage", "Receiver Ack", "Custody Status"]}
                emptyMessage="No custody records matching current filter."
              />
            ) : (
              <div className="space-y-3">
                {records.map((rec) => (
                  <div key={rec.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-1.5">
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
                    {rec.receiver_acknowledgement_status === "pending_acknowledgement" && (
                      <button
                        type="button"
                        onClick={() =>
                          void acknowledgeCustodyReceipt(token, rec.id).then(() =>
                            loadCustody(token, overdueOnly)
                          )
                        }
                        className="rounded bg-electric-600 px-2.5 py-1 text-xs font-semibold text-white"
                      >
                        Acknowledge Physical Receipt
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2">
              <h2 className="mb-2 text-sm font-bold text-slate-800">
                Handover Oversight ({handovers.length})
              </h2>
              {handovers.length === 0 ? (
                <p className="text-xs text-slate-500">No handovers in your campus scope.</p>
              ) : (
                <div className="space-y-2">
                  {handovers.map((ho) => (
                    <div key={ho.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-800">{ho.id}</span>
                        <span className="ml-2 text-slate-600">Pathway: {ho.pathway}</span>
                        {ho.receipt_number && <span className="ml-2 text-emerald-700">Receipt: {ho.receipt_number}</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={ho.status} tone={ho.status === "completed" ? "emerald" : "amber"} />
                        {ho.pathway === "custodian_handover" && ho.status !== "completed" && ho.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() =>
                              void confirmAdminHandoverRelease(token, ho.id).then(() =>
                                loadCustody(token, overdueOnly)
                              )
                            }
                            className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                          >
                            Confirm Release
                          </button>
                        )}
                        {ho.status !== "completed" && ho.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() =>
                              void cancelAdminHandover(token, ho.id, "Cancelled via Admin custody console").then(
                                () => loadCustody(token, overdueOnly)
                              )
                            }
                            className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

export function CampusPolicyPage() {
  const [token] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [reports, setReports] = useState<AdminMessageReport[]>([]);
  const [appeals, setAppeals] = useState<ClaimAppealItem[]>([]);
  const [campuses, setCampuses] = useState<GovernanceCampus[]>([]);
  const [adminAssigns, setAdminAssigns] = useState<AdminAssignmentItem[]>([]);
  const [custodians, setCustodians] = useState<CustodianAssignmentItem[]>([]);
  const [tempAuths, setTempAuths] = useState<TempCustodyAuthItem[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [discActions, setDiscActions] = useState<DisciplinaryActionItem[]>([]);
  const [discAppeals, setDiscAppeals] = useState<DisciplinaryAppealItem[]>([]);
  const [holds, setHolds] = useState<LegalHoldItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [newCampusCode, setNewCampusCode] = useState("");
  const [newCampusName, setNewCampusName] = useState("");
  const [newCampusCity, setNewCampusCity] = useState("");
  const [assignAdminUserId, setAssignAdminUserId] = useState("");
  const [assignCampusId, setAssignCampusId] = useState("");
  const [custUserId, setCustUserId] = useState("");
  const [custCampusId, setCustCampusId] = useState("");
  const [discUserId, setDiscUserId] = useState("");
  const [discCampusId, setDiscCampusId] = useState("");
  const [discType, setDiscType] = useState<"warning" | "temporary_restriction" | "suspension" | "termination">("warning");
  const [discReason, setDiscReason] = useState("");
  const [tempStaffId, setTempStaffId] = useState("");
  const [tempCampusId, setTempCampusId] = useState("");
  const [tempHours, setTempHours] = useState("24");
  const [tempReason, setTempReason] = useState("");
  const [lhCampusId, setLhCampusId] = useState("");
  const [lhEntityType, setLhEntityType] = useState<"user" | "report" | "claim" | "custody_record" | "handover" | "conversation" | "message">("user");
  const [lhEntityId, setLhEntityId] = useState("");
  const [lhAuthority, setLhAuthority] = useState("");
  const [lhReason, setLhReason] = useState("");

  const loadAll = useCallback(async (authToken: string, signal?: AbortSignal) => {
    try {
      const isSuperAdmin = window.localStorage.getItem("ifind_admin_role") === "super_admin";
      const [reps, apps, camps, aas, custs, tas, us, das, dapps, lhs, logs] = await Promise.all([
        fetchMessageReports(authToken, signal),
        fetchClaimAppeals(authToken, signal),
        isSuperAdmin ? fetchGovernanceCampuses(authToken, signal) : Promise.resolve([]),
        isSuperAdmin ? fetchAdminAssignments(authToken, signal) : Promise.resolve([]),
        fetchCustodianAssignments(authToken, signal),
        fetchTempCustodyAuths(authToken, signal),
        fetchAdminUsers(authToken, signal),
        fetchDisciplinaryActions(authToken, signal),
        fetchDisciplinaryAppeals(authToken, signal),
        fetchLegalHolds(authToken, signal),
        fetchAuditLogs(authToken, signal),
      ]);
      setReports(reps);
      setAppeals(apps.items);
      setCampuses(camps);
      setAdminAssigns(aas);
      setCustodians(custs);
      setTempAuths(tas);
      setUsers(us);
      setDiscActions(das);
      setDiscAppeals(dapps);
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
          <h1 className="text-xl font-bold">Governance, Discipline, Lifecycle &amp; Legal Holds</h1>
          <StatusBadge label="Super Admin / Campus Admin" tone="indigo" />
        </div>
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        {!token ? (
          <p className="text-sm text-slate-500">Sign in on the Dashboard or Verification page first.</p>
        ) : (
          <div className="space-y-6">
            {campuses.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-slate-800">
                  Super Admin — Campus Management ({campuses.length})
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void createCampus(token, {
                      code: newCampusCode,
                      name: newCampusName,
                      city: newCampusCity,
                    })
                      .then(() => {
                        setNewCampusCode("");
                        setNewCampusName("");
                        setNewCampusCity("");
                        return loadAll(token);
                      })
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                  }}
                  className="grid gap-2 md:grid-cols-4"
                >
                  <input
                    type="text"
                    placeholder="Code (e.g. RW)"
                    value={newCampusCode}
                    onChange={(e) => setNewCampusCode(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Campus Name"
                    value={newCampusName}
                    onChange={(e) => setNewCampusName(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="City"
                    value={newCampusCity}
                    onChange={(e) => setNewCampusCity(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button type="submit" className="rounded bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Create Campus
                  </button>
                </form>
                <div className="space-y-2">
                  {campuses.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                      <span className="text-xs font-medium text-slate-800">
                        {c.code} — {c.name} ({c.city}) • <span className="font-mono text-[11px]">{c.id}</span>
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

                <h2 className="pt-2 text-sm font-bold text-slate-800">
                  Super Admin — Admin Assignments ({adminAssigns.length})
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void grantAdminAssignment(token, {
                      admin_user_id: assignAdminUserId.trim(),
                      campus_id: assignCampusId.trim(),
                    })
                      .then(() => {
                        setAssignAdminUserId("");
                        setAssignCampusId("");
                        return loadAll(token);
                      })
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                  }}
                  className="grid gap-2 md:grid-cols-3"
                >
                  <input
                    type="text"
                    placeholder="Admin User UUID"
                    value={assignAdminUserId}
                    onChange={(e) => setAssignAdminUserId(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Campus UUID"
                    value={assignCampusId}
                    onChange={(e) => setAssignCampusId(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button type="submit" className="rounded bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Assign Campus Admin
                  </button>
                </form>
                <div className="space-y-2">
                  {adminAssigns.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs">
                      <span className="font-mono">{a.admin_user_id} → {a.campus_id} ({a.status})</span>
                      {a.status === "active" && (
                        <button
                          type="button"
                          onClick={() => void revokeAdminAssignment(token, a.id).then(() => loadAll(token))}
                          className="rounded bg-rose-600 px-2.5 py-1 font-semibold text-white"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800">
                Custodians ({custodians.length}) &amp; Temporary Authorizations ({tempAuths.length})
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void grantCustodianAssignment(token, {
                    user_id: custUserId.trim(),
                    campus_id: custCampusId.trim(),
                  })
                    .then(() => {
                      setCustUserId("");
                      setCustCampusId("");
                      return loadAll(token);
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                }}
                className="grid gap-2 md:grid-cols-3"
              >
                <input
                  type="text"
                  placeholder="Staff/Custodian User UUID"
                  value={custUserId}
                  onChange={(e) => setCustUserId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Campus UUID"
                  value={custCampusId}
                  onChange={(e) => setCustCampusId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" className="rounded bg-electric-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Grant Permanent Custodian
                </button>
              </form>
              <div className="space-y-1.5">
                {custodians.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded border border-slate-200 p-2.5 text-xs">
                    <span className="font-mono">{c.user_id} ({c.status})</span>
                    {c.status === "active" && (
                      <button
                        type="button"
                        onClick={() =>
                          void revokeCustodianAssignment(token, c.id, "Revoked via Admin console").then(() =>
                            loadAll(token)
                          )
                        }
                        className="rounded bg-rose-600 px-2 py-1 font-semibold text-white"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
                {tempAuths.map((ta) => (
                  <div key={ta.id} className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <span>
                      Temp Auth: <span className="font-mono">{ta.staff_user_id}</span> ({ta.status}) — {ta.grant_reason}
                    </span>
                    {ta.status === "active" && (
                      <button
                        type="button"
                        onClick={() =>
                          void revokeTempCustodyAuth(token, ta.id, "Revoked via Admin console").then(() =>
                            loadAll(token)
                          )
                        }
                        className="rounded bg-rose-600 px-2 py-1 font-semibold text-white"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const start = new Date();
                    const end = new Date(start.getTime() + Math.max(1, Number(tempHours) || 24) * 3600 * 1000);
                    void grantTempCustodyAuth(token, {
                      staff_user_id: tempStaffId.trim(),
                      campus_id: tempCampusId.trim(),
                      effective_start_at: start.toISOString(),
                      expires_at: end.toISOString(),
                      grant_reason: tempReason.trim(),
                    })
                      .then(() => {
                        setTempStaffId("");
                        setTempCampusId("");
                        setTempReason("");
                        return loadAll(token);
                      })
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                  }}
                  className="grid gap-2 md:grid-cols-5"
                >
                  <input
                    type="text"
                    placeholder="Staff User UUID"
                    value={tempStaffId}
                    onChange={(e) => setTempStaffId(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Campus UUID"
                    value={tempCampusId}
                    onChange={(e) => setTempCampusId(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    max={720}
                    placeholder="Hours"
                    value={tempHours}
                    onChange={(e) => setTempHours(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Authorization Reason"
                    value={tempReason}
                    onChange={(e) => setTempReason(e.target.value)}
                    required
                    className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button type="submit" className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">
                    Grant Temp Auth
                  </button>
                </form>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800">
                Disciplinary Actions ({discActions.length}), Appeals ({discAppeals.length}) &amp; Account Lifecycle ({users.length} users)
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void issueDisciplinaryAction(token, discUserId.trim(), {
                    campus_id: discCampusId.trim(),
                    action_type: discType,
                    reason: discReason.trim(),
                  })
                    .then(() => {
                      setDiscUserId("");
                      setDiscCampusId("");
                      setDiscReason("");
                      return loadAll(token);
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                }}
                className="grid gap-2 md:grid-cols-5"
              >
                <input
                  type="text"
                  placeholder="User UUID"
                  value={discUserId}
                  onChange={(e) => setDiscUserId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Campus UUID"
                  value={discCampusId}
                  onChange={(e) => setDiscCampusId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={discType}
                  onChange={(e) =>
                    setDiscType(e.target.value as "warning" | "temporary_restriction" | "suspension" | "termination")
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="warning">Warning</option>
                  <option value="temporary_restriction">Temporary Restriction</option>
                  <option value="suspension">Suspension</option>
                  <option value="termination">Termination</option>
                </select>
                <input
                  type="text"
                  placeholder="Reason"
                  value={discReason}
                  onChange={(e) => setDiscReason(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" className="rounded bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Issue Action
                </button>
              </form>
              {users.length > 0 && (
                <div className="space-y-1.5">
                  {users.slice(0, 8).map((u) => (
                    <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2.5 text-xs">
                      <span>
                        <span className="font-semibold">{u.full_name}</span> ({u.role}) •{" "}
                        <span className="font-mono text-[11px]">{u.id}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          label={u.account_status}
                          tone={u.account_status === "active" ? "emerald" : "amber"}
                        />
                        {(u.account_status === "suspended" || u.account_status === "terminated") && u.primary_campus_id && (
                          <button
                            type="button"
                            onClick={() =>
                              void reinstateAdminUser(token, u.id, {
                                campus_id: u.primary_campus_id!,
                                reason: "Reinstated via Admin console",
                              }).then(() => loadAll(token))
                            }
                            className="rounded bg-emerald-600 px-2 py-1 font-semibold text-white"
                          >
                            Reinstate
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {discAppeals.map((da) => (
                <div key={da.id} className="rounded border border-slate-200 bg-white p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono">{da.id}</span>
                    <StatusBadge label={da.decision} tone={da.decision === "pending" ? "amber" : "indigo"} />
                  </div>
                  <p>{da.reason}</p>
                  {da.decision === "pending" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void decideDisciplinaryAppeal(token, da.id, "overturned", "Appeal overturned").then(() =>
                            loadAll(token)
                          )
                        }
                        className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                      >
                        Overturn
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void decideDisciplinaryAppeal(token, da.id, "upheld", "Appeal upheld").then(() =>
                            loadAll(token)
                          )
                        }
                        className="rounded bg-slate-700 px-2.5 py-1 font-semibold text-white"
                      >
                        Uphold
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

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

            <div className="space-y-3">
              <h2 className="text-sm font-bold text-slate-800">Legal Holds ({holds.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void placeLegalHold(token, {
                    campus_id: lhCampusId.trim(),
                    entity_type: lhEntityType,
                    entity_id: lhEntityId.trim(),
                    authority: lhAuthority.trim(),
                    reason: lhReason.trim(),
                    scope_description: `${lhEntityType} ${lhEntityId.trim()} preserved under legal hold`,
                  })
                    .then(() => {
                      setLhCampusId("");
                      setLhEntityId("");
                      setLhAuthority("");
                      setLhReason("");
                      return loadAll(token);
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                }}
                className="grid gap-2 md:grid-cols-6"
              >
                <input
                  type="text"
                  placeholder="Campus UUID"
                  value={lhCampusId}
                  onChange={(e) => setLhCampusId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={lhEntityType}
                  onChange={(e) => setLhEntityType(e.target.value as typeof lhEntityType)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="user">User</option>
                  <option value="report">Report</option>
                  <option value="claim">Claim</option>
                  <option value="custody_record">Custody</option>
                  <option value="handover">Handover</option>
                </select>
                <input
                  type="text"
                  placeholder="Target Entity UUID"
                  value={lhEntityId}
                  onChange={(e) => setLhEntityId(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Authority"
                  value={lhAuthority}
                  onChange={(e) => setLhAuthority(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Reason"
                  value={lhReason}
                  onChange={(e) => setLhReason(e.target.value)}
                  required
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <button type="submit" className="rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Place Legal Hold
                </button>
              </form>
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
