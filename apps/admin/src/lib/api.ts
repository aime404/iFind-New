import type { HealthResponse, ReadinessResponse } from "@ifind/shared";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";
const ROOT_BASE_URL = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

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
