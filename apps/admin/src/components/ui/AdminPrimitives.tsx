import type { ButtonHTMLAttributes, ReactNode } from "react";

type Tone = "emerald" | "amber" | "crimson" | "indigo" | "slate";

const TONE_CLASSES: Record<Tone, string> = {
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  crimson: "bg-red-50 text-red-700 border-red-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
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
  variant?: "primary" | "secondary";
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const base =
    variant === "primary"
      ? "bg-gradient-to-r from-electric-600 to-blue-600 text-white hover:from-electric-700 hover:to-blue-700 shadow-sm shadow-electric-600/20"
      : "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50";
  return (
    <button
      type={type}
      className={`inline-flex min-h-[40px] items-center justify-center rounded-xl px-4 py-2 text-xs font-semibold transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-600 disabled:opacity-50 ${base} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function DataTable({
  headers,
  emptyMessage,
}: {
  headers: string[];
  emptyMessage: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-3 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={headers.length} className="px-3 py-8 text-center text-xs text-slate-500">
              {emptyMessage}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
