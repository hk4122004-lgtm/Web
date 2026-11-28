"use strict";

const cacheName = "river-fish-v1";
const corePages = [
    "/", "/dashboard", "/sites", "/about", "/static/style.css",
    "/static/dashboard.js", "/static/d3.v5.min.js", "/static/offline.js"
];

self.addEventListener("install", event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(corePages)));
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith("river-fish-") && name !== cacheName)
            .map(name => caches.delete(name)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", event => {
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin || event.request.method !== "GET") return;
    if (event.request.mode !== "navigate" && !url.pathname.startsWith("/static/")) return;
    if (url.pathname === "/download") return;

    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        let response;
        try {
            response = await fetch(event.request);
        } catch {
            const saved = await cache.match(event.request);
            if (saved) return saved;
            if (url.pathname === "/dashboard") return cache.match("/dashboard");
            return new Response("This page has not been saved for offline use. Open /dashboard to see saved survey data.",
                {status: 503, headers: {"Content-Type": "text/plain; charset=utf-8"}});
        }
        if (response.ok) {
            // The dashboard page uses the query string only in JavaScript.
            const key = url.pathname === "/dashboard" ? "/dashboard" : event.request;
            await cache.put(key, response.clone());
        }
        return response;
    })());
});
