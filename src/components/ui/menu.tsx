"use client";
import * as M from "@radix-ui/react-dropdown-menu";
import * as React from "react";
import { cn } from "@/lib/utils";

export const Menu = M.Root;
export const MenuTrigger = M.Trigger;
export const MenuContent = ({ className, align = "end", ...p }: React.ComponentProps<typeof M.Content>) => (
  <M.Portal>
    <M.Content align={align} sideOffset={6} className={cn("z-50 min-w-44 rounded-lg border border-border bg-surface p-1 shadow-md data-[state=open]:animate-fade-in", className)} {...p} />
  </M.Portal>
);
export const MenuItem = ({ className, destructive, ...p }: React.ComponentProps<typeof M.Item> & { destructive?: boolean }) => (
  <M.Item
    className={cn(
      "flex cursor-default select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[highlighted]:bg-muted [&_svg]:size-4 [&_svg]:text-muted-foreground",
      destructive && "text-danger [&_svg]:text-danger data-[highlighted]:bg-danger-soft",
      className,
    )}
    {...p}
  />
);
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-border" />;
export const MenuLabel = ({ className, ...p }: React.ComponentProps<typeof M.Label>) => <M.Label className={cn("px-2.5 py-1.5 text-xs text-muted-foreground", className)} {...p} />;
