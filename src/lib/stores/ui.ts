"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "light" | "dark" | "system";
interface UiState {
  theme: Theme;
  sidebarOpen: boolean; // mobile drawer
  setTheme: (t: Theme) => void;
  setSidebarOpen: (o: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: "system",
      sidebarOpen: false,
      setTheme: (theme) => set({ theme }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
    }),
    { name: "cl-ui", partialize: (s) => ({ theme: s.theme }) },
  ),
);
