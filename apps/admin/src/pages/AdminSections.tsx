import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Button,
  Card,
  DataTable,
  Input,
  PageHero,
  Select,
  StatusBadge,
} from "../components/ui/AdminPrimitives";
import { useAdminAuth } from "../auth/AdminAuthContext";
import { useLocale } from "../i18n/LocaleContext";
import {
  acknowledgeCustodyReceipt,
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

export function VerificationQueuePage() {
  const { token } = useAdminAuth();
  const { t } = useLocale();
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
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadQueue(token, controller.signal);
    return () => controller.abort();
  }, [loadQueue, token]);

  const handleDecide = async (id: string, decision: "approve" | "reject") => {
    if (!token) return;
    const reason =
      (reasonById[id] ?? "").trim() ||
      (decision === "approve" ? "Verified against UNILAK records." : "Insufficient documentation.");
    try {
      await decideVerificationApplication(token, id, decision, reason);
      await loadQueue(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badge="Manual Admin Review"
        title={t("admin.verificationTitle")}
        subtitle={t("admin.verificationSubtitle")}
      />

      <Card className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">{t("state.loading")}</p>
        ) : apps.length === 0 ? (
          <DataTable
            headers={["Application ID", "Submitted Data", "Status", "Submitted", "Decision"]}
            emptyMessage={t("state.empty")}
          />
        ) : (
          <div className="space-y-3">
            {apps.map((app) => (
              <div key={app.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-600">{app.id}</span>
                  <StatusBadge
                    label={app.status}
                    tone={app.status === "approved" ? "emerald" : app.status === "rejected" ? "amber" : "indigo"}
                  />
                </div>
                <pre className="overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  {JSON.stringify(app.submitted_data, null, 2)}
                </pre>
                {app.status === "pending_review" && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="min-w-[200px] flex-1">
                      <Input
                        type="text"
                        placeholder="Decision reason"
                        value={reasonById[app.id] ?? ""}
                        onChange={(e) => setReasonById((prev) => ({ ...prev, [app.id]: e.target.value }))}
                      />
                    </div>
                    <Button variant="emerald" onClick={() => void handleDecide(app.id, "approve")}>
                      {t("admin.approve")}
                    </Button>
                    <Button variant="danger" onClick={() => void handleDecide(app.id, "reject")}>
                      {t("admin.reject")}
                    </Button>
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
  const { token } = useAdminAuth();
  const { t } = useLocale();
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
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  }, [t]);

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
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badge="Admin Final Authority"
        badgeTone="amber"
        title={t("admin.claimsTitle")}
        subtitle={t("admin.claimsSubtitle")}
      />

      <Card className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
        {claims.length === 0 ? (
          <DataTable
            headers={["Claim ID", "Report ID", "Evidence Count", "Status", "Action"]}
            emptyMessage={t("state.empty")}
          />
        ) : (
          <div className="space-y-3">
            {claims.map((c) => (
              <div key={c.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-slate-600">Claim {c.id}</span>
                  <StatusBadge label={c.status} tone={c.status === "approved" ? "emerald" : "indigo"} />
                </div>
                <ul className="space-y-1 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  {c.evidence.map((e) => (
                    <li key={e.id}>
                      <span className="font-semibold">{e.evidence_type}:</span> {e.description}
                    </li>
                  ))}
                </ul>
                {(c.status === "submitted" || c.status === "under_review") && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <div className="min-w-[200px] flex-1">
                      <Input
                        type="text"
                        placeholder="Decision rationale (required for audit)"
                        value={reasonByClaimId[c.id] ?? ""}
                        onChange={(e) => setReasonByClaimId((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      />
                    </div>
                    <Button variant="emerald" onClick={() => void handleDecision(c.id, "approved")}>
                      {t("admin.approve")}
                    </Button>
                    <Button variant="amber" onClick={() => void handleDecision(c.id, "inconclusive_held")}>
                      {t("admin.holdInconclusive")}
                    </Button>
                    <Button variant="danger" onClick={() => void handleDecision(c.id, "rejected")}>
                      {t("admin.reject")}
                    </Button>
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
  const { token } = useAdminAuth();
  const { t } = useLocale();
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
        setError(err instanceof Error ? err.message : t("state.error"));
      }
    },
    [t]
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
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  };

  return (
    <div className="space-y-6">
      <PageHero
        badge="Custody & Handover Oversight"
        badgeTone="emerald"
        title={t("admin.custodyTitle")}
        subtitle={t("admin.custodySubtitle")}
      />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Custody Intake &amp; Inventory ({records.length})</h2>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            {t("admin.overdueOnly")}
          </label>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleIntake} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
          <Input
            type="text"
            placeholder="Found Report UUID"
            value={reportId}
            onChange={(e) => setReportId(e.target.value)}
            required
          />
          <Input
            type="text"
            placeholder="Exchange Point UUID"
            value={exchangePointId}
            onChange={(e) => setExchangePointId(e.target.value)}
            required
          />
          <Input
            type="text"
            placeholder="Storage Location (e.g. Shelf B2)"
            value={storageLocation}
            onChange={(e) => setStorageLocation(e.target.value)}
            required
          />
          <div className="flex gap-2">
            <Input
              type="text"
              placeholder="Intake Condition"
              value={intakeCondition}
              onChange={(e) => setIntakeCondition(e.target.value)}
              required
            />
            <Button type="submit" className="shrink-0">
              Intake
            </Button>
          </div>
        </form>

        <DataTable
          headers={["Item Ref", "Storage", "Receiver Ack", "Status", "Action"]}
          rows={records.map((rec) => [
            <span key="ref" className="font-mono font-semibold text-slate-900">{rec.item_reference_code}</span>,
            rec.storage_location,
            `${rec.receiver_acknowledgement_status} (${rec.receiver_acknowledgement_method})`,
            <div key="status" className="flex flex-wrap gap-1.5">
              {rec.is_overdue && <StatusBadge label="Overdue" tone="amber" />}
              <StatusBadge label={rec.custody_status} tone="indigo" />
            </div>,
            rec.receiver_acknowledgement_status === "pending_acknowledgement" && token ? (
              <Button
                key="ack"
                onClick={() =>
                  void acknowledgeCustodyReceipt(token, rec.id).then(() => loadCustody(token, overdueOnly))
                }
              >
                Acknowledge Receipt
              </Button>
            ) : (
              <span key="done" className="text-slate-400">—</span>
            ),
          ])}
          emptyMessage={t("state.empty")}
        />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Handover Oversight ({handovers.length})</h2>
        <DataTable
          headers={["Handover ID", "Pathway", "Receipt", "Status", "Actions"]}
          rows={handovers.map((ho) => [
            <span key="id" className="font-mono font-semibold text-slate-800">{ho.id}</span>,
            ho.pathway,
            ho.receipt_number ?? "—",
            <StatusBadge key="st" label={ho.status} tone={ho.status === "completed" ? "emerald" : "amber"} />,
            <div key="acts" className="flex flex-wrap gap-2">
              {token && ho.pathway === "custodian_handover" && ho.status !== "completed" && ho.status !== "cancelled" && (
                <Button
                  variant="emerald"
                  onClick={() =>
                    void confirmAdminHandoverRelease(token, ho.id).then(() => loadCustody(token, overdueOnly))
                  }
                >
                  Confirm Release
                </Button>
              )}
              {token && ho.status !== "completed" && ho.status !== "cancelled" && (
                <Button
                  variant="danger"
                  onClick={() =>
                    void cancelAdminHandover(token, ho.id, "Cancelled via Admin custody console").then(() =>
                      loadCustody(token, overdueOnly)
                    )
                  }
                >
                  {t("action.cancel")}
                </Button>
              )}
            </div>,
          ])}
          emptyMessage={t("state.empty")}
        />
      </Card>
    </div>
  );
}

type PolicyTab = "appeals" | "custodians" | "users" | "legal" | "campuses";

export function CampusPolicyPage() {
  const { token, role } = useAdminAuth();
  const { t } = useLocale();
  const [activeTab, setActiveTab] = useState<PolicyTab>("appeals");

  const [reports, setReports] = useState<AdminMessageReport[]>([]);
  const [appeals, setAppeals] = useState<ClaimAppealItem[]>([]);
  const [campuses, setCampuses] = useState<GovernanceCampus[]>([]);
  const [adminAssigns, setAdminAssigns] = useState<AdminAssignmentItem[]>([]);
  const [custodians, setCustodians] = useState<CustodianAssignmentItem[]>([]);
  const [tempAuths, setTempAuths] = useState<TempCustodyAuthItem[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [userSearch, setUserSearch] = useState("");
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
      const isSuperAdmin = role === "super_admin";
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
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  }, [role, t]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadAll(token, controller.signal);
    return () => controller.abort();
  }, [loadAll, token]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        u.account_status.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }, [userSearch, users]);

  const tabs: { id: PolicyTab; label: string }[] = [
    { id: "appeals", label: `Appeals & Moderation (${appeals.length + reports.length})` },
    { id: "custodians", label: `Custodians & Auth (${custodians.length + tempAuths.length})` },
    { id: "users", label: `Users & Discipline (${users.length})` },
    { id: "legal", label: `Legal Holds & Audit (${holds.length})` },
    ...(role === "super_admin" || campuses.length > 0
      ? [{ id: "campuses" as const, label: `Campuses & Admins (${campuses.length})` }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHero
        badge={role === "super_admin" ? t("admin.superAdminScope") : t("admin.campusScoped")}
        title={t("admin.policiesTitle")}
        subtitle={t("admin.policiesSubtitle")}
      />

      {error && (
        <Card className="border-rose-200 bg-rose-50 py-3">
          <p className="text-xs font-medium text-rose-700">{error}</p>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? "bg-navy-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {token && activeTab === "appeals" && (
        <div className="space-y-6">
          <Card className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Independent Claim Appeals ({appeals.length})
            </h2>
            {appeals.length === 0 ? (
              <p className="text-xs text-slate-500">{t("state.empty")}</p>
            ) : (
              <div className="space-y-2.5">
                {appeals.map((a) => (
                  <div key={a.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-600">{a.id}</span>
                      <StatusBadge label={a.status} tone="amber" />
                    </div>
                    <p className="text-xs text-slate-700">{a.reason}</p>
                    {a.status === "pending" && (
                      <div className="flex gap-2">
                        <Button
                          variant="emerald"
                          onClick={() =>
                            void decideClaimAppeal(token, a.id, "overturned", "Independent review overturned.").then(() =>
                              loadAll(token)
                            )
                          }
                        >
                          Overturn
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void decideClaimAppeal(token, a.id, "upheld", "Original decision upheld.").then(() =>
                              loadAll(token)
                            )
                          }
                        >
                          Uphold
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">Reported Messages ({reports.length})</h2>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-500">{t("state.empty")}</p>
            ) : (
              <div className="space-y-3">
                {reports.map((r) => (
                  <div key={r.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-slate-600">{r.id}</span>
                      <StatusBadge label={r.moderation_status} tone="amber" />
                    </div>
                    <p className="text-xs text-slate-700">
                      <span className="font-semibold">Reason:</span> {r.reason}
                    </p>
                    <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">{r.message_body}</p>
                    {r.moderation_status === "pending" && (
                      <div className="flex gap-2">
                        <Button
                          variant="danger"
                          onClick={() =>
                            void decideMessageReport(token, r.id, "action_taken").then(() => loadAll(token))
                          }
                        >
                          Take Action
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            void decideMessageReport(token, r.id, "dismissed").then(() => loadAll(token))
                          }
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {token && activeTab === "custodians" && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-slate-900">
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
            <Input
              type="text"
              placeholder="Staff/Custodian User UUID"
              value={custUserId}
              onChange={(e) => setCustUserId(e.target.value)}
              required
            />
            <Input
              type="text"
              placeholder="Campus UUID"
              value={custCampusId}
              onChange={(e) => setCustCampusId(e.target.value)}
              required
            />
            <Button type="submit">Grant Permanent Custodian</Button>
          </form>

          <DataTable
            headers={["Type", "User / Staff UUID", "Details", "Status", "Action"]}
            rows={[
              ...custodians.map((c) => [
                "Permanent Custodian",
                <span key="u" className="font-mono">{c.user_id}</span>,
                c.campus_id,
                <StatusBadge key="s" label={c.status} tone={c.status === "active" ? "emerald" : "slate"} />,
                c.status === "active" ? (
                  <Button
                    key="r"
                    variant="danger"
                    onClick={() =>
                      void revokeCustodianAssignment(token, c.id, "Revoked via Admin console").then(() =>
                        loadAll(token)
                      )
                    }
                  >
                    Revoke
                  </Button>
                ) : (
                  "—"
                ),
              ]),
              ...tempAuths.map((ta) => [
                "Temporary Auth",
                <span key="u" className="font-mono">{ta.staff_user_id}</span>,
                ta.grant_reason,
                <StatusBadge key="s" label={ta.status} tone={ta.status === "active" ? "indigo" : "slate"} />,
                ta.status === "active" ? (
                  <Button
                    key="r"
                    variant="danger"
                    onClick={() =>
                      void revokeTempCustodyAuth(token, ta.id, "Revoked via Admin console").then(() =>
                        loadAll(token)
                      )
                    }
                  >
                    Revoke
                  </Button>
                ) : (
                  "—"
                ),
              ]),
            ]}
            emptyMessage={t("state.empty")}
          />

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
            className="grid gap-2 border-t border-slate-100 pt-4 md:grid-cols-5"
          >
            <Input
              type="text"
              placeholder="Staff User UUID"
              value={tempStaffId}
              onChange={(e) => setTempStaffId(e.target.value)}
              required
            />
            <Input
              type="text"
              placeholder="Campus UUID"
              value={tempCampusId}
              onChange={(e) => setTempCampusId(e.target.value)}
              required
            />
            <Input
              type="number"
              min={1}
              max={720}
              placeholder="Hours"
              value={tempHours}
              onChange={(e) => setTempHours(e.target.value)}
              required
            />
            <Input
              type="text"
              placeholder="Authorization Reason"
              value={tempReason}
              onChange={(e) => setTempReason(e.target.value)}
              required
            />
            <Button type="submit">Grant Temp Auth</Button>
          </form>
        </Card>
      )}

      {token && activeTab === "users" && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">
                User Directory &amp; Lifecycle ({filteredUsers.length})
              </h2>
              <div className="w-full sm:w-64">
                <Input
                  type="search"
                  placeholder="Search users..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
            </div>
            <DataTable
              headers={["User", "Role", "User ID", "Status", "Action"]}
              rows={filteredUsers.slice(0, 15).map((u) => [
                <span key="name" className="font-semibold text-slate-900">{u.full_name}</span>,
                u.role,
                <span key="id" className="font-mono text-[11px]">{u.id}</span>,
                <StatusBadge
                  key="st"
                  label={u.account_status}
                  tone={u.account_status === "active" ? "emerald" : "amber"}
                />,
                (u.account_status === "suspended" || u.account_status === "terminated") && u.primary_campus_id ? (
                  <Button
                    key="rein"
                    variant="emerald"
                    onClick={() =>
                      void reinstateAdminUser(token, u.id, {
                        campus_id: u.primary_campus_id!,
                        reason: "Reinstated via Admin console",
                      }).then(() => loadAll(token))
                    }
                  >
                    Reinstate
                  </Button>
                ) : (
                  "—"
                ),
              ])}
              emptyMessage={t("state.empty")}
            />
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Disciplinary Actions ({discActions.length}) &amp; Appeals ({discAppeals.length})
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
              <Input
                type="text"
                placeholder="User UUID"
                value={discUserId}
                onChange={(e) => setDiscUserId(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="Campus UUID"
                value={discCampusId}
                onChange={(e) => setDiscCampusId(e.target.value)}
                required
              />
              <Select
                value={discType}
                onChange={(e) =>
                  setDiscType(e.target.value as "warning" | "temporary_restriction" | "suspension" | "termination")
                }
              >
                <option value="warning">Warning</option>
                <option value="temporary_restriction">Temporary Restriction</option>
                <option value="suspension">Suspension</option>
                <option value="termination">Termination</option>
              </Select>
              <Input
                type="text"
                placeholder="Reason"
                value={discReason}
                onChange={(e) => setDiscReason(e.target.value)}
                required
              />
              <Button type="submit" variant="danger">
                Issue Action
              </Button>
            </form>

            {discAppeals.map((da) => (
              <div key={da.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono">{da.id}</span>
                  <StatusBadge label={da.decision} tone={da.decision === "pending" ? "amber" : "indigo"} />
                </div>
                <p>{da.reason}</p>
                {da.decision === "pending" && (
                  <div className="flex gap-2">
                    <Button
                      variant="emerald"
                      onClick={() =>
                        void decideDisciplinaryAppeal(token, da.id, "overturned", "Appeal overturned").then(() =>
                          loadAll(token)
                        )
                      }
                    >
                      Overturn
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void decideDisciplinaryAppeal(token, da.id, "upheld", "Appeal upheld").then(() =>
                          loadAll(token)
                        )
                      }
                    >
                      Uphold
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </Card>
        </div>
      )}

      {token && activeTab === "legal" && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Legal Holds ({holds.length})</h2>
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
              <Input
                type="text"
                placeholder="Campus UUID"
                value={lhCampusId}
                onChange={(e) => setLhCampusId(e.target.value)}
                required
              />
              <Select
                value={lhEntityType}
                onChange={(e) => setLhEntityType(e.target.value as typeof lhEntityType)}
              >
                <option value="user">User</option>
                <option value="report">Report</option>
                <option value="claim">Claim</option>
                <option value="custody_record">Custody</option>
                <option value="handover">Handover</option>
              </Select>
              <Input
                type="text"
                placeholder="Target Entity UUID"
                value={lhEntityId}
                onChange={(e) => setLhEntityId(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="Authority"
                value={lhAuthority}
                onChange={(e) => setLhAuthority(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="Reason"
                value={lhReason}
                onChange={(e) => setLhReason(e.target.value)}
                required
              />
              <Button type="submit" variant="amber">
                Place Legal Hold
              </Button>
            </form>

            <DataTable
              headers={["Authority", "Reason", "Status", "Action"]}
              rows={holds.map((lh) => [
                <span key="a" className="font-semibold text-slate-900">{lh.authority}</span>,
                lh.reason,
                <StatusBadge key="s" label={lh.status} tone={lh.status === "active" ? "amber" : "emerald"} />,
                lh.status === "active" ? (
                  <Button
                    key="rel"
                    variant="secondary"
                    onClick={() =>
                      void releaseLegalHold(token, lh.id, "Released via Admin console").then(() => loadAll(token))
                    }
                  >
                    Release
                  </Button>
                ) : (
                  "—"
                ),
              ])}
              emptyMessage={t("state.empty")}
            />
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">Recent Audit Logs ({auditLogs.length})</h2>
            <DataTable
              headers={["Action", "Entity Type", "Timestamp"]}
              rows={auditLogs.map((log) => [
                <span key="act" className="font-mono font-semibold text-slate-900">{log.action}</span>,
                log.entity_type,
                log.created_at ? new Date(log.created_at).toLocaleString() : "—",
              ])}
              emptyMessage={t("state.empty")}
            />
          </Card>
        </div>
      )}

      {token && activeTab === "campuses" && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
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
              <Input
                type="text"
                placeholder="Code (e.g. RW)"
                value={newCampusCode}
                onChange={(e) => setNewCampusCode(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="Campus Name"
                value={newCampusName}
                onChange={(e) => setNewCampusName(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="City"
                value={newCampusCity}
                onChange={(e) => setNewCampusCity(e.target.value)}
                required
              />
              <Button type="submit">Create Campus</Button>
            </form>

            <DataTable
              headers={["Code", "Campus Name", "City", "Campus UUID", "Action"]}
              rows={campuses.map((c) => [
                <span key="c" className="font-semibold text-slate-900">{c.code}</span>,
                c.name,
                c.city,
                <span key="id" className="font-mono text-[11px]">{c.id}</span>,
                <Button
                  key="t"
                  variant="secondary"
                  onClick={() => void toggleCampusActive(token, c.id, !c.is_active).then(() => loadAll(token))}
                >
                  {c.is_active ? "Deactivate" : "Activate"}
                </Button>,
              ])}
              emptyMessage={t("state.empty")}
            />
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">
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
              <Input
                type="text"
                placeholder="Admin User UUID"
                value={assignAdminUserId}
                onChange={(e) => setAssignAdminUserId(e.target.value)}
                required
              />
              <Input
                type="text"
                placeholder="Campus UUID"
                value={assignCampusId}
                onChange={(e) => setAssignCampusId(e.target.value)}
                required
              />
              <Button type="submit">Assign Campus Admin</Button>
            </form>

            <DataTable
              headers={["Admin User UUID", "Campus UUID", "Status", "Action"]}
              rows={adminAssigns.map((a) => [
                <span key="u" className="font-mono text-[11px]">{a.admin_user_id}</span>,
                <span key="c" className="font-mono text-[11px]">{a.campus_id}</span>,
                <StatusBadge key="s" label={a.status} tone={a.status === "active" ? "emerald" : "slate"} />,
                a.status === "active" ? (
                  <Button
                    key="rev"
                    variant="danger"
                    onClick={() => void revokeAdminAssignment(token, a.id).then(() => loadAll(token))}
                  >
                    Revoke
                  </Button>
                ) : (
                  "—"
                ),
              ])}
              emptyMessage={t("state.empty")}
            />
          </Card>
        </div>
      )}
    </div>
  );
}
