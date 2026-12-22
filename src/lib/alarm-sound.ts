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
 * Plays a crisp 3-tone rising alarm chime using Web Audio API.
 */
export function playAlarmChimeOnce(): boolean {
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    const now = ctx.currentTime;
    const notes = [880, 1108.73, 1318.51]; // A5 -> C#6 -> E6 crisp alert triad
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.36);
    });
    return true;
  } catch {
    return false;
  }
}

export function startRepeatingAlarmChime(): void {
  stopRepeatingAlarmChime();
  if (!isAlarmSoundEnabled()) return;
  playAlarmChimeOnce();
  alarmIntervalId = window.setInterval(() => {
    if (!isAlarmSoundEnabled()) {
      stopRepeatingAlarmChime();
      return;
    }
    playAlarmChimeOnce();
  }, 3500);
}

export function stopRepeatingAlarmChime(): void {
  if (alarmIntervalId !== null) {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}
