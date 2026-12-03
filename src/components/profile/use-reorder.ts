"use client";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { reorderAction } from "@/server/actions/profile";

export type ReorderTable = "experiences" | "projects" | "education" | "certifications";

/** Optimistic move-up / move-down ordering persisted through reorderAction. */
export function useReorder<T extends { id: string }>(table: ReorderTable, items: T[]) {
  const [list, setList] = useOptimistic(items);
  const [pending, start] = useTransition();

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    [next[index], next[target]] = [next[target], next[index]];
    start(async () => {
      setList(next);
      const res = await reorderAction(table, { ids: next.map((x) => x.id) });
      if (!res.ok) toast.error(res.error.message);
    });
  };

  return { list, move, pending };
}
