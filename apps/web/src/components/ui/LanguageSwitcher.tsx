import { SUPPORTED_LOCALES, type Locale } from "@ifind/shared";
import { useLocale } from "../../i18n/LocaleContext";

export function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  return (
    <label className="inline-flex items-center gap-1.5 text-xs">
      <span className="sr-only">Language</span>
      <select
        aria-label="Language"
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
        className="rounded-lg border border-slate-700 bg-navy-800 px-2.5 py-1.5 text-xs font-semibold uppercase text-white focus:outline-none focus:ring-2 focus:ring-electric-600"
      >
        {SUPPORTED_LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {loc.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
}
