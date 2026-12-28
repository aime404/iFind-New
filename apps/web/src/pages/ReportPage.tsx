import { useState, type FormEvent } from "react";
import { useLocale } from "../i18n/LocaleContext";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input, Select, Textarea } from "../components/ui/FormFields";
import { SuccessState } from "../components/ui/StateFeedback";

export function ReportPage() {
  const { t } = useLocale();
  const [title, setTitle] = useState("");
  const [titleError, setTitleError] = useState<string | undefined>();
  const [validated, setValidated] = useState(false);

  const handlePreviewValidate = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setTitleError("Title must be at least 3 characters.");
      setValidated(false);
      return;
    }
    setTitleError(undefined);
    setValidated(true);
  };

  return (
    <Card className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.report")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("rule.publicRedaction")}</p>
      </div>

      {validated && (
        <SuccessState message="Form validation foundation passed. Backend persistence will be enabled in Milestone 5." />
      )}

      <form onSubmit={handlePreviewValidate} className="space-y-4">
        <Select id="report-type" label="Report Type">
          <option value="lost">Lost Item</option>
          <option value="found">Found Item</option>
        </Select>
        <Input
          id="report-title"
          label="Item Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={titleError}
          placeholder="General title (no serial numbers or PII)"
        />
        <Textarea
          id="report-private-features"
          label="Private Distinguishing Features (Hidden from Public)"
          hint="Used for matching and Admin verification only."
          rows={3}
        />
        <Button type="submit">{t("action.submit")} (Foundation Validation)</Button>
      </form>
    </Card>
  );
}
