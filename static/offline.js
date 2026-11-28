"use strict";

if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/worker.js").catch(error => {
        console.warn("Offline setup failed:", error);
    });
}
