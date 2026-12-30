// Findet den kürzesten Weg durch einen Markt.
//
// Der Markt ist ein Raster. Regale sind Hindernisse, alles andere ist begehbar. Ein Regal mit
// mehreren Abteilungen ist der Länge nach in gleich große Fächer geteilt. Steht eine Abteilung
// an mehreren Stellen, wählt die Berechnung die günstigere. Ein schräges Regal sperrt jedes Feld,
// dessen Mitte es bedeckt, und jede bedeckte Feldecke für Diagonalschritte. So bleibt es dicht, und
// der Weg kann trotzdem glatt daran entlanglaufen.
import { contains, corners, toLocal } from './shape.js';

/** Reihenfolge (kette): Jedes „Regal“ ist ein Glied mit genau einer Abteilung, die Reihenfolge in shelves ist die Laufreihenfolge. Einen Plan gibt es nicht. */
export const isChain = store => store.kind === 'kette';
/** Grober Plan: wenige große Regale mit vielen Abteilungen auf einem groben Raster. Gerechnet wird wie im genauen Plan. */
export const isRough = store => store.kind === 'grob';

export const segId = (shelf, cat) => `${shelf.id}/${cat || ''}`;

/** Fächer eines Regals mit ihrer Lage (Bruchteile von Feldern sind erlaubt) */
export function segments(shelf) {
  const cats = shelf.cats.length ? shelf.cats : [''];
  const n = cats.length;
  return cats.map((cat, i) => shelf.w >= shelf.h
    ? { id: segId(shelf, cat), shelf, cat, x: shelf.x + shelf.w * i / n, y: shelf.y, w: shelf.w / n, h: shelf.h }
    : { id: segId(shelf, cat), shelf, cat, x: shelf.x, y: shelf.y + shelf.h * i / n, w: shelf.w, h: shelf.h / n });
}

export const cellOf = (store, p) => p.y * store.w + p.x;

function floor(store) {
  const free = new Uint8Array(store.w * store.h).fill(1);
  // Nur mit schrägen Regalen nötig. soft: allein durch ein schräges Regal gesperrt, knots: bedeckte Feldecken
  if (store.shelves.some(s => s.a)) { free.soft = new Uint8Array(store.w * store.h); free.knots = new Uint8Array((store.w + 1) * (store.h + 1)); }
  for (const s of store.shelves.filter(x => x.a)) {
    const xs = corners(s).map(c => c[0]); const ys = corners(s).map(c => c[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(store.h, Math.ceil(Math.max(...ys))); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(store.w, Math.ceil(Math.max(...xs))); x++) {
      if (contains(s, x, y)) free.knots[y * (store.w + 1) + x] = 1;
      if (x < store.w && y < store.h && contains(s, x + 0.5, y + 0.5)) { free[y * store.w + x] = 0; free.soft[y * store.w + x] = 1; }
    }
  }
  for (const s of store.shelves.filter(x => !x.a)) {
    for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) {
      if (x >= 0 && y >= 0 && x < store.w && y < store.h) { free[y * store.w + x] = 0; if (free.soft) free.soft[y * store.w + x] = 0; }
    }
  }
  free[cellOf(store, store.entry)] = 1;
  free[cellOf(store, store.exit)] = 1;
  return free;
}

// Dijkstra mit Diagonalschritten (10 gerade, 14 schräg), ohne Regalecken zu schneiden.
// Weil jeder Schritt höchstens 14 kostet, reicht eine Liste von Eimern statt eines Heaps.
function distances(store, free, start) {
  const { w, h } = store; const { soft, knots } = free;
  const dist = new Int32Array(w * h).fill(-1);
  const prev = new Int32Array(w * h).fill(-1);
  const best = new Int32Array(w * h).fill(0x7fffffff);
  const buckets = [[start]];
  best[start] = 0;
  for (let d = 0; d < buckets.length; d++) {
    for (const c of buckets[d] || []) {
      if (dist[c] >= 0) continue;
      dist[c] = d;
      const x = c % w; const y = (c - x) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx; const ny = y + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const to = ny * w + nx;
        if (!free[to]) continue;
        if (dx && dy) {
          const p = y * w + nx; const q = ny * w + x;
          if (!(free[p] || soft?.[p]) || !(free[q] || soft?.[q]) || knots?.[(y + (dy > 0)) * (w + 1) + x + (dx > 0)]) continue;
        }
        const nd = d + (dx && dy ? 14 : 10);
        if (nd < best[to]) { best[to] = nd; prev[to] = c; (buckets[nd] ||= []).push(to); }
      }
    }
  }
  return { dist, prev };
}

