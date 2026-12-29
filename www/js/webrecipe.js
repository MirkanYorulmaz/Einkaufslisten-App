// Liest ein Rezept aus einer Webseite. Die meisten Seiten legen es für Suchmaschinen nach
// schema.org ab: als JSON-LD oder direkt an den Textstellen (Microdata).

const MAX_PAGE = 4e6; const MAX_STRING = 20000;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', icirc: 'î', ntilde: 'ñ', frac12: '½', frac14: '¼', frac34: '¾', ndash: '–', mdash: '–', shy: '', deg: '°', rsquo: '’', lsquo: '‘', bdquo: '„', ldquo: '“', rdquo: '”', times: '×' };
const decode = s => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z0-9]{2,8}));/gi, (all, dec, hex, name) => {
  if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : all;
  const code = dec ? Number(dec) : parseInt(hex, 16);
  return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
});
const plain = s => decode(decode(String(s ?? '').slice(0, MAX_STRING).replace(/<[^<>]*>/g, ' '))).replace(/<[^<>]*>/g, ' ').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
const list = v => (Array.isArray(v) ? v.slice(0, 500) : v == null ? [] : [v]);
const short = x => x.slice(0, MAX_STRING);

function parseJson(text) {
  const t = text.replace(/^\s*(?:<!--|\/\*\s*<!\[CDATA\[\s*\*\/|<!\[CDATA\[)/, '').replace(/(?:-->|\/\*\s*\]\]>\s*\*\/|\]\]>)\s*$/, '').trim();
  // Manche Seiten schreiben echte Zeilenumbrüche in die Texte oder hängen ein Semikolon an
  for (const v of [t, t.replace(/[\u0000-\u001f]+/g, ' ').replace(/;\s*$/, '').replace(/,\s*([}\]])/g, '$1')]) { try { return JSON.parse(v); } catch { /* nächster Versuch */ } }
  return null;
}

const isRecipe = o => list(o['@type']).some(t => /(^|[/:])Recipe$/i.test(String(t)));
function findRecipes(node, out = [], depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12 || out.length > 50) return out;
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
// Bilder stehen als Adresse, als Liste oder als ImageObject da
const imagesFrom = v => list(v).slice(0, 10).map(x => (typeof x === 'string' ? x : x?.url ?? x?.contentUrl)).map(x => (typeof x === 'string' ? decode(short(x)).trim() : '')).filter(Boolean);
const ingredientsFrom = v => list(v).flatMap(x => (typeof x === 'string' ? short(x).split(/\r?\n|<br\s*\/?>/i) : [x?.name ?? x?.text ?? '']))
  .map(plain).filter(t => /[a-zäöüß]/i.test(t) && t.length < 200);

// Zubereitung als Liste von Schritten. Zwischenüberschriften enden auf einen Doppelpunkt.
const STEP_NO = /^(?:(?:schritt|step)\s*\d+\s*[.:)–-]?\s*|\d{1,2}\s*[.)]\s+)/i;
function stepsFrom(v, depth = 0) {
  if (depth > 6) return [];
  return list(v).flatMap(x => {
    if (typeof x === 'string') return short(x).split(/\r?\n|<br\s*\/?>|<\/(?:p|li|div|h\d)>/i).map(plain);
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
    const out = []; const open = new RegExp(`<([a-z0-9]{1,20})\\b[^<>]{0,400}\\bitemprop\\s*=\\s*["'](?:[^"'<>]{0,80}\\s)?${prop}(?:\\s[^"'<>]{0,80})?["'][^<>]{0,400}>`, 'gi');
    for (let m; out.length < 300 && (m = open.exec(html));) {
      const content = m[0].match(/\bcontent\s*=\s*"([^"]*)"/i);
      if (content) { out.push(content[1]); continue; }
      // Bis zum zugehörigen Ende lesen, auch wenn innen gleiche Elemente stecken
      const inner = html.slice(open.lastIndex, open.lastIndex + MAX_STRING);
      const tag = new RegExp(`<(/?)${m[1]}\\b[^<>]{0,400}>`, 'gi'); let depth = 1; let end = -1;
      for (let t; depth && (t = tag.exec(inner));) { depth += t[1] ? -1 : 1; end = t.index; }
      if (end >= 0) out.push(inner.slice(0, end));
    }
    return out;
  };
  const ingredients = ingredientsFrom([...values('recipeIngredient'), ...values('ingredients')].map(v => v.replace(/\n/g, ' ')));
  return ingredients.length ? { ingredients, images: [], portions: portionsFrom(values('recipeYield')), steps: tidySteps(stepsFrom(values('recipeInstructions'))) } : null;
}

// Inhalte aller <script type="application/ld+json">
function jsonBlocks(html) {
  const out = []; const lower = html.toLowerCase();
  const open = /<script\b[^<>]{0,400}\bld\+json\b[^<>]{0,400}>/gi;
  for (let m; out.length < 50 && (m = open.exec(html));) {
    const end = lower.indexOf('</script', open.lastIndex);
    if (end < 0) break;
    out.push(html.slice(open.lastIndex, end)); open.lastIndex = end;
  }
  return out;
}

