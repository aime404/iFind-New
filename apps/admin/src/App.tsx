import { useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import type { HealthResponse, ReadinessResponse } from "@ifind/shared";
import { fetchAdminApiStatus } from "./lib/api";

function AdminFoundationConsole() {
  const [status, setStatus] = useState<{
    health: HealthResponse;
    readiness: ReadinessResponse;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminApiStatus(controller.signal)
      .then((data) => {
        setStatus(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Backend unreachable");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  return (
    <div className="p-8">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-md bg-navy-900 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">
          Admin Console Foundation
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          UNILAK Campus Governance &amp; Operations
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Separate administrative application shell. Eligibility review, claims verification,
          custody oversight, and analytics will be enabled in authorized milestones.
        </p>

        <div className="mt-6 rounded-lg border border-slate-200 bg-surface-soft p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-700">
            System Health &amp; Database Readiness
          </h2>
          {loading && <p className="mt-2 text-sm text-slate-500">Checking backend &amp; DB...</p>}
          {!loading && error && (
            <p className="mt-2 text-sm font-medium text-red-600">Unavailable: {error}</p>
          )}
          {!loading && status && (
            <dl className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">API Health</dt>
                <dd className="font-semibold text-emerald-700">{status.health.status}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Readiness</dt>
                <dd
                  className={
                    status.readiness.status === "ready"
                      ? "font-semibold text-emerald-700"
                      : "font-semibold text-amber-700"
                  }
                >
                  {status.readiness.status} ({status.readiness.database})
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Environment</dt>
                <dd className="font-semibold text-slate-900">{status.health.environment}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen bg-surface-soft">
        <aside className="hidden w-64 flex-col border-r border-navy-800 bg-navy-900 p-6 text-white md:flex">
          <Link to="/" className="text-lg font-bold tracking-tight">
            iFind <span className="text-xs font-semibold uppercase text-blue-300">Admin</span>
          </Link>
          <p className="mt-1 text-xs text-slate-300">UNILAK Kigali Campus</p>
          <nav className="mt-8 space-y-2 text-sm">
            <Link
              to="/"
              className="block rounded-lg bg-electric-600 px-3 py-2 font-medium text-white"
            >
              System Foundation
            </Link>
          </nav>
        </aside>
        <div className="flex-1">
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4 md:hidden">
            <span className="font-bold text-navy-900">iFind Admin</span>
            <span className="text-xs text-slate-500">Foundation</span>
          </header>
          <Routes>
            <Route path="/" element={<AdminFoundationConsole />} />
            <Route path="*" element={<AdminFoundationConsole />} />
          </Routes>
        </div>
      </div>
    </BrowserRouter>
  );
}
