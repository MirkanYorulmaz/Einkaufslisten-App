// Erkennt Tippfehler und falsche Leerzeichen: „Mil h“, „Toma ten“, „Spagetti“, „Rotebete“.
// Eindeutige Fälle werden berichtigt, unsichere nur vorgeschlagen.
import { PRODUCTS, classify, keyOf, words } from './catalog.js';

const joined = s => words(s).join('');
const CATALOG = PRODUCTS.map(p => ({ name: p.name, key: p.key, flat: joined(p.name) }));

// Abstand nach Damerau-Levenshtein: Zeichen falsch, zu viel, zu wenig oder mit dem Nachbarn vertauscht
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = []; let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
      low = Math.min(low, row[j]);
    }
    if (low > max) return max + 1;
    before = last; last = row;
  }
  return last[b.length];
}

// Kölner Phonetik: Was gleich klingt, bekommt denselben Code (Majonäse, Mayonnaise)
function sound(w) {
  let out = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i]; const p = w[i - 1] || ''; const n = w[i + 1] || ''; let k = '';
    if ('aeijouy'.includes(c)) k = '0';
    else if (c === 'b' || (c === 'p' && n !== 'h')) k = '1';
    else if ('dt'.includes(c)) k = 'csz'.includes(n) && n ? '8' : '2';
    else if ('fvwp'.includes(c)) k = '3';
    else if ('gkq'.includes(c)) k = '4';
    else if (c === 'c') k = i === 0 ? ('ahkloqrux'.includes(n) ? '4' : '8') : ('ahkoqux'.includes(n) && n && !'sz'.includes(p) ? '4' : '8');
    else if (c === 'x') k = 'ckq'.includes(p) && p ? '8' : '48';
    else if (c === 'l') k = '5';
    else if ('mn'.includes(c)) k = '6';
    else if (c === 'r') k = '7';
    else if ('sz'.includes(c)) k = '8';
    out += k;
  }
  return out.replace(/(.)\1+/g, '$1').replace(/(?!^)0/g, '');
}

const start = w => w[0].replace(/[ckq]/, 'k').replace(/[vf]/, 'f').replace(/[sz]/, 's');
const reach = n => (n <= 4 ? 1 : n <= 8 ? 2 : 3);

function rank(flat, dictionary) {
  const code = flat.length > 4 ? sound(flat) : '';
  const best = new Map();
  for (const e of dictionary) {
    const same = code.length > 2 && sound(e.flat) === code;
    const d = distance(flat, e.flat, same ? 4 : reach(flat.length));
    if (d > (same ? 4 : reach(flat.length))) continue;
    const first = start(flat) === start(e.flat);
    const score = d - (same ? 0.6 : 0) + (first ? 0 : 1);
    // Bei kurzen Wörtern ist ein ausgetauschter Buchstabe oft ein anderes Wort: Mars und Mais
    const swapped = flat.length === e.flat.length && [...flat].filter((c, i) => c !== e.flat[i]).length === 1;
    const sure = first && flat.length >= 4 && ((d <= 1 && !(swapped && flat.length < 6)) || (d === 2 && flat.length >= 8) || (same && d <= 3 && flat.length >= 6));
    const old = best.get(e.key);
    if (!old || score < old.score) best.set(e.key, { name: e.name, score, sure });
  }
  return [...best.values()].sort((a, b) => a.score - b.score || a.name.length - b.name.length);
}
const pickSure = list => (list[0]?.sure && !(list[1] && list[1].score <= list[0].score) ? list[0].name : null);

/** Eigene Wörter: mehrfach benutzt, bewusst so gelassen oder im Inventar */
const ownWords = state => [...Object.entries(state.freq).filter(([key, f]) => f.c > 1 || state.learned[key]).map(([key, f]) => ({ name: f.name, key })), ...(state.stock || [])]
  .map(({ name, key }) => ({ name, key, flat: joined(name) }));

// Beim Tippen im Einfügen-Fenster wird dieselbe Liste ständig neu geprüft, deshalb die Ergebnisse merken
let memory = new Map(); let stamp = '';
export function check(name, state) {
  const now = `${Object.keys(state.learned).length}/${Object.entries(state.freq).filter(([, f]) => f.c > 1).map(([k]) => k).join()}/${(state.stock || []).map(v => v.key).join()}`;
  if (now !== stamp || memory.size > 3000) { memory = new Map(); stamp = now; }
  if (!memory.has(name)) memory.set(name, lookup(name, state));
  return memory.get(name);
}

/**
 * Prüft einen Namen. { fix } ist die sichere Berichtigung, { hints } sind Vorschläge.
 * Beides leer: Der Name ist bekannt, oder es gibt nichts Ähnliches.
 */
function lookup(name, state) {
  const none = { fix: null, hints: [] };
  const list = words(name); const flat = list.join(''); const key = keyOf(name);
  if (!flat) return none;
  const own = ownWords(state);
  if (Object.hasOwn(state.learned, key) || own.some(o => o.key === key)) return none;
  const all = [...own, ...CATALOG];

  // Nur die Leerzeichen sind anders
  const spaced = all.find(e => e.flat === flat) || (list.length > 1 && all.find(e => e.key === keyOf(flat)));
  if (spaced) return all.some(e => e.flat === flat && words(e.name).length === list.length) ? none : { fix: spaced.name, hints: [] };

  // Einzahl und Mehrzahl sind in Ordnung, „Tomatn“ nicht
  const forms = CATALOG.filter(e => e.key === key);
  if (forms.length) return forms.some(e => e.flat.startsWith(flat) || flat.startsWith(e.flat)) ? none : { fix: forms[0].name, hints: [] };

  if (list.length > 1 && flat.length >= 8) {
    const near = rank(flat, all).filter(e => e.score <= 1);
    if (pickSure(near)) return { fix: near[0].name, hints: [] };
  }
  if (classify(name, state.learned, '', true)) return none;

  const whole = rank(flat, all);
  if (pickSure(whole)) return { fix: whole[0].name, hints: [] };
  if (classify(name, state.learned)) return none;
  let hints = whole;
  if (list.length > 1) {
    const raw = name.split(/\s+/);
    for (let i = 0; i < raw.length; i++) {
      const w = joined(raw[i]); if (w.length < 4) continue;
      const near = rank(w, all.filter(e => !e.key.includes(' ')));
      const put = n => [...raw.slice(0, i), n, ...raw.slice(i + 1)].join(' ');
      if (pickSure(near)) return { fix: put(near[0].name), hints: [] };
      hints = hints.concat(near.map(e => ({ ...e, name: put(e.name) })));
    }
  }
  return { fix: null, hints: hints.sort((a, b) => a.score - b.score).slice(0, 3).map(h => h.name) };
}