// Schräges Regal: auf jeder Seite das Feld, das vor der Mitte des Fachs liegt, höchstens gut ein Feld entfernt
function reachSlanted(store, dist, seg) {
  const s = seg.shelf; const x0 = seg.x - s.x; const y0 = seg.y - s.y; const x1 = x0 + seg.w; const y1 = y0 + seg.h; const best = {};
  const ends = { l: x0 < 1e-6, r: x1 > s.w - 1e-6, o: y0 < 1e-6, u: y1 > s.h - 1e-6 };
  const xs = corners(s).map(c => c[0]); const ys = corners(s).map(c => c[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 2); y <= Math.min(store.h - 1, Math.max(...ys) + 2); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 2); x <= Math.min(store.w - 1, Math.max(...xs) + 2); x++) {
    const cell = y * store.w + x; if (dist[cell] < 0) continue;
    const [u, v] = toLocal(s, x + 0.5, y + 0.5); const along = u > x0 - 0.35 && u < x1 + 0.35; const across = v > y0 - 0.35 && v < y1 + 0.35;
    const side = along && v <= 0.02 && v > -1.25 ? 'o' : along && v >= s.h - 0.02 && v < s.h + 1.25 ? 'u' : across && u <= 0.02 && u > -1.25 ? 'l' : across && u >= s.w - 0.02 && u < s.w + 1.25 ? 'r' : null;
    if (!side || !ends[side]) continue;
    const off = Math.abs(u - (x0 + x1) / 2) + Math.abs(v - (y0 + y1) / 2);
    if (!best[side] || off < best[side].off - 1e-9) best[side] = { off, cell };
  }
  return Object.values(best).map(b => b.cell);
}

/** Greifpunkte eines Fachs: je Seite das begehbare Feld, das der Mitte am nächsten liegt */
function reachPoints(store, dist, seg) {
  if (seg.shelf.a) return reachSlanted(store, dist, seg);
  const { w, h } = store;
  const x0 = Math.floor(seg.x + 1e-6); const x1 = Math.ceil(seg.x + seg.w - 1e-6) - 1;
  const y0 = Math.floor(seg.y + 1e-6); const y1 = Math.ceil(seg.y + seg.h - 1e-6) - 1;
  const cx = seg.x + seg.w / 2 - 0.5; const cy = seg.y + seg.h / 2 - 0.5;
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const sides = [
    range(x0, x1).map(x => [x, seg.shelf.y - 1]), range(x0, x1).map(x => [x, seg.shelf.y + seg.shelf.h]),
    range(y0, y1).map(y => [seg.shelf.x - 1, y]), range(y0, y1).map(y => [seg.shelf.x + seg.shelf.w, y]),
  ];
  const out = [];
  for (const side of sides) {
    let best = null;
    for (const [x, y] of side) {
      if (x < 0 || y < 0 || x >= w || y >= h || dist[y * w + x] < 0) continue;
      const off = Math.abs(x - cx) + Math.abs(y - cy);
      if (!best || off < best.off - 1e-9) best = { off, cell: y * w + x };
    }
    if (best) out.push(best.cell);
  }
  // Bei Regalen mit mehreren Fächern sind nur die Stirnseiten der äußeren Fächer erreichbar
  if (seg.shelf.cats.length > 1) {
    const wide = seg.shelf.w >= seg.shelf.h;
    return out.filter(c => {
      const x = c % w; const y = (c - x) / w;
      if (wide) return !((x < seg.shelf.x && seg.x > seg.shelf.x + 1e-6) || (x >= seg.shelf.x + seg.shelf.w && seg.x + seg.w < seg.shelf.x + seg.shelf.w - 1e-6));
      return !((y < seg.shelf.y && seg.y > seg.shelf.y + 1e-6) || (y >= seg.shelf.y + seg.shelf.h && seg.y + seg.h < seg.shelf.y + seg.shelf.h - 1e-6));
    });
  }
  return out;
}

