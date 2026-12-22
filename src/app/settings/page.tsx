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
  syncExistingPushSubscription,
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
  const [loadingSubs, setLoadingSubs] = useState(true);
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
  const [savingSettings, setSavingSettings] = useState(false);

  const loadSubs = useCallback(async () => {
    try {
      const res = await fetch("/api/push/subscriptions", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: PushSubRecord[] = data.subscriptions || [];
        setSubs(list);
        return list;
      }
    } finally {
      setLoadingSubs(false);
    }
    return [];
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

    loadSubs().then(async (list) => {
      if (!active) return;
      // If browser/iPhone already granted permission, auto-sync its push subscription to this account
      if (list.length === 0 && typeof Notification !== "undefined" && Notification.permission === "granted") {
        const synced = await syncExistingPushSubscription();
        if (synced && active) {
          await loadSubs();
        }
      }
    });

    return () => {
      active = false;
    };
  }, [loadSubs]);

  const { origin, pushReady, iosDevice, standalone } = clientEnv;
  const activeSubs = subs.filter((s) => s.isActive);
  const isConnected = activeSubs.length > 0;

  async function handleEnablePush() {
    setSubscribing(true);
    try {
      await subscribeDeviceToPush();
      setClientEnv((prev) => ({
        ...prev,
        permissionState: Notification.permission,
      }));
      toast("This device is now connected for notifications!", "success");
      await loadSubs();
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not enable notifications",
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
        toast(data.error || "Could not send test notification", "error");
        return;
      }
      toast(
        data.ok
          ? "Test notification sent! Check your iPhone banner."
          : "Notification delivery failed — try tapping Connect This Phone again.",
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
      toast("Device disconnected", "info");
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
      toast("In-app alarm sound ON", "success");
    } else {
      toast("In-app alarm sound OFF", "info");
    }
  }

  function handleTestAlarmSound() {
    unlockAlarmAudio();
    if (playAlarmChimeOnce()) {
      toast("Playing alarm sound!", "info");
    } else {
      toast("Audio unavailable in this browser", "error");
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
          Connect your phone for notifications &amp; alarm sounds
        </p>
      </div>

      {/* Card 1: Clear Step-by-Step Notification & Sound Controls */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isConnected
                  ? "bg-emerald-600 text-white"
                  : "bg-indigo-600 text-white"
              }`}
            >
              <Bell className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold">Phone Notifications</h2>
              <p className="text-xs text-[var(--text-muted)]">
                {loadingSubs
                  ? "Checking connection..."
                  : isConnected
                  ? `Connected (${activeSubs.length} device)`
                  : "Not connected on this device yet"}
              </p>
            </div>
          </div>

          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
              isConnected
                ? "bg-emerald-500/12 text-emerald-500 border-emerald-500/25"
                : "bg-amber-500/12 text-amber-500 border-amber-500/25"
            }`}
          >
            {isConnected ? "Active" : "Setup needed"}
          </span>
        </div>

        {iosDevice && !standalone && (
          <div className="rounded-2xl p-3.5 bg-amber-500/10 border border-amber-500/25 text-xs text-amber-500 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              In Safari, tap <strong>Share → Add to Home Screen</strong> first, then open ActionHub from your Home Screen icon to connect notifications.
            </span>
          </div>
        )}

        {!pushReady && !(iosDevice && !standalone) && (
          <p className="text-xs text-[var(--text-muted)]">
            Push notifications work on HTTPS (desktop browsers and installed iPhone Home Screen app).
          </p>
        )}

        {/* Step 1: Connect Device */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleEnablePush}
            disabled={subscribing}
            className={`w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl text-sm font-semibold transition disabled:opacity-50 ${
              isConnected
                ? "border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm"
            }`}
          >
            <Bell className="w-4 h-4" />
            {subscribing
              ? "Connecting..."
              : isConnected
              ? "Reconnect This Phone"
              : "1. Connect This Phone for Notifications"}
          </button>
          <p className="text-[11px] text-[var(--text-muted)] px-1">
            {isConnected
              ? "Your phone is linked. You will receive push alerts even when the app is closed."
              : "Tap above so ActionHub can send reminders to your lock screen."}
          </p>
        </div>

        {/* Step 2: Test Notification */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleTestPush}
            disabled={testingPush || !isConnected}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-elevated)] transition disabled:opacity-45"
          >
            <Send className="w-4 h-4 text-indigo-500" />
            {testingPush ? "Sending..." : "2. Send Test Notification"}
          </button>
          <p className="text-[11px] text-[var(--text-muted)] px-1">
            Sends a real notification right now to verify your phone receives alerts.
          </p>
        </div>

        {/* Step 3: Alarm Sound */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleToggleAlarmSound}
              className={`flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl text-xs font-semibold border transition ${
                alarmSoundOn
                  ? "bg-emerald-600/12 border-emerald-500/30 text-emerald-500"
                  : "border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)]"
              }`}
            >
              <Volume2 className="w-4 h-4" />
              Alarm Sound: {alarmSoundOn ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={handleTestAlarmSound}
              className="flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-elevated)] transition"
            >
              <AlarmClock className="w-4 h-4 text-amber-500" />
              Test Sound
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] px-1">
            Plays a repeating chime while ActionHub is open. When your iPhone is locked, each repeat notification plays your iPhone alert tone.
          </p>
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

      {/* Card 2: Optional iPhone Tips & Shortcuts */}
      <section className="surface-card rounded-3xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        <div>
          <button
            type="button"
            onClick={() => setOpenGuide(openGuide === "ios" ? null : "ios")}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-indigo-500 shrink-0" />
              <span>
                <span className="block text-sm font-semibold">
                  Make Banners Stay on Screen (iPhone)
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  So you never miss an alert
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                openGuide === "ios" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "ios" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-1.5">
              <p>
                Open iPhone <strong>Settings → Notifications → ActionHub</strong>:
              </p>
              <ul className="list-disc list-inside space-y-1 text-[var(--text-muted)]">
                <li>Set Banner Style to <strong>Persistent</strong></li>
                <li>Turn <strong>Sounds</strong> ON</li>
                <li>Turn <strong>Lock Screen</strong> &amp; <strong>Notification Center</strong> ON</li>
              </ul>
            </div>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setOpenGuide(openGuide === "clock" ? null : "clock")}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <AlarmClock className="w-5 h-5 text-amber-500 shrink-0" />
              <span>
                <span className="block text-sm font-semibold">
                  Sync with Real iPhone Clock Alarms
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  Optional Apple Shortcut for loud Clock ringtones
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                openGuide === "clock" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "clock" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-2.5">
              <p className="text-[var(--text-muted)]">
                In Apple Shortcuts: <strong>Get Contents of URL</strong> → <strong>Repeat with Each</strong> <code className="font-mono">alarms</code> → <strong>Create Alarm</strong> at <code className="font-mono">time24</code>:
              </p>
              <div className="rounded-xl p-3 bg-[var(--bg-elevated)]/70 flex items-center justify-between gap-2">
                <code className="font-mono text-[11px] break-all">
                  {alarmsEndpoint}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(alarmsEndpoint, "Alarms URL")}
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

        <div>
          <button
            type="button"
            onClick={() =>
              setOpenGuide(openGuide === "shortcut" ? null : "shortcut")
            }
            className="w-full p-4 flex items-center justify-between text-left hover:bg-[var(--bg-elevated)]/40 transition"
          >
            <span className="flex items-center gap-3">
              <Share2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>
                <span className="block text-sm font-semibold">
                  Save Links from Instagram / WhatsApp Share
                </span>
                <span className="block text-xs text-[var(--text-muted)]">
                  One-tap iPhone Share Sheet Shortcut
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                openGuide === "shortcut" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openGuide === "shortcut" && (
            <div className="px-4 pb-4 text-xs text-[var(--text-secondary)] space-y-2.5">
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
              <button
                type="button"
                onClick={handleRegenerateToken}
                className="inline-flex items-center gap-1 text-[11px] text-indigo-500"
              >
                <RefreshCw className="w-3 h-3" /> Regenerate Token
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Card 3: Profile & Theme */}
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
              aria-label="Timezone"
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
