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
