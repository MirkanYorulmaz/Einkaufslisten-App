// Macht aus eingetipptem oder eingefügtem Text einzelne Artikel mit Menge.
import { classify, isKnown, keyOf, PRODUCTS } from './catalog.js';
import { check } from './spell.js';

const UNITS = {
  pfund: 'pfund', g: 'g', gr: 'g', gramm: 'g', kg: 'kg', kilo: 'kg', kilogramm: 'kg', ml: 'ml', l: 'l', liter: 'l', cl: 'cl', dl: 'dl',
  el: 'EL', essloffel: 'EL', esslöffel: 'EL', tl: 'TL', teelöffel: 'TL',
  stk: '', stück: '', stücke: '', st: '', x: '', mal: '',
  pck: 'Pck.', pkg: 'Pck.', pkt: 'Pck.', packung: 'Pck.', packungen: 'Pck.', päckchen: 'Pck.', paket: 'Pck.', pakete: 'Pck.', pack: 'Pck.',
  dose: 'Dose', dosen: 'Dose', glas: 'Glas', gläser: 'Glas', flasche: 'Flasche', flaschen: 'Flasche', fl: 'Flasche',
  becher: 'Becher', bund: 'Bund', bünde: 'Bund', zehe: 'Zehe', zehen: 'Zehe', prise: 'Prise', prisen: 'Prise', scheibe: 'Scheibe', scheiben: 'Scheibe',
  tüte: 'Tüte', tüten: 'Tüte', beutel: 'Beutel', netz: 'Netz', netze: 'Netz', kopf: 'Kopf', köpfe: 'Kopf', tafel: 'Tafel', tafeln: 'Tafel',
  kasten: 'Kasten', kästen: 'Kasten', kiste: 'Kiste', kisten: 'Kiste', rolle: 'Rolle', rollen: 'Rolle', handvoll: 'Handvoll', schuss: 'Schuss', spritzer: 'Spritzer', msp: 'Msp.', messerspitze: 'Msp.', messerspitzen: 'Msp.',
  zweig: 'Zweig', zweige: 'Zweig', stiel: 'Stiel', stiele: 'Stiel', stange: 'Stange', stangen: 'Stange', würfel: 'Würfel', blatt: 'Blatt', blätter: 'Blatt', topf: 'Topf', töpfe: 'Topf', ecke: 'Ecke', cm: 'cm', tasse: 'Tasse', tassen: 'Tasse',
};
const PLURAL = { Dose: 'Dosen', Glas: 'Gläser', Flasche: 'Flaschen', Zehe: 'Zehen', Prise: 'Prisen', Scheibe: 'Scheiben', Tüte: 'Tüten', Kopf: 'Köpfe', Tafel: 'Tafeln', Kasten: 'Kästen', Kiste: 'Kisten', Rolle: 'Rollen', Tasse: 'Tassen', Zweig: 'Zweige', Stiel: 'Stiele', Stange: 'Stangen', Topf: 'Töpfe', Netz: 'Netze' };
export const UNIT_NAMES = new Set(['', ...Object.values(UNITS)].filter(u => !['cl', 'dl', 'pfund'].includes(u)));
// Grenzen gegen versehentlich eingefügte Riesentexte
const MAX_TEXT = 100000; const MAX_LINE = 300; const MAX_ITEMS = 500; const MAX_NUMBER = 99999;
const linesOf = text => text.slice(0, MAX_TEXT).split(/\r?\n/).map(l => l.slice(0, MAX_LINE));
const FRACTION = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const NUM = '(?:[1-9]\\d{0,2}(?:\\.\\d{3})+(?![\\d.,])|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?\\s?[½¼¾⅓⅔⅛]?|[½¼¾⅓⅔⅛])';
const UNIT = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const FRONT = new RegExp(`^(?:ca\\.?\\s*|etwa\\s+)?(${NUM})(?:\\s*(?:-|–|bis)\\s*(${NUM}))?\\s*(?:(${UNIT})\\b\\.?(?:\\(n\\)|/n)?(?![a-zäöüß]))?\\s*(.+)$`, 'i');
const UNIT_FRONT = new RegExp(`^(${UNIT.replace(/\bx\|/, '')})\\.?\\s+(.+)$`, 'i');
const BACK = new RegExp(`^(.+?)[\\s:,]+(?:x\\s?)?(${NUM})\\s*(${UNIT})?\\.?$`, 'i');

