// Lage gerader und schräger Regale. Ein Regal ist ein Rechteck x, y, w, h auf dem Raster.
// a dreht es um seine Mitte, im Uhrzeigersinn. 90 Grad gibt es nicht, dafür tauschen w und h.
export const ANGLES = [-45, -30, -15, 0, 15, 30, 45];
const EPS = 0.02;
const turn = ({ a }) => { const r = (a || 0) * Math.PI / 180; return [Math.cos(r), Math.sin(r)]; };
const middle = s => [s.x + s.w / 2, s.y + s.h / 2];

/** Punkt des Plans, gesehen vom Regal aus: 0…w entlang der Breite, 0…h entlang der Höhe */
export function toLocal(s, px, py) {
  const [c, i] = turn(s); const [mx, my] = middle(s); const dx = px - mx; const dy = py - my;
  return [dx * c + dy * i + s.w / 2, dy * c - dx * i + s.h / 2];
}
export function corners(s) {
  const [c, i] = turn(s); const [mx, my] = middle(s);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const dx = u * s.w / 2; const dy = v * s.h / 2; return [mx + dx * c - dy * i, my + dx * i + dy * c]; });
}
export const contains = (s, px, py) => { const [u, v] = toLocal(s, px, py); return u > EPS && v > EPS && u < s.w - EPS && v < s.h - EPS; };
export const within = (s, w, h) => corners(s).every(([x, y]) => x > -EPS && y > -EPS && x < w + EPS && y < h + EPS);

/** Überdecken sich zwei Regale? Es genügt, eine Richtung zu finden, in der sie getrennt liegen. */
export function overlap(p, q) {
  if (!p.a && !q.a) return p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  const P = corners(p); const Q = corners(q);
  return [p, q].every(s => {
    const [c, i] = turn(s);
    return [[c, i], [-i, c]].every(([ax, ay]) => { const on = list => list.map(([x, y]) => x * ax + y * ay); const [A, B] = [on(P), on(Q)]; return Math.max(...A) > Math.min(...B) + EPS && Math.max(...B) > Math.min(...A) + EPS; });
  });
}

/** Neue Maße, während die Ecke oben links (vom Regal aus gesehen) stehen bleibt. Schräge rasten auf Viertelfelder ein. */
export function stretched(s, w, h) {
  if (!s.a) return { ...s, w, h };
  const [c, i] = turn(s); const [x0, y0] = corners(s)[0]; const q = v => Math.round(v * 4) / 4;
  return { ...s, w, h, x: q(x0 + (w * c - h * i) / 2 - w / 2), y: q(y0 + (w * i + h * c) / 2 - h / 2) };
}

/**
 * Dreht ein Regal um deg Grad um seine Mitte, in Schritten von 15. Über 45 Grad hinaus tauschen Breite und Höhe,
 * nach einer halben Drehung läuft die Reihenfolge der Abteilungen andersherum.
 */
export function turned(s, deg) {
  const wide = s.w >= s.h; const total = (s.a || 0) + Math.round(deg / 15) * 15;
  let a = ((total % 180) + 180) % 180; if (a > 90) a -= 180;   // -90 < a <= 90
  const swap = Math.abs(a) > 45; if (swap) a -= Math.sign(a) * 90;
  const [w, h] = swap ? [s.h, s.w] : [s.w, s.h]; const [mx, my] = middle(s);
  const grid = a ? v => Math.round(v * 4) / 4 : Math.round;
  // Richtung vom ersten zum letzten Fach, einmal wirklich gedreht und einmal so, wie das neue Regal gezeichnet wird
  const real = total + (wide ? 0 : 90); const drawn = a + (w >= h ? 0 : 90); const flip = Math.cos((real - drawn) * Math.PI / 180) < -0.5;
  const { a: old, ...rest } = s;
  return { ...rest, w, h, x: grid(mx - w / 2), y: grid(my - h / 2), cats: flip ? [...s.cats].reverse() : s.cats, ...(a ? { a } : {}) };
}
