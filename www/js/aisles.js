// Rechnet für den Leitfaden: Reihen, einzelne Regale und Gänge in Laufreihenfolge. Keine Oberfläche.
import { contains } from './shape.js';
/** Größte Breite und Länge eines Marktes in Feldern */
export const MAX = 96;
/** Größte Rechtecke zuerst herausnehmen */
function rects({ W, H, solid }) {
  const left = Uint8Array.from(solid); const out = [];
  for (;;) {
    let best = null; const up = new Int16Array(W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      up[x] = left[y * W + x] ? up[x] + 1 : 0;
      for (let k = x, h = up[x]; k >= 0 && h; k--) { h = Math.min(h, up[k]); if (h && (!best || h * (x - k + 1) > best.w * best.h)) best = { x: k, y: y - h + 1, w: x - k + 1, h }; }
    }
    if (!best) return out;
    out.push(best); for (let y = best.y; y < best.y + best.h; y++) left.fill(0, y * W + best.x, y * W + best.x + best.w);
  }
}
const STEP = { N: [0, -1], S: [0, 1], W: [-1, 0], O: [1, 0] }; const OPP = { N: 'S', S: 'N', W: 'O', O: 'W' };
function raster(g) { const s = new Uint8Array(g.W * g.H); for (const r of g.bars) if (r.a) schraeg(g, r, s); else for (let y = r.y; y < r.y + r.h; y++) s.fill(1, y * g.W + r.x, y * g.W + r.x + r.w); return s; }
/** Ein schräges Regal belegt jedes Feld, dessen Mitte es bedeckt */
function schraeg(g, r, s) { const e = (r.w + r.h) / 2; const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2]; for (let y = Math.max(0, Math.floor(cy - e)); y < Math.min(g.H, cy + e); y++) for (let x = Math.max(0, Math.floor(cx - e)); x < Math.min(g.W, cx + e); x++) if (contains(r, x + 0.5, y + 0.5)) s[y * g.W + x] = 1; }
/** So viele Regale passen höchstens an eine Wand dieser Länge */
export const wandMax = lang => Math.max(1, Math.min(12, Math.floor(lang / 3)));
/** Alle Regalseiten. f: wohin die Vorderseite zeigt (N, O, S, W) */
export function faces(g, walls) {
  const { W, H } = g; const out = []; const add = (id, x, y, w, h, f, wall = '') => out.push({ id, x, y, w, h, f, wall });
  const pieces = (from, to, fn, k) => { const n = k ? Math.min(k, wandMax(to - from)) : Math.max(1, Math.round((to - from) / 12)); for (let i = 0; i < n; i++) { const a = from + Math.round((to - from) * i / n); fn(i, a, from + Math.round((to - from) * (i + 1) / n) - a); } };
  if (walls.r) pieces(2, H - 3, (i, y, h) => add(`wr${i}`, W - 2, y, 2, h, 'W', 'r'), walls.rn);
  if (walls.b) pieces(3, W - 3, (i, x, w) => add(`wb${i}`, x, 0, w, 2, 'S', 'b'), walls.bn);
  if (walls.l) pieces(2, H - 3, (i, y, h) => add(`wl${i}`, 0, y, 2, h, 'O', 'l'), walls.ln);
  const solid = raster(g); const wall = (x, y) => (walls.r && x >= W - 2 && y >= 2 && y < H - 3) || (walls.l && x < 2 && y >= 2 && y < H - 3) || (walls.b && y < 2 && x >= 3 && x < W - 3);
  /** Freie Felder vor einer Seite, im Schnitt. 0: zugebaut */
  const room = (x, y, w, h, f) => { const [dx, dy] = STEP[f]; const n = dx ? h : w; let sum = 0; for (let k = 0; k < n; k++) { let p = dx ? (dx > 0 ? x + w : x - 1) : x + k; let q = dy ? (dy > 0 ? y + h : y - 1) : y + k; let c = 0; while (c < 9 && p >= 0 && q >= 0 && p < W && q < H && !solid[q * W + p] && !wall(p, q)) { c++; p += dx; q += dy; } sum += c > 0 ? c : 0; } return sum / n; };
  for (const { id, x, y, w, h, two, a } of g.bars) {
    // Viertelfelder, denn feiner speichert die App schräge Regale nicht
    if (a) { const [sx, sy] = [-0.75 * Math.sign(a), 0.75]; for (const [k, d, f] of [['o', -1, 'N'], ['u', 1, 'S']]) out.push({ id: id + k, x: x + d * sx, y: y + 1 + d * sy, w, h: 2, f, wall: '', a }); continue; }
    const up = w <= h; const [A, B] = up ? ['W', 'O'] : ['N', 'S']; const free = [room(x, y, w, h, A), room(x, y, w, h, B)];
    if (!two) { add(`${id}s`, x, y, w, h, free[0] > free[1] ? A : B); continue; }
    const t = Math.min(3, Math.floor(Math.min(w, h) / 2)); const shut = free.map((v, i) => v < 0.3 && free[1 - i] >= 0.3);   // eine zugebaute Seite ist kein Regal
    if (up) { if (!shut[0]) add(`${id}l`, x, y, t, h, 'W'); if (!shut[1]) add(`${id}r`, x + w - t, y, t, h, 'O'); } else { if (!shut[0]) add(`${id}o`, x, y, w, t, 'N'); if (!shut[1]) add(`${id}u`, x, y + h - t, w, t, 'S'); }
  }
  return out;
}
export const filler = (g, list) => { g = { ...g, bars: g.bars.filter(b => !b.a) }; list = list.filter(f => !f.a); const a = new Uint8Array(g.W * g.H); for (const f of list) for (let y = f.y; y < f.y + f.h; y++) a.fill(1, y * g.W + f.x, y * g.W + f.x + f.w); return rects({ ...g, solid: raster(g).map((v, i) => (v && !a[i] ? 1 : 0)) }); };

