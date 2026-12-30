// Zeichnet den Marktplan als SVG. Ein Rasterfeld ist 10 Einheiten groß.
import { isChain, isRough, segments } from './route.js';
import { catInfo } from './list.js';
import { catSign, uiPath } from './icons.js';
import { corners } from './shape.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r1 = n => Math.round(n * 10) / 10;

const READABLE = 4.5;   // Kleinere Schrift ist auf dem Handy nicht zu lesen, dann steht das Zeichen der Abteilung da

function shelfSvg(state, shelf, { active, selected, bad, mini, next, rough }) {
  const wide = shelf.w >= shelf.h; const a = shelf.a || 0;
  // Sind die Fächer breiter als lang, steht die Schrift quer zum Regal
  const across = shelf[wide ? 'h' : 'w'] > shelf[wide ? 'w' : 'h'] / (shelf.cats.length || 1); const level = wide !== !!across;
  const stand = level ? 0 : a < 0 ? 90 : -90;   // Schrift läuft am Regal entlang und steht nie auf dem Kopf
  const segs = segments(shelf).map(s => {
    const c = s.cat ? catInfo(state, s.cat) : { group: 'leer', short: '' };
    const [x, y, w, h] = [s.x, s.y, s.w, s.h].map(v => r1(v * 10));
    const len = level ? w : h; const thick = level ? h : w;
    const fs = r1(Math.min(thick * 0.5, rough ? 7 : 9.5, (len * 0.92) / (c.short.length * 0.56 || 1)));
    const cx = r1(x + w / 2); const cy = r1(y + h / 2);
    const symbol = z => { const [size, body] = catSign(s.cat, c.icon); return `<svg x="${r1(cx - z / 2)}" y="${r1(cy - z / 2)}" width="${r1(z)}" height="${r1(z)}" viewBox="0 0 ${size} ${size}">${body}</svg>`; };
    // Übersicht: nur Regale, die noch gebraucht werden, bekommen Farbe und Symbol
    if (mini) {
      const on = active?.has(s.id); const z = Math.min(18, len, thick);
      return `<g class="seg ${on ? `g-${c.group}` : 'off'}${next === s.id ? ' goal' : ''}"><rect x="${x + 0.4}" y="${y + 0.4}" width="${w - 0.8}" height="${h - 0.8}" rx="2"/>${on && mini === 'names' ? `<text x="${cx}" y="${cy}" font-size="${r1(Math.min(fs * (rough ? 1 : 1.12), (len * 0.96) / (c.short.length * 0.56 || 1)))}"${level ? '' : ` transform="rotate(${stand} ${cx} ${cy})"`}>${esc(c.short)}</text>` : on ? `${symbol(z)}` : ''}</g>`;
    }
    const dim = active && !active.has(s.id) ? ' dim' : '';
    return `<g class="seg g-${c.group}${dim}${bad?.has(s.id) ? ' bad' : ''}" data-seg="${esc(s.id)}"><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/><rect x="${x + 0.4}" y="${y + 0.4}" width="${w - 0.8}" height="${h - 0.8}" rx="2"/>${c.short && fs < READABLE ? symbol(Math.min(len, thick, 14) * 0.8) : c.short ? `<text x="${cx}" y="${cy}" font-size="${fs}"${level ? '' : ` transform="rotate(${stand} ${cx} ${cy})"`}>${esc(c.short)}</text>` : ''}</g>`;
  }).join('');
  const frame = selected ? `<rect class="sel" x="${shelf.x * 10}" y="${shelf.y * 10}" width="${shelf.w * 10}" height="${shelf.h * 10}" rx="3"/>` : '';
  const spin = a ? ` transform="rotate(${a} ${r1((shelf.x + shelf.w / 2) * 10)} ${r1((shelf.y + shelf.h / 2) * 10)})"` : '';
  return `<g data-shelf="${esc(shelf.id)}"${spin}>${segs}${frame}</g>`;
}

