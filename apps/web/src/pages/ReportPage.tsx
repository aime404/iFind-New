import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  attachReportImage,
  createReport,
  fetchCampuses,
  fetchCategories,
  type CampusItem,
  type CategoryItem,
} from "../lib/api";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Input, Select, Textarea } from "../components/ui/FormFields";
import { ErrorState, SuccessState } from "../components/ui/StateFeedback";

export function ReportPage() {
  const { t, locale } = useLocale();
  const { accessToken, user } = useAuth();

  const [campuses, setCampuses] = useState<CampusItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [reportType, setReportType] = useState<"lost" | "found">("lost");
  const [campusId, setCampusId] = useState(user?.primary_campus_id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [distinguishingFeatures, setDistinguishingFeatures] = useState("");
  const [approximateLocation, setApproximateLocation] = useState("");
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [photoUrl, setPhotoUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCampuses(controller.signal), fetchCategories(controller.signal)])
      .then(([campusList, catList]) => {
        setCampuses(campusList);
        setCategories(catList);
        if (!campusId && campusList.length > 0) setCampusId(campusList[0].id);
        if (!categoryId && catList.length > 0) setCategoryId(catList[0].id);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [campusId, categoryId]);

  const categoryLabel = (c: CategoryItem) => {
    if (locale === "rw") return c.name_rw;
    if (locale === "fr") return c.name_fr;
    return c.name_en;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setSubmitting(true);
    setError(null);
    setCreatedId(null);
    try {
      const created = await createReport(accessToken, {
        campus_id: campusId,
        report_type: reportType,
        category_id: categoryId,
        title,
        description,
        distinguishing_features: distinguishingFeatures || undefined,
        approximate_location: approximateLocation,
        event_date: new Date(eventDate).toISOString(),
      });
      if (photoUrl.trim()) {
        await attachReportImage(accessToken, created.id, {
          cloudinary_public_id: `ifind/reports/${created.id}-0`,
          image_url: photoUrl.trim(),
          mime_type: "image/jpeg",
          file_size_bytes: 102400,
          display_order: 0,
        });
      }
      setCreatedId(created.id);
      setTitle("");
      setDescription("");
      setDistinguishingFeatures("");
      setApproximateLocation("");
      setPhotoUrl("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setSubmitting(false);
    }
  };

  if (!accessToken || !user) {
    return (
      <Card className="mx-auto max-w-xl space-y-4 text-center">
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.report")}</h1>
        <p className="text-sm text-slate-600">
          Please sign in or register to submit a lost or found item report.
        </p>
        <Link
          to="/account"
          className="inline-block rounded-lg bg-electric-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-electric-700"
        >
          Go to {t("nav.account")}
        </Link>
      </Card>
    );
  }

  return (
    <Card className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t("nav.report")}</h1>
        <p className="mt-1 text-sm text-slate-600">{t("rule.publicRedaction")}</p>
      </div>

      {error && <ErrorState message={error} />}
      {createdId && (
        <SuccessState message={`Report submitted successfully (ID: ${createdId}). Public listing excludes private features.`} />
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            id="report-type"
            label="Report Type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value as "lost" | "found")}
          >
            <option value="lost">Lost Item</option>
            <option value="found">Found Item</option>
          </Select>

          <Select
            id="report-campus"
            label="Campus"
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            required
          >
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Select
            id="report-category"
            label="Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            required
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c)}
              </option>
            ))}
          </Select>

          <Input
            id="report-date"
            label="Date & Time"
            type="datetime-local"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            required
          />
        </div>

        <Input
          id="report-title"
          label="Item Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="General title (no serial numbers or PII)"
          minLength={3}
          required
        />

        <Input
          id="report-location"
          label="Approximate Campus Location"
          value={approximateLocation}
          onChange={(e) => setApproximateLocation(e.target.value)}
          placeholder="e.g. Main Library Ground Floor"
          minLength={2}
          required
        />

        <Textarea
          id="report-description"
          label="Public Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="General appearance without serial numbers or personal identifiers."
          minLength={10}
          rows={3}
          required
        />

        <Textarea
          id="report-private-features"
          label="Private Distinguishing Features (Hidden from Public)"
          hint="Used for matching and Admin ownership verification only."
          value={distinguishingFeatures}
          onChange={(e) => setDistinguishingFeatures(e.target.value)}
          rows={3}
        />

        <Input
          id="report-photo-url"
          label="Public Photo URL (Optional — Cloudinary / Validated JPEG, PNG, WebP)"
          type="url"
          value={photoUrl}
          onChange={(e) => setPhotoUrl(e.target.value)}
          placeholder="https://res.cloudinary.com/..."
        />

        <Button type="submit" disabled={submitting || !campusId || !categoryId}>
          {submitting ? "Submitting..." : t("action.submit")}
        </Button>
      </form>
    </Card>
  );
}
