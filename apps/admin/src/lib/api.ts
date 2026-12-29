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
