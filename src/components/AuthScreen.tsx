"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Lock, Sparkles, Zap } from "lucide-react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastProvider";

export function AuthScreen() {
  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login"
            ? { email, password }
            : { name, email, password, timezone: "Asia/Kolkata" }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      toast(
        mode === "login" ? "Welcome back to ActionHub" : "Personal workspace created",
        "success"
      );
      await refreshUser();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoMode() {
    setError("");
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      if (!res.ok) {
        setError("Failed to launch Demo Mode");
        return;
      }
      toast("Entered isolated Demo Workspace", "info");
      await refreshUser();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10 pt-safe bg-[var(--bg-app)] text-[var(--text-primary)]">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-indigo-600 text-white shadow-sm mb-1">
            <Zap className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">ActionHub</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Your personal command center for job links, deadlines, tasks, and iPhone push reminders.
          </p>
        </div>

        <div className="surface-card rounded-2xl p-6 shadow-sm space-y-5">
          <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`py-2 rounded-md transition ${
                mode === "login"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
              }}
              className={`py-2 rounded-md transition ${
                mode === "register"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Koushik"
                  className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)] focus:outline-none focus:border-indigo-500"
              />
            </div>

            {error && (
              <div className="rounded-lg px-3 py-2 text-xs bg-rose-500/10 border border-rose-500/20 text-rose-500">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {submitting
                ? "Please wait..."
                : mode === "login"
                ? "Sign In to Personal Hub"
                : "Create Personal Workspace"}
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--border-subtle)]" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="bg-[var(--bg-surface)] px-2 text-[var(--text-muted)]">
                Or explore safely
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDemoMode}
            disabled={demoLoading}
            className="w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)] transition disabled:opacity-50"
          >
            <span className="flex items-center gap-2 font-medium">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              {demoLoading ? "Loading Demo Workspace..." : "Try Demo Mode"}
            </span>
            <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
          </button>

          <div className="text-[11px] text-[var(--text-muted)] flex items-start gap-2 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              Demo Mode uses a completely isolated sandbox with sample jobs & tasks. Your personal account starts clean.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
