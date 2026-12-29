import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserRole } from "@/types/database";

export type NotificationKind = "emergency" | "road_closure" | "road_reopened";

export interface LocalNotificationPayload {
  kind: NotificationKind;
  title: string;
  body: string;
  tag: string;
}

export interface RemotePushPayload {
  type: NotificationKind;
  title: string;
  body: string;
  tag: string;
  targetRoles: UserRole[];
  senderUserId?: string;
}

/**
 * Plays a clean, pleasant standard two-tone notification chime for road closures
 * and reopenings (distinct from the continuous emergency siren).
 */
export function playRoadNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Standard pleasant two-note notification ding (A5 -> D6)
    playTone(880, now, 0.14, 0.22);
    playTone(1174.66, now + 0.12, 0.22, 0.24);

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio context autoplay errors
  }
}

/**
 * Displays a device OS notification via Service Worker registration (required on
 * Android Chrome & iOS Safari PWAs), with fallback to window.Notification on desktop.
 */
export async function showLocalDeviceNotification(
  payload: LocalNotificationPayload
): Promise<void> {
  if (typeof window === "undefined") return;
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const iconUrl = `${basePath}/icons/icon-192.png`;
  const isEmergency = payload.kind === "emergency";

  const options: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
  } = {
    body: payload.body,
    icon: iconUrl,
    badge: iconUrl,
    tag: payload.tag,
    renotify: true,
    requireInteraction: isEmergency,
    silent: false,
    vibrate: isEmergency
      ? [400, 150, 400, 150, 400, 150, 400]
      : [150, 80, 150],
    data: {
      type: payload.kind,
      url: isEmergency ? `${basePath}/?emergency=1` : `${basePath}/`,
    },
  };

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(payload.title, options);
        return;
      }
    }
  } catch {
    // Fall through to window.Notification
  }

  try {
    new Notification(payload.title, {
      body: payload.body,
      icon: iconUrl,
      tag: payload.tag,
    });
  } catch {
    // Ignore unsupported browser notification errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushSetupResult {
  permission: NotificationPermission | "unsupported";
  subscribedToServerPush: boolean;
  reason?: string;
}

/**
 * Requests OS notification permission and registers a Web Push subscription in
 * Supabase so notifications arrive even when the PWA is completely closed.
 */
export async function enableDevicePushNotifications(
  userId: string,
  userRole: UserRole,
  supabase: SupabaseClient | null,
  requestPrompt: boolean
): Promise<PushSetupResult> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return {
      permission: "unsupported",
      subscribedToServerPush: false,
      reason: "Notifications are not supported in this browser.",
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === "default" && requestPrompt) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { permission, subscribedToServerPush: false };
    }
  }

  if (permission !== "granted") {
    return {
      permission,
      subscribedToServerPush: false,
      reason:
        permission === "denied"
          ? "Notifications are blocked in your browser settings."
          : "Permission not granted yet.",
    };
  }

  const vapidPublicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ""
  ).trim();

  if (
    !vapidPublicKey ||
    !supabase ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window)
  ) {
    return {
      permission,
      subscribedToServerPush: false,
      reason: !vapidPublicKey
        ? "Local alerts enabled (add NEXT_PUBLIC_VAPID_PUBLIC_KEY for closed-app push)."
        : undefined,
    };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const subJson = subscription.toJSON();
    const endpoint = subJson.endpoint;
    const p256dh = subJson.keys?.p256dh;
    const auth = subJson.keys?.auth;

    if (endpoint && p256dh && auth) {
      await supabase.from("push_subscriptions").upsert(
        {
          user_id: userId,
          role: userRole,
          endpoint,
          p256dh,
          auth,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
      );
      return { permission, subscribedToServerPush: true };
    }
  } catch {
    // Non-fatal: local notifications still work
  }

  return { permission, subscribedToServerPush: false };
}

/**
 * Triggers the Supabase Edge Function `send-push` to wake up closed/background
 * devices via Web Push. Fails silently if not yet deployed.
 */
export async function dispatchRemotePush(
  supabase: SupabaseClient | null,
  payload: RemotePushPayload
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.functions.invoke("send-push", {
      body: payload,
    });
  } catch {
    // Edge function may not be deployed yet — never block local UI
  }
}
