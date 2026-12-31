// Markt mit Leitfaden anlegen: fünf Schritte vom Eingang bis zum fertigen Plan. Gespeichert wird am Ende ein ganz normaler genauer Plan.
// Der Leitfaden hat eigene Knöpfe und bekommt seine Tipps zuerst. Die übrige App sieht sie nicht, solange er offen ist.
import * as G from './aisles.js';
import { VORGABE, ARTEN } from './standard.js';
import { CATS, PRODUCTS, keyOf } from './catalog.js';
import { catIcon as drawCat, picture as drawPicture, ui } from './icons.js';
import { pictureFor } from './picture.js';
import { mapInner } from './map.js';
import { toLocal } from './shape.js';
import { plan, unreachable } from './route.js';
import { recognise, splitWords } from './parse.js';
import { DEFAULTS } from './templates.js';
import { allArticles } from './shelf.js';
import { catInfo, guess, remember, teach, uid } from './list.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const STEPS = ['Eingang', 'Reihen', 'Regale', 'Abgleich', 'Fertig'];
const COLS = 8; const ROWS = 4; const MAXCATS = 6;
/** Womit der Plan anfängt. In der Drogerie stehen die Regale quer, links und rechts von einem Mittelgang. */
const anfang = art => ({ ...(art === 'drogerie' ? { n: 5, k: 2, o: 'q' } : { n: 3, k: 2, o: 'l' }), L: 8, v: 0, wx: 99, hx: 99 });
const aufbau = art => { const p = anfang(art); const id = uid('g'); const [w, h] = G.mass(p); return { W: w + 8, H: h + 8, bars: G.lage(id, 4, 4, p), grp: { [id]: p } }; };
/** Steht der Plan noch genau so da, wie er angefangen hat? */
const roh = m => { const neu = aufbau(m.art); const lagen = x => JSON.stringify([x.W, x.H, x.bars.map(b => [b.x, b.y, b.w, b.h, b.a || 0])]); return Object.keys(m.grp).length === 1 && lagen(m) === lagen(neu) && !Object.keys(m.shelf).length; };
const neu = () => ({ name: 'Mein Supermarkt', art: 'supermarkt', entry: 'r', exit: 'l', dir: 'gegen', walls: { r: 1, b: 1, l: 1 }, ...aufbau('supermarkt'), two: 0, shelf: {}, none: {}, own: {}, names: {}, step: 0, max: 0, g: 0, f: 0 });
let A = null;            // Verbindung zur App: Zustand, Speichern, Meldungen, Mikrofon
let S = null;            // Zustand der App
let app = null;          // hier zeichnet der Leitfaden. null: nicht offen
let st = { view: 'markt', m: null };
let begin = '';          // Stand beim Öffnen: Wer nichts ändert, hinterlässt nichts Angefangenes
const inhalt = m => JSON.stringify({ ...m, step: 0, max: 0, g: 0, f: 0 });
/** Angefangenes liegt je Markt einmal bereit, dazu höchstens ein ganz neuer */
const andere = m => S.drafts.filter(d => (d.id || '') !== (m.id || ''));
const save = () => { if (st.m) S.drafts = [...andere(st.m), ...(inhalt(st.m) === begin ? [] : [st.m])]; A.save(); };
let zoom = false; let moving = null; let food = null; let sel = null; let more = false; let over = false; let picked = null; let query = ''; let placing = null; let hist = []; let vor = []; let fest = ''; let listArt = null; let showWay = true;
const cat4 = id => catInfo(S, id);
const alleCats = () => [...CATS, ...S.custom];
const catIcon = id => drawCat(id, cat4(id).icon);
let bekannt = null;      // alle Lebensmittel und ihre Abteilungen, einmal je Öffnen gerechnet
const waren = () => (bekannt ||= { list: allArticles(S, { places: {} }), cat: new Map() });
/** Abteilung, wie sie überall in der App gilt */
const immer = name => { const { cat } = waren(); const key = keyOf(name); if (!cat.has(key)) cat.set(key, guess(S, name)); return cat.get(key); };
/** Abteilung in diesem Markt. Selbst Eingetragenes merkt sich, wo es hinzugefügt wurde. */
const kl = name => st.m?.own[keyOf(name)] || immer(name);
const listOf = art => S.standard[art] || VORGABE[art];
const pic = (name, cat) => drawPicture(pictureFor(name, cat), cat, cat4(cat).icon);

// ---------- Vom Markt zum Plan ----------
let memo = {};
function geo(m = st.m) {
  const key = JSON.stringify([m.W, m.H, m.bars, m.walls, m.dir, m.entry, m.exit]);
  if (memo.key === key) return memo;
  const g = { W: m.W, H: m.H, bars: m.bars };
  const at = k => ({ x: k === 'l' ? 3 : k === 'r' ? g.W - 4 : Math.floor(g.W / 2), y: g.H - 1 });
  const list = G.faces(g, m.walls); const entry = at(m.entry);
  memo = { key, g, list, entry, exit: at(m.exit), tour: G.gaenge(g, list, m.dir, entry), filler: G.filler(g, list) };
  return memo;
}
const shelf = (id, m = st.m) => m.shelf[id] || { cats: [], items: {} };
const own = id => (st.m.shelf[id] ||= { cats: [], items: {} });
const live = m => geo(m).list.filter(f => !shelf(f.id, m).off);
/** So heißt ein Regal im fertigen Markt. Punkte lässt die App in Kennungen nicht zu. */
const regalId = id => id.replaceAll('.', '_');
/** Maße, Türen und Regale in genau der Form, die die App speichert */
function shape(m) {
  const { g, entry, exit } = geo(m);
  return { w: g.W, h: g.H, entry, exit, shelves: live(m).map(f => { const { cats } = shelf(f.id, m); return { id: regalId(f.id), x: f.x, y: f.y, w: f.w, h: f.h, ...(f.a ? { a: f.a } : {}), cats: G.flipped(f) ? [...cats].reverse() : [...cats] }; }) };
}
/** Der fertige Markt */
function toStore(m) {
  const places = {}; const fs = live(m); const seg = (f, cat) => `${regalId(f.id)}/${cat}`;
  const count = {}; fs.forEach(f => shelf(f.id, m).cats.forEach(c => { count[c] = (count[c] || 0) + 1; }));
  for (const f of fs) { const s = shelf(f.id, m); for (const [key, x] of Object.entries(s.items)) { const cat = s.cats[Math.floor(x.c * s.cats.length / COLS)]; if (cat && (cat !== immer(x.name) || count[cat] > 1)) places[key] = seg(f, cat); } }
  // Was hier abgewählt ist, aber in einem anderen Regal derselben Abteilung steht
  const teil = fs.filter(f => [shelf(f.id, m).ohne, shelf(f.id, m).nur].some(x => Object.keys(x || {}).length)); const da = new Map(teil.length ? fs.map(f => [f.id, new Set(foodsIn(m, f).map(x => x.key))]) : []);
  for (const f of teil) for (const x of c4(m, shelf(f.id, m).cats)) if (!places[x.key] && !da.get(f.id).has(x.key)) { const o = fs.find(y => da.get(y.id).has(x.key)); if (o) places[x.key] = seg(o, x.cat); }
  // Hier eingetragen, gehört sonst aber in eine andere Abteilung
  if (Object.keys(m.own).length) for (const f of fs) for (const x of foodsIn(m, f)) if (m.own[x.key] && immer(x.name) !== x.cat && shelf(f.id, m).cats.includes(x.cat)) places[x.key] ||= seg(f, x.cat);
  return { name: m.name, ...shape(m), places };
}
const artCats = m => { const have = new Set(listOf(m.art).map(n => kl(n)).filter(Boolean)); return DEFAULTS.find(d => d.id === ARTEN.find(a => a[0] === m.art)[3]).shelves.map(s => s.cats[0]).filter(c => have.has(c)); };
const usedCats = m => new Set(live(m).flatMap(f => shelf(f.id, m).cats));
/** Drogerie: Pflege an der Eingangsseite und vorn, Lebensmittel weiter hinten, Baby an der Rückwand, Haushalt und Tier auf der Kassenseite. Pflege darf mehrere Regale füllen. */
function drogerie(m) {
  const da = new Set(artCats(m)); const all = live(m); const out = {}; const satt = (fs, cs) => { cs = cs.filter(c => da.has(c)); if (!fs.length || !cs.length) return cs; if (fs.length >= cs.length) fs.forEach((f, i) => { out[f.id] = [cs[Math.floor(i * cs.length / fs.length)]]; }); else cs.forEach((c, i) => { (out[fs[Math.floor(i * fs.length / cs.length)].id] ||= []).push(c); }); return []; };
  const ein = m.dir === 'gegen' ? 'r' : 'l'; const wand4 = k => all.filter(f => f.wall === k).sort((a, b) => a.y - b.y || a.x - b.x); const mitte = all.filter(f => !f.wall).sort((a, b) => b.y + b.h / 2 - a.y - a.h / 2 || a.x - b.x);
  let rest = [...satt(wand4(ein), ['drogerie']), ...satt(wand4('b'), ['baby']), ...satt(wand4(ein === 'r' ? 'l' : 'r'), ['tier', 'haushalt', 'aktion'])]; const essen = ['snacks', 'suess', 'saft', 'wasser', 'kaffee', 'muesli', 'saucen', 'pasta', 'konserven', 'backen', 'gewuerze'];
  rest = [...rest, ...[...da].filter(c => !['drogerie', 'baby', 'tier', 'haushalt', 'aktion', ...essen].includes(c))]; const vorn = mitte.length > 4 ? Math.round(mitte.length * 0.4) : 0; satt(mitte.slice(0, vorn), ['drogerie']); satt(mitte.slice(vorn), [...essen, ...rest]);
  return Object.fromEntries(all.filter(f => !shelf(f.id, m).cats.length && out[f.id]).map(f => [f.id, out[f.id]]));
}
function proposal(m) {
  if (m.art === 'drogerie') return drogerie(m);
  const used = usedCats(m); const empty = new Set(live(m).filter(f => !shelf(f.id, m).cats.length).map(f => f.id));
  const flip = Object.fromEntries(geo(m).list.map(f => [f.id, G.flipped(f)]));
  const out = G.spread(geo(m).tour, empty, artCats(m).filter(c => !used.has(c)), m.dir, ['supermarkt', 'discounter'].includes(m.art));
  return Object.fromEntries(Object.entries(out).map(([id, c]) => [id, flip[id] ? c.reverse() : c]));
}
const nameOf = f => { if (!f.wall) return 'Regal in der Mitte'; if (f.wall === 'b') { const l = geo().list.filter(o => o.wall === 'b'); return `Rückwand${l.length < 2 ? '' : l[0] === f ? ' links' : l.at(-1) === f ? ' rechts' : ' Mitte'}`; } const l = geo().list.filter(o => o.wall === f.wall).sort((x, y) => y.y - x.y); const i = l.indexOf(f); return `${f.wall === 'r' ? 'rechte' : 'linke'} Wand${l.length < 2 ? '' : i === 0 ? ' vorn' : i === l.length - 1 ? ' hinten' : ' Mitte'}`; };