/** Fächer, an die man vom Eingang aus nicht herankommt */
export function unreachable(store) {
  const { dist } = distances(store, floor(store), cellOf(store, store.entry));
  return store.shelves.flatMap(segments).filter(s => s.cat && !reachPoints(store, dist, s).length);
}

/** Wo steht dieser Artikel? Ein von Hand gewählter Platz gewinnt gegen die Abteilung. alt: Ersatz, wenn die Abteilung hier kein Regal hat */
export function placesFor(store, item) {
  const all = store.shelves.flatMap(segments);
  const own = Object.hasOwn(store.places || {}, item.key) && store.places[item.key];
  if (own) {
    const seg = all.find(s => s.id === own);
    if (seg) return [seg];
  }
  const at = cat => (cat ? all.filter(s => s.cat === cat) : []);
  const usual = at(item.cat);
  return usual.length ? usual : at(item.alt);
}

const BIG = 1e9;
const EXACT_WORK = 1.5e7;

/**
 * items: [{ key, cat, alt?, last? }]   last = möglichst zum Schluss (Tiefkühl)
 * options.from: Feld, von dem aus es weitergeht (sonst Eingang)
 * options.prev: Fachfolge der letzten Planung; bleibt bei gleicher Länge bestehen, damit die Liste nicht springt
 * Ergebnis: { stops: [{ seg, cell, items }], missing: [items], cost, path: [Felder] }
 */
export function plan(store, items, options = {}) {
  if (isChain(store)) return follow(store, items);
  const free = floor(store);
  const from = options.from ?? cellOf(store, store.entry);
  const exit = cellOf(store, store.exit);
  const start = distances(store, free, from);

  const groups = new Map();
  const missing = [];
  for (const item of items) {
    const segs = placesFor(store, item)
      .map(seg => ({ seg, cells: reachPoints(store, start.dist, seg) })).filter(s => s.cells.length);
    if (!segs.length) { missing.push(item); continue; }
    const id = segs.map(s => s.seg.id).sort().join('|') + (item.last ? '#' : '');
    if (!groups.has(id)) groups.set(id, { segs, items: [], last: !!item.last });
    groups.get(id).items.push(item);
  }

  const G = [...groups.values()];
  const nodes = [];
  G.forEach((g, gi) => {
    g.nodes = [];
    for (const { seg, cells } of g.segs) for (const cell of cells) { g.nodes.push(nodes.length); nodes.push({ g: gi, seg, cell }); }
  });
  const from1 = new Map([[from, start]]);
  for (const n of nodes) if (!from1.has(n.cell)) from1.set(n.cell, distances(store, free, n.cell));
  const cost = (a, b) => { const d = from1.get(a).dist[b]; return d < 0 ? BIG : d; };
  const N = nodes.length;
  const D = new Float64Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) D[i * N + j] = cost(nodes[i].cell, nodes[j].cell);
  const S = nodes.map(n => cost(from, n.cell));
  const E = nodes.map(n => cost(n.cell, exit));
  const task = { G, nodes, N, D, S, E };

  let best = G.length ? (2 ** G.length * N * N <= EXACT_WORK && !options.heuristic ? exact(task) : search(task)) : { cost: cost(from, exit), seq: [] };
  if (options.prev?.length && G.length) {
    const kept = keep(task, options.prev);
    if (kept && kept.cost <= best.cost) best = kept;
  }

  const stops = [];
  for (const i of best.seq) {
    const { g, seg, cell } = nodes[i];
    const last = stops[stops.length - 1];
    if (last && last.seg.id === seg.id) last.items.push(...G[g].items);
    else stops.push({ seg, cell, items: [...G[g].items] });
  }
  const path = [from];
  let at = from;
  for (const to of [...best.seq.map(i => nodes[i].cell), exit]) {
    const { prev, dist } = from1.get(at);
    if (dist[to] < 0) continue;
    const leg = [];
    for (let c = to; c !== at; c = prev[c]) leg.push(c);
    path.push(...leg.reverse());
    at = to;
  }
  return { stops, missing, cost: best.cost, path };
}

