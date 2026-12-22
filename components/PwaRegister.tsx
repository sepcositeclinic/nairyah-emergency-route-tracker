"use client";

import { useEffect } from "react";

export default function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";

    // On localhost, always clear old service workers & caches so code updates appear immediately
    if (isLocalhost) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister().catch(() => {}));
      });
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys.forEach((k) => caches.delete(k).catch(() => {}));
        });
      }
      return;
    }

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    let registrationRef: ServiceWorkerRegistration | null = null;

    const handleControllerChange = () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    };

    const checkForUpdates = () => {
      if (document.visibilityState === "visible") {
        registrationRef?.update().catch(() => {});
      }
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );
    document.addEventListener("visibilitychange", checkForUpdates);

    const intervalId = window.setInterval(() => {
      registrationRef?.update().catch(() => {});
    }, 15 * 60 * 1000);

    navigator.serviceWorker
      .register(`${basePath}/sw.js`, { updateViaCache: "none" })
      .then((reg) => {
        registrationRef = reg;
        reg.update().catch(() => {});
      })
      .catch((err) => console.warn("SW registration skipped:", err));

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
      document.removeEventListener("visibilitychange", checkForUpdates);
      window.clearInterval(intervalId);
    };
  }, []);

  return null;
}