/** Schräge Regale drehen sich um ihre Mitte */
const dreh = (f, z = 10) => (f.a ? ` transform="rotate(${f.a} ${(f.x + f.w / 2) * z} ${(f.y + f.h / 2) * z})"` : '');
function planSvg(m, { cur, sug = [], way, route, tap, draft, bar, nah } = {}) {
  const x = geo(m); const store = toStore(m); const W = store.w * 10; const H = store.h * 10; let top = '';
  if (cur) { const f = x.list.find(s => s.id === cur); top += `<rect class="sel cur"${dreh(f)} x="${f.x * 10}" y="${f.y * 10}" width="${f.w * 10}" height="${f.h * 10}" rx="3"/>`; }
  if (way) { const [a, b] = [way.from, way.to].map(p => p.map(v => v * 10)); const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const [ux, uy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; const [px, py] = [b[0] - ux * 9, b[1] - uy * 9]; top += `<path class="walkway" d="M${a}L${b}M${px - uy * 8} ${py + ux * 8}L${b}L${px + uy * 8} ${py - ux * 8}"/>`; }
  for (const f of x.list.filter(s => sug.includes(s.id))) top += `<rect class="sug"${dreh(f)} x="${f.x * 10}" y="${f.y * 10}" width="${f.w * 10}" height="${f.h * 10}" rx="3"/>`;
  if (bar) top += `<rect class="sel cur" x="${bar.x * 10}" y="${bar.y * 10}" width="${bar.w * 10}" height="${bar.h * 10}" rx="3"/>`;
  if (bar?.griff) top += `<g class="griff" transform="translate(${(bar.x + bar.w) * 10} ${(bar.y + bar.h) * 10}) scale(${m.W / 34 / sicht.k})"><circle r="13"/><path d="M-5 -5L5 5M5 0V5H0M-5 0V-5H0"/></g>`;
  for (const d of [draft].flat().filter(Boolean)) top += `<rect class="draft"${dreh(d)} x="${d.x * 10}" y="${d.y * 10}" width="${d.w * 10}" height="${d.h * 10}" rx="4"/>`;
  const fill = x.filler.map(r => `<rect class="fill" x="${r.x * 10}" y="${r.y * 10}" width="${r.w * 10}" height="${r.h * 10}"/>`).join('');
  const inner = mapInner(S, store, route ? { plan: route } : {}).replace('rx="4"/>', `rx="4"/>${fill}`);
  return `<svg class="map${tap ? ' tap' : ''}" viewBox="${nah ? rahmen(m) : `0 0 ${W} ${H}`}" role="img" aria-label="Plan von ${esc(m.name)}"${tap ? ` data-tap="${tap}"` : ''}>${inner}${top}</svg>`;
}

/** Stelle auf dem Bildschirm in Feldern des Plans. Das Bild steht mittig in seiner Fläche. */
function feldAn(svg, e) { const q = svg.getBoundingClientRect(); const v = svg.viewBox.baseVal; const k = Math.min(q.width / v.width, q.height / v.height); return { x: (v.x + v.width / 2 + (e.clientX - q.left - q.width / 2) / k) / 10, y: (v.y + v.height / 2 + (e.clientY - q.top - q.height / 2) / k) / 10 }; }

// ---------- Näher heran beim Zeichnen ----------
let sicht = { k: 1, x: 0, y: 0 };   // Vergrößerung und linke obere Ecke in Feldern
let tipp = null;                    // letztes Antippen, für das doppelte Tippen
let fahrt = 0;
let voll = false; let vorher = 0;   // Vollbild und die Stelle, an der man vorher stand
let form = [1, 1];                  // so viel breiter oder höher als der Plan ist das Zeichenfeld
const br = m => m.W * form[0]; const ho = m => m.H * form[1];
/** Ausschnitt im Plan halten. Gleiche Form wie der ganze Plan, damit das Bild gleich groß bleibt. */
function halte(m) { const k = sicht.k = Math.min(nahMax(m), Math.max(1, sicht.k)); const fit = (v, full, fenster) => fenster >= full ? (full - fenster) / 2 : Math.min(full - fenster, Math.max(0, v)); sicht.x = fit(sicht.x, m.W, br(m) / k); sicht.y = fit(sicht.y, m.H, ho(m) / k); }
const nahMax = m => Math.max(5, m.W / 8);
const rahmen = m => { halte(m); return [sicht.x, sicht.y, br(m) / sicht.k, ho(m) / sicht.k].map(v => +(v * 10).toFixed(2)).join(' '); };
const ganz = () => { cancelAnimationFrame(fahrt); sicht = { k: 1, x: 0, y: 0 }; };
const LUPE = () => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6${sicht.k > 1 ? '' : 'M10.5 7.5v6'}"/></svg>`;
const mini = m => { const x = Math.max(0, sicht.x); const y = Math.max(0, sicht.y); return `<svg viewBox="0 0 ${m.W} ${m.H}" aria-hidden="true"><rect class="boden" width="${m.W}" height="${m.H}"/>${m.bars.map(b => `<rect${dreh(b, 1)} x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"/>`).join('')}<rect class="da" x="${x}" y="${y}" width="${Math.min(m.W, br(m) / sicht.k)}" height="${Math.min(m.H, ho(m) / sicht.k)}"/></svg>`; };
/** Nur den Ausschnitt nachführen, ohne neu zu zeichnen. */
function zeigeSicht() {
  const m = st.m; const s = $('#draw svg'); if (!s) return; s.setAttribute('viewBox', rahmen(m)); const an = sicht.k > 1;
  const l = $('#lupe'); l.innerHTML = LUPE(); l.setAttribute('aria-label', an ? 'Ganzen Plan zeigen' : 'Näher heran'); l.classList.toggle('an', an); const k = $('#mini'); if (!k) return; k.hidden = !an; k.innerHTML = an ? mini(m) : '';
}
/** Schnell hinein oder heraus. p bleibt dabei an seiner Stelle auf dem Bildschirm. */
function springe(p) {
  const m = st.m; cancelAnimationFrame(fahrt); const von = { ...sicht }; const k = von.k > 1.05 ? 1 : Math.max(2.6, m.W / 14); const u = [(p.x - von.x) * von.k / br(m), (p.y - von.y) * von.k / ho(m)];
  sicht = { k, x: p.x - u[0] * br(m) / k, y: p.y - u[1] * ho(m) / k }; halte(m); const nach = { ...sicht }; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return zeigeSicht();
  const t0 = performance.now(); const lauf = t => { const q = Math.min(1, Math.max(0, (t - t0) / 170)); const e = 1 - (1 - q) ** 3; const mix = n => von[n] + (nach[n] - von[n]) * e; sicht = { k: mix('k'), x: mix('x'), y: mix('y') }; zeigeSicht(); if (q < 1) fahrt = requestAnimationFrame(lauf); }; fahrt = requestAnimationFrame(lauf);
}

// ---------- Ansichten ----------
const btn = (act, text, arg = '', cls = 'btn') => `<button class="${cls}" data-do="${act}" data-arg="${esc(arg)}">${text}</button>`;
const opt = (act, arg, on, body, off) => `<button class="opt" data-do="${act}" data-arg="${esc(arg)}" aria-pressed="${!!on}"${off ? ' disabled' : ''}>${body}</button>`;
const count = (label, act, v, lo, hi) => `<div class="cnt"><button class="icon" data-do="${act}-" aria-label="${label}: weniger"${v <= lo ? ' disabled style="opacity:.3"' : ''}>${ui('minus')}</button><b>${v}</b><button class="icon" data-do="${act}+" aria-label="${label}: mehr"${v >= hi ? ' disabled style="opacity:.3"' : ''}>${ui('plus')}</button></div>`;
const bar = (title, sub, act = 'zurueck') => `<header class="bar"><button class="icon" data-do="${act}" aria-label="Zurück">${ui('back')}</button><div class="grow"><h1>${title}</h1><p>${sub}</p></div></header>`;
const nav = (m, eng) => `<nav class="nav5${eng ? ' eng' : ''}" aria-label="Schritte">${STEPS.map((t, i) => `<button data-do="step" data-arg="${i}"${i === m.step ? ' aria-current="step"' : ''} class="${i < m.step ? 'past' : ''}"${i > m.max ? ' disabled' : ''}>${t}</button>`).join('')}</nav>`;
const foot = (next, back = true, act = 'weiter') => `<div class="foot${back ? '' : ' one'}">${back ? btn('zurueck', 'Zurück', '', 'btn line') : ''}${btn(act, next)}</div>`;

const VIEWS = {
  liste: () => {
    const art = listArt; const names = listOf(art); const by = new Map(); for (const n of names) { const c = kl(n) || ''; if (!by.has(c)) by.set(c, []); by.get(c).push(n); }
    return `${bar('Standardliste', `${names.length} Artikel`, 'liste-zu')}<main class="main" style="padding-top:16px">
      <p>Das sollte es in so einem Markt geben. Beim Anlegen vergleicht die App deinen Plan damit.</p>
      <div class="catlist" role="group" aria-label="Art des Marktes">${ARTEN.map(([k, t]) => `<button class="chip pick" data-do="liste-art" data-arg="${k}" aria-pressed="${k === art}">${t}</button>`).join('')}</div>
      <form id="add" class="row"><input id="add-name" maxlength="60" placeholder="Artikel ergänzen" aria-label="Artikel ergänzen" autocomplete="off"><button class="btn">Dazu</button></form>
      <div>${[...by].map(([c, l]) => `<section class="lst"><h3>${c ? catIcon(c) : ''}${esc(c ? cat4(c).name : 'Ohne Abteilung')}</h3><div class="catlist">${l.map(n => `<button class="chip from" data-do="liste-weg" data-arg="${esc(n)}" aria-label="${esc(n)} entfernen">${esc(n)}${ui('x')}</button>`).join('')}</div></section>`).join('')}</div>
      ${S.standard[art] ? btn('liste-reset', 'Vorgabe wiederherstellen', '', 'btn line wide') : ''}</main>`;
  },

  markt: () => { const m = st.m; const eng = (!m.step || m.step === 2 || m.step === 4 || placing || sel || m.step === 1) && !zoom; return `${eng ? '' : `<div style="position:sticky;top:0;z-index:4">${bar(esc(m.name), 'Leitfaden')}</div>`}${nav(m, eng)}${[eingang, reihen, gaenge, abgleich, fertig][m.step](m)}`; },
};
function eingang(m) {
  const side = (act, v, not) => `<div class="three3">${[['l', 'Links'], ['m', 'Mitte'], ['r', 'Rechts']].map(([k, t]) => opt(act, k, v === k, t, k === not)).join('')}</div>`;
  const dir = (k, t) => opt('dir', k, m.dir === k, `<svg class="dir" viewBox="0 0 72 60" aria-hidden="true"><rect x="4" y="3" width="64" height="54" rx="4"/><g${k === 'mit' ? ' transform="translate(72 0) scale(-1 1)"' : ''}><path d="M58 50V13H14V47M8 41l6 7 6-7"/></g></svg>${t}`);
  const zeile = (t, act, v, not) => `<div class="frage" role="group" aria-label="${t}"><h3>${t}</h3>${side(act, v, not)}</div>`;
  return `<div class="planbox sticky winzig">${planSvg(m)}</div><div class="panel2 start4">
    <div class="frage name4"><label for="name">Name</label><input id="name" maxlength="80" value="${esc(m.name)}" autocomplete="off"></div>
    <div><h3>Was für ein Markt ist es?</h3><div class="arten">${ARTEN.map(([k, t, c]) => opt('art', k, m.art === k, `${catIcon(c)}${t.replace('Getränkemarkt', 'Getränke')}`)).join('')}</div></div>
    <div><p class="soft small">Du stehst draußen davor. Auf welcher Seite sind sie?</p>${zeile('Eingang', 'entry', m.entry)}${zeile('Kassen', 'exit', m.exit, m.entry)}</div>
    <div><h3>In welche Richtung läufst du?</h3><div class="two lauf">${dir('gegen', 'Gegen den Uhrzeiger')}${dir('mit', 'Im Uhrzeigersinn')}</div></div>
  </div>${foot('Weiter zu den Reihen')}`;
}
let gr1 = null;    // ausgewählte Reihen
let wand = false;  // im Vollbild gerade die Wände einstellen
/** Die ausgewählten Reihen mit ihrem Platz, solange sie noch als Gruppe stehen */
const gruppe = (m, id = gr1) => { const r = id && G.gruppe(flaeche(m), id, m.grp[id]); return r ? { ...r, id, p: m.grp[id], griff: 1 } : null; };
let bar1 = null;   // angetipptes gezeichnetes Regal
const REIHEN = '<svg width="56" height="26" viewBox="0 0 56 26" aria-hidden="true"><rect x="6" y="2" width="8" height="22" rx="2"/><rect x="24" y="2" width="8" height="22" rx="2"/><rect x="42" y="2" width="8" height="22" rx="2"/></svg>';
const SCHRAEG = v => `<svg viewBox="0 0 26 22" aria-hidden="true"><path d="${v === 1 ? 'M4 3l8 8M4 11l8 8M14 3l8 8M14 11l8 8' : v === 2 ? 'M12 3l-8 8M12 11l-8 8M14 3l8 8M14 11l8 8' : 'M12 3l-8 8M12 11l-8 8M22 3l-8 8M22 11l-8 8'}"/></svg>`;
const REGAL = two => `<svg width="56" height="26" viewBox="0 0 56 26" aria-hidden="true">${two ? '<rect x="2" y="2" width="52" height="10" rx="2"/><rect x="2" y="14" width="52" height="10" rx="2"/>' : '<rect x="2" y="8" width="52" height="10" rx="2"/>'}</svg>`;
const VOLL = () => `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true"><path d="${voll ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}"/></svg>`;
const seiten = (k, t) => `<div class="side4 ${k}" role="group" aria-label="Platz ${t}"><button data-do="rand" data-arg="${k}-" aria-label="${t} kleiner">${ui('minus')}</button><button data-do="rand" data-arg="${k}+" aria-label="${t} größer">${ui('plus')}</button></div>`;
const dicht = m => { const s = toStore(m); const n = unreachable({ ...s, shelves: s.shelves.map(x => ({ ...x, cats: ['obst'] })) }).length; return n ? `<p class="notice">${n === 1 ? 'Ein Regal ist' : `${n} Regale sind`} rundum zugebaut, da kommt man nicht heran. Lass davor einen Gang frei.</p>` : ''; };
/** Schon alles auf Anfang: keine Regale, Anfangsgröße, Wände wie am Anfang */
const frisch = m => { const o = leer(); return !m.bars.length && !Object.keys(m.shelf).length && m.W === o.W && m.H === o.H && JSON.stringify(Object.entries(m.walls).sort()) === '[["b",1],["l",1],["r",1]]'; };
const wieViele = (m, k) => geo(m).list.filter(f => f.wall === k).length; const wandHoch = (m, k) => G.wandMax(k === 'b' ? m.W - 6 : m.H - 5);
function reihen(m) {
  const b = m.bars.find(x => x.id === bar1); const r = b ? null : gruppe(m); if (!r) gr1 = null; const n = m.bars.length; const t = b ? (b.two ? 1 : 0) : m.two || 0; const eins = [['l', 'Links'], ['b', 'Hinten'], ['r', 'Rechts']].map(([k, w]) => opt('wall', k, m.walls[k], w)).join('') + [['l', 'Links'], ['b', 'Hinten'], ['r', 'Rechts']].map(([k, w]) => count(`Regale ${w.toLowerCase()}`, `w${k}`, wieViele(m, k), 0, wandHoch(m, k))).join('');
  const ask = r ? ['Diese Reihen einstellen', 'Ziehe sie an eine andere Stelle oder am runden Griff größer.'] : b ? ['Dieses Regal ändern', 'Ziehe es an eine andere Stelle oder wähle einfach oder doppelt.'] : m.two === 2 ? [n ? `${n} Regale stehen` : 'Wische die ersten Reihen', 'Wische ein Feld auf, darin entstehen Reihen. Zum Zoomen doppelt tippen.'] : n ? [n === 1 ? 'Ein Regal steht' : `${n} Regale stehen`, 'Wische weitere dazu oder tippe eins an. Zum Zoomen doppelt tippen.'] : ['Wische das erste Regal', 'Fahre dort entlang, wo eins steht. Zum Zoomen doppelt tippen.'];
  const schr = `<div class="schritt"><button data-do="zurueck-strich" aria-label="Rückgängig"${hist.length ? '' : ' disabled'}>${ui('undo')}</button><button data-do="vor-strich" aria-label="Wiederholen"${vor.length ? '' : ' disabled'}>${ui('redo')}</button></div>`; const vorn = `<button id="vorn" data-do="leer"${frisch(m) ? ' disabled' : ''}>Von vorn</button>`;
  const lupe = `<div class="nah"><button data-do="voll" aria-label="${voll ? 'Vollbild verlassen' : 'Vollbild'}"${voll ? ' class="an"' : ''}>${VOLL()}</button><button id="lupe" class="${sicht.k > 1 ? 'an' : ''}" data-do="lupe" aria-label="${sicht.k > 1 ? 'Ganzen Plan zeigen' : 'Näher heran'}">${LUPE()}</button></div>`; const klein = `<div id="mini"${sicht.k > 1 ? '' : ' hidden'}>${sicht.k > 1 ? mini(m) : ''}</div>`;
  const zahl = (k, text, v, lo, hi) => `<div class="zahl"><b>${text}</b>${count(text, k, v, lo, hi)}</div>`; const weg = `<div class="two">${btn('barweg', `${ui('trash')}Wegnehmen`, '', 'btn small danger')}${btn('barzu', 'Fertig', '', 'btn small')}</div>`;
  const wahl = `<div class="flach drei" role="group" aria-label="${b ? 'Dieses Regal' : 'Was du wischst'}">${opt(b ? 'aendern' : 'art2', 0, t === 0, `${REGAL(0)}Einfach`)}${opt(b ? 'aendern' : 'art2', 1, t === 1, `${REGAL(1)}Doppelt`)}${opt('art2', 2, t === 2, `${REIHEN}Reihen`)}</div>`;
  const stell2 = r ? `<div class="zahlen">${zahl('gn', 'Reihen', r.p.n, 1, 15)}${zahl('gk', r.p.o === 'l' ? 'Quergänge' : 'Längsgänge', r.p.k - 1, 0, 8)}</div>` : ''; const richt = r ? `<div class="flach vier">${opt('go', 'l', r.p.o === 'l', 'Längs')}${opt('go', 'q', r.p.o === 'q', 'Quer')}${opt('go', 's', r.p.o === 's', `${SCHRAEG(r.p.o === 's' ? r.p.v || 0 : 0)}Schräg`)}${opt('gweg', '', false, `${ui('trash')}<span class="sr">Reihen wegnehmen</span>`)}</div>` : '';
  const plan = `<div class="planbox free" id="draw">${planSvg(m, { bar: b || r, nah: 1 })}</div>`;
  if (voll) return `<div class="voll" role="dialog" aria-label="Regale aufstellen"><div class="voben">${schr}<div class="row" style="gap:0">${vorn}<button id="wand" data-do="wand" aria-pressed="${wand}">Wände</button></div>${lupe}</div>${plan}
    <div class="vfuss">${r ? `${stell2}${richt}` : wand ? `<div class="flach drei waende">${eins}</div>` : `<div class="vreihe">${b ? weg : `<b>Breite</b>${seiten('r', 'Breite')}<b>Länge</b>${seiten('b', 'Länge')}`}${klein}</div>${wahl}`}
      <div class="vweiter">${wand ? btn('barzu', 'Fertig', '', 'btn wide') : `${r ? btn('barzu', 'Fertig', '', 'btn line') : btn('zurueck', 'Zurück', '', 'btn line')}${btn('weiter', 'Weiter zu den Regalen')}`}</div></div></div>`;
  return `<p class="ask soft small" aria-live="polite">${ask[1]}</p>
    <div class="around">${schr}${vorn}${seiten('o', 'hinten')}${seiten('l', 'links')}${plan}${lupe}${klein}${seiten('r', 'rechts')}${seiten('b', 'vorn')}</div>
    <div class="panel2 knapp">${dicht(m)}${wand && !b && !r ? `<h3>An welchen Wänden stehen Regale?</h3><div class="flach drei waende">${eins}</div>${btn('barzu', 'Wände fertig', '', 'btn line small')}` : `${r ? `<div class="stack" style="gap:8px">${stell2}${richt}</div>` : wahl}${b ? '' : btn('wand', 'Regale an den Wänden', '', 'btn line small')}`}</div>${b ? `<div class="foot one">${weg}</div>` : r ? `<div class="foot">${btn('barzu', 'Fertig', '', 'btn line')}${btn('weiter', 'Weiter zu den Regalen')}</div>` : foot('Weiter zu den Regalen')}`;
}

// ---------- Gang für Gang ----------
const seite = (s, f) => (s.rechts.includes(f) ? 'rechts' : 'links');
function stand() {
  const m = st.m; const { tour } = geo(); if (!tour.length) return null; m.g = Math.min(m.g, tour.length - 1); const s = tour[m.g];
  const all = [...s.rechts, ...s.links]; m.f = Math.min(m.f, all.length - 1); const f = all[m.f]; const side = seite(s, f);
  const shown = { rechts: side === 'rechts' ? f : s.rechts[0], links: side === 'links' ? f : s.links[0] };
  if (side === 'rechts' && s.links.length > 1) shown.links = s.links[Math.min(s.links.length - 1, s.rechts.indexOf(f))]; if (side === 'links' && s.rechts.length > 1) shown.rechts = s.rechts[Math.min(s.rechts.length - 1, s.links.indexOf(f))];
  return { m, tour, s, all, f, side, shown };
}
const label = (s, f) => { const l = s.rechts.includes(f) ? s.rechts : s.links; const t = s.rechts.includes(f) ? 'Rechts' : 'Links'; const i = l.indexOf(f); return l.length === 1 ? t : `${t} ${l.length === 2 ? ['zuerst', 'danach'][i] : `${i + 1}`}`; };
/** Was steht auf welchem Platz? Von dir Hingestelltes kräftig, Übliches der Abteilung blass */
function filled(f) {
  const m = st.m; const s = shelf(f.id); const slots = {}; const n = s.cats.length; const taken = new Set(Object.keys(m.none)); const hier = new Set(foodsIn(m, f).map(x => x.key));
  for (const x of live(m)) for (const k of Object.keys(shelf(x.id).items)) taken.add(k);
  for (const [key, x] of Object.entries(s.items)) slots[`${x.b}.${x.c}`] = { key, name: x.name, real: true, cat: kl(x.name) };
  s.cats.forEach((cat, i) => {
    const seen = new Set(); const names = [...listOf(m.art).filter(x => kl(x) === cat), ...PRODUCTS.filter(p => p.cat === cat).map(p => p.name)].filter(x => { const id = pictureFor(x, cat); if (taken.has(keyOf(x)) || !hier.has(keyOf(x)) || !id || seen.has(id)) return false; seen.add(id); return true; });
    const from = Math.ceil(i * COLS / n); const to = Math.ceil((i + 1) * COLS / n);
    for (let b = 0; b < ROWS; b++) for (let c = from; c < to; c++) if (!slots[`${b}.${c}`] && names.length) { const name = names.shift(); slots[`${b}.${c}`] = { key: keyOf(name), name, cat }; }
  });
  return slots;
}
function shelfHtml(f) {
  const s = shelf(f.id); const g = c => `g-${cat4(c).group}`;
  if (s.off) return '';
  const boards = [0, 1, 2, 3].map(b => `<i class="brd" style="top:${124 + b * 86}px"></i>`).join('');
  if (!s.cats.length && !Object.keys(s.items).length) return boards;
  return `<span class="tint">${s.cats.map(c => `<i class="${g(c)}"></i>`).join('')}</span><span class="sign">${s.cats.map(c => `<b class="${g(c)}">${esc(cat4(c).short)}</b>`).join('')}</span>${boards}
    ${Object.entries(filled(f)).map(([k, x]) => { const [b, c] = k.split('.'); return `<span class="it${x.real ? '' : ' gh'}${picked === x.key ? ' on' : ''}" data-key="${esc(x.key)}" data-slot="${k}" title="${esc(x.name)}" style="left:${c * 12.5}%;top:${48 + b * 86}px">${pic(x.name, x.cat)}</span>`; }).join('')}`;
}
function camera() {
  const c = $('.cam'); const stage = $('#stage'); if (!c) return; const { side } = stand(); const s = side === 'rechts' ? 1 : -1; stage.classList.toggle('zoom', zoom);
  const k = Math.min((stage.clientWidth - 12) / 640, 270 / 400); const z = 640 - 640 / k;
  c.style.transform = zoom ? `translateZ(${z}px) rotateY(${90 * s}deg) translate3d(${-118 * s}px,0px,100px)` : `translateZ(0px) rotateY(0deg) translate3d(0px,0px,0px)`;
}
function drawStage() {
  const x = stand(); const box = $('#stage'); if (!box) return;
  for (const side of ['links', 'rechts']) { const el = box.querySelector(`.sh.${side}`); const f = x.shown[side]; el.hidden = !f; el.classList.toggle('cur', x.side === side); el.classList.toggle('gone', !!f && !!shelf(f.id).off); if (f) { el.innerHTML = shelfHtml(f); el.dataset.id = f.id; } const l = box.querySelector(`.lab.${side}`); l.hidden = !f; l.style.display = f ? '' : 'none'; l.classList.toggle('off', x.side !== side); }
}
function gaenge(m) {
  const x = stand(); if (!x) return `<div class="panel2"><h2>Hier sind noch keine Regale</h2><p>Geh einen Schritt zurück und zähle oder zeichne Reihen.</p></div>${foot('Weiter')}`;
  if (zoom) return raum();
  const { f, s } = x; const empty = live(m).filter(y => !shelf(y.id).cats.length); const prop = shelf(f.id).cats.length || shelf(f.id).off ? [] : proposal(m)[f.id] || [];
  const next = prop.length ? btn('passt', 'Vorschlag passt, weiter') : empty.some(y => y.id !== f.id) ? btn('leeres', 'Nächstes leeres Regal') : btn('zum-abgleich', 'Weiter zum Abgleich');
  // Was den ganzen Markt betrifft, steht unten, getrennt von dem einen Regal
  const all = moving || !empty.length ? '' : `<div class="restlich">${btn('rest', empty.length > 1 ? `Restliche ${empty.length} füllen` : 'Letztes füllen', '', 'chip from')}${btn('zum-abgleich', 'Zum Abgleich', '', 'chip from')}</div>`;
  return `${planBox(m, f, s)}<div class="panel2 knapp">${shelfPanel(m, f, prop)}</div><div class="foot">${all}${btn('zurueck', 'Zurück', '', 'btn line')}${next}</div>`;
}
let satz = ''; let unsure = []; let tip = '';   // Spracheingabe, angefangener Text, nicht Erkanntes
/** Plan, Regalname und Eingabe bleiben zusammen stehen, damit niemand hoch- und runterscrollen muss */
const planBox = (m, f, way) => `<div class="sticky flat"><div class="planbox">${planSvg(m, { cur: f.id, way, tap: 'regal' })}</div>${moving ? '' : `<div class="talk"><div class="row"><button class="round" data-do="vor" data-arg="-1" aria-label="Voriges Regal">${ui('back')}</button><h2 class="grow">${title(f)}</h2><button class="round" data-do="vor" data-arg="1" aria-label="Nächstes Regal">${ui('next')}</button></div>
  <form id="sag" class="row"><input id="satz" maxlength="400" value="${esc(satz)}" placeholder="Was steht hier?" aria-label="Was steht in diesem Regal?" autocomplete="off" enterkeyhint="done"><button type="button" class="mic2" data-do="hoeren" aria-label="Sprechen statt tippen">${ui('mic')}</button><button class="mic2 ok" aria-label="Eintragen">${ui('check')}</button></form>
  <p class="soft small" id="tip"${tip ? '' : ' hidden'}>${esc(tip)}</p></div>`}</div>`;
/** Die 3D-Ansicht: nur noch freiwillig, zeigt genau ein Regal */
const raum = () => `<div class="stage" id="stage"><div class="cam"><div class="fl"></div><div class="far"></div><button class="sh links" aria-label="Linkes Regal"></button><button class="sh rechts" aria-label="Rechtes Regal"></button></div><button class="lab links"></button><button class="lab rechts"></button><button class="icon shut" data-do="weg" aria-label="3D schließen">${ui('x')}</button></div><div id="panel"></div><div class="foot" id="foot"></div>`;
const title = f => { const { tour } = geo(); const i = tour.findIndex(s => [...s.rechts, ...s.links].includes(f)); const s = tour[i]; return f.wall ? nameOf(f)[0].toUpperCase() + nameOf(f).slice(1) : `Gang ${i + 1}, ${label(s, f).toLowerCase()}`; };
/** Alles, was zu diesen Abteilungen gehört: Eigenes, dann Übliches, dann der Rest */
function c4(m, cats) {
  if (!cats.length) return []; const seen = new Set(); const { own: mine, names } = m;
  return [...Object.keys(mine).map(key => ({ key, name: names[key], cat: mine[key] })), ...listOf(m.art).map(name => ({ key: keyOf(name), name, cat: mine[keyOf(name)] || immer(name) })), ...waren().list.map(x => ({ key: x.key, name: x.name, cat: mine[x.key] || x.cat }))].filter(x => cats.includes(x.cat) && !seen.has(x.key) && seen.add(x.key));
}
/** Was die App für dieses Regal annimmt: Übliches der Abteilung und was du selbst dazugestellt hast */
function foodsIn(m, f) {
  const sh = shelf(f.id, m); const away = new Set(live(m).filter(o => o.id !== f.id).flatMap(o => Object.keys(shelf(o.id, m).items)));
  const mine = Object.entries(sh.items).map(([key, x]) => ({ key, name: x.name, cat: kl(x.name), mine: true }));
  const usual = c4(m, sh.cats).filter(x => !m.none[x.key] && !sh.ohne?.[x.key] && (!sh.nur?.[x.cat] || sh.nur[x.cat][x.key]) && !away.has(x.key) && !sh.items[x.key]);
  return [...mine, ...usual];
}
/** Ein Regal bearbeiten: Abteilungen und Lebensmittel. Gleich beim Anlegen und am fertigen Markt. */
function shelfPanel(m, f, prop = []) {
  if (moving) return `<div class="pickbar"><b>Tippe im Plan auf das Regal, in dem ${esc(moving)} steht.</b><button class="btn small line" data-do="doch-hier">Abbrechen</button></div>`;
  const sh = shelf(f.id, m); const used = usedCats(m); const fresh = artCats(m).filter(c => !sh.cats.includes(c) && !prop.includes(c) && !used.has(c));
  const head = unsure.length ? `<div class="notice stack" style="gap:8px"><p>Das kenne ich nicht. Trotzdem hinstellen?</p><div class="catlist">${unsure.map(n => `<button class="chip pick" data-do="dazu" data-arg="${esc(n)}">${ui('plus')}${esc(n)}</button>`).join('')}<button class="chip from" data-do="unklar-weg">Nein</button></div></div>` : '';
  const zeile = (...x) => `<div class="links">${x.join('')}</div>`;
  if (sh.off) return `${head}<p class="notice">Hier steht kein Regal. Auf dem Plan bleibt die Stelle frei.</p>${zeile(btn('kein', 'Doch, hier ist eins', '', 'chip from'))}`;
  const all = foodsIn(m, f); const extra = all.filter(x => !sh.cats.includes(x.cat)).length;
  const feld = (act, arg, icon, name, small, cls, klapp) => `<button class="feld ${cls}" data-do="${act}" data-arg="${arg}">${icon}<span><b>${esc(name)}</b>${small ? `<small>${small}</small>` : ''}</span>${klapp ? `<i class="klapp">${ui('up')}</i>` : ''}</button>`;
  const da = sh.cats.map(c => feld('auf', c, catIcon(c), cat4(c).short, zaehle(m, f, c), `g-${cat4(c).group} voll2`, 1)); if (extra) da.push(feld('auf', 'extra', ui('plus'), 'Außerdem hier', `${extra} Lebensmittel`, 'g-eigen voll2', 1));
  const neu4 = sh.cats.length ? [] : [...prop.map(c => feld('cat', c, catIcon(c), cat4(c).short, 'Vorschlag', 'prop')), ...fresh.slice(0, Math.max(0, 2 - prop.length)).map(c => feld('cat', c, catIcon(c), cat4(c).name, '', ''))];
  return `${head}<div class="felder">${da.join('')}${neu4.join('')}${sh.cats.length < MAXCATS ? feld('auf', 'wahl', ui('plus'), sh.cats.length ? 'Noch eine Abteilung' : 'Abteilung wählen', '', '') : ''}${da.length ? '' : feld('kein', '', ui('x'), 'Kein Regal', '', '')}</div>
    ${da.length && da.length < 4 ? '<p class="soft small">Antippen, um Lebensmittel auszuwählen</p>' : ''}${fensterBox(m, f)}`;
}
const zaehle = (m, f, c) => { const n = foodsIn(m, f).filter(x => x.cat === c).length; const g = c4(m, [c]).length; return n >= g ? `alle ${n} drin` : `${n} von ${g} drin`; };

// Kleines Fenster unten: Lebensmittel einer Abteilung oder die Abteilungen selbst. Der Plan bleibt darüber zu sehen.
let auf = null; let addText = ''; let zuletzt = null;   // offenes Fenster, Suchtext, zuletzt herausgenommen
function fensterBox(m, f) {
  if (!auf) return ''; const sh = shelf(f.id, m); if (auf !== 'wahl' && auf !== 'extra' && !sh.cats.includes(auf)) { auf = null; return ''; }
  const kopf = (icon, name, small, mehr4 = '') => `<div class="row"><h3 class="grow">${icon}<span>${esc(name)}<small id="f-zahl">${small}</small></span></h3>${mehr4}<button class="icon" data-do="zu" aria-label="Fenster schließen">${ui('x')}</button></div>`; const rahmen4 = (cls, body) => `<button class="hinter" data-do="zu" aria-label="Fenster schließen" tabindex="-1"></button><section class="fenster ${cls}" role="dialog" aria-label="${auf === 'wahl' ? 'Abteilungen' : 'Lebensmittel'}">${body}</section>`;
  if (auf === 'wahl') {
    const used = usedCats(m); return rahmen4('wahl', `${kopf('', 'Was steht in diesem Regal?', `${sh.cats.length} von höchstens ${MAXCATS} gewählt`)}<div class="innen drei4">${alleCats().map(c => `<button class="tog" data-do="abt" data-arg="${c.id}" aria-pressed="${sh.cats.includes(c.id)}" aria-label="${esc(c.name)}${used.has(c.id) && !sh.cats.includes(c.id) ? ', steht schon woanders' : ''}">${catIcon(c.id)}<span>${esc(c.short)}</span>${used.has(c.id) && !sh.cats.includes(c.id) ? '<i></i>' : ''}</button>`).join('')}</div><div class="row unten"><p class="soft small grow">Punkt: steht schon in einem anderen Regal.</p>${btn('zu', 'Fertig', '', 'btn small')}</div>`);
  }
  const ex = auf === 'extra';
  return rahmen4(ex ? 'g-eigen' : `g-${cat4(auf).group}${c4(m, [auf]).length > 8 ? ' hoch' : ''}`, `${kopf(ex ? '' : catIcon(auf), ex ? 'Außerdem hier' : cat4(auf).name, ex ? 'gehört sonst in andere Abteilungen' : zaehle(m, f, auf), ex ? '' : `<button class="icon" data-do="ran3" aria-label="Genau anordnen in 3D"><b>3D</b></button><button class="icon" data-do="catweg" data-arg="${auf}" aria-label="Abteilung aus diesem Regal nehmen">${ui('trash')}</button>`)}
    ${ex ? '' : `<form id="neu-form" class="row"><input id="neu-in" maxlength="60" value="${esc(addText)}" placeholder="Suchen oder neu hinzufügen" aria-label="Lebensmittel suchen oder neu hinzufügen" autocomplete="off" enterkeyhint="done"><button class="mic2 ok" aria-label="Hinzufügen">${ui('plus')}</button></form>`}
    <div class="innen catlist" id="neu-liste">${more4()}</div>
    ${zuletzt ? `<p class="soft small" aria-live="polite">${esc(zuletzt)} ist heraus. <button class="lnk" data-do="umzug">Steht woanders</button></p>` : ''}
    <div class="row unten">${ex ? '<span class="grow"></span>' : `<div class="links grow">${btn('alle4', 'Alle rein', '', 'chip from')}${btn('keine4', 'Alle raus', '', 'chip from')}</div>`}${btn('zu', 'Fertig', '', 'btn small')}</div>`);
}
/** Lebensmittel im Fenster. Dunkel umrandet mit Haken: steht hier. Die Reihenfolge bleibt beim Antippen gleich. */
function more4() {
  const m = st.m; const f = here(); const sh = shelf(f.id, m); const da = foodsIn(m, f); const have = new Set(da.map(x => x.key)); const q = addText.trim().toLowerCase();
  const alle = auf === 'extra' ? da.filter(x => !sh.cats.includes(x.cat)) : [...c4(m, [auf]), ...da.filter(x => x.cat === auf)].filter((x, i, l) => l.findIndex(y => y.key === x.key) === i); const l = alle.filter(x => !q || x.name.toLowerCase().includes(q));
  const self = q && auf !== 'extra' && !alle.some(x => x.key === keyOf(q)) ? `<button class="tog" data-do="rein" data-arg="${esc(addText.trim())}">${ui('plus')}<span>„${esc(addText.trim())}“ neu hinzufügen</span></button>` : '';
  return self + l.map(x => `<button class="tog" data-do="tog" data-arg="${esc(x.name)}" aria-pressed="${have.has(x.key)}">${pic(x.name, x.cat)}<span>${esc(x.name)}</span>${have.has(x.key) ? ui('check') : ''}</button>`).join('') || '<p class="soft small">Hier steht noch nichts.</p>';
}
/** Fenster neu zeichnen, ohne dass die Liste springt */
function bleib() { const y = $('.fenster .innen')?.scrollTop || 0; render(); const l = $('.fenster .innen'); if (l) l.scrollTop = y; }
/** Nur dieses eine Lebensmittel: Seine Abteilung kommt dazu, aber der Rest daraus bleibt draußen */
function einzeln(f, name, cat) {
  const s = own(f.id); const key = keyOf(name); const neu4 = !s.cats.includes(cat) && s.cats.length < MAXCATS; if (neu4) { put(f.id, cat); (s.nur ||= {})[cat] = {}; }
  delete st.m.none[key]; delete s.ohne?.[key]; if (s.nur?.[cat]) s.nur[cat][key] = 1; if (neu4 || !foodsIn(st.m, f).some(x => x.key === key)) stell(f, name); picked = null;
}
/** Steht die Abteilung noch in einem anderen Regal, fehlt das Lebensmittel nur hier. Sonst gibt es das im Markt nicht. */
const fort = (f, x) => { const s = own(f.id); const cat = foodsIn(st.m, f).find(y => y.key === x.key)?.cat; delete s.items[x.key]; if (s.nur?.[cat]) { delete s.nur[cat][x.key]; return; } if (live(st.m).some(o => o.id !== f.id && foodsIn(st.m, o).some(y => y.key === x.key))) (s.ohne ||= {})[x.key] = 1; else st.m.none[x.key] = 1; };
const hin4 = (name, key) => { const f = here(); delete st.m.none[key]; const s4 = own(f.id); delete s4.ohne?.[key]; if (s4.nur?.[auf]) s4.nur[auf][key] = 1; if (!foodsIn(st.m, f).some(x => x.key === key)) { stell(f, name); picked = null; } };
function rein(text) {
  const name = text[0].toUpperCase() + text.slice(1); const key = keyOf(name); if (!key) return; const typing = document.activeElement?.id === 'neu-in';
  if (kl(name) !== auf) { st.m.own[key] = auf; st.m.names[key] = name; }
  hin4(name, key); addText = ''; zuletzt = null; render(); if (typing) $('#neu-in').focus({ preventScroll: true }); const b = [...document.querySelectorAll('.fenster .tog')].find(x => keyOf(x.dataset.arg) === key); b?.scrollIntoView({ block: 'nearest' });
}
// Wörter, die eine ganze Abteilung meinen
const GANZ = new Map([['Getränke', 'wasser'], ['Süßigkeiten', 'suess'], ['Kosmetik', 'drogerie'], ['Putzmittel', 'haushalt'], ['Tiefkühlware', 'tk'], ['Tiefgekühltes', 'tk'], ['Milchprodukte', 'milch'], ['Backwaren', 'brot'], ['Aufschnitt', 'wurst'], ['Geflügel', 'fleisch'], ['Tierfutter', 'tier'], ['Alkohol', 'alkohol'], ['Knabberzeug', 'snacks'], ['Hülsenfrüchte', 'pasta'], ['Soßen', 'saucen'], ['Fertiggerichte', 'konserven'], ['Haushaltswaren', 'haushalt'], ['Babysachen', 'baby'],
  ...CATS.flatMap(c => [c.name, c.short, c.name.split(/, | & /)[0]].map(n => [n, c.id]))].map(([n, c]) => [keyOf(n), c]));
const GANZ_WORTE = [...CATS.flatMap(c => [c.short, c.name.split(/, | & /)[0]]), 'Getränke', 'Süßigkeiten', 'Kosmetik', 'Putzmittel', 'Tiefkühlware', 'Tiefgekühltes', 'Milchprodukte', 'Haushaltswaren', 'Babysachen', 'Knabberzeug', 'Hülsenfrüchte', 'Fertiggerichte'];
// Sammelwörter meinen die ganze Abteilung, alles andere nur das eine Lebensmittel
const SAMMEL = new Set(['Obst', 'Gemüse', 'Fleisch', 'Geflügel', 'Wurst', 'Aufschnitt', 'Fisch', 'Gewürze', 'Säfte', 'Soßen', 'Süßigkeiten', 'Getränke', 'Softdrinks', 'Spirituosen', 'Aufstriche', 'Fertiggerichte', 'Tierfutter', 'Aktionsware'].map(keyOf)); const WAREN = new Set(PRODUCTS.map(p => p.key));
const ganze = n => { const k = keyOf(n); const eigen = S.custom.find(c => keyOf(c.name) === k); if (eigen) return eigen.id; return !WAREN.has(k) || SAMMEL.has(k) ? GANZ.get(k) : null; };
/** „Nudeln, Reis und Öl, weiter, Brot“: trägt ein, was im Regal steht, und geht bei „weiter“ zum nächsten */
function sagen(text) {
  unsure = []; const parts = text.split(/(?:^|[\s,.;]+)(weiter|nächstes regal|nächstes)(?=$|[\s,.;!]+)/i); const got = []; const odd = []; let moved = false; const start = merkt();
  for (const [i, part] of parts.entries()) {
    if (i % 2) { const l = folge(); const k = l.indexOf(here()); if (k < l.length - 1) { aim(l[k + 1].id); moved = true; } continue; }
    const t = part.replace(/[,.;:!?&\n]+/g, ' und ').trim(); if (!t) continue; const f = here();
    if (/^(hier (ist|steht) )?kein regal$/i.test(part.trim())) { Object.assign(own(f.id), { off: 1, cats: [], items: {}, nur: {}, ohne: {} }); got.push('kein Regal'); continue; }
    delete own(f.id).off;
    for (const x of recognise(splitWords(t, { spoken: true, own: [...GANZ_WORTE, ...S.custom.map(c => c.name)] }).join('\n'), S)) {
      const cat = ganze(x.typed) || (WAREN.has(keyOf(x.typed)) ? null : ganze(x.name)); if (cat) { put(f.id, cat); got.push(cat4(cat).name); continue; }
      if (!x.cat) { odd.push(x.name); continue; }
      einzeln(f, x.name, x.cat); got.push(x.name);
    }
  }
  picked = food = null; unsure = odd; satz = ''; tip = ''; render(true);
  if (got.length) { const l = [...new Set(got)]; toast(`Eingetragen: ${l.slice(0, 3).join(', ')}${l.length > 3 ? ` und ${l.length - 3} weitere` : ''}`, start); } else if (!moved && !unsure.length) toast('Das habe ich nicht verstanden.');
}
async function hoeren() {
  if (!A.hears()) { tip = 'Tippe auf das Mikrofon deiner Tastatur und sprich. Danach auf den Haken.'; render(); $('#satz').focus(); return; }
  const m = st.m; const text = await A.listen('Was steht hier?'); if (text && app && st.m === m && m.step === 2 && !zoom) sagen(text);
}
function drawPanel() { if ($('#panel')) drawTray(stand()); }
function drawTray({ f, side }) {
  const sh = shelf(f.id); const box = $('#panel'); const n = Object.keys(sh.items).length;
  if (!$('#tray')) {
    box.innerHTML = `<div class="panel2"><div><h2>${title(f)} genau anordnen</h2><p>Tippe ein Lebensmittel an, dann steht es im Regal. Ziehe es an die Stelle, wo es wirklich steht. Blasse Sachen sind nur üblich, antippen macht sie fest.</p></div><div id="sel"></div><input id="such" type="search" placeholder="Lebensmittel suchen" aria-label="Lebensmittel suchen" autocomplete="off" value="${esc(query)}"><div class="tray" id="tray"></div></div>`;
    $('#foot').innerHTML = `${btn('leerregal', 'Leeren', '', 'btn line')}${btn('weg', 'Fertig, zurück zum Plan')}`;
  }
  const x = sh.items[picked]; $('#sel').innerHTML = x ? `<div class="pickbar"><b>${esc(x.name)}</b><button class="btn small danger" data-do="raus">Herausnehmen</button></div>` : `<p class="soft small">${n ? `${n} Lebensmittel stehen fest.` : 'Noch nichts festgelegt. Du kannst das auch weglassen.'}</p>`;
  const q = keyOf(query); const std = listOf(st.m.art).map(name => ({ name, key: keyOf(name), cat: kl(name) })); const pool = new Map([...std, ...PRODUCTS].map(p => [p.key, p]));
  let list = [...pool.values()].filter(p => (q ? p.key.includes(q) || p.name.toLowerCase().includes(query.trim().toLowerCase()) : sh.cats.includes(p.cat)));
  list = list.slice(0, 30); if (q && !pool.has(q)) list.unshift({ name: query.trim(), key: q, cat: kl(query) || sh.cats[0] });
  $('#tray').innerHTML = list.map(p => `<button data-do="stell" data-arg="${esc(p.name)}" class="${sh.items[p.key] ? 'is' : ''}">${pic(p.name, p.cat)}${esc(p.name)}</button>`).join('');
}
/** Stellt ein Lebensmittel ins Regal. Ohne Platzangabe kommt es zu seiner Abteilung. */
function stell(f, name, slot = null) {
  const sh = own(f.id); const key = keyOf(name); if (!key) return; if (!sh.cats.length) put(f.id, kl(name) || 'aktion'); const old = sh.items[key]; const busy = new Map(Object.entries(sh.items).map(([k, x]) => [`${x.b}.${x.c}`, k]));
  if (!slot) {
    const i = sh.cats.indexOf(kl(name)); const n = sh.cats.length || 1; const [a, b] = i < 0 ? [0, COLS] : [Math.ceil(i * COLS / n), Math.ceil((i + 1) * COLS / n)];
    const free = (lo, hi) => { for (let r = 0; r < ROWS; r++) for (let c = lo; c < hi; c++) if (!busy.has(`${r}.${c}`)) return [r, c]; return null; };
    slot = free(a, b) || free(0, COLS); if (!slot) return toast('Dieses Regal ist voll. Nimm erst etwas heraus.');
  }
  const other = busy.get(slot.join('.')); if (other && other !== key) { if (old) Object.assign(sh.items[other], { b: old.b, c: old.c }); else return toast('Da steht schon etwas.'); }
  for (const x of geo().list) if (x.id !== f.id && st.m.shelf[x.id]) delete st.m.shelf[x.id].items[key];
  sh.items[key] = { name, b: slot[0], c: slot[1] }; delete st.m.none[key]; picked = key;
}

// ---------- Abgleich und Schluss ----------
function check(m) {
  const placed = new Set(live(m).flatMap(f => foodsIn(m, f).map(x => x.key))); const miss = new Map(); const ok = []; const none = [];
  for (const name of listOf(m.art)) { const key = keyOf(name); const cat = kl(name) || 'aktion'; if (m.none[key]) none.push(name); else if (placed.has(key)) ok.push(name); else { if (!miss.has(cat)) miss.set(cat, []); miss.get(cat).push(name); } }
  return { miss, ok, none };
}
function suggestFor(cat) {
  const m = st.m; const teil = live(m).find(f => shelf(f.id).nur?.[cat]); if (teil) return teil; const fs = live(m).filter(f => shelf(f.id).cats.length < MAXCATS); const near = f => Math.min(99, ...fs.filter(o => o !== f && shelf(o.id).cats.some(c => cat4(c).group === cat4(cat).group)).map(o => Math.hypot(o.x + o.w / 2 - f.x - f.w / 2, o.y + o.h / 2 - f.y - f.h / 2)));
  const score = f => { const s = shelf(f.id); return s.cats.length * 40 - (s.cats.some(c => cat4(c).group === cat4(cat).group) ? 45 : 0) + near(f); };
  return fs.sort((a, b) => score(a) - score(b))[0];
}
function abgleich(m) {
  if (placing) { const f = suggestFor(placing); return `<div class="planbox">${planSvg(m, { sug: f ? [f.id] : [], tap: 'hierhin' })}</div><div class="panel2"><h2>Wo steht ${esc(cat4(placing).name)}?</h2><p>Tippe im Plan auf das Regal. ${f ? `Mein Vorschlag blinkt: ${nameOf(f)}${shelf(f.id).cats.length ? `, neben ${esc(cat4(shelf(f.id).cats[0]).name)}` : ', noch leer'}.` : ''}</p></div><div class="foot">${btn('doch-nicht', 'Abbrechen', '', 'btn line')}${f ? btn('hier', 'Vorschlag nehmen', f.id) : ''}</div>`; }
  const { miss, ok, none } = check(m); const all = listOf(m.art).length - none.length; const open = [...miss.values()].flat().length;
  return `<div class="panel2"><div><p><span class="gross">${ok.length}</span> von ${all} üblichen Artikeln haben einen Platz</p><div class="meter" style="margin-top:10px"><i style="width:${all ? 100 * ok.length / all : 0}%"></i></div></div>
    ${open ? `<div><h2>Das fehlt noch</h2><p style="margin-top:4px">In ${m.art === 'drogerie' ? 'einer' : 'einem'} ${esc(ARTEN.find(a => a[0] === m.art)[1])} gibt es das meistens. Willst du es ergänzen?</p></div>
    ${miss.size > 1 ? btn('alle-ein', `Alle ${miss.size} Abteilungen einplanen`) : ''}
    ${[...miss].map(([c, l]) => `<section class="miss2"><h3>${catIcon(c)}${esc(cat4(c).name)}</h3><p class="soft">${esc(l.join(', '))}</p><div class="row wrap">${btn('wo', 'Einplanen', c, 'btn small')}${btn('gibtsnicht', 'Gibt es hier nicht', c, 'btn line small')}</div></section>`).join('')}` : '<div><h2>Nichts vergessen</h2><p style="margin-top:4px">Alles von der Standardliste hat einen Platz.</p></div>'}
    <details><summary>Einzelne Artikel prüfen (${ok.length + none.length})</summary><p class="soft small" style="margin-bottom:10px">Tippe an, was es in diesem Markt nicht gibt.</p><div class="catlist">${[...ok, ...none].map(n => `<button class="chip pick" data-do="einzel" data-arg="${esc(n)}" aria-pressed="${!m.none[keyOf(n)]}">${esc(n)}</button>`).join('')}</div></details>
    ${btn('liste', 'Standardliste bearbeiten', m.art, 'lnk')}</div>${foot('Weiter zum fertigen Plan')}`;
}
const EINKAUF = { supermarkt: ['Bananen', 'Brot', 'Vollmilch', 'Spaghetti', 'Gouda', 'Mineralwasser'], drogerie: ['Zahnpasta', 'Windeln', 'Waschmittel', 'Haferflocken'], getraenke: ['Mineralwasser', 'Apfelsaft', 'Bier', 'Chips'] };
function fertig(m) {
  const names = EINKAUF[m.art] || EINKAUF.supermarkt; const store = toStore(m); const used = usedCats(m); const items = names.map(n => ({ key: keyOf(n), cat: kl(n), name: n, alt: null })).filter(i => used.has(i.cat) || store.places[i.key]);
  const route = showWay && items.length ? plan(store, items) : null; const { miss } = check(m);
  if (zoom) return raum(); const f = sel && geo(m).list.find(o => o.id === sel);
  if (f) return `${planBox(m, f)}<div class="panel2 knapp">${shelfPanel(m, f)}</div><div class="foot one">${btn('regal-zu', 'Regal fertig')}</div>`;
  return `<div class="planbox">${planSvg(m, { route, tap: 'regal' })}</div><div class="panel2"><div><h2>${esc(m.name)} ist fertig</h2><p style="margin-top:4px">${live(m).length} Regale, ${used.size} Abteilungen.${miss.size ? ` ${miss.size === 1 ? 'Eine Abteilung fehlt' : `${miss.size} Abteilungen fehlen`} noch.` : ''} Tippe auf ein Regal, um es zu ändern.</p></div>
    ${items.length ? `<div class="weg4"><button class="chip pick" data-do="weg-zeigen" aria-pressed="${showWay}">Beispiel-Laufweg</button>${route ? `<p class="soft small">${esc(route.stops.flatMap(o => o.items.map(i => i.name)).join(', '))}</p>` : ''}</div>` : ''}</div>${foot('Markt speichern', true, 'fertig')}`;
}

// ---------- Bedienung ----------
/** Stand für „Rückgängig“ */
const merkt = () => JSON.stringify([st.m, S.standard]);
const zurueck4 = old => { [st.m, S.standard] = JSON.parse(old); auf = zuletzt = null; moving = null; render(); };
const toast = (text, old = null) => A.toast(text, old && (() => { if (app) zurueck4(old); }));   // nach dem Schließen gibt es hier nichts mehr zurückzunehmen
const undoable = (text, fn) => { const old = merkt(); fn(); render(); toast(text, old); };
function render(top = false) {
  S = A.state(); save(); const y = window.scrollY; app.innerHTML = VIEWS[st.view](); planGross(); document.body.classList.toggle('fest', voll);
  document.body.style.setProperty('--low', `${($('.vfuss') || $('.leit .foot'))?.offsetHeight + 12 || 84}px`); if (st.view === 'markt' && zoom) { drawStage(); drawPanel(); camera(); }
  if (st.view === 'markt' && st.m.step === 1) bindDraw(); window.scrollTo(0, top ? 0 : y);
}
/** Der Plan bekommt den Platz, den alles andere auf dem Bildschirm übrig lässt. Nur wenn das zu wenig ist, wird gescrollt. */
let hoch = null;
function planGross() {
  const svg = st.view === 'markt' && !voll && !zoom && app.querySelector(':scope > .planbox .map, :scope > .sticky .map, :scope > .around .planbox .map'); if (!svg) { hoch = null; return; }
  // Gerechnet wird in der eigenen Größe der App, deshalb offsetHeight statt der Maße auf dem Bildschirm
  const min = 110; svg.style.maxHeight = `${min}px`; const rest = [...app.children].reduce((n, e) => n + e.offsetHeight, 0) - svg.clientHeight; const h = Math.max(min, Math.floor(innerHeight / (S.opts.size / 100) - rest) - 1);
  svg.style.maxHeight = `${h}px`; const jetzt = svg.clientHeight; const wo = `${st.m.step}`;
  if (hoch?.wo === wo && jetzt - hoch.h > 2 && !matchMedia('(prefers-reduced-motion:reduce)').matches) svg.animate([{ maxHeight: `${hoch.h}px` }, { maxHeight: `${jetzt}px` }], { duration: 180, easing: 'ease-out' });
  hoch = { wo, h: jetzt };
}
const soft = () => { if (!zoom) return render(); save(); drawStage(); drawPanel(); };   // Kamera bleibt stehen
const go = step => { A.quiet(); const m = st.m; voll = step === 1; vorher = 0; form = [1, 1]; ganz(); if (m.step === 1) fest = JSON.stringify(m.shelf); else if (step === 1 && fest !== JSON.stringify(m.shelf)) { hist = []; vor = []; } bar1 = gr1 = null; wand = false; if (step === 1 && roh(m)) gr1 = Object.keys(m.grp)[0]; unsure = []; tip = addText = ''; auf = zuletzt = null; m.step = step; m.max = Math.max(m.max, step); zoom = more = over = false; placing = picked = moving = food = sel = null; query = ''; render(true); };
const freeze = (m, g) => Object.assign(m, { W: g.W, H: g.H, bars: g.bars }); const leer = () => ({ W: 28, H: 32, bars: [] });
/** Neue Form der Reihen übernehmen */
function reiheNeu(g, id) { const m = st.m; A.quiet(); if (!g) { render(); return toast('So groß passt es nicht mehr auf den Plan.'); } merke(); umbau(() => freeze(m, g)); m.grp = { ...m.grp, [id]: g.p }; const da = new Set(m.bars.map(b => b.id)); for (const k of Object.keys(m.shelf)) if (k.startsWith(`${id}.`) && !da.has(k.slice(0, -1))) delete m.shelf[k]; gr1 = id; bar1 = null; render(); }
const reiheStell = neu => { const r = gruppe(st.m); if (!r) return; let g = null;
  // Zu groß für den Plan: lieber kürzere Regale als ablehnen
  for (let L = neu.L || r.p.L; L >= 5 && !g; L--) g = G.stelleGruppe(flaeche(st.m), r.id, r.p, { ...neu, L }); reiheNeu(g, r.id);
};
/** Ein Regal mehr oder weniger an dieser Wand. Ohne Regale ist die Wand frei. */
const wandNeu = (k, d) => { const m = st.m; const n = wieViele(m, k) + d; if (n < 0 || n > wandHoch(m, k)) return; merke(); umbau(() => { m.walls[k] = n ? 1 : 0; if (n) m.walls[`${k}n`] = n; else delete m.walls[`${k}n`]; }); render(); };
const flaeche = m => ({ W: m.W, H: m.H, bars: m.bars, walls: m.walls });
/** Abteilung samt Auswahl aus einem alten Regal übernehmen */
function zieh(old, id, c) { const s = own(id); const war = s.cats.includes(c); const n = s.nur?.[c]; if (!war) put(id, c); if (old.nur?.[c] && (!war || n)) (s.nur ||= {})[c] = { ...n, ...old.nur[c] }; else delete s.nur?.[c]; if (old.ohne && !war) s.ohne = { ...s.ohne, ...old.ohne }; }
/** Ändert die Form. Hat eine Wand danach weniger Abschnitte, ziehen deren Abteilungen in die übrigen um. */
function umbau(fn) {
  const m = st.m; fn(); const now = geo(m).list; const ids = new Set(now.map(f => f.id));
  for (const id of Object.keys(m.shelf).filter(k => /^w[rbl]\d+$/.test(k) && !ids.has(k))) {
    const old = m.shelf[id]; const l = now.filter(f => f.wall === id[1] && !shelf(f.id).off).reverse(); if (!l.length) continue; delete m.shelf[id];
    for (const c of old.cats) { const f = l.find(x => shelf(x.id).cats.length < MAXCATS); if (f) zieh(old, f.id, c); }
    for (const x of Object.values(old.items)) { const f = l.find(y => shelf(y.id).cats.includes(kl(x.name))) || l[0]; stell(f, x.name); } picked = null;
  }
}
const bild = () => { const { W, H, bars, shelf: s, none, walls, grp } = st.m; return JSON.stringify({ W, H, bars, shelf: s, none, walls, grp }); };
const merke = () => { hist.push(bild()); vor = []; };
const schritt = (von, nach) => { const h = von.pop(); if (!h) return; nach.push(bild()); Object.assign(st.m, JSON.parse(h)); bar1 = null; A.quiet(); render(); };
const here = () => stand().f;
const aim = id => { const { tour } = geo(); const m = st.m; m.g = tour.findIndex(s => [...s.rechts, ...s.links].some(f => f.id === id)); m.f = [...tour[m.g].rechts, ...tour[m.g].links].findIndex(f => f.id === id); food = null; more = false; satz = tip = addText = ''; unsure = []; auf = zuletzt = null; A.quiet(); if (m.step === 4) sel = id; };
const folge = () => geo().tour.flatMap(s => [...s.rechts, ...s.links]);
const naechstes = () => { const l = folge(); const i = l.indexOf(here()); const f = [...l.slice(i + 1), ...l.slice(0, i)].find(x => !shelf(x.id).off && !shelf(x.id).cats.length); if (f) aim(f.id); return !!f; };
const put = (id, c) => { const s = own(id); delete s.nur?.[c]; if (s.cats.includes(c)) return; if (s.cats.length >= MAXCATS) return toast(`Mehr als ${MAXCATS} Abteilungen passen hier nicht hinein.`); regrid(s, () => s.cats.push(c)); delete s.off; };
/** Ändern sich die Abteilungen, wandern Lebensmittel mit ihrer Abteilung */
function regrid(s, change) { change(); const names = Object.values(s.items).map(x => x.name).slice(0, ROWS * COLS); const n = s.cats.length || 1; const old = s.items; s.items = {}; const busy = new Set(); for (const name of names) { const i = Math.max(0, s.cats.indexOf(kl(name))); const spots = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) spots.push([Math.floor(c * n / COLS) === i ? 0 : 1, r, c]); const x = old[keyOf(name)]; const keep = spots.find(p => !p[0] && p[1] === x.b && p[2] === x.c && !busy.has(`${p[1]}.${p[2]}`)); const p = keep || spots.sort((a, b) => a[0] - b[0]).find(q => !busy.has(`${q[1]}.${q[2]}`)); busy.add(`${p[1]}.${p[2]}`); s.items[keyOf(name)] = { name, b: p[1], c: p[2] }; } }
function setZoom(on) { zoom = on; picked = food = null; query = ''; render(on); }

const DO = {
  liste: a => { listArt = a; st.view = 'liste'; render(true); }, 'liste-zu': () => { if (!st.m) return schluss(); st.view = 'markt'; render(true); }, 'liste-art': a => { listArt = a; render(); },
  'liste-weg': n => undoable(`${n} entfernt`, () => { S.standard[listArt] = listOf(listArt).filter(x => x !== n); }), 'liste-reset': () => undoable('Vorgabe wiederhergestellt', () => { delete S.standard[listArt]; }),
  step: i => go(+i),
  art: a => { const m = st.m; if (ARTEN.some(x => `Mein ${x[1]}` === m.name) || m.name === 'Meine Drogerie') m.name = a === 'drogerie' ? 'Meine Drogerie' : `Mein ${ARTEN.find(x => x[0] === a)[1]}`; const frei = roh(m); const anders = JSON.stringify(anfang(a)) !== JSON.stringify(anfang(m.art)); m.art = a;
    if (frei) { Object.assign(m, aufbau(a)); hist = []; vor = []; } render(); if (!frei && anders) toast('Dein Plan bleibt, wie du ihn gestellt hast. Den üblichen Aufbau bekommst du mit einem neuen Markt.');
  },
  entry: k => { const m = st.m; m.entry = k; if (m.exit === k) m.exit = k === 'l' ? 'r' : 'l'; m.dir = k === 'l' ? 'mit' : 'gegen'; render(); }, exit: k => { st.m.exit = k; render(); }, dir: k => { st.m.dir = k; render(); }, wall: k => { merke(); st.m.walls[k] = st.m.walls[k] ? 0 : 1; render(); },
  rand: a => { const m = st.m; const d = a[1] === '+' ? 2 : -2; const g = G.rand(flaeche(m), a[0], d) || (voll && d < 0 ? G.rand(flaeche(m), a[0] === 'r' ? 'l' : 'o', d) : null); A.quiet(); if (!g) return toast(a[1] === '+' ? 'Größer geht es nicht.' : 'Kleiner geht es hier nicht, sonst fehlt der Gang vor einem Regal.'); merke(); ganz(); umbau(() => freeze(m, g)); render(); },
  voll: () => { if (!voll) vorher = window.scrollY; voll = !voll; form = [1, 1]; ganz(); A.quiet(); render(); if (!voll) window.scrollTo(0, vorher); $('[data-do=voll]').focus({ preventScroll: true }); },
  lupe: () => { const m = st.m; const b = m.bars.find(x => x.id === bar1) || gruppe(m); springe(b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: sicht.x + br(m) / sicht.k / 2, y: sicht.y + ho(m) / sicht.k / 2 }); },
  art2: v => {
    const m = st.m; const b = m.bars.find(x => x.id === bar1); m.two = +v; bar1 = null; if (m.two === 2 && b?.gr && gruppe(m, b.gr)) gr1 = b.gr; render();
    if (m.two === 2 && !gr1 && voll) toast(b?.gr ? 'Diese Reihen wurden einzeln verändert. Wische neue auf oder ändere die Regale einzeln.' : 'Wische ein Feld auf, darin entstehen Reihen.');
  }, barzu: () => { bar1 = gr1 = null; wand = false; render(); }, wand: () => { wand = !wand; bar1 = gr1 = null; render(); },
  ...Object.fromEntries(['l', 'b', 'r'].flatMap(k => [[`w${k}+`, () => wandNeu(k, 1)], [`w${k}-`, () => wandNeu(k, -1)]])),
  'gn+': () => reiheStell({ n: gruppe(st.m).p.n + 1 }), 'gn-': () => reiheStell({ n: gruppe(st.m).p.n - 1 }), 'gk+': () => reiheStell({ k: gruppe(st.m).p.k + 1 }), 'gk-': () => reiheStell({ k: gruppe(st.m).p.k - 1 }),
  go: o => {
    const m = st.m; const r = gruppe(m); if (!r) return; if (r.p.o === o) { if (o === 's') reiheStell({ v: ((r.p.v || 0) + 1) % (r.p.k > 1 ? 3 : 2) }); return; }
    const leer = !Object.entries(m.shelf).some(([k, s]) => k.startsWith(`${r.id}.`) && (s.cats.length || Object.keys(s.items).length)); const g = G.stelleGruppe(flaeche(m), r.id, r.p, G.richtung(r, o, leer)); if (!g) return toast('So passt es nicht mehr auf den Plan.');
    merke(); const to = o !== 'l' ? { l: 'o', r: 'u' } : { o: 'l', u: 'r' }; for (const k of Object.keys(m.shelf)) if (k.startsWith(`${r.id}.`) && to[k.at(-1)]) { m.shelf[k.slice(0, -1) + to[k.at(-1)]] = m.shelf[k]; delete m.shelf[k]; }
    umbau(() => freeze(m, g)); m.grp = { ...m.grp, [r.id]: g.p }; render(); if (o === 's') toast('Tippe noch einmal auf „Schräg“, um die Regale andersherum zu drehen.');
  },
  gweg: () => { const m = st.m; merke(); m.bars = m.bars.filter(b => b.gr !== gr1); for (const k of Object.keys(m.shelf)) if (k.startsWith(`${gr1}.`)) delete m.shelf[k]; gr1 = null; render(); },
  barweg: () => { const m = st.m; merke(); m.bars = m.bars.filter(b => b.id !== bar1); for (const k of ['s', 'l', 'r', 'o', 'u']) delete m.shelf[bar1 + k]; bar1 = null; render(); },
  aendern: v => {
    const m = st.m; const b = m.bars.find(x => x.id === bar1); const two = +v; if (!!b.two === !!two) return; const flat = b.w > b.h; const [w, x] = flat ? ['h', 'y'] : ['w', 'x']; const t = two ? 4 : 2; const g = G.setze(flaeche(m), { ...b, flat, two, [w]: t, [x]: Math.max(2, b[x] + Math.trunc((b[w] - t) / 2)) }); if (!g) return toast('Der Plan ist schon sehr groß. Nimm erst ein Regal weg.');
    merke(); const sides = two ? ['s'] : ['l', 'r', 'o', 'u']; const old = sides.map(k => m.shelf[b.id + k]).filter(Boolean); for (const k of sides) delete m.shelf[b.id + k];
    if (old.length) { const cats = [...new Set(old.flatMap(o => o.cats))].slice(0, MAXCATS); const items = Object.assign({}, ...old.map(o => o.items)); const to = b.id + (two ? (flat ? 'u' : 'r') : 's'); m.shelf[to] = { cats: [], items }; for (const o of old) for (const c of o.cats) if (cats.includes(c)) zieh(o, to, c); m.shelf[to].cats = cats; regrid(m.shelf[to], () => {}); }
    umbau(() => freeze(m, g)); render();
  },
  leer: () => { const m = st.m; merke(); freeze(m, leer()); ganz(); Object.assign(m, { shelf: {}, none: {}, walls: { r: 1, b: 1, l: 1 }, g: 0, f: 0, max: 1, grp: {} }); bar1 = gr1 = null; render(); toast('Alles zurückgesetzt. Der Pfeil oben links holt es zurück.'); },
  'zurueck-strich': () => schritt(hist, vor), 'vor-strich': () => schritt(vor, hist),
  vor: d => { const l = folge(); aim(l[(l.indexOf(here()) + +d + l.length) % l.length].id); render(true); },
  passt: () => { const id = here().id; (proposal(st.m)[id] || []).forEach(c => put(id, c)); if (!naechstes()) toast('Alle Regale sind gefüllt.'); render(true); }, leeres: () => { naechstes(); render(true); }, 'zum-abgleich': () => go(3), 'regal-zu': () => { sel = food = null; render(true); },
  ran3: () => { auf = null; setZoom(true); },
  dazu: n => { unsure = unsure.filter(x => x !== n); undoable(`${n} steht jetzt hier`, () => { einzeln(here(), n, kl(n) || 'aktion'); picked = food = null; }); }, 'unklar-weg': () => { unsure = []; render(); }, hoeren: () => hoeren(),
  umzug: () => { moving = zuletzt; auf = zuletzt = null; render(true); }, 'doch-hier': () => { moving = null; render(); },
  auf: a => { auf = a; addText = ''; zuletzt = null; render(); }, zu: () => { auf = zuletzt = null; addText = ''; render(); },
  tog: n => { const m = st.m; const f = here(); const key = keyOf(n); if (foodsIn(m, f).some(x => x.key === key)) { if (auf === 'extra') delete own(f.id).items[key]; else fort(f, { key }); zuletzt = n; } else { hin4(n, key); zuletzt = null; } bleib(); },
  alle4: () => { const s = own(here().id); delete s.nur?.[auf]; for (const x of c4(st.m, [auf])) { delete st.m.none[x.key]; delete s.ohne?.[x.key]; } zuletzt = null; bleib(); },
  keine4: () => { const f = here(); const wo = new Set(live(st.m).filter(o => o.id !== f.id).flatMap(o => foodsIn(st.m, o).map(x => x.key))); const s = own(f.id); for (const x of foodsIn(st.m, f).filter(x => x.cat === auf)) { delete s.items[x.key]; if (s.nur?.[auf]) delete s.nur[auf][x.key]; else if (wo.has(x.key)) (s.ohne ||= {})[x.key] = 1; else st.m.none[x.key] = 1; } zuletzt = null; bleib(); },
  abt: c => { const s = own(here().id); if (s.cats.includes(c)) delete s.nur?.[c]; if (s.cats.includes(c)) regrid(s, () => { s.cats = s.cats.filter(x => x !== c); }); else put(here().id, c); bleib(); },
  rein: n => rein(n),
  weg: () => setZoom(false), cat: c => { put(here().id, c); soft(); },
  catweg: c => { const s = own(here().id); delete s.nur?.[c]; regrid(s, () => { s.cats = s.cats.filter(x => x !== c); }); soft(); },
  kein: () => { const s = own(here().id); if (s.off) delete s.off; else Object.assign(s, { off: 1, cats: [], items: {}, nur: {}, ohne: {} }); soft(); },
  rest: () => { const p = proposal(st.m); const n = Object.keys(p).length; if (!n) return toast('Alle üblichen Abteilungen haben schon ein Regal.'); undoable(`${n} Regale gefüllt. Geh sie durch und ändere, was nicht stimmt.`, () => { for (const [id, l] of Object.entries(p)) l.forEach(c => put(id, c)); }); },
  stell: n => { stell(here(), n); soft(); }, raus: () => { delete own(here().id).items[picked]; picked = null; soft(); }, leerregal: () => { const s = own(here().id); s.items = {}; picked = null; soft(); },
  wo: c => { placing = c; render(true); }, 'doch-nicht': () => { placing = null; render(); }, hier: id => { const c = placing; placing = null; undoable(`${cat4(c).name} eingeplant`, () => put(id, c)); },
  'alle-ein': () => undoable('Alles eingeplant', () => { const ok = new Set(check(st.m).miss.keys()); for (const [id, l] of Object.entries(proposal(st.m))) l.filter(c => ok.has(c)).forEach(c => put(id, c)); for (const c of check(st.m).miss.keys()) { const f = suggestFor(c); if (f) put(f.id, c); } }),
  gibtsnicht: c => undoable(`${cat4(c).name} gibt es hier nicht`, () => { for (const n of check(st.m).miss.get(c)) st.m.none[keyOf(n)] = 1; }), einzel: n => { const k = keyOf(n); if (st.m.none[k]) delete st.m.none[k]; else st.m.none[k] = 1; const o = $('details').open; render(); $('details').open = o; },
  'weg-zeigen': () => { showWay = !showWay; render(); },
  weiter: () => go(Math.min(4, st.m.step + 1)),
  zurueck: () => { const m = st.m; if (placing) { placing = null; return render(); } if (moving) { moving = null; return render(); } if (zoom) return setZoom(false); if (sel) { sel = null; return render(true); } if (m.step) return go(m.step - 1); schluss(); },
  fertig: () => speichern(),
};
const klick = e => {
  e.stopPropagation(); const t = e.target.closest('[data-tap]');
  if (t) {
    const { x, y } = feldAn(t, e); const off = f => { if (f.a) { const [u, v] = toLocal(f, x, y); return Math.hypot(Math.max(-u, 0, u - f.w), Math.max(-v, 0, v - f.h)); } return Math.hypot(Math.max(f.x - x, 0, x - f.x - f.w), Math.max(f.y - y, 0, y - f.y - f.h)); };
    const f = (t.dataset.tap === 'hierhin' || moving ? live(st.m) : geo().list).reduce((a, b) => (!a || off(b) < off(a) ? b : a), null); if (!f || off(f) > 1.5) return;
    if (t.dataset.tap === 'hierhin') return DO.hier(f.id);
    if (moving) { const n = moving; moving = null; if (f.id === here().id) return render(); const old = merkt(); stell(f, n); picked = null; render(); return toast(`${n} steht jetzt: ${title(f)}`, old); }
    aim(f.id); return render(true);
  }
  const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; const { do: act, arg } = b.dataset;
  DO[act](arg);
  // Nach dem Neuzeichnen bleibt der Fokus am selben Knopf, wichtig für Vorlese-Funktion und Tastatur
  if (app && !b.isConnected && document.activeElement === document.body) [...app.querySelectorAll(`[data-do="${act}"]`)].find(x => x.dataset.arg === arg)?.focus({ preventScroll: true });
};
const tippe = e => { e.stopPropagation(); if (e.target.id === 'name') { st.m.name = e.target.value || 'Mein Markt'; { const h = $('.bar h1'); if (h) h.textContent = st.m.name; } save(); } if (e.target.id === 'neu-in') { addText = e.target.value; $('#neu-liste').innerHTML = more4(); } if (e.target.id === 'satz') satz = e.target.value; if (e.target.id === 'such') { query = e.target.value; soft(); } };
const sende = e => { e.preventDefault(); e.stopPropagation(); if (e.target.id === 'neu-form') { const t = addText.trim(); if (t) rein(t); return; } if (e.target.id === 'sag') { const t = $('#satz').value.trim(); if (t) sagen(t); $('#satz')?.focus({ preventScroll: true }); return; } const n = $('#add-name').value.trim(); if (!n) return; if (listOf(listArt).some(x => keyOf(x) === keyOf(n))) return toast(`${n} steht schon auf der Liste.`); S.standard[listArt] = [...listOf(listArt), n]; render(); $('#add-name').focus(); toast(`${n} steht jetzt bei ${kl(n) ? cat4(kl(n)).name : 'Ohne Abteilung'}`); };
const angepasst = () => { if (!app) return; camera(); planGross(); if (voll) passe(); };
window.addEventListener('resize', angepasst);
document.addEventListener('keydown', e => { if (!app || e.key !== 'Escape') return; if (auf) DO.zu(); else if (voll) DO.voll(); });

