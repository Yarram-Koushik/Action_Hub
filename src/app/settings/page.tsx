"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Copy,
  LogOut,
  RefreshCw,
  Send,
  Share2,
  Smartphone,
  Trash2,
  Volume2,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useTheme, type ThemeMode } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import {
  isIosDevice,
  isPushSupported,
  isStandalonePwa,
  subscribeDeviceToPush,
} from "@/lib/push-client";
import {
  isAlarmSoundEnabled,
  playAlarmChimeOnce,
  setAlarmSoundEnabled,
  unlockAlarmAudio,
} from "@/lib/alarm-sound";

interface PushSubRecord {
  id: string;
  deviceLabel: string | null;
  isActive: boolean;
}

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [subs, setSubs] = useState<PushSubRecord[]>([]);
  const [clientEnv, setClientEnv] = useState({
    origin: "",
    pushReady: false,
    iosDevice: false,
    standalone: false,
    permissionState: "default",
  });
  const [subscribing, setSubscribing] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [alarmSoundOn, setAlarmSoundOn] = useState(true);

  const [openGuide, setOpenGuide] = useState<"ios" | "clock" | "shortcut" | null>(
    null
  );

  // User preferences
  const [name, setName] = useState(user?.name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "Asia/Kolkata");
  const [followupHours, setFollowupHours] = useState(
    user?.overdueFollowupHours ?? 4
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const loadSubs = useCallback(async () => {
    const res = await fetch("/api/push/subscriptions", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setSubs(data.subscriptions || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setClientEnv({
        origin: window.location.origin,
        pushReady: isPushSupported(),
        iosDevice: isIosDevice(),
        standalone: isStandalonePwa(),
        permissionState:
          typeof Notification !== "undefined" ? Notification.permission : "default",
      });
      setAlarmSoundOn(isAlarmSoundEnabled());
    });

    fetch("/api/push/subscriptions", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setSubs(data.subscriptions || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const { origin, pushReady, iosDevice, standalone, permissionState } = clientEnv;

  async function handleEnablePush() {
    setSubscribing(true);
    try {
      await subscribeDeviceToPush();
      setClientEnv((prev) => ({
        ...prev,
        permissionState: Notification.permission,
      }));
      toast("Push notifications enabled!", "success");
      await loadSubs();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not enable push",
        "error"
      );
    } finally {
      setSubscribing(false);
    }
  }

  async function handleTestPush() {
    setTestingPush(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Test push failed", "error");
        return;
      }
      toast(
        data.ok ? "Test notification sent!" : "Check device status",
        data.ok ? "success" : "error"
      );
      await loadSubs();
    } finally {
      setTestingPush(false);
    }
  }

  async function handleRemoveSub(id: string) {
    const res = await fetch(`/api/push/subscriptions?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast("Device removed", "info");
      await loadSubs();
    }
  }

  function handleToggleAlarmSound() {
    const next = !alarmSoundOn;
    setAlarmSoundOn(next);
    setAlarmSoundEnabled(next);
    if (next) {
      unlockAlarmAudio();
      playAlarmChimeOnce();
      toast("Alarm sound ON", "success");
    } else {
      toast("Alarm sound OFF", "info");
    }
  }

  function handleTestAlarmSound() {
    unlockAlarmAudio();
    if (playAlarmChimeOnce()) {
      toast("Playing alarm chime!", "info");
    } else {
      toast("Audio unavailable", "error");
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          timezone,
          overdueFollowupHours: Number(followupHours),
          theme,
        }),
      });
      if (res.ok) {
        toast("Saved!", "success");
        await refreshUser();
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleRegenerateToken() {
    const res = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regenerateShortcutToken: true }),
    });
    if (res.ok) {
      toast("Token updated", "success");
      await refreshUser();
    }
  }

  function copyText(value: string, label: string) {
    navigator.clipboard.writeText(value);
    toast(`Copied ${label}`, "success");
  }

  const shortcutEndpoint = `${origin}/api/capture/shortcut`;
  const alarmsEndpoint = `${origin}/api/alarms/upcoming`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Push alerts, alarm chime &amp; iPhone setup
        </p>
      </div>

      {/* Card 1: Notifications & Alarm Chime */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Notifications &amp; Sound</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Status: <span className="font-mono">{permissionState}</span> ·{" "}
              {subs.length} device{subs.length === 1 ? "" : "s"} connected
            </p>
          </div>
        </div>

        {iosDevice && !standalone && (
          <div className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              In Safari, tap <strong>Share → Add to Home Screen</strong> first, then open ActionHub from your Home Screen icon to enable push.
            </span>
          </div>
        )}

        {!pushReady && !(iosDevice && !standalone) && (
          <p className="text-xs text-[var(--text-muted)]">
            Push works on HTTPS (desktop browsers and installed iPhone Home Screen app).
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleEnablePush}
            disabled={subscribing}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
          >
            <Bell className="w-4 h-4" />
            {subscribing ? "Enabling..." : "Enable Push on This Device"}
          </button>

          <button
            type="button"
            onClick={handleTestPush}
            disabled={testingPush}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-elevated)] transition disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {testingPush ? "Sending..." : "Send Test Notification"}
          </button>

          <button
            type="button"
            onClick={handleToggleAlarmSound}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-semibold border transition ${
              alarmSoundOn
                ? "bg-emerald-600/12 border-emerald-500/30 text-emerald-500"
                : "border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]"
            }`}
          >
            <Volume2 className="w-4 h-4" />
            In-App Alarm Chime: {alarmSoundOn ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={handleTestAlarmSound}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-elevated)] transition"
          >
            <AlarmClock className="w-4 h-4 text-amber-500" />
            Test Alarm Sound
          </button>
        </div>

        {subs.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)]">
            {subs.map((s) => (
              <div
                key={s.id}
                className="px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      s.isActive ? "text-emerald-500" : "text-rose-500"
                    }`}
                  />
                  {s.deviceLabel || "Connected Device"}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveSub(s.id)}
                  className="p-1.5 text-[var(--text-muted)] hover:text-rose-500"
                  aria-label="Remove device"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Card 2: Collapsible iPhone Setup Guides (Clean by default!) */}
      <section className="surface-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        {/* Guide 1: iPhone Install */}
        <div>
          <button
            type="button"
            onClick={() => setOpenGuide(openGuide === "ios" ? null : "ios")}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-indigo-500" />
              <span>
                <span className="block text-sm font-semibold">
                  iPhone 15 Home Screen Setup
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Install as an app &amp; turn on Persistent banners
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                openGuide === "ios" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "ios" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-2">
              <ol className="list-decimal list-inside space-y-1.5">
                <li>
                  Open this link in <strong>Safari</strong> → tap <strong>Share → Add to Home Screen</strong>.
                </li>
                <li>
                  Open ActionHub from your Home Screen icon and tap <strong>Enable Push on This Device</strong>.
                </li>
                <li>
                  For louder, sticky alerts: iPhone <strong>Settings → Notifications → ActionHub</strong> → Banner Style: <strong>Persistent</strong>, Sounds: <strong>ON</strong>.
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Guide 2: Real iPhone Clock Alarms */}
        <div>
          <button
            type="button"
            onClick={() => setOpenGuide(openGuide === "clock" ? null : "clock")}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <AlarmClock className="w-5 h-5 text-amber-500" />
              <span>
                <span className="block text-sm font-semibold">
                  Ring Real iPhone Clock Alarms
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Sync deadlines to Apple Clock so it rings even when locked
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                openGuide === "clock" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "clock" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-3">
              <p className="text-[var(--text-muted)]">
                Apple only lets the built-in Clock app ring continuously on a locked iPhone. Use a 3-step Apple Shortcut (Get Contents of URL → Repeat with Each `alarms` → Create Alarm at `time24` with `label`):
              </p>
              <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 flex items-center justify-between gap-2">
                <code className="font-mono text-[11px] break-all">
                  {alarmsEndpoint}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(alarmsEndpoint, "Alarms Endpoint")}
                  className="text-indigo-500 shrink-0 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              </div>
              <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 flex items-center justify-between gap-2">
                <code className="font-mono text-[11px] break-all">
                  x-actionhub-token: {user?.shortcutToken}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(user?.shortcutToken || "", "Token")}
                  className="text-indigo-500 shrink-0 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Guide 3: Share Sheet Shortcut */}
        <div>
          <button
            type="button"
            onClick={() =>
              setOpenGuide(openGuide === "shortcut" ? null : "shortcut")
            }
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <Share2 className="w-5 h-5 text-emerald-500" />
              <span>
                <span className="block text-sm font-semibold">
                  Save Links from Instagram / WhatsApp Share
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  One-tap iOS Share Sheet Shortcut setup
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
                openGuide === "shortcut" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "shortcut" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-3">
              <p className="text-[var(--text-muted)]">
                Create a Shortcut with &ldquo;Show in Share Sheet&rdquo; → <strong>Get Contents of URL</strong> (POST JSON <code className="font-mono">{`{"text":"[Shortcut Input]"}`}</code>):
              </p>
              <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 flex items-center justify-between gap-2">
                <code className="font-mono text-[11px] break-all">
                  {shortcutEndpoint}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(shortcutEndpoint, "Shortcut URL")}
                  className="text-indigo-500 shrink-0 inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Need a fresh token?
                </span>
                <button
                  type="button"
                  onClick={handleRegenerateToken}
                  className="inline-flex items-center gap-1 text-[11px] text-indigo-500"
                >
                  <RefreshCw className="w-3 h-3" /> Regenerate Token
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Card 3: Simple Profile & Theme */}
      <form
        onSubmit={handleSavePreferences}
        className="surface-card rounded-3xl p-5 space-y-4"
      >
        <h2 className="text-base font-semibold">Profile &amp; Theme</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Repeat overdue reminder every (hours)
          </label>
          <input
            type="number"
            min={1}
            max={72}
            value={followupHours}
            onChange={(e) => setFollowupHours(Number(e.target.value))}
            className="w-32 rounded-2xl px-3.5 py-2.5 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Theme
          </label>
          <div className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs max-w-xs">
            {(["system", "light", "dark"] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`py-2 rounded-xl capitalize transition ${
                  theme === mode
                    ? "bg-[var(--bg-surface)] font-semibold shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-medium text-rose-500 border border-rose-500/25 hover:bg-rose-500/10"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>

          <button
            type="submit"
            disabled={savingSettings}
            className="px-5 py-2.5 rounded-2xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
          >
            {savingSettings ? "Saving..." : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
