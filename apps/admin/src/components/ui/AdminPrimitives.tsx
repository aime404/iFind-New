import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

type Tone = "emerald" | "amber" | "crimson" | "indigo" | "slate";

const TONE_CLASSES: Record<Tone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  crimson: "bg-red-50 text-red-700 border-red-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
};

const STAT_ACCENT: Record<Tone, string> = {
  emerald: "border-l-4 border-l-emerald-500",
  amber: "border-l-4 border-l-amber-500",
  crimson: "border-l-4 border-l-rose-500",
  indigo: "border-l-4 border-l-electric-600",
  slate: "border-l-4 border-l-slate-300",
};

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-sm transition-shadow duration-200 ${className}`}
    >
      {children}
    </section>
  );
}

export function PageHero({
  badge,
  badgeTone = "indigo",
  title,
  subtitle,
  actions,
}: {
  badge: string;
  badgeTone?: "emerald" | "amber" | "indigo";
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  const badgeClasses =
    badgeTone === "amber"
      ? "border-amber-300/40 bg-amber-500/20 text-amber-100"
      : badgeTone === "emerald"
        ? "border-emerald-300/40 bg-emerald-500/20 text-emerald-100"
        : "border-blue-400/30 bg-white/10 text-blue-100";

  return (
    <section className="bg-hero-mesh rounded-3xl p-6 text-white shadow-xl shadow-navy-900/15 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider ${badgeClasses}`}
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {badge}
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{title}</h1>
          <p className="text-sm text-blue-100/90">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  tone = "slate",
  hint,
}: {
  label: string;
  value: number | string;
  tone?: Tone;
  hint?: string;
}) {
  return (
    <Card className={`${STAT_ACCENT[tone]} p-5`}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </Card>
  );
}

export function StatusBadge({ label, tone = "slate" }: { label: string; tone?: Tone }) {
  return (
    <span
      className={`inline-flex whitespace-nowrap items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  children,
  ...props
}: {
  variant?: "primary" | "secondary" | "danger" | "emerald" | "amber";
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const styles: Record<NonNullable<Parameters<typeof Button>[0]["variant"]>, string> = {
    primary:
      "bg-gradient-to-r from-electric-600 to-blue-600 text-white hover:from-electric-700 hover:to-blue-700 shadow-sm shadow-electric-600/20",
    secondary: "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50",
    danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-sm",
    emerald: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
    amber: "bg-amber-600 text-white hover:bg-amber-700 shadow-sm",
  };
  return (
    <button
      type={type}
      className={`inline-flex min-h-[38px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-600 disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 transition focus:outline-none focus:ring-2 focus:ring-electric-600 ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-[38px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 transition focus:outline-none focus:ring-2 focus:ring-electric-600 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function DataTable({
  headers,
  rows,
  emptyMessage,
}: {
  headers: string[];
  rows?: ReactNode[][];
  emptyMessage: string;
}) {
  if (!rows || rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200/80 bg-white">
        <div className="overflow-x-auto border-b border-slate-200 bg-slate-50/80">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-3.5 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          </table>
        </div>
        <div className="px-4 py-8 text-center text-xs text-slate-500">{emptyMessage}</div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
      <table className="w-full min-w-[600px] text-left text-xs">
        <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-3.5 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((cells, idx) => (
            <tr key={idx} className="transition hover:bg-slate-50/70">
              {cells.map((cell, cIdx) => (
                <td key={cIdx} className="px-3.5 py-3 align-middle text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