/** Im Vollbild füllt der Plan die ganze freie Fläche, nicht nur seine eigene Form. */
function passe() { const q = $('#draw svg')?.getBoundingClientRect(); if (!q?.width || !q.height) return; const m = st.m; const e = Math.min(q.width / m.W, q.height / m.H); form = [q.width / e / m.W, q.height / e / m.H]; zeigeSicht(); }

/** Gänge mit dem Finger wischen */
function bindDraw() {
  const box = $('#draw'); let a = null; if (voll) passe();
  const at = e => feldAn(box.querySelector('svg'), e);
  const g = () => flaeche(st.m); const chosen = () => st.m.bars.find(b => b.id === bar1); const on = (b, p) => { if (b?.a) { const [u, v] = toLocal(b, p.x, p.y); return u >= -0.7 && v >= -0.7 && u <= b.w + 0.7 && v <= b.h + 0.7; } return b && p.x >= b.x - 0.7 && p.x <= b.x + b.w + 0.7 && p.y >= b.y - 0.7 && p.y <= b.y + b.h + 0.7; };
  const moved = p => { const b = chosen(); return { ...b, x: Math.min(st.m.W - 2 - b.w, Math.max(2, Math.round(b.x + p.x - a.x))), y: Math.min(st.m.H - 2 - b.h, Math.max(2, Math.round(b.y + p.y - a.y))) }; };
  const finger = new Map(); let zwei = null; let wo = null; let rand = 0;
  const feld = (x, y) => { const q = box.querySelector('svg').getBoundingClientRect(); return [(x - q.left) / q.width, (y - q.top) / q.height]; };
  const griff = () => { const [p, q] = [...finger.values()]; return { d: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)), u: feld((p.x + q.x) / 2, (p.y + q.y) / 2) }; };
  const wahl = () => chosen() || gruppe(st.m); const id2 = () => `g${Date.now().toString(36)}`;
  // Reihen: am Griff größer ziehen, verschieben oder neu aufwischen. x, y, p und die Regale darin
  const feldP = G.feld;
  const viele = b => {
    const r = a.r; if (a.griff) return { x: r.x, y: r.y, p: feldP(r.w + b.x - a.x, r.h + b.y - a.y, r.p) };
    if (r) return { x: Math.min(st.m.W - 4 - r.w, Math.max(4, Math.round(r.x + b.x - a.x))), y: Math.min(st.m.H - 4 - r.h, Math.max(4, Math.round(r.y + b.y - a.y))), p: r.p };
    if (a.move || st.m.two !== 2) return null; const w = Math.abs(b.x - a.x); const h = Math.abs(b.y - a.y); return { x: Math.round(Math.min(a.x, b.x)), y: Math.round(Math.min(a.y, b.y)), p: feldP(w, h, { k: 1, o: h < 4 && w > h ? 'q' : 'l' }) };
  };
  const male = () => { const b = at(wo); const far = Math.hypot(b.x - a.x, b.y - a.y); const v = far > (a.r ? 0.7 : 2) && viele(b); const draft = v ? G.lage('neu', v.x, v.y, v.p) : a.r ? null : a.move ? (far > 0.7 ? moved(b) : null) : far >= 2 && st.m.two !== 2 ? G.strich(g(), a, b, st.m.two) : null; box.innerHTML = planSvg(st.m, { bar: wahl(), draft, nah: 1 }); return draft; };
  // Am Rand des Ausschnitts läuft der Plan mit, damit lange Regale auch vergrößert gehen
  const mit = () => {
    rand = 0; if (!a || sicht.k <= 1) return; const m = st.m; const q = box.querySelector('svg').getBoundingClientRect(); const zug = (v, lo, hi) => v < lo + 24 ? Math.max(-1, (v - lo - 24) / 40) : v > hi - 24 ? Math.min(1, (v - hi + 24) / 40) : 0;
    const alt = [sicht.x, sicht.y]; const t = 5 / (q.width * sicht.k / br(m)); sicht.x += zug(wo.clientX, q.left, q.right) * t; sicht.y += zug(wo.clientY, q.top, q.bottom) * t; halte(m); if (sicht.x === alt[0] && sicht.y === alt[1]) return;
    zeigeSicht(); male(); rand = requestAnimationFrame(mit);
  };
  const halt = () => { cancelAnimationFrame(rand); rand = 0; };
  box.addEventListener('pointerdown', e => {
    if (e.isPrimary) { finger.clear(); zwei = null; } finger.set(e.pointerId, { x: e.clientX, y: e.clientY }); box.setPointerCapture(e.pointerId); A.quiet(); cancelAnimationFrame(fahrt);
    if (finger.size === 2) { halt(); a = null; tipp = null; box.innerHTML = planSvg(st.m, { bar: wahl(), nah: 1 }); const o = griff(); zwei = { d: o.d, k: sicht.k, x: sicht.x + o.u[0] * br(st.m) / sicht.k, y: sicht.y + o.u[1] * ho(st.m) / sicht.k }; return; }
    if (finger.size > 2 || zwei) return; wo = { clientX: e.clientX, clientY: e.clientY }; a = at(e); a.move = on(chosen(), a); const r = gruppe(st.m); if (r) { const px = box.querySelector('svg').getBoundingClientRect().width / br(st.m) * sicht.k; a.griff = Math.hypot(a.x - r.x - r.w, a.y - r.y - r.h) * px < 26; if (a.griff || on(r, a)) a.r = r; }
  });
  box.addEventListener('pointermove', e => {
    if (!finger.has(e.pointerId)) return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zwei) { if (finger.size < 2) return; const m = st.m; const o = griff(); const k = Math.min(nahMax(m), Math.max(1, zwei.k * o.d / zwei.d)); sicht = { k, x: zwei.x - o.u[0] * br(m) / k, y: zwei.y - o.u[1] * ho(m) / k }; return zeigeSicht(); }
    if (!a) return; wo = { clientX: e.clientX, clientY: e.clientY }; if (male() && !rand) rand = requestAnimationFrame(mit);
  });
  box.addEventListener('pointercancel', e => { finger.delete(e.pointerId); halt(); a = null; if (!finger.size) { zwei = null; render(); } });
  box.addEventListener('pointerup', e => {
    finger.delete(e.pointerId); halt(); if (zwei) { if (!finger.size) { zwei = null; if (sicht.k < 1.08) ganz(); zeigeSicht(); } return; }
    if (!a) return; const b = at(e); const m = st.m; const far = Math.hypot(b.x - a.x, b.y - a.y); let put1 = null;
    const v = far > (a.r ? 0.7 : 2) && viele(b); if (v) { const { r, griff } = a; a = null; tipp = null; if (griff) return v.p.n === r.p.n && v.p.L === r.p.L ? render() : reiheStell(v.p); const id = r?.id || id2(); return reiheNeu(G.setzeGruppe(g(), id, v.x, v.y, v.p, !r), id); }
    if (a.move && far > 0.7) put1 = moved(b); else if (!a.move && !a.r && far >= 2 && m.two !== 2) { put1 = { ...G.strich(g(), a, b, m.two), two: m.two || 0, id: `m${Date.now().toString(36)}${m.bars.length}` }; bar1 = null; }
    a = null; if (!put1) {
      const t = tipp; tipp = { t: e.timeStamp, x: e.clientX, y: e.clientY, p: b, bar: bar1, gr: gr1 };
      if (t && e.timeStamp - t.t < 350 && Math.hypot(t.x - e.clientX, t.y - e.clientY) < 30) { tipp = null; bar1 = t.bar; gr1 = t.gr; render(); return springe(t.p); }
      const l = m.bars.filter(x => on(x, b)); const o = l.find(x => b.x >= x.x && b.x <= x.x + x.w && b.y >= x.y && b.y <= x.y + x.h) || l[0]; const war = gr1; const vorBar = bar1; bar1 = gr1 = null; if (o?.a) m.two = 2; if (o && m.two === 2 && gruppe(m, o.gr)) gr1 = o.gr === war ? null : o.gr; else if (o && o.id !== vorBar) bar1 = o.id; wand = false; return render(); }
    tipp = null;
    const next = G.setze(g(), put1); if (!next) { render(); return toast('Der Plan ist schon sehr groß. Nimm erst ein Regal weg.'); }
    gr1 = null; merke(); umbau(() => freeze(m, next)); render(); if (next.more) toast('Es war eng, der Plan ist etwas gewachsen.');
  });
  // Kleiner Plan unten rechts: mit einem Finger woandershin
  const k = $('#mini'); if (!k) return; const hin = e => { const q = k.querySelector('svg')?.getBoundingClientRect(); if (!q) return; const m = st.m; sicht.x = (e.clientX - q.left) / q.width * m.W - br(m) / sicht.k / 2; sicht.y = (e.clientY - q.top) / q.height * m.H - ho(m) / sicht.k / 2; zeigeSicht(); };
  k.addEventListener('pointerdown', e => { cancelAnimationFrame(fahrt); k.setPointerCapture(e.pointerId); hin(e); }); k.addEventListener('pointermove', e => { if (k.hasPointerCapture(e.pointerId)) hin(e); });
}
/** Lebensmittel im Regal antippen oder ziehen */
let drag = null;
document.addEventListener('pointerdown', e => { const it = app && zoom && e.target.closest('.sh.cur .it'); if (it && e.isPrimary) drag = { it, x: e.clientX, y: e.clientY, name: it.title }; });
document.addEventListener('pointermove', e => {
  if (!drag) return; if (!drag.g && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
  if (!drag.g) { drag.g = Object.assign(document.createElement('div'), { className: 'ghost', innerHTML: drag.it.innerHTML }); app.append(drag.g); drag.it.classList.add('lift'); }
  const k = 100 / S.opts.size; drag.g.style.left = `${e.clientX * k}px`; drag.g.style.top = `${e.clientY * k}px`;
});
const drop = e => {
  if (!drag) return; const d = drag; drag = null; d.g?.remove(); d.it.classList.remove('lift'); if (e.type === 'pointercancel') return; const f = here(); const r = $('.sh.cur').getBoundingClientRect(); const k = r.height / 400;
  if (!d.g) { const [b, c] = d.it.dataset.slot.split('.').map(Number); if (picked === d.it.dataset.key) picked = null; else stell(f, d.name, [b, c]); return soft(); }
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top - 20 || e.clientY > r.bottom + 20) return;
  const c = Math.min(COLS - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * COLS))); const b = Math.min(ROWS - 1, Math.max(0, Math.floor(((e.clientY - r.top) / k - 46) / 86))); stell(f, d.name, [b, c]); soft();
};
document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);

