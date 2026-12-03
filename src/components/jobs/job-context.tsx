"use client";
import * as React from "react";

/** Shares "unsaved requirement edits" between the editor and header actions on the job page. */
const Ctx = React.createContext<{ dirty: boolean; setDirty: (d: boolean) => void }>({ dirty: false, setDirty: () => {} });

export function JobEditorProvider({ children }: { children: React.ReactNode }) {
  const [dirty, setDirty] = React.useState(false);
  React.useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);
  const value = React.useMemo(() => ({ dirty, setDirty }), [dirty]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useJobEditor = () => React.useContext(Ctx);