// Griffe des gewählten Regals: unten rechts die Größe, gegenüber das Drehen. Etwas außerhalb, aber immer auf dem Plan.
function grips(shelf, W, H, { tilting, zoom, rough }) {
  const k = Math.max(1, W / 260); const pts = corners(shelf); const mx = (shelf.x + shelf.w / 2) * 10; const my = (shelf.y + shelf.h / 2) * 10;
  const grip = (i, kind, spin) => {
    const [x0, y0] = pts[i].map(v => v * 10); const d = Math.hypot(x0 - mx, y0 - my); const far = (d + 6 * k) / d; const fit = (v, max) => r1(Math.min(max - 9 * k, Math.max(9 * k, v)));
    const x = fit(mx + (x0 - mx) * far, W); const y = fit(my + (y0 - my) * far, H); const z = r1(0.5 * k);
    return `<g class="grip" data-grip="${kind}"><circle class="hit" cx="${x}" cy="${y}" r="${r1((zoom ? 9 : 15) * k)}"/><circle cx="${x}" cy="${y}" r="${r1(8.5 * k)}"/><path transform="translate(${x} ${y}) rotate(${spin}) scale(${z}) translate(-12 -12)" d="${uiPath(kind === 'turn' ? 'turn' : 'grow')}"/></g>`;
  };
  const label = tilting ? `<g class="tilt"><rect x="${r1(mx - 15 * k)}" y="${r1(my - 8 * k)}" width="${r1(30 * k)}" height="${r1(16 * k)}" rx="${r1(8 * k)}"/><text x="${r1(mx)}" y="${r1(my)}" font-size="${r1(10 * k)}">${shelf.a || 0}°</text></g>` : '';
  return label + (rough ? '' : grip(0, 'turn', 0)) + grip(2, 'size', shelf.a || 0);
}

/**
 * opts: plan, active (Set von Fächern), selected (Regal-ID), grid, draft, bad
 * tilting: zeigt beim Drehen den Winkel an
 * mini: vereinfachte Übersicht, true mit Symbolen (klein) oder 'names' mit Namen der gebrauchten Regale (groß), first: Nummer des nächsten Halts
 */
