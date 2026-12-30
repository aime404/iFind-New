const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export interface MobileAuthUser {
  id: string;
  full_name: string;
  role: string;
  primary_campus_id: string | null;
  preferred_language: "en" | "rw" | "fr";
  account_status: string;
  eligibility_status: string;
}

export interface MobileAuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: MobileAuthUser;
}

export interface MobileUserProfile extends MobileAuthUser {
  identifiers: Array<{
    identifier_type: string;
    identifier_raw: string;
    is_primary: boolean;
    is_verified: boolean;
  }>;
}

export interface MobileCampus {
  id: string;
  code: string;
  name: string;
  city: string;
}

export interface MobileCategory {
  id: string;
  name_en: string;
  name_rw: string;
  name_fr: string;
  risk_level: string;
}

export interface MobileReport {
  id: string;
  campus_id: string;
  report_type: "lost" | "found";
  category_id: string;
  title: string;
  description: string;
  approximate_location: string;
  event_date: string;
  listing_status: string;
  created_at: string;
  images: Array<{ id: string; image_url: string; moderation_status: string }>;
}

export interface MobileMatchSuggestion {
  id: string;
  matched_report_id: string;
  matched_report_title: string;
  matched_report_type: string;
  matched_approximate_location: string;
  combined_score: number;
  algorithm_version: string;
}

export interface MobileClaim {
  id: string;
  report_id: string;
  status: string;
  release_authorized: boolean;
  created_at: string;
  evidence: Array<{ id: string; evidence_type: string; description: string }>;
}

export interface MobileHandover {
  id: string;
  report_id: string;
  claim_id: string;
  pathway: "direct_handover" | "custodian_handover";
  status: string;
  receipt_number: string | null;
}

export interface MobileConversation {
  id: string;
  report_id: string;
  other_participant_id: string;
  other_participant_name: string;
  unread_count: number;
  last_message_at: string | null;
}

