import * as React from "react";

/** Title + description + body + optional footer, used by every auth page. */
export function AuthCard({ title, description, children, footer }: {
  title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <div className="w-full">
      <div className="glass rounded-3xl p-6 sm:p-8">
        <div className="mb-7">
          <h2 className="text-2xl leading-tight sm:text-[1.75rem]">{title}</h2>
          {description && <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {children}
        {footer && <div className="mt-6 border-t border-white/10 pt-5 text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  );
}

/** Normalize a Next.js searchParams value to a single string. */
export const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
