"use client";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "./button";
import { Textarea } from "./input";

/** Editable list of bullet points (responsibilities, achievements, features...). */
export function ListInput({ id, value, onChange, placeholder, addLabel = "Add item", max = 30 }: {
  id: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; addLabel?: string; max?: number;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const focusLast = useRef(false);
  // After "Add item", move focus into the new row so typing goes there.
  useEffect(() => {
    if (!focusLast.current) return;
    focusLast.current = false;
    const areas = wrap.current?.querySelectorAll("textarea");
    areas?.[areas.length - 1]?.focus();
  }, [value.length]);
  const set = (i: number, v: string) => onChange(value.map((x, j) => (j === i ? v : x)));
  const move = (i: number, d: -1 | 1) => {
    const n = [...value];
    [n[i], n[i + d]] = [n[i + d], n[i]];
    onChange(n);
  };
  return (
    <div ref={wrap} className="flex flex-col gap-2" id={id}>
      {value.map((v, i) => (
        <div key={i} className="group flex items-start gap-2">
          <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-border-strong" aria-hidden />
          <Textarea aria-label={`${addLabel.replace(/^Add /, "")} ${i + 1}`} value={v} onChange={(e) => set(i, e.target.value)} placeholder={placeholder} className="min-h-9 resize-y py-1.5" rows={1} />
          <div className="flex shrink-0 gap-0.5 opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 /></Button>
          </div>
        </div>
      ))}
      {value.length < max && (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => {
            focusLast.current = true;
            onChange([...value, ""]);
          }}>
          <Plus /> {addLabel}
        </Button>
      )}
    </div>
  );
}
