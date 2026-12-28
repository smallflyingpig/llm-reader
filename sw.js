// Cache only this application's resources. Requests for private content return ciphertext.
const localBuild = false;
const app = "llm-reader-",
  version = app + "static-916f85c33dbb",
  library = app + "library-v1";
const scope = self.registration.scope;
const deferred = ["assets/code-BfC0goYb.css","assets/code-DeWcgXNG.js","assets/evidence-D0RH03tq.js","assets/math-BCjccwC7.js","assets/math-Br55IP09.css","assets/reader-C4fLxsjg.js","assets/reader-JxcDWbgR.css","assets/research-DSEtt0t0.js"];
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const c = await caches.open(version);
      const r = await fetch("./", { cache: "reload" });
      if (!r.ok) throw Error("Offline shell unavailable");
      const html = await r.clone().text();
      await c.put("./", r);
      const initial = [
        "mark.svg",
        "app.webmanifest",
        ...Array.from(
          html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g),
          (m) => m[1],
        ),
      ];
      await c.addAll(initial);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const next = await caches.open(version);
      for (const name of await caches.keys()) {
        if (!name.startsWith(app + "static-") || name === version) continue;
        // The page may have fetched this build's hashed reader bundles through
        // the old worker during the update. Preserve only exact asset matches.
        const prior = await caches.open(name);
        for (const chunk of deferred) {
          try {
            const r = await prior.match(chunk, { ignoreVary: localBuild });
            if (r?.ok) await next.put(chunk, r);
          } catch {}
        }
        await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data !== "reader-ready") return;
  e.waitUntil(
    (async () => {
      const c = await caches.open(version);
      for (const chunk of deferred) {
        try {
          if (!(await c.match(chunk, { ignoreVary: localBuild })))
            await c.add(chunk);
        } catch {}
      }
    })().catch(() => {}),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(scope)) return;
  const path = req.url.slice(scope.length).split(/[?#]/)[0];
  const encrypted = path.startsWith("vault/");
  const localData =
    localBuild &&
    (path === "library-v2.json" ||
      path === "figure-sizes.json" ||
      path === "paper-layout-v1.json" ||
      path.startsWith("paper-pages/") ||
      path.startsWith("posts/") ||
      path.startsWith("search-"));
  if (path.startsWith("media/")) return;
  const shell = path === "" || path === "index.html";
  event.respondWith(
    (async () => {
      const c = await caches.open(
        encrypted ? library : localData ? app + "local-v2" : version,
      );
      const cacheKey = shell ? scope : req;
      // Local Vite varies responses by Origin. The content is immutable for each asset URL.
      const old = await c.match(cacheKey, { ignoreVary: localBuild });
      if (
        old &&
        (path.startsWith("assets/") || path.startsWith("vault/media/") ||
         path.startsWith("vault/paper-pages/") || (localBuild && path.startsWith("paper-pages/")))
      )
        return old;
      try {
        const r = await fetch(req);
        if (r.ok && r.status === 200) {
          try {
            await c.put(cacheKey, r.clone());
          } catch {}
        }
        return r.status >= 500 && old ? old : r;
      } catch {
        return old || Response.error();
      }
    })(),
  );
});
