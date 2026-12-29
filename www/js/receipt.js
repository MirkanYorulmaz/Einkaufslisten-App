// Endbetrag auf einem Kassenbon finden. Den Text liest das Handy, hier wird nur ausgewertet.
// Eine Zeile vom Handy: { text, p } mit p = Ecken [x, y] ab links oben im Uhrzeigersinn. Beträge sind immer ganze Cent.

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
export const money = cents => euro.format(cents / 100);
/** Für das Eingabefeld, ohne Eurozeichen */
export const plainMoney = cents => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));
export const MAX_SUM = 9999999;
/** Eingetippter Betrag in Cent. Leer ist null, Unverständliches undefined. */
export function readMoney(text) {
  const t = text.slice(0, 40).replace(/€|eur(o)?/i, '').trim(); if (!t) return null;
  const m = t.match(/^(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:[.,](\d{1,2}))?$/); if (!m) return undefined;
  const cents = Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0'));
  return cents <= MAX_SUM ? cents : undefined;
}

/** Setzt zusammen, was auf dem Bon nebeneinandersteht, auch wenn das Foto schief ist. Das Handy liest Text und Preis oft getrennt. */
export function toRows(lines) {
  const list = lines.slice(0, 600).filter(l => l?.text && Array.isArray(l.p) && l.p.length === 4 && l.p.flat().every(Number.isFinite));
  // Neigung: die langen Zeilen zählen, kurze Schnipsel sind zu ungenau
  const turns = list.map(({ p: [a, b] }) => ({ w: Math.hypot(b[0] - a[0], b[1] - a[1]), t: Math.atan2(b[1] - a[1], b[0] - a[0]) })).sort((a, b) => b.w - a.w).slice(0, 15).map(x => x.t).sort((a, b) => a - b);
  const tilt = turns[turns.length >> 1] || 0; const [c, s] = [Math.cos(-tilt), Math.sin(-tilt)];
  const flat = list.map(({ text, p }) => {
    const q = p.map(([x, y]) => [x * c - y * s, x * s + y * c]); const [xs, ys] = [q.map(z => z[0]), q.map(z => z[1])];
    return { text: String(text).slice(0, 200), left: Math.min(...xs), right: Math.max(...xs), y: ys.reduce((a, b) => a + b) / 4, h: Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]) };
  }).sort((a, b) => a.left - b.left);
  const rows = [];
  for (const l of flat) {
    const near = r => Math.abs(r.at(-1).y - l.y);   // zum Nachbarn, denn geknickte Bons laufen in Wellen
    const fits = rows.filter(r => near(r) < Math.max(r.at(-1).h, l.h) * 0.55 && l.left > r.at(-1).right - l.h);
    if (fits.length) fits.sort((a, b) => near(a) - near(b))[0].push(l); else rows.push([l]);
  }
  return rows.sort((a, b) => a[0].y - b[0].y).map(r => r.map(l => l.text).join(' '));
}

const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(?<=\d[.,]?\s?)o|o(?=[.,]?\d)/g, '0');
// Keine Prozente, Gewichte, Uhrzeiten, Datumsangaben und nichts Negatives
const AMOUNT = /(?<![\d.,]|-\s?)(\d{1,3}(?:\.\d{3})+|\d{1,5})\s?[.,]\s?(\d{2})(?!\d|[.,]\d|\s?[%-]|\s?(?:kg|g|l|ml|uhr|x)\b)/g;
const amounts = text => [...text.matchAll(AMOUNT)].map(m => Number(m[1].replace(/\./g, '')) * 100 + Number(m[2])).filter(n => n > 0 && n <= MAX_SUM);
const NEVER = /zwischen|teilsu|netto|steuer|mwst|ust\b|rabatt|spar|vorteil|nachlass|ruckgeld|punkte|guthaben|coupon|gutschein|pfand|\bbar\b|gegeben|\/\s?(kg|l|100)/;
const WORDS = [
  [6, /zu zahlen|zahlbetrag|gesamtbetrag|endbetrag|endsumme|gesamtsumme|rechnungsbetrag/],
  [5, /\b(su[mnh]{1,3}e|total|gesamt)(eur[o0]?)?(?![a-z])/],   // die Texterkennung verschluckt manchmal die Lücke: SUMMEEUR
  [3, /\bbetrag(eur[o0]?)?(?![a-z])/],
  [2, /\bkarte|kartenzahlung|girocard|\bec\b|ec-?cash|mastercard|\bvisa\b|maestro|debit|paypal|\bpay\b/],
];

/** Endbetrag in Cent. sure: er stand hinter einem eindeutigen Wort. null, wenn kein Betrag zu finden ist. */
export function findTotal(rows) {
  const score = new Map(); const strong = new Set();
  const vote = (cents, n) => { score.set(cents, (score.get(cents) || 0) + n); if (n >= 2) strong.add(cents); };
  const text = rows.map(plain);
  text.forEach((row, i) => {
    const found = amounts(row); for (const n of found) vote(n, 0.5);
    if (NEVER.test(row)) return;
    const weight = WORDS.find(([, w]) => w.test(row))?.[0]; if (!weight) return;
    if (found.length === 1) return vote(found[0], weight);
    // Mehrere Beträge: eine Zeile der Steuertabelle, der größte ist brutto
    if (found.length) return vote(Math.max(...found), 1);
    // Steht der Betrag groß darunter, ist er allein in seiner Zeile
    const lone = row => { const [n, ...more] = amounts(row || ''); return n && !more.length && !/[a-z]/.test(row.replace(/eur(o)?/g, '')) ? n : 0; };
    if (lone(text[i + 1])) vote(lone(text[i + 1]), weight - 1); else if (lone(text[i - 1])) vote(lone(text[i - 1]), 1);   // darüber nur auf geknickten Bons
  });
  const [best] = [...score].sort((a, b) => strong.has(b[0]) - strong.has(a[0]) || b[1] - a[1] || b[0] - a[0]);
  return best ? { cents: best[0], sure: strong.has(best[0]) } : null;
}
