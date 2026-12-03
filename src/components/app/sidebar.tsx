"use client";
import * as D from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Tooltip } from "@/components/ui/tooltip";
import { useUi } from "@/lib/stores/ui";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { NAV } from "./nav";

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const isActive = (href: string) => (href === "/dashboard" ? path === href : path === href || path.startsWith(`${href}/`));
  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {NAV.map((g, gi) => (
        <div key={gi}>
          {g.label && <p className="mb-1.5 px-3 text-xs font-medium text-chrome-muted">{g.label}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((it) => {
              const Icon = it.icon;
              const active = isActive(it.href);
              const cls = cn(
                "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors",
                active ? "bg-chrome-2 font-medium text-chrome-foreground" : "text-chrome-muted hover:bg-chrome-2/60 hover:text-chrome-foreground",
              );
              if (it.soon) {
                return (
                  <li key={it.href}>
                    <Tooltip content="This module is next on the build plan." side="right">
                      <span aria-disabled className={cn(cls, "cursor-not-allowed opacity-50 hover:bg-transparent hover:text-chrome-muted")}>
                        <Icon className="size-4" />
                        <span className="flex-1">{it.label}</span>
                        <span className="rounded border border-chrome-muted/40 px-1.5 text-[11px]">Soon</span>
                      </span>
                    </Tooltip>
                  </li>
                );
              }
              return (
                <li key={it.href}>
                  <Link href={it.href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cls}>
                    {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-1 rounded-r bg-highlight" />}
                    <Icon className={cn("size-4", active ? "text-highlight" : "text-chrome-muted group-hover:text-chrome-foreground")} />
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const { sidebarOpen, setSidebarOpen } = useUi();
  const path = usePathname();
  useEffect(() => setSidebarOpen(false), [path, setSidebarOpen]);
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col bg-chrome px-3 py-5 text-chrome-foreground lg:flex">
        <Logo href="/dashboard" tone="inverse" className="mb-8 px-3" />
        <div className="-mx-1 flex-1 overflow-y-auto px-1">
          <NavList />
        </div>
      </aside>
      <D.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-fade-in lg:hidden" />
          <D.Content className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-chrome px-3 py-5 text-chrome-foreground shadow-lg data-[state=open]:animate-fade-in lg:hidden">
            <D.Title className="sr-only">Navigation</D.Title>
            <D.Description className="sr-only">Main navigation</D.Description>
            <Logo href="/dashboard" tone="inverse" className="mb-8 px-3" />
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setSidebarOpen(false)} />
            </div>
          </D.Content>
        </D.Portal>
      </D.Root>
    </>
  );
}
