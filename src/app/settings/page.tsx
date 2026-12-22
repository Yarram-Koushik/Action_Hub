"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Copy,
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
import { formatInTz } from "@/lib/timezone";

interface PushSubRecord {
  id: string;
  endpoint: string;
  deviceLabel: string | null;
  isActive: boolean;
  lastSuccessAt: string | null;
  lastError: string | null;
  createdAt: string;
}

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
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

  // User settings form
  const [name, setName] = useState(user?.name || "");
  const [timezone, setTimezone] = useState(user?.timezone || "Asia/Kolkata");
  const [followupHours, setFollowupHours] = useState(
    user?.overdueFollowupHours ?? 4
  );
  const [maxFollowups, setMaxFollowups] = useState(
    user?.maxOverdueFollowups ?? 5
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
      toast("Push notifications enabled for this device!", "success");
      await loadSubs();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to enable notifications",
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
        data.ok
          ? "Test push sent! Check your device notifications."
          : "Push attempted with delivery errors — see device status.",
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
          maxOverdueFollowups: Number(maxFollowups),
          theme,
        }),
      });
      if (res.ok) {
        toast("Preferences saved", "success");
        await refreshUser();
      } else {
        toast("Failed to save preferences", "error");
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
      toast("Shortcut token regenerated", "success");
      await refreshUser();
    }
  }

  function copyText(value: string, label: string) {
    navigator.clipboard.writeText(value);
    toast(`Copied ${label}`, "success");
  }

  const shortcutEndpoint = `${origin}/api/capture/shortcut`;
  const alarmsEndpoint = `${origin}/api/alarms/upcoming`;

  function handleToggleAlarmSound() {
    const next = !alarmSoundOn;
    setAlarmSoundOn(next);
    setAlarmSoundEnabled(next);
    if (next) {
      unlockAlarmAudio();
      playAlarmChimeOnce();
      toast("In-app repeating alarm sound enabled", "success");
    } else {
      toast("In-app repeating alarm sound muted", "info");
    }
  }

  function handleTestAlarmSound() {
    unlockAlarmAudio();
    const played = playAlarmChimeOnce();
    if (played) {
      toast("Playing alarm chime!", "info");
    } else {
      toast("Audio unavailable in this browser", "error");
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Settings, Push Notifications & iPhone 15 Setup
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Manage real Web Push devices, overdue follow-up rules, and iOS Shortcut capture.
        </p>
      </div>

      {/* Web Push Device Controls */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-500/12 text-indigo-500">
              <Bell className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Web Push Notifications</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Permission: <span className="font-mono">{permissionState}</span> ·
                Registered devices: <span className="font-mono">{subs.length}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEnablePush}
              disabled={subscribing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
            >
              <Bell className="w-3.5 h-3.5" />
              {subscribing ? "Enabling..." : "Enable Push on This Device"}
            </button>
            <button
              type="button"
              onClick={handleTestPush}
              disabled={testingPush}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {testingPush ? "Sending..." : "Send Test Push"}
            </button>
          </div>
        </div>

        {iosDevice && !standalone && (
          <div className="rounded-xl p-3 bg-amber-500/10 border border-amber-500/25 text-xs text-amber-600 dark:text-amber-300 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              You are viewing ActionHub in iOS Safari browser tab. On iOS 16.4+, Web Push ONLY works after you tap{" "}
              <strong>Share → Add to Home Screen</strong> and open ActionHub from your Home Screen icon.
            </span>
          </div>
        )}

        {!pushReady && !(iosDevice && !standalone) && (
          <div className="rounded-xl p-3 bg-zinc-500/10 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            This browser environment does not expose the Web Push API (e.g., insecure HTTP origin or unsupported browser). Use HTTPS in production or localhost on Desktop Chrome / installed iOS PWA.
          </div>
        )}

        {subs.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl">
            {subs.map((s) => (
              <div
                key={s.id}
                className="p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        s.isActive ? "text-emerald-500" : "text-rose-500"
                      }`}
                    />
                    <span className="font-medium">
                      {s.deviceLabel || "Web Device"}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)]">
                      {s.isActive ? "Active" : "Expired"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    Last success:{" "}
                    {s.lastSuccessAt
                      ? formatInTz(s.lastSuccessAt, "MMM d, h:mm a", timezone)
                      : "Pending first push"}
                    {s.lastError ? ` · Error: ${s.lastError}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveSub(s.id)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--bg-elevated)]"
                  title="Remove device"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Alarm Sound & Real iPhone Ringing Alarms */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-amber-500/12 text-amber-500">
              <AlarmClock className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">
                Alarm Sound &amp; Unmissable iPhone Alerts
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Repeating in-app alarm chime + iPhone Clock alarm sync so deadlines aren&apos;t ignored.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAlarmSound}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
                alarmSoundOn
                  ? "bg-indigo-600 text-white border-indigo-600"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {alarmSoundOn ? "In-App Alarm: ON" : "In-App Alarm: OFF"}
            </button>
            <button
              type="button"
              onClick={handleTestAlarmSound}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)] transition"
            >
              Test Alarm Chime
            </button>
          </div>
        </div>

        <div className="rounded-xl p-3.5 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-2">
          <p className="font-medium text-[var(--text-primary)]">
            How Alarm Sounds Work on Laptop vs. iPhone 15
          </p>
          <ul className="list-disc list-inside space-y-1 text-[11px] text-[var(--text-muted)]">
            <li>
              <strong>While ActionHub is open</strong> (on laptop or iPhone), due reminders trigger an <strong>on-screen Alarm Popup + repeating chime</strong> every 3.5 seconds until you tap <strong>Stop Alarm</strong> or <strong>Snooze</strong>.
            </li>
            <li>
              <strong>When iPhone is locked / closed</strong>, Apple restricts all web PWAs from playing custom or continuous alarm ringtones inside Web Push notifications (iOS always plays a single default notification chime).
            </li>
          </ul>
        </div>

        <div className="space-y-2 text-xs text-[var(--text-secondary)]">
          <p className="font-medium text-[var(--text-primary)]">
            Make iPhone 15 Actually Ring &amp; Stay Visible:
          </p>
          <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-[var(--text-muted)]">
            <li>
              <strong>Make ActionHub Banners Persistent:</strong> iPhone <strong>Settings → Notifications → ActionHub</strong> → set Banner Style to <strong>Persistent</strong> (stays on screen until swiped) and ensure <strong>Sounds</strong> is ON.
            </li>
            <li>
              <strong>Pick a Louder Default Alert Sound (iOS 17+):</strong> iPhone <strong>Settings → Sounds &amp; Haptics → Default Alerts</strong> → choose a louder, longer tone for PWA alerts.
            </li>
            <li>
              <strong>Auto-Create Real iPhone Clock Alarms (Rings even on Lock Screen):</strong> Use Apple <strong>Shortcuts → Automation</strong> (e.g. every day at 8:00 AM) with <strong>Get Contents of URL</strong> on your endpoint below → <strong>Repeat with Each</strong> item in <code className="font-mono">alarms</code> → <strong>Create Alarm</strong> at <code className="font-mono">time24</code> with label <code className="font-mono">label</code>.
            </li>
          </ol>

          <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block">
                Upcoming Alarms JSON Endpoint (Header: x-actionhub-token)
              </span>
              <code className="font-mono text-[11px] break-all text-[var(--text-primary)]">
                {alarmsEndpoint}
              </code>
            </div>
            <button
              type="button"
              onClick={() => copyText(alarmsEndpoint, "Alarms Endpoint")}
              className="inline-flex items-center gap-1 text-[11px] text-indigo-500 shrink-0"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
        </div>
      </section>

      {/* iPhone 15 Home Screen & Notification Guide */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-indigo-500" />
          <h2 className="text-sm font-semibold">
            iPhone 15 Installation & Push Notification Guide
          </h2>
        </div>
        <ol className="list-decimal list-inside space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
          <li>
            Deploy ActionHub over <strong>HTTPS</strong> (e.g. Vercel). Apple Push Notification service (APNs) requires HTTPS and will not deliver Web Push from plain HTTP LAN IPs.
          </li>
          <li>
            Open your ActionHub URL in <strong>Safari</strong> on your iPhone 15 (iOS 16.4 or newer; Chrome/Firefox on iOS cannot install push-capable Home Screen PWAs).
          </li>
          <li>
            Tap the <strong>Share</strong> icon (square with upward arrow) → scroll down and tap <strong>Add to Home Screen</strong> → tap <strong>Add</strong>.
          </li>
          <li>
            Close Safari and launch <strong>ActionHub from your iPhone Home Screen icon</strong> (standalone mode).
          </li>
          <li>
            Sign in, come to <strong>Settings &amp; Push</strong>, tap <strong>Enable Push on This Device</strong>, and tap <strong>Allow</strong> on the iOS system prompt, then tap <strong>Send Test Push</strong>.
          </li>
        </ol>
        <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] space-y-1">
          <p className="font-medium text-[var(--text-secondary)]">
            Important iOS Notification Limitations (Honest Expectations)
          </p>
          <p>
            iOS Web Push notifications respect your iPhone&apos;s Focus modes (Do Not Disturb, Work, Sleep), Scheduled Summary, and Low Power Mode. Web Push delivers standard banners/Lock Screen notifications — it cannot bypass Silent/Focus modes like a native critical alarm.
          </p>
        </div>
      </section>

      {/* iPhone Share Sheet Alternative: Apple Shortcut */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">
              Capture Links from iPhone Share Sheet (Apple Shortcut)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleRegenerateToken}
            className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-elevated)]"
          >
            <RefreshCw className="w-3 h-3" />
            Regenerate Token
          </button>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          iOS PWAs do not reliably support the Web Share Target API in Safari&apos;s native Share Sheet. The fastest, 100% reliable workaround on iPhone 15 is a 4-step <strong>Apple Shortcut</strong> pinned to your Share Sheet:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-muted)]">
                Shortcut POST Endpoint
              </span>
              <button
                type="button"
                onClick={() => copyText(shortcutEndpoint, "Endpoint URL")}
                className="inline-flex items-center gap-1 text-[11px] text-indigo-500"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <code className="block font-mono text-[11px] break-all text-[var(--text-primary)]">
              {shortcutEndpoint}
            </code>
          </div>

          <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 border border-[var(--border-subtle)] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--text-muted)]">
                Header: x-actionhub-token
              </span>
              <button
                type="button"
                onClick={() =>
                  copyText(user?.shortcutToken || "", "Shortcut Token")
                }
                className="inline-flex items-center gap-1 text-[11px] text-indigo-500"
              >
                <Copy className="w-3 h-3" /> Copy
              </button>
            </div>
            <code className="block font-mono text-[11px] break-all text-[var(--text-primary)]">
              {user?.shortcutToken}
            </code>
          </div>
        </div>

        <ol className="list-decimal list-inside space-y-1.5 text-xs text-[var(--text-secondary)]">
          <li>Open the <strong>Shortcuts</strong> app on iPhone → tap <strong>+</strong> → name it <strong>Save to ActionHub</strong>.</li>
          <li>Tap the (i) info icon → enable <strong>Show in Share Sheet</strong> (Accept: URLs, Text).</li>
          <li>Add action <strong>Ask for Input</strong> (optional note like &ldquo;Company name&rdquo;) or pass <strong>Shortcut Input</strong> directly.</li>
          <li>
            Add action <strong>Get Contents of URL</strong> → Method: <strong>POST</strong> → URL: above endpoint → Headers: <code className="font-mono">x-actionhub-token</code> → Request Body (JSON): <code className="font-mono">{`{"text": "[Shortcut Input]"}`}</code>.
          </li>
        </ol>
      </section>

      {/* Reminder Engine & Workspace Preferences */}
      <form
        onSubmit={handleSavePreferences}
        className="surface-card rounded-2xl p-5 space-y-4"
      >
        <h2 className="text-sm font-semibold">
          Workspace &amp; Overdue Follow-up Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Timezone
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
              <option value="Asia/Singapore">Asia/Singapore</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Overdue Follow-up Interval (Hours)
            </label>
            <input
              type="number"
              min={1}
              max={72}
              value={followupHours}
              onChange={(e) => setFollowupHours(Number(e.target.value))}
              className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Max Overdue Follow-ups per Task
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={maxFollowups}
              onChange={(e) => setMaxFollowups(Number(e.target.value))}
              className="w-full rounded-lg px-3 py-2 text-sm bg-[var(--bg-app)] border border-[var(--border-subtle)]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Appearance Theme
          </label>
          <div className="inline-flex p-1 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
            {(["system", "light", "dark"] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`px-3 py-1.5 rounded-lg capitalize transition ${
                  theme === mode
                    ? "bg-[var(--bg-surface)] font-medium shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-4 py-2 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
          >
            {savingSettings ? "Saving..." : "Save Preferences"}
          </button>
        </div>
      </form>
    </div>
  );
}
