"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Briefcase,
  CalendarDays,
  CheckSquare,
  Home,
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
  { href: "/", label: "Today", icon: Home },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Stats", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, triggerRefresh } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { toast } = useToast();
  const pathname = usePathname();
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureDefaultTab, setCaptureDefaultTab] = useState<"task" | "job">("job");
  const [resettingDemo, setResettingDemo] = useState(false);

  useEffect(() => {
    registerActionHubSW();
    const unlockOnce = () => {
      unlockAlarmAudio();
      window.removeEventListener("pointerdown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    return () => window.removeEventListener("pointerdown", unlockOnce);
  }, []);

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

  useEffect(() => {
    const onOpenCapture = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: "task" | "job" }>).detail;
      if (detail?.tab) setCaptureDefaultTab(detail.tab);
      setCaptureOpen(true);
    };
    window.addEventListener("actionhub:open-capture", onOpenCapture);
    return () => window.removeEventListener("actionhub:open-capture", onOpenCapture);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <div className="flex items-center gap-3 text-base text-[var(--text-secondary)]">
          <div className="w-5 h-5 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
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
        toast("Demo workspace reset", "success");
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
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[var(--border-subtle)]">
          <Link href="/" className="flex items-center gap-3 font-semibold tracking-tight">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-600 text-white">
              <Zap className="w-5 h-5" />
            </span>
            <span className="text-base">ActionHub</span>
          </Link>
        </div>

        <div className="p-4">
          <button
            type="button"
            onClick={() => {
              setCaptureDefaultTab("job");
              setCaptureOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition"
          >
            <Plus className="w-5 h-5" />
            Quick Add
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm transition ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60"
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    active ? "text-indigo-500" : "text-[var(--text-muted)]"
                  }`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{user.name}</p>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {user.isDemo ? "Demo Mode" : user.email}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleTheme}
              title="Toggle theme"
              className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              className="p-2 rounded-xl text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--bg-elevated)]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        {/* Clean Minimal Sticky Top Header */}
        <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/90 backdrop-blur-md pt-safe">
          <div className="h-14 px-4 md:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-xl bg-indigo-600 text-white shrink-0"
              >
                <Zap className="w-4 h-4" />
              </Link>
              <h2 className="text-base font-semibold tracking-tight truncate">
                {currentTitle}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <NotificationCenter />
              <Link
                href="/settings"
                className={`md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border transition ${
                  pathname === "/settings"
                    ? "border-indigo-500 bg-indigo-500/10 text-indigo-500"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
                aria-label="Settings"
              >
                <Settings className="w-5 h-5" />
              </Link>
            </div>
          </div>
        </header>

        {user.isDemo && (
          <div className="bg-indigo-600/10 border-b border-indigo-500/20 px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-indigo-600 dark:text-indigo-300 font-medium">
              Demo Mode — Sample data only
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resettingDemo}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
              >
                <RotateCcw className="w-3 h-3" />
                {resettingDemo ? "Resetting..." : "Reset"}
              </button>
              <button
                type="button"
                onClick={logout}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs"
              >
                Exit Demo
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 py-5 md:px-8 md:py-7 pb-28 md:pb-12 max-w-4xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar with Large Clear Icons */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe">
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] py-1 ${
              pathname === "/"
                ? "text-indigo-500 font-semibold"
                : "text-[var(--text-muted)]"
            }`}
          >
            <Home className="w-6 h-6" />
            <span>Today</span>
          </Link>
          <Link
            href="/jobs"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] py-1 ${
              pathname === "/jobs"
                ? "text-indigo-500 font-semibold"
                : "text-[var(--text-muted)]"
            }`}
          >
            <Briefcase className="w-6 h-6" />
            <span>Jobs</span>
          </Link>
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                setCaptureDefaultTab("job");
                setCaptureOpen(true);
              }}
              className="w-13 h-13 -mt-3 rounded-2xl bg-indigo-600 text-white shadow-lg flex items-center justify-center active:scale-95 transition"
              aria-label="Quick Add"
            >
              <Plus className="w-7 h-7" />
            </button>
          </div>
          <Link
            href="/tasks"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] py-1 ${
              pathname === "/tasks"
                ? "text-indigo-500 font-semibold"
                : "text-[var(--text-muted)]"
            }`}
          >
            <CheckSquare className="w-6 h-6" />
            <span>Tasks</span>
          </Link>
          <Link
            href="/calendar"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] py-1 ${
              pathname === "/calendar"
                ? "text-indigo-500 font-semibold"
                : "text-[var(--text-muted)]"
            }`}
          >
            <CalendarDays className="w-6 h-6" />
            <span>Calendar</span>
          </Link>
        </div>
      </nav>

      {captureOpen && (
        <QuickCaptureModal
          open={captureOpen}
          defaultTab={captureDefaultTab}
          onClose={() => setCaptureOpen(false)}
        />
      )}
      <AlarmMonitor />
    </div>
  );
}