export function mapInner(state, store, opts = {}) {
  const W = store.w * 10; const H = store.h * 10;
  const at = c => [(c % store.w) * 10 + 5, Math.floor(c / store.w) * 10 + 5];
  let out = `<rect class="floor" x="0" y="0" width="${W}" height="${H}" rx="4"/>`;
  if (opts.grid) {
    let d = '';
    for (let x = 1; x < store.w; x++) d += `M${x * 10} 0V${H}`;
    for (let y = 1; y < store.h; y++) d += `M0 ${y * 10}H${W}`;
    out += `<path class="grid" d="${d}"/>`;
  }
  const shelves = [...store.shelves].sort((a, b) => (a.id === opts.selected) - (b.id === opts.selected));
  out += shelves.map(s => shelfSvg(state, s, { active: opts.active, bad: opts.bad, selected: s.id === opts.selected, mini: opts.mini, rough: isRough(store), next: opts.plan?.stops[0]?.seg.id })).join('');
  const chosen = store.shelves.find(s => s.id === opts.selected);
  if (chosen) out += grips(chosen, W, H, { ...opts, rough: isRough(store) });
  if (opts.draft) { const d = opts.draft; out += `<rect class="draft${d.ok ? '' : ' bad'}" x="${d.x * 10}" y="${d.y * 10}" width="${d.w * 10}" height="${d.h * 10}" rx="2"/>`; }
  const small = isRough(store) ? 0.6 : 1;   // Auf dem groben Raster liegen Halte enger beieinander
  const door = (p, cls, label) => {
    const k = (isRough(store) ? 0.8 : 1) * (opts.mini === 'names' ? 1.15 : opts.mini ? 1.55 : 1); const half = 6 * k; const w = (label.length * 5 + 10) * k;
    const x = p.x * 10 + 5; const y = Math.min(H - half - 1, Math.max(half + 1, p.y * 10 + 5));
    const lx = Math.min(W - w / 2 - 1, Math.max(w / 2 + 1, x));
    return `<g class="door ${cls}" data-door="${cls}"><circle class="hit" cx="${x}" cy="${y}" r="16"/><rect x="${r1(lx - w / 2)}" y="${r1(y - half)}" width="${r1(w)}" height="${2 * half}" rx="${half}"/><text x="${r1(lx)}" y="${y}" font-size="${8 * k}">${label}</text></g>`;
  };
  // Das Stück bis zum nächsten Halt ist kräftig, der Rest des Wegs nur angedeutet
  if (opts.plan) {
    const { path, stops } = opts.plan; const cut = stops.length ? Math.max(0, path.indexOf(stops[0].cell)) : path.length - 1;
    const line = (cells, cls) => (cells.length > 1 ? `<polyline class="way ${cls}" points="${cells.map(c => at(c).join(',')).join(' ')}"/>` : '');
    out += line(path.slice(cut), 'later') + line(path.slice(0, cut + 1), 'now');
  }
  out += door(store.exit, 'exit', 'Kasse') + door(store.entry, 'entry', 'Eingang');
  if (opts.plan) {
    const taken = []; const k = small * (opts.mini === 'names' ? 1.15 : opts.mini ? 1.5 : 1); const first = opts.first || 1;
    out += opts.plan.stops.map((stop, i) => {
      let [x, y] = at(stop.cell);
      while (taken.some(([a, b]) => Math.hypot(a - x, b - y) < 11 * k)) y += 11 * k;
      taken.push([x, y]);
      return `<g class="stop${i ? '' : ' next'}"><circle cx="${x}" cy="${y}" r="${(i ? 6 : 8) * k}"/><text x="${x}" y="${y}" font-size="${(i ? 7.5 : 9.5) * k}">${first + i}</text></g>`;
    }).reverse().join('');
    if (opts.here != null) { const [x, y] = at(opts.here); out += `<circle class="here" cx="${x}" cy="${y}" r="${5 * k}"/>`; }
  }
  return out;
}

// Reihenfolge als kleines Bild: Der Weg läuft in Schlangenlinien durch die Abteilungen
function chainSvg(state, { shelves }) {
  const n = shelves.length; const cols = n > 20 ? 5 : 4; const step = 34; const rows = Math.max(4, Math.ceil(n / cols)); const [W, H] = [cols * step + 6, rows * step + 6];
  const spots = shelves.map((s, i) => { const y = Math.floor(i / cols); const x = y % 2 ? cols - 1 - i % cols : i % cols; return [x * step + 20, y * step + 20, s.cats[0]]; });
  const tile = ([x, y, cat]) => { const c = catInfo(state, cat); const [size, body] = catSign(cat, c.icon); return `<g class="seg g-${c.group}"><rect x="${x - 12}" y="${y - 12}" width="24" height="24" rx="7"/><svg x="${x - 8}" y="${y - 8}" width="16" height="16" viewBox="0 0 ${size} ${size}">${body}</svg></g>`; };
  return `<svg class="map" viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect class="floor" width="${W}" height="${H}" rx="6"/>${n > 1 ? `<polyline class="way" points="${spots.map(([x, y]) => `${x},${y}`).join(' ')}"/>` : ''}${spots.map(tile).join('')}</svg>`;
}

export const mapSvg = (state, store, opts = {}) => {
  if (isChain(store)) return chainSvg(state, store);
  return `<svg class="map" viewBox="0 0 ${store.w * 10} ${store.h * 10}" ${opts.label ? `role="img" aria-label="${esc(opts.label)}"` : 'aria-hidden="true"'}>${mapInner(state, store, opts)}</svg>`;
};
