"use client";
import { LogOut, Menu as MenuIcon, Monitor, Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useUi } from "@/lib/stores/ui";
import { logoutAction } from "@/server/actions/auth";

export function Topbar({ user }: { user: { name: string; email: string } }) {
  const { theme, setTheme, setSidebarOpen } = useUi();
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  const ThemeIcon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6 lg:px-10">
      <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
        <MenuIcon />
      </Button>
      <div className="flex-1" />
      <Menu>
        <MenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Theme"><ThemeIcon /></Button>
        </MenuTrigger>
        <MenuContent className="min-w-36">
          <MenuItem onSelect={() => setTheme("light")}><Sun /> Light</MenuItem>
          <MenuItem onSelect={() => setTheme("dark")}><Moon /> Dark</MenuItem>
          <MenuItem onSelect={() => setTheme("system")}><Monitor /> System</MenuItem>
        </MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger asChild>
          <button className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-border-strong" aria-label={`${initials}, account menu`}>
            {initials}
          </button>
        </MenuTrigger>
        <MenuContent className="min-w-56">
          <MenuLabel>
            <span className="block font-medium text-foreground">{user.name}</span>
            <span className="block truncate">{user.email}</span>
          </MenuLabel>
          <MenuSeparator />
          <MenuItem asChild><Link href="/dashboard/settings"><Settings /> Settings</Link></MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => void logoutAction()}><LogOut /> Sign out</MenuItem>
        </MenuContent>
      </Menu>
    </header>
  );
}
