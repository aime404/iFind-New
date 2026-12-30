import type { HealthResponse } from "@ifind/shared";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

export interface CampusItem {
  id: string;
  code: string;
  name: string;
  city: string;
  is_active: boolean;
}

export interface CategoryItem {
  id: string;
  name_en: string;
  name_rw: string;
  name_fr: string;
  risk_level: string;
  is_active: boolean;
}

export interface AuthUser {
  id: string;
  full_name: string;
  role: string;
  primary_campus_id: string | null;
  preferred_language: "en" | "rw" | "fr";
  account_status: string;
  eligibility_status: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export interface UserProfile extends AuthUser {
  deactivation_requested_at?: string | null;
  deactivation_effective_at?: string | null;
  identifiers: Array<{
    identifier_type: string;
    identifier_raw: string;
    is_primary: boolean;
    is_verified: boolean;
  }>;
}

export interface ReportImage {
  id: string;
  image_url: string;
  moderation_status: string;
  display_order: number;
}

export interface ReportPublic {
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
  images: ReportImage[];
}

export interface MatchSuggestion {
  id: string;
  matched_report_id: string;
  matched_report_title: string;
  matched_report_type: string;
  matched_approximate_location: string;
  similarity_score: number;
  contextual_score: number;
  combined_score: number;
  algorithm_version: string;
  advisory_only: boolean;
}

export interface ReportOwn extends ReportPublic {
  distinguishing_features: string | null;
}

export interface PaginatedReports<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  has_next: boolean;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & { accessToken?: string | null } = {}
): Promise<T> {
  const { accessToken, headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("Content-Type") && rest.body) {
    mergedHeaders.set("Content-Type", "application/json");
  }
  if (accessToken) {
    mergedHeaders.set("Authorization", `Bearer ${accessToken}`);
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });
  if (response.status === 204) {
    return undefined as T;
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      (data && typeof data.message === "string" && data.message) ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

export function fetchApiHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health", { signal });
}

export function fetchCampuses(signal?: AbortSignal): Promise<CampusItem[]> {
  return apiRequest<CampusItem[]>("/campuses", { signal });
}

export function fetchCategories(signal?: AbortSignal): Promise<CategoryItem[]> {
  return apiRequest<CategoryItem[]>("/categories", { signal });
}

export function registerUser(payload: {
  full_name: string;
  account_type: "student" | "staff";
  campus_id: string;
  email: string;
  phone_number?: string;
  registration_number?: string;
  password: string;
  preferred_language: "en" | "rw" | "fr";
}): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  identifier_type: "email" | "registration_number" | "phone_number";
  identifier: string;
  password: string;
}): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function refreshSession(refresh_token: string): Promise<AuthTokenResponse> {
  return apiRequest<AuthTokenResponse>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token }),
  });
}

export function logoutUser(refresh_token: string): Promise<void> {
  return apiRequest<void>("/auth/logout", {
    method: "POST",
    body: JSON.stringify({ refresh_token }),
  });
}

export function fetchMyProfile(accessToken: string, signal?: AbortSignal): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me", { accessToken, signal });
}

