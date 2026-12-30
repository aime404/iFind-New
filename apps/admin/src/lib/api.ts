import type { HealthResponse, ReadinessResponse } from "@ifind/shared";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";
const ROOT_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

export interface VerificationAppAdmin {
  id: string;
  user_id: string | null;
  campus_id: string;
  submitted_data: Record<string, unknown>;
  supporting_docs: string[];
  status: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
}

export interface AdminAuthResponse {
  access_token: string;
  refresh_token: string;
  user: { id: string; full_name: string; role: string; primary_campus_id: string | null };
}

export async function fetchAdminApiStatus(signal?: AbortSignal): Promise<{
  health: HealthResponse;
  readiness: ReadinessResponse;
}> {
  const [healthRes, readyRes] = await Promise.all([
    fetch(`${API_BASE_URL}/health`, { signal }),
    fetch(`${ROOT_BASE_URL}/ready`, { signal }),
  ]);

  if (!healthRes.ok) {
    throw new Error(`API health failed (${healthRes.status})`);
  }

  const health = (await healthRes.json()) as HealthResponse;
  const readiness = (await readyRes.json()) as ReadinessResponse;
  return { health, readiness };
}

export async function adminLogin(email: string, password: string): Promise<AdminAuthResponse> {
  const res = await fetch(`${API_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier_type: "email", identifier: email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Login failed (${res.status})`);
  return data as AdminAuthResponse;
}

