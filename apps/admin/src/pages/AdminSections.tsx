import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";
import {
  adminLogin,
  decideVerificationApplication,
  fetchVerificationQueue,
  type VerificationAppAdmin,
} from "../lib/api";

const ADMIN_TOKEN_KEY = "ifind_admin_token";

export function VerificationQueuePage() {
  const [token, setToken] = useState<string | null>(() => window.localStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [apps, setApps] = useState<VerificationAppAdmin[]>([]);
  const [reasonById, setReasonById] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadQueue = useCallback(async (authToken: string, signal?: AbortSignal) => {
    setLoading(true);
    try {
      const res = await fetchVerificationQueue(authToken, signal);
      setApps(res.items);
      setError(null);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Failed to load verification queue.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void loadQueue(token, controller.signal);
    return () => controller.abort();
  }, [loadQueue, token]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await adminLogin(email, password);
      window.localStorage.setItem(ADMIN_TOKEN_KEY, res.access_token);
      setToken(res.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed.");
    }
  };

  const handleDecide = async (id: string, decision: "approve" | "reject") => {
    if (!token) return;
    const reason = (reasonById[id] ?? "").trim() || (decision === "approve" ? "Verified against UNILAK records." : "Insufficient documentation.");
    try {
      await decideVerificationApplication(token, id, decision, reason);
      await loadQueue(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Decision failed.");
    }
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Institutional Eligibility Review</h1>
        <div className="flex items-center gap-2">
          <StatusBadge label="Manual Admin Review" tone="indigo" />
          {token && (
            <button
              type="button"
              onClick={() => {
                window.localStorage.removeItem(ADMIN_TOKEN_KEY);
                setToken(null);
                setApps([]);
              }}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Sign Out
            </button>
          )}
        </div>
      </div>
      <p className="text-sm text-slate-600">
        Separate from item ownership verification. Unlimited reapplications receive fresh review;
        applicants receive decision notifications only.
      </p>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {!token ? (
        <form onSubmit={handleLogin} className="grid max-w-md gap-3 rounded-lg border border-slate-200 p-4">
          <h2 className="text-sm font-bold text-slate-900">Admin Sign In</h2>
          <input
            type="email"
            placeholder="Admin email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-lg bg-electric-600 px-4 py-2 text-sm font-semibold text-white hover:bg-electric-700"
          >
            Sign In to Review Queue
          </button>
        </form>
      ) : loading ? (
        <p className="text-sm text-slate-500">Loading applications...</p>
      ) : apps.length === 0 ? (
        <DataTable
          headers={["Application ID", "Submitted Data", "Status", "Submitted", "Decision"]}
          emptyMessage="No institutional verification applications in your campus scope."
        />
      ) : (
        <div className="space-y-3">
          {apps.map((app) => (
            <div key={app.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600">{app.id}</span>
                <StatusBadge
                  label={app.status}
                  tone={app.status === "approved" ? "emerald" : app.status === "rejected" ? "amber" : "indigo"}
                />
              </div>
              <pre className="overflow-x-auto rounded bg-slate-50 p-2 text-xs text-slate-700">
                {JSON.stringify(app.submitted_data)}
              </pre>
              {app.status === "pending_review" && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Decision reason"
                    value={reasonById[app.id] ?? ""}
                    onChange={(e) => setReasonById((prev) => ({ ...prev, [app.id]: e.target.value }))}
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecide(app.id, "approve")}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecide(app.id, "reject")}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function ClaimsReviewPage() {
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Claims, Ownership Decisions &amp; Appeals</h1>
        <StatusBadge label="Admin Final Authority" tone="amber" />
      </div>
      <p className="text-sm text-slate-600">
        Supports competing claims comparison, scoped Custodian physical verification requests, and
        independent ownership appeals (no fixed deadline).
      </p>
      <DataTable
        headers={["Claim ID", "Item Ref", "Evidence Count", "Status", "Action"]}
        emptyMessage="Claims review queue connects in Milestone 7."
      />
    </Card>
  );
}

export function CustodyConsolePage() {
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Official Exchange Point &amp; Custody</h1>
        <StatusBadge label="Optional Admin QR (Opaque Ref Only)" tone="slate" />
      </div>
      <p className="text-sm text-slate-600">
        Tracks intake registrar, validated physical receiver acknowledgement, permanent/temporary
        custody authorizations, independent handovers, and retention review.
      </p>
      <DataTable
        headers={["Item Ref", "Exchange Point", "Receiver Ack", "Custody Status", "QR Enabled"]}
        emptyMessage="Custody console connects in Milestone 8."
      />
    </Card>
  );
}

export function CampusPolicyPage() {
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Campus Management, Legal Holds &amp; Audit</h1>
        <StatusBadge label="Super Admin / Campus Admin" tone="indigo" />
      </div>
      <p className="text-sm text-slate-600">
        Manages campus administrator assignments, legal-hold placement/release, and immutable audit
        log inspection.
      </p>
      <DataTable
        headers={["Timestamp", "Actor", "Action", "Campus", "Entity"]}
        emptyMessage="Audit and policy tables connect in Milestones 4–10."
      />
    </Card>
  );
}