/** Gänge: Regalseiten, die sich gegenüberstehen, gehören zusammen. dir: 'gegen' oder 'mit' dem Uhrzeigersinn */
export function gaenge(g, alle, dir, entry) {
  const list = alle.filter(f => !f.a);
  const { W, H } = g; const own = new Int16Array(W * H).fill(-1); const solid = raster(g); list.forEach((s, i) => { for (let y = s.y; y < s.y + s.h; y++) own.fill(i, y * W + s.x, y * W + s.x + s.w); });
  const root = list.map((_, i) => i); const find = i => (root[i] === i ? i : (root[i] = find(root[i])));
  list.forEach((s, i) => {
    const [dx, dy] = STEP[s.f]; const n = dx ? s.h : s.w; const hits = new Map();
    for (let k = 0; k < n; k++) {
      let x = dx ? (dx > 0 ? s.x + s.w : s.x - 1) : s.x + k; let y = dy ? (dy > 0 ? s.y + s.h : s.y - 1) : s.y + k;
      while (x >= 0 && y >= 0 && x < W && y < H && own[y * W + x] < 0 && !solid[y * W + x]) { x += dx; y += dy; }
      const j = x >= 0 && y >= 0 && x < W && y < H ? own[y * W + x] : -1;
      if (j >= 0 && list[j].f === OPP[s.f]) hits.set(j, (hits.get(j) || 0) + 1);
    }
    // Durch einen Quergang hindurch sieht man auch die andere Wand, das zählt nicht als Gang
    for (const [j, c] of hits) if (!(s.wall && list[j].wall) && c >= Math.min(n, dx ? list[j].h : list[j].w) / 2) root[find(j)] = find(i);
    const mate = s.wall ? list.findIndex(o => o.wall === s.wall) : i; root[find(mate)] = find(i);
  });
  const by = new Map(); list.forEach((s, i) => { const r = find(i); if (!by.has(r)) by.set(r, []); by.get(r).push(s); });
  const all = [...by.values()].map(fs => {
    const v = 'WO'.includes(fs[0].f); const lo = Math.min(...fs.map(s => (v ? s.y : s.x))); const hi = Math.max(...fs.map(s => (v ? s.y + s.h : s.x + s.w)));
    const a = fs.filter(s => 'OS'.includes(s.f)).map(s => (v ? s.x + s.w : s.y + s.h)); const b = fs.filter(s => 'WN'.includes(s.f)).map(s => (v ? s.x : s.y));
    const p = a.length ? Math.max(...a) : Math.min(...b) - 2; const q = b.length ? Math.min(...b) : Math.max(...a) + 2; const c = (p + q) / 2;
    return { fs, v, ends: v ? [[c, hi], [c, lo]] : [[lo, c], [hi, c]] };
  });
  // Schräge Gänge liegen zwischen zwei Regalen derselben Spalte, dazu einer davor und einer dahinter
  const spalten = new Map(); for (const b of g.bars.filter(x => x.a)) { const k = `${b.gr}.${b.id.split('.').at(-1)}`; if (!spalten.has(k)) spalten.set(k, []); spalten.get(k).push(b); }
  for (const l of spalten.values()) {
    l.sort((p, q) => p.y - q.y); const w = l[0].a * Math.PI / 180; const [c, i] = [Math.cos(w), Math.sin(w)]; const mitte = b => [b.x + b.w / 2, b.y + b.h / 2]; const neben = (b, d) => { const [x, y] = mitte(b); return [x - i * d, y + c * d]; };
    for (let n = 0; n <= l.length; n++) {
      const [vor, nach] = [l[n - 1], l[n]]; const fs = alle.filter(f => (vor && f.id === `${vor.id}u`) || (nach && f.id === `${nach.id}o`)); const m = vor && nach ? [0, 1].map(k => (mitte(vor)[k] + mitte(nach)[k]) / 2) : vor ? neben(vor, 3.2) : neben(nach, -3.2); const h = l[0].w / 2;
      all.push({ fs, v: false, ends: [[m[0] - c * h, m[1] - i * h], [m[0] + c * h, m[1] + i * h]] });
    }
  }
  const side = dir === 'gegen' ? 1 : -1; const [from, to] = side > 0 ? ['r', 'l'] : ['l', 'r'];
  const has = (s, w) => s.fs.some(f => f.wall === w); const take = s => { all.splice(all.indexOf(s), 1); return s; };
  const first = all.find(s => has(s, from)); if (first) take(first);
  const last = all.find(s => has(s, to)); if (last) take(last);
  const back = all.find(s => has(s, 'b')); if (back) take(back);
  const tour = []; let at = [entry.x, entry.y];
  const go = (s, end) => { const [p, q] = end === undefined ? [...s.ends].sort((m, n) => far(m) - far(n)) : [s.ends[end], s.ends[1 - end]]; tour.push({ ...s, from: p, to: q }); at = q; };
  const far = p => Math.hypot(p[0] - at[0], p[1] - at[1]) - side * p[0] * 0.01;
  if (first) go(first, 0);
  while (all.length) { all.sort((m, n) => Math.min(...m.ends.map(far)) - Math.min(...n.ends.map(far))); go(take(all[0])); }
  if (back) go(back, side > 0 ? 1 : 0);
  if (last) go(last, 1);
  return tour.map(({ fs, v, from: p, to: q }) => {
    const head = v ? (q[1] < p[1] ? 'N' : 'S') : q[0] < p[0] ? 'W' : 'O'; const right = { N: 'W', S: 'O', W: 'S', O: 'N' }[head];
    const way = s => { const c = v ? s.y + s.h / 2 : s.x + s.w / 2; return 'NW'.includes(head) ? -c : c; };
    const part = r => fs.filter(s => (s.f === right) === r).sort((m, n) => way(m) - way(n));
    return { head, from: p, to: q, rechts: part(true), links: part(false), wall: fs.find(s => s.wall)?.wall || '' };
  });
}