export function updateMyProfile(
  accessToken: string,
  payload: { full_name?: string; preferred_language?: "en" | "rw" | "fr" }
): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me", {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function createReport(
  accessToken: string,
  payload: {
    campus_id: string;
    report_type: "lost" | "found";
    category_id: string;
    title: string;
    description: string;
    distinguishing_features?: string;
    approximate_location: string;
    event_date: string;
  }
): Promise<ReportOwn> {
  return apiRequest<ReportOwn>("/reports", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function fetchPublicReports(
  params: {
    campus_id?: string;
    report_type?: string;
    category_id?: string;
    q?: string;
    limit?: number;
    offset?: number;
  },
  signal?: AbortSignal
): Promise<PaginatedReports<ReportPublic>> {
  const qs = new URLSearchParams();
  if (params.campus_id) qs.set("campus_id", params.campus_id);
  if (params.report_type && params.report_type !== "all") qs.set("report_type", params.report_type);
  if (params.category_id) qs.set("category_id", params.category_id);
  if (params.q && params.q.trim()) qs.set("q", params.q.trim());
  if (params.limit !== undefined) qs.set("limit", String(params.limit));
  if (params.offset !== undefined) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return apiRequest<PaginatedReports<ReportPublic>>(`/reports${query ? `?${query}` : ""}`, { signal });
}

export function fetchPublicReportDetail(
  reportId: string,
  campusId?: string,
  signal?: AbortSignal
): Promise<ReportPublic> {
  const query = campusId ? `?campus_id=${encodeURIComponent(campusId)}` : "";
  return apiRequest<ReportPublic>(`/reports/${reportId}${query}`, { signal });
}

export function fetchMyReports(
  accessToken: string,
  signal?: AbortSignal
): Promise<PaginatedReports<ReportOwn>> {
  return apiRequest<PaginatedReports<ReportOwn>>("/reports/me", { accessToken, signal });
}

export function verifyEmailToken(token: string): Promise<{ verified: boolean; message: string }> {
  return apiRequest<{ verified: boolean; message: string }>("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function resendEmailVerification(accessToken: string): Promise<{ status: string }> {
  return apiRequest<{ status: string }>("/auth/verify-email/resend", {
    method: "POST",
    accessToken,
  });
}

export function submitVerificationApplication(
  accessToken: string,
  payload: { submitted_data: Record<string, unknown>; supporting_docs: string[] }
): Promise<{ id: string; status: string }> {
  return apiRequest<{ id: string; status: string }>("/users/me/verification-applications", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function attachReportImage(
  accessToken: string,
  reportId: string,
  payload: {
    cloudinary_public_id: string;
    image_url: string;
    mime_type: string;
    file_size_bytes: number;
    display_order?: number;
  }
): Promise<ReportImage> {
  return apiRequest<ReportImage>(`/reports/${reportId}/images`, {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload),
  });
}

export function fetchReportMatches(
  reportId: string,
  campusId?: string,
  signal?: AbortSignal
): Promise<MatchSuggestion[]> {
  const query = campusId ? `?campus_id=${encodeURIComponent(campusId)}` : "";
  return apiRequest<MatchSuggestion[]>(`/reports/${reportId}/matches${query}`, { signal });
}

export interface ClaimItem {
  id: string;
  report_id: string;
  status: string;
  release_authorized: boolean;
  created_at: string;
  handover_id: string | null;
  evidence: Array<{ id: string; evidence_type: string; description: string }>;
}

export interface HandoverItem {
  id: string;
  report_id: string;
  claim_id: string;
  pathway: "direct_handover" | "custodian_handover";
  status: string;
  expected_releaser_id: string | null;
  expected_recipient_id: string | null;
  receipt_number: string | null;
  confirmations: Array<{ id: string; confirmation_role: string; actor_pseudonym: string; confirmed_at: string }>;
}

export function submitClaim(
  accessToken: string,
  reportId: string,
  evidence: Array<{ evidence_type: string; description: string }>
): Promise<ClaimItem> {
  return apiRequest<ClaimItem>(`/reports/${reportId}/claims`, {
    method: "POST",
    accessToken,
    body: JSON.stringify({ evidence }),
  });
}

export function fetchMyClaims(accessToken: string, signal?: AbortSignal): Promise<PaginatedReports<ClaimItem>> {
  return apiRequest<PaginatedReports<ClaimItem>>("/claims/me", { accessToken, signal });
}

export function fetchMyHandovers(accessToken: string, signal?: AbortSignal): Promise<HandoverItem[]> {
  return apiRequest<HandoverItem[]>("/handovers/me", { accessToken, signal });
}

export function confirmHandoverRelease(accessToken: string, handoverId: string): Promise<HandoverItem> {
  return apiRequest<HandoverItem>(`/handovers/${handoverId}/confirm-release`, {
    method: "POST",
    accessToken,
  });
}

export function confirmHandoverReceipt(accessToken: string, handoverId: string): Promise<HandoverItem> {
  return apiRequest<HandoverItem>(`/handovers/${handoverId}/confirm-receipt`, {
    method: "POST",
    accessToken,
  });
}

export function submitClaimAppeal(
  accessToken: string,
  claimId: string,
  reason: string
): Promise<{ id: string; claim_id: string; status: string }> {
  return apiRequest<{ id: string; claim_id: string; status: string }>(`/claims/${claimId}/appeal`, {
    method: "POST",
    accessToken,
    body: JSON.stringify({ reason }),
  });
}

export function submitDisciplinaryAppeal(
  accessToken: string,
  disciplinaryActionId: string,
  reason: string
): Promise<{ id: string; decision: string }> {
  return apiRequest<{ id: string; decision: string }>("/users/me/disciplinary-appeals", {
    method: "POST",
    accessToken,
    body: JSON.stringify({ disciplinary_action_id: disciplinaryActionId, reason }),
  });
}

export interface UploadSignature {
  configured: boolean;
  cloud_name: string | null;
  api_key: string | null;
  timestamp: number;
  signature: string | null;
  folder: string;
}

export function fetchUploadSignature(accessToken: string): Promise<UploadSignature> {
  return apiRequest<UploadSignature>("/reports/upload-signature", {
    method: "POST",
    accessToken,
  });
}

export function issueConversationWsTicket(
  accessToken: string,
  conversationId: string
): Promise<{ ticket: string; expires_in_seconds: number }> {
  return apiRequest<{ ticket: string; expires_in_seconds: number }>(
    `/conversations/${conversationId}/ws-ticket`,
    { method: "POST", accessToken }
  );
}

export function getWsBaseUrl(): string {
  const configured = import.meta.env.VITE_WS_BASE_URL as string | undefined;
  if (configured) return configured.replace(/\/+$/, "");
  return API_BASE_URL.replace(/^http/, "ws").replace(/\/api\/v1\/?$/, "");
}

export interface ConversationItem {
  id: string;
  campus_id: string;
  report_id: string;
  other_participant_id: string;
  other_participant_name: string;
  unread_count: number;
  last_message_at: string | null;
  created_at: string;
}

export function createConversation(accessToken: string, reportId: string): Promise<ConversationItem> {
  return apiRequest<ConversationItem>("/conversations", {
    method: "POST",
    accessToken,
    body: JSON.stringify({ report_id: reportId }),
  });
}

export interface MessageItem {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  body: string;
  attachment_url: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  event_type: string;
  is_mandatory: boolean;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export function fetchConversations(accessToken: string, signal?: AbortSignal): Promise<ConversationItem[]> {
  return apiRequest<ConversationItem[]>("/conversations", { accessToken, signal });
}

export function fetchMessages(
  accessToken: string,
  conversationId: string,
  signal?: AbortSignal
): Promise<PaginatedReports<MessageItem>> {
  return apiRequest<PaginatedReports<MessageItem>>(`/conversations/${conversationId}/messages`, {
    accessToken,
    signal,
  });
}

export function sendMessage(
  accessToken: string,
  conversationId: string,
  body: string
): Promise<MessageItem> {
  return apiRequest<MessageItem>(`/conversations/${conversationId}/messages`, {
    method: "POST",
    accessToken,
    body: JSON.stringify({ body }),
  });
}

export function markConversationRead(
  accessToken: string,
  conversationId: string
): Promise<{ marked_read: number }> {
  return apiRequest<{ marked_read: number }>(`/conversations/${conversationId}/read`, {
    method: "POST",
    accessToken,
  });
}

export function blockUser(accessToken: string, targetUserId: string): Promise<void> {
  return apiRequest<void>(`/users/${targetUserId}/block`, {
    method: "POST",
    accessToken,
  });
}

export function reportMessage(
  accessToken: string,
  messageId: string,
  reason: string
): Promise<{ id: string }> {
  return apiRequest<{ id: string }>(`/messages/${messageId}/report`, {
    method: "POST",
    accessToken,
    body: JSON.stringify({ reason }),
  });
}

export function fetchNotifications(
  accessToken: string,
  signal?: AbortSignal
): Promise<PaginatedReports<NotificationItem>> {
  return apiRequest<PaginatedReports<NotificationItem>>("/notifications", { accessToken, signal });
}

export function fetchUnreadNotificationCount(
  accessToken: string,
  signal?: AbortSignal
): Promise<{ unread_count: number }> {
  return apiRequest<{ unread_count: number }>("/notifications/unread-count", { accessToken, signal });
}

export function markNotificationRead(accessToken: string, notificationId: string): Promise<NotificationItem> {
  return apiRequest<NotificationItem>(`/notifications/${notificationId}/read`, {
    method: "POST",
    accessToken,
  });
}

export function markAllNotificationsRead(accessToken: string): Promise<{ marked_read: number }> {
  return apiRequest<{ marked_read: number }>("/notifications/read-all", {
    method: "POST",
    accessToken,
  });
}

export function requestAccountDeactivation(
  accessToken: string,
  currentPassword: string
): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me/deactivate", {
    method: "POST",
    accessToken,
    body: JSON.stringify({ current_password: currentPassword }),
  });
}

export function cancelAccountDeactivation(accessToken: string): Promise<UserProfile> {
  return apiRequest<UserProfile>("/users/me/deactivate/cancel", {
    method: "POST",
    accessToken,
  });
}

export function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/auth/password-reset/request", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset(token: string, newPassword: string): Promise<{ message: string }> {
  return apiRequest<{ message: string }>("/auth/password-reset/confirm", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export interface NotificationPreferences {
  email_enabled: boolean;
  in_app_enabled: boolean;
}

export function fetchNotificationPreferences(
  accessToken: string,
  signal?: AbortSignal
): Promise<NotificationPreferences> {
  return apiRequest<NotificationPreferences>("/notifications/preferences", { accessToken, signal });
}

export function updateNotificationPreferences(
  accessToken: string,
  payload: Partial<NotificationPreferences>
): Promise<NotificationPreferences> {
  return apiRequest<NotificationPreferences>("/notifications/preferences", {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload),
  });
}
