export type Locale = "en" | "rw" | "fr";

export type UserRole = "student" | "staff" | "admin" | "super_admin";

export type ListingStatus =
  | "pending_moderation"
  | "active"
  | "claim_in_progress"
  | "resolved_handed_over"
  | "archived"
  | "rejected";

export type CustodyStatus =
  | "not_in_custody"
  | "in_custody"
  | "release_pending"
  | "released"
  | "retention_expired_pending_review"
  | "disposed"
  | "donated";

export type HandoverPathway = "direct_handover" | "custodian_handover";

export interface HealthResponse {
  status: string;
  service: string;
  institution: string;
  campus: string;
  environment: string;
  api_version: string;
}

export interface ReadinessResponse {
  status: string;
  database: string;
  environment: string;
}
