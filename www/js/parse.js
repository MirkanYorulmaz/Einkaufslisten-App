// Macht aus eingetipptem oder eingefügtem Text einzelne Artikel mit Menge.
import { classify, isKnown } from './catalog.js';
import { check } from './spell.js';

const UNITS = {
  g: 'g', gr: 'g', gramm: 'g', kg: 'kg', kilo: 'kg', kilogramm: 'kg', ml: 'ml', l: 'l', liter: 'l', cl: 'cl', dl: 'dl',
  el: 'EL', essloffel: 'EL', esslöffel: 'EL', tl: 'TL', teelöffel: 'TL',
  stk: '', stück: '', stücke: '', st: '', x: '', mal: '',
  pck: 'Pck.', pkg: 'Pck.', pkt: 'Pck.', packung: 'Pck.', packungen: 'Pck.', päckchen: 'Pck.', paket: 'Pck.', pakete: 'Pck.', pack: 'Pck.',
  dose: 'Dose', dosen: 'Dose', glas: 'Glas', gläser: 'Glas', flasche: 'Flasche', flaschen: 'Flasche', fl: 'Flasche',
  becher: 'Becher', bund: 'Bund', zehe: 'Zehe', zehen: 'Zehe', prise: 'Prise', prisen: 'Prise', scheibe: 'Scheibe', scheiben: 'Scheibe',
  tüte: 'Tüte', tüten: 'Tüte', beutel: 'Beutel', netz: 'Netz', kopf: 'Kopf', köpfe: 'Kopf', tafel: 'Tafel', tafeln: 'Tafel',
  kasten: 'Kasten', kästen: 'Kasten', kiste: 'Kiste', kisten: 'Kiste', rolle: 'Rolle', rollen: 'Rolle', handvoll: 'Handvoll', tasse: 'Tasse', tassen: 'Tasse',
};
const PLURAL = { Dose: 'Dosen', Glas: 'Gläser', Flasche: 'Flaschen', Zehe: 'Zehen', Prise: 'Prisen', Scheibe: 'Scheiben', Tüte: 'Tüten', Kopf: 'Köpfe', Tafel: 'Tafeln', Kasten: 'Kästen', Kiste: 'Kisten', Rolle: 'Rollen', Tasse: 'Tassen', Netz: 'Netze' };
const FRACTION = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NUM = '(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s?[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])';
const UNIT = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const FRONT = new RegExp(`^(?:ca\\.?\\s*|etwa\\s+)?(${NUM})(?:\\s*(?:-|–|bis)\\s*(${NUM}))?\\s*(?:(${UNIT})\\b\\.?(?:\\(n\\)|/n)?(?![a-zäöüß]))?\\s*(.+)$`, 'i');
const UNIT_FRONT = new RegExp(`^(${UNIT.replace(/\bx\|/, '')})\\.?\\s+(.+)$`, 'i');
const BACK = new RegExp(`^(.+?)[\\s:,]+(?:x\\s?)?(${NUM})\\s*(${UNIT})?\\.?$`, 'i');

function toNumber(s) {
  let sum = 0;
  let rest = s.replace(/[½¼¾⅓⅔⅛]/g, c => { sum += FRACTION[c]; return ' '; }).trim();
  for (const part of rest.split(/\s+/).filter(Boolean)) {
    const [a, b] = part.replace(',', '.').split('/');
    sum += b ? Number(a) / Number(b) : Number(a);
  }
  return Number.isFinite(sum) && sum > 0 ? sum : null;
}

const unitOf = u => (u ? UNITS[u.toLowerCase()] ?? '' : '');
const tidy = s => {
  const t = s.replace(/\s+/g, ' ').replace(/^[\s\-–•*·,.:]+|[\s,;:.]+$/g, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Ein Artikel: „500 g Mehl“, „Milch 2x“, „2 Dosen Tomaten“ */
export function parseItem(text) {
  let s = text.replace(/\u00a0/g, ' ').replace(/^\s*(?:(?:[-–•*·▢☐☑✓✔○●]|\[[ xX]?\]|\d+[.)](?=\s))\s*)+/, '').replace(/\([^)]*\)/g, ' ').trim();
  if (!s) return null;
  s = s.replace(/^(eine?n?|einer)\s+/i, '1 ').replace(/^(halbe[rs]?)\s+/i, '½ ');
  let n = null; let u = ''; let name = s;
  let m = s.match(FRONT);
  if (m) [n, u, name] = [toNumber(m[2] || m[1]), unitOf(m[3]), m[4]];
  else if ((m = s.match(BACK)) && /[a-zäöü]/i.test(m[1])) [name, n, u] = [m[1], toNumber(m[2]), unitOf(m[3])];
  else if ((m = s.match(UNIT_FRONT))) [n, u, name] = [1, unitOf(m[1]), m[2]];
  name = tidy(name);
  if (!/[a-zäöüß]/i.test(name)) return null;
  if (u === 'cl') [n, u] = [n * 10, 'ml'];
  if (u === 'dl') [n, u] = [n * 100, 'ml'];
  return { name: name.slice(0, 80), n, u };
}