function toNumber(s) {
  let sum = 0;
  const rest = s.replace(/[½¼¾⅓⅔⅛]/g, c => { sum += FRACTION[c]; return ' '; }).trim();
  for (const part of rest.split(/\s+/).filter(Boolean)) {
    const [a, b] = part.replace(',', '.').split('/');
    sum += b ? Number(a) / Number(b) : Number(a);
  }
  return Number.isFinite(sum) && sum > 0 ? Math.min(sum, MAX_NUMBER) : null;
}

// „1.500 g“ sind tausendfünfhundert. Bei Kilo und Liter ist der Punkt ein Komma: „1.500 kg“
const toAmount = (s, unit) => toNumber(['kg', 'l'].includes(unit) || !/^[1-9]\d{0,2}(\.\d{3})+$/.test(s.trim()) ? s : s.replace(/\./g, ''));
const TIMES = new RegExp(`(?<![\\d.,/])(\\d{1,3})\\s?(?:x|×|mal)\\s?(\\d+(?:[.,]\\d+)*)\\s?(${UNIT})(?![a-zäöüß])`, 'gi');
/** „2x 500 g“ sind 1000 g */
const multiplied = s => s.replace(TIMES, (all, count, n, u) => { const unit = unitOf(u); const one = toAmount(n, unit); return unit && one && Number(count) ? `${String(Math.round(count * one * 1000) / 1000).replace('.', ',')} ${u}` : all; });
const unitOf = u => (u ? UNITS[u.toLowerCase()] ?? '' : '');
const tidy = s => {
  const t = s.replace(/\s+/g, ' ').replace(/^[\s\-–•*·,.:]+|[\s,;:.]+$/g, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Ein Artikel: „500 g Mehl“, „Milch 2x“, „2 Dosen Tomaten“ */
export function parseItem(text) {
  let s = text.slice(0, MAX_LINE).replace(/\u00a0/g, ' ').replace(/^\s*(?:(?:[-–•*·▢☐☑✓✔○●]|\[[ xX]?\]|\d+[.)](?=\s))\s*)+/, '').replace(/\([^)]*\)/g, ' ').trim();
  if (!s) return null;
  s = multiplied(s).replace(/^(?:eine?n?\s+)?halbe[nrs]?\s+/i, '½ ').replace(/^([a-zäöü]+)(?=\s)/i, a => numberWord(a) || a);
  let n = null; let u = ''; let name = s;
  let m = s.match(FRONT);
  if (m) [n, u, name] = [toAmount(m[2] || m[1], unitOf(m[3])), unitOf(m[3]), m[4]];
  else if ((m = s.match(BACK)) && /[a-zäöü]/i.test(m[1])) [name, n, u] = [m[1], toAmount(m[2], unitOf(m[3])), unitOf(m[3])];
  else if ((m = s.match(UNIT_FRONT))) [n, u, name] = [1, unitOf(m[1]), m[2]];
  name = tidy(name);
  if (!/[a-zäöüß]/i.test(name)) return null;
  if (u === 'pfund') [n, u] = [(n || 1) * 500, 'g'];
  if (u === 'cl') [n, u] = [n * 10, 'ml'];
  if (u === 'dl') [n, u] = [n * 100, 'ml'];
  return { name: name.slice(0, 80), n, u };
}

// ---------- Aneinandergereihtes: „2 Milch Brot Käse“, wie es beim Sprechen entsteht ----------
const NUMBERS = { ein: '1', eine: '1', einen: '1', einer: '1', zwei: '2', drei: '3', vier: '4', fünf: '5', sechs: '6', sieben: '7', acht: '8', neun: '9', zehn: '10', elf: '11', zwölf: '12', fünfzehn: '15', zwanzig: '20', anderthalb: '1,5', eineinhalb: '1,5', zweieinhalb: '2,5', hundert: '100', zweihundert: '200', dreihundert: '300', fünfhundert: '500' };
const numberWord = w => (Object.hasOwn(NUMBERS, w.toLowerCase()) ? NUMBERS[w.toLowerCase()] : null);
const isNumber = w => /^[\d½¼¾⅓⅔⅛][\d.,/½¼¾⅓⅔⅛]*$/.test(w) || !!numberWord(w) || /^halbe[nrs]?$/i.test(w);
const isAmount = w => /^\d+(?:[.,]\d+)?[a-z]{1,2}$/i.test(w) && Object.hasOwn(UNITS, w.replace(/^[\d.,]+/, '').toLowerCase());
const isUnit = w => Object.hasOwn(UNITS, w.toLowerCase());
const SPOKEN_ONLY = /^(und|dann|noch|auch|bitte|sowie|plus|außerdem|ähm?|hm+|ich|brauche|brauchen|wir)$/i;
const DESCRIBES = /^(?:[a-zäöü]+(?:e|er|es|en)|[Bb]io|tk|TK)$/;   // „frische Milch“, „bio Eier“

