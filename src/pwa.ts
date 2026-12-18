import { tryCatch } from "@eoussama/core";



/**
 * Registers the service worker that lets the game install and run offline.
 * Production builds only: the development server serves files that change on every edit.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    void tryCatch(navigator.serviceWorker.register("./sw.js")).then(([error]) => {
      if (error) {
        console.error("The service worker could not be registered.", error);
      }
    });
  });
}
