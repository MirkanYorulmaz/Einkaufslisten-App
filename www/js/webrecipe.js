// Liest ein Rezept aus einer Webseite. Die meisten Seiten legen es für Suchmaschinen nach
// schema.org ab: als JSON-LD oder direkt an den Textstellen (Microdata).

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', icirc: 'î', ntilde: 'ñ', frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', mdash: '–', shy: '', deg: '°', rsquo: '’', lsquo: '‘', bdquo: '„', ldquo: '“', rdquo: '”', times: '×' };
const decode = s => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z0-9]{2,8}));/gi, (all, dec, hex, name) => {
  if (name) return NAMED[name] ?? all;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
});
const plain = s => decode(decode(String(s ?? '').replace(/<[^>]*>/g, ' '))).replace(/<[^>]*>/g, ' ').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const list = v => (Array.isArray(v) ? v : v == null ? [] : [v]);

function parseJson(text) {
  const t = text.replace(/^\s*(?:<!--|\/\*\s*<!\[CDATA\[\s*\*\/|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\s*\]\]>\s*\*\/|\]\]>)\s*$/, '').trim();
  // Manche Seiten schreiben echte Zeilenumbrüche in die Texte oder hängen ein Semikolon an
  for (const v of [t, t.replace(/[\u0000-\u001f]+/g, ' ').replace(/;\s*$/, '').replace(/,\s*([}\]])/g, '$1')]) { try { return JSON.parse(v); } catch { /* nächster Versuch */ } }
  return null;
}

const isRecipe = o => list(o['@type']).some(t => /(^|[/:])Recipe$/i.test(String(t)));
function findRecipes(node, out = [], depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return out;
  if (!Array.isArray(node) && isRecipe(node)) out.push(node);
  for (const v of Object.values(node)) findRecipes(v, out, depth + 1);
  return out;
}

const portionsFrom = v => {
  for (const x of list(v)) {
    const text = plain(typeof x === 'object' ? x?.value ?? x?.name : x);
    const n = Number(text.match(/\d+/)?.[0]);
    if (n >= 1 && n <= 99) return n;
  }
  return null;
};
const ingredientsFrom = v => list(v).flatMap(x => (typeof x === 'string' ? x.split(/\r?\n|<br\s*\/?>/i) : [x?.name ?? x?.text ?? '']))
  .map(plain).filter(t => /[a-zäöüß]/i.test(t) && t.length < 200);

// Zubereitung als Liste von Schritten. Zwischenüberschriften enden auf einen Doppelpunkt.
const STEP_NO = /^(?:(?:schritt|step)\s*\d+\s*[.:)–-]?\s*|\d{1,2}\s*[.)]\s+)/i;
function stepsFrom(v, depth = 0) {
  if (depth > 6) return [];
  return list(v).flatMap(x => {
    if (typeof x === 'string') return x.split(/\r?\n|<br\s*\/?>|<\/(?:p|li|div|h\d)>/i).map(plain);
    if (!x || typeof x !== 'object') return [];
    if (x.itemListElement) return [...(x.name && list(x['@type']).some(t => /Section/i.test(t)) ? [`${plain(x.name).replace(/:$/, '')}:`] : []), ...stepsFrom(x.itemListElement, depth + 1)];
    return stepsFrom(x.text ?? x.description ?? x.name ?? x.item ?? [], depth + 1);
  });
}
function tidySteps(raw) {
  const steps = raw.map(s => s.replace(STEP_NO, '').replace(/([a-zäöüß)]{2}[.!])(?=[A-ZÄÖÜ][a-zäöü])/g, '$1 ').trim()).filter((s, i, a) => /[a-zäöüß]{2}/i.test(s) && !/^(?:zubereitung|schritt|step)\s*\d*:?$/i.test(s) && s !== a[i - 1]);
  // Ein einziger langer Absatz ist beim Kochen unübersichtlich, deshalb nach Sätzen teilen
  return steps.flatMap(s => {
    if (s.length < 420) return [s];
    const out = [''];
    for (const part of s.split(/(?<=[a-zäöüß)]{2}[.!])\s+(?=[A-ZÄÖÜ])/)) { if (out.at(-1).length > 160) out.push(''); out[out.length - 1] = `${out.at(-1)} ${part}`.trim(); }
    return out;
  }).map(s => s.slice(0, 1500)).slice(0, 60);
}

function microdata(html) {
  const values = prop => {
    const out = []; const open = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bitemprop\\s*=\\s*["'](?:[^"']*\\s)?${prop}(?:\\s[^"']*)?["'][^>]*>`, 'gi');
    for (let m; (m = open.exec(html));) {
      const content = m[0].match(/\bcontent\s*=\s*"([^"]*)"/i);
      if (content) { out.push(content[1]); continue; }
      // Bis zum zugehörigen Ende lesen, auch wenn innen gleiche Elemente stecken
      const tag = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'gi'); tag.lastIndex = open.lastIndex; let depth = 1; let end = -1;
      for (let t; depth && (t = tag.exec(html));) { depth += t[1] ? -1 : 1; end = t.index; }
      if (end >= 0) out.push(html.slice(open.lastIndex, end));
    }
    return out;
  };
  const ingredients = ingredientsFrom([...values('recipeIngredient'), ...values('ingredients')].map(v => v.replace(/\n/g, ' ')));
  return ingredients.length ? { ingredients, portions: portionsFrom(values('recipeYield')), steps: tidySteps(stepsFrom(values('recipeInstructions'))) } : null;
}

/** { name, portions, ingredients: [Zeilen], steps: [Schritte] } oder null, wenn die Seite kein lesbares Rezept enthält */
export function readRecipe(html) {
  html = String(html).slice(0, 8e6);
  const found = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json[^>]*>([\s\S]*?)<\/script\s*>/gi)]
    .flatMap(m => findRecipes(parseJson(m[1])))
    .map(r => ({ name: plain(list(r.name)[0]), portions: portionsFrom(r.recipeYield ?? r.yield), ingredients: ingredientsFrom(r.recipeIngredient ?? r.ingredients), steps: tidySteps(stepsFrom(r.recipeInstructions)) }))
    .filter(r => r.ingredients.length).sort((a, b) => b.ingredients.length - a.ingredients.length);
  const best = found[0] || microdata(html);
  if (!best) return null;
  const title = html.match(/<meta[^>]+property\s*=\s*["']og:title["'][^>]*content\s*=\s*"([^"]*)"/i)?.[1] || html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  return { name: (best.name || plain(title).split(/\s[|–-]\s/)[0]).slice(0, 80), portions: best.portions, ingredients: best.ingredients.slice(0, 100), steps: best.steps };
}

/** Findet die Adresse in kopiertem Text, auch in „Schau mal: https://…“ */
export function findUrl(text) {
  const raw = String(text).match(/https?:\/\/[^\s<>"']+/i)?.[0] || String(text).trim().match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i)?.[0];
  if (!raw) return null;
  try {
    const url = new URL(/^https?:/i.test(raw) ? raw.replace(/[).,;!]+$/, '') : `https://${raw}`);
    url.protocol = 'https:'; url.username = ''; url.password = '';
    // Nur echte Webseiten, keine Geräte im eigenen Netz
    return /\.[a-z]{2,}$/i.test(url.hostname) && !/\.(local|localhost|internal|lan|home|arpa)$/i.test(url.hostname) ? url.href : null;
  } catch { return null; }
}
export const siteOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
