"use client";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import * as React from "react";
import { COMPONENT_KEYS, COMPONENT_META } from "@/components/analysis/meta";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { DEFAULT_WEIGHTS, type Weights } from "@/server/matching/engine";

export const isDefaultWeights = (w: Weights) => COMPONENT_KEYS.every((k) => w[k] === DEFAULT_WEIGHTS[k]);

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));

export function WeightsDialog({ value, onChange }: { value: Weights; onChange: (w: Weights) => void }) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<Weights>(value);
  const sum = COMPONENT_KEYS.reduce((a, k) => a + draft[k], 0);
  const custom = !isDefaultWeights(value);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setDraft(value);
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="secondary">
          <SlidersHorizontal /> Scoring weights
          {custom && <span className="rounded bg-primary-soft px-1.5 text-[11px] text-primary-soft-foreground">Custom</span>}
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Scoring weights"
        description="How much each component counts toward the overall match score. Weights are normalized, so only their proportions matter. Components the JD doesn't cover are skipped automatically."
      >
        <div className="flex flex-col gap-5">
          {COMPONENT_KEYS.map((k) => {
            const share = sum > 0 ? (draft[k] / sum) * 100 : 0;
            const id = `w-${k}`;
            return (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_72px_56px] items-center gap-x-3 gap-y-1.5">
                <label htmlFor={id} className="text-[13px] font-medium">
                  {COMPONENT_META[k].label}
                  <span className="block text-xs font-normal text-muted-foreground">{COMPONENT_META[k].description}</span>
                </label>
                <Input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: clamp(e.target.valueAsNumber) })}
                  className="text-right tabular-nums"
                />
                <span className="text-right text-[13px] font-medium tabular-nums text-muted-foreground" aria-live="polite" aria-label={`${COMPONENT_META[k].label} share`}>
                  {share.toFixed(0)}%
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={draft[k]}
                  aria-label={`${COMPONENT_META[k].label} weight`}
                  onChange={(e) => setDraft({ ...draft, [k]: clamp(e.target.valueAsNumber) })}
                  className="col-span-3 h-1.5 w-full cursor-pointer accent-[var(--primary)]"
                />
              </div>
            );
          })}

          {sum === 0 && <Alert tone="danger">At least one weight must be above 0.</Alert>}

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(DEFAULT_WEIGHTS)}>
              <RotateCcw /> Reset to defaults (35/25/20/10/10)
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
              <Button
                type="button"
                disabled={sum === 0}
                onClick={() => {
                  onChange(draft);
                  setOpen(false);
                }}
              >
                Apply weights
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