// Reihenfolge (kette): Die Reihenfolge steht fest, last und from zählen nicht. Kommt eine Abteilung mehrmals vor, gilt ohne feste Zuordnung das erste Glied.
function follow(store, items) {
  const at = new Map(); const missing = [];
  for (const item of items) {
    const [seg] = placesFor(store, item);
    if (!seg) missing.push(item); else at.set(seg.id, [...(at.get(seg.id) || []), item]);
  }
  const stops = store.shelves.flatMap((s, cell) => segments(s).map(seg => ({ seg, cell, items: at.get(seg.id) }))).filter(s => s.items);
  return { stops, missing, cost: 0, path: [] };
}

let known = { key: '', result: null };
/** Wie plan, rechnet aber nur neu, wenn sich Markt, Artikel oder Standort geändert haben. Mengen spielen für den Weg keine Rolle. */
export function planOnce(store, items, options = {}) {
  const key = JSON.stringify([store, items, options.from ?? null]);
  if (key !== known.key) known = { key, result: plan(store, items, options) };
  return known.result;
}

// Exakte Lösung (Held-Karp) über alle Teilmengen der Haltepunkte
function exact({ G, nodes, N, D, S, E }) {
  const full = 2 ** G.length - 1;
  let normal = 0;
  G.forEach((g, i) => { if (!g.last) normal |= 1 << i; });
  const C = new Float64Array((full + 1) * N).fill(Infinity);
  const P = new Int16Array((full + 1) * N).fill(-1);
  const allowed = (mask, g) => !G[g].last || (mask & normal) === normal;
  for (let j = 0; j < N; j++) if (allowed(0, nodes[j].g)) C[(1 << nodes[j].g) * N + j] = S[j];
  for (let mask = 1; mask <= full; mask++) {
    for (let i = 0; i < N; i++) {
      const c = C[mask * N + i];
      if (c === Infinity) continue;
      for (let j = 0; j < N; j++) {
        const g = nodes[j].g;
        if (mask & (1 << g) || !allowed(mask, g)) continue;
        const to = (mask | (1 << g)) * N + j;
        if (c + D[i * N + j] < C[to]) { C[to] = c + D[i * N + j]; P[to] = i; }
      }
    }
  }
  let end = 0;
  for (let i = 1; i < N; i++) if (C[full * N + i] + E[i] < C[full * N + end] + E[end]) end = i;
  const seq = [];
  for (let mask = full, i = end; i >= 0;) { seq.push(i); const p = P[mask * N + i]; mask ^= 1 << nodes[i].g; i = p; }
  return { cost: C[full * N + end] + E[end], seq: seq.reverse() };
}

// Beste Wahl der Greifpunkte bei fester Reihenfolge der Gruppen
function evaluate({ G, D, S, E, N }, order, withSeq) {
  let cur = G[order[0]].nodes.map(j => S[j]);
  const back = [];
  for (let k = 1; k < order.length; k++) {
    const a = G[order[k - 1]].nodes; const b = G[order[k]].nodes;
    const next = new Array(b.length); const from = withSeq && new Array(b.length);
    for (let j = 0; j < b.length; j++) {
      let m = Infinity; let mi = 0;
      for (let i = 0; i < a.length; i++) { const c = cur[i] + D[a[i] * N + b[j]]; if (c < m) { m = c; mi = i; } }
      next[j] = m; if (withSeq) from[j] = mi;
    }
    cur = next; if (withSeq) back.push(from);
  }
  const lastNodes = G[order[order.length - 1]].nodes;
  let cost = Infinity; let e = 0;
  cur.forEach((c, i) => { if (c + E[lastNodes[i]] < cost) { cost = c + E[lastNodes[i]]; e = i; } });
  if (!withSeq) return cost;
  const seq = [];
  for (let k = order.length - 1; k >= 0; k--) { seq.push(G[order[k]].nodes[e]); if (k) e = back[k - 1][e]; }
  return { cost, seq: seq.reverse() };
}

