// Die Seite ist öffentlich, die Bilder der Figur sind privat. Deshalb liegen sie hier nur verschlüsselt:
// AES-GCM, Schlüssel abgeleitet aus dem intervals.icu-Key (lang und zufällig, nicht zu erraten).
// Ohne den Key, der nur auf den eigenen Geräten liegt, sind die Dateien Rauschen. Verschlüsselt wird beim Veröffentlichen (dashboard/tools/seal.mjs).
import { isDemo, getKey } from "../js/api.js";

const enc = new TextEncoder();
export async function keyFrom(secret) {
  const raw = await crypto.subtle.importKey("raw", enc.encode(secret.trim()), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("hybrid-coach/figur/v1"), info: enc.encode("body-img") }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function seal(key, bytes) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
export async function unseal(key, bytes) { const b = new Uint8Array(bytes); return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, key, b.subarray(12)); }

// Ein Bild der Figur laden. Im Demo-Modus kommt es unverschlüsselt aus dem Repo auf dem eigenen Rechner.
// Ein Aussetzer im Netz (oder während einer Veröffentlichung) darf die Figur nicht kosten: bis zu drei Versuche.
let boxKey = null, boxFor = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function image(name, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await load(name); } catch (e) { if (i >= tries) throw e; await wait(600 * i); }
  }
}
async function load(name) {
  const at = (p) => new URL(p, import.meta.url), get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r; };
  if (isDemo()) return (await get(at(`../../dashboard/body-img/${name}.webp`))).blob();
  const k = getKey(); if (k !== boxFor) { boxFor = k; boxKey = keyFrom(k); }
  return new Blob([await unseal(await boxKey, await (await get(at(`body-img/${name}.bin`))).arrayBuffer())], { type: "image/webp" });
}
