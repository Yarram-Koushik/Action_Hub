"use client";

let sharedAudioCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAlarmAudio(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return true;
}

export function isAlarmSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  const stored = localStorage.getItem("actionhub_alarm_sound");
  return stored !== "off";
}

export function setAlarmSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("actionhub_alarm_sound", enabled ? "on" : "off");
}

/**
 * Plays a priority-aware alarm chime using Web Audio API.
 * - High: Urgent rapid 4-tone high-pitched alert
 * - Medium: Standard 3-tone rising chime
 * - Low: Gentle 2-tone soft chime
 */
export function playAlarmChimeOnce(priority: "High" | "Medium" | "Low" = "Medium"): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const notes =
      priority === "High"
        ? [1046.5, 1318.51, 1567.98, 1760]
        : priority === "Low"
        ? [659.25, 783.99]
        : [880, 1108.73, 1318.51];

    const step = priority === "High" ? 0.11 : 0.15;
    const peakGain = priority === "High" ? 0.36 : priority === "Low" ? 0.2 : 0.28;

    notes.forEach((freq, idx) => {
      const start = now + idx * step;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = priority === "High" ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
    return true;
  } catch {
    return false;
  }
}

export function startRepeatingAlarmChime(
  priority: "High" | "Medium" | "Low" = "Medium"
): void {
  stopRepeatingAlarmChime();
  if (!isAlarmSoundEnabled()) return;
  playAlarmChimeOnce(priority);
  const intervalMs = priority === "High" ? 2400 : priority === "Low" ? 4500 : 3500;
  alarmIntervalId = window.setInterval(() => {
    if (!isAlarmSoundEnabled()) {
      stopRepeatingAlarmChime();
      return;
    }
    playAlarmChimeOnce(priority);
  }, intervalMs);
}

export function stopRepeatingAlarmChime(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}
