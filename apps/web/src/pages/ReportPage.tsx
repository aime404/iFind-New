import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLocale } from "../i18n/LocaleContext";
import { useAuth } from "../auth/AuthContext";
import {
  attachReportImage,
  createReport,
  fetchCampuses,
  fetchCategories,
  fetchUploadSignature,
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

  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get("type");
  const initialType = typeParam === "found" ? "found" : "lost";
  const [campuses, setCampuses] = useState<CampusItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [reportType, setReportType] = useState<"lost" | "found">(initialType);

  useEffect(() => {
    if (typeParam === "found" || typeParam === "lost") {
      setReportType(typeParam);
    }
  }, [typeParam]);
  const [campusId, setCampusId] = useState(user?.primary_campus_id ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [distinguishingFeatures, setDistinguishingFeatures] = useState("");
  const [approximateLocation, setApproximateLocation] = useState("");
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
        <span className="inline-flex items-center rounded-full border border-blue-400/30 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-100">
          {t("app.institution")}
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {t("nav.report")}
        </h1>
        <p className="mt-1.5 text-sm text-blue-100/90">{t("rule.publicRedaction")}</p>
      </section>

      <Card className="space-y-5">
        {error && <ErrorState message={error} />}
        {createdId && (
          <SuccessState
            message={`Report submitted successfully (ID: ${createdId}). Public listing excludes private features.`}
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-navy-900">
              {t("report.stepType")}
            </span>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(["lost", "found"] as const).map((typ) => (
                <button
                  key={typ}
                  type="button"
                  onClick={() => setReportType(typ)}
                  className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-all ${
                    reportType === typ
                      ? "border-electric-600 bg-blue-50/80 text-navy-900 ring-2 ring-electric-600/20"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {typ === "lost" ? t("report.lostOption") : t("report.foundOption")}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
              <Select
                id="report-campus"
                label={t("report.campus")}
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

              <Select
                id="report-category"
                label={t("report.category")}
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
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-navy-900">
              {t("report.stepDetails")}
            </span>
            <Input
              id="report-title"
              label={t("report.title")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="General title (no serial numbers or PII)"
              minLength={3}
              required
            />

            <Textarea
              id="report-description"
              label={t("report.publicDesc")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="General appearance without serial numbers or personal identifiers."
              minLength={10}
              rows={3}
              required
            />

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4">
              <Textarea
                id="report-private-features"
                label={t("report.privateFeatures")}
                hint="Used for smart matching and Admin ownership verification only."
                value={distinguishingFeatures}
                onChange={(e) => setDistinguishingFeatures(e.target.value)}
                rows={3}
              />
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-navy-900">
              {t("report.stepLocation")}
            </span>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input
                id="report-location"
                label={t("report.location")}
                value={approximateLocation}
                onChange={(e) => setApproximateLocation(e.target.value)}
                placeholder="e.g. Main Library Ground Floor"
                minLength={2}
                required
              />

              <Input
                id="report-date"
                label={t("report.eventDate")}
                type="datetime-local"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-700" htmlFor="report-photo-file">
              Upload Item Photo (JPEG, PNG, WebP — Cloudinary Signed Upload)
            </label>
            <input
              id="report-photo-file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploadingPhoto}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file || !accessToken) return;
                setUploadingPhoto(true);
                setError(null);
                try {
                  const sig = await fetchUploadSignature(accessToken);
                  if (!sig.configured || !sig.cloud_name || !sig.api_key || !sig.signature) {
                    setError("Cloudinary upload is not configured in this environment. You may paste a validated HTTPS image URL below.");
                    return;
                  }
                  const form = new FormData();
                  form.append("file", file);
                  form.append("api_key", sig.api_key);
                  form.append("timestamp", String(sig.timestamp));
                  form.append("signature", sig.signature);
                  form.append("folder", sig.folder);
                  const upRes = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloud_name}/image/upload`, {
                    method: "POST",
                    body: form,
                  });
                  const upData = (await upRes.json()) as { secure_url?: string; error?: { message?: string } };
                  if (!upRes.ok || !upData.secure_url) {
                    throw new Error(upData.error?.message ?? "Cloudinary upload failed.");
                  }
                  setPhotoUrl(upData.secure_url);
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : "Photo upload failed.");
                } finally {
                  setUploadingPhoto(false);
                }
              }}
              className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-electric-600 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            <Input
              id="report-photo-url"
              label="Or Public Photo URL (Optional — Validated HTTPS Image)"
              type="url"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://res.cloudinary.com/..."
            />
            {photoUrl.trim() && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <img
                  src={photoUrl.trim()}
                  alt="Upload preview"
                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                />
                <span className="text-xs text-slate-600">Photo preview attached to public listing</span>
              </div>
            )}
          </div>

          <Button type="submit" disabled={submitting || !campusId || !categoryId} className="w-full sm:w-auto">
            {submitting ? "Submitting..." : t("action.submit")}
          </Button>
        </form>
      </Card>
    </div>
  );
}