/**
 * Trennt aneinandergereihte Artikel. Getipptes nur, wenn jedes Wort sicher zugeordnet ist, sonst null.
 * spoken: Gesprochenes wird immer getrennt, Unbekanntes steht dann für sich.
 */
export function splitWords(text, { spoken = false, own = [] } = {}) {
  const mine = new Set(own.map(keyOf)); const known = w => isKnown(w) || mine.has(keyOf(w));
  const w = multiplied(text).trim().split(/\s+/).filter(Boolean).slice(0, 400); const out = []; let before = []; let amounts = 0;
  const loose = () => { if (before.some(x => !isNumber(x))) out.push(before.join(' ')); before = []; };
  for (let i = 0; i < w.length;) {
    const counted = before.length && isNumber(before.at(-1));
    if (isNumber(w[i]) || isAmount(w[i])) { if (!counted) loose(); before.push(w[i++]); amounts++; continue; }
    if (counted && isUnit(w[i]) && i + 1 < w.length) { before.push(w[i++]); continue; }
    if (spoken && SPOKEN_ONLY.test(w[i])) { loose(); i++; continue; }
    let len = Math.min(4, w.length - i); while (len && !known(w.slice(i, i + len).join(' '))) len--;
    // „Apfel Mus“: zusammen bekannt, einzeln nicht
    if (len < 2 && i + 1 < w.length && !(len && known(w[i + 1])) && known(w[i] + w[i + 1].toLowerCase())) { out.push([...before, w[i] + w[i + 1].toLowerCase()].join(' ')); before = []; i += 2; continue; }
    if (len) { out.push([...before, ...w.slice(i, i + len)].join(' ')); before = []; i += len; continue; }
    if (DESCRIBES.test(w[i]) || (!i && DESCRIBES.test(w[i].toLowerCase())) || (isUnit(w[i]) && i + 1 < w.length)) { before.push(w[i++]); continue; }
    if (!spoken) return null;
    out.push([...before, w[i++]].join(' ')); before = [];
  }
  if (before.length && !spoken) return null;
  loose();
  return spoken || out.length > 2 || (out.length === 2 && amounts > (isNumber(w[0]) || isAmount(w[0]) ? 1 : 0)) ? out : null;
}

const FORMS = new Set(PRODUCTS.map(p => p.plain));
/** Zwei bekannte Artikel ohne Komma, „Milch Brot“. Könnte auch einer sein, deshalb fragt die App nach. */
export function twoThings(text) {
  const all = text.trim().split(/\s+/); const w = all.slice(-2); const lead = all.slice(0, -2);   // „2 Milch Brot“
  if (w.length < 2 || lead.length > 2 || !lead.every((x, i) => (i ? isUnit(x) : isNumber(x) || isAmount(x))) || isKnown(w.join(' ')) || !w.every(isKnown)) return null;
  // Ganze Wörter, keine Wortstämme: „Erdbeer Joghurt“ ist ein Artikel
  const whole = w.every(x => { const f = x.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return ['', 'n', 'e', 's'].some(end => FORMS.has(f + end)); });
  return whole && classify(w[0]) !== classify(w[1]) ? [[...lead, w[0]].join(' '), w[1]] : null;
}

const splitLine = line => line
  .split(/;|,(?!\d)|(?<!\d),|\s+(?:und|&)\s+(?=\S)/i)
  .flatMap(part => (/\s/.test(part.trim()) && !isKnown(part) && splitWords(part)) || [part]);

/** Freier Text, z. B. eine Notiz oder Nachricht. Überschriften („Obst:“) werden übersprungen. */
export function parseList(text) {
  return linesOf(text)
    .filter(line => !/:\s*$/.test(line))
    .flatMap(splitLine).slice(0, MAX_ITEMS).map(parseItem).filter(Boolean);
}

