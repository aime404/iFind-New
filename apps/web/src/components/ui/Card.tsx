import type { ReactNode } from "react";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/80 bg-white/95 p-6 shadow-sm transition-shadow duration-200 ${className}`}
    >
      {children}
    </section>
  );
}