// ---------- Anfang und Ende ----------
/** Der fertige Markt kommt zu den Märkten. Wer ihn ändert, behält von Hand gemerkte Plätze. */
function speichern() {
  const m = st.m; const old = S.stores.find(x => x.id === m.id);
  // Neue Lebensmittel kennt danach die ganze App. Eigene Abteilungen gelten in jedem Markt, alles andere bleibt bei diesem.
  for (const f of live(m)) for (const x of foodsIn(m, f)) if (m.own[x.key]) { const cat = m.own[x.key]; if (immer(x.name) === cat) continue; if (!immer(x.name) || S.custom.some(c => c.id === cat)) teach(S, { key: x.key, name: x.name }, cat); else remember(S, x); }
  bekannt = null; const store = toStore(m); const alt = old?.guide && bereinigt(structuredClone(old.guide)); const war = alt ? fuer(alt, () => toStore(alt)).places : {};
  if (old) {
    const faecher = new Set(store.shelves.flatMap(s => s.cats.map(c => `${s.id}/${c}`)));
    for (const key of new Set([...Object.keys(old.places), ...Object.keys(war)])) if (old.places[key] !== war[key] && store.places[key] === war[key]) { if (!old.places[key]) delete store.places[key]; else if (faecher.has(old.places[key])) store.places[key] = old.places[key]; }
  }
  const { id = uid('m'), step, max, g, f, ...guide } = m; const neu4 = { id, sample: false, ...store, guide };
  S.drafts = andere(m); S.stores = old ? S.stores.map(x => (x === old ? neu4 : x)) : [...S.stores, neu4]; S.storeId = id; st.m = null; schluss({ id, neu: !old });
}
/** Rechnet mit einem anderen Leitfaden als dem offenen */
function fuer(m, fn) { const war = st.m; st.m = m; try { return fn(); } finally { st.m = war; } }
/** Abteilungen, die es nicht mehr gibt, kommen aus dem Leitfaden heraus */
function bereinigt(m) {
  const da = id => !!catInfo(S, id).id; for (const s of Object.values(m.shelf)) s.cats = s.cats.filter(da); for (const [k, c] of Object.entries(m.own)) if (!da(c)) delete m.own[k]; return m;
}
function schluss(fertig = null) {
  A.quiet(); if (st.m) save(); app.remove(); app = null; st = { view: 'markt', m: null }; bekannt = null; hoch = null; voll = zoom = false; document.body.classList.remove('fest'); A.done(fertig);
}