/** Verteilt Abteilungen auf leere Regale: Frisches zuerst, Theken hinten, Kühlung zuletzt, der Rest in Laufreihenfolge */
const POOLS = [['r', ['obst', 'gemuese', 'brot']], ['b', ['fleisch', 'wurst', 'fisch', 'kaese']], ['l', ['milch', 'eier', 'kuehl', 'tk']]];
export function spread(tour, empty, cats, dir, zones) {
  const order = tour.flatMap(s => [...s.rechts, ...s.links]).filter(f => empty.has(f.id)); const out = {};
  const deal = (fs, cs) => { if (!fs.length || !cs.length) return; cs.forEach((c, i) => { const f = fs[Math.floor(i * Math.max(1, fs.length / cs.length) * (cs.length > fs.length ? fs.length / cs.length : 1))]; (out[f.id] ||= []).push(c); }); };
  let rest = [...cats]; let free = order;
  if (zones) for (const [w0, want] of POOLS) {
    const w = dir === 'gegen' || w0 === 'b' ? w0 : w0 === 'r' ? 'l' : 'r'; const fs = order.filter(f => f.wall === w); const cs = want.filter(c => rest.includes(c));
    if (fs.length && cs.length) { deal(fs, cs); rest = rest.filter(c => !cs.includes(c)); }
    if (fs.length) free = free.filter(f => f.wall !== w || (!cs.length));
  }
  if (rest.length) deal(free.length ? free : order, rest);
  return out;
}
/** Von vorn gesehen steht links, was im Plan rechts oder unten liegt */
export const flipped = f => f.f === 'O' || f.f === 'N';

