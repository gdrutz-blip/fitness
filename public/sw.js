// Minimal service worker so Android offers "Install app".
// Everything goes to the network (your data lives in the database, not on the phone).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
