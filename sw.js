// App-Hülle offline halten. API-Aufrufe (intervals.icu, Anthropic) gehen nie durch den Cache.
const CACHE = "hc-shell-9266ee8";                 // deploy_app.py setzt hier den Commit ein, damit jede Veröffentlichung als neue Version gilt
const SHELL = ["./", "index.html", "styles.css", "manifest.webmanifest", "icons/icon.svg", "icons/apple-touch-icon.png", "icons/icon-192.png",
  "js/app.js", "js/api.js", "js/rules.js", "js/marker.js", "js/review.js", "js/affirmations.js", "js/charts.js", "js/ai.js", "js/config.js", "js/levels.js", "js/workout.js", "js/customize-ui.js", "js/guide.js", "js/commit.js", "js/checkin.js", "js/season.js", "js/season-ui.js", "js/weeks.js", "js/strength.js", "js/strength-ui.js", "js/hevy.js", "js/gymlog.js", "js/fuel.js", "js/fuel-ui.js", "js/update.js", "season.css",
  "pc/levels-ui.js", "pc/charts.js", "pc/vault.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "no-cache" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  // Netz zuerst, Cache nur als Rückfall. GitHub Pages erlaubt dem Browser 10 min alte Dateien (max-age=600), dann zeigt auch mehrmaliges
  // Neuladen noch die alte Version. Deshalb fragt "no-cache" den Server jedes Mal (unverändert = 304, kostet fast nichts), und die Antwort
  // bekommt denselben Vermerk, sonst nimmt der Browser beim Neuladen die Datei aus dem Arbeitsspeicher, ohne hier zu fragen.
  const req = e.request.mode === "navigate" ? new Request(e.request.url, { redirect: "manual" }) : e.request;
  e.respondWith(fetch(req, { cache: "no-cache" }).then((r) => {
    if (!r.ok) return r;
    const headers = new Headers(r.headers); headers.set("Cache-Control", "no-cache");
    const res = new Response(r.body, { status: r.status, statusText: r.statusText, headers }), copy = res.clone();
    e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    return res;
  }).catch(() => caches.match(e.request)));
});
