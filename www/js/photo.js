// Fotos zu Rezepten. Sie liegen verkleinert in einer eigenen Datenbank auf dem Gerät, im Rezept steht nur ihre Kennung.
// So bleiben die übrigen Daten klein, denn die werden bei jedem Antippen neu gespeichert.
import { uid } from './list.js';

const BIG = 1000; const READ = 8e6; const SMALL = 168; const LEAST = 120;
const thumbs = new Map();  // alle kleinen Bilder für die Übersicht
const bigs = new Map();    // zuletzt gezeigte große Bilder
let base = null;           // ohne Datenbank bleiben Bilder nur bis zum Schließen

const done = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const table = (name, mode = 'readonly') => base.transaction(name, mode).objectStore(name);
function remember(id, big) { bigs.delete(id); bigs.set(id, big); if (bigs.size > 6 && base) bigs.delete(bigs.keys().next().value); }

export async function openPhotos() {
  try {
    const q = indexedDB.open('laufliste-fotos', 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('klein'); q.result.createObjectStore('gross'); };
    base = await done(q);
    const [ids, list] = await Promise.all([done(table('klein').getAllKeys()), done(table('klein').getAll())]);
    ids.forEach((id, i) => thumbs.set(id, list[i]));
  } catch { base = null; }
}

export const hasPhoto = id => thumbs.has(id);
export const thumbOf = id => thumbs.get(id) || '';
/** Das große Bild, falls es schon geladen ist, sonst das kleine */
export const photoNow = id => bigs.get(id) || thumbOf(id);
export async function bigPhoto(id) {
  if (!bigs.has(id) && base) { const big = await done(table('gross').get(id)).catch(() => null); if (big) remember(id, big); }
  return photoNow(id);
}

/** Merkt sich ein Bild und nennt seine Kennung sofort. saved meldet, ob es auch nach dem Schließen noch da ist. */
export function keepPhoto({ small, big }) {
  const id = uid('b'); thumbs.set(id, small); remember(id, big);
  return { id, saved: store(id, small, big).then(() => true, () => false) };
}
function store(id, small, big) {
  return new Promise((ok, no) => {
    const t = base.transaction(['klein', 'gross'], 'readwrite'); t.oncomplete = ok; t.onabort = t.onerror = no;
    t.objectStore('klein').put(small, id); t.objectStore('gross').put(big, id);
  });
}

/** Löscht alle Bilder, die nicht in used stehen */
export async function tidyPhotos(used = new Set()) {
  for (const id of [...thumbs.keys()].filter(x => !used.has(x))) {
    thumbs.delete(id); bigs.delete(id);
    if (base) await Promise.all([done(table('klein', 'readwrite').delete(id)), done(table('gross', 'readwrite').delete(id))]).catch(() => {});
  }
}

export const asDataUrl = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(file); });
async function open(url) { const img = new Image(); img.src = url; await img.decode(); return img; }
function paint(img, width, height, sx, sy, sw, sh, quality) {
  const c = document.createElement('canvas'); c.width = width; c.height = height; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, width, height); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  return c.toDataURL('image/jpeg', quality);
}
/** Fassung zum Lesen von Text: aufrecht gedreht und scharf, aber höchstens 8 Millionen Punkte */
export async function forReading(url) {
  const img = await open(url); const { naturalWidth: w, naturalHeight: h } = img; const f = Math.min(1, Math.sqrt(READ / (w * h)));
  return paint(img, Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f)), 0, 0, w, h, 0.92);
}
/** Verkleinert ein Bild (data:-Adresse) für die Übersicht und die große Ansicht. Wirft, wenn es kein brauchbares Bild ist. */
export async function shrink(url, most = BIG) {
  const img = await open(url);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (Math.min(w, h) < LEAST) throw new Error('zu klein');
  const draw = (...a) => paint(img, ...a);
  const f = Math.min(1, most / Math.max(w, h)); const side = Math.min(w, h);
  return { big: draw(Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f)), 0, 0, w, h, 0.82), small: draw(SMALL, SMALL, (w - side) / 2, (h - side) / 2, side, side, 0.75) };
}
