import { useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import type { HealthResponse } from "@ifind/shared";
import { fetchApiHealth } from "./lib/api";

function FoundationHome() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchApiHealth(controller.signal)
      .then((data) => {
        setHealth(data);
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
    <main className="mx-auto max-w-5xl px-6 py-12">
      <section className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-md bg-surface-tint px-3 py-1 text-xs font-semibold uppercase tracking-wide text-electric-600">
          Milestone 1 Foundation
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
          iFind — UNILAK Campus Lost &amp; Found
        </h1>
        <p className="mt-3 max-w-2xl text-base text-slate-600">
          User-facing responsive web foundation. Business workflows (reporting, smart matching,
          claims, custody, and messaging) are scheduled for subsequent authorized milestones.
        </p>

        <div className="mt-8 rounded-lg border border-slate-200 bg-surface-soft p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-700">
            Backend API Connectivity
          </h2>
          {loading && <p className="mt-2 text-sm text-slate-500">Checking API health...</p>}
          {!loading && error && (
            <p className="mt-2 text-sm font-medium text-red-600">
              Offline / Unavailable: {error}
            </p>
          )}
          {!loading && health && (
            <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold text-emerald-700">{health.status}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Institution</dt>
                <dd className="font-semibold text-slate-900">{health.institution}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Campus</dt>
                <dd className="font-semibold text-slate-900">{health.campus}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>
    </main>
  );
}

function NotFoundPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-center">
      <h1 className="text-2xl font-bold text-slate-900">Page Not Found</h1>
      <Link
        to="/"
        className="mt-4 inline-block rounded-lg bg-electric-600 px-4 py-2 text-sm font-medium text-white hover:bg-electric-700"
      >
        Return Home
      </Link>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-surface-soft">
        <header className="border-b border-navy-800 bg-navy-900 text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <Link to="/" className="text-lg font-bold tracking-tight">
              iFind <span className="text-sm font-normal text-blue-200">| UNILAK</span>
            </Link>
            <span className="text-xs text-blue-200">User Portal Foundation</span>
          </div>
        </header>
        <Routes>
          <Route path="/" element={<FoundationHome />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