const lim = (v, lo, hi) => Math.min(hi, Math.max(lo, v)); const hit = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
/** Der Wisch als gerades Regal: zwei Felder tief, doppelt vier */
export function strich(g, a, b, two) {
  const flat = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y); const t = two ? 4 : 2; const [L, B] = flat ? [g.W - 2, g.H - 2] : [g.H - 2, g.W - 2];
  const [p, q] = (flat ? [a.x, b.x] : [a.y, b.y]).sort((m, n) => m - n); let from = lim(Math.round(p), 2, L - 3); let to = lim(Math.round(q), from + 3, L);
  const ends = g.bars.filter(r => !r.a && (r.w > r.h) === flat).map(r => (flat ? [r.x, r.x + r.w] : [r.y, r.y + r.h])); const near = (v, i) => ends.map(e => e[i]).find(e => Math.abs(e - v) <= 1) ?? v;
  from = near(from, 0); to = Math.max(from + 3, near(to, 1)); const line = lim(Math.round((flat ? (a.y + b.y) / 2 : (a.x + b.x) / 2) - t / 2), 2, B - t);
  return flat ? { x: from, y: line, w: to - from, h: t } : { x: line, y: from, w: t, h: to - from };
}
/** Stellt ein Regal hin. Ist es eng, rückt es etwas, wird kürzer, oder der Markt wird breiter. Abgelehnt wird nichts, solange der Plan nicht riesig ist. */
export const setze = (g, given) => mitBlock(g, null, h => setzeEins(h, given));
function setzeEins(g, given) {
  const bar = { ...given };
  const flat = bar.flat ?? bar.w > bar.h; const [X, Y, Wd, Hd] = flat ? ['y', 'x', 'h', 'w'] : ['x', 'y', 'w', 'h']; const max = flat ? 'H' : 'W'; const list = g.bars.filter(r => r.id !== bar.id); // Zwei einfache Regale dürfen sich berühren. Neben einem doppelten bliebe sonst eine Seite zugebaut, da gehört ein Gang hin.
  const pad = o => ((o.w > o.h) === flat && (o.two || bar.two) ? 2 : 0); const clash = r => list.filter(o => hit(o, { ...r, [X]: r[X] - pad(o), [Wd]: r[Wd] + 2 * pad(o) })); // Ein doppeltes braucht auch zur Wand hin einen Gang
  const wall = flat ? [g.walls?.b, 0] : [g.walls?.l, g.walls?.r]; const [lo, hi] = wall.map(v => (v && bar.two ? 4 : 2)); bar[X] = Math.max(bar[X], lo); const inside = r => r[X] >= lo && r[X] + r[Wd] <= g[max] - hi;
  const done = (r, l = list, more = 0) => ({ ...g, [max]: g[max] + more, bars: [...l, { ...bar, ...r }], more });
  const gap = o => ((o.w > o.h) === flat ? pad(o) : 2); const near = q => list.filter(o => hit(o, { ...q, [X]: q[X] - gap(o), [Wd]: q[Wd] + 2 * gap(o) }));
  // Vor mehreren Regalen quer: dazwischen gehört ein Gang. Vor einem einzelnen darf es als Kopfregal direkt stehen.
  const quer = near(bar).filter(o => (o.w > o.h) !== flat); const mitte = bar[X] + bar[Wd] / 2; const reihe = [true, false].some(v => quer.filter(o => (o[X] + o[Wd] / 2 < mitte) === v).length > 1);
  if (!reihe) {
  // Ein Spalt von einem Feld ist kein Gang: dann ganz heran
  for (const d of [0, 1, -1]) { const r = { ...bar, [X]: bar[X] + d }; if (!inside(r) || clash(r).length) continue; if (!d) { for (const e of [1, -1]) { const s = { ...r, [X]: r[X] + e }; const o = clash(s); if (o.length && !o.some(pad) && o.every(k => (k.w > k.h) === flat) && !clash({ ...r, [X]: r[X] - e }).length) return done(r); } } return done(r); }
  const run = []; let cur = null; for (let i = bar[Y]; i <= bar[Y] + bar[Hd]; i++) { const ok = i < bar[Y] + bar[Hd] && !clash({ ...bar, [Y]: i, [Hd]: 1 }).length; if (ok) cur ??= i; else if (cur !== null) { run.push([cur, i - cur]); cur = null; } }
  const best = run.sort((p, q) => q[1] - p[1])[0];
  // Nur ein kleines Stück zu lang: kürzen. Sonst Platz schaffen, statt es dazwischenzuquetschen.
  if (best && best[1] >= 3 && best[1] >= bar[Hd] * 0.7 && inside(bar)) return done({ [Y]: best[0], [Hd]: best[1] });
  }
  const mid = bar[X] + bar[Wd] / 2; const isBefore = k => k[X] + k[Wd] / 2 < mid; const r = { ...bar };
  for (let i = 0; i < 20; i++) { const o = near(r).filter(isBefore); const to = Math.max(r[X], ...o.map(k => k[X] + k[Wd] + gap(k))); if (to === r[X]) break; r[X] = to; }
  const right = near(r).filter(k => !isBefore(k)); const first = Math.min(...right.map(k => k[X])); const push = Math.max(0, ...right.map(k => r[X] + r[Wd] + gap(k) - k[X]));
  const edge = r[X] + r[Wd] - (g[max] - hi); const ends = push > 0 ? list.filter(o => o[X] >= first).map(o => o[X] + o[Wd] + push - (g[max] - 2)) : []; const need = Math.max(0, edge, ...ends);
  if (g[max] + need > MAX) return null;
  return done(r, push > 0 ? list.map(o => (o[X] >= first ? { ...o, [X]: o[X] + push } : o)) : list, need);
}

