export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export async function registerActionHubSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return await navigator.serviceWorker.ready;
  } catch (err) {
    console.error("Service Worker registration failed:", err);
    return null;
  }
}

export async function syncExistingPushSubscription(): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== "granted") {
    return false;
  }
  try {
    const reg = await registerActionHubSW();
    if (!reg) return false;
    const existing = await reg.pushManager.getSubscription();
    if (!existing) return false;
    const subJson = existing.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return false;
    }
    const res = await fetch("/api/push/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function subscribeDeviceToPush(deviceLabel?: string) {
  if (!isPushSupported()) {
    throw new Error(
      isIosDevice() && !isStandalonePwa()
        ? "On iPhone, tap Safari Share -> Add to Home Screen first, then open ActionHub from the Home Screen icon."
        : "Push notifications are not supported in this browser."
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Notification permission was denied. Enable notifications in iPhone Settings."
    );
  }

  const reg = await registerActionHubSW();
  if (!reg) {
    throw new Error("Service worker could not start. Refresh and try again.");
  }

  const keyRes = await fetch("/api/push/vapid-key");
  const keyData = await keyRes.json();
  if (!keyData.configured || !keyData.publicKey) {
    throw new Error("Server VAPID keys are not configured.");
  }

  let sub = await reg.pushManager.getSubscription();
  let subJson = sub?.toJSON();
  if (!sub || !subJson?.endpoint || !subJson?.keys?.p256dh || !subJson?.keys?.auth) {
    if (sub) {
      await sub.unsubscribe().catch(() => {});
    }
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
    });
    subJson = sub.toJSON();
  }

  const saveRes = await fetch("/api/push/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: subJson.endpoint,
      keys: subJson.keys,
      deviceLabel,
    }),
  });

  if (!saveRes.ok) {
    const err = await saveRes.json().catch(() => ({}));
    throw new Error(err.error || "Failed to register push subscription.");
  }

  return saveRes.json();
}
