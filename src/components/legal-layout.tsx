import type { ReactNode } from "react";

export function LegalLayout({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Legal</p>
      <h1 className="mt-3 text-4xl font-medium tracking-tight">{title}</h1>
      <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">{updated}</p>
      <div className="mt-10 space-y-5 text-base leading-relaxed text-foreground/85 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-medium [&_h2]:text-foreground">
        {children}
      </div>
    </div>
  );
}