// Viele Haltepunkte: Startlösung, dann Teilstücke umdrehen und verschieben, mit einigen Neustarts
function search(task) {
  const { G } = task; const until = Date.now() + 350;
  const n = G.length;
  const score = order => {
    let penalty = 0; let seen = false;
    for (const g of order) { if (G[g].last) seen = true; else if (seen) penalty += BIG; }
    return evaluate(task, order) + penalty;
  };
  const improve = (order, value) => {
    for (let again = true; again && Date.now() < until;) {
      again = false;
      for (let i = 0; i < n && Date.now() < until; i++) for (let j = i + 1; j < n; j++) {
        const mid = order.slice(i, j + 1);
        const rest = [...order.slice(0, i), ...order.slice(j + 1)];
        const tries = [[...order.slice(0, i), ...mid.reverse(), ...order.slice(j + 1)]];
        if (j - i < 3) for (let k = 0; k <= rest.length; k++) if (k !== i) tries.push([...rest.slice(0, k), ...order.slice(i, j + 1), ...rest.slice(k)]);
        const [one] = order.slice(i, i + 1);
        const without = order.filter(g => g !== one);
        tries.push([...without.slice(0, j), one, ...without.slice(j)]);
        for (const t of tries) { const v = score(t); if (v < value) { order = t; value = v; again = true; break; } }
      }
    }
    return [order, value];
  };
  // Sehr viele Haltepunkte (über 80) kommen praktisch nicht vor; dann einfach der nächste zuerst
  let order = n > 80 ? nearest(task) : [];
  for (let g = order.length; g < n; g++) {
    let best = null;
    for (let k = 0; k <= order.length; k++) {
      const t = [...order.slice(0, k), g, ...order.slice(k)];
      const v = score(t);
      if (!best || v < best[1]) best = [t, v];
    }
    order = best[0];
  }
  let [top, value] = improve(order, score(order));
  let seed = 7;
  const rand = m => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * m); };
  for (let r = 0; r < 25 && n > 3 && Date.now() < until; r++) {
    const [a, b, c] = [rand(n), rand(n), rand(n)].sort((x, y) => x - y);
    const [o, v] = improve(...(k => [k, score(k)])([...top.slice(0, a), ...top.slice(b, c), ...top.slice(a, b), ...top.slice(c)]));
    if (v < value) { top = o; value = v; }
  }
  return evaluate(task, top, true);
}

function nearest({ G, D, S, N }) {
  const left = new Set(G.map((_, i) => i)); const order = []; let at = -1;
  const far = j => (at < 0 ? S[j] : D[at * N + j]);
  const closest = g => G[g].nodes.reduce((a, b) => (far(b) < far(a) ? b : a));
  while (left.size) {
    const pool = [...left].filter(g => !G[g].last); const from = pool.length ? pool : [...left];
    const g = from.reduce((a, b) => (far(closest(b)) < far(closest(a)) ? b : a));
    const node = closest(g); order.push(g); left.delete(g); at = node;
  }
  return order;
}

function keep(task, prev) {
  const rank = new Map(prev.map((id, i) => [id, i]));
  const pos = task.G.map(g => Math.min(...g.segs.map(s => rank.get(s.seg.id) ?? Infinity)));
  if (pos.includes(Infinity)) return null;
  const order = task.G.map((_, i) => i).sort((a, b) => pos[a] - pos[b]);
  let seen = false;
  for (const g of order) { if (task.G[g].last) seen = true; else if (seen) return null; }
  return evaluate(task, order, true);
}
