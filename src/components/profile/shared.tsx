"use client";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

/** Reorder / edit / delete controls shown on every profile list item. */
export function ItemActions({
  label,
  index,
  count,
  onMove,
  onEdit,
  onDelete,
  deleteTitle,
  deleteDescription,
  reordering,
}: {
  label: string;
  index: number;
  count: number;
  onMove?: (dir: -1 | 1) => void;
  onEdit: () => void;
  onDelete: () => Promise<unknown>;
  deleteTitle: string;
  deleteDescription: string;
  reordering?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {onMove && count > 1 && (
        <>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} up`} title="Move up" disabled={index === 0 || reordering} onClick={() => onMove(-1)}>
            <ArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Move ${label} down`} title="Move down" disabled={index === count - 1 || reordering} onClick={() => onMove(1)}>
            <ArrowDown />
          </Button>
        </>
      )}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${label}`} title="Edit" onClick={onEdit}>
        <Pencil />
      </Button>
      <ConfirmDialog
        title={deleteTitle}
        description={deleteDescription}
        onConfirm={onDelete}
        trigger={
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${label}`} title="Delete" className="hover:bg-danger-soft hover:text-danger">
            <Trash2 />
          </Button>
        }
      />
    </div>
  );
}

/** Footer for dialog forms; sticks to the bottom of the scrolling dialog body. */
export function DialogFormFooter({ pending, onCancel, submitLabel }: { pending: boolean; onCancel: () => void; submitLabel: string }) {
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 mt-6 flex flex-col-reverse gap-2 border-t border-border bg-surface px-5 py-3 sm:flex-row sm:justify-end">
      <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" loading={pending}>
        {submitLabel}
      </Button>
    </div>
  );
}

/** General (non-field) server error inside a form. */
export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return <Alert tone="danger" className="mb-4">{message}</Alert>;
}

/** Small section label used inside cards and forms. */
export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-sm font-medium text-muted-foreground", className)}>{children}</p>;
}

/** Bullet list for responsibilities / achievements / features / outcomes. */
export function BulletList({ items, icon: Icon }: { items: string[]; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm leading-relaxed text-foreground/90">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          {Icon ? <Icon className="mt-1 size-3.5 shrink-0 text-success" aria-hidden /> : <span className="mt-2 size-1.5 shrink-0 rounded-full bg-border-strong" aria-hidden />}
          <span className="min-w-0 break-words">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Technology chips. */
export function TechChips({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Technologies">
      {items.map((t) => (
        <li key={t} className="rounded-md border border-border bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-foreground/80">
          {t}
        </li>
      ))}
    </ul>
  );
}
