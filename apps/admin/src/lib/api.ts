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