// Manche Seiten (z. B. Picnic, gebaut mit Next.js) schicken die schema.org-Daten nur als Text in
// Skriptaufrufen mit, erst der Browser setzt sie ein. Hier werden sie nur gelesen, nie ausgeführt.
function streamedBlocks(html) {
  const lower = html.toLowerCase(); let text = '';
  const push = /\b__next_f\.push\(/g;
  for (let m, n = 0; n < 2000 && (m = push.exec(html)); n++) {
    const end = lower.indexOf('</script', push.lastIndex);
    if (end < 0) break;
    const part = parseJson(html.slice(push.lastIndex, end).replace(/\)[\s;]{0,9}$/, ''));
    if (Array.isArray(part) && typeof part[1] === 'string') text += part[1];
    push.lastIndex = end;
  }
  const out = [];
  // Lange Texte stehen als eigene Zeile mit ihrer Länge in Bytes da: 1e:T597,{…}
  const row = /\b[0-9a-f]{1,6}:T([0-9a-f]{1,5}),(?=\s?[[{])/g;
  for (let m; out.length < 50 && (m = row.exec(text));) {
    const size = parseInt(m[1], 16);
    out.push(new TextDecoder().decode(new TextEncoder().encode(text.slice(row.lastIndex, row.lastIndex + size)).slice(0, size)));
  }
  // Kurze stehen direkt an ihrer Stelle, noch einmal in Anführungszeichen
  const inline = /"__html":"(?=\s?[[{])/g;
  for (let m, n = 0; n < 50 && (m = inline.exec(text)); n++) {
    let end = inline.lastIndex;
    while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
    const value = parseJson(text.slice(inline.lastIndex - 1, end + 1));
    if (typeof value === 'string') out.push(value);
    inline.lastIndex = end;
  }
  return out;
}

/** { name, portions, ingredients: [Zeilen], steps: [Schritte], images: [Adressen] } oder null, wenn die Seite kein lesbares Rezept enthält */
export function readRecipe(html) {
  html = String(html ?? '').slice(0, MAX_PAGE);
  const read = blocks => blocks
    .flatMap(text => findRecipes(parseJson(text)))
    .map(r => ({ name: plain(list(r.name)[0]), images: imagesFrom(r.image), portions: portionsFrom(r.recipeYield ?? r.yield), ingredients: ingredientsFrom(r.recipeIngredient ?? r.ingredients), steps: tidySteps(stepsFrom(r.recipeInstructions)) }))
    .filter(r => r.ingredients.length).sort((a, b) => b.ingredients.length - a.ingredients.length);
  const best = read(jsonBlocks(html))[0] || microdata(html) || read(streamedBlocks(html))[0];
  if (!best) return null;
  const head = html.slice(0, 300000);
  const title = head.match(/<meta[^<>]{1,300}og:title["'][^<>]{0,40}content\s*=\s*"([^"<>]{0,300})"/i)?.[1] || head.match(/<h1\b[^<>]{0,400}>([\s\S]{0,1000}?)<\/h1>/i)?.[1] || head.match(/<title\b[^<>]{0,200}>([^<]{0,300})<\/title>/i)?.[1] || '';
  // Das Vorschaubild, das die Seite beim Teilen zeigt
  const shared = (head.match(/<meta\b[^<>]{1,1500}>/gi) || []).filter(m => /["'](?:og:image(?::secure_url)?|twitter:image)["']/i.test(m)).map(m => m.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i)).map(m => m?.[1] ?? m?.[2]);
  return { name: (best.name || plain(title).split(/\s[|–-]\s/)[0]).slice(0, 80), portions: best.portions, ingredients: best.ingredients.slice(0, 100), steps: best.steps, images: [...new Set([...best.images, ...imagesFrom(shared.filter(Boolean))])] };
}

// Satzzeichen hinter dem Link gehören nicht dazu, eine Klammer nur, wenn sie im Link auch aufgeht
function trimmed(url) {
  const count = c => url.split(c).length;
  while (/[.,;!]$/.test(url) || (url.endsWith(')') && count(')') > count('('))) url = url.slice(0, -1);
  return url;
}

/** Findet die Adresse in kopiertem Text, auch in „Schau mal: https://…“ */
export function findUrl(text) {
  text = String(text ?? '').slice(0, 5000);
  const raw = text.match(/https?:\/\/[^\s<>"']+/i)?.[0] || text.trim().match(/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i)?.[0];
  if (!raw) return null;
  return safeUrl(/^https?:/i.test(raw) ? trimmed(raw) : `https://${raw}`);
}
function safeUrl(raw, page) {
  try {
    const url = new URL(raw, page); if (!/^https?:$/.test(url.protocol)) return null;
    url.protocol = 'https:'; url.username = ''; url.password = '';
    // Nur echte Webseiten, keine Geräte im eigenen Netz
    return /\.[a-z]{2,}$/i.test(url.hostname) && !/(\.(local|localhost|internal|lan|home|arpa)|(^|\.)(fritz\.(box|nas)|speedport\.ip|(easy|o2|congstar)\.box))$/i.test(url.hostname) ? url.href : null;
  } catch { return null; }
}
/** Adressen der Bilder, wie sie sich laden lassen. Höchstens drei, damit ein Rezept nicht ewig lädt. */
export const imageUrls = (images, page) => [...new Set(images.map(x => safeUrl(x, page)).filter(Boolean))].slice(0, 3);
export const siteOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