const splitLine = line => line
  .split(/;|,(?!\d)|\s+(?:und|&)\s+(?=\S)/i)
  .flatMap(part => {
    // Diktiert ohne Komma: „Milch Butter Brot“ nur trennen, wenn jedes Wort für sich bekannt ist
    const w = part.trim().split(/\s+/);
    return w.length > 2 && !isKnown(part) && w.every(isKnown) ? w : [part];
  });

/** Freier Text, z. B. eine Notiz oder Nachricht. Überschriften („Obst:“) werden übersprungen. */
export function parseList(text) {
  return text.split(/\r?\n/)
    .filter(line => !/:\s*$/.test(line))
    .flatMap(splitLine).map(parseItem).filter(Boolean);
}

/** Zutatenliste eines Rezepts: eine Zutat je Zeile, Zusätze hinter dem Komma fallen weg. */
export function parseIngredients(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim() && !/:\s*$/.test(l));
  if (lines.length === 1) return parseList(text);
  return lines.map(l => parseItem(l.replace(/,(?!\d).*$/, ''))).filter(Boolean);
}

/** Zählt Mengen zusammen: 500 g + 0,7 kg = 1,2 kg; Unvereinbares bleibt nebeneinander. */
export function sumAmounts(parts) {
  const sums = new Map();
  for (let { n, u } of parts) {
    if (!n) continue;
    if (u === 'kg') [n, u] = [n * 1000, 'g'];
    if (u === 'l') [n, u] = [n * 1000, 'ml'];
    sums.set(u, (sums.get(u) || 0) + n);
  }
  return [...sums].map(([u, n]) => ({ n, u }));
}

const num = n => String(Math.round(n * 100) / 100).replace('.', ',');
export function formatAmount({ n, u }) {
  if (!n) return '';
  if (u === 'g' && n >= 1000) return `${num(n / 1000)} kg`;
  if (u === 'ml' && n >= 1000) return `${num(n / 1000)} l`;
  if (!u) return num(n);
  return `${num(n)} ${n > 1 && PLURAL[u] ? PLURAL[u] : u}`;
}
/** „500 g“ oder „1 + 2 Dosen“; null, wenn etwas davon keine Menge ist */
export function parseAmounts(text) {
  if (!text.trim()) return [];
  const list = text.split('+').map(t => parseItem(`${t.trim()} Artikel`));
  return list.every(i => i?.n && i.name === 'Artikel') ? sumAmounts(list) : null;
}

/** Nächste runde Menge nach oben (dir 1) oder unten (dir -1); 0 heißt: nichts mehr übrig */
export function stepAmount({ n, u }, dir) {
  if (u !== 'g' && u !== 'ml') return Math.max(0, Math.round((n + dir) * 1000) / 1000);
  const at = dir > 0 ? n : n - 1;
  const step = at < 100 ? 10 : at < 500 ? 50 : at < 2000 ? 100 : 500;
  return Math.max(0, dir > 0 ? (Math.floor(n / step) + 1) * step : (Math.ceil(n / step) - 1) * step);
}
export const formatAmounts = parts => sumAmounts(parts).map(formatAmount).join(' + ');

/**
 * Zerlegt Text in Artikel samt Abteilung und berichtigt Tippfehler.
 * was = ursprünglicher Name, wenn berichtigt wurde; hints = Vorschläge bei Unbekanntem.
 * choices: Entscheidungen aus dem Einfügen-Fenster je Name: { keep } | { name } | { cat }
 */
export function recognise(text, state, choices = {}) {
  return parseList(text).map(i => {
    const choice = choices[i.name] || {};
    const { fix, hints } = choice.keep ? { fix: null, hints: [] } : check(i.name, state);
    const name = choice.name || fix || i.name;
    const cat = choice.cat || classify(name, state.learned, i.u);
    return { ...i, name, cat, was: name === i.name ? null : i.name, typed: i.name, hints: cat ? [] : hints };
  });
}
