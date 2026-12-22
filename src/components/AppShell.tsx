"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckSquare,
  Command,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Zap,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { AuthScreen } from "./AuthScreen";
import { AlarmMonitor } from "./AlarmMonitor";
import { NotificationCenter } from "./NotificationCenter";
import { QuickCaptureModal } from "./QuickCaptureModal";
import { useTheme } from "./ThemeProvider";
import { useToast } from "./ToastProvider";
import { registerActionHubSW } from "@/lib/push-client";
import { unlockAlarmAudio } from "@/lib/alarm-sound";

const NAV_ITEMS = [
  { href: "/", label: "Today", icon: LayoutDashboard },
  { href: "/jobs", label: "Job Inbox", icon: Briefcase },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings & Push", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, triggerRefresh } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();
  const pathname = usePathname();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  // Register Service Worker for PWA & Web Push, and unlock Web Audio on first tap
  useEffect(() => {
    registerActionHubSW();
    const unlockOnce = () => {
      unlockAlarmAudio();
      window.removeEventListener("pointerdown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    return () => window.removeEventListener("pointerdown", unlockOnce);
  }, []);

  // Global keyboard shortcut: Cmd/Ctrl + K opens Quick Capture
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCaptureOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
          <div className="w-4 h-4 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
          Loading ActionHub...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  async function handleResetDemo() {
    setResettingDemo(true);
    try {
      const res = await fetch("/api/auth/demo?reset=true", { method: "POST" });
      if (res.ok) {
        toast("Demo workspace reset to initial sample data", "success");
        triggerRefresh();
      }
    } finally {
      setResettingDemo(false);
    }
  }

  function toggleTheme() {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
    fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => {});
  }

  const currentTitle =
    NAV_ITEMS.find((item) => item.href === pathname)?.label || "ActionHub";

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] z-30">
        <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border-subtle)]">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 text-white">
              <Zap className="w-4 h-4" />
            </span>
            <span className="text-sm">ActionHub</span>
          </Link>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)]">
            IST
          </span>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition"
          >
            <span className="flex items-center gap-2">
              <Plus className="w-3.5 h-3.5" />
              Quick Capture
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] opacity-85 font-mono bg-white/15 px-1.5 py-0.5 rounded">
              <Command className="w-2.5 h-2.5" />K
            </span>
          </button>
        </div>

        <nav className="flex-1 px-2.5 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60"
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    active ? "text-indigo-500" : "text-[var(--text-muted)]"
                  }`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between px-1">
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{user.name}</p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {user.isDemo ? "Demo Sandbox" : user.email}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                title="Toggle theme"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--bg-elevated)]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/85 backdrop-blur-md pt-safe">
          <div className="h-14 px-4 md:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link href="/" className="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-lg bg-indigo-600 text-white shrink-0">
                <Zap className="w-4 h-4" />
              </Link>
              <h2 className="text-sm font-semibold truncate">{currentTitle}</h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCaptureOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] transition"
              >
                <Plus className="w-3.5 h-3.5 text-indigo-500" />
                <span className="hidden sm:inline">Capture</span>
              </button>
              <NotificationCenter />
              <Link
                href="/settings"
                className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4 text-[var(--text-secondary)]" />
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                aria-label="Toggle theme"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="w-4 h-4 text-[var(--text-secondary)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--text-secondary)]" />
                )}
              </button>
            </div>
          </div>
        </header>

        {user.isDemo && (
          <div className="bg-indigo-600/12 border-b border-indigo-500/20 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-indigo-600 dark:text-indigo-300 font-medium">
              Demo Mode — Exploring isolated sample data. Changes won&apos;t affect a personal account.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resettingDemo}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] text-[11px]"
              >
                <RotateCcw className="w-3 h-3" />
                {resettingDemo ? "Resetting..." : "Reset Demo"}
              </button>
              <button
                type="button"
                onClick={logout}
                className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[11px] hover:bg-indigo-500"
              >
                Exit Demo
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 py-5 md:px-8 md:py-6 pb-24 md:pb-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (iPhone 15 ergonomic navigation) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-5 items-center h-14 px-1">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] py-1 ${
              pathname === "/"
                ? "text-indigo-500 font-medium"
                : "text-[var(--text-muted)]"
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Today</span>
          </Link>
          <Link
            href="/jobs"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] py-1 ${
              pathname === "/jobs"
                ? "text-indigo-500 font-medium"
                : "text-[var(--text-muted)]"
            }`}
          >
            <Briefcase className="w-5 h-5" />
            <span>Jobs</span>
          </Link>
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="w-11 h-11 rounded-full bg-indigo-600 text-white shadow-md flex items-center justify-center active:scale-95 transition"
              aria-label="Quick Capture"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
          <Link
            href="/tasks"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] py-1 ${
              pathname === "/tasks"
                ? "text-indigo-500 font-medium"
                : "text-[var(--text-muted)]"
            }`}
          >
            <CheckSquare className="w-5 h-5" />
            <span>Tasks</span>
          </Link>
          <Link
            href="/calendar"
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] py-1 ${
              pathname === "/calendar"
                ? "text-indigo-500 font-medium"
                : "text-[var(--text-muted)]"
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span>Calendar</span>
          </Link>
        </div>
      </nav>

      <QuickCaptureModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
      />
      <AlarmMonitor />
    </div>
  );
}
