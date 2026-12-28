import { useState } from "react";
import { useLocale } from "../i18n/LocaleContext";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Dialog, EmptyState } from "../components/ui/StateFeedback";
import { StatusBadge } from "../components/ui/StatusBadge";

export function ClaimsPage() {
  const { t } = useLocale();
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{t("nav.claims")}</h1>
            <p className="mt-1 text-sm text-slate-600">{t("rule.matchAdvisory")}</p>
          </div>
          <Button variant="secondary" onClick={() => setDialogOpen(true)}>
            View Verification Policy
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusBadge label="Direct Handover (Pathway A)" tone="slate" />
          <StatusBadge label="Custodian Handover (Pathway B)" tone="indigo" />
        </div>
      </Card>

      <EmptyState
        title={t("state.empty")}
        description="Submitted claims and independent handover confirmations will appear in Milestones 7–8."
      />

      <Dialog
        open={dialogOpen}
        title="Ownership Verification & Handovers"
        onClose={() => setDialogOpen(false)}
      >
        <p className="text-sm text-slate-600">
          Claim evidence is private to the claimant and authorized Admin reviewers. Direct
          finder-to-owner handovers require no Custodian; Custodian-managed handovers require
          independent release and collection confirmations.
        </p>
      </Dialog>
    </div>
  );
}