/** Fläche an einer Seite größer oder kleiner machen. Regale bleiben, wo sie sind. null: dort steht etwas oder es reicht */
export const rand = (g, seite, d) => mitBlock(g, null, h => randEins(h, seite, d));
function randEins(g, seite, d) {
  const flat = 'ob'.includes(seite); const [X, Wd, max] = flat ? ['y', 'h', 'H'] : ['x', 'w', 'W']; const size = g[max] + d; const shift = seite === 'l' || seite === 'o' ? d : 0; const list = g.bars.map(b => ({ ...b, [X]: b[X] + shift }));
  if (size < 14 || size > MAX || list.some(b => b[X] < (d < 0 && shift && g.walls?.[seite === 'o' ? 'b' : 'l'] ? 4 : 2) || b[X] + b[Wd] > size - (d < 0 && !shift && !(seite === 'r' && !g.walls?.r) ? 4 : 2))) return null;
  return { ...g, [max]: size, bars: list };
}

// ---------- Reihen als Gruppe ----------
// p: n Reihen, k Regale je Reihe (dazwischen ein Quergang), o 'l' längs, 'q' quer oder 's' schräg (v 0: /, 1: \, 2: abwechselnd), L Länge eines Regals, wx/hx: so viel ist der Markt für die Gruppe gewachsen
const TAKT = 9;   // Abstand schräger Reihen, der Gang dazwischen ist gut zwei Felder breit
const breit = L => Math.ceil((L + 4) / Math.SQRT2 - 1e-9);   // so viel Platz braucht ein schräges Doppelregal nach jeder Seite
/** Schräge Reihen gelten für alles andere als ein Block. So bleiben sie beim Verschieben zusammen. */
function mitBlock(g, id, fn) {
  const by = new Map(); for (const b of g.bars) if (b.a && b.gr !== id) { if (!by.has(b.gr)) by.set(b.gr, []); by.get(b.gr).push(b); } if (!by.size) return fn(g);
  const block = [...by].map(([gr, l]) => { const e = breit(l[0].w) / 2; const X = l.map(b => b.x + b.w / 2); const Y = l.map(b => b.y + b.h / 2); const x = Math.min(...X) - e; const y = Math.min(...Y) - e; return { id: gr, gr, two: 1, x, y, w: Math.max(...X) + e - x, h: Math.max(...Y) + e - y }; });
  const out = fn({ ...g, bars: [...g.bars.filter(b => !by.has(b.gr)), ...block] }); if (!out) return out;
  return { ...out, bars: out.bars.flatMap(b => { const a = by.has(b.id) && block.find(o => o.id === b.id); return a ? by.get(b.id).map(o => ({ ...o, x: o.x + b.x - a.x, y: o.y + b.y - a.y })) : [b]; }) };
}
/** Anzahl und Länge, die in ein Feld dieser Größe passen */
export function feld(w, h, p) {
  if (p.o === 's') { const B = Math.max(7, Math.round((w + 2) / p.k - 2)); return { ...p, L: lim(Math.floor(B * Math.SQRT2 - 4), 5, 40), n: lim(Math.round((h - B) / TAKT) + 1, 1, 15) }; }
  const [n, L] = p.o === 'l' ? [w, h] : [h, w]; return { ...p, n: lim(Math.round((n + 2) / 6), 1, 15), L: lim(Math.round((L + 2) / p.k - 2), 5, 40) };
}
/** Andere Richtung. Leere Reihen füllen wieder ungefähr dieselbe Fläche, gefüllte behalten ihre Anzahl. */
export function richtung(r, o, leer) {
  const p = r.p; if (!leer || (p.o !== 's' && o !== 's')) return { o };
  if (o === 's') { const k = p.o === 'q' ? p.k : lim(Math.ceil(r.w / 12), 1, 9); const q = feld(Math.max(r.w, 10 * k - 2), r.h, { ...p, o, k }); return { o, k, L: q.L, n: Math.max(2, q.n) }; }
  const k = o === 'q' ? p.k : r.h >= 14 ? 2 : 1; const q = feld(r.w, r.h, { ...p, o, k }); return { o, k, L: q.L, n: q.n };
}
export const mass = p => { if (p.o === 's') { const B = breit(p.L); return [(B + 2) * p.k - 2, B + TAKT * (p.n - 1)]; } const a = 6 * p.n - 2; const b = (p.L + 2) * p.k - 2; return p.o === 'l' ? [a, b] : [b, a]; };
export const lage = (id, x, y, p) => { const out = [];
  if (p.o === 's') { const B = breit(p.L); for (let i = 0; i < p.n; i++) for (let j = 0; j < p.k; j++) out.push({ id: `${id}.${i}.${j}`, gr: id, two: 1, x: x + (B + 2) * j + (B - p.L) / 2, y: y + TAKT * i + B / 2 - 2, w: p.L, h: 4, a: p.v === 1 || (p.v === 2 && j % 2) ? 45 : -45 }); return out; }
  for (let i = 0; i < p.n; i++) for (let j = 0; j < p.k; j++) out.push({ id: `${id}.${i}.${j}`, gr: id, two: 1, ...(p.o === 'l' ? { x: x + 6 * i, y: y + (p.L + 2) * j, w: 4, h: p.L } : { x: x + (p.L + 2) * j, y: y + 6 * i, w: p.L, h: 4 }) }); return out; };
