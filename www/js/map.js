// Zeichnet den Marktplan als SVG. Ein Rasterfeld ist 10 Einheiten groß.
import { segments } from './route.js';
import { catInfo } from './list.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r1 = n => Math.round(n * 10) / 10;

function shelfSvg(state, shelf, { active, selected, bad }) {
  const wide = shelf.w >= shelf.h;
  const segs = segments(shelf).map(s => {
    const c = s.cat ? catInfo(state, s.cat) : { group: 'leer', short: '' };
    const [x, y, w, h] = [s.x, s.y, s.w, s.h].map(v => r1(v * 10));
    const len = wide ? w : h; const thick = wide ? h : w;
    const fs = r1(Math.min(thick * 0.5, 9.5, (len * 0.92) / (c.short.length * 0.56 || 1)));
    const cx = r1(x + w / 2); const cy = r1(y + h / 2);
    const dim = active && !active.has(s.id) ? ' dim' : '';
    return `<g class="seg g-${c.group}${dim}${bad?.has(s.id) ? ' bad' : ''}" data-seg="${esc(s.id)}"><rect x="${x + 0.4}" y="${y + 0.4}" width="${w - 0.8}" height="${h - 0.8}" rx="2"/>${c.short ? `<text x="${cx}" y="${cy}" font-size="${fs}"${wide ? '' : ` transform="rotate(-90 ${cx} ${cy})"`}>${esc(c.short)}</text>` : ''}</g>`;
  }).join('');
  const frame = selected ? `<rect class="sel" x="${shelf.x * 10}" y="${shelf.y * 10}" width="${shelf.w * 10}" height="${shelf.h * 10}" rx="3"/><g class="grip" data-grip="1"><circle class="hit" cx="${(shelf.x + shelf.w) * 10}" cy="${(shelf.y + shelf.h) * 10}" r="15"/><circle cx="${(shelf.x + shelf.w) * 10}" cy="${(shelf.y + shelf.h) * 10}" r="6"/></g>` : '';
  return `<g data-shelf="${esc(shelf.id)}">${segs}${frame}</g>`;
}

/** opts: plan, active (Set von Fächern), selected (Regal-ID), grid, draft, bad */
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
  out += shelves.map(s => shelfSvg(state, s, { active: opts.active, bad: opts.bad, selected: s.id === opts.selected })).join('');
  if (opts.draft) { const d = opts.draft; out += `<rect class="draft${d.ok ? '' : ' bad'}" x="${d.x * 10}" y="${d.y * 10}" width="${d.w * 10}" height="${d.h * 10}" rx="2"/>`; }
  const door = (p, cls, label) => {
    const x = p.x * 10 + 5; const y = Math.min(H - 7, Math.max(7, p.y * 10 + 5)); const w = label.length * 5 + 10;
    const lx = Math.min(W - w / 2 - 1, Math.max(w / 2 + 1, x));
    return `<g class="door ${cls}" data-door="${cls}"><circle class="hit" cx="${x}" cy="${y}" r="16"/><rect x="${lx - w / 2}" y="${y - 6}" width="${w}" height="12" rx="6"/><text x="${lx}" y="${y}" font-size="8">${label}</text></g>`;
  };
  if (opts.plan) out += `<polyline class="way" points="${opts.plan.path.map(c => at(c).join(',')).join(' ')}"/>`;
  out += door(store.exit, 'exit', 'Kasse') + door(store.entry, 'entry', 'Eingang');
  if (opts.plan) {
    const taken = [];
    out += opts.plan.stops.map((s, i) => {
      let [x, y] = at(s.cell);
      while (taken.some(([a, b]) => Math.hypot(a - x, b - y) < 11)) y += 11;
      taken.push([x, y]);
      return `<g class="stop${i ? '' : ' next'}"><circle cx="${x}" cy="${y}" r="${i ? 6 : 8}"/><text x="${x}" y="${y}" font-size="${i ? 7.5 : 9.5}">${i + 1}</text></g>`;
    }).reverse().join('');
    if (opts.here != null) { const [x, y] = at(opts.here); out += `<circle class="here" cx="${x}" cy="${y}" r="4.5"/>`; }
  }
  return out;
}

export const mapSvg = (state, store, opts = {}) => {
  const y = opts.crop ? opts.crop[0] : 0; const h = opts.crop ? opts.crop[1] : store.h;
  return `<svg class="map" viewBox="0 ${y * 10} ${store.w * 10} ${h * 10}" ${opts.label ? `role="img" aria-label="${esc(opts.label)}"` : 'aria-hidden="true"'}>${mapInner(state, store, opts)}</svg>`;
};
