import { Card, DataTable, StatusBadge } from "../components/ui/AdminPrimitives";

export function VerificationQueuePage() {
  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Institutional Eligibility Review</h1>
        <StatusBadge label="Manual Admin Review" tone="indigo" />
      </div>
      <p className="text-sm text-slate-600">
        Separate from item ownership verification. Unlimited reapplications receive fresh review;
        applicants receive decision notifications only.
      </p>
      <DataTable
        headers={["Applicant", "Account Type", "Campus", "Submitted", "Decision"]}
        emptyMessage="Queue connects to Milestone 4 institutional verification endpoints."
      />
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