/** Wo die Gruppe steht. null, wenn einzelne Regale daraus verändert wurden */
export function gruppe(g, id, p) {
  const l = g.bars.filter(b => b.gr === id); if (!p || !l.length) return null; const s = p.o === 's' ? breit(p.L) : 0; const x = Math.min(...l.map(b => b.x)) - (s && (s - p.L) / 2); const y = Math.min(...l.map(b => b.y)) - (s && s / 2 - 2); const soll = lage(id, x, y, p);
  if (l.length !== soll.length || !soll.every(s => l.some(b => b.id === s.id && b.two && b.x === s.x && b.y === s.y && b.w === s.w && b.h === s.h && b.a === s.a))) return null; const [w, h] = mass(p); return { x, y, w, h };
}
const um = r => ({ x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 });
/** Stellt eine Gruppe hin, neu oder verschoben. Ist dort zu wenig Platz, rücken die anderen und der Markt wächst. kurz: darf etwas kürzer werden */
export const setzeGruppe = (g, id, x, y, p, kurz) => mitBlock(g, id, h => setzeReihen(h, id, x, y, p, kurz));
function setzeReihen(g, id, x, y, p, kurz) {
  const rest = g.bars.filter(b => b.gr !== id); const [w, h] = mass(p); x = lim(x, 4, Math.max(4, g.W - 4 - w)); y = lim(y, 4, Math.max(4, g.H - 4 - h)); const frei = r => !rest.some(o => hit(o, um(r)));
  const fertig = (r, q, l = rest, W = g.W, H = g.H) => { W = Math.max(W, r.x + r.w + 4); H = Math.max(H, r.y + r.h + 4); return W > MAX || H > MAX ? null : { ...g, W, H, bars: [...l, ...lage(id, r.x, r.y, q)], p: q, more: W + H - g.W - g.H }; };
  for (let L = p.L; L >= (kurz ? Math.max(5, p.L * 0.7) : p.L); L--) for (const dy of [0, 1, -1, 2, -2]) for (const dx of [0, 1, -1, 2, -2]) { const q = { ...p, L }; const [a, b] = mass(q); const r = { x: x + dx, y: y + dy, w: a, h: b }; if (r.x >= 4 && r.y >= 4 && (!(dx || dy) || (r.x + a <= g.W - 4 && r.y + b <= g.H - 4)) && frei(r)) return fertig(r, q); }
  const weg = [['x', 'w', 'W'], ['y', 'h', 'H']].map(([X, Wd, max]) => {
    const r = { x, y, w, h }; const mid = r[X] + r[Wd] / 2; const davor = o => o[X] + o[Wd] / 2 < mid;
    for (let i = 0; i < 20; i++) { const to = Math.max(r[X], ...rest.filter(o => davor(o) && hit(o, um(r))).map(o => o[X] + o[Wd] + 2)); if (to === r[X]) break; r[X] = to; }
    const nah = rest.filter(o => !davor(o) && hit(o, um(r))); const first = Math.min(...nah.map(o => o[X])); const push = Math.max(0, ...nah.map(o => r[X] + r[Wd] + 2 - o[X])); const l = rest.map(o => (o[X] >= first ? { ...o, [X]: o[X] + push } : o));
    if (l.some(o => hit(o, um(r)))) return null; const size = Math.max(g[max], ...(push ? l.map(o => o[X] + o[Wd] + 2) : [0])); return fertig(r, p, l, max === 'W' ? size : g.W, max === 'H' ? size : g.H);
  }).filter(Boolean).sort((a, b) => a.more - b.more);
  return weg[0] || null;
}
/** Andere Anzahl, Richtung oder Länge. Wächst nach rechts und vorn, was dort steht, rückt mit. Beim Verkleinern geht der Platz wieder zurück. */
export const stelleGruppe = (g, id, p, neu) => mitBlock(g, id, h => stelleReihen(h, id, p, neu));
function stelleReihen(g, id, p, neu) {
  const alt = gruppe(g, id, p); if (!alt) return null; const q = { ...p, ...neu }; const ziel = mass(q); let rest = g.bars.filter(b => b.gr !== id); const r = { ...alt }; const size = { W: g.W, H: g.H };
  for (const [X, Wd, max, i, wx, least] of [['x', 'w', 'W', 0, 'wx', 20], ['y', 'h', 'H', 1, 'hx', 16]]) {
    const end = r[X] + r[Wd]; const d = ziel[i] - r[Wd]; const vor = { ...r }; r[Wd] = ziel[i];
    if (d > 0) {
      const nah = rest.filter(o => o[X] >= end && hit(o, { ...r, [X]: r[X], [Wd]: r[Wd] + 2 })); const push = Math.max(0, ...nah.map(o => end + d + 2 - o[X])); if (push) rest = rest.map(o => (o[X] >= end ? { ...o, [X]: o[X] + push } : o));
      const need = Math.max(size[max], end + d + 4, ...(push ? rest.map(o => o[X] + o[Wd] + 2) : [0])); if (need > MAX) return null; q[wx] = (q[wx] || 0) + need - size[max]; size[max] = need;
    } else if (d < 0) {
      const m = Math.min(-d, q[wx] || 0, size[max] - least); if (m <= 0) continue; const l = rest.map(o => (o[X] >= end ? { ...o, [X]: o[X] - m } : o));
      if (r[X] + r[Wd] > size[max] - m - 4 || l.some((o, j) => o[X] + o[Wd] > size[max] - m - 2 || hit(o, um(r)) || l.some((v, n) => n < j && hit(o, v)))) continue; rest = l; size[max] -= m; q[wx] -= m;
    }
  }
  if (rest.some(o => hit(o, r))) return setzeReihen({ ...g, ...size, bars: rest }, id, r.x, r.y, q);
  return { ...g, ...size, bars: [...rest, ...lage(id, r.x, r.y, q)], p: q };
}