// Rezepte schreiben ausführlich. Für den Einkauf zählt nur, was man in den Wagen legt.
const SIZE = /(^|[\s\d½¼¾])(?:(?:mittel)?gro(?:ß|ss)e?[rsn]?|kleine?[rsn]?|mittlere?[rsn]?|gr\.|kl\.|m\.-gro(?:ß|ss)e?|dicke?[rsn]?|gehäufte?[rsn]?|gestrichene?[rsn]?|gestr\.|geh\.)(?=\s)/gi;
const EXTRA = /\s+(?:zum|zur|für|nach|aus der|aus dem|à|oder|bzw\.?|in (?:Scheiben|Würfeln|Stücken|Streifen|Ringen)|am Stück|ohne Haut|je nach|extra)(?=\s|$).*$/i;
const FILLER = /^(?:(?:etwas|evtl\.?|eventuell|ggf\.?|gegebenenfalls|optional|nach Belieben|nach Geschmack|n\.\s?B\.?|je|zusätzlich|außerdem|ca\.)\s*:?\s+)+/i;
const BRAND = /^((?:[\d½¼¾.,/–-]+\s*(?:[a-zA-ZäöüÄÖÜ]{1,8}\.?\s+)?)?)(?:(?!(?:TK|EL|TL)\b)[A-ZÄÖÜ][A-ZÄÖÜ’'&!-]+\s+)+(?=\S*[a-zäöü]{3})/;

function forShopping(line) {
  // „1 Zwiebel(n)“ ist eine Zwiebel, „2 Zwiebel(n)“ sind Zwiebeln
  const one = /^\s*(?:1|½|¼|¾|0,\d+)(?![\d.,/–-]|\s*[½¼¾\d–-])/.test(line);
  let s = line.replace(/([a-zäöüß])\((n|en|e|er|s)\)/gi, one ? '$1' : '$1$2').replace(/([a-zäöüß])\/(n|en|e|er)\b/gi, '$1$2');
  s = s.replace(/\([^)]*\)?/g, ' ').replace(/,\s*(?:gestr(?:ichen)?|geh(?:äuft)?)\.?(?=\s)/gi, ' ').replace(/,(?!\d).*$/, '');
  s = s.replace(SIZE, '$1').replace(/\s+/g, ' ').trim().replace(FILLER, '').replace(BRAND, '$1');
  const short = s.replace(EXTRA, '');
  return /[a-zäöü]{2}/i.test(short.replace(/^[\d\s½¼¾.,/–-]+/, '')) ? short : s;
}

/** Zutatenliste eines Rezepts: eine Zutat je Zeile, Größen und Zusätze fallen weg. */
export function parseIngredients(text) {
  const lines = linesOf(text).slice(0, MAX_ITEMS).filter(l => l.trim() && !/:\s*$/.test(l));
  if (lines.length === 1) return parseList(text);
  const items = lines.map(forShopping).filter(l => !/^(?:in|oder|zzgl\.?|sowie|und|bei Bedarf)\s/i.test(l)).map(parseItem).filter(Boolean).flatMap(i => {
    // „Salz und Pfeffer“ sind zwei Artikel, „Kraut und Rüben“ bleibt zusammen
    const parts = i.name.split(/\s+(?:und|&|\+)\s+/i);
    return !i.n && parts.length > 1 && parts.every(p => isKnown(p)) ? parts.map(p => parseItem(p)) : [i];
  });
  // Dieselbe Zutat an zwei Stellen im Rezept wird zusammengezählt
  const out = [];
  for (const i of items) {
    const same = out.find(o => keyOf(o.name) === keyOf(i.name) && (o.u === i.u || !o.n || !i.n));
    if (!same) out.push(i); else if (i.n) Object.assign(same, { n: (same.n || 0) + i.n, u: i.u });
  }
  return out;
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
/** Umgerechnete Menge auf etwas runden, das sich in der Küche abmessen lässt: 155 ml statt 156,25 ml */
export function kitchenAmount({ n, u }, factor) {
  if (!n || factor === 1) return { n, u };
  const x = n * factor; const step = u === 'g' || u === 'ml' ? (x >= 100 ? 5 : 1) : u === 'kg' || u === 'l' ? 0.05 : x >= 3 ? 0.5 : 0.25;
  return { n: Math.max(step, Math.round(x / step) * step), u };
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
export function recognise(text, state, choices = Object.create(null)) {
  return parseList(text).map(i => {
    const choice = choices[i.name] || {};
    const { fix, hints } = choice.keep ? { fix: null, hints: [] } : check(i.name, state);
    const name = choice.name || fix || i.name;
    const cat = choice.cat || classify(name, state.learned, i.u);
    return { ...i, name, cat, was: name === i.name ? null : i.name, typed: i.name, hints: cat ? [] : hints };
  });
}