export interface MobileMessage {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface MobileNotification {
  id: string;
  event_type: string;
  is_mandatory: boolean;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

async function mobileRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; accessToken?: string | null } = {}
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    const message = typeof data.message === "string" ? data.message : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export function fetchCampuses(): Promise<MobileCampus[]> {
  return mobileRequest<MobileCampus[]>("/campuses");
}

export function fetchCategories(): Promise<MobileCategory[]> {
  return mobileRequest<MobileCategory[]>("/categories");
}

export function loginUser(payload: {
  identifier_type: "email" | "registration_number" | "phone_number";
  identifier: string;
  password: string;
}): Promise<MobileAuthResponse> {
  return mobileRequest<MobileAuthResponse>("/auth/login", { method: "POST", body: payload });
}

export function registerUser(payload: {
  full_name: string;
  account_type: "student" | "staff";
  campus_id: string;
  email: string;
  password: string;
  preferred_language: "en" | "rw" | "fr";
}): Promise<MobileAuthResponse> {
  return mobileRequest<MobileAuthResponse>("/auth/register", { method: "POST", body: payload });
}

export function fetchMyProfile(accessToken: string): Promise<MobileUserProfile> {
  return mobileRequest<MobileUserProfile>("/users/me", { accessToken });
}

export function updateMyProfile(
  accessToken: string,
  payload: { full_name?: string; preferred_language?: "en" | "rw" | "fr" }
): Promise<MobileUserProfile> {
  return mobileRequest<MobileUserProfile>("/users/me", { method: "PATCH", accessToken, body: payload });
}

export function verifyEmailToken(token: string): Promise<{ verified: boolean }> {
  return mobileRequest<{ verified: boolean }>("/auth/verify-email", { method: "POST", body: { token } });
}

export function resendEmailVerification(accessToken: string): Promise<unknown> {
  return mobileRequest("/auth/verify-email/resend", { method: "POST", accessToken });
}

export function logoutUser(accessToken: string, refreshToken: string): Promise<unknown> {
  return mobileRequest("/auth/logout", {
    method: "POST",
    accessToken,
    body: { refresh_token: refreshToken },
  });
}

export interface MobileUploadSignature {
  configured: boolean;
  cloud_name: string | null;
  api_key: string | null;
  timestamp: number;
  signature: string | null;
  folder: string;
}

export function fetchUploadSignature(accessToken: string): Promise<MobileUploadSignature> {
  return mobileRequest<MobileUploadSignature>("/reports/upload-signature", {
    method: "POST",
    accessToken,
  });
}

export function submitVerificationApplication(
  accessToken: string,
  payload: { submitted_data: Record<string, unknown>; supporting_docs: string[] }
): Promise<{ id: string; status: string }> {
  return mobileRequest<{ id: string; status: string }>("/users/me/verification-applications", {
    method: "POST",
    accessToken,
    body: payload,
  });
}

export function fetchPublicReports(params: {
  campusId?: string;
  reportType?: "lost" | "found";
  search?: string;
}): Promise<{ items: MobileReport[]; total: number }> {
  const q = new URLSearchParams();
  q.set("limit", "25");
  if (params.campusId) q.set("campus_id", params.campusId);
  if (params.reportType) q.set("report_type", params.reportType);
  if (params.search?.trim()) q.set("q", params.search.trim());
  return mobileRequest<{ items: MobileReport[]; total: number }>(`/reports?${q.toString()}`);
}

export function fetchReportMatches(reportId: string, campusId?: string): Promise<MobileMatchSuggestion[]> {
  const q = campusId ? `?campus_id=${encodeURIComponent(campusId)}` : "";
  return mobileRequest<MobileMatchSuggestion[]>(`/reports/${reportId}/matches${q}`);
}

export function createReport(
  accessToken: string,
  payload: {
    campus_id: string;
    report_type: "lost" | "found";
    category_id: string;
    title: string;
    description: string;
    approximate_location: string;
    event_date: string;
  }
): Promise<MobileReport> {
  return mobileRequest<MobileReport>("/reports", { method: "POST", accessToken, body: payload });
}

export function attachReportImage(
  accessToken: string,
  reportId: string,
  payload: {
    cloudinary_public_id: string;
    image_url: string;
    mime_type: string;
    file_size_bytes: number;
  }
): Promise<unknown> {
  return mobileRequest(`/reports/${reportId}/images`, { method: "POST", accessToken, body: payload });
}

export function submitClaim(
  accessToken: string,
  reportId: string,
  evidence: Array<{ evidence_type: string; description: string }>
): Promise<MobileClaim> {
  return mobileRequest<MobileClaim>(`/reports/${reportId}/claims`, {
    method: "POST",
    accessToken,
    body: { evidence },
  });
}

export function fetchMyClaims(accessToken: string): Promise<{ items: MobileClaim[]; total: number }> {
  return mobileRequest<{ items: MobileClaim[]; total: number }>("/claims/me", { accessToken });
}

export function fetchMyHandovers(accessToken: string): Promise<MobileHandover[]> {
  return mobileRequest<MobileHandover[]>("/handovers/me", { accessToken });
}

export function confirmHandoverRelease(accessToken: string, handoverId: string): Promise<MobileHandover> {
  return mobileRequest<MobileHandover>(`/handovers/${handoverId}/confirm-release`, {
    method: "POST",
    accessToken,
  });
}

export function confirmHandoverReceipt(accessToken: string, handoverId: string): Promise<MobileHandover> {
  return mobileRequest<MobileHandover>(`/handovers/${handoverId}/confirm-receipt`, {
    method: "POST",
    accessToken,
  });
}

export function fetchConversations(accessToken: string): Promise<{ items: MobileConversation[]; total: number }> {
  return mobileRequest<{ items: MobileConversation[]; total: number }>("/conversations", { accessToken });
}

export function createConversation(accessToken: string, reportId: string): Promise<MobileConversation> {
  return mobileRequest<MobileConversation>("/conversations", {
    method: "POST",
    accessToken,
    body: { report_id: reportId },
  });
}

export function fetchConversationMessages(
  accessToken: string,
  conversationId: string
): Promise<{ items: MobileMessage[]; total: number }> {
  return mobileRequest<{ items: MobileMessage[]; total: number }>(
    `/conversations/${conversationId}/messages`,
    { accessToken }
  );
}

export function sendConversationMessage(
  accessToken: string,
  conversationId: string,
  body: string
): Promise<MobileMessage> {
  return mobileRequest<MobileMessage>(`/conversations/${conversationId}/messages`, {
    method: "POST",
    accessToken,
    body: { body },
  });
}

export function markConversationRead(accessToken: string, conversationId: string): Promise<unknown> {
  return mobileRequest(`/conversations/${conversationId}/read`, { method: "POST", accessToken });
}

export function fetchNotifications(accessToken: string): Promise<{ items: MobileNotification[]; total: number }> {
  return mobileRequest<{ items: MobileNotification[]; total: number }>("/notifications", { accessToken });
}

export function markNotificationRead(accessToken: string, notificationId: string): Promise<unknown> {
  return mobileRequest(`/notifications/${notificationId}/read`, { method: "POST", accessToken });
}

export function markAllNotificationsRead(accessToken: string): Promise<unknown> {
  return mobileRequest("/notifications/read-all", { method: "POST", accessToken });
}