export async function fetchVerificationQueue(
  accessToken: string,
  signal?: AbortSignal
): Promise<{ items: VerificationAppAdmin[]; total: number }> {
  const res = await fetch(`${API_BASE_URL}/admin/verification-applications`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as { items: VerificationAppAdmin[]; total: number };
}

export async function decideVerificationApplication(
  accessToken: string,
  applicationId: string,
  decision: "approve" | "reject",
  reason: string
): Promise<VerificationAppAdmin> {
  const res = await fetch(`${API_BASE_URL}/admin/verification-applications/${applicationId}/decide`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ decision, reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Decision failed (${res.status})`);
  return data as VerificationAppAdmin;
}

export interface AdminClaim {
  id: string;
  report_id: string;
  claimant_id: string | null;
  status: string;
  created_at: string;
  evidence: Array<{ id: string; evidence_type: string; description: string }>;
}

export async function fetchAdminClaims(
  accessToken: string,
  signal?: AbortSignal
): Promise<{ items: AdminClaim[]; total: number }> {
  const res = await fetch(`${API_BASE_URL}/admin/claims`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as { items: AdminClaim[]; total: number };
}

export async function decideAdminClaim(
  accessToken: string,
  claimId: string,
  decision: "approved" | "rejected" | "inconclusive_held",
  reason: string
): Promise<unknown> {
  const res = await fetch(`${API_BASE_URL}/claims/${claimId}/decide`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ decision, reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Decision failed (${res.status})`);
  return data;
}

export interface AdminMessageReport {
  id: string;
  message_id: string;
  conversation_id: string;
  campus_id: string;
  reported_by: string | null;
  message_body: string;
  reason: string;
  moderation_status: string;
  created_at: string;
}

export async function fetchMessageReports(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminMessageReport[]> {
  const res = await fetch(`${API_BASE_URL}/admin/message-reports`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminMessageReport[];
}

export async function decideMessageReport(
  accessToken: string,
  reportId: string,
  status: "dismissed" | "action_taken"
): Promise<AdminMessageReport> {
  const res = await fetch(`${API_BASE_URL}/admin/message-reports/${reportId}/decide`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ status }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminMessageReport;
}

export interface AdminDashboardMetrics {
  active_reports: number;
  open_claims: number;
  pending_verifications: number;
  custody_inventory: number;
  overdue_custody_items: number;
  pending_handovers: number;
  pending_claim_appeals: number;
  pending_disciplinary_appeals: number;
  pending_message_reports: number;
}

export async function fetchAdminDashboardMetrics(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminDashboardMetrics> {
  const res = await fetch(`${API_BASE_URL}/admin/dashboard/metrics`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminDashboardMetrics;
}

export interface CustodyRecordItem {
  id: string;
  campus_id: string;
  report_id: string;
  exchange_point_id: string;
  item_reference_code: string;
  qr_enabled: boolean;
  receiver_acknowledgement_status: string;
  receiver_acknowledgement_method: string;
  storage_location: string;
  custody_status: string;
  received_at: string;
  retention_due_at: string | null;
  is_overdue: boolean;
}

export async function fetchCustodyInventory(
  accessToken: string,
  overdueOnly = false,
  signal?: AbortSignal
): Promise<CustodyRecordItem[]> {
  const query = overdueOnly ? "?overdue_only=true" : "";
  const res = await fetch(`${API_BASE_URL}/custody${query}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodyRecordItem[];
}

export async function toggleCustodyQr(
  accessToken: string,
  custodyId: string,
  enabled: boolean
): Promise<CustodyRecordItem> {
  const res = await fetch(`${API_BASE_URL}/custody/${custodyId}/qr-code`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ enabled }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodyRecordItem;
}

export interface ClaimAppealItem {
  id: string;
  claim_id: string;
  campus_id: string | null;
  status: string;
  reason: string;
  decision_notes: string | null;
  created_at: string;
}

export async function fetchClaimAppeals(
  accessToken: string,
  signal?: AbortSignal
): Promise<{ items: ClaimAppealItem[]; total: number }> {
  const res = await fetch(`${API_BASE_URL}/admin/claim-appeals`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as { items: ClaimAppealItem[]; total: number };
}

export async function decideClaimAppeal(
  accessToken: string,
  appealId: string,
  decision: "upheld" | "overturned" | "dismissed",
  decisionNotes: string
): Promise<ClaimAppealItem> {
  const res = await fetch(`${API_BASE_URL}/admin/claim-appeals/${appealId}/decide`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ decision, decision_notes: decisionNotes }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as ClaimAppealItem;
}

export interface GovernanceCampus {
  id: string;
  code: string;
  name: string;
  city: string;
  is_active: boolean;
}

export async function fetchGovernanceCampuses(
  accessToken: string,
  signal?: AbortSignal
): Promise<GovernanceCampus[]> {
  const res = await fetch(`${API_BASE_URL}/super-admin/campuses`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  if (res.status === 403) return [];
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as GovernanceCampus[];
}

export async function toggleCampusActive(
  accessToken: string,
  campusId: string,
  isActive: boolean
): Promise<GovernanceCampus> {
  const res = await fetch(`${API_BASE_URL}/super-admin/campuses/${campusId}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ is_active: isActive }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as GovernanceCampus;
}

export interface LegalHoldItem {
  id: string;
  campus_id: string;
  reason: string;
  authority: string;
  status: string;
  placed_at: string;
  released_at: string | null;
}

export async function fetchLegalHolds(
  accessToken: string,
  signal?: AbortSignal
): Promise<LegalHoldItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/legal-holds`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as LegalHoldItem[];
}

export async function releaseLegalHold(
  accessToken: string,
  holdId: string,
  releaseReason: string
): Promise<LegalHoldItem> {
  const res = await fetch(`${API_BASE_URL}/admin/legal-holds/${holdId}/release`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ release_reason: releaseReason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as LegalHoldItem;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_pseudonym: string | null;
  created_at: string;
}

export async function fetchAuditLogs(
  accessToken: string,
  signal?: AbortSignal
): Promise<AuditLogItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/audit-logs?limit=20`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AuditLogItem[];
}

export interface CampusMetricsRow {
  campus_id: string;
  campus_code: string;
  campus_name: string;
  is_active: boolean;
  active_reports: number;
  open_claims: number;
  custody_inventory: number;
  overdue_custody_items: number;
  active_admins: number;
}

export interface SuperAdminOverview {
  totals: AdminDashboardMetrics;
  campuses: CampusMetricsRow[];
}

export async function fetchSuperAdminOverview(
  accessToken: string,
  signal?: AbortSignal
): Promise<SuperAdminOverview | null> {
  const res = await fetch(`${API_BASE_URL}/super-admin/overview`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  if (res.status === 403) return null;
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as SuperAdminOverview;
}

export interface AdminReportItem {
  id: string;
  campus_id: string;
  report_type: string;
  title: string;
  approximate_location: string;
  listing_status: string;
  is_frozen_by_suspension: boolean;
  created_at: string;
}

export async function fetchAdminReports(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminReportItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/reports?limit=25`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminReportItem[];
}

export interface AdminHandoverItem {
  id: string;
  campus_id: string;
  report_id: string;
  claim_id: string;
  pathway: string;
  status: string;
  expected_releaser_id: string | null;
  expected_recipient_id: string | null;
  receipt_number: string | null;
  completed_at: string | null;
}

export async function fetchAdminHandovers(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminHandoverItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/handovers?limit=25`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminHandoverItem[];
}

export async function confirmAdminHandoverRelease(
  accessToken: string,
  handoverId: string
): Promise<unknown> {
  const res = await fetch(`${API_BASE_URL}/handovers/${handoverId}/confirm-release`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data;
}

export async function registerCustodyIntake(
  accessToken: string,
  payload: {
    report_id: string;
    exchange_point_id: string;
    storage_location: string;
    intake_condition: string;
  }
): Promise<CustodyRecordItem> {
  const res = await fetch(`${API_BASE_URL}/custody/intake`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...payload, physical_receiver_mode: "self" }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodyRecordItem;
}

export async function createCampus(
  accessToken: string,
  payload: { code: string; name: string; city: string }
): Promise<GovernanceCampus> {
  const res = await fetch(`${API_BASE_URL}/super-admin/campuses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as GovernanceCampus;
}

export interface AdminAssignmentItem {
  id: string;
  admin_user_id: string;
  campus_id: string;
  status: string;
  granted_at: string;
  revoked_at: string | null;
  notes: string | null;
}

export async function fetchAdminAssignments(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminAssignmentItem[]> {
  const res = await fetch(`${API_BASE_URL}/super-admin/admin-assignments`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  if (res.status === 403) return [];
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminAssignmentItem[];
}

export async function grantAdminAssignment(
  accessToken: string,
  payload: { admin_user_id: string; campus_id: string; notes?: string }
): Promise<AdminAssignmentItem> {
  const res = await fetch(`${API_BASE_URL}/super-admin/admin-assignments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminAssignmentItem;
}

export async function revokeAdminAssignment(
  accessToken: string,
  assignmentId: string
): Promise<AdminAssignmentItem> {
  const res = await fetch(`${API_BASE_URL}/super-admin/admin-assignments/${assignmentId}/revoke`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminAssignmentItem;
}

export interface CustodianAssignmentItem {
  id: string;
  user_id: string;
  campus_id: string;
  exchange_point_id: string | null;
  status: string;
  granted_at: string;
  revoked_at: string | null;
}

export async function fetchCustodianAssignments(
  accessToken: string,
  signal?: AbortSignal
): Promise<CustodianAssignmentItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/custodian-assignments`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodianAssignmentItem[];
}

export async function grantCustodianAssignment(
  accessToken: string,
  payload: { user_id: string; campus_id: string; exchange_point_id?: string }
): Promise<CustodianAssignmentItem> {
  const res = await fetch(`${API_BASE_URL}/admin/custodian-assignments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodianAssignmentItem;
}

export async function revokeCustodianAssignment(
  accessToken: string,
  assignmentId: string,
  reason: string
): Promise<CustodianAssignmentItem> {
  const res = await fetch(`${API_BASE_URL}/admin/custodian-assignments/${assignmentId}/revoke`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodianAssignmentItem;
}

export interface TempCustodyAuthItem {
  id: string;
  staff_user_id: string;
  campus_id: string;
  exchange_point_id: string | null;
  effective_start_at: string;
  expires_at: string;
  status: string;
  grant_reason: string;
}

export async function fetchTempCustodyAuths(
  accessToken: string,
  signal?: AbortSignal
): Promise<TempCustodyAuthItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/temporary-custody-authorizations`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as TempCustodyAuthItem[];
}

export async function grantTempCustodyAuth(
  accessToken: string,
  payload: {
    staff_user_id: string;
    campus_id: string;
    effective_start_at: string;
    expires_at: string;
    grant_reason: string;
  }
): Promise<TempCustodyAuthItem> {
  const res = await fetch(`${API_BASE_URL}/admin/temporary-custody-authorizations`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as TempCustodyAuthItem;
}

export async function revokeTempCustodyAuth(
  accessToken: string,
  authId: string,
  reason: string
): Promise<TempCustodyAuthItem> {
  const res = await fetch(`${API_BASE_URL}/admin/temporary-custody-authorizations/${authId}/revoke`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as TempCustodyAuthItem;
}

export interface AdminUserSummary {
  id: string;
  full_name: string;
  role: string;
  primary_campus_id: string | null;
  account_status: string;
  eligibility_status: string;
  deactivation_effective_at: string | null;
  created_at: string;
}

export async function fetchAdminUsers(
  accessToken: string,
  signal?: AbortSignal
): Promise<AdminUserSummary[]> {
  const res = await fetch(`${API_BASE_URL}/admin/users?limit=30`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as AdminUserSummary[];
}

export interface DisciplinaryActionItem {
  id: string;
  campus_id: string | null;
  user_id: string | null;
  issued_by: string | null;
  action_type: string;
  status: string;
  reason: string;
  starts_at: string;
  ends_at: string | null;
}

export async function fetchDisciplinaryActions(
  accessToken: string,
  signal?: AbortSignal
): Promise<DisciplinaryActionItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/disciplinary-actions?limit=25`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as DisciplinaryActionItem[];
}

export async function issueDisciplinaryAction(
  accessToken: string,
  userId: string,
  payload: { campus_id: string; action_type: "warning" | "temporary_restriction" | "suspension" | "termination"; reason: string }
): Promise<DisciplinaryActionItem> {
  const res = await fetch(`${API_BASE_URL}/admin/users/${userId}/discipline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as DisciplinaryActionItem;
}

export async function reinstateAdminUser(
  accessToken: string,
  userId: string,
  payload: { campus_id: string; reason: string }
): Promise<unknown> {
  const res = await fetch(`${API_BASE_URL}/admin/users/${userId}/reinstate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data;
}

export interface DisciplinaryAppealItem {
  id: string;
  disciplinary_action_id: string;
  appellant_id: string | null;
  decision: string;
  reason: string;
  decision_notes: string | null;
  created_at: string;
}

export async function fetchDisciplinaryAppeals(
  accessToken: string,
  signal?: AbortSignal
): Promise<DisciplinaryAppealItem[]> {
  const res = await fetch(`${API_BASE_URL}/admin/disciplinary-appeals?limit=25`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as DisciplinaryAppealItem[];
}

export async function decideDisciplinaryAppeal(
  accessToken: string,
  appealId: string,
  decision: "upheld" | "overturned",
  decisionNotes: string
): Promise<DisciplinaryAppealItem> {
  const res = await fetch(`${API_BASE_URL}/admin/disciplinary-appeals/${appealId}/decide`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ decision, decision_notes: decisionNotes }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as DisciplinaryAppealItem;
}

export async function acknowledgeCustodyReceipt(
  accessToken: string,
  custodyId: string
): Promise<CustodyRecordItem> {
  const res = await fetch(`${API_BASE_URL}/custody/${custodyId}/acknowledge-receipt`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ method: "staff_session_ack" }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as CustodyRecordItem;
}

export async function cancelAdminHandover(
  accessToken: string,
  handoverId: string,
  reason: string
): Promise<unknown> {
  const res = await fetch(`${API_BASE_URL}/handovers/${handoverId}/cancel`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ reason }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data;
}

export async function placeLegalHold(
  accessToken: string,
  payload: {
    campus_id: string;
    entity_type: "user" | "report" | "claim" | "custody_record" | "handover" | "conversation" | "message";
    entity_id: string;
    authority: string;
    reason: string;
    scope_description: string;
  }
): Promise<LegalHoldItem> {
  const res = await fetch(`${API_BASE_URL}/admin/legal-holds`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      campus_id: payload.campus_id,
      authority: payload.authority,
      reason: payload.reason,
      scope_description: payload.scope_description,
      scope_targets: [
        {
          data_category: "account_auth",
          entity_type: payload.entity_type,
          entity_id: payload.entity_id,
          expansion_mode: "include_children_and_assets",
        },
      ],
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? `Failed (${res.status})`);
  return data as LegalHoldItem;
}