// ---------- Gespeicherter Leitfaden: nur bekannte Felder ----------
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const str = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v, lo, hi, d) => (Number.isFinite(v) ? lim(Math.round(v), lo, hi) : d);
const half = (v, max) => (Number.isFinite(v) ? lim(Math.round(v * 2) / 2, 0, max) : 0);
const one = (v, list) => (list.includes(v) ? v : list[0]);
const ident = v => str(v).replace(/[^\w-]/g, '');
const spot = v => str(v).replace(/[^\w.-]/g, '');   // Regale im Leitfaden heißen zum Beispiel g1.0.2l
const table = (v, f, key = k => k.slice(0, 80)) => Object.fromEntries(Object.entries(obj(v)).slice(0, 5000).map(([k, x]) => [key(k), f(x)]).filter(([k, x]) => k && k !== '__proto__' && x));
const flags = v => table(v, x => (x ? 1 : 0));

/** Liest einen angefangenen oder fertigen Leitfaden ein. null: unbrauchbar */
export function readPlan(raw) {
  if (!Number.isFinite(raw?.W) || !Number.isFinite(raw.H)) return null; const W = int(raw.W, 14, MAX); const H = int(raw.H, 14, MAX); const walls = obj(raw.walls); const seen = new Set();
  const bars = arr(raw.bars, 600).map(b => ({ id: spot(b?.id), x: half(b?.x, W), y: half(b?.y, H), w: int(b?.w, 1, MAX, 1), h: int(b?.h, 1, MAX, 1), two: b?.two ? 1 : 0, ...(ident(b?.gr) && { gr: ident(b.gr) }), ...([-45, 45].includes(b?.a) && { a: b.a }) }))
    .filter(b => b.id && !seen.has(b.id) && seen.add(b.id) && (b.a ? b.gr && b.h === 4 : Number.isInteger(b.x) && Number.isInteger(b.y) && b.x + b.w <= W && b.y + b.h <= H));
  const shelf = table(raw.shelf, s => s && ({
    cats: [...new Set(arr(s?.cats, 6).map(ident).filter(Boolean))], items: table(s?.items, x => (str(x?.name) ? { name: str(x.name), b: int(x.b, 0, 3, 0), c: int(x.c, 0, 7, 0) } : null)),
    ...(s?.off && { off: 1 }), ...(s?.ohne && { ohne: flags(s.ohne) }), ...(s?.nur && { nur: table(s.nur, flags, ident) }),
  }), spot);
  return {
    ...(ident(raw.id) && { id: ident(raw.id) }), name: str(raw.name) || 'Mein Markt', art: one(raw.art, ['supermarkt', 'discounter', 'drogerie', 'getraenke']), entry: one(raw.entry, ['r', 'm', 'l']), exit: one(raw.exit, ['l', 'm', 'r']), dir: one(raw.dir, ['gegen', 'mit']),
    walls: { ...Object.fromEntries(['r', 'b', 'l'].map(k => [k, walls[k] ? 1 : 0])), ...Object.fromEntries(['rn', 'bn', 'ln'].filter(k => walls[k]).map(k => [k, int(walls[k], 1, 12, 1)])) },
    W, H, bars, grp: table(raw.grp, p => ({ n: int(p?.n, 1, 15, 1), k: int(p?.k, 1, 9, 1), o: one(p?.o, ['l', 'q', 's']), L: int(p?.L, 5, 40, 8), v: int(p?.v, 0, 2, 0), wx: int(p?.wx, 0, 99, 0), hx: int(p?.hx, 0, 99, 0) }), ident), two: int(raw.two, 0, 2, 0),
    shelf, none: flags(raw.none), own: table(raw.own, ident), names: table(raw.names, x => str(x)), step: int(raw.step, 0, 4, 0), max: int(raw.max, 0, 4, 0), g: int(raw.g, 0, 999, 0), f: int(raw.f, 0, 999, 0),
  };
}
