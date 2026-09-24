"use client";

// Firebase Cloud Messaging client — Gymz-style wiring
// (C:\laragon\www\gymz\resources\js\firebase.js + app.js), adapted to Next.js.
//
// Firebase project is REUSED from the abandoned Gymz app (gymz-489420) per
// explicit owner direction — no new Firebase app was created. Only the public
// web config + public VAPID key live here (NEXT_PUBLIC_*); the service-account
// secret stays server-only for later server-side sending and never enters
// client code.
//
// Permission is NEVER requested implicitly: enablePush() runs only from an
// explicit user tap (settings toggle). PushInit below only heartbeats when
// permission was already granted.

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getMessaging, getToken, onMessage } from "firebase/messaging";

function firebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
}

let app: FirebaseApp | null = null;

function getApp(): FirebaseApp {
  if (!app) {
    app = getApps().length > 0 ? getApps()[0]! : initializeApp(firebaseConfig());
  }
  return app;
}

export interface PushEnableResult {
  ok: boolean;
  error?: string;
}

const DENIED = "تم رفض إذن الإشعارات من المتصفح.";
const FAILED = "تعذر تفعيل الإشعارات، حاول مرة أخرى.";

export async function enablePush(): Promise<PushEnableResult> {
  try {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator)
    ) {
      return { ok: false, error: FAILED };
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { ok: false, error: DENIED };
    }
    const messaging = getMessaging(getApp());
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const vapidKey = process.env.NEXT_PUBLIC_FCM_VAPID_KEY;
    if (!vapidKey) {
      return { ok: false, error: FAILED };
    }
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) {
      return { ok: false, error: FAILED };
    }
    const res = await fetch("/api/fcm-token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      return { ok: false, error: FAILED };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: FAILED };
  }
}

/** Foreground listener: surfaces incoming pushes as error-toast-free toasts. */
export function listenForegroundPush(
  onShow: (title: string, body?: string) => void,
): () => void {
  try {
    const messaging = getMessaging(getApp());
    return onMessage(messaging, (payload) => {
      onShow(
        payload.notification?.title ?? "Stay Hard",
        payload.notification?.body ?? undefined,
      );
    });
  } catch {
    return () => {};
  }
}