export const isOpen = () => !!app;
export const redraw = () => render();
/** Schließt den Leitfaden, Angefangenes bleibt liegen */
export const close = () => { if (app) schluss(); };
/** Zurück-Taste des Handys: erst Fenster, dann Schritt für Schritt zurück */
export function back() {
  if (st.view === 'liste') return DO['liste-zu'](); if (auf) return DO.zu(); if (st.m.step === 1 && (bar1 || gr1 || wand)) return DO.barzu(); DO.zurueck();
}
/** Ist der Markt noch so, wie ihn der Leitfaden gebaut hat? Nur dann lässt er sich damit weiter ändern. */
export function matches(state, store) {
  if (!store.guide) return false; S = state; const { w, h, entry, exit, shelves } = store;
  return JSON.stringify(shape(bereinigt(structuredClone(store.guide)))) === JSON.stringify({ w, h, entry, exit, shelves: shelves.map(({ id, x, y, w: b, h: l, a, cats }) => ({ id, x, y, w: b, h: l, ...(a ? { a } : {}), cats })) });
}
/**
 * Öffnet den Leitfaden im Element root. link verbindet ihn mit der App: state, save, toast, quiet, hears, listen und done.
 * draft: angefangener Markt, store: fertiger Markt, list: nur die Standardliste dieser Marktart. Ohne alles beginnt ein neuer Markt.
 */
export function open(root, link, { draft = null, store = null, list = null, name = '' } = {}) {
  A = link; S = A.state(); bekannt = null; memo = {}; app = document.createElement('div'); app.className = 'leit'; root.append(app);
  for (const [type, fn] of [['click', klick], ['input', tippe], ['submit', sende]]) app.addEventListener(type, fn);
  hist = []; vor = []; fest = ''; showWay = true; satz = ''; hoch = null;
  if (list) { st = { view: 'liste', m: null }; listArt = list; return render(true); }
  const m = bereinigt(structuredClone(draft || (store ? { ...store.guide, id: store.id, name: store.name, step: 4, max: 4, g: 0, f: 0 } : { ...neu(), ...(name && { name }) })));
  begin = draft ? '' : inhalt(m); st = { view: 'markt', m }; go(m.step);
}
