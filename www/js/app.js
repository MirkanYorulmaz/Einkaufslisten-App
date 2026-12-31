import { CATS, catsWith, keyOf, suggest, words } from './catalog.js';
import { parseList, parseAmounts, recognise, formatAmounts, formatAmount, stepAmount, sumAmounts, parseIngredients, kitchenAmount, splitWords, twoThings } from './parse.js';
import { cellOf, isChain, isRough, plan, planOnce, segments, unreachable } from './route.js';
import * as L from './list.js';
import { toFine, toRough } from './convert.js';
import { BLOCKS, CHAINS, DEFAULTS, ROUGH, TEMPLATES, mirror } from './templates.js';
import { demo, demoTrips, newStore, DEMO_STEPS, SAMPLE_BILL, SAMPLE_PAGE, SAMPLE_PHOTO } from './demo.js';
import { findUrl, imageUrls, readRecipe, siteOf } from './webrecipe.js';
import { asDataUrl, bigPhoto, forReading, hasPhoto, keepPhoto, openPhotos, photoNow, shrink, thumbOf, tidyPhotos } from './photo.js';
import { stretched, toLocal, turned } from './shape.js';
import { dayMonth, dayName, nextDays, plusDays, shortDay, toDay, weekday } from './week.js';
import { HOUSEHOLD } from './household.js';
import { PIC_LIST, PICS, pictureFor } from './picture.js';
import { catIcon as drawCat, picture as drawPicture, ui } from './icons.js';
import { mapSvg, mapInner } from './map.js';
import { check } from './spell.js';
import { exportMarkets, readMarkets, addMarkets, twinOf, toFile, fileName, toShare, exportList, readList, compare, mergeList, exportRecipes, readRecipes, compareRecipes, mergeRecipes } from './share.js';
import { changes, replay } from './history.js';
import { findTotal, money, plainMoney, readMoney, toRows } from './receipt.js';
import { UNITS, addTrip, byMarket, marketOf, marketsIn, niceTop, sorted, spans, within } from './spending.js';
import * as Guide from './guide.js';
import { ARTEN } from './standard.js';
import { allArticles, chosenAt, forRoute, offer, picky, putAt, split, takeFrom } from './shelf.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const app = $('#app'); const sheet = $('#sheet'); const toastBox = $('#toast');
// Wie genau ein Markt angelegt wird: Art, Name, Vorlagen, Erklärung, Hinweis zu den Vorlagen
const LEVELS = [
  ['kette', 'Reihenfolge', CHAINS, 'Du legst nur fest, in welcher Reihenfolge du an den Abteilungen vorbeikommst. Geht am schnellsten.', 'Typische Reihenfolgen, in denen alle Abteilungen schon da sind. Du passt sie gleich an.'],
  ['grob', 'Grob', ROUGH, 'Du verteilst wenige große Regale mit mehreren Abteilungen. Die App berechnet daraus den Weg.', 'Typische Aufteilungen, keine echten Grundrisse. Du passt sie gleich an.'],
  ['genau', 'Genau', TEMPLATES, 'Du zeichnest jedes Regal, Eingang und Kasse in einen Plan. Die App berechnet daraus den kürzesten Weg.', 'Typische Aufteilungen, keine echten Grundrisse. Du passt sie gleich an.'],
];
const LOOKS = [['markthalle', 'Markthalle'], ['garten', 'Gemüsegarten'], ['konditorei', 'Konditorei'], ['abendmarkt', 'Abendmarkt'],
  ['fischmarkt', 'Fischmarkt'], ['eisdiele', 'Eisdiele'], ['orangenhain', 'Orangenhain'], ['nachthafen', 'Nachthafen']];

// ---------- Speichern: auf Android in den App-Einstellungen, im Browser lokal ----------
const KEY = 'laufliste.v1';
const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
const read = async key => (native?.Preferences ? (await native.Preferences.get({ key })).value : localStorage.getItem(key));
const write = async (key, value) => { if (native?.Preferences) await native.Preferences.set({ key, value }); else localStorage.setItem(key, value); };
const erase = async key => { if (native?.Preferences) await native.Preferences.remove({ key }); else localStorage.removeItem(key); };
let locked = false;      // Lesen schlug fehl: nichts überschreiben
let hadTrips = false;    // Stand kennt schon die Historie
let damaged = '';        // Rohtext, falls die Daten nicht mehr lesbar sind
async function load() {
  let raw;
  try { raw = await read(KEY); } catch { locked = !!native; return null; }
  if (!raw) return null;
  try { const old = JSON.parse(raw); hadTrips = !!old.trips; return L.mend(L.clean(old)); } catch { damaged = raw; }
  try { await write(`${KEY}.beschaedigt`, raw); } catch { /* der Rohtext steht noch im Fenster */ }
  return null;
}
let failed = false;
async function save() {
  const value = JSON.stringify(S);
  noteStep(); refreshTools();
  // Nach einer weiteren Änderung würde „Rückgängig“ auch diese zurücknehmen
  if (undoFn && undoState && undoState !== value) clearToast();
  if (locked) return;
  try { await write(KEY, value); failed = false; } catch { if (!failed) { failed = true; toast('Speichern hat nicht geklappt. Lege unter Einstellungen eine Sicherung an.'); } }
}

let S = L.fresh();
// ---------- Schritte zurück: gilt, bis die App geschlossen wird ----------
const STEPS = 50;
let past = [];           // frühere Stände, der jüngste zuletzt
let future = [];         // zurückgenommene Stände, der nächste zuletzt
let current = null;      // zuletzt gespeicherter Stand: { key, full }
// Aussehen, Kochfortschritt, „Einkauf läuft“ und angefangene Märkte sind keine eigenen Schritte
const stepKey = s => JSON.stringify({ ...s, opts: { free: s.opts.free }, cook: null, trip: false, drafts: null });
const snap = () => ({ key: stepKey(S), full: JSON.stringify(S) });
function noteStep() {
  const now = snap();
  if (current && now.key !== current.key && !editor?.noted) {
    past.push(current); future = []; if (past.length > STEPS) past.shift();
    if (editor) editor.noted = true;   // Der Plan hat eigene Pfeile, von außen zählt das Einrichten als ein Schritt
  }
  current = now;
}
const AREA = [['items', 'Einkaufsliste'], ['stock', 'Inventar'], ['recipes', 'Rezepte'], ['plan', 'Wochenplan'], ['stores', 'Märkte'], ['trips', 'Historie'], ['custom', 'Abteilungen'], ['standard', 'Standardliste'], ['storeId', 'Marktauswahl']];
function goTo(step) {
  const { opts, cook, recipes, drafts } = S; const then = JSON.parse(step.full);
  S = L.clean(then); S.opts = { ...opts, free: S.opts.free }; S.drafts = drafts;
  // Wer gerade kocht, bleibt an seiner Stelle. Kam das Rezept erst zurück, geht es dort weiter, wo es aufhörte.
  if (!S.cook || recipes.some(r => r.id === S.cook.id)) S.cook = cook && S.recipes.some(r => r.id === cook.id) ? cook : null;
  for (const k in order) delete order[k];
  current = snap(); save(); render();
}
/** Geht einen Schritt zurück oder wieder vor. Der jetzige Stand wandert auf die andere Seite. */
function step(from, to, said, other, label) {
  const next = from.pop(); if (!next) return;
  const [a, b] = [current, next].map(x => JSON.parse(x.full)); to.push(current);
  const where = AREA.filter(([k]) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(x => x[1]);
  // Die Marktauswahl ändert sich mit, wenn ein Markt kommt oder geht
  const names = where.filter(n => n !== 'Marktauswahl' || !where.includes('Märkte')).join(', ');
  goTo(next); toast(`${said}${names ? `: ${names}` : ''}`, other, label);
}
const stepBack = () => step(past, future, 'Rückgängig gemacht', stepForward, 'Wiederholen');
const stepForward = () => step(future, past, 'Wiederholt', stepBack);
let undoFn = null; let undoState = '';   // Knopf in der Meldung und der Stand, zu dem er gehört
let view = 'liste';
let shopping = false;
let editor = null;       // { store, sel, undo, redo, zoom }
let flash = new Set();
let removedAt = 0;
let assigning = false;   // Abteilung wird direkt aus der Liste gewählt
let sheetName = '';
let sheetData = null;
const order = {};        // letzte Fachfolge je Markt
let shown = null;        // zuletzt gezeigter Weg

// Voreinstellung, solange es keinen Markt gibt und „Ohne Markt“ nicht gewählt ist. Zum eigenen Markt wird sie erst mit dem ersten Einkauf.
const PRESET = { ...DEFAULTS[0], id: 'standard', places: {} };
const market = () => S.stores.find(m => m.id === S.storeId) || (S.stores.length || S.opts.free ? null : PRESET);
/** Kommt die Abteilung in der Reihenfolge mehrmals vor, sagt „1 von 2“, welche Stelle gemeint ist */
function turnOf(m, seg) {
  if (!isChain(m)) return '';
  const same = m.shelves.flatMap(segments).filter(s => s.cat === seg.cat);
  return same.length > 1 ? `${same.findIndex(s => s.id === seg.id) + 1} von ${same.length}` : '';
}
const sizeOf = m => (isChain(m) ? `Reihenfolge, ${plural(m.shelves.length, 'Abteilung', 'Abteilungen')}` : `${isRough(m) ? 'Grob, ' : ''}${plural(m.shelves.length, 'Regal', 'Regale')}`);
const amountOf = i => formatAmounts(i.parts);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function currentPlan(store = market()) {
  if (!store) { shown = null; return null; }
  const open = S.items.filter(i => !i.done);
  const last = S.items.filter(i => i.done && i.at?.store === store.id).sort((a, b) => b.done - a.done)[0];
  const p = planOnce(store, open.map(i => ({ id: i.id, ...forRoute(S, i), last: S.opts.frozenLast && i.cat === 'tk' })), {
    from: shopping && last && last.at.cell < store.w * store.h ? last.at.cell : undefined, prev: order[store.id],
  });
  order[store.id] = p.stops.map(s => s.seg.id);
  p.here = shopping && last && last.at.cell < store.w * store.h ? last.at.cell : null;
  shown = p;
  return p;
}
const placeOf = (m, key) => (Object.hasOwn(m.places, key) ? m.places[key] : null);
const byId = id => S.items.find(i => i.id === id);
/** Ohne Markt gibt es keinen Weg, dann ordnet nur die Abteilung */
const byDept = items => [...CATS.map(c => c.id), ...S.custom.map(c => c.id), ''].map(cat => ({ cat, items: items.filter(i => (i.cat || '') === cat) })).filter(g => g.items.length);

const catIcon = id => drawCat(id, L.catInfo(S, id).icon);
const picture = (id, cat) => drawPicture(id, cat, L.catInfo(S, cat).icon);

// Schmal ist der Bildschirm auch dann, wenn alles größer gestellt ist
function applySize() {
  const size = S.opts.size / 100; const root = document.documentElement;
  const width = window.innerWidth / size;
  root.style.setProperty('--size', size); root.classList.toggle('narrow', width <= 350); root.classList.toggle('tight', width <= 310);
}
// Der Titel neben den Knöpfen wird eher kleiner, als mitten im Wort umzubrechen. Auch die Schriftgröße des Handys zählt hier mit.
function fitTitle() {
  const h = app.querySelector('h1.fit'); if (!h) return;
  h.style.fontSize = ''; const size = parseFloat(getComputedStyle(h).fontSize);
  if (h.scrollWidth > h.clientWidth) h.style.fontSize = `${Math.floor(size * h.clientWidth / h.scrollWidth * 10) / 10 - 0.5}px`;
}
window.addEventListener('resize', () => { applySize(); fitTitle(); });
document.fonts?.ready.then(fitTitle); document.fonts?.addEventListener('loadingdone', fitTitle);

// ---------- Ansichten ----------
function render() {
  applySize();
  document.documentElement.dataset.look = LOOKS.some(l => l[0] === S.opts.theme) ? S.opts.theme : 'markthalle';
  document.body.style.removeProperty('--low');
  if (Guide.isOpen()) return Guide.redraw();
  if (editor) return renderEditor();
  if (shopping) return renderShopping();
  app.className = '';
  const typed = $('#entry')?.value;   // Angefangenes bleibt stehen, wenn darunter etwas entfernt wird
  app.innerHTML = { liste: viewList, inventar: viewStock, rezepte: viewRecipes, maerkte: viewMarkets, kochen: viewCook, historie: viewTrips }[view]() + tabs();
  if (view === 'liste') { if (typed) $('#entry').value = typed; refreshList(); }
  if (view === 'inventar') refreshStock();
  if (view === 'rezepte') refreshRecipes();
  refreshTools(); fitTitle(); sharpen(app);
  app.querySelector('.needbox')?.addEventListener('toggle', e => { showNeeds = e.target.open; });
}

const tabs = () => `<nav class="tabs">${[['liste', 'list', 'Liste'], ['inventar', 'box', 'Inventar'], ['maerkte', 'shop', 'Märkte'], ['rezepte', 'book', 'Rezepte'], ['kochen', 'pot', 'Kochen'], ['historie', 'bill', 'Historie']]
  .map(([v, i, t]) => `<button data-do="tab" data-arg="${v}"${view === v ? ' aria-current="page"' : ''}>${ui(i)}${t}</button>`).join('')}</nav>`;

const transferButton = kind => `<button class="icon" data-do="transfer" data-arg="${kind}" aria-label="${kind === 'liste' ? 'Einkaufsliste' : 'Inventar'} teilen oder importieren">${ui('share')}</button>`;

// Zurücknehmen und Leeren, auf jeder Seite an derselben Stelle über dem Inhalt
const ALL = { liste: ['items', 'Alles entfernen'], inventar: ['stock', 'Alles entfernen'], rezepte: ['recipes', 'Alles entfernen'], maerkte: ['stores', 'Alles entfernen'] };
const tools = '<div class="undobar" id="tools"></div>';
function refreshTools() {
  const box = $('#tools'); if (!box) return;
  const [list, label] = ALL[view]; const some = S[list].length > 0 && !(view === 'rezepte' && week);
  box.hidden = !some && !past.length && !future.length;
  const round = (act, icon, name, steps) => `<button class="round" data-do="${act}" aria-label="${name}"${steps.length ? '' : ' disabled'}>${ui(icon)}</button>`;
  box.innerHTML = `${round('step-back', 'undo', 'Rückgängig', past)}${round('step-forward', 'redo', 'Wiederholen', future)}${some ? `<button class="clear" data-do="remove-all" data-arg="${view}">${ui('trash')}${label}</button>` : ''}`;
}

const viewList = () => `
  <header class="head">
    <div class="row"><div class="grow"><h1 class="fit">Einkaufsliste</h1><p id="count"></p></div>${transferButton('liste')}<button class="icon" data-do="looks" aria-label="Aussehen wählen">${ui('palette')}</button><button class="icon" data-do="settings" aria-label="Einstellungen">${ui('gear')}</button></div>
    <form class="add" data-form="add">
      <div class="field"><input id="entry" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="2 Milch, Brot" aria-label="Artikel hinzufügen"><button class="icon" aria-label="Hinzufügen">${ui('plus')}</button>${micButton('liste')}</div>
      <button type="button" class="paste" data-do="paste" aria-label="Ganze Liste einfügen">${ui('addlist')}</button>
    </form><p class="say" id="say" role="status" hidden></p>
  </header>
  <main class="main"><div class="chips" id="chips"></div>${tools}<div id="items"></div></main>
  <div class="start" id="start"></div>`;

// Das Beispiel ersetzt alles, deshalb gibt es den Knopf nur, solange nichts Eigenes da ist
const pristine = () => ![S.items, S.stores, S.recipes, S.stock, S.plan, S.trips, S.custom, S.drafts, Object.keys(S.standard), Object.keys(S.learned), Object.keys(S.icons)].some(x => x.length);
function refreshList() {
  if (view !== 'liste' || shopping || editor) return;
  const open = S.items.filter(i => !i.done); const done = S.items.filter(i => i.done);
  $('#count').textContent = open.length ? `${plural(open.length, 'Artikel', 'Artikel')}, sortiert ${market() ? `für ${market().name}` : 'nach Abteilung'}` : 'Noch nichts eingetragen';
  refreshChips();

  let groups;
  const p = currentPlan();
  if (p) {
    groups = p.stops.map(s => ({ cat: s.seg.cat, items: s.items.map(i => byId(i.id)), note: turnOf(market(), s.seg) }));
    const rest = new Map();
    for (const m of p.missing) { const i = byId(m.id); rest.set(i.cat || '', [...(rest.get(i.cat || '') || []), i]); }
    for (const [cat, items] of rest) groups.push({ cat, items, note: cat ? (isChain(market()) ? 'nicht in der Reihenfolge' : 'nicht im Plan') : '' });
  } else groups = byDept(open);
  const on = S.recipes.filter(r => S.onList[r.id]); const meals = planned().filter(x => L.mealState(S, x) === 'liste');
  $('#items').innerHTML = (on.length + meals.length ? `<div class="chips" style="margin-bottom:18px">${on.map(r => `<button class="chip" data-do="recipe-off" data-arg="${esc(r.id)}" aria-label="${esc(r.name)} von der Liste nehmen">${ui('book')}${esc(r.name)}${ui('x')}</button>`).join('')}${meals.map(x => `<button class="chip" data-do="meal-off" data-arg="${esc(x.id)}" aria-label="${esc(mealName(x))} am ${weekday(x.day)} von der Liste nehmen">${ui('week')}${shortDay(x.day)}: ${esc(mealName(x))}${ui('x')}</button>`).join('')}</div>` : '')
    + (open.length && !S.opts.swiped ? '<p class="tip">Zum Entfernen den Artikel zur Seite wischen.</p>' : '')
    + groups.map(g => `<section class="dept"><h3>${esc(L.catInfo(S, g.cat).name)}${g.note ? ` <span class="soft small">${g.note}</span>` : ''}</h3><ul class="items">${g.items.map(itemRow).join('')}</ul></section>`).join('')
    + (done.length ? `<details style="margin-top:18px"><summary>Schon im Wagen (${done.length})</summary><ul class="items">${done.map(itemRow).join('')}</ul></details>` : '')
    + (S.items.length ? '' : `<div class="empty"><h2>Was brauchst du?</h2><p>Tippe oben etwas ein oder füge eine ganze Liste auf einmal ein. Jeder Artikel landet von selbst in seiner Abteilung.</p>${pristine() ? '<button class="btn line" data-do="demo">Beispiel ansehen</button>' : ''}</div>`);
  flash = new Set();
  const m = market(); const bar = $('#start'); const running = S.trip || done.length > 0;
  bar.classList.toggle('running', running);
  bar.innerHTML = `<button class="market" data-do="choose-market">${ui('shop')}<span>${m ? `<b>${esc(m.name)}</b><span class="soft small">${running ? `Einkauf läuft, ${done.length} von ${S.items.length} im Wagen` : 'Markt wechseln'}</span>` : `<b>Ohne Markt</b><span class="soft small">${running ? `Einkauf läuft, ${done.length} von ${S.items.length} im Wagen` : 'Markt wählen'}</span>`}</span></button>`
    + (running ? '<div class="both"><button class="btn line" data-do="finish">Beenden</button><button class="btn" data-do="shop">Fortsetzen</button></div>'
      : `<button class="btn" data-do="shop"${open.length ? '' : ' disabled'}>Einkauf starten</button>`);
  // Meldungen stehen immer knapp über dieser Leiste
  document.body.style.setProperty('--low', `${bar.offsetHeight + 72}px`);
}

const itemRow = i => {
  const fewer = !!L.lessOf(i);
  return `<li class="${flash.has(i.id) ? 'flash' : ''}" data-swipe="${esc(i.id)}"><button class="name" data-do="item" data-arg="${esc(i.id)}">${pic(i)}<b>${esc(i.name)}</b></button><div class="qty"><button class="icon" data-do="less" data-hold data-arg="${esc(i.id)}" aria-label="${esc(i.name)} ${fewer ? 'weniger' : 'entfernen'}">${ui(fewer ? 'minus' : 'x')}</button><span>${esc(amountOf(i) || '1')}</span><button class="icon" data-do="more-of" data-hold data-arg="${esc(i.id)}" aria-label="${esc(i.name)} mehr">${ui('plus')}</button></div>${i.cat ? '' : `<button class="chip" data-do="assign" data-arg="${esc(i.id)}">Abteilung zuordnen</button>`}</li>`;
};

// Beim Tippen zählt nur der letzte Artikel, eine Menge davor bleibt erhalten
function lastWord(text) {
  const [, before = '', word] = text.match(/^(.*(?:,\s*|;\s*))?(.*)$/);
  const lead = word.match(/^\s*(?:\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|x)?\s+)?/i)[0];
  return { before: before + lead, word: word.slice(lead.length) };
}
const ownNames = () => [...S.stock, ...Object.values(S.freq).filter(f => f.c)].map(x => x.name);
function refreshChips() {
  const box = $('#chips'); if (!box) return;
  const { value } = $('#entry'); const { before, word } = lastWord(value);
  const names = value.trim() ? suggest(word, ownNames()) : L.favourites(S);
  const typing = !!value.trim(); box.hidden = typing && !names.length;
  box.innerHTML = (typing ? '' : `<button class="chip from" data-do="from-stock">${ui('box')}Aus dem Inventar</button>`) + names.map(n => `<button class="chip" data-do="quick" data-arg="${esc(before + n)}">${ui('plus')}${pic({ name: n })}${esc(n)}</button>`).join('');
}

// ---------- Spracheingabe ----------
let hears = false;       // Handy hat eine Spracherkennung. Sonst hilft das Mikrofon der Tastatur.
const micButton = to => `<button type="button" class="icon mic" data-do="speak" data-arg="${to}" aria-label="Sprechen statt tippen">${ui('mic')}</button>`;
// Hinweis direkt unter dem Feld, denn unten läge er hinter der Tastatur
function say(text) { const p = $('#say'); p.textContent = text; p.hidden = !text; }
async function listen(prompt = 'Was brauchst du?') {
  const ear = native.SpeechRecognition;
  try {
    let { speechRecognition: may } = await ear.checkPermissions(); if (may !== 'granted') may = (await ear.requestPermissions()).speechRecognition;
    if (may !== 'granted') { toast('Dafür braucht die App das Mikrofon. Du kannst es in den Android-Einstellungen der App erlauben.'); return ''; }
    // Fenster des Handys: zeigt an, dass es zuhört, und beendet sich nach einer Pause selbst
    const { matches } = await ear.start({ language: 'de-DE', maxResults: 1, popup: true, partialResults: false, prompt });
    return String(matches?.[0] || '');
  } catch (e) { if (e?.message !== '0') toast('Das hat nicht geklappt. Versuche es noch einmal.'); return ''; }   // 0: abgebrochen
}

// ---------- Bilder ----------
const picId = ({ key, name, cat = null }) => { const own = S.icons[key || keyOf(name)]; return own === 'ohne' ? null : PICS[own] ? own : pictureFor(name, cat); };
const pic = x => `<span class="pic-of">${picture(picId(x), x.cat ?? L.stockBy(S, keyOf(x.name))?.cat ?? L.guess(S, x.name))}</span>`;

// ---------- Inventar ----------
let stockText = '';      // Eingabe im Inventar: sucht und ergänzt zugleich
const stockById = id => S.stock.find(v => v.id === id);

const hasOwn = () => S.custom.length > 0 || L.ownNames(S).length > 0;
const viewStock = () => `
  <header class="head"><div class="row"><div class="grow"><h1 class="fit">Inventar</h1><p id="stock-count"></p></div>${transferButton('inventar')}</div>
    <form class="add" data-form="stock-add">
      <div class="field"><input id="stock-entry" value="${esc(stockText)}" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Suchen oder neu" aria-label="Inventar durchsuchen oder ergänzen"><button class="icon" aria-label="Ins Inventar aufnehmen">${ui('plus')}</button>${micButton('inventar')}</div>
      <button type="button" class="paste" data-do="paste" data-arg="inventar" aria-label="Ganze Liste einfügen">${ui('addlist')}</button>
    </form><p class="say" id="say" role="status" hidden></p>
  </header>
  <main class="main"><button class="btn line wide" id="stock-mine" data-do="mine"${hasOwn() ? '' : ' disabled'}>${ui('edit')}${hasOwn() ? 'Selbst Angelegtes verwalten' : 'Noch nichts selbst angelegt'}</button>${tools}<div id="stock-new"></div><div class="chips" id="stock-chips"></div><div id="stock"></div><button class="btn line wide" data-do="stock-pick">${ui('list')}Typisches auswählen</button></main>`;

function stockRow(v) {
  const i = S.items.find(x => x.key === v.key); const on = i && !i.done; const size = formatAmount(v);
  const note = on ? `Fehlt, steht auf der Liste${amountOf(i) ? `: ${amountOf(i)}` : ''}` : i ? 'Liegt schon im Wagen' : size && `Du kaufst ${size}`;
  return `<li class="${on ? 'miss' : ''}${flash.has(v.id) ? ' flash' : ''}"><button class="tick" aria-pressed="${!!on}" data-do="stock-need" data-arg="${esc(v.id)}">${pic(v)}<span class="grow"><b>${esc(v.name)}</b>${note ? `<span class="note">${esc(note)}</span>` : ''}</span><span class="put">${ui(on ? 'check' : 'plus')}</span></button><button class="icon" data-do="stock-item" data-arg="${esc(v.id)}" aria-label="${esc(v.name)} bearbeiten">${ui('dots')}</button></li>`;
}
// Der Artikel, der gerade getippt wird und noch nicht im Inventar steht
function stockDraft() {
  const { word } = lastWord(stockText); if (keyOf(word).length < 2) return null;
  const e = recognise(word, S)[0];
  return e && !L.stockBy(S, keyOf(e.name)) ? e : null;
}
function refreshStock() {
  if (view !== 'inventar' || !$('#stock')) return;
  const missing = S.stock.filter(v => L.needed(S, v.key)).length;
  $('#stock-count').textContent = !S.stock.length ? 'Alles, was dein Haushalt regelmäßig braucht.' : missing ? `${missing} von ${S.stock.length} ${missing === 1 ? 'fehlt und steht' : 'fehlen und stehen'} auf der Liste` : 'Tippe an, was fehlt. Es kommt auf die Einkaufsliste.';
  const { word } = lastWord(stockText); const q = words(word).join(' ');
  $('#stock-mine').hidden = !!q;   // beim Tippen zählt der Treffer direkt unter dem Feld
  const hits = S.stock.filter(v => words(v.name).join(' ').includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const names = q ? suggest(word, ownNames(), 12).filter(n => !L.stockBy(S, keyOf(n))).slice(0, 6) : [];
  const box = $('#stock-chips'); box.hidden = !names.length;
  box.innerHTML = names.map(n => `<button class="chip" data-do="stock-quick" data-arg="${esc(n)}">${ui('plus')}${pic({ name: n })}${esc(n)}</button>`).join('');
  const d = stockDraft(); $('#stock-new').hidden = !d;
  $('#stock-new').innerHTML = d ? `<button class="option" data-do="stock-new-cat">${pic(d)}<span><b style="font-weight:650">${esc(d.name)}</b><br><span class="soft small">${d.cat ? `Kommt zu ${esc(L.catInfo(S, d.cat).name)}` : 'Abteilung wählen'}</span></span><span class="state">${ui('edit')}</span></button>` : '';
  const groups = [...CATS.map(c => c.id), ...S.custom.map(c => c.id), ''].map(cat => ({ cat, list: hits.filter(v => (v.cat || '') === cat) })).filter(g => g.list.length);
  $('#stock').innerHTML = groups.map(g => `<section class="dept"><h3>${esc(L.catInfo(S, g.cat).name)}</h3><ul class="stock">${g.list.map(stockRow).join('')}</ul></section>`).join('')
    || (q ? '<p class="soft">Noch nicht im Inventar. Mit dem Plus im Feld nimmst du es auf.</p>'
      : '<div class="empty"><h2>Was soll nie ausgehen?</h2><p>Trage Klopapier, Kaffee oder Spülmittel einmal ein. Geht etwas zur Neige, tippst du es hier nur noch an und es steht auf der Einkaufsliste.</p></div>');
  flash = new Set();
}
// cat: selbst gewählte Abteilung für den zuletzt getippten Artikel
function addStock(text, cat = null) {
  const two = !cat && twoThings(text); if (two) text = two.join('\n');
  const entries = recognise(text, S); if (!entries.length) return false;
  const before = JSON.stringify(S); const put = list => { const r = L.addStock(S, list); const v = cat && L.stockBy(S, keyOf(list.at(-1).name)); if (v) L.teach(S, v, cat); return r; };
  const { added: fresh, had } = put(entries);
  const fixed = entries.filter(e => e.was && fresh.some(v => v.name === e.name)); const unknown = fresh.filter(v => !v.cat);
  stockText = ''; flash = new Set([...fresh, ...had].map(v => v.id)); save(); render();
  $('#stock .flash')?.scrollIntoView({ block: 'center' });
  if (fixed.length) toast(fixed.length === 1 ? `„${fixed[0].was}“ als ${fixed[0].name} aufgenommen` : `${fixed.length} Schreibweisen berichtigt`, () => { S = L.clean(JSON.parse(before)); put(parseList(text)); save(); render(); }, 'So lassen');
  else if (unknown.length === 1) openSheet('stockCat', { id: unknown[0].id, direct: true });
  else if (unknown.length) toast(`${unknown.length} Sachen kennt die App noch nicht`, () => openSheet('stockCat', { id: unknown[0].id, direct: true }), 'Zuordnen');
  else if (fresh.length) toast(fresh.length === 1 ? `${fresh[0].name} aufgenommen${cat ? ` unter ${L.catInfo(S, cat).name}` : ''}` : `${fresh.length} Sachen aufgenommen`, () => { for (const v of fresh) L.putNeeded(S, v); save(); render(); }, 'Fehlt gerade');
  else toast(had.length === 1 ? `${had[0].name} ist schon im Inventar` : 'Alles davon ist schon im Inventar');
  return true;
}
// Setzt etwas Fehlendes auf die Liste oder nimmt es wieder herunter, vom Inventar und vom Kochen aus
function toggleNeeded(v) {
  const y = window.scrollY;
  if (!L.needed(S, v.key)) { clearToast(); L.putNeeded(S, v); save(); render(); } else {
    let gone; const drop = () => { gone = L.dropNeeded(S, v.key); };
    // Beim Kochen holt ein zweiter Tipp es zurück, eine Meldung läge dort nur über dem Knopf
    if (view === 'kochen') { drop(); save(); render(); } else undoable(`${v.name} von der Liste genommen`, drop);
    if (!gone) toast(`${v.name} bleibt auf der Liste, ein Rezept braucht es`);
  }
  window.scrollTo(0, y);
}
function applyStock() {
  const v = stockById(sheetData); const amounts = parseAmounts($('#amount0').value);
  if (!amounts) { toast('Schreibe die Menge als Zahl, zum Beispiel 2 oder 500 g.'); return false; }
  Object.assign(v, { n: amounts[0]?.n ?? null, u: amounts[0]?.u || '' });
  const name = $('#stock-name').value.trim(); if (name && name !== v.name) sheetData = L.renameStock(S, v, name).id;
  return true;
}

// ---------- Wochenplan ----------
let week = false;        // Rezepte zeigt den Wochenplan
let weekStart = 0;       // Tage ab heute
const today = () => toDay(new Date());
const planned = () => [...S.plan].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
const mealBy = id => S.plan.find(m => m.id === id);
const mealName = m => (m.r ? recipeBy(m.r).name : m.name);
const onDay = day => { const n = dayName(day, today()); return n === 'Heute' || n === 'Morgen' ? n.toLowerCase() : `am ${n}`; };
const switcher = () => `<div class="seg2" role="group" aria-label="Ansicht"><button data-do="week" data-arg="" aria-pressed="${!week}">${ui('book')}Alle Rezepte</button><button data-do="week" data-arg="1" aria-pressed="${week}">${ui('week')}Wochenplan</button></div>`;

function viewWeek() {
  const now = today(); const from = plusDays(now, weekStart); const days = nextDays(from);
  const meal = m => {
    const state = L.mealState(S, m); const note = { liste: 'auf der Liste', da: 'alles da', aus: 'nicht auf der Liste' }[state];
    return `<button class="meal" data-do="meal" data-arg="${esc(m.id)}"><b>${esc(mealName(m))}</b>${note ? `<span class="note">${plural(m.n, 'Portion', 'Portionen')}, ${note}</span>` : ''}</button>`;
  };
  return `<header class="head"><h1>Wochenplan</h1><p>Lege Gerichte auf die Tage, die Zutaten kommen gleich auf die Einkaufsliste.</p>${switcher()}</header>
  <main class="main">${tools}<div class="row weeknav"><button class="icon" data-do="week-move" data-arg="-7" aria-label="Sieben Tage zurück">${ui('back')}</button><h2 class="grow">${weekStart ? `${dayMonth(from)} bis ${dayMonth(days[6])}` : 'Die nächsten 7 Tage'}</h2><button class="icon" data-do="week-move" data-arg="7" aria-label="Sieben Tage weiter">${ui('next')}</button></div>
    <ol class="week">${days.map(day => { const list = S.plan.filter(m => m.day === day); return `<li class="${day === now ? 'today' : day < now ? 'gone' : ''}"><div class="date"><b>${day === now ? 'Heute' : shortDay(day)}</b><span class="soft small">${dayMonth(day)}</span></div><div class="meals">${list.map(meal).join('') || '<span class="soft none">Noch nichts geplant</span>'}</div><button class="icon" data-do="meal-add" data-arg="${day}" aria-label="Gericht ${esc(onDay(day))} planen">${ui('plus')}</button></li>`; }).join('')}</ol>
    ${weekStart ? '<button class="btn line wide" data-do="week-move" data-arg="0">Zurück zu heute</button>' : ''}</main>`;
}
const plannedFor = r => { const days = planned().filter(m => m.r === r.id && m.day >= today()).map(m => dayName(m.day, today())); return days.length ? `Geplant: ${days.slice(0, 3).join(', ')}${days.length > 3 ? ' …' : ''}` : ''; };

// ---------- Rezepte ----------
let daytime = '';        // gezeigte Tageszeit, „ohne“ zeigt die noch nicht eingeteilten
const dayTimes = r => r.times.join(', ').replace(/, (?=[^,]*$)/, ' und ');
let recipeText = '';     // Suche in den Rezepten
let withIngs = [];       // nur Rezepte mit all diesen Zutaten
const showAll = () => { daytime = ''; recipeText = ''; withIngs = []; };
const shownRecipe = r => inTime(r) && L.usesAll(r, withIngs) && L.findsRecipe(r, recipeText);
const inTime = r => !daytime || (daytime === 'ohne' ? !r.times.length : r.times.includes(daytime));
const timeChips = (act, on, arg = '') => `<div class="catlist" role="group" aria-label="Tageszeit">${L.TIMES.map(([k, t]) => `<button type="button" class="chip pick" data-do="${act}" data-arg="${esc(arg + k)}" aria-pressed="${on.includes(k)}">${t}</button>`).join('')}</div>`;
const sortChip = () => `<button class="chip from" data-do="recipe-sort" aria-label="Sortieren, jetzt ${sortName()}">${ui('sort')}${sortName()}</button>`;
const sortName = () => L.SORTS.find(([k]) => k === S.opts.sort)[1];
function recipeTools() {
  const some = S.recipes.some(r => r.times.length); const none = S.recipes.some(r => !r.times.length);
  const picks = [['', 'Alle'], ...L.TIMES, ...((some && none) || daytime === 'ohne' ? [['ohne', 'Ohne Tageszeit']] : [])];
  const names = new Map(L.recipeIngs(S.recipes).map(x => [x.key, x.name]));
  return `<div class="seek"><div class="field">${ui('find')}<input id="recipe-find" type="search" value="${esc(recipeText)}" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="Name oder Zutat" aria-label="Rezepte durchsuchen"><button class="icon" id="recipe-clear" data-do="find-clear" aria-label="Suche leeren">${ui('x')}</button></div><button class="chip pick" data-do="recipe-filter" aria-pressed="${withIngs.length > 0}" aria-label="Nach Zutaten filtern${withIngs.length ? `, ${withIngs.length} gewählt` : ''}">${ui('filter')}Filter</button></div>
    ${withIngs.length ? `<div class="catlist" role="group" aria-label="Gewählte Zutaten">${withIngs.map(k => `<button class="chip" data-do="ing-filter" data-arg="${esc(k)}" aria-label="Filter ${esc(names.get(k))} entfernen">${esc(names.get(k))}${ui('x')}</button>`).join('')}</div>` : ''}
    <div class="chips times" role="group" aria-label="Nach Tageszeit zeigen">${picks.map(([k, t]) => `<button class="chip pick" data-do="daytime" data-arg="${k}" aria-pressed="${daytime === k}">${t}</button>`).join('')}</div>
    <div class="row"><span class="soft grow" id="recipe-count" role="status"></span>${sortChip()}</div>`;
}
const noneNow = () => (recipeText.trim() || withIngs.length
  ? '<div class="empty"><h2>Kein Rezept gefunden</h2><p>Zu deiner Suche und den gewählten Filtern passt keins deiner Rezepte.</p><button class="btn line" data-do="recipe-all">Alle Rezepte zeigen</button></div>'
  : `<div class="empty"><h2>${daytime === 'ohne' ? 'Alles eingeteilt' : `Noch nichts für ${daytime}`}</h2><p>${daytime === 'ohne' ? 'Jedes Rezept hat eine Tageszeit.' : `Öffne ein Rezept und tippe dort auf „${L.TIMES.find(([k]) => k === daytime)[1]}“.`}</p></div>`);

// Rezepte, von denen gerade etwas auf der Einkaufsliste steht, direkt oder über den Wochenplan
const inPlan = r => S.plan.some(m => m.r === r.id && L.mealState(S, m) === 'liste');
const buying = r => S.onList[r.id] || inPlan(r);
const recipeCard = r => { const n = S.onList[r.id]; return `<article class="card"><button class="open${withPhoto(r)}" data-do="recipe" data-arg="${esc(r.id)}">${mini(r)}<b>${esc(r.name)}</b><span class="soft">${esc(n ? `${plural(n, 'Portion', 'Portionen')} auf der Liste` : plannedFor(r) || plural(r.ings.length, 'Zutat', 'Zutaten'))}</span>${r.times.length ? `<span class="note">${esc(dayTimes(r))}</span>` : ''}</button><button class="icon ${n ? 'on' : ''}" style="${n ? '' : 'background:var(--act);color:var(--on-act)'}" data-do="recipe-toggle" data-arg="${esc(r.id)}" aria-pressed="${!!n}" aria-label="${esc(r.name)} ${n ? 'von der Liste nehmen' : 'auf die Liste setzen'}">${ui(n ? 'check' : 'plus')}</button></article>`; };

// Beim Tippen ändert sich nur die Liste, das Suchfeld und die Tastatur bleiben
function refreshRecipes() {
  const box = $('#recipe-list'); if (!box) return;
  const list = L.sortRecipes(S).filter(shownRecipe); const on = list.filter(buying); const rest = list.filter(r => !buying(r));
  const part = (title, some) => (some.length ? `<section class="stack" style="gap:10px"><h3>${title}</h3>${some.map(recipeCard).join('')}</section>` : '');
  box.innerHTML = (on.length ? part('Auf der Einkaufsliste', on) + part('Weitere Rezepte', rest) : list.map(recipeCard).join(''))
    || (S.recipes.length ? noneNow() : '<div class="empty"><h2>Lege dein erstes Rezept an</h2><p>Lade es per Link von einer Webseite oder trage die Zutaten selbst ein.</p></div>');
  if ($('#recipe-count')) { $('#recipe-count').textContent = plural(list.length, 'Rezept', 'Rezepte'); $('#recipe-clear').hidden = !recipeText; }
}
function viewRecipes() {
  if (week) return viewWeek();
  if (S.recipes.length < 2) showAll();
  if (withIngs.length) { const have = new Set(L.recipeIngs(S.recipes).map(x => x.key)); withIngs = withIngs.filter(k => have.has(k)); }   // die Zutat kann inzwischen weg sein
  return `
  <header class="head"><h1>Rezepte</h1><p>Plus setzt alle Zutaten auf die Liste. Tippe auf den Namen, um einzelne abzuwählen.</p>${switcher()}</header>
  <main class="main">
    ${tools}
    ${S.recipes.length > 1 ? recipeTools() : ''}
    <div class="stack" id="recipe-list" style="gap:20px"></div>
    <button class="btn wide" data-do="recipe-link">${ui('link')}Rezept von Webseite laden</button>
    <button class="btn line wide" data-do="recipe-edit">${ui('plus')}Rezept selbst eintragen</button>
    <button class="btn line wide" data-do="load-list" data-arg="rezepte">${ui('load')}Rezepte importieren</button>
    ${lastImport('rezepte')}
    ${S.recipes.length > 1 ? `<button class="btn line wide" data-do="share-recipe">${ui('share')}Alle Rezepte teilen</button>` : ''}
  </main>`;
}

// Im Leitfaden angefangen, aber noch nicht gespeichert. Ohne Kennung ist es ein ganz neuer Markt.
const newDraft = () => S.drafts.find(d => !d.id);
const draftCard = d => `<article class="card shop"><div class="side"><div><h3 style="font-size:20px">${esc(d.name)}</h3><p class="soft">${d.id ? 'Änderung angefangen' : 'Angefangen'}, Schritt ${d.step + 1} von 5</p></div><div class="row wrap"><button class="btn small" data-do="guide-go" data-arg="${esc(d.id || '')}">Weitermachen</button><button class="btn line small" data-do="guide-drop" data-arg="${esc(d.id || '')}">Verwerfen</button></div></div></article>`;
const viewMarkets = () => `
  <header class="head"><h1>Märkte</h1><p>Der ausgewählte Markt bestimmt die Reihenfolge deiner Liste.</p></header>
  <main class="main">
    ${tools}
    ${S.stores.map(m => `<article class="card shop${m.id === S.storeId ? ' active' : ''}"><div class="thumb">${mapSvg(S, m, {})}</div><div class="side"><div><h3 style="font-size:20px">${esc(m.name)}</h3><p class="soft">${m.sample ? 'Beispielplan, nicht der echte Aufbau' : sizeOf(m)}</p></div><div class="row wrap">${m.id === S.storeId ? '<span class="chip">Ausgewählt</span>' : `<button class="btn small" data-do="use-market" data-arg="${esc(m.id)}">Auswählen</button>`}<button class="btn line small" data-do="edit-market" data-arg="${esc(m.id)}">Einrichten</button>${!S.drafts.some(d => d.id === m.id) && Guide.matches(S, m) ? `<button class="btn line small" data-do="guide-edit" data-arg="${esc(m.id)}">Mit Leitfaden ändern</button>` : ''}</div></div><div class="more"><button class="btn line small" data-do="copy-market" data-arg="${esc(m.id)}">${ui('copy')}Duplizieren</button><button class="btn line small" data-do="share-market" data-arg="${esc(m.id)}">${ui('share')}Teilen</button><button class="round danger" data-do="market-delete" data-arg="${esc(m.id)}" aria-label="${esc(m.name)} löschen">${ui('trash')}</button></div></article>`).join('')
      || '<div class="empty"><h2>Lege deinen Markt an</h2><p>Der Leitfaden fragt dich Schritt für Schritt und zeichnet daraus den Plan. Lieber selbst einrichten geht auch.</p></div>'}
    ${S.drafts.map(draftCard).join('')}
    ${newDraft() ? '' : `<button class="btn ${S.stores.length ? 'line' : ''} wide" data-do="guide">${ui('pin')}Markt mit Leitfaden anlegen</button>`}
    <button class="btn line wide" data-do="new-market">${ui('plus')}Neuer Markt</button>
    <button class="btn line wide" data-do="load-market">${ui('load')}Markt importieren</button>
    ${lastImport('maerkte')}
    ${S.stores.length > 1 ? `<button class="btn line wide" data-do="share-market">${ui('share')}Alle Märkte teilen</button>` : ''}
    <button class="btn line wide" data-do="guide-list">${ui('list')}Standardliste ansehen</button>
  </main>`;

/** Der Leitfaden übernimmt den Bildschirm, bis er sich mit done zurückmeldet */
function openGuide(what) {
  clearToast(); app.className = ''; app.innerHTML = '';
  Guide.open(app, { state: () => S, save, toast, quiet: clearToast, hears: () => hears, listen, done: made => {
    if (made) delete order[made.id];
    save(); render(); window.scrollTo(0, 0); if (made) toast(`${S.stores.find(m => m.id === made.id).name} ist ${made.neu ? 'angelegt und ausgewählt' : 'geändert'}`);
  } }, what);
}

// ---------- Kochen ----------
const isPart = t => /^.{1,60}:$/.test(t);   // Zwischenüberschrift wie „Für den Teig:“
const stepIds = r => r.steps.map((t, i) => i).filter(i => !isPart(r.steps[i]));
function cooking() {
  const r = S.cook && S.recipes.find(x => x.id === S.cook.id);
  return r ? { r, n: S.cook.n || S.onList[r.id] || r.portions, done: S.cook.done } : null;
}
let showNeeds = false;

const viewCook = () => (cooking() ? viewDish() : viewDishes());

function viewDishes() {
  const card = r => { const n = stepIds(r).length; return `<button class="card dish" data-do="cook" data-arg="${esc(r.id)}"><span class="open${withPhoto(r)}">${mini(r)}<b>${esc(r.name)}</b><span class="soft">${n ? plural(n, 'Schritt', 'Schritte') : 'Noch ohne Zubereitung'}, ${plural(r.ings.length, 'Zutat', 'Zutaten')}</span></span>${ui('next')}</button>`; };
  const first = new Set(S.plan.filter(m => m.r && m.day === today()).map(m => m.r));
  const bought = L.boughtLately(S).filter(r => !first.has(r.id)); const all = L.sortRecipes(S); const others = all.filter(r => !first.has(r.id));
  // Sind ohnehin alle danach sortiert, braucht es keinen eigenen Abschnitt
  const used = S.opts.sort === 'benutzt' ? [] : others.filter(r => L.lastUsed(S, r.id) && !bought.includes(r)).sort((a, b) => L.lastUsed(S, b.id) - L.lastUsed(S, a.id)).slice(0, 3);
  const rest = others.filter(r => !used.includes(r));
  const part = (title, list, tool = '') => (list.length ? `<section class="stack" style="gap:10px"><div class="row wrap"><h3 class="grow">${title}</h3>${tool}</div>${list.map(card).join('')}</section>` : '');
  const strip = bought.length ? `<section class="stack" style="gap:10px"><h3>Diese Rezepte hast du neulich gekauft</h3><div class="chips bought">${bought.map(r => `<article class="card"><button class="open${withPhoto(r)}" data-do="cook" data-arg="${esc(r.id)}">${mini(r)}<b>${esc(r.name)}</b></button><button class="icon" data-do="cook-today" data-arg="${esc(r.id)}" aria-label="${esc(r.name)} für heute einplanen">${ui('plus')}</button></article>`).join('')}</div></section>` : '';
  const add = `<button class="btn line" data-do="recipe-link">${ui('link')}Rezept von Webseite laden</button><button class="btn line" data-do="recipe-edit">${ui('plus')}Rezept selbst eintragen</button>`;
  return `<header class="head"><h1>Was kochst du?</h1><p>${S.recipes.length ? 'Tippe auf ein Rezept, dann siehst du die Zubereitung.' : 'Hier steht die Zubereitung deiner Rezepte.'}</p></header>
  <main class="main">${S.recipes.length ? strip + part('Heute geplant', all.filter(r => first.has(r.id))) + part('Zuletzt verwendet', used) + part(used.length || first.size ? 'Weitere Rezepte' : 'Deine Rezepte', rest, rest.length > 1 ? sortChip() : '')
      + `<section class="stack" style="gap:10px"><div><h3>Rezept hinzufügen oder ändern</h3><p class="soft small" style="margin-top:3px">Zum Ändern öffne ein Rezept und tippe ganz unten auf „Rezept bearbeiten“.</p></div>${add}</section>`
    : `<div class="empty"><h2>Noch kein Rezept</h2><p>Speichere ein Rezept, dann kannst du es hier Schritt für Schritt nachkochen.</p>${add.replace('btn line', 'btn')}</div>`}</main>`;
}

function viewDish() {
  const { r, n, done } = cooking(); const f = n / r.portions; const ids = stepIds(r);
  const now = ids.find(i => !done.includes(i)); const ready = ids.length && now === undefined;
  const status = !ids.length ? 'Noch ohne Zubereitung' : ready ? 'Alle Schritte erledigt' : `Schritt ${ids.indexOf(now) + 1} von ${ids.length}`;
  return `<header class="bar"><button class="icon" data-do="cook-close" aria-label="Zurück zur Auswahl">${ui('back')}</button><div class="grow"><h1>${esc(r.name)}</h1><p>${status}</p></div></header>
  <div class="progress"><i style="width:${ids.length ? 100 * ids.filter(i => done.includes(i)).length / ids.length : 0}%"></i></div>
  <main class="main" style="padding-top:18px">${largePhoto(r)}
    <details class="needbox"${showNeeds ? ' open' : ''}><summary><span>Zutaten für ${plural(n, 'Portion', 'Portionen')}</span>${ui('down')}</summary>
      <div class="row" style="margin-bottom:8px"><span class="grow soft">Portionen</span><div class="stepper"><button class="icon" data-do="cook-portion" data-arg="-1" aria-label="Weniger Portionen">${ui('minus')}</button><b>${n}</b><button class="icon" data-do="cook-portion" data-arg="1" aria-label="Mehr Portionen">${ui('plus')}</button></div></div>
      <ul class="needs">${r.ings.map(g => `<li><b>${esc(formatAmount(kitchenAmount(g, f)))}</b><span>${esc(g.name)}</span></li>`).join('')}</ul></details>
    ${ids.length ? `<div><h2>Zubereitung</h2><p class="soft small" style="margin-top:3px">Tippe auf einen Schritt, wenn er erledigt ist.</p></div>
    ${n !== r.portions && /\d/.test(r.steps.join('')) ? `<p class="notice small">Mengen in den Schritten gelten für ${plural(r.portions, 'Portion', 'Portionen')}. Umgerechnet sind nur die Zutaten.</p>` : ''}
    <ol class="steps">${r.steps.map((t, i) => (isPart(t) ? `<li class="part"><h3>${esc(t.slice(0, -1))}</h3></li>`
      : `<li><button class="step${done.includes(i) ? ' isdone' : i === now ? ' now' : ''}" role="checkbox" aria-checked="${done.includes(i)}" data-do="step" data-arg="${i}"><span class="num">${done.includes(i) ? ui('check') : ids.indexOf(i) + 1}</span><span>${esc(t)}</span></button></li>`)).join('')}</ol>
    ${ready ? `<div class="cheer" style="padding:6px 0"><h2>Guten Appetit!</h2></div>
    <div><h3>Ist etwas leer geworden?</h3><p class="soft small" style="margin:2px 0 10px">Tippe es an, dann steht es auf der Einkaufsliste.</p><div class="catlist">${[...new Map(r.ings.map((g, k) => [keyOf(g.name), [g.name, k]]))].map(([key, [name, k]]) => { const on = !!L.needed(S, key); return `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-do="used-up" data-arg="${k}">${ui(on ? 'check' : 'plus')}${pic({ name })}${esc(name)}</button>`; }).join('')}</div></div>
    <button class="btn wide" data-do="cook-close">Zur Rezeptauswahl</button>` : ''}`
    : `<div class="empty"><h2>Hier fehlt noch die Zubereitung</h2><p>Füge den Text aus deinem Rezept ein, ein Absatz je Schritt.</p><button class="btn" data-do="recipe-edit" data-arg="${esc(r.id)}">${ui('edit')}Zubereitung ergänzen</button></div>`}
    ${ids.length ? `<button class="btn line wide" data-do="recipe-edit" data-arg="${esc(r.id)}">${ui('edit')}Rezept bearbeiten</button>` : ''}
    ${r.url ? `<p class="soft">Quelle: <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(siteOf(r.url))}</a></p>` : ''}
  </main>`;
}

// ---------- Rezept von einer Webseite ----------
let draft = null; let loading = 0;
async function loadRecipe(text) {
  const out = html => { const o = $('#link-out'); if (o) o.innerHTML = html; const b = $('#link-go'); if (b) { b.disabled = false; b.textContent = 'Rezept laden'; } };
  const byHand = '<button class="btn small line" data-do="recipe-edit">Selbst eintragen</button>';
  const url = findUrl(text);
  if (!url) return out('<p class="notice">Das ist kein Link. Er beginnt meistens mit https:// und lässt sich oben in der Adresszeile kopieren.</p>');
  if (!native) return out(`<div class="notice stack" style="gap:12px"><p>In dieser Vorschau darf die App keine fremden Webseiten öffnen. In der installierten App lädt sie hier das Rezept von ${esc(siteOf(url))}.</p><button class="btn small" data-do="sample-page">Mit einer Beispielseite ausprobieren</button></div>`);
  const run = ++loading; const b = $('#link-go'); b.disabled = true; b.textContent = 'Lädt …'; $('#link-out').innerHTML = '';
  let page;
  try {
    page = await native.Seite.get({ url });
  } catch { if (run === loading) out('<p class="notice">Die Seite ist nicht erreichbar. Prüfe deine Internetverbindung und den Link.</p>'); return; }
  if (run !== loading || sheetName !== 'recipeLink') return;
  if (page.status >= 400) return out(`<div class="notice stack" style="gap:12px"><p>${esc(siteOf(url))} ${page.status === 404 ? 'kennt diese Adresse nicht. Prüfe den Link.' : 'lässt sich von der App nicht laden. Kopiere Zutaten und Zubereitung von Hand.'}</p>${byHand}</div>`);
  if (!useRecipe(readRecipe(page.data), url)) out(`<div class="notice stack" style="gap:12px"><p>Auf dieser Seite steckt kein Rezept, das die App lesen kann. Kopiere Zutaten und Zubereitung von Hand.</p>${byHand}</div>`);
}
function useRecipe(found, url) {
  if (!found) return false;
  const urls = imageUrls(found.images, url);
  draft = { ...found, url }; shot = {}; openSheet('recipeEdit', null);
  if (!native) loadPhoto(() => shrink(SAMPLE_PHOTO)); else if (urls.length) loadPhoto(() => webPhoto(urls)); else showPhoto(NO_PHOTO);
  return true;
}

// ---------- Fotos zu Rezepten ----------
const mini = r => (hasPhoto(r.photo) ? `<img class="mini" src="${esc(thumbOf(r.photo))}" alt="">` : '');
const withPhoto = r => (hasPhoto(r.photo) ? ' has-photo' : '');
const largePhoto = (r, extra = '') => (hasPhoto(r.photo) ? `<div class="photo"><img src="${esc(photoNow(r.photo))}" data-photo="${esc(r.photo)}" alt="Foto von ${esc(r.name)}">${extra}</div>` : '');
// Das große Bild kommt aus der Datenbank nach, bis dahin steht das kleine da
function sharpen(root) { for (const img of root.querySelectorAll('img[data-photo]')) bigPhoto(img.dataset.photo).then(src => { if (src && img.getAttribute('src') !== src) img.src = src; }); }

const NO_PHOTO = 'Ein Bild war nicht dabei. Du kannst selbst eins hinzufügen, zum Beispiel einen Screenshot.';
let shot = {};           // Bild im Formular: { pic, changed, busy, later }
function showPhoto(note = '') {
  const box = $('#r-photo'); if (!box) return;
  const r = recipeBy(sheetData); const old = !shot.changed && r && hasPhoto(r.photo) ? r.photo : ''; const has = old || shot.pic;
  box.innerHTML = (shot.busy ? '<p class="notice">Das Bild wird geladen …</p>' : has ? `<div class="photo"><img src="${esc(old ? photoNow(old) : shot.pic.big)}"${old ? ` data-photo="${esc(old)}"` : ''} alt="Bild zum Rezept"></div>` : note ? `<p class="soft small">${note}</p>` : '')
    + (native && r?.url && !has && !shot.busy ? `<button type="button" class="btn line small" data-do="photo-web">${ui('link')}Bild von ${esc(siteOf(r.url))} holen</button>` : '')
    + `<div class="row wrap"><button type="button" class="btn line small" data-do="photo-pick">${ui('photo')}${has ? 'Anderes Bild' : 'Bild vom Handy wählen'}</button>${has ? `<button type="button" class="btn danger small" data-do="photo-drop">${ui('trash')}Entfernen</button>` : ''}</div>`;
  sharpen(box);
}
async function webPhoto(urls) {
  for (const url of urls) { try { return await shrink((await native.Seite.image({ url })).data); } catch { /* nächstes versuchen */ } }
  return null;
}
// Lädt im Hintergrund. Wer schon vorher speichert, bekommt das Bild nachgereicht.
async function loadPhoto(get) {
  const mine = shot; mine.busy = true; showPhoto();
  const pic = await get().catch(() => null);
  if (!mine.busy) return;   // inzwischen selbst eins gewählt
  mine.busy = false; if (pic) Object.assign(mine, { pic, changed: true });
  if (!mine.later) { if (shot === mine) showPhoto(pic ? '' : NO_PHOTO); return; }
  const r = recipeBy(mine.later); if (!pic || !r || hasPhoto(r.photo)) return;
  r.photo = putPhoto(pic); save();
  if (['rezepte', 'kochen'].includes(view) && !shopping && !editor) { const y = window.scrollY; render(); window.scrollTo(0, y); }
  if (sheetName === 'recipe' && sheetData.id === r.id) drawSheet();
}
function putPhoto(pic) {
  const { id, saved } = keepPhoto(pic);
  saved.then(ok => { if (!ok) toast('Das Bild ließ sich nicht speichern. Es bleibt nur, bis du die App schließt.'); });
  return id;
}
function pickPhoto() {
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; const mine = shot;
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    let pic; try { if (f.size > 40e6) throw new Error('zu groß'); pic = await shrink(await asDataUrl(f)); } catch { return toast('Dieses Bild lässt sich nicht öffnen. Nimm ein anderes oder mach einen Screenshot davon.'); }
    Object.assign(mine, { pic, changed: true, busy: false }); if (shot === mine) showPhoto();
  });
  input.click();
}

// ---------- Historie ----------
let unit = 'monat'; let back = 0; let bar = -1;   // Diagramm: Einheit, zurückgeblätterte Seiten, angetippter Balken
let only = '';           // nur dieser Markt
const HUES = 6;          // so viele Märkte haben eine eigene Farbe, der Rest teilt sich Grau
const tripBy = id => S.trips.find(t => t.id === id);
const hue = i => (i >= 0 && i < HUES ? `var(--c${i + 1})` : 'var(--c0)');
const fullDay = day => `${dayName(day, today())}${dayName(day, today()).includes(',') ? day.slice(0, 4) : ''}`;

function viewTrips() {
  const markets = marketsIn(S); if (!markets.includes(only)) only = '';
  const head = '<header class="head"><h1>Historie</h1><p>Deine erledigten Einkäufe und was sie gekostet haben.</p></header>';
  if (!S.trips.length) return `${head}<main class="main"><div class="empty"><h2>Noch kein Einkauf</h2><p>Wenn du einen Einkauf beendest, fragt dich die App, ob er hier stehen soll. Den Endbetrag liest sie vom Kassenbon ab.</p></div></main>`;
  const mine = S.trips.filter(t => !only || marketOf(S, t) === only);
  const bars = spans(unit, today(), back).map(s => ({ ...s, parts: byMarket(S, within(mine, s.from, s.to), markets) }));
  for (const b of bars) b.sum = b.parts.reduce((n, x) => n + x.sum, 0);
  const picked = bars[bar]; const [from, to] = picked ? [picked.from, picked.to] : [bars[0].from, bars.at(-1).to];
  const list = sorted(within(mine, from, to)); const open = list.filter(t => t.sum === null).length;
  const parts = byMarket(S, list, markets); const total = parts.reduce((n, x) => n + x.sum, 0);
  const top = niceTop(Math.max(...bars.map(b => b.sum))); const older = mine.some(t => t.day < bars[0].from);
  const when = picked ? picked.name : unit === 'monat' || unit === 'jahr' ? `${bars[0].name} bis ${bars.at(-1).name}` : `${dayMonth(from)}${from.slice(0, 4)} bis ${dayMonth(to)}${to.slice(0, 4)}`;
  const say = b => `${b.name}: ${b.sum ? `${money(b.sum)}${b.parts.map(x => `, ${x.market} ${money(x.sum)}`).join('')}` : 'keine Ausgaben'}`;
  return `${head}<main class="main">
    <section class="spend"><div class="units" role="group" aria-label="Balken je">${UNITS.map(([k, t]) => `<button data-do="unit" data-arg="${k}" aria-pressed="${unit === k}">${t}</button>`).join('')}</div>
    ${markets.length > 1 ? `<div class="chips" role="group" aria-label="Nach Markt zeigen">${['', ...markets].map(m => `<button class="chip pick" data-do="only" data-arg="${esc(m)}" aria-pressed="${only === m}">${esc(m || 'Alle Märkte')}</button>`).join('')}</div>` : ''}
    <div class="row weeknav"><button class="icon" data-do="page" data-arg="1" aria-label="Früher"${older ? '' : ' disabled'}>${ui('back')}</button><div class="grow" role="status"><b class="sum">${money(total)}</b><span class="soft small">${esc(when)}</span></div><button class="icon" data-do="page" data-arg="-1" aria-label="Später"${back ? '' : ' disabled'}>${ui('next')}</button></div>
    <div class="chart ${unit}" role="group" aria-label="Ausgaben, ${UNITS.find(([k]) => k === unit)[1]}"><div class="axis" aria-hidden="true">${[2, 1, 0].map(k => `<span>${top * k / 200} €</span>`).join('')}</div>
      <div class="bars">${bars.map((b, i) => `<button data-do="bar" data-arg="${i}" aria-pressed="${bar === i}" aria-label="${esc(say(b))}"><span class="col">${b.sum ? `<i style="height:${100 * b.sum / top}%">${b.parts.map(x => `<u style="flex-grow:${x.sum};background:${hue(markets.indexOf(x.market))}"></u>`).reverse().join('')}</i>` : ''}</span><small>${b.short}</small></button>`).join('')}</div></div>
    ${unit === 'woche' ? '<p class="soft small">Die Zahlen unten sind Kalenderwochen.</p>' : ''}
    <ul class="shares">${parts.sort((a, b) => b.sum - a.sum).map(x => `<li><i style="background:${hue(markets.indexOf(x.market))}"></i><span>${esc(x.market)}</span><b>${money(x.sum)}</b></li>`).join('')}</ul>
    ${open ? `<p class="soft small">${plural(open, 'Einkauf hat', 'Einkäufe haben')} noch keinen Betrag. Tippe unten darauf, um ihn einzutragen.</p>` : ''}</section>
    <section class="stack" style="gap:10px"><h2>${plural(list.length, 'Einkauf', 'Einkäufe')}</h2>${list.map(tripCard).join('') || '<p class="soft">In diesem Zeitraum hast du nichts eingetragen.</p>'}</section>
  </main>`;
}
const tripCard = t => `<article class="card"><button class="open trip" data-do="trip" data-arg="${esc(t.id)}"><span class="row"><b class="grow">${esc(marketOf(S, t))}</b><b class="price">${t.sum === null ? '<span class="soft">ohne Betrag</span>' : money(t.sum)}</b></span><span class="soft">${esc(fullDay(t.day))}, ${plural(t.items.length, 'Artikel', 'Artikel')}</span><span class="note what">${esc(t.items.map(i => i.name).join(', '))}</span></button></article>`;

// ---------- Kassenbon ----------
let bill = {};           // im Formular: { pic, changed, busy, note }
function showBill() {
  const box = $('#bill'); if (!box) return;
  const t = sheetName === 'trip' && tripBy(sheetData); const old = !bill.changed && t && hasPhoto(t.photo) ? t.photo : ''; const has = old || bill.pic;
  box.innerHTML = (bill.busy ? '<p class="notice">Der Endbetrag wird gelesen …</p>' : bill.note ? `<p class="notice">${bill.note}</p>` : '')
    + (has ? `<div class="photo slip"><img src="${esc(old ? photoNow(old) : bill.pic.big)}"${old ? ` data-photo="${esc(old)}"` : ''} alt="Kassenbon"></div>` : '')
    + `<div class="row wrap"><button type="button" class="btn line small" data-do="bill-pick" data-arg="kamera">${ui('camera')}${has ? 'Neu fotografieren' : 'Kassenbon fotografieren'}</button><button type="button" class="btn line small" data-do="bill-pick">${ui('photo')}${has ? 'Anderer Screenshot' : 'Screenshot wählen'}</button>${has ? `<button type="button" class="btn danger small" data-do="bill-drop">${ui('trash')}Entfernen</button>` : ''}</div>`
    + (!native && !has ? '<button type="button" class="btn line small" data-do="bill-sample">Mit einem Beispielbon ausprobieren</button>' : '');
  sheet.querySelector('.sheet-foot .btn:last-child').disabled = !!bill.busy;
  sharpen(box);
}
function pickBill(camera) {
  const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; if (camera) input.capture = 'environment'; const mine = bill;
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    try { if (f.size > 40e6) throw new Error('zu groß'); await useBill(mine, await asDataUrl(f)); } catch { if (billOpen(mine)) toast('Dieses Bild lässt sich nicht öffnen. Nimm ein anderes oder mach einen Screenshot davon.'); }
  });
  input.click();
}
const patience = (job, ms) => Promise.race([job, new Promise((_, no) => { setTimeout(() => no(new Error('zu langsam')), ms); })]);
const billOpen = mine => bill === mine && !!$('#bill');   // sonst wurde das Fenster inzwischen geschlossen
/** Nimmt das Bild und trägt den Betrag ein. lines: schon gelesener Text, sonst liest ihn das Handy */
async function useBill(mine, url, lines = null) {
  const pic = await shrink(url, 1800); if (!billOpen(mine)) return;
  const turn = (mine.turn || 0) + 1; Object.assign(mine, { pic, changed: true, turn, note: '', busy: !!(lines || native) });
  if (!mine.busy) { mine.note = 'Den Betrag kann erst die installierte App ablesen. Trage ihn hier selbst ein.'; return showBill(); }
  showBill();
  let found = null; let broken = false;
  try { found = findTotal(toRows(lines || (await patience(forReading(url).then(data => native.Bon.read({ data })), 30000)).lines)); } catch { broken = true; }
  if (!billOpen(mine) || mine.turn !== turn) return;
  mine.busy = false; const field = $('#t-sum');
  mine.note = broken ? 'Die Texterkennung ist auf diesem Handy gerade ausgefallen, am Bild liegt es nicht. Trage den Betrag selbst ein.'
    : !found ? 'Auf dem Bild war kein Endbetrag zu erkennen. Trage ihn selbst ein oder nimm ein schärferes Bild.'
    : found.sure ? `Erkannt: <b>${money(found.cents)}</b>. Stimmt das nicht, ändere es unten.` : `Vielleicht <b>${money(found.cents)}</b>? Die App ist nicht sicher, prüfe den Betrag bitte.`;
  if (found) field.value = plainMoney(found.cents);
  showBill(); field.scrollIntoView({ block: 'nearest' });
}
const billFields = t => `<div><b style="display:block;font-weight:600;margin-bottom:6px">Kassenbon</b><div id="bill" aria-live="polite"></div></div>
  <div><label for="t-sum">Endbetrag in Euro</label><input id="t-sum" class="cash" inputmode="decimal" autocomplete="off" enterkeyhint="done" maxlength="12" placeholder="0,00" value="${plainMoney(t?.sum ?? null)}"></div>`;
/** Betrag und Bild aus dem Formular, oder null bei einer unlesbaren Zahl */
function readBill() {
  const sum = readMoney($('#t-sum').value); if (sum === undefined) { toast('Schreibe den Betrag als Zahl, zum Beispiel 23,45.'); return null; }
  return { sum, photo: bill.changed ? (bill.pic ? putPhoto(bill.pic) : '') : undefined };
}
function endTrip(entry) {
  const all = sheetName === 'finish' && !!sheet.querySelector('[data-do=finish-all][aria-checked=true]');
  const left = all ? 0 : S.items.filter(i => !i.done).length; closeSheet(); shopping = false; native?.KeepAwake?.allowSleep?.();
  const rest = left ? `, ${left} Artikel bleiben auf der Liste` : '';
  undoable(entry ? `In der Historie gespeichert${rest}` : left ? `Beendet${rest}` : 'Einkauf beendet, die Liste ist leer', () => { if (all) for (const i of S.items) i.done ||= Date.now(); if (entry) addTrip(S, { ...entry, day: today(), store: market() }); L.finish(S); });
  window.scrollTo(0, 0);
}

// ---------- Einkauf ----------
const shopRows = items => [...items].sort((a, b) => S.items.indexOf(a) - S.items.indexOf(b)).map(i => `<div class="line${i.done ? ' isdone' : ''}"><button class="tick" role="checkbox" aria-checked="${!!i.done}" data-do="tick" data-arg="${esc(i.id)}"><span class="box">${ui('check')}</span>${pic(i)}<span><b>${esc(i.name)}</b><span class="amount">${esc(amountOf(i))}</span></span></button><button class="icon" data-do="item" data-arg="${esc(i.id)}" aria-label="${esc(i.name)} bearbeiten">${ui('dots')}</button></div>`).join('');
const shopTitle = (cat, note = '') => `<h3>${catIcon(cat)}${esc(L.catInfo(S, cat).name)}${note ? ` <span class="soft small">${note}</span>` : ''}</h3>`;
const shopBar = name => {
  const total = S.items.length; const done = S.items.filter(i => i.done).length;
  return `<header class="bar"><button class="icon" data-do="leave" aria-label="Zurück zur Liste">${ui('back')}</button><div class="grow"><h1>${esc(name)}</h1><p>${done} von ${total} im Wagen</p></div><button class="icon" data-do="more" aria-label="Etwas vergessen? Hinzufügen">${ui('plus')}</button><button class="end" data-do="finish">Beenden</button></header>
    <div class="progress"><i style="width:${total ? 100 * done / total : 0}%"></i></div>`;
};
const shopEnd = finished => `<div class="finish${finished ? '' : ' calm'}"><button class="btn wide${finished ? '' : ' line'}" data-do="finish">Einkauf beenden</button></div>`;
// Ohne Markt: alle Abteilungen auf einmal, Abgehaktes bleibt in seiner Abteilung stehen
function renderFree() {
  const scroll = window.scrollY;
  app.className = 'shopping';
  app.innerHTML = `
    <div class="dock">${shopBar('Ohne Markt')}</div>
    <ul class="walk free grow">${byDept(S.items).map(g => `<li${g.items.every(i => i.done) ? ' class="past"' : ''}>${shopTitle(g.cat)}${shopRows(g.items)}</li>`).join('')}</ul>
    ${shopEnd(S.items.every(i => i.done))}`;
  dockSize.observe($('.dock'));
  window.scrollTo(0, scroll);
}
function renderShopping() {
  const m = market(); const p = currentPlan(m); if (!p) return renderFree();
  const done = S.items.filter(i => i.done).sort((a, b) => a.done - b.done);
  const now = p.stops[0]?.seg.id;
  // Abgehaktes bleibt an seinem Platz: im laufenden Halt neben dem Offenen, danach als erledigter Halt darüber.
  // So lässt es sich jederzeit zurückholen, und unter dem Finger springt nichts.
  const here = done.filter(i => now && i.at?.seg === now && i.at.store === m.id);
  const past = [];
  for (const i of done.filter(x => !here.includes(x))) {
    const seg = i.at?.store === m.id ? i.at.seg : ''; const last = past[past.length - 1];
    if (last && last.seg === seg) last.items.push(i); else past.push({ seg, items: [i] });
  }
  const missing = p.missing.map(x => byId(x.id)); const first = past.length + 1; const finished = !p.stops.length && !missing.length;
  const next = p.stops[0]; const scroll = window.scrollY; const big = S.opts.bigMap;
  shown.first = first;
  app.className = 'shopping';
  app.innerHTML = `
    <div class="dock">${shopBar(m.name)}
    <div class="guide${isChain(m) ? ' nomap' : big ? ' big' : ''}">${isChain(m) ? '' : `<button class="mini" data-do="route" aria-label="Plan mit allen Regalnamen öffnen">${mapSvg(S, m, { plan: p, here: p.here, mini: big ? 'names' : true, first, active: new Set(p.stops.map(s => s.seg.id)) })}</button>`}
      <div class="hint"><span class="soft small top">${next || missing.length ? 'Als Nächstes' : 'Alles im Wagen'}</span>${next ? `<strong>${catIcon(next.seg.cat)}<span>${esc(L.catInfo(S, next.seg.cat).name)}</span></strong><span class="what">${next.items.map(i => esc(byId(i.id).name)).join(', ')}</span>` : `<strong><span>${missing.length ? 'Platz unbekannt' : 'Zur Kasse'}</span></strong>`}${p.stops[1] ? `<span class="soft small then">Danach ${esc(L.catInfo(S, p.stops[1].seg.cat).name)}</span>` : next ? '<span class="soft small then">Danach zur Kasse</span>' : ''}</div>
      ${isChain(m) ? '' : `<button class="icon sizer" data-do="map-size" aria-label="${big ? 'Plan verkleinern' : 'Plan vergrößern'}">${ui(big ? 'shrink' : 'grow')}</button>`}</div></div>
    <ol class="walk grow">
      ${past.map(g => `<li class="past"><span class="num">${ui('check')}</span>${g.seg ? shopTitle(g.seg.slice(g.seg.indexOf('/') + 1)) : '<h3>Ohne festen Platz</h3>'}${shopRows(g.items)}</li>`).join('')}
      ${p.stops.map((s, n) => `<li class="${n ? '' : 'next'}"><span class="num">${first + n}</span>${shopTitle(s.seg.cat, turnOf(m, s.seg))}${shopRows([...s.items.map(i => byId(i.id)), ...(n ? [] : here)])}</li>`).join('')}
      ${missing.length ? `<li class="${next ? '' : 'next'}"><span class="num">?</span><h3>Platz unbekannt</h3><p class="soft small">Tippe auf die drei Punkte und zeige einmal, wo es steht.</p>${shopRows(missing)}</li>` : ''}
      <li class="${finished ? 'next' : ''}"><span class="num end">${ui('go')}</span><h3>Kasse</h3></li></ol>
    ${shopEnd(finished)}`;
  dockSize.observe($('.dock'));
  window.scrollTo(0, scroll);
}
// Was angesprungen wird, hält zwischen dem feststehenden Plan und dem Knopf unten. Außerhalb des Einkaufs gilt wieder der Abstand aus app.css.
const dockSize = new ResizeObserver(() => {
  const space = el => `${Math.ceil(el.getBoundingClientRect().height) + 8}px`; const dock = $('.dock');
  document.documentElement.style.scrollPadding = dock ? `${space(dock)} 0 ${space($('.finish'))}` : '';
});
// Rückt den nächsten Halt ins Bild, der zuletzt erledigte bleibt darüber sichtbar
let follow;
function followNext(wait) {
  clearTimeout(follow);
  follow = setTimeout(() => {
    const li = shopping && app.querySelector('.walk .next'); if (!li) return;
    const before = li.previousElementSibling; const tall = el => el.getBoundingClientRect().height; const dock = tall($('.dock'));   // offsetHeight kennt die eingestellte Größe nicht
    const peek = before ? Math.min(tall(before), 130, (window.innerHeight - dock) * 0.3) : 0;
    const top = li.getBoundingClientRect().top + window.scrollY - dock - peek - 14;
    const calm = !wait || matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (!wait || top > window.scrollY) window.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
  }, wait);
}
for (const type of ['pointerdown', 'wheel']) document.addEventListener(type, () => clearTimeout(follow), { passive: true });

// ---------- Markt einrichten ----------
const sel = () => editor.store.shelves.find(s => s.id === editor.sel);
function renderEditor() {
  if (isChain(editor.store)) return renderChain();
  const m = editor.store;
  app.className = 'edit';
  app.innerHTML = `
    <header class="bar"><button class="icon" data-do="leave" aria-label="Fertig">${ui('back')}</button><div class="grow"><h1>${esc(m.name)}</h1><p>Speichert automatisch</p></div><button class="icon" data-do="undo" id="undo" aria-label="Rückgängig">${ui('undo')}</button><button class="icon" data-do="redo" id="redo" aria-label="Wiederholen">${ui('redo')}</button><button class="icon" data-do="market-options" aria-label="Name, Spiegeln und mehr">${ui('gear')}</button></header>
    <div class="sizes" id="sizes"></div>
    <div class="editbox${editor.zoom ? ' zoomed' : ''}"><svg class="map" id="plan" role="img" aria-label="Marktplan zum Bearbeiten"></svg></div>
    <div class="panel" id="panel"></div>`;
  drawEditor();
  const svg = $('#plan');
  svg.addEventListener('pointerdown', editorDown);
  svg.addEventListener('pointermove', editorMove);
  svg.addEventListener('pointerup', editorUp);
  svg.addEventListener('contextmenu', e => e.preventDefault());
  svg.addEventListener('pointercancel', () => { endPress(); if (drag) { Object.assign(editor.store, JSON.parse(drag.before)); drag = null; drawEditor(); } });
}
function drawEditor(draft) {
  if (isChain(editor.store)) return drawChain();
  const m = editor.store;
  const bad = new Set(unreachable(m).map(s => s.id));
  $('#plan').setAttribute('viewBox', `0 0 ${m.w * 10} ${m.h * 10}`);
  $('#plan').innerHTML = mapInner(S, m, { grid: true, selected: editor.sel, draft, bad, tilting: drag?.kind === 'turn', zoom: editor.zoom });
  for (const k of ['undo', 'redo']) { $(`#${k}`).disabled = !editor[k].length; $(`#${k}`).style.opacity = editor[k].length ? 1 : 0.35; }
  if (drag) return;
  const stepper = (k, t) => `<div><span class="small">${t}</span><div class="stepper"><button class="icon" data-do="resize" data-hold data-arg="${k}-" aria-label="${t} verkleinern">${ui('minus')}</button><b>${m[k]}</b><button class="icon" data-do="resize" data-hold data-arg="${k}+" aria-label="${t} vergrößern">${ui('plus')}</button></div></div>`;
  $('#sizes').innerHTML = `${stepper('w', 'Breite')}${stepper('h', 'Länge')}${isRough(m) ? '' : `<div><span class="small">Lupe</span><button class="icon lens" data-do="zoom" aria-pressed="${!!editor.zoom}" aria-label="Kacheln größer anzeigen">${ui('lens')}</button></div>`}`;
  const s = sel();
  const have = new Set(m.shelves.flatMap(r => r.cats));
  const open = [...CATS, ...S.custom].filter(c => !have.has(c.id));
  const blocks = isRough(m) ? BLOCKS.filter(b => !b[1].some(c => have.has(c))) : [];
  const own = s ? S.custom.filter(c => s.cats.includes(c.id)) : [];
  const chip = (c, act, icon) => `<button class="chip" data-do="${act}" data-arg="${esc(c.id)}">${catIcon(c.id)}${esc(c.name)}${ui(icon)}</button>`;
  const warn = bad.size ? '<p class="notice">Gestrichelt umrandete Fächer sind zugebaut. Lass davor mindestens ein Feld frei.</p>' : '';
  $('#panel').innerHTML = s ? `
    <h2>Was steht in diesem Regal?</h2>
    ${warn}<div class="catlist">${s.cats.map(id => chip(L.catInfo(S, id), 'shelf-remove-cat', 'x')).join('')}<button class="btn small" data-do="shelf-cats">${ui('plus')}Abteilung</button></div>
    ${s.cats.length ? `<div class="options">${s.cats.map((all => id => articleRow(m, s, id, all))(allArticles(S, m))).join('')}</div>` : ''}
    ${own.length ? `<div class="catlist">${own.map(c => `<button class="chip from" data-do="cat-edit" data-arg="${esc(c.id)}">${ui('edit')}${esc(c.name)} bearbeiten</button>`).join('')}</div>` : ''}
    ${s.cats.length > 1 ? `<p class="soft small">Die Abteilungen teilen sich das Regal von ${s.w >= s.h ? 'links nach rechts' : 'oben nach unten'}. <button data-do="shelf-reverse" style="text-decoration:underline;min-height:32px;font-weight:600">Reihenfolge umdrehen</button></p>` : ''}
    <div class="tools"><button data-do="shelf-turn">${ui('turn')}Drehen</button><button data-do="shelf-copy">${ui('copy')}Kopieren</button><button data-do="shelf-delete">${ui('trash')}Löschen</button><button data-do="shelf-done">${ui('check')}Fertig</button></div>
    ${isRough(m) ? '' : `<div class="row lean"><span class="grow"><b>Schräg stellen</b><br><span class="soft small">Oder im Plan am Griff mit dem runden Pfeil drehen. Der Griff gegenüber ändert die Größe.</span></span><div class="stepper"><button class="icon" data-do="shelf-lean" data-arg="-15" aria-label="Nach links neigen"${(s.a || 0) <= -45 ? ' disabled' : ''}>${ui('minus')}</button><b>${s.a || 0}°</b><button class="icon" data-do="shelf-lean" data-arg="15" aria-label="Nach rechts neigen"${(s.a || 0) >= 45 ? ' disabled' : ''}>${ui('plus')}</button></div></div>`}`
    : `<h2>Passt der Aufbau?</h2>
    <p>${editor.zoom ? 'Mit der Lupe verschiebst du auf freier Fläche den Ausschnitt. Neue Regale ziehst du ohne Lupe auf.' : 'Ziehe auf einer freien Fläche ein neues Regal auf.'} Tippe ein Regal an, um es zu verschieben oder zu füllen. Halte es gedrückt, um es zu kopieren, zu löschen oder zu bearbeiten. Eingang und Kasse kannst du auch ziehen.</p>${warn}
    ${blocks.length ? `<div><h3>Fertige Regale</h3><p class="soft small" style="margin:2px 0 10px">Setzt mehrere Abteilungen auf einmal in den Plan.</p><div class="catlist">${blocks.map(([name, cats]) => `<button class="chip" data-do="place-block" data-arg="${name}">${catIcon(cats[0])}${name}${ui('plus')}</button>`).join('')}</div></div>` : ''}
    ${open.length ? `<div><h3>Noch nicht eingezeichnet</h3><p class="soft small" style="margin:2px 0 10px">Tippe auf eine Abteilung, dann bekommt sie ein neues Regal.</p><div class="catlist">${open.map(c => chip(c, 'place-cat', 'plus')).join('')}</div></div>` : '<p class="soft">Alle Abteilungen haben einen Platz.</p>'}
    <button class="btn wide" data-do="leave">Fertig</button>`;
}
const segOf = (s, cat) => `${s.id}/${cat}`;
/** Zeile im Regal: öffnet die Auswahl der Artikel und sagt, was jetzt schon gilt */
function articleRow(m, s, cat, all) {
  const c = L.catInfo(S, cat); const own = S.custom.includes(c); const names = all.filter(x => chosenAt(S, m, segOf(s, cat), x)).map(x => x.name);
  const some = names.slice(0, 4).join(', ') + (names.length > 4 ? ` und ${names.length - 4} mehr` : '');
  const text = own || picky(m, segOf(s, cat)) ? some || 'Noch keine ausgewählt' : `Alles aus ${c.name}${some ? `, dazu ${some}` : ''}`;
  return `<button class="option" data-do="shelf-items" data-arg="${esc(cat)}"><span class="tile">${catIcon(cat)}</span><span><b style="font-weight:600">${esc(s.cats.length > 1 ? `Artikel bei ${c.name}` : 'Artikel in diesem Regal')}</b><br><span class="soft small">${esc(text)}</span></span><span class="state">${ui('edit')}</span></button>`;
}
function remember(before = JSON.stringify(editor.store)) { editor.undo.push(before); if (editor.undo.length > 60) editor.undo.shift(); editor.redo = []; }
function travel(from, to) {
  const m = editor.store; if (!from.length) return;
  to.push(JSON.stringify(m));
  const state = JSON.parse(from.pop()); const same = m.kind === state.kind;
  for (const k of Object.keys(m)) delete m[k];
  Object.assign(m, state);
  if (!sel()) editor.sel = null;
  delete order[m.id]; save(); if (!same) return renderEditor();
  $('.bar h1').textContent = m.name; drawEditor();
}
function commit() { L.dropStalePlaces(editor.store); editor.store.sample = false; delete order[editor.store.id]; save(); }

// ---------- Reihenfolge ----------
function renderChain() {
  app.className = 'edit';
  app.innerHTML = `
    <header class="bar"><button class="icon" data-do="leave" aria-label="Fertig">${ui('back')}</button><div class="grow"><h1>${esc(editor.store.name)}</h1><p>Speichert automatisch</p></div><button class="icon" data-do="undo" id="undo" aria-label="Rückgängig">${ui('undo')}</button><button class="icon" data-do="redo" id="redo" aria-label="Wiederholen">${ui('redo')}</button><button class="icon" data-do="market-options" aria-label="Name und mehr">${ui('gear')}</button></header>
    <div class="panel" id="chain"></div>`;
  $('#chain').addEventListener('pointerdown', grabLink);
  drawChain();
}
function drawChain() {
  const m = editor.store; const all = allArticles(S, m); const n = m.shelves.length;
  for (const k of ['undo', 'redo']) { $(`#${k}`).disabled = !editor[k].length; $(`#${k}`).style.opacity = editor[k].length ? 1 : 0.35; }
  $('#chain').innerHTML = `
    <p class="soft">${n ? 'So läufst du durch den Markt. Am Griff rechts ziehst du eine Abteilung an die richtige Stelle. Tippe sie an, um Lebensmittel zuzuordnen oder sie zu entfernen.' : 'Tippe die Abteilungen in der Reihenfolge an, in der du an ihnen vorbeikommst.'}</p>
    <ol class="links"><li class="gate">Eingang</li>${m.shelves.map((s, i) => linkRow(m, s, i, all)).join('')}<li class="gate">Kasse</li></ol>
    <button class="btn wide${n ? ' line' : ''}" data-do="link-add">${ui('plus')}${n ? 'Abteilung hinzufügen' : 'Abteilungen antippen'}</button>
    ${n ? '<button class="btn wide" data-do="leave">Fertig</button>' : ''}`;
}
function linkRow(m, s, i, all) {
  const [seg] = segments(s); const c = L.catInfo(S, seg.cat); const turn = turnOf(m, seg); const names = all.filter(x => chosenAt(S, m, seg.id, x)).map(x => x.name);
  const some = names.slice(0, 3).join(', ') + (names.length > 3 ? ` und ${names.length - 3} mehr` : '');
  // Nur bei doppelten Abteilungen nötig: wo landet, was niemand zugeordnet hat?
  const note = turn && !picky(m, seg.id) ? `Hier landet alles ohne feste Stelle${some ? `, dazu ${some}` : ''}` : some || (turn ? 'Noch nichts ausgewählt' : '');
  return `<li data-link="${esc(s.id)}"><span class="num">${i + 1}</span><button class="link" data-do="link-open" data-arg="${esc(s.id)}">${catIcon(c.id)}<span><b>${esc(c.name)}</b>${turn ? ` <span class="soft small">${turn}</span>` : ''}${note ? `<span class="note">${esc(note)}</span>` : ''}</span></button><span class="grab" data-grab aria-hidden="true">${ui('grab')}</span></li>`;
}
/** Verschiebt ein Glied an eine andere Stelle. Liefert false, wenn sich nichts ändert. */
function moveLink(id, to) {
  const list = editor.store.shelves; const from = list.findIndex(s => s.id === id);
  if (from < 0 || to < 0 || to >= list.length || to === from) return false;
  remember(); list.splice(to, 0, ...list.splice(from, 1)); commit(); return true;
}
// Beim Ziehen folgt das Glied dem Finger, die anderen rücken um es herum. Am Rand rollt die Seite mit.
function grabLink(e) {
  const row = e.target.closest('[data-grab]')?.closest('[data-link]'); if (!row || !e.isPrimary || (e.button ?? 0) !== 0) return;
  e.preventDefault(); const list = row.parentElement; const k = S.opts.size / 100; const hold = e.clientY - row.getBoundingClientRect().top; let y = e.clientY; let shift = 0; let frame = 0;
  const others = dir => { const x = row[dir]; return x?.dataset.link ? x : null; };
  const put = () => {
    // Nie über die Kette hinaus, sonst würde die Seite beim Rollen immer länger
    const place = () => { const r = row.getBoundingClientRect(); const box = list.getBoundingClientRect(); shift += (Math.min(box.bottom - r.height, Math.max(box.top, y - hold)) - r.top) / k; row.style.transform = `translateY(${shift}px)`; };
    const past = (x, down) => { const r = x.getBoundingClientRect(); const mid = r.top + r.height / 2; const mine = row.getBoundingClientRect(); return down ? mine.bottom > mid && mine.top + mine.height / 2 > r.top : mine.top < mid && mine.top + mine.height / 2 < r.bottom; };
    place();
    for (let x = others('nextElementSibling'); x && past(x, true); x = others('nextElementSibling')) { list.insertBefore(x, row); place(); }
    for (let x = others('previousElementSibling'); x && past(x, false); x = others('previousElementSibling')) { list.insertBefore(x, row.nextElementSibling); place(); }
  };
  const roll = () => {
    const top = $('.bar').getBoundingClientRect().bottom + 50; const low = window.innerHeight - 70; const by = y < top ? (y - top) / 5 : y > low ? (y - low) / 5 : 0;
    if (by) { window.scrollBy({ top: Math.max(-14, Math.min(14, by)), behavior: 'instant' }); put(); }
    frame = requestAnimationFrame(roll);
  };
  const move = ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; put(); } };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    cancelAnimationFrame(frame); for (const [t, f] of on) row.removeEventListener(t, f);
    const to = [...list.querySelectorAll('[data-link]')].indexOf(row);
    if (ev.type === 'pointerup') moveLink(row.dataset.link, to);
    if (editor) drawChain();
  };
  const on = [['pointermove', move], ['pointerup', end], ['pointercancel', end]];
  row.setPointerCapture(e.pointerId); row.classList.add('held'); for (const [t, f] of on) row.addEventListener(t, f);
  frame = requestAnimationFrame(roll);
}

let drag = null;
let press = null;        // Gedrückt halten auf einem Regal öffnet das Menü, Ziehen verschiebt es
const endPress = () => { clearTimeout(press); press = null; };
function openShelfMenu(cat) {
  press = null; if (!drag || drag.moved) return;
  drag = null; letGo = true; drawEditor(); openSheet('shelfMenu', cat);
}
// Das Menü geht unter dem Finger auf. Das Loslassen darf darin nichts antippen.
let letGo = false;
window.addEventListener('pointerdown', () => { letGo = false; }, true);
window.addEventListener('click', e => { if (letGo) { letGo = false; e.stopPropagation(); e.preventDefault(); } }, true);
// Verschiebungen bis drei Felder, die nächsten zuerst: Beim Drehen darf ein Regal etwas ausweichen
const NEAR = Array.from({ length: 49 }, (_, i) => [i % 7 - 3, Math.floor(i / 7) - 3]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
function cellAt(e) {
  const r = $('#plan').getBoundingClientRect(); const m = editor.store;
  return { x: (e.clientX - r.left) / r.width * m.w, y: (e.clientY - r.top) / r.height * m.h };
}
function editorDown(e) {
  if (drag || (e.button ?? 0) !== 0) return;
  const p = cellAt(e); const m = editor.store;
  const door = e.target.closest('[data-door]'); const grip = e.target.closest('[data-grip]'); const shelf = e.target.closest('[data-shelf]');
  const base = { p, before: JSON.stringify(m), moved: false, id: e.pointerId, at: [e.clientX, e.clientY] };
  if (grip) drag = { ...base, kind: grip.dataset.grip, from: { ...sel() } };
  else if (door) drag = { ...base, kind: door.dataset.door, from: { ...m[door.dataset.door] } };
  else if (shelf) { editor.sel = shelf.dataset.shelf; drag = { ...base, kind: 'move', from: { ...sel() } }; }
  else if (editor.zoom) { const b = $('.editbox'); drag = { ...base, kind: 'pan', x: e.clientX, y: e.clientY, left: b.scrollLeft, top: b.scrollTop }; }
  else drag = { ...base, kind: 'draw' };
  $('#plan').setPointerCapture(e.pointerId);
  if (drag.kind !== 'move') return;
  const { seg } = e.target.closest('[data-seg]')?.dataset || {}; endPress(); press = setTimeout(openShelfMenu, S.opts.hold, seg ? seg.slice(editor.sel.length + 1) : '');
  drawEditor();
}
function editorMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (press && Math.hypot(e.clientX - drag.at[0], e.clientY - drag.at[1]) > 8) endPress();   // Finger zittern etwas
  if (press) return;
  if (drag.kind === 'pan') { const b = $('.editbox'); const k = S.opts.size / 100; b.scrollLeft = drag.left + (drag.x - e.clientX) / k; b.scrollTop = drag.top + (drag.y - e.clientY) / k; if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) drag.panned = true; return; }
  const p = cellAt(e); const m = editor.store;
  const dx = Math.round(p.x - drag.p.x); const dy = Math.round(p.y - drag.p.y);
  if (drag.kind === 'draw') {
    if (!drag.moved && Math.hypot(p.x - drag.p.x, p.y - drag.p.y) < 0.6) return;
    drag.moved = true;
    const in_ = (v, max) => Math.min(max - 1, Math.max(0, Math.floor(v)));
    const [x0, x1] = [in_(drag.p.x, m.w), in_(p.x, m.w)].sort((a, b) => a - b); const [y0, y1] = [in_(drag.p.y, m.h), in_(p.y, m.h)].sort((a, b) => a - b);
    drag.draft = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; drag.draft.ok = L.fits(m, drag.draft);
    return drawEditor(drag.draft);
  }
  if (drag.kind === 'entry' || drag.kind === 'exit') {
    const to = { x: Math.min(m.w - 1, Math.max(0, drag.from.x + dx)), y: Math.min(m.h - 1, Math.max(0, drag.from.y + dy)) };
    if (L.freeCell(m, to)) { m[drag.kind] = to; drag.moved = true; drawEditor(); }
    return;
  }
  const s = sel(); const f = drag.from;
  if (drag.kind === 'turn') {
    const [cx, cy] = [f.x + f.w / 2, f.y + f.h / 2]; const at = q => Math.atan2(q.y - cy, q.x - cx) * 180 / Math.PI; const t = turned(f, at(p) - at(drag.p));
    const spot = NEAR.map(([i, j]) => ({ ...t, x: t.x + i, y: t.y + j })).find(q => L.fits(m, q)); if (!spot || JSON.stringify(spot) === JSON.stringify(s)) return;
    delete s.a; Object.assign(s, spot); drag.moved = true; return drawEditor();
  }
  if (s.a && drag.kind === 'size') {
    // Gezogen wird in Richtung des schrägen Regals, nicht des Bildschirms
    const [u0, v0] = toLocal(f, drag.p.x, drag.p.y); const [u, v] = toLocal(f, p.x, p.y); const t = stretched(f, Math.max(1, f.w + Math.round(u - u0)), Math.max(1, f.h + Math.round(v - v0)));
    if ((t.w !== s.w || t.h !== s.h) && L.fits(m, t)) { Object.assign(s, t); drag.moved = true; drawEditor(); }
    return;
  }
  const to = drag.kind === 'size'
    ? { ...s, w: Math.max(1, Math.min(m.w - f.x, f.w + dx)), h: Math.max(1, Math.min(m.h - f.y, f.h + dy)) }
    : s.a ? { ...s, x: f.x + dx, y: f.y + dy } : { ...s, x: Math.max(0, Math.min(m.w - f.w, f.x + dx)), y: Math.max(0, Math.min(m.h - f.h, f.y + dy)) };
  // Passt das Ziel nicht, rückt das Regal Feld für Feld so weit heran, wie es geht
  const next = L.fits(m, to) ? to : { ...s };
  if (next !== to) {
    for (let again = true; again;) {
      again = false;
      for (const k of ['x', 'y', 'w', 'h']) {
        const t = { ...next, [k]: next[k] + Math.sign(to[k] - next[k]) };
        if (t[k] !== next[k] && L.fits(m, t)) { next[k] = t[k]; again = true; }
      }
    }
  }
  if (['x', 'y', 'w', 'h'].some(k => next[k] !== s[k])) { Object.assign(s, next); drag.moved = true; drawEditor(); }
}
function editorUp(e) {
  endPress();
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (d.kind === 'draw') {
    if (d.draft?.ok) { remember(d.before); addShelf(d.draft); return; }
    if (d.draft) toast('Dort ist kein Platz für ein Regal.');
    else editor.sel = null;
  } else if (d.kind === 'pan') { if (!d.panned) editor.sel = null; }
  else if (d.moved && JSON.stringify(editor.store) !== d.before) { remember(d.before); commit(); }
  drawEditor();
}
function addShelf({ x, y, w, h, a }, cats = []) {
  const s = { id: L.uid('s'), x, y, w, h, cats, ...(a ? { a } : {}) };
  editor.store.shelves.push(s); editor.sel = s.id; commit(); drawEditor();
  if (editor.zoom) showSelected();
  if (!cats.length) openSheet('cats');
}
function showSelected() {
  const b = $('.editbox'); const s = sel(); const k = $('#plan').clientWidth / editor.store.w;
  b.scrollTo((s.x + s.w / 2) * k - b.clientWidth / 2, (s.y + s.h / 2) * k - b.clientHeight / 2);
}
function spot(m, w, h, near, a = 0) {
  let best = null; const lean = a ? { a } : {};
  for (let y = 0; y <= m.h - h; y++) for (let x = 0; x <= m.w - w; x++) {
    if (!L.fits(m, { id: '', x, y, w, h, ...lean })) continue;
    // Ein Feld Abstand zu anderen Regalen, damit das neue Regal erreichbar ist
    const d = Math.abs(x - near.x) + Math.abs(y - near.y) + (L.fits({ ...m, w: m.w + 2, h: m.h + 2, shelves: m.shelves.map(s => ({ ...s, x: s.x + 1, y: s.y + 1 })), entry: { x: -9, y: 0 }, exit: { x: -9, y: 0 } }, { id: '', x, y, w: w + 2, h: h + 2, ...lean }) ? 0 : 100);
    if (!best || d < best.d) best = { x, y, w, h, d, ...lean };
  }
  return best;
}

// ---------- Fenster ----------
function openSheet(name, data = null) {
  if (undoFn) clearToast();   // „Rückgängig“ könnte sonst entfernen, was das Fenster gerade zeigt
  sheetName = name; sheetData = data;
  drawSheet();
  if (!sheet.open) sheet.showModal();
  placeToast();
}
function closeSheet() {
  if (sheetName === 'pasteCat') return backToPaste();
  if (sheetName === 'ingCat') return backToRecipe(sheetData);
  if (sheetName === 'catEdit' && sheetData.from) return openSheet(...sheetData.from);
  const { after } = (sheetName === 'picture' && sheetData) || {};   // auch ohne Auswahl geht es danach weiter
  if (sheet.open) sheet.close();
  after?.();
}
function backToPaste() { const { text, top } = sheetData; openSheet('paste', text); sheet.querySelector('.sheet-body').scrollTop = top; }
function backToRecipe({ recipe, top }) { openSheet('recipe', recipe); sheet.querySelector('.sheet-body').scrollTop = top; }
sheet.addEventListener('cancel', e => { if (['pasteCat', 'ingCat', 'picture', 'catEdit'].includes(sheetName)) { e.preventDefault(); closeSheet(); } });
sheet.addEventListener('close', () => { if (sheet.open) return; document.body.append(toastBox); sheetName = drawn = ''; sheet.innerHTML = ''; if (editor && !drag) drawEditor(); });   // Plan lag unter dem Fenster, frisch zeichnen
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });

let drawn = '';          // zuletzt gezeigtes Fenster, nur dort bleibt die Leseposition
function drawSheet() {
  const [title, body, foot = ''] = SHEETS[sheetName]();
  const top = drawn === sheetName ? sheet.querySelector('.sheet-body').scrollTop : 0; drawn = sheetName;
  document.body.append(toastBox);
  sheet.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2><button class="icon" data-do="close" aria-label="Schließen">${ui('x')}</button></div><div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`;
  sheet.querySelector('.sheet-body').scrollTop = top;
  if (sheetName === 'paste') refreshPaste();
  if (sheetName === 'recipeEdit') showPhoto(); else if (['finish', 'trip'].includes(sheetName)) showBill(); else sharpen(sheet);
  if (sheetName === 'picture') showChosen();
  if (sheetName === 'catEdit') showLook();
  if (sheetName === 'settings') showHold();
  if (sheetName === 'shelfItems') refreshArticles();
  if (sheetName === 'recipeFilter') filterIngs();
  if (sheet.open) placeToast();
}

const hintsFor = i => { const { hints } = i.cat ? { hints: [] } : check(i.name, S); return hints.length ? `<div><h3 style="margin-bottom:8px">Meintest du?</h3><div class="catlist">${hints.map(h => `<button class="chip" data-do="rename-to" data-arg="${esc(h)}">${esc(h)}</button>`).join('')}</div></div>` : ''; };
const AREAS = [
  ['Frisch und gekühlt', ['obst', 'gemuese', 'brot', 'milch', 'kaese', 'eier', 'fleisch', 'wurst', 'fisch', 'kuehl', 'tk']],
  ['Vorrat und Süßes', ['pasta', 'konserven', 'saucen', 'gewuerze', 'backen', 'muesli', 'suess', 'snacks']],
  ['Getränke', ['wasser', 'saft', 'alkohol', 'kaffee']],
  ['Haushalt und mehr', ['haushalt', 'drogerie', 'baby', 'tier', 'aktion']],
];
/** Auswahl der Abteilung: gleiche Symbole und Farben wie auf dem Plan. Das Feld oben filtert und legt Neues an. */
const catOptions = (isOn, act, note = () => '') => {
  const tile = c => `<button class="cat g-${c.group}" data-do="${act}" data-arg="${esc(c.id)}" data-name="${esc(keyOf(c.name))}" aria-pressed="${isOn(c.id)}"><span class="pic">${catIcon(c.id)}${isOn(c.id) ? `<i>${ui('check')}</i>` : ''}</span>${esc(c.name)}${note(c.id)}</button>`;
  const mine = c => `<div class="own">${tile(c)}<button class="change" data-do="cat-edit" data-arg="${esc(c.id)}" aria-label="${esc(c.name)} bearbeiten">${ui('edit')}Bearbeiten</button></div>`;
  return `<form data-form="custom" class="row"><input id="custom-name" maxlength="40" placeholder="Suchen oder neu anlegen" aria-label="Abteilung suchen oder neu anlegen" autocomplete="off"><button class="btn small" id="custom-add" disabled>Anlegen</button></form>
  ${[...AREAS.map(([t, ids]) => [t, ids.map(id => L.catInfo(S, id))]), ['Eigene', S.custom]].filter(([, l]) => l.length).map(([t, l]) => `<section class="area"><h3>${t}</h3><div class="cats">${l.map(t === 'Eigene' ? mine : tile).join('')}</div></section>`).join('')}`;
};
const storeBy = id => S.stores.find(m => m.id === id);
// Jeder Markt hat für denselben Artikel sein eigenes Regal, der gewählte steht oben
function placeRows(i) {
  const list = [...S.stores].sort((a, b) => (b.id === S.storeId) - (a.id === S.storeId)); if (!list.length) return '';
  const row = m => {
    const own = placeOf(m, i.key); const p = plan(m, [forRoute(S, i)]).stops[0]; const shelf = p && (isChain(m) ? `Stelle ${p.cell + 1}, ${L.catInfo(S, p.seg.cat).name}` : `Regal ${L.catInfo(S, p.seg.cat).name}`);
    return `<button class="option" data-do="item-place" data-arg="${esc(m.id)}"><span class="tile">${ui('pin')}</span><span><b style="font-weight:600">${esc(m.name)}</b><br><span class="soft small">${esc(!p ? 'Noch unbekannt, jetzt zeigen' : own ? `${shelf}, von dir festgelegt` : shelf)}</span></span><span class="state">${ui('edit')}</span></button>`;
  };
  return `<div><h3>Platz im Markt</h3><p class="soft small" style="margin:2px 0 8px">Die App nimmt den Platz der Abteilung. Steht es woanders, änderst du es hier, für jeden Markt einzeln.</p><div class="options">${list.map(row).join('')}</div></div>`;
}
const picButton = (act, x) => `<button type="button" class="pic-edit" data-do="${act}" aria-label="Bild ändern">${pic(x)}<i>${ui('edit')}</i></button>`;
function filterPics() {
  const q = words($('#pic-find').value).join(' '); let any = false;
  for (const b of sheet.querySelectorAll('.face')) { b.hidden = !b.dataset.find.includes(q); any ||= !b.hidden; }
  for (const a of sheet.querySelectorAll('.area')) a.hidden = !a.querySelector('.face:not([hidden])');
  $('#pic-none').hidden = any;
}
function showChosen() {
  for (const b of sheet.querySelectorAll('[data-do=pic-choose]')) b.setAttribute('aria-pressed', b.dataset.arg === sheetData.chosen);
  $('#pic-ok').innerHTML = `<span class="pic-of">${picture(sheetData.chosen, sheetData.cat)}</span>${sheetData.chosen ? 'Dieses Bild nehmen' : 'Ohne eigenes Bild weiter'}`;
}
// Haltedauer im Marktplan: Knöpfe gehen in Viertelsekunden, eintippen lässt sich jede Zeit dazwischen
const readSecs = text => (/^\s*(\d+([.,]\d*)?|[.,]\d+)\s*s?\s*$/.test(text) ? Math.round(parseFloat(text.trim().replace(',', '.')) * 1000) : null);
function setHold(ms) { const [min, max] = L.HOLD; S.opts.hold = Math.min(max, Math.max(min, ms)); save(); }
function showHold() {
  const [min, max] = L.HOLD; const { hold: ms } = S.opts;
  $('#hold-secs').value = formatAmount({ n: ms / 1000, u: '' }); $('[aria-label="Kürzer halten"]').disabled = ms <= min; $('[aria-label="Länger halten"]').disabled = ms >= max;
}
function showLook() {
  const { id, group, icon } = sheetData;
  for (const b of sheet.querySelectorAll('[data-do=cat-color]')) b.setAttribute('aria-pressed', b.dataset.arg === group);
  for (const b of sheet.querySelectorAll('[data-do=cat-pic]')) b.setAttribute('aria-pressed', b.dataset.arg === icon);
  $('#cat-look').className = `cat g-${group}`; $('#cat-look .pic').innerHTML = drawCat(id, icon);
}
// Kennt die App kein Bild, fragt sie nach der Abteilung gleich danach. after: was nach der Auswahl geschieht
function askPicture(x, after) { if (picId(x)) { closeSheet(); after(); } else openSheet('picture', { key: x.key, name: x.name, cat: x.cat, after }); }
function filterCats() {
  const q = keyOf($('#custom-name').value); const found = catsWith($('#custom-name').value, S.learned); let same = false;
  for (const b of sheet.querySelectorAll('.cat')) {
    // Auch ein Artikel führt zur Abteilung: „Mehl“ zeigt Backzutaten, darunter steht warum
    const named = b.dataset.name.includes(q); const why = !named && found.get(b.dataset.arg);
    b.hidden = !!q && !named && !why; if (b.dataset.name === q) same = true;
    b.querySelector('.why')?.remove(); if (why) b.insertAdjacentHTML('beforeend', `<small class="why">${esc(why)}</small>`);
  }
  for (const a of sheet.querySelectorAll('.area')) a.hidden = ![...a.querySelectorAll('.cat')].some(b => !b.hidden);
  for (const d of sheet.querySelectorAll('.own')) d.hidden = d.querySelector('.cat').hidden;
  $('#custom-add').disabled = !q; $('#custom-add').textContent = same ? 'Auswählen' : 'Anlegen';
}

function refreshArticles() {
  const { cat } = sheetData; const m = editor.store; const seg = segOf(sel(), cat); const { here, more, usual, fresh } = offer(S, m, seg, $('#article-find').value);
  // Steht der Artikel schon fest in einem anderen Regal, zieht er mit dem Antippen um
  const away = x => { const at = placeOf(m, x.key); return at && at !== seg ? `<small>${isChain(m) ? `Stelle ${m.shelves.findIndex(s => segOf(s, s.cats[0]) === at) + 1}` : 'anderes Regal'}</small>` : ''; };
  const chip = on => x => `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-do="article-toggle" data-arg="${esc(x.key)}">${ui(on ? 'check' : 'plus')}${pic(x)}${esc(x.name)}${on ? '' : away(x)}</button>`;
  const part = (title, list, on) => (list.length ? `<div><h3 style="margin-bottom:8px">${title}</h3><div class="catlist">${list.map(chip(on)).join('')}</div></div>` : '');
  const free = picky(m, seg) && !$('#article-find').value.trim() ? more.filter(x => !placeOf(m, x.key)) : [];
  $('#article-out').innerHTML = `${fresh ? `<button class="btn line" data-do="article-new">${ui('plus')}${esc(fresh)} hier eintragen</button>` : ''}${part('Steht hier', here, true)}${part('Dazustellen', more, false)}
    ${usual.length ? `<div><h3>Schon hier</h3><p class="soft small" style="margin:2px 0 10px">Gehört zu ${esc(L.catInfo(S, cat).name)}, du musst nichts tun.</p><div class="catlist">${usual.slice(0, 24).map(x => `<span class="chip from">${pic(x)}${esc(x.name)}</span>`).join('')}</div>${usual.length > 24 ? `<p class="soft small" style="margin-top:10px">und ${usual.length - 24} weitere</p>` : ''}</div>` : ''}
    ${free.length > 1 ? `<button class="btn line" data-do="article-rest">Alle übrigen stehen hier</button>` : ''}${here.length || more.length || usual.length || fresh ? '' : '<p class="soft">Suche oben nach dem, was hier steht.</p>'}`;
}
/** Ändert die Zuordnung am gewählten Regal. Der Plan merkt sich den Schritt zum Zurücknehmen nur, wenn er sich selbst geändert hat. */
function arrange(change) {
  const m = editor.store; const before = JSON.stringify(m); change(m, segOf(sel(), sheetData.cat));
  if (JSON.stringify(m) !== before) remember(before);
  for (const k in order) delete order[k];
  commit(); refreshArticles(); drawEditor();
}

const dayButton = m => `<div><h3 style="margin-bottom:6px">Tag</h3><button class="option" data-do="meal-move"><span class="tile">${ui('week')}</span><span>${esc(dayName(m.day, today()))}</span><span class="state">${ui('edit')}</span></button></div>`;
function filterIngs() {
  sheetData.text = $('#ing-find').value; const q = words(sheetData.text).join(' '); let some = false;
  for (const b of sheet.querySelectorAll('#ing-list .chip')) { b.hidden = !b.dataset.name.includes(q); some ||= !b.hidden; }
  $('#ing-none').hidden = some;
}
function filterMeals() {
  const q = words($('#meal-text').value).join(' '); $('#meal-go').disabled = !$('#meal-text').value.trim();
  for (const b of sheet.querySelectorAll('#meal-list .option')) b.hidden = !b.dataset.name.includes(q);
}
const lookGrid = () => `<div class="grid2">${LOOKS.map(([id, name]) => `<button class="look" data-look="${id}" data-do="look" data-arg="${id}" aria-pressed="${S.opts.theme === id}"><i></i><u></u><span>${name}</span></button>`).join('')}</div>`;

const clipButton = id => `<button type="button" class="btn wide clip" data-do="clip" data-arg="${id}">${ui('paste')}Aus Zwischenablage einfügen</button>`;

// Einmal gewählt, steht die Reihenfolge als eigener Markt oben in der Auswahl und lässt sich dort anpassen
const defaultOptions = () => {
  const list = DEFAULTS.filter(t => !S.stores.some(m => m.name === t.name)); if (!list.length) return '';
  const on = t => market() === PRESET && t === DEFAULTS[0];
  return `<div><h3>Typische Reihenfolge</h3><p class="soft small" style="margin:2px 0 8px">So sind viele Märkte aufgebaut. Du kannst sie später unter „Märkte“ anpassen.</p><div class="options">${list.map(t => `<button class="option" data-do="use-default" data-arg="${t.id}" aria-pressed="${on(t)}"><span class="tile" style="width:44px;height:52px;padding:3px">${mapSvg(S, t)}</span><span>${t.name}<br><span class="soft small">${t.hint}</span></span>${on(t) ? `<span class="state">${ui('check')}</span>` : ''}</button>`).join('')}</div></div>`;
};
const SHEETS = {
  looks: () => ['Aussehen wählen', lookGrid(), '<button class="btn" data-do="close">Fertig</button>'],
  paste: () => [pasteTo === 'inventar' ? 'Ins Inventar einfügen' : 'Liste einfügen',
    `${clipButton('paste-text')}<div><label for="paste-text">Oder hier tippen</label><textarea id="paste-text" placeholder="Zum Beispiel:\nMilch\n2 Paprika\n500 g Hackfleisch">${esc(sheetData || '')}</textarea><p class="soft small" style="margin-top:6px">Zeile für Zeile oder mit Komma getrennt, zum Beispiel aus einer Notiz oder Nachricht.</p></div><div id="paste-out" aria-live="polite"></div>`,
    '<button class="btn" data-do="paste-add" id="paste-add" disabled>Hinzufügen</button>'],

  item: () => {
    const i = byId(sheetData); const c = L.catInfo(S, i.cat); const sums = sumAmounts(i.parts);
    return [i.name, `
      <form data-form="item" id="item-form" class="stack"><div><label for="item-name">Name</label><div class="named">${picButton('item-pic', i)}<input id="item-name" required maxlength="80" value="${esc(i.name)}" autocomplete="off" enterkeyhint="done"></div></div>
      <div><label for="amount0">Menge</label>${(sums.length ? sums : [null]).map((a, k) => `<div class="amounts"><button type="button" class="icon" data-do="amount-step" data-hold data-arg="${k}-" aria-label="Weniger">${ui('minus')}</button><input id="amount${k}" class="amt" value="${esc(a ? formatAmount(a) : '')}" placeholder="1" autocomplete="off" enterkeyhint="done"><button type="button" class="icon" data-do="amount-step" data-hold data-arg="${k}+" aria-label="Mehr">${ui('plus')}</button></div>`).join('')}</div></form>
      <div><h3 style="margin-bottom:6px">Abteilung</h3><button class="option" data-do="item-cat"><span class="tile">${catIcon(i.cat)}</span><span>${esc(c.name)}</span><span class="state">${ui('edit')}</span></button></div>
      ${placeRows(i)}
      <button class="switch" role="switch" aria-checked="${!!L.stockBy(S, i.key)}" data-do="item-stock"><span><b style="font-weight:600">Im Inventar</b><br><span class="soft small">Dann tippst du es dort an, sobald es wieder fehlt.</span></span><i></i></button>`,
      `<button class="btn danger" data-do="remove" data-arg="${esc(i.id)}">${ui('trash')}Entfernen</button><button class="btn" form="item-form">Fertig</button>`];
  },
  pasteCat: () => [`Wo gehört ${sheetData.name} hin?`, catOptions(id => id === sheetData.cat, 'paste-cat')],
  picture: () => {
    const { name, cat } = sheetData; const now = picId(sheetData); sheetData.chosen = now || '';
    const tile = p => `<button class="face" data-do="pic-choose" data-arg="${p.id}" data-find="${p.find}" aria-pressed="${p.id === now}" aria-label="${esc(p.name)}">${picture(p.id)}</button>`;
    const order = [cat, ...CATS.map(c => c.id).filter(id => id !== cat)].map(id => [id, PIC_LIST.filter(p => p.cat === id)]).filter(([, l]) => l.length);
    return [`Welches Bild passt zu ${name}?`, `<input id="pic-find" maxlength="40" placeholder="Suchen, zum Beispiel Flasche" aria-label="Bild suchen" autocomplete="off">
      <button class="option" data-do="pic-choose" data-arg="" aria-pressed="${!now}"><span class="pic-of">${catIcon(cat)}</span><span>${esc(cat ? `Nur das Zeichen für ${L.catInfo(S, cat).name}` : 'Ohne Bild')}</span></button>
      ${order.map(([id, list]) => `<section class="area"><h3>${esc(L.catInfo(S, id).name)}</h3><div class="picks">${list.map(tile).join('')}</div></section>`).join('')}<p class="soft" id="pic-none" hidden>Dazu gibt es kein Bild. Versuche es mit einem anderen Wort.</p>`, '<button class="btn" id="pic-ok" data-do="pic-set"></button>'];
  },
  catEdit: () => {
    const { id, name } = sheetData;
    const face = p => `<button class="face" data-do="cat-pic" data-arg="${p.id}" data-find="${p.find}" aria-label="${esc(p.name)}">${picture(p.id)}</button>`;
    return ['Abteilung bearbeiten', `<form data-form="cat" id="cat-form" class="named"><span id="cat-look"><span class="pic"></span></span><div class="grow"><label for="cat-name">Name</label><input id="cat-name" required maxlength="40" value="${esc(name)}" autocomplete="off" enterkeyhint="done"></div></form>
      <div><h3>Farbe</h3><div class="swatches">${L.COLORS.map(([g, label]) => `<button class="swatch" style="background:var(--g-${g})" data-do="cat-color" data-arg="${g}" aria-label="${label}">${ui('check')}</button>`).join('')}</div></div>
      <div><h3 style="margin-bottom:8px">Symbol</h3><input id="pic-find" maxlength="40" placeholder="Suchen, zum Beispiel Flasche" aria-label="Symbol suchen" autocomplete="off"></div>
      <button class="option" data-do="cat-pic" data-arg=""><span class="pic-of">${drawCat(id)}</span><span>Allgemeines Zeichen</span></button>
      ${CATS.map(c => [c, PIC_LIST.filter(p => p.cat === c.id)]).filter(([, l]) => l.length).map(([c, l]) => `<section class="area"><h3>${esc(c.name)}</h3><div class="picks">${l.map(face).join('')}</div></section>`).join('')}<p class="soft" id="pic-none" hidden>Dazu gibt es kein Symbol. Versuche es mit einem anderen Wort.</p>`, '<button class="btn" form="cat-form">Speichern</button>'];
  },
  itemCat: () => { const i = byId(sheetData); return [`Wo gehört ${i.name} hin?`, `${hintsFor(i)}<p class="soft">Die App merkt sich deine Wahl für das nächste Mal.</p>${catOptions(id => id === i.cat, 'set-cat')}`]; },
  stockItem: () => {
    const v = stockById(sheetData);
    return [v.name, `<form data-form="stock" id="stock-form" class="stack"><div><label for="stock-name">Name</label><div class="named">${picButton('stock-pic', v)}<input id="stock-name" required maxlength="80" value="${esc(v.name)}" autocomplete="off" enterkeyhint="done"></div></div>
      <div><label for="amount0">So viel kaufst du davon</label><div class="amounts"><button type="button" class="icon" data-do="amount-step" data-hold data-arg="0-" aria-label="Weniger">${ui('minus')}</button><input id="amount0" value="${esc(formatAmount(v))}" placeholder="1" autocomplete="off" enterkeyhint="done"><button type="button" class="icon" data-do="amount-step" data-hold data-arg="0+" aria-label="Mehr">${ui('plus')}</button></div></div></form>
      <div><h3 style="margin-bottom:6px">Abteilung</h3><button class="option" data-do="stock-cat"><span class="tile">${catIcon(v.cat)}</span><span>${esc(L.catInfo(S, v.cat).name)}</span><span class="state">${ui('edit')}</span></button></div>`,
      `<button class="btn danger" data-do="stock-remove">${ui('trash')}Entfernen</button><button class="btn" form="stock-form">Fertig</button>`];
  },
  stockCat: () => { const v = stockById(sheetData.id); return [`Wo gehört ${v.name} hin?`, `<p class="soft">Die App merkt sich deine Wahl für das nächste Mal.</p>${catOptions(id => id === v.cat, 'stock-set-cat')}`]; },
  stockNew: () => [`Wo gehört ${sheetData.name} hin?`, catOptions(id => id === sheetData.cat, 'stock-new-set')],
  fromStock: () => {
    if (!S.stock.length) return ['Aus dem Inventar', '<p>Dein Inventar ist noch leer. Trage dort ein, was ihr regelmäßig braucht, dann setzt du es hier mit einem Tipp auf die Liste.</p>', '<button class="btn" data-do="to-stock">Inventar füllen</button>'];
    const list = [...S.stock].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const groups = [...CATS.map(c => c.id), ...S.custom.map(c => c.id), ''].map(cat => [cat, list.filter(v => (v.cat || '') === cat)]).filter(([, l]) => l.length);
    return ['Aus dem Inventar', `<p>Tippe an, was fehlt. Was einen Haken hat, steht schon auf der Liste.</p>${groups.map(([cat, l]) => `<div><h3 style="margin-bottom:8px">${esc(L.catInfo(S, cat).name)}</h3><div class="catlist">${l.map(v => { const on = !!L.needed(S, v.key); return `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-do="from-stock-need" data-arg="${esc(v.id)}">${ui(on ? 'check' : 'plus')}${pic(v)}${esc(v.name)}</button>`; }).join('')}</div></div>`).join('')}`, '<button class="btn" data-do="close">Fertig</button>'];
  },
  stockPick: () => {
    const typical = new Set(HOUSEHOLD.flatMap(([, names]) => names.map(keyOf)));
    const mine = Object.entries(S.freq).filter(([key, f]) => f.c && !typical.has(key)).sort((a, b) => b[1].c - a[1].c).slice(0, 24).map(([, f]) => f.name);
    const chip = n => { const on = !!L.stockBy(S, keyOf(n)); return `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-do="stock-toggle" data-arg="${esc(n)}">${ui(on ? 'check' : 'plus')}${pic({ name: n })}${esc(n)}</button>`; };
    return ['Was gehört zu deinem Haushalt?', [['Schon einmal auf deiner Liste', mine], ...HOUSEHOLD].filter(([, l]) => l.length).map(([title, l]) => `<div><h3 style="margin-bottom:8px">${title}</h3><div class="catlist">${l.map(chip).join('')}</div></div>`).join(''), '<button class="btn" data-do="close">Fertig</button>'];
  },
  place: () => {
    const i = byId(sheetData.item); const m = storeBy(sheetData.store);
    if (isChain(m)) {
      const now = plan(m, [forRoute(S, i)]).stops[0]?.seg.id;
      return [`Wo steht ${i.name}?`, `<p class="soft">${m.shelves.length ? `Tippe auf die richtige Stelle. Das gilt nur für ${esc(m.name)}.` : `In ${esc(m.name)} gibt es noch keine Abteilungen. Füge sie unter Märkte hinzu.`}</p><div class="options">${m.shelves.flatMap(segments).map((seg, k) => `<button class="option" data-seg="${esc(seg.id)}" aria-pressed="${seg.id === now}"><span class="tile">${catIcon(seg.cat)}</span><span>${k + 1}. ${esc(L.catInfo(S, seg.cat).name)}</span>${seg.id === now ? `<span class="state">${ui('check')}</span>` : ''}</button>`).join('')}</div>`,
        placeOf(m, i.key) ? '<button class="btn line" data-do="place-reset">Wieder nach Abteilung</button>' : ''];
    }
    return [`Wo steht ${i.name}?`, `<p class="soft">Tippe auf das richtige Regal. Das gilt nur für ${esc(m.name)}.</p><div class="pick">${mapSvg(S, m, { active: placeOf(m, i.key) ? new Set([placeOf(m, i.key)]) : null })}</div>`,
      placeOf(m, i.key) ? '<button class="btn line" data-do="place-reset">Wieder nach Abteilung</button>' : ''];
  },
  route: () => [`Weg durch ${market().name}`, `${mapSvg(S, market(), { plan: shown, here: shown.here, first: shown.first, active: new Set(shown.stops.map(s => s.seg.id)), label: 'Plan mit deinem Weg' })}<p class="soft small">Kräftige Linie: Weg zum nächsten Halt. Blasse Linie: der Rest bis zur Kasse.${shown.here != null ? ' Der Punkt zeigt, wo du bist.' : ''}</p>`],
  more: () => ['Etwas vergessen?', `<form data-form="more"><label for="more-text">Artikel</label><div class="row"><input id="more-text" autocomplete="off" enterkeyhint="done" placeholder="Butter, 2 Zitronen"><button class="btn">Dazu</button></div></form><p class="soft">Der Weg wird ab deinem Standort neu berechnet.</p>`],

  finish: () => {
    const n = S.items.filter(i => i.done).length; const left = S.items.length - n;
    return ['In die Historie übernehmen?', `<p>Möchtest du diesen Einkauf in deine Historie übernehmen? <b>${esc(market()?.name || 'Ohne Markt')}</b>, heute, ${n ? `${plural(n, 'Artikel', 'Artikel')} im Wagen` : 'nichts abgehakt'}.</p>
      ${left ? `<button class="switch" role="switch" aria-checked="false" data-do="finish-all"><span><b style="font-weight:600">${left === 1 ? 'Auch den offenen Artikel gekauft' : `Auch die ${left} offenen Artikel gekauft`}</b><br><span class="soft small">Sonst ${left === 1 ? 'bleibt er' : 'bleiben sie'} auf der Liste.</span></span><i></i></button>` : ''}
      <form data-form="finish" id="finish-form" class="stack">${billFields()}</form><p class="soft small">Beides ist freiwillig und lässt sich später in der Historie nachtragen. Der Kassenbon bleibt auf deinem Handy.</p>`,
      '<button class="btn line" data-do="finish-no">Nein danke</button><button class="btn" form="finish-form">Übernehmen</button>'];
  },
  trip: () => {
    const t = tripBy(sheetData); const name = marketOf(S, t);
    return [`Einkauf vom ${dayMonth(t.day)}${t.day.slice(0, 4)}`, `<form data-form="trip" id="trip-form" class="stack">${billFields(t)}
      <div><label for="t-market">Markt</label><input id="t-market" maxlength="80" autocomplete="off" enterkeyhint="done" value="${esc(name)}">${S.stores.length ? `<div class="catlist" style="margin-top:8px">${S.stores.map(m => `<button type="button" class="chip" data-do="trip-market" data-arg="${esc(m.name)}">${esc(m.name)}</button>`).join('')}</div>` : ''}</div>
      <div><label for="t-day">Datum</label><input id="t-day" type="date" required min="2000-01-01" max="${today()}" value="${t.day}"></div></form>
      <div><h3 style="margin-bottom:4px">${plural(t.items.length, 'Artikel', 'Artikel')}</h3><ul class="mine">${t.items.map(i => `<li>${pic(i)}<span class="grow"><b>${esc(i.name)}</b></span><span class="soft">${esc(i.amount)}</span></li>`).join('')}</ul></div>`,
      `<button class="btn danger" data-do="trip-delete">${ui('trash')}Löschen</button><button class="btn" form="trip-form">Speichern</button>`];
  },

  mealAdd: () => {
    const { day } = sheetData;
    return [`Was gibt es ${onDay(day)}?`, `<form data-form="meal" class="row"><input id="meal-text" maxlength="80" placeholder="Suchen oder frei eintragen" aria-label="Rezept suchen oder frei eintragen" autocomplete="off" enterkeyhint="done"><button class="btn small" id="meal-go" disabled>Eintragen</button></form>
      ${S.recipes.length ? `<div class="options" id="meal-list">${L.sortRecipes(S).map(r => `<button class="option" style="padding-left:16px" data-do="meal-pick" data-arg="${esc(r.id)}" data-name="${esc(words(r.name).join(' '))}"><span><b style="font-weight:650">${esc(r.name)}</b><br><span class="soft small">${esc(plannedFor(r) || plural(r.ings.length, 'Zutat', 'Zutaten'))}</span></span><span class="state">${ui('plus')}</span></button>`).join('')}</div>` : '<p>Du hast noch keine Rezepte. Trage oben ein, was es gibt, oder lade zuerst ein Rezept. Dann kommen auch die Zutaten auf die Liste.</p>'}
      <p class="soft small">Ohne Rezept geht auch, zum Beispiel „Reste“ oder „Essen gehen“.</p>`,
      S.recipes.length ? '' : `<button class="btn line" data-do="recipe-link">${ui('link')}Rezept laden</button>`];
  },
  mealDay: () => {
    const m = sheetData.meal && mealBy(sheetData.meal); const name = m ? mealName(m) : recipeBy(sheetData.recipe).name; const days = nextDays(today(), 14);
    return [`Wann gibt es ${name}?`, `<div class="options">${days.map(d => { const list = S.plan.filter(x => x.day === d && x !== m).map(mealName).join(', '); return `<button class="option" style="padding-left:16px" data-do="meal-to" data-arg="${d}" aria-pressed="${m?.day === d}"><span><b style="font-weight:650">${esc(dayName(d, today()))}</b><br><span class="soft small">${esc(list || 'Noch nichts geplant')}</span></span>${m?.day === d ? `<span class="state">${ui('check')}</span>` : ''}</button>`; }).join('')}</div>`];
  },
  recipeFilter: () => ['Nach Zutaten filtern', `<p class="soft">Gezeigt werden Rezepte, in denen alle gewählten Zutaten vorkommen.</p><input id="ing-find" type="search" maxlength="40" placeholder="Zutat suchen" aria-label="Zutat suchen" autocomplete="off" value="${esc(sheetData.text)}">
      <div class="catlist" id="ing-list" role="group" aria-label="Zutaten">${L.recipeIngs(S.recipes).map(x => `<button class="chip pick" data-do="ing-pick" data-arg="${esc(x.key)}" data-name="${esc(words(x.name).join(' '))}" aria-pressed="${withIngs.includes(x.key)}">${esc(x.name)}<small style="color:inherit">${x.n}</small></button>`).join('')}</div><p class="soft" id="ing-none" hidden>Diese Zutat kommt in keinem Rezept vor.</p>`,
    `${withIngs.length ? '<button class="btn line" data-do="ing-reset">Zurücksetzen</button>' : ''}<button class="btn" data-do="close">${plural(S.recipes.filter(shownRecipe).length, 'Rezept', 'Rezepte')} zeigen</button>`],
  recipeSort: () => ['Rezepte sortieren', `<div class="options">${L.SORTS.map(([k, t]) => `<button class="option" style="padding-left:16px" data-do="sort-set" data-arg="${k}" aria-pressed="${S.opts.sort === k}"><span>${t}</span>${S.opts.sort === k ? `<span class="state">${ui('check')}</span>` : ''}</button>`).join('')}</div>`],
  mealFree: () => { const m = mealBy(sheetData.meal); return [m.name, dayButton(m), `<button class="btn danger" data-do="meal-drop">${ui('trash')}Aus dem Plan</button><button class="btn" data-do="close">Fertig</button>`]; },

  recipe: () => {
    const { id, n, skip } = sheetData; const r = S.recipes.find(x => x.id === id); const f = n / r.portions;
    const m = sheetData.meal && mealBy(sheetData.meal); const on = m ? L.mealState(S, m) !== 'aus' : S.onList[r.id];
    const home = g => L.stockBy(S, keyOf(g.name)) && !L.needed(S, keyOf(g.name))?.parts.some(p => p.src === 'hand');
    const known = g => L.stockBy(S, keyOf(g.name))?.cat || L.guess(S, g.name, g.u);
    const off = g => skip.includes(keyOf(g.name)); const count = r.ings.filter(g => !off(g)).length;
    return [r.name, `${largePhoto(r, `<button class="icon" data-do="recipe-edit" data-arg="${esc(r.id)}" aria-label="Bild ändern">${ui('edit')}</button>`)}${m ? dayButton(m) : ''}
      <div class="row"><div class="stepper"><button class="icon" data-do="portion" data-arg="-1" aria-label="Weniger Portionen">${ui('minus')}</button><b>${n}</b><button class="icon" data-do="portion" data-arg="1" aria-label="Mehr Portionen">${ui('plus')}</button></div><span class="grow">${n === 1 ? 'Portion' : 'Portionen'}</span></div>
      <div><p>Welche Zutaten brauchst du? Nimm den Haken weg bei allem, was du schon zu Hause hast.</p>
      <div class="row" style="margin-top:8px"><span class="soft grow">${count} von ${r.ings.length} ausgewählt</span><button class="chip" data-do="ing-all">${count ? 'Alle abwählen' : 'Alle auswählen'}</button></div>${r.ings.some(g => home(g) && !off(g)) ? '<button class="chip" style="margin-top:8px" data-do="ing-home">Abwählen, was zu Hause ist</button>' : ''}
      ${r.ings.map((g, k) => `<div class="line${off(g) ? '' : ' isdone'}"><button class="tick" role="checkbox" aria-checked="${!off(g)}" data-do="ing-skip" data-arg="${k}"><span class="box">${ui('check')}</span>${pic(g)}<span><b style="text-decoration:none;color:${off(g) ? 'var(--soft)' : 'inherit'}">${esc(g.name)}</b><span class="amount">${esc(formatAmount({ n: g.n && g.n * f, u: g.u }))}</span>${home(g) ? '<span class="note">Hast du laut Inventar zu Hause</span>' : ''}</span></button>${known(g) ? '' : `<button class="chip" data-do="ing-cat" data-arg="${k}" aria-label="${esc(g.name)}: Abteilung zuordnen">Abteilung zuordnen</button>`}</div>`).join('')}</div>
      <div><h3 style="margin-bottom:8px">Passt für</h3>${timeChips('recipe-time', r.times, `${r.id}:`)}</div>
      ${m ? '' : `<button class="btn line" data-do="meal-plan" data-arg="${esc(r.id)}">${ui('week')}In den Wochenplan</button>`}<button class="btn line" data-do="cook" data-arg="${esc(r.id)}">${ui('pot')}Zubereitung ansehen</button><button class="btn line" data-do="recipe-edit" data-arg="${esc(r.id)}">${ui('edit')}Rezept bearbeiten</button><button class="btn line" data-do="share-recipe" data-arg="${esc(r.id)}">${ui('share')}Rezept teilen</button>${r.url ? `<p class="soft">Quelle: <a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(siteOf(r.url))}</a></p>` : ''}`,
      `${m ? '<button class="btn danger" data-do="meal-drop">Aus dem Plan</button>' : on ? '<button class="btn danger" data-do="recipe-clear">Von der Liste</button>' : ''}<button class="btn" data-do="${m ? 'meal-put' : 'recipe-put'}"${count || (m && on) ? '' : ' disabled'}>${on ? 'Übernehmen' : `${plural(count, 'Zutat', 'Zutaten')} auf die Liste`}</button>`];
  },
  ingCat: () => [`Wo gehört ${sheetData.name} hin?`, `<p class="soft">Die App merkt sich deine Wahl, auch für die Einkaufsliste und andere Rezepte.</p>${catOptions(() => false, 'ing-set-cat')}`],
  recipeLink: () => ['Rezept von Webseite', `<p>Öffne das Rezept im Browser und kopiere den Link, zum Beispiel über „Teilen“ und „Link kopieren“.</p>${clipButton('link-text')}<form data-form="link" id="link-form"><label for="link-text">Link zum Rezept</label><input id="link-text" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="go" placeholder="https://www.chefkoch.de/rezepte/…"></form><div id="link-out" aria-live="polite"></div>`, '<button class="btn" form="link-form" id="link-go">Rezept laden</button>'],
  recipeEdit: () => {
    const r = S.recipes.find(x => x.id === sheetData); const d = !r && draft;
    const lines = d ? parseIngredients(d.ingredients.join('\n')) : r?.ings || [];
    return [r ? 'Rezept bearbeiten' : d ? 'Rezept prüfen' : 'Neues Rezept', `${d ? `<p class="notice">Geladen von ${esc(siteOf(d.url))}. Schau kurz drüber und speichere es dann.${d.portions ? '' : ' Die Portionen standen nicht dabei.'}${d.steps.length ? '' : ' Eine Zubereitung stand nicht dabei.'}</p>` : ''}<form data-form="recipe" id="recipe-form" class="stack">
      <div><label for="r-name">Name</label><input id="r-name" required maxlength="80" value="${esc(r?.name ?? (d?.name || ''))}" placeholder="Linsensuppe"></div>
      <div><b style="display:block;font-weight:600;margin-bottom:6px">Bild</b><div id="r-photo" aria-live="polite"></div></div>
      <div><label for="r-portions">Portionen</label><input id="r-portions" type="number" inputmode="numeric" min="1" max="99" value="${r?.portions || (d && (d.portions || 4)) || 2}"></div>
      <div><h3 style="margin-bottom:8px">Passt für</h3>${timeChips('form-time', r?.times || [daytime])}</div>
      <div><label for="r-text">Zutaten, eine je Zeile</label>${d ? '' : clipButton('r-text')}<textarea id="r-text" required placeholder="250 g rote Linsen\n1 Zwiebel\n1 l Gemüsebrühe">${esc(lines.map(g => `${formatAmount(g)} ${g.name}`.trim()).join('\n'))}</textarea></div>
      <div><label for="r-steps">Zubereitung, ein Absatz je Schritt</label>${d ? '' : clipButton('r-steps')}<textarea id="r-steps" placeholder="Zwiebel würfeln und anbraten.\n\nLinsen und Brühe dazugeben.">${esc((d ? d.steps : r?.steps || []).join('\n\n'))}</textarea></div></form>
      ${r ? `<button class="btn danger" data-do="recipe-delete" data-arg="${esc(r.id)}">${ui('trash')}Rezept löschen</button>` : ''}`,
      '<button class="btn" form="recipe-form">Rezept speichern</button>'];
  },

  chooseMarket: () => ['Wo kaufst du ein?', `<div class="options">${S.stores.map(m => `<button class="option" data-do="use-market" data-arg="${esc(m.id)}" aria-pressed="${m.id === S.storeId}"><span class="tile" style="width:44px;height:52px;padding:3px">${mapSvg(S, m)}</span><span>${esc(m.name)}</span>${m.id === S.storeId ? `<span class="state">${ui('check')}</span>` : ''}</button>`).join('')}<button class="option" data-do="use-market" data-arg="" aria-pressed="${!market()}"><span class="tile" style="width:44px;height:52px">${ui('list')}</span><span>Ohne Markt<br><span class="soft small">Nur nach Abteilung sortiert, ohne Reihenfolge</span></span>${market() ? '' : `<span class="state">${ui('check')}</span>`}</button></div>${defaultOptions()}`, `<button class="btn line" data-do="new-market">${ui('plus')}Neuer Markt</button>`],
  newMarket: () => {
    const pick = sheetData.pick;
    const field = `<form data-form="market" id="market-form" class="stack"><div><label for="m-name">Name und Ort</label><input id="m-name" required maxlength="80" value="${esc(sheetData.name)}" placeholder="Mein Supermarkt"></div></form>`;
    if (sheetData.copy) {
      const m = S.stores.find(x => `copy:${x.id}` === pick);
      return ['Markt duplizieren', `${field}<div class="row" style="align-items:flex-start;gap:16px"><span style="width:110px;flex:none">${mapSvg(S, m)}</span><p>Die Kopie übernimmt alle ${isChain(m) ? '' : 'Regale, '}Abteilungen und gemerkten Plätze von ${esc(m.name)}. Du kannst sie danach anpassen, das Original bleibt unverändert.</p></div>`, '<button class="btn" form="market-form">Kopie anlegen</button>'];
    }
    const levelOf = m => m.kind || 'genau'; const [kind,, list, about, hint] = LEVELS.find(([k,, l]) => l.some(t => t.id === pick) || S.stores.some(m => `copy:${m.id}` === pick && levelOf(m) === k));
    const kinds = `<div><h3>Wie genau?</h3><div class="choice three" role="group" style="margin:8px 0">${LEVELS.map(([k, t, [first]]) => `<button type="button" data-do="pick-template" data-arg="${first.id}" aria-pressed="${k === kind}">${t}</button>`).join('')}</div><p class="soft small">${about}</p></div>`;
    const from = [...list.map(t => [t.id, t.name, t.hint, { ...t, shelves: t.shelves.map((s, i) => ({ ...s, id: `t${i}` })) }]), ...S.stores.filter(m => levelOf(m) === kind).map(m => [`copy:${m.id}`, `Wie ${m.name}`, 'Kopie zum Anpassen', m])];
    return ['Neuer Markt', `<button class="option" data-do="guide"><span class="tile">${ui('pin')}</span><span><b style="font-weight:600">${newDraft() ? 'Im Leitfaden weitermachen' : 'Mit Leitfaden anlegen'}</b><br><span class="soft small">Ein paar Fragen, dann steht der Plan.</span></span></button>${field}${kinds}
      <div><h3>Womit anfangen?</h3><p class="soft small" style="margin:2px 0 8px">${hint}</p><div class="options">${from.map(([id, name, hint, m]) => `<button class="option" data-do="pick-template" data-arg="${esc(id)}" aria-pressed="${id === pick}"><span style="width:64px;flex:none">${mapSvg(S, m)}</span><span>${esc(name)}<br><span class="soft small">${esc(hint)}</span></span>${id === pick ? `<span class="state">${ui('check')}</span>` : ''}</button>`).join('')}</div></div>`,
      '<button class="btn" form="market-form">Markt anlegen</button>'];
  },
  share: () => {
    const { heading, info, text, none, kind } = parcel();
    const bring = kind ? `<div class="bring"><h3>Hast du etwas bekommen?</h3><p class="soft small">Tippe die Datei in WhatsApp an oder wähle sie hier aus.</p><button class="btn line wide" data-do="load-list" data-arg="${kind}">${ui('load')}${kind === 'liste' ? 'Liste' : 'Inventar'} importieren</button>${lastImport(kind)}</div>` : '';
    if (none) return [heading, `<p>${none}</p>${bring}`];
    const row = (act, icon, title, note) => `<button class="option" data-do="${act}"><span class="tile">${ui(icon)}</span><span><b style="font-weight:600">${title}</b><br><span class="soft small">${note}</span></span></button>`;
    return [heading, `<p>${info}</p>
      ${native ? '' : '<p class="notice">Senden und Speichern gehen erst in der installierten App. Zum Ausprobieren kopiere hier den Text.</p>'}
      <div class="options">${row('send-file', 'share', 'Andere App wählen', 'Zum Beispiel Mail oder Bluetooth')}${row('save-file', 'load', 'Auf dem Handy speichern', 'Du wählst den Ordner')}</div>
      <details class="astext"${native ? '' : ' open'}><summary>Lieber als Text kopieren</summary><textarea id="backup" readonly aria-label="Text zum Kopieren">${esc(text)}</textarea><button class="btn line small" data-do="copy-backup" data-arg="Text kopiert">Text kopieren</button></details>${bring}`,
      `<button class="btn" data-do="send-file" data-arg="whatsapp">${ui('share')}Mit WhatsApp senden</button>`];
  },
  load: () => {
    const { kind } = sheetData; const [title, info] = {
      maerkte: ['Markt importieren', 'Hier lädst du einen fertigen Plan, den dir jemand geschickt hat. In dessen App steht er unter Märkte bei „Teilen“.'],
      liste: ['Liste importieren', 'Hier lädst du eine Einkaufsliste, die dir jemand geschickt hat. Was schon auf deiner steht, zeigt dir die App vorher.'],
      inventar: ['Inventar importieren', 'Hier lädst du ein Inventar, das dir jemand geschickt hat. Was sich von deinem unterscheidet, zeigt dir die App vorher.'],
      rezepte: ['Rezepte importieren', 'Hier lädst du Rezepte, die dir jemand geschickt hat oder die du selbst gespeichert hast. Hast du eines davon schon, entscheidest du vorher, was gelten soll.'],
    }[kind];
    return [title, `<p>${info}</p><button class="btn wide" data-do="pick-file">${ui('load')}Datei auswählen</button><details class="astext"${native ? '' : ' open'}><summary>Oder als Text einfügen</summary>${clipButton('load-text')}<label for="load-text">Geschickter Text</label><textarea id="load-text" placeholder="Text gedrückt halten, kopieren und hier einfügen"></textarea></details><div id="load-out" aria-live="polite"></div>`,
      kind === 'maerkte' ? '<button class="btn" data-do="load-run" id="load-run" disabled>Hinzufügen</button>' : ''];
  },
  gotList: () => {
    const { kind } = gift; const rows = compare(S, gift); const by = state => rows.filter(x => x.state === state); const [fresh, twins, same] = [by('neu'), by('doppelt'), by('gleich')]; const list = kind === 'liste';
    const cat = id => (gift.custom.find(c => c.id === id) || L.catInfo(S, id)).name;
    const facts = (x, amount, id) => [x.more && (amount || 'ohne Menge'), x.moved && cat(id)].filter(Boolean).join(', ');
    const labels = x => (x.cart ? ['Nicht nötig', 'Noch einmal kaufen'] : list ? [`So lassen: ${x.mine}`, `Addieren: ${x.sum}`] : [`Meins: ${facts(x, x.mine, x.mineCat)}`, `Neu: ${facts(x, x.theirs, x.cat)}`]);
    const twin = x => `<li><div class="row">${pic(x)}<span><b>${esc(x.name)}</b>${x.cart ? '<span class="note">Liegt schon im Wagen</span>' : ''}</span></div>${choice('gift-twin', x.key, gift.take.has(x.key), ...labels(x).map(esc))}</li>`;
    const chip = x => { const on = !gift.skip.has(x.key); return `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-do="gift-new" data-arg="${esc(x.key)}">${ui(on ? 'check' : 'plus')}${pic(x)}${esc([x.amounts.map(formatAmount).join(' + '), x.name].filter(Boolean).join(' '))}</button>`; };
    const n = fresh.filter(x => !gift.skip.has(x.key)).length + twins.filter(x => gift.take.has(x.key)).length;
    return [list ? 'Einkaufsliste importieren' : 'Inventar importieren', `
      ${twins.length ? `<div><h3>${list ? 'Schon auf deiner Liste' : 'Bei dir steht es anders'} (${twins.length})</h3><p class="soft small" style="margin-top:2px">${list ? 'Soll die Menge dazukommen oder gleich bleiben?' : 'Was soll gelten?'}</p>
        ${twins.length > 1 ? `<div class="catlist" style="margin-top:10px"><button class="chip" data-do="gift-all">${list ? 'Alle so lassen' : 'Überall meins'}</button><button class="chip" data-do="gift-all" data-arg="1">${list ? 'Alle addieren' : 'Überall das Neue'}</button></div>` : ''}<ul class="twins">${twins.map(twin).join('')}</ul></div>` : ''}
      ${fresh.length ? `<div><h3>Kommt neu dazu (${fresh.length})</h3><p class="soft small" style="margin:2px 0 10px">Tippe an, was du nicht brauchst.</p><div class="catlist">${fresh.map(chip).join('')}</div></div>` : ''}
      ${same.length ? `<p class="soft">${same.length === rows.length ? 'Alles davon hast du schon genau so.' : `Schon genau so vorhanden: ${esc(same.map(x => x.name).join(', '))}`}</p>` : ''}`,
      n ? `<button class="btn line" data-do="close">Abbrechen</button><button class="btn" data-do="gift-run">${n} übernehmen</button>` : '<button class="btn" data-do="close">Nichts übernehmen</button>'];
  },
  gotRecipes: () => {
    const rows = compareRecipes(S, gift.items); const by = state => rows.filter(x => x.state === state); const [fresh, twins, same] = [by('neu'), by('doppelt'), by('gleich')];
    const facts = r => [plural(r.ings.length, 'Zutat', 'Zutaten'), r.steps.length ? plural(stepIds(r).length, 'Schritt', 'Schritte') : 'ohne Zubereitung', ...(r.times.length ? [esc(dayTimes(r))] : [])].join(', ');
    const twin = ({ r, i, differs }) => `<li><div><b>${esc(r.name)}</b><span class="note">Anders: ${differs.join(', ')}</span></div><div class="choice three" role="group">${[['', 'Meins behalten'], ['ersetzen', 'Meins ersetzen'], ['beide', 'Beide behalten']].map(([k, t]) => `<button data-do="gift-how" data-arg="${i}:${k}" aria-pressed="${(gift.how.get(i) || '') === k}">${t}</button>`).join('')}</div></li>`;
    const row = ({ r, i }) => { const on = !gift.skip.has(i); return `<div class="line${on ? ' isdone' : ''}"><button class="tick" role="checkbox" aria-checked="${on}" data-do="gift-recipe" data-arg="${i}"><span class="box">${ui('check')}</span><span><b style="text-decoration:none;color:${on ? 'inherit' : 'var(--soft)'}">${esc(r.name)}</b><span class="note">${facts(r)}</span></span></button></div>`; };
    const n = fresh.filter(x => !gift.skip.has(x.i)).length + gift.how.size;
    return [rows.length > 1 ? 'Rezepte importieren' : 'Rezept importieren', `
      ${twins.length ? `<div><h3>Hast du schon, aber anders (${twins.length})</h3><p class="soft small" style="margin-top:2px">Was soll gelten?</p>
        ${twins.length > 1 ? `<div class="catlist" style="margin-top:10px">${[['', 'Alle meine behalten'], ['ersetzen', 'Alle ersetzen'], ['beide', 'Immer beide']].map(([k, t]) => `<button class="chip" data-do="gift-how-all" data-arg="${k}">${t}</button>`).join('')}</div>` : ''}<ul class="twins">${twins.map(twin).join('')}</ul></div>` : ''}
      ${fresh.length ? `<div><h3>Kommt neu dazu (${fresh.length})</h3>${fresh.length > 1 ? `<div class="row" style="margin-top:4px"><span class="soft small grow">Nimm den Haken weg bei allem, was du nicht brauchst.</span><button class="chip" data-do="gift-recipes-all">${fresh.every(x => gift.skip.has(x.i)) ? 'Alle auswählen' : 'Alle abwählen'}</button></div>` : ''}${fresh.map(row).join('')}</div>` : ''}
      ${same.length ? `<p class="soft">${same.length === rows.length ? 'Alles davon hast du schon genau so.' : `Schon genau so vorhanden: ${esc(same.map(x => x.r.name).join(', '))}`}</p>` : ''}`,
      n ? `<button class="btn line" data-do="close">Abbrechen</button><button class="btn" data-do="gift-recipes-run">${n} übernehmen</button>` : '<button class="btn" data-do="close">Nichts übernehmen</button>'];
  },
  gotMarkets: () => [loaded.length > 1 ? 'Märkte importieren' : 'Markt importieren', `<p>${loaded.length > 1 ? 'Diese Pläne stecken' : 'Dieser Plan steckt'} in der Datei.</p><div id="load-out"></div>`, '<button class="btn line" data-do="close">Abbrechen</button><button class="btn" data-do="load-run" id="load-run">Hinzufügen</button>'],
  marketOptions: () => {
    const m = editor.store;
    return ['Markt anpassen', `<form data-form="rename" class="stack"><div><label for="m-rename">Name und Ort</label><div class="row"><input id="m-rename" required maxlength="80" value="${esc(m.name)}"><button class="btn small">Ändern</button></div></div></form>
      ${isChain(m) ? '' : `<button class="btn line" data-do="mirror">${ui('flip')}Plan spiegeln</button>`}
      ${m.kind && m.shelves.length ? `<div><button class="btn line wide" data-do="convert">${ui('grow')}In „${isChain(m) ? 'Grob' : 'Genau'}“ umwandeln</button><p class="soft small" style="margin-top:6px">${isChain(m) ? 'Aus deiner Reihenfolge werden wenige große Regale. Der Weg bleibt so gut wie gleich, bis du sie verschiebst. Danach berechnet ihn die App.' : 'Die Regale bleiben stehen, das Raster wird feiner.'} Zurück geht es nur mit „Rückgängig“, solange du hier im Markt bist.</p></div>` : ''}<button class="btn danger" data-do="market-delete">${ui('trash')}Markt löschen</button>`];
  },
  shelfMenu: () => {
    const s = sel(); const cat = s.cats.includes(sheetData) ? sheetData : ''; const c = L.catInfo(S, cat); const many = s.cats.length > 1;
    const row = (act, icon, text, arg = '') => `<button class="option" data-do="${act}" data-arg="${esc(arg)}"><span class="tile">${ui(icon)}</span><span>${esc(text)}</span></button>`;
    return [cat ? c.name : 'Leeres Regal', `<div class="options">
      ${S.custom.includes(c) ? row('cat-edit', 'edit', 'Name, Farbe und Symbol ändern', cat) : ''}
      ${row('shelf-cats', 'list', 'Abteilungen im Regal auswählen')}
      ${cat ? row('shelf-items', 'edit', 'Artikel auswählen, die hier stehen', cat) : ''}
      ${row('menu-copy', 'copy', 'Regal kopieren')}
      ${row('menu-turn', 'turn', 'Regal drehen')}
      ${many ? row('menu-out', 'x', `${c.name} aus dem Regal nehmen`, cat) : ''}</div>`,
      `<button class="btn danger" data-do="menu-delete">${ui('trash')}Regal löschen</button>`];
  },
  shelfItems: () => {
    const { cat } = sheetData; const c = L.catInfo(S, cat); const m = editor.store; const chain = isChain(m); const seg = segOf(sel(), cat); const at = m.shelves.indexOf(sel());
    const tools = chain ? `<div class="tools"><button data-do="link-move" data-arg="-1"${at ? '' : ' disabled'}>${ui('up')}Nach oben</button><button data-do="link-move" data-arg="1"${at < m.shelves.length - 1 ? '' : ' disabled'}>${ui('down')}Nach unten</button><button data-do="link-after">${ui('plus')}Einfügen</button><button data-do="link-drop">${ui('trash')}Entfernen</button></div><p class="soft small" role="status">Stelle ${at + 1} von ${m.shelves.length}</p>${S.custom.includes(c) ? `<div class="catlist"><button class="chip from" data-do="cat-edit" data-arg="${esc(c.id)}">${ui('edit')}${esc(c.name)} bearbeiten</button></div>` : ''}` : '';
    const text = S.custom.includes(c) ? `Was du auswählst, gehört ab jetzt zu ${c.name}, in jedem Markt. Hat ein Markt dafür kein Regal, sucht die App es in der üblichen Abteilung.`
      : chain && split(m, cat) ? `${c.name} kommt in der Reihenfolge mehrmals vor. ${picky(m, seg) ? 'Wähle aus, was an dieser Stelle steht. Der Rest bleibt bei der ersten.' : 'Alles, was du keiner anderen Stelle zuordnest, landet hier.'}`
      : split(m, cat) ? `${c.name} steht hier in mehreren Regalen. Wähle aus, was in diesem steht. Das gilt nur für ${m.name}. Was du nirgends auswählst, holst du am Regal, das besser auf dem Weg liegt.`
        : `Alles aus ${c.name} steht schon hier. Steht noch etwas anderes hier, suche danach und tippe es an. Das gilt nur für ${m.name}.`;
    return [`Was steht bei ${c.name}?`, `${tools}<p class="soft">${esc(text)}</p><input id="article-find" maxlength="80" placeholder="Suchen oder neu eintragen" aria-label="Artikel suchen oder neu eintragen" autocomplete="off" enterkeyhint="done"><div id="article-out" class="stack"></div>`, '<button class="btn" data-do="close">Fertig</button>'];
  },
  cats: () => { const s = sel(); const other = new Set(editor.store.shelves.filter(x => x !== s).flatMap(x => x.cats)); return ['Was steht hier?', catOptions(id => s.cats.includes(id), 'shelf-toggle-cat', id => (other.has(id) ? '<small>schon im Plan</small>' : '')), '<button class="btn" data-do="close">Fertig</button>']; },
  linkCats: () => {
    const { shelves } = editor.store; const { trail, start } = sheetData; const before = [...shelves].reverse().find(s => trail.includes(s.id)); const spots = id => shelves.flatMap((s, i) => (s.cats[0] === id ? [i + 1] : []));
    return [start && before ? `Was kommt nach ${L.catInfo(S, before.cats[0]).name}?` : 'Was kommt als Nächstes?', `<p class="soft small">Tippe nacheinander an, woran du vorbeikommst. Was es an zwei Stellen gibt, tippst du zweimal an.</p>${catOptions(() => false, 'link-put', id => (spots(id).length ? `<small>Stelle ${spots(id).join(' und ')}</small>` : ''))}`,
      `<button class="btn line" data-do="link-back"${trail.length > start ? '' : ' disabled'}>${ui('undo')}Zurück</button><button class="btn" data-do="close">Fertig</button>`];
  },

  settings: () => ['Einstellungen', `
    <div><h3 style="margin-bottom:10px">Aussehen</h3>${lookGrid()}</div>
    <div class="row"><span class="grow"><b style="font-weight:600">Größe</b><br><span class="soft small">Schrift, Knöpfe und Bilder in der ganzen App.</span></span><div class="stepper size"><button class="icon" data-do="size" data-arg="-1" aria-label="Kleiner"${S.opts.size <= L.SIZE[0] ? ' disabled' : ''}>${ui('minus')}</button><b role="status">${S.opts.size} %</b><button class="icon" data-do="size" data-arg="1" aria-label="Größer"${S.opts.size >= L.SIZE[1] ? ' disabled' : ''}>${ui('plus')}</button></div></div>
    <button class="switch" role="switch" aria-checked="${S.opts.frozenLast}" data-do="frozen"><span><b style="font-weight:600">Tiefkühl zuletzt</b><br><span class="soft small">Gefrorenes kommt kurz vor der Kasse dran, auch wenn der Weg dadurch länger wird. Hast du für den Markt eine Reihenfolge angelegt, gilt immer die.</span></span><i></i></button>
    <div class="row"><span class="grow"><b style="font-weight:600">Gedrückt halten</b><br><span class="soft small">So lange hältst du im Marktplan ein Regal, bis das Menü aufgeht.</span></span><div class="stepper hold"><button class="icon" data-do="hold-time" data-arg="-1" aria-label="Kürzer halten">${ui('minus')}</button><label class="secs"><input id="hold-secs" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="5" aria-label="Haltedauer in Sekunden">s</label><button class="icon" data-do="hold-time" data-arg="1" aria-label="Länger halten">${ui('plus')}</button></div></div>
    <div><h3>Sicherung</h3><p class="soft small" style="margin:2px 0 10px">Alles liegt nur auf diesem Gerät. Mit einer Sicherung nimmst du Liste, Inventar, Rezepte, Wochenplan, Märkte und Historie auf ein anderes mit.</p><div class="row wrap"><button class="btn line small" data-do="export">Sicherung kopieren</button><button class="btn line small" data-do="import">Sicherung einspielen</button></div></div>
    <div><h3>Selbst Angelegtes</h3><p class="soft small" style="margin:2px 0 10px">Eigene Artikel und Abteilungen ansehen und löschen.</p><button class="btn line small" data-do="mine"${hasOwn() ? '' : ' disabled'}>${hasOwn() ? 'Verwalten' : 'Noch nichts angelegt'}</button></div>
    <button class="btn danger" data-do="wipe">App zurücksetzen</button>`],
  mine: () => {
    const row = (act, id, name, sign, note, edit = '') => `<li>${sign}<span class="grow"><b>${esc(name)}</b>${note ? `<span class="note">${note}</span>` : ''}</span>${edit}<button class="icon" data-do="${act}" data-arg="${esc(id)}" aria-label="${esc(name)} löschen">${ui('trash')}</button></li>`;
    const names = L.ownNames(S); const where = key => [S.items.some(i => i.key === key) && 'auf der Liste', L.stockBy(S, key) && 'im Inventar'].filter(Boolean).join(' und ');
    const part = (title, text, rows) => (rows.length ? `<div><h3>${title}</h3><p class="soft small" style="margin:2px 0 6px">${text}</p><ul class="mine">${rows.join('')}</ul></div>` : '');
    return ['Selbst Angelegtes', (part('Artikel', 'Löschen entfernt sie überall, auch von der Liste und aus dem Inventar.', names.map(n => row('forget', n.key, n.name, pic(n), where(n.key) ? `Steht ${where(n.key)}` : 'Steht nirgends mehr, die App kennt es nur noch')))
      + part('Abteilungen', 'Artikel darin sortiert die App danach wieder selbst ein.', S.custom.map(c => row('drop-cat', c.id, c.name, `<span class="pic-of" style="background:var(--g-${c.group})">${catIcon(c.id)}</span>`, '', `<button class="icon" data-do="cat-edit" data-arg="${esc(c.id)}" aria-label="${esc(c.name)} bearbeiten">${ui('edit')}</button>`)))) || '<p>Du hast noch nichts Eigenes angelegt. Artikel, die die App nicht kennt, und eigene Abteilungen erscheinen hier.</p>', '<button class="btn" data-do="close">Fertig</button>'];
  },
  export: () => ['Sicherung', `<p>Kopiere den Text und bewahre ihn auf, zum Beispiel in einer Notiz.${S.recipes.some(r => hasPhoto(r.photo)) ? ' Die Bilder deiner Rezepte passen nicht hinein.' : ''}${S.trips.some(t => hasPhoto(t.photo)) ? ' Die Bilder deiner Kassenbons passen nicht hinein.' : ''}</p><textarea id="backup" readonly aria-label="Sicherung">${esc(JSON.stringify(S))}</textarea>`, '<button class="btn" data-do="copy-backup">Text kopieren</button>'],
  import: () => ['Sicherung einspielen', `<p>Füge den kopierten Text ein. Deine jetzigen Daten werden dabei ersetzt.</p>${clipButton('backup')}<textarea id="backup" aria-label="Sicherung"></textarea>`, '<button class="btn" data-do="import-run">Daten ersetzen</button>'],
  damaged: () => ['Daten nicht lesbar', `<p>Deine gespeicherten Daten sind beschädigt, deshalb startet die App leer. Kopiere diesen Text und bewahre ihn auf, damit sich vielleicht noch etwas retten lässt.</p><textarea id="backup" readonly aria-label="Beschädigte Daten">${esc(damaged)}</textarea>`, '<button class="btn line" data-do="close">Leer beginnen</button><button class="btn" data-do="copy-backup" data-arg="Text kopiert">Text kopieren</button>'],
  confirm: () => [sheetData.title, `<p>${esc(sheetData.text)}</p>${sheetData.more || ''}`, `<button class="btn line" data-do="close">Abbrechen</button><button class="btn danger" data-do="confirm-yes">${esc(sheetData.yes)}</button>`],
};

// ---------- Teilen und Importieren ----------
/** Was gerade geteilt wird: Überschrift, Erklärung, Dateiname und Inhalt */
function parcel() {
  const { stores, kind, recipes } = sheetData;
  if (recipes) {
    const one = recipes.length === 1; const heading = one ? 'Rezept teilen' : 'Alle Rezepte teilen'; const text = exportRecipes(recipes);
    if (toFile(text).length > MAX_FILE) return { heading, none: 'Für eine einzige Datei sind das zu viele Rezepte. Teile sie einzeln, dafür öffne ein Rezept und tippe auf „Rezept teilen“.' };
    return { heading, file: fileName(one ? `Rezept ${recipes[0].name}` : `Rezepte ${today()}`), text,
      info: `Wer die App auch hat, tippt die Datei an und übernimmt ${one ? `„${esc(recipes[0].name)}“` : `die ${recipes.length} Rezepte oder einzelne davon`}. Enthalten sind Zutaten, Zubereitung und Tageszeiten, nicht deine ${recipes.some(r => hasPhoto(r.photo)) ? 'Bilder, deine ' : ''}Liste und dein Wochenplan.` };
  }
  if (kind) {
    const list = kind === 'liste'; const n = toShare(S, kind).length; const heading = list ? 'Einkaufsliste teilen' : 'Inventar teilen';
    if (!n) return { kind, heading, none: list ? 'Auf deiner Liste fehlt gerade nichts, was du teilen könntest.' : 'Dein Inventar ist noch leer.' };
    return { kind, heading, file: fileName(`${list ? 'Einkaufsliste' : 'Inventar'} ${today()}`), text: exportList(S, kind),
      info: `Wer die App auch hat, tippt die Datei an und übernimmt ${n === 1 ? 'den Artikel' : `die ${n} Artikel`}. ${list ? 'Geteilt wird, was noch fehlt. Was schon im Wagen liegt, bleibt weg.' : 'Bei Unterschieden entscheidet jeder selbst, was gelten soll.'}` };
  }
  const one = stores.length === 1;
  return { heading: one ? `${stores[0].name} teilen` : 'Alle Märkte teilen', file: fileName(one ? `Markt ${stores[0].name}` : 'Märkte'), text: exportMarkets(S, stores),
    info: `Wer die App auch hat, tippt die Datei an und übernimmt ${one ? 'den Plan' : `die ${stores.length} Pläne`} direkt. Enthalten sind auch die festgelegten Artikelplätze, nicht deine Liste und Rezepte.` };
}
// Android reicht die Datei weiter, im Browser wird sie heruntergeladen
async function saveFile({ file, text }) {
  if (native?.Datei) return (await native.Datei.save({ name: file, text: toFile(text) })).saved;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toFile(text)], { type: 'application/json' })); a.download = file; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}
const MAX_FILE = 2e6;
function pickFile() {
  const input = document.createElement('input'); input.type = 'file';
  input.addEventListener('change', async () => {
    const f = input.files[0]; if (!f) return;
    let text = ''; try { if (f.size <= MAX_FILE) text = await f.text(); } catch { /* wird unten gemeldet */ }
    receive(text);
  });
  input.click();
}
const readGift = text => readRecipes(text) || readList(S, text);
/** Zeigt, was in einer Datei steckt. Übernommen wird erst nach einer Bestätigung. */
function receive(text) {
  const list = readGift(text);
  if (list && !list.broken) {
    const meals = list.kind === 'rezepte';
    if (!list.items.length) return toast(`In dieser Datei steht kein ${meals ? 'Rezept' : 'Artikel'}.`);
    Guide.close(); if (editor) { editor = null; render(); }
    clearToast(); gift = { ...list, take: new Set(), skip: new Set(), how: new Map() }; return openSheet(meals ? 'gotRecipes' : 'gotList');
  }
  const { found, broken } = readMarkets(S, text);
  if (!found.length) return toast(broken || list ? 'Die Datei ist beschädigt. Lass sie dir noch einmal schicken.' : 'In dieser Datei steckt nichts, was die App lesen kann.');
  Guide.close(); if (editor) { editor = null; render(); }   // sonst arbeitet der Plan an einem Markt weiter, den der Import ersetzt
  clearToast(); loaded = found; replacing = new Set(); openSheet('gotMarkets'); showLoaded();
  if (broken) toast(`${plural(broken, 'Marktplan ist', 'Marktpläne sind')} beschädigt und fehlt hier.`);
}
// Was ein Import je Bereich verändert, für Meldungen und zum Zählen
const PARTS = { maerkte: ['stores', 'Markt', 'Märkte'], liste: ['items', 'Artikel', 'Artikel'], inventar: ['stock', 'Artikel', 'Artikel'], rezepte: ['recipes', 'Rezept', 'Rezepte'] };
// Letzter Import je Bereich, bleibt auch nach dem Schließen der App erhalten: { at, list, undone }
let imports = {};
const saveImports = () => { if (!locked) write(`${KEY}.import`, JSON.stringify(imports)).catch(() => {}); };
async function loadImports() { try { imports = JSON.parse(await read(`${KEY}.import`)) || {}; } catch { imports = {}; } }
function forgetImports() { imports = {}; saveImports(); }
function runImport(kind, text, change) {
  const before = L.clean(JSON.parse(JSON.stringify(S))); const said = change() || text;
  S = L.mend(L.clean(JSON.parse(JSON.stringify(S)))); for (const k in order) delete order[k];
  imports[kind] = { at: Date.now(), list: changes(before, S, kind === 'rezepte' ? ['recipes'] : undefined), undone: false }; saveImports(); save(); render();
  toast(said, () => turnImport(kind));
}
/** Nimmt den letzten Import zurück oder wiederholt ihn. Was inzwischen geändert wurde, bleibt, wie es ist. */
function turnImport(kind) {
  const last = imports[kind]; const back = !last.undone; const { done, kept } = replay(S, last.list, back);
  S = L.mend(L.clean(JSON.parse(JSON.stringify(S)))); for (const k in order) delete order[k];
  last.undone = back; saveImports(); save(); render(); if (sheet.open) drawSheet();
  const [, ...names] = PARTS[kind];
  const rest = kept ? ` ${plural(kept, ...names)} hast du inzwischen geändert${kind === 'rezepte' ? ' oder eingeplant' : ''}, das bleibt so.` : '';
  toast(`${!done ? 'Hier gibt es nichts mehr zu ändern.' : back ? 'Import rückgängig gemacht.' : 'Import wiederholt.'}${rest}`, done ? () => turnImport(kind) : null, back ? 'Wiederholen' : 'Rückgängig');
}
function lastImport(kind) {
  const last = imports[kind]; if (!last) return ''; const [where, ...names] = PARTS[kind];
  const when = new Date(last.at); const day = dayName(toDay(when), today()); const n = last.list.filter(([part]) => part === where).length;
  return `<div class="last"><span><b>${last.undone ? 'Import zurückgenommen' : 'Letzter Import'}</b><span class="note">${plural(n, ...names)}, ${toDay(when) < today() ? dayMonth(toDay(when)) : day}, ${when.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</span></span><button class="btn line small" data-do="import-turn" data-arg="${kind}">${ui(last.undone ? 'redo' : 'undo')}${last.undone ? 'Wiederholen' : 'Rückgängig'}</button></div>`;
}
async function takeIncoming() {
  const { text, failed: unread } = await native.Datei.take();
  if (unread) toast('Die Datei ließ sich nicht öffnen. Lass sie dir noch einmal schicken.'); else if (text != null) receive(text);
}

let gift = null;         // gelesene Liste samt Auswahl. take: doppelt und addieren oder ersetzen, skip: neu, aber nicht gebraucht, how: doppelte Rezepte
let loaded = []; let replacing = new Set();   // gelesene Märkte und welche davon einen vorhandenen ersetzen
function showLoaded() {
  const known = { ...S, custom: [...S.custom, ...loaded.flatMap(x => x.custom)] };
  const twin = (f, i) => { const old = twinOf(S, f.store); return old ? `<div class="twin"><p>${esc(old.name)} hast du schon.</p>${choice('market-twin', i, replacing.has(i), 'Beide behalten', 'Meinen ersetzen')}</div>` : ''; };
  $('#load-out').innerHTML = loaded.length ? `<div class="options">${loaded.map((f, i) => `<div class="row"><span style="width:84px;flex:none">${mapSvg(known, f.store)}</span><span><b style="font-weight:650">${esc(f.store.name)}</b><br><span class="soft">${sizeOf(f.store)}</span></span></div>${twin(f, i)}`).join('')}</div>` : '';
  const b = $('#load-run'); b.disabled = !loaded.length; b.textContent = replacing.size ? 'Übernehmen' : loaded.length > 1 ? `${loaded.length} Märkte hinzufügen` : 'Hinzufügen';
}
/** Zwei Möglichkeiten nebeneinander, die gewählte ist hervorgehoben */
const choice = (act, id, second, a, b) => `<div class="choice" role="group">${[a, b].map((t, k) => `<button data-do="${act}" data-arg="${esc(`${k}${id}`)}" aria-pressed="${!!k === !!second}">${t}</button>`).join('')}</div>`;
// Wer einen Namen eintippt, sucht vermutlich den Markt. Fertige Pläne zum Nachschlagen gibt es aber nicht.
const noPlan = text => (text.length <= 60 && !/\n/.test(text)
  ? `<div class="notice stack" style="gap:12px"><p>Hier passt nur ein geschickter Plan, suchen kann die App nach Märkten nicht. Du kannst „${esc(text)}“ aber mit einer Vorlage selbst anlegen.</p><button class="btn small" data-do="new-market" data-arg="${esc(text)}">${ui('plus')}Markt anlegen</button></div>`
  : '<p class="notice">In diesem Text steckt kein Marktplan. Kopiere die ganze Nachricht, die beim Teilen entstanden ist.</p>');
function refreshLoad() {
  const text = $('#load-text').value; const { kind } = sheetData; const list = readGift(text);
  if (list && !list.broken && list.items.length) return receive(text);
  const { found, broken } = readMarkets(S, text);
  if (found.length && kind !== 'maerkte') return receive(text);
  if (list || kind !== 'maerkte') { $('#load-out').innerHTML = !text.trim() ? '' : `<p class="notice">${list ? 'Der Text ist unvollständig. Kopiere ihn ganz bis zum Punkt am Ende.' : `Hier passt nur ein Text, den die App beim Teilen erstellt hat. ${kind === 'rezepte' ? 'Den Link zu einem Rezept fügst du bei „Rezept von Webseite laden“ ein.' : 'Eine einfache Liste fügst du mit dem Knopf neben dem Eingabefeld ein.'}`}</p>`; return; }
  loaded = found; replacing = new Set(); showLoaded();
  $('#load-out').innerHTML += broken ? `<p class="notice">${plural(broken, 'Marktplan ist', 'Marktpläne sind')} unvollständig. Kopiere den ganzen Text bis zum Punkt am Ende.</p>` : text.trim() && !found.length ? noPlan(text.trim()) : '';
}

let pasteTo = 'liste';    // wohin das Einfügen-Fenster schreibt
let pasted = []; let choices = Object.create(null);
function reviewRow(p) {
  const arg = n => esc(JSON.stringify([p.typed, n])); 
  if (p.was) return `<li><span><s class="soft">${esc(p.was)}</s> <b>${esc(p.name)}</b></span><button class="chip" data-do="fix-keep" data-arg="${esc(p.typed)}">So lassen</button></li>`;
  return `<li><span><b>${esc(p.name)}</b>${p.cat ? '' : ' <span class="soft">kennt die App noch nicht</span>'}</span>
    ${p.hints.length ? `<span class="catlist"><span class="soft" style="align-self:center">Meintest du</span>${p.hints.map(h => `<button class="chip" data-do="fix-name" data-arg="${arg(h)}">${esc(h)}</button>`).join('')}</span>` : ''}
    <button class="option" data-do="paste-pick" data-arg="${esc(p.typed)}"><span class="tile">${catIcon(p.cat)}</span><span>${esc(p.cat ? L.catInfo(S, p.cat).name : 'Abteilung wählen')}</span><span class="state">${ui('edit')}</span></button></li>`;
}
function refreshPaste() {
  pasted = recognise($('#paste-text').value, S, choices);
  const seen = new Set(); const open = pasted.filter(p => (p.was || !p.cat || choices[p.typed]) && !seen.has(p.typed) && seen.add(p.typed));
  const groups = new Map();
  for (const i of pasted) groups.set(i.cat || '', [...(groups.get(i.cat || '') || []), i]);
  const rank = [...CATS.map(c => c.id), ...S.custom.map(c => c.id), ''];
  $('#paste-out').innerHTML = (open.length ? `<h3 style="margin-bottom:4px">Kurz prüfen</h3><ul class="review">${open.map(reviewRow).join('')}</ul>` : '') + (pasted.length ? `<h3 style="margin-bottom:8px">So wird sortiert</h3><ul class="sorted">${[...groups].sort((a, b) => rank.indexOf(a[0]) - rank.indexOf(b[0])).map(([cat, items]) => `<li><span class="tile">${catIcon(cat)}</span><span>${cat ? '' : '<b style="font-weight:600">Noch ohne Abteilung: </b>'}${items.map(i => `${esc(i.name)}${i.n ? ` <span class="soft">${esc(formatAmount(i))}</span>` : ''}`).join(', ')}</span></li>`).join('')}</ul>` : '');
  const b = $('#paste-add'); b.disabled = !pasted.length; b.textContent = pasted.length ? `${pasted.length} Artikel ${pasteTo === 'inventar' ? 'aufnehmen' : 'hinzufügen'}` : 'Hinzufügen';
}

// ---------- Meldungen ----------
let toastTimer;
function toast(text, undo = null, label = 'Rückgängig') {
  undoFn = undo; undoState = ''; clearTimeout(toastTimer);
  if (undo) setTimeout(() => { undoState = JSON.stringify(S); });
  placeToast();
  toastBox.innerHTML = `<div><span>${esc(text)}</span>${undo ? `<button data-do="toast-undo">${label}</button>` : ''}</div>`;
  toastTimer = setTimeout(() => { toastBox.innerHTML = ''; undoFn = null; }, undo ? 6000 : Math.max(3500, text.length * 65));
}
function placeToast() { const home = sheet.open ? sheet : document.body; if (toastBox.parentNode !== home) home.append(toastBox); }
function clearToast() { clearTimeout(toastTimer); toastBox.innerHTML = ''; undoFn = null; }
function restore(before) {
  const old = JSON.parse(before); const key = stepKey(old); S = L.clean(old);
  // Der Schritt ist damit zurückgenommen und zählt nicht als neuer
  const at = past.findLastIndex(p => p.key === key); if (at >= 0) { future = [current, ...past.slice(at + 1).reverse()]; past.length = at; current = snap(); }
  save(); render(); if (['mine', 'fromStock', 'recipe'].includes(sheetName)) drawSheet();
}
function undoable(text, change) {
  const before = JSON.stringify(S);
  change(); save(); render();
  toast(text, () => restore(before));
}
function added(items, text) {
  flash = new Set(items.map(i => i.id)); save(); render();
  if (text) toast(text);
  const first = app.querySelector('.flash');
  first?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
// Zwei bekannte Wörter ohne Komma gelten als zwei Artikel, bis man sie zusammenlässt
function addText(text) {
  const two = twoThings(text);
  if (two) { const before = JSON.stringify(S); const items = L.addItems(S, recognise(two.join('\n'), S)); toast(`${two.join(' und ')} getrennt eingetragen`, () => { S = L.clean(JSON.parse(before)); L.addItems(S, parseList(text)); save(); render(); }, 'Zusammenlassen'); return items; }
  const entries = recognise(text, S);
  if (!entries.length) return [];
  const before = JSON.stringify(S);
  const items = L.addItems(S, entries);
  const fixed = entries.filter(e => e.was); const unknown = items.filter(i => !i.cat);
  if (fixed.length) {
    toast(fixed.length === 1 ? `„${fixed[0].was}“ als ${fixed[0].name} eingetragen` : `${fixed.length} Schreibweisen berichtigt`, () => {
      S = L.clean(JSON.parse(before)); keepNames(L.addItems(S, parseList(text))); save(); render();
    }, 'So lassen');
  } else if (unknown.length) toast(unknown.length === 1 ? `${unknown[0].name} kennt die App noch nicht` : `${unknown.length} Artikel kennt die App noch nicht`, () => DO.assign(unknown[0].id), 'Zuordnen');
  return items;
}
// Bewusst so gelassene Namen gelten ab jetzt als bekannt
function keepNames(items) { for (const i of items) if (S.freq[i.key]) S.freq[i.key].c = Math.max(2, S.freq[i.key].c); }
// Übernimmt Name und Menge aus dem Artikel-Fenster, sobald man es verlässt oder weitergeht
function applyItem() {
  const i = byId(sheetData); const text = [...sheet.querySelectorAll('.amt')].map(x => x.value).filter(v => v.trim()).join(' + ');
  const amounts = parseAmounts(text);
  if (!amounts) { toast('Schreibe die Menge als Zahl, zum Beispiel 2 oder 500 g.'); return false; }
  if (formatAmounts(amounts) !== amountOf(i)) L.setAmounts(S, i, amounts);
  const name = $('#item-name').value.trim();
  if (name && name !== i.name) sheetData = L.renameItem(S, i.id, name).id;
  return true;
}
// Gibt es die Abteilung schon, wird sie genommen statt doppelt angelegt
function newCat(text) {
  const name = text.trim(); if (!keyOf(name)) return null;
  const known = [...CATS, ...S.custom].find(c => keyOf(c.name) === keyOf(name)); if (known) return known.id;
  const c = L.ownCat({ id: L.uid('x'), name }); S.custom.push(c);
  return c.id;
}
const recipeBy = id => S.recipes.find(r => r.id === id);

// Beim Kochen soll das Display anbleiben
function stayAwake() { if (view === 'kochen' && cooking()) native?.KeepAwake?.keepAwake?.(); else native?.KeepAwake?.allowSleep?.(); }

// ---------- Aktionen ----------
const DO = {
  tab: v => { clearToast(); stockText = ''; recipeText = ''; if (v === 'rezepte' && view === v) week = false; weekStart = 0; if (v === 'kochen' && view === v) S.cook = null; if (v === 'historie') { back = 0; bar = -1; } view = v; stayAwake(); render(); window.scrollTo(0, 0); },
  close: closeSheet,
  settings: () => openSheet('settings'),
  looks: () => openSheet('looks'),
  mine: () => { clearToast(); openSheet('mine'); },
  forget: key => { const { name } = L.ownNames(S).find(n => n.key === key); undoable(`${name} gelöscht`, () => L.forget(S, key)); drawSheet(); },
  'cat-edit': id => { const { name, group, icon } = L.catInfo(S, id); clearToast(); openSheet('catEdit', { id, name, group, icon, from: sheet.open ? [sheetName, sheetData] : null }); },
  'cat-color': group => { sheetData.group = group; showLook(); },
  'cat-pic': icon => { sheetData.icon = icon; showLook(); },
  'drop-cat': id => { undoable(`${L.catInfo(S, id).name} gelöscht`, () => L.dropCat(S, id)); drawSheet(); },
  look: id => { S.opts.theme = id; save(); render(); drawSheet(); },
  size: d => {
    const [min, max, step] = L.SIZE; const top = () => sheet.querySelector('.size').getBoundingClientRect().top; const before = top();
    S.opts.size = Math.min(max, Math.max(min, (Math.round(S.opts.size / step) + Number(d)) * step)); save(); render(); drawSheet();
    sheet.querySelector('.sheet-body').scrollTop += (top() - before) / S.opts.size * 100;   // der Knopf bleibt unter dem Finger
  },
  'hold-time': d => { const [,, step] = L.HOLD; const at = S.opts.hold / step; setHold((d > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) * step); showHold(); },
  frozen: () => { S.opts.frozenLast = !S.opts.frozenLast; for (const k in order) delete order[k]; save(); render(); drawSheet(); },
  demo: () => { const load = () => { const { opts } = S; S = demo(); S.opts = opts; }; if (Object.keys(S.freq).length) undoable('Beispiel geladen', load); else { load(); save(); render(); } },

  speak: async to => {
    clearToast(); if (!hears) { $(to === 'inventar' ? '#stock-entry' : '#entry').focus(); return say('Tippe jetzt auf das Mikrofon deiner Tastatur und sprich, zum Beispiel „Milch Brot Käse“. Danach auf Plus.'); }
    const heard = await listen(); if (!heard) return;
    const text = splitWords(heard.replace(/[,.;]+(?!\d)/g, ' und '), { spoken: true, own: ownNames() }).join('\n'); const entries = recognise(text, S);
    if (!entries.length) return toast(`„${heard.slice(0, 60)}“ habe ich nicht verstanden.`);
    // Ist etwas unsicher, zeigt das Einfügen-Fenster erst, was angekommen ist
    if (entries.some(e => !e.cat || e.was)) { DO.paste(to); return openSheet('paste', text); }
    const names = entries.map(e => e.name); const what = names.length > 3 ? `${names.length} Artikel` : names.join(', ');
    undoable(`${what} ${to === 'inventar' ? 'aufgenommen' : 'eingetragen'}`, () => { flash = new Set((to === 'inventar' ? L.addStock(S, entries).added : L.addItems(S, entries)).map(x => x.id)); });
  },
  paste: (to = 'liste') => { pasteTo = to; choices = Object.create(null); openSheet('paste'); },
  'paste-add': () => {
    for (const p of pasted) if (choices[p.typed]?.cat) S.learned[keyOf(p.name)] = p.cat;
    if (pasteTo === 'inventar') { const { added: fresh, had } = L.addStock(S, pasted); flash = new Set(fresh.map(v => v.id)); closeSheet(); save(); render(); return toast(fresh.length ? `${plural(fresh.length, 'Artikel', 'Artikel')} aufgenommen${had.length ? `, ${had.length} ${had.length === 1 ? 'war' : 'waren'} schon da` : ''}` : 'Alles davon ist schon im Inventar'); }
    const items = L.addItems(S, pasted); keepNames(items.filter(i => pasted.some(p => p.name === i.name && choices[p.typed]?.keep))); closeSheet(); added(items, `${plural(items.length, 'Artikel', 'Artikel')} einsortiert`); },
  'paste-pick': typed => { const p = pasted.find(x => x.typed === typed); openSheet('pasteCat', { typed, name: p.name, cat: p.cat, text: $('#paste-text').value, top: sheet.querySelector('.sheet-body').scrollTop }); sheet.querySelector('.sheet-body').scrollTop = 0; },
  'paste-cat': cat => { choices[sheetData.typed] = { ...choices[sheetData.typed], keep: true, cat }; save(); backToPaste(); },
  clip: async id => {
    let text = '';
    try { text = native?.Clipboard ? (await native.Clipboard.read()).value : await navigator.clipboard.readText(); }
    catch {
      if (native) return toast('In der Zwischenablage ist kein Text.');
      // Steht direkt am Knopf, weil unten gleich die Tastatur aufgeht
      const button = sheet.querySelector('.clip');
      if (!$('#clip-note')) button.insertAdjacentHTML('afterend', '<p class="notice" id="clip-note">In dieser Vorschau geht das nur von Hand: Halte das Feld darunter gedrückt und wähle „Einfügen“.</p>');
      return $(`#${id}`)?.focus();
    }
    const field = $(`#${id}`); if (!field) return;
    if (!text?.trim()) return toast('In der Zwischenablage ist kein Text.');
    const now = field.value.trim();
    field.value = now && !['load-text', 'backup', 'link-text'].includes(id) ? `${now}\n${text}` : text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    if (id === 'link-text') loadRecipe(text);
  },
  'fix-keep': typed => { choices[typed] = { keep: true }; refreshPaste(); },
  'fix-name': arg => { const [typed, name] = JSON.parse(arg); choices[typed] = { name }; refreshPaste(); },
  quick: text => { const items = addText(text); $('#entry').value = ''; addedKeep(items); },
  item: id => openSheet('item', id),
  remove: id => { const i = byId(id); closeSheet(); undoable(`${i.name} entfernt`, () => L.removeItem(S, id)); },
  'amount-step': arg => {
    const input = $(`#amount${arg.slice(0, -1)}`); const now = parseAmounts(input.value);
    if (!now) return toast('Schreibe die Menge als Zahl, zum Beispiel 2 oder 500 g.');
    const a = now[0] || { n: 1, u: '' }; const n = stepAmount(a, arg.endsWith('+') ? 1 : -1);
    if (n) input.value = formatAmount({ n, u: a.u }); else stopHold();
  },
  'more-of': id => { L.stepItem(S, byId(id), 1); save(); refreshList(); },
  less: id => {
    // Nach dem Entfernen rückt die nächste Zeile unter den Finger. Der nächste schnelle Tipp soll sie nicht treffen.
    if (Date.now() - removedAt < 600) return;
    const i = byId(id); if (!i) return stopHold();
    if (L.stepItem(S, i, -1)) { save(); return refreshList(); }
    stopHold(); removedAt = Date.now(); DO.remove(id);
  },
  'item-cat': () => { if (!applyItem()) return; save(); render(); assigning = false; openSheet('itemCat', sheetData); },
  assign: id => { assigning = true; openSheet('itemCat', id); },
  'rename-to': name => { const i = byId(sheetData); const old = i.name; closeSheet(); undoable(`${old} heißt jetzt ${name}`, () => L.renameItem(S, i.id, name)); },
  'set-cat': cat => { const i = byId(sheetData); L.teach(S, i, cat); save(); render(); if (!assigning) return openSheet('item', i.id); askPicture(i, () => toast(`${i.name} gehört jetzt zu ${L.catInfo(S, cat).name}`)); },
  'item-place': store => { if (!applyItem()) return; save(); render(); openSheet('place', { item: sheetData, store }); },
  'place-reset': () => { const { item, store } = sheetData; delete storeBy(store).places[byId(item).key]; delete order[store]; save(); render(); openSheet('item', item); },

  'item-pic': () => { if (!applyItem()) return; save(); render(); const { id, key, name, cat } = byId(sheetData); openSheet('picture', { key, name, cat, after: () => openSheet('item', id) }); },
  'stock-pic': () => { if (!applyStock()) return; save(); render(); const { id, key, name, cat } = stockById(sheetData); openSheet('picture', { key, name, cat, after: () => openSheet('stockItem', id) }); },
  'pic-choose': id => { sheetData.chosen = id; showChosen(); },
  'pic-set': () => {
    const { key, name, cat, chosen: id } = sheetData;
    // Was die App von selbst zeigen würde, muss nicht gespeichert werden
    if (id === (pictureFor(name, cat) || '')) delete S.icons[key]; else { S.icons[key] = id || 'ohne'; L.remember(S, { key, name }); }
    save(); render(); closeSheet();
  },
  'item-stock': () => {
    if (!applyItem()) return;
    const i = byId(sheetData); const own = i.parts.find(p => p.src === 'hand' && p.n);
    if (L.stockBy(S, i.key)) S.stock = S.stock.filter(v => v.key !== i.key); else L.addStock(S, [{ name: i.name, cat: i.cat, n: own?.n ?? null, u: own?.u || '' }]);
    save(); render(); drawSheet();
  },

  'stock-need': id => toggleNeeded(stockById(id)),
  'from-stock': () => { clearToast(); openSheet('fromStock'); },
  'from-stock-need': id => { toggleNeeded(stockById(id)); drawSheet(); },
  'to-stock': () => { closeSheet(); DO.tab('inventar'); },
  'stock-quick': name => { addStock(lastWord(stockText).before + name); },
  'stock-item': id => openSheet('stockItem', id),
  'stock-cat': () => { if (!applyStock()) return; save(); render(); openSheet('stockCat', { id: sheetData }); },
  'stock-set-cat': cat => { const { id, direct } = sheetData; const v = stockById(id); L.teach(S, v, cat); save(); render(); if (!direct) return openSheet('stockItem', id); askPicture(v, () => toast(`${v.name} aufgenommen unter ${L.catInfo(S, cat).name}`, () => { L.putNeeded(S, v); save(); render(); }, 'Fehlt gerade')); },
  'stock-new-cat': () => { const { name, cat } = stockDraft(); openSheet('stockNew', { name, cat }); },
  'stock-new-set': cat => { const { name } = sheetData; const text = stockText; const x = { key: keyOf(name), name, cat }; askPicture(x, () => addStock(text, cat)); },
  'stock-remove': () => { const v = stockById(sheetData); closeSheet(); undoable(`${v.name} aus dem Inventar genommen`, () => { S.stock = S.stock.filter(x => x !== v); }); },
  'stock-pick': () => openSheet('stockPick'),
  'stock-toggle': name => { const v = L.stockBy(S, keyOf(name)); if (v) S.stock = S.stock.filter(x => x !== v); else L.addStock(S, [{ name }]); save(); render(); drawSheet(); },
  'used-up': k => { const { name } = cooking().r.ings[k]; toggleNeeded({ key: keyOf(name), name }); },

  recipe: id => { const r = recipeBy(id); openSheet('recipe', { id, n: S.onList[id] || r.portions, skip: S.onList[id] ? r.ings.filter(g => g.skip).map(g => keyOf(g.name)) : [] }); },
  portion: d => { sheetData.n = Math.min(99, Math.max(1, sheetData.n + Number(d))); drawSheet(); },
  daytime: k => { daytime = k; render(); app.querySelector('.times [aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' }); },
  'find-clear': () => { recipeText = ''; $('#recipe-find').value = ''; refreshRecipes(); $('#recipe-find').focus({ preventScroll: true }); },
  'recipe-filter': () => { clearToast(); openSheet('recipeFilter', { text: '' }); },
  'recipe-all': () => { showAll(); render(); },
  'ing-filter': k => { withIngs = withIngs.includes(k) ? withIngs.filter(x => x !== k) : [...withIngs, k]; render(); },
  'ing-pick': k => { DO['ing-filter'](k); drawSheet(); },
  'ing-reset': () => { withIngs = []; render(); drawSheet(); },
  'recipe-sort': () => { clearToast(); openSheet('recipeSort'); },
  'sort-set': k => { S.opts.sort = k; save(); closeSheet(); render(); },
  'recipe-time': arg => { const [id, time] = arg.split(':'); L.toggleTime(recipeBy(id), time); save(); render(); drawSheet(); },
  // Nur den Knopf umschalten, sonst ginge der eingetippte Text verloren
  'form-time': k => { const b = $(`[data-do=form-time][data-arg=${k}]`); b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
  'ing-skip': k => { const key = keyOf(recipeBy(sheetData.id).ings[k].name); const { skip } = sheetData; sheetData.skip = skip.includes(key) ? skip.filter(x => x !== key) : [...skip, key]; drawSheet(); },
  'ing-cat': k => { const { name } = recipeBy(sheetData.id).ings[k]; clearToast(); openSheet('ingCat', { recipe: sheetData, name, top: sheet.querySelector('.sheet-body').scrollTop }); sheet.querySelector('.sheet-body').scrollTop = 0; },
  'ing-set-cat': cat => {
    const from = sheetData; const { name } = from; const x = { key: keyOf(name), name }; const before = JSON.stringify(S);
    L.teach(S, x, cat); save(); render();
    askPicture(x, () => { backToRecipe(from); toast(`${name} gehört jetzt zu ${L.catInfo(S, cat).name}`, () => restore(before)); });
  },
  'ing-all': () => { const keys = recipeBy(sheetData.id).ings.map(g => keyOf(g.name)); sheetData.skip = keys.every(k => sheetData.skip.includes(k)) ? [] : keys; drawSheet(); },
  'ing-home': () => { const keys = recipeBy(sheetData.id).ings.map(g => keyOf(g.name)).filter(k => L.stockBy(S, k) && !L.needed(S, k)?.parts.some(p => p.src === 'hand')); sheetData.skip = [...new Set([...sheetData.skip, ...keys])]; drawSheet(); },
  'recipe-put': () => { const r = recipeBy(sheetData.id); L.setRecipe(S, r, sheetData.n, sheetData.skip); closeSheet(); save(); steady(r.id, render); toast(`${r.name} steht auf der Liste`); },
  week: on => { week = !!on; weekStart = 0; clearToast(); render(); window.scrollTo(0, 0); },
  'week-move': d => { clearToast(); weekStart = Number(d) ? Math.max(-364, Math.min(364, weekStart + Number(d))) : 0; render(); },
  'meal-add': day => { clearToast(); openSheet('mealAdd', { day }); },
  'meal-pick': id => planMeal(sheetData.day, { recipe: recipeBy(id) }),
  meal: id => { clearToast(); const m = mealBy(id); if (!m.r) return openSheet('mealFree', { meal: id }); openSheet('recipe', { id: m.r, meal: id, n: m.n, skip: [...m.skip] }); },
  'meal-plan': id => openSheet('mealDay', { recipe: id }),
  'meal-move': () => openSheet('mealDay', { meal: sheetData.meal }),
  'meal-to': day => { const { meal, recipe } = sheetData; if (!meal) return planMeal(day, { recipe: recipeBy(recipe) }); const m = mealBy(meal); closeSheet(); undoable(`${mealName(m)} gibt es ${onDay(day)}`, () => { m.day = day; }); },
  'meal-put': () => { const m = mealBy(sheetData.meal); const { n, skip } = sheetData; L.listMeal(S, m, n, skip); closeSheet(); save(); render(); toast(L.mealState(S, m) === 'liste' ? `Zutaten für ${mealName(m)} stehen auf der Liste` : `Für ${mealName(m)} ist alles da`); },
  'meal-off': id => { const m = mealBy(id); undoable(`${mealName(m)} von der Liste genommen`, () => L.unlistMeal(S, m)); },
  'meal-drop': () => { const m = mealBy(sheetData.meal); const name = mealName(m); closeSheet(); undoable(`${name} aus dem Plan genommen`, () => L.dropMeal(S, m.id)); },

  'recipe-link': () => { draft = null; loading++; openSheet('recipeLink'); },
  'sample-page': () => useRecipe(readRecipe(SAMPLE_PAGE), 'https://beispiel.example.org/ofengemuese'),
  cook: id => { const meal = (sheetName === 'recipe' && sheetData.meal && mealBy(sheetData.meal)) || S.plan.find(m => m.r === id && m.day === today()); if (S.cook?.id !== id) { S.cook = { id, n: meal ? meal.n : (!S.onList[id] && L.boughtLately(S).some(r => r.id === id) && S.bought[id].n) || null, done: [] }; showNeeds = false; } S.cooked[id] = Date.now(); closeSheet(); save(); view = 'rezepte'; DO.tab('kochen'); },
  'cook-today': id => { const r = recipeBy(id); undoable(`${r.name} ist für heute geplant`, () => L.cookToday(S, r, today())); },
  'cook-close': () => { S.cook = null; save(); DO.tab('kochen'); },
  'cook-portion': d => { const c = cooking(); S.cook.n = Math.min(99, Math.max(1, c.n + Number(d))); save(); const y = window.scrollY; render(); window.scrollTo(0, y); },
  step: i => { const k = Number(i); const { done } = S.cook; S.cook.done = done.includes(k) ? done.filter(x => x !== k) : [...done, k]; if (stepIds(recipeBy(S.cook.id)).every(x => S.cook.done.includes(x))) delete S.bought[S.cook.id]; save(); const y = window.scrollY; render(); window.scrollTo(0, y); },
  'recipe-clear': () => { const r = recipeBy(sheetData.id); closeSheet(); DO['recipe-off'](r.id); },
  'recipe-off': id => { const r = recipeBy(id); steady(id, () => undoable(`${r.name} von der Liste genommen${inPlan(r) ? '. Was der Wochenplan braucht, bleibt stehen' : ''}`, () => L.setRecipe(S, r, 0))); },
  'recipe-toggle': id => { const r = recipeBy(id); if (S.onList[id]) return DO['recipe-off'](id); L.setRecipe(S, r, r.portions, []); save(); steady(id, render); toast(`${r.name} steht auf der Liste`, () => DO.recipe(id), 'Zutaten abwählen'); },
  'photo-pick': pickPhoto,
  'photo-drop': () => { Object.assign(shot, { pic: null, changed: true }); showPhoto(); },
  'photo-web': () => { const { url } = recipeBy(sheetData); loadPhoto(async () => webPhoto(imageUrls(readRecipe((await native.Seite.get({ url })).data)?.images || [], url))); },
  'recipe-edit': id => { draft = null; shot = {}; openSheet('recipeEdit', id || null); },
  'recipe-delete': id => { const r = recipeBy(id); closeSheet(); undoable(`${r.name} gelöscht`, () => L.deleteRecipe(S, id)); },

  'choose-market': () => openSheet('chooseMarket'),
  'use-default': id => {
    const t = DEFAULTS.find(x => x.id === id); const m = newStore(t.name, t); S.stores.push(m);
    DO['use-market'](m.id); toast(`Reihenfolge für ${t.name} gewählt`, () => DO['edit-market'](m.id), 'Anpassen');
  },
  'use-market': id => { S.storeId = id || null; S.opts.free = !id; closeSheet(); save(); render(); },
  'new-market': (name = '') => { openSheet('newMarket', { pick: CHAINS[0].id, name }); $('#m-name').focus(); },
  guide: () => { const { value = '' } = $('#m-name') || {}; if (sheet.open) closeSheet(); openGuide({ draft: newDraft(), name: value.trim() }); },
  'guide-go': id => openGuide({ draft: S.drafts.find(d => (d.id || '') === id) }),
  'guide-edit': id => openGuide({ store: S.stores.find(m => m.id === id) }),
  'guide-list': () => openGuide({ list: ARTEN[0][0] }),
  'guide-drop': id => { const was = S.drafts; S.drafts = was.filter(d => (d.id || '') !== id); save(); render(); toast('Angefangener Markt verworfen', () => { S.drafts = was; save(); render(); }); },
  'copy-market': id => { openSheet('newMarket', { copy: true, pick: `copy:${id}`, name: '' }); $('#m-name').focus(); },
  'share-market': id => openSheet('share', { stores: id ? [S.stores.find(m => m.id === id)] : S.stores }),
  'share-recipe': id => openSheet('share', { recipes: id ? [recipeBy(id)] : S.recipes }),
  'send-file': async app => {
    if (!native?.Datei) return toast('Senden geht erst in der installierten App.');
    const { file, text } = parcel();
    try { await native.Datei.send({ name: file, text: toFile(text), whatsapp: app === 'whatsapp' }); } catch { toast('Senden hat nicht geklappt. Speichere die Datei und schicke sie von Hand.'); }
  },
  'save-file': async () => {
    if (document.documentElement.dataset.demo != null) return toast('Speichern geht erst in der installierten App.');   // die Vorschau darf nichts herunterladen
    const p = parcel(); try { if (await saveFile(p)) toast(`${p.file} gespeichert`); } catch { toast('Speichern hat nicht geklappt.'); }
  },
  'pick-file': pickFile,
  'import-turn': kind => turnImport(kind),
  'market-twin': arg => { const i = Number(arg.slice(1)); if (arg[0] === '1') replacing.add(i); else replacing.delete(i); showLoaded(); },
  'load-market': () => openSheet('load', { kind: 'maerkte' }),
  'load-list': kind => openSheet('load', { kind }),
  transfer: kind => { clearToast(); openSheet('share', { kind }); },
  'gift-twin': arg => { const key = arg.slice(1); if (arg[0] === '1') gift.take.add(key); else gift.take.delete(key); drawSheet(); },
  'gift-new': key => { if (!gift.skip.delete(key)) gift.skip.add(key); drawSheet(); },
  'gift-all': all => { gift.take = new Set(all ? gift.items.map(x => x.key) : []); drawSheet(); },
  'gift-run': () => {
    const now = gift; closeSheet(); if (!shopping) view = now.kind; stockText = '';
    runImport(now.kind, '', () => { const got = mergeList(S, now, now); flash = new Set(got.map(x => x.id)); return `${got.length} Artikel ${now.kind === 'liste' ? 'auf deine Liste' : 'ins Inventar'} übernommen`; });
  },
  'gift-how': arg => { const [i, how] = arg.split(':'); if (how) gift.how.set(Number(i), how); else gift.how.delete(Number(i)); drawSheet(); },
  'gift-how-all': how => { gift.how = new Map(how ? compareRecipes(S, gift.items).filter(x => x.state === 'doppelt').map(x => [x.i, how]) : []); drawSheet(); },
  'gift-recipe': arg => { const i = Number(arg); if (!gift.skip.delete(i)) gift.skip.add(i); drawSheet(); },
  'gift-recipes-all': () => { const fresh = compareRecipes(S, gift.items).filter(x => x.state === 'neu').map(x => x.i); gift.skip = new Set(fresh.every(i => gift.skip.has(i)) ? [] : fresh); drawSheet(); },
  'gift-recipes-run': () => {
    const now = gift; closeSheet(); if (!shopping) { view = 'rezepte'; week = false; showAll(); }
    runImport('rezepte', '', () => { const got = mergeRecipes(S, now.items, now); return got.length === 1 ? `${got[0].name} übernommen` : `${got.length} Rezepte übernommen`; });
  },
  'load-run': () => {
    const add = loaded; const swap = replacing; const n = add.length; const { name } = add[0].store; closeSheet(); if (!shopping) view = 'maerkte';
    runImport('maerkte', n > 1 ? `${n} Märkte übernommen` : `${name} ${swap.size ? 'ersetzt' : 'hinzugefügt'}`, () => addMarkets(S, add, swap));
  },
  'pick-template': id => { sheetData = { pick: id, name: $('#m-name').value }; drawSheet(); },
  'edit-market': id => { clearToast(); editor = { store: S.stores.find(m => m.id === id), sel: null, undo: [], redo: [] }; render(); window.scrollTo(0, 0); },
  'market-options': () => openSheet('marketOptions'),
  mirror: () => { remember(); Object.assign(editor.store, mirror(editor.store)); commit(); closeSheet(); drawEditor(); },
  resize: (arg, keepUndo = true) => {
    const next = L.resized(editor.store, arg[0], arg[1] === '+' ? 1 : -1);
    if (!next) { stopHold(); return toast(arg[1] === '+' ? 'Größer geht es nicht.' : 'Kleiner geht es nicht, dort stehen Regale im Weg.'); }
    if (keepUndo) remember();
    Object.assign(editor.store, next); commit(); drawEditor();
  },
  zoom: () => { editor.zoom = !editor.zoom; $('.editbox').classList.toggle('zoomed', editor.zoom); drawEditor(); if (editor.zoom && sel()) showSelected(); },
  'market-delete': id => {
    const m = storeBy(id || editor.store.id);
    openSheet('confirm', { title: 'Markt löschen?', text: `${m.name} und ${isChain(m) ? 'die angelegte Reihenfolge' : 'der eingezeichnete Plan'} werden gelöscht.`, yes: 'Markt löschen', run: () => { editor = null; undoable(`${m.name} gelöscht`, () => L.deleteMarkets(S, [m.id])); } });
  },
  'step-back': stepBack,
  'step-forward': stepForward,
  'remove-all': kind => {
    const n = S[ALL[kind][0]].length;
    const [title, text, yes, said, run] = {
      liste: ['Liste leeren?', `${n === 1 ? 'Der Artikel wird' : `Alle ${n} Artikel werden`} von der Einkaufsliste entfernt${S.items.some(i => i.done) ? ', auch was schon im Wagen liegt' : ''}. Inventar, Rezepte und Wochenplan bleiben.`, 'Alles entfernen', 'Einkaufsliste geleert', () => L.clearItems(S)],
      inventar: ['Inventar leeren?', `${n === 1 ? 'Der Artikel wird' : `Alle ${n} Artikel werden`} aus dem Inventar entfernt. Was auf der Einkaufsliste steht, bleibt dort.`, 'Alles entfernen', 'Inventar geleert', () => { S.stock = []; }],
      rezepte: ['Alle Rezepte löschen?', `${n === 1 ? 'Das Rezept wird' : `Alle ${n} Rezepte werden`} gelöscht${S.recipes.length > S.recipes.filter(shownRecipe).length ? ', auch die gerade nicht angezeigten' : ''}. Ihre Zutaten verschwinden von der Einkaufsliste, geplante Gerichte aus dem Wochenplan.`, 'Alle löschen', 'Alle Rezepte gelöscht', () => { for (const r of [...S.recipes]) L.deleteRecipe(S, r.id); }],
      maerkte: ['Alle Märkte löschen?', `${n === 1 ? 'Der Markt wird mit seinem Plan' : `Alle ${n} Märkte werden mit ihren Plänen`} gelöscht. Deine Liste ist danach nach Abteilung sortiert.`, 'Alle löschen', 'Alle Märkte gelöscht', () => L.deleteMarkets(S, S.stores.map(m => m.id))],
    }[kind];
    openSheet('confirm', { title, text, yes, run: () => { undoable(said, run); window.scrollTo(0, 0); } });
  },
  wipe: () => openSheet('confirm', { title: 'App zurücksetzen?', text: 'Danach ist die App leer, wie beim ersten Start.', yes: 'Zurücksetzen',
    more: `<div><h3>Das wird gelöscht</h3><ul class="plain"><li>Einkaufsliste und Inventar</li><li>Rezepte und Wochenplan</li><li>Märkte mit ihren Plänen</li><li>Historie mit Kassenbons</li><li>Eigene Artikel, Abteilungen und Bilder</li></ul></div>
      <div><h3>Das bleibt</h3><ul class="plain"><li>Dein gewähltes Aussehen und die Größe</li></ul></div>
      <p class="notice">Das lässt sich nicht rückgängig machen. Mit einer Sicherung kannst du deine Daten später wieder einspielen.</p>
      <button class="btn line" data-do="export">Erst Sicherung kopieren</button>`,
    run: () => { const { theme, size } = S.opts; S = L.fresh(); Object.assign(S.opts, { theme, size }); view = 'liste'; damaged = ''; forgetImports(); past = []; future = []; current = null; tidyPhotos(); erase(`${KEY}.beschaedigt`).catch(() => toast('Eine alte Kopie beschädigter Daten ließ sich nicht löschen.')); save(); render(); } }),
  'confirm-yes': () => { const { run } = sheetData; closeSheet(); run(); },

  undo: () => travel(editor.undo, editor.redo),
  redo: () => travel(editor.redo, editor.undo),
  convert: () => {
    const m = editor.store; const from = isChain(m); const { store, seg } = from ? toRough(m, L.uid) : toFine(m);
    remember(); for (const k of Object.keys(m)) delete m[k]; Object.assign(m, store);
    // Im laufenden Einkauf geht es am Eingang weiter, die alten Felder gibt es nicht mehr
    for (const { at } of S.items) if (at?.store === m.id) Object.assign(at, { cell: cellOf(m, m.entry), seg: seg.get(at.seg) || at.seg });
    editor.sel = null; commit(); closeSheet(); renderEditor(); window.scrollTo(0, 0); toast(`In „${from ? 'Grob' : 'Genau'}“ umgewandelt`, () => DO.undo());
  },
  'place-block': name => {
    const m = editor.store; const [, cats] = BLOCKS.find(b => b[0] === name); const long = Math.max(4, cats.length); const c = { x: m.w / 2, y: m.h / 2 };
    const { x, y, w, h } = ROUGH[0].shelves.find(s => s.cats[0] === cats[0]); const usual = { x, y, w, h };   // am liebsten dort, wo es in der Vorlage steht
    const p = L.fits(m, { id: '', ...usual }) ? usual : spot(m, 3, long, c) || spot(m, long, 3, c); if (!p) return toast('Dafür ist kein Platz mehr. Vergrößere den Markt über dem Plan.');
    remember(); addShelf(p, [...cats]);
  },
  'link-open': id => { editor.sel = id; openSheet('shelfItems', { cat: sel().cats[0] }); },
  'link-add': () => openSheet('linkCats', { trail: [], start: 0 }),
  'link-after': () => openSheet('linkCats', { trail: [editor.sel], start: 1 }),
  // trail: was in diesem Fenster dazukam. Das Nächste kommt hinter das Letzte davon, sonst ans Ende.
  'link-put': id => {
    const { shelves } = editor.store; const { trail } = sheetData; if (shelves.length >= L.LINKS) return toast(`In eine Reihenfolge passen höchstens ${L.LINKS} Abteilungen.`);
    const at = trail.length ? shelves.findIndex(s => s.id === trail.at(-1)) + 1 : shelves.length; const link = { id: L.uid('s'), cats: [id] };
    remember(); shelves.splice(at, 0, link); trail.push(link.id); commit(); drawSheet(); drawChain();
  },
  'link-back': () => { const id = sheetData.trail.pop(); remember(); editor.store.shelves = editor.store.shelves.filter(s => s.id !== id); commit(); drawSheet(); drawChain(); },
  'link-move': d => { if (moveLink(editor.sel, editor.store.shelves.indexOf(sel()) + Number(d))) { drawSheet(); drawChain(); } },
  'link-drop': () => { const { name } = L.catInfo(S, sel().cats[0]); closeSheet(); remember(); editor.store.shelves = editor.store.shelves.filter(s => s.id !== editor.sel); editor.sel = null; commit(); drawChain(); toast(`${name} aus der Reihenfolge entfernt`, () => DO.undo()); },
  'shelf-cats': () => openSheet('cats'),
  'shelf-items': cat => openSheet('shelfItems', { cat }),
  'article-toggle': key => arrange((m, seg) => { const x = allArticles(S, m).find(a => a.key === key); (chosenAt(S, m, seg, x) ? takeFrom : putAt)(S, m, seg, x); }),
  'article-new': () => { const name = $('#article-find').value.trim(); $('#article-find').value = ''; if (keyOf(name)) arrange((m, seg) => putAt(S, m, seg, allArticles(S, m).find(a => a.key === keyOf(name)) || { key: keyOf(name), name, cat: L.guess(S, name) })); },
  'article-rest': () => arrange((m, seg) => { for (const x of offer(S, m, seg).more) if (!placeOf(m, x.key)) putAt(S, m, seg, x); }),
  'shelf-toggle-cat': id => { const s = sel(); remember(); if (s.cats.includes(id)) s.cats = s.cats.filter(c => c !== id); else if (s.cats.length < L.SHELF_CATS) s.cats.push(id); else toast(`In ein Regal passen höchstens ${L.SHELF_CATS} Abteilungen.`); commit(); drawSheet(); drawEditor(); },
  'shelf-remove-cat': id => { const s = sel(); remember(); s.cats = s.cats.filter(c => c !== id); commit(); drawEditor(); },
  'shelf-reverse': () => { remember(); sel().cats.reverse(); commit(); drawEditor(); },
  'shelf-turn': () => {
    const m = editor.store; const s = sel(); const t = { ...s, w: s.h, h: s.w };
    if (s.a) Object.assign(t, { x: s.x + Math.round((s.w - s.h) * 2) / 4, y: s.y + Math.round((s.h - s.w) * 2) / 4 });   // um die Mitte
    const near = s.a && L.fits(m, t) ? t : spot({ ...m, shelves: m.shelves.filter(x => x !== s) }, t.w, t.h, s, s.a);
    if (!near) return toast('Zum Drehen ist nicht genug Platz.');
    remember(); Object.assign(s, { x: near.x, y: near.y, w: t.w, h: t.h }); commit(); drawEditor();
  },
  'shelf-lean': d => {
    const s = sel(); const m = editor.store; const a = Math.max(-45, Math.min(45, (s.a || 0) + Number(d))); if (a === (s.a || 0)) return;
    // Gerade Regale stehen wieder genau auf dem Raster
    const here = { ...s, a, ...(a ? {} : { x: Math.round(s.x), y: Math.round(s.y) }) }; const near = L.fits(m, here) ? here : spot({ ...m, shelves: m.shelves.filter(x => x !== s) }, s.w, s.h, s, a);
    if (!near) return toast('Schräg passt das Regal nirgends hin. Mach es kürzer oder den Markt größer.');
    remember(); Object.assign(s, { x: near.x, y: near.y }); if (a) s.a = a; else delete s.a; commit(); drawEditor();
  },
  'shelf-copy': () => { const s = sel(); const p = spot(editor.store, s.w, s.h, s, s.a); if (!p) return toast('Für eine Kopie ist kein Platz mehr.'); remember(); addShelf(p, [...s.cats]); if (!s.cats.length) closeSheet(); },
  'shelf-delete': () => { remember(); editor.store.shelves = editor.store.shelves.filter(s => s.id !== editor.sel); editor.sel = null; commit(); drawEditor(); },
  'menu-copy': () => { closeSheet(); DO['shelf-copy'](); },
  'menu-turn': () => { closeSheet(); DO['shelf-turn'](); },
  'menu-out': id => { closeSheet(); DO['shelf-remove-cat'](id); toast(`${L.catInfo(S, id).name} aus dem Regal genommen`, () => DO.undo()); },
  'menu-delete': () => { closeSheet(); DO['shelf-delete'](); toast('Regal gelöscht', () => DO.undo()); },
  'shelf-done': () => { editor.sel = null; drawEditor(); },
  'place-cat': id => { const m = editor.store; const c = { x: m.w / 2, y: m.h / 2 }; const wide = isRough(m) ? 3 : 2; const p = spot(m, wide, 4, c) || spot(m, 4, wide, c) || spot(m, 1, 1, c); if (!p) return toast('Kein Platz mehr. Vergrößere den Markt über dem Plan.'); remember(); addShelf(p, [id]); },

  shop: () => {
    if (market() === PRESET) { const m = newStore(PRESET.name, PRESET); S.stores.push(m); S.storeId = m.id; }
    clearToast(); shopping = true; S.trip = true; save(); native?.KeepAwake?.keepAwake?.(); render(); window.scrollTo(0, 0); followNext(0);
  },
  leave: () => { clearToast(); if (shopping) native?.KeepAwake?.allowSleep?.(); shopping = false; editor = null; render(); window.scrollTo(0, 0); },
  more: () => { openSheet('more'); $('#more-text').focus(); },
  route: () => openSheet('route'),
  'map-size': () => { S.opts.bigMap = !S.opts.bigMap; save(); render(); followNext(0); },
  tick: id => {
    const i = byId(id);
    if (i.done) { i.done = 0; i.at = null; } else {
      const stop = shown?.stops.find(s => s.items.some(x => x.id === id));
      i.done = Math.max(Date.now(), ...S.items.map(x => x.done + 1));
      i.at = stop ? { cell: stop.cell, seg: stop.seg.id, store: S.storeId } : null;
    }
    save(); render(); followNext(900);
  },
  finish: () => { clearToast(); bill = {}; openSheet('finish'); },
  'finish-no': () => endTrip(),
  'finish-all': () => { const b = sheet.querySelector('[data-do=finish-all]'); b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); },
  'bill-pick': how => pickBill(how === 'kamera'),
  'bill-drop': () => { Object.assign(bill, { pic: null, changed: true, busy: false, note: '', turn: (bill.turn || 0) + 1 }); showBill(); },
  'bill-sample': () => useBill(bill, SAMPLE_BILL.url, SAMPLE_BILL.lines),
  unit: k => { unit = k; back = 0; bar = -1; render(); },
  only: m => { const at = app.querySelector('.spend .chips').scrollLeft; only = m; bar = -1; render(); app.querySelector('.spend .chips').scrollLeft = at; },
  page: d => { back += Number(d); bar = -1; render(); },
  bar: i => { bar = bar === Number(i) ? -1 : Number(i); render(); },
  trip: id => { clearToast(); bill = {}; openSheet('trip', id); },
  'trip-market': name => { $('#t-market').value = name; },
  'trip-delete': () => { const id = sheetData; closeSheet(); undoable('Einkauf aus der Historie gelöscht', () => { S.trips = S.trips.filter(t => t.id !== id); }); },

  export: () => openSheet('export'),
  import: () => openSheet('import'),
  'copy-backup': async (text = 'Sicherung kopiert') => { const t = $('#backup'); t.select(); try { await navigator.clipboard.writeText(t.value); toast(text); } catch { toast('Halte den Text gedrückt und wähle Kopieren.'); } },
  'import-run': () => {
    let next; try { next = L.mend(L.clean(JSON.parse($('#backup').value))); } catch { return toast('Das ist keine vollständige Sicherung. Kopiere den ganzen Text.'); }
    closeSheet(); undoable('Sicherung eingespielt', () => { S = next; for (const k in order) delete order[k]; }); forgetImports();
  },
  'toast-undo': () => { const f = undoFn; clearToast(); f?.(); },
};
// Ein Rezept wandert beim Auswählen nach oben. Die anderen bleiben unter dem Finger stehen, sonst trifft der nächste Tipp das falsche.
function steady(id, change) {
  const cards = () => [...app.querySelectorAll('.card [data-do=recipe]')]; const place = x => cards().find(b => b.dataset.arg === x)?.getBoundingClientRect().top;
  const all = cards(); const i = all.findIndex(b => b.dataset.arg === id); const next = (all[i + 1] || all[i - 1])?.dataset.arg;
  const y = window.scrollY; const from = i >= 0 && y > 0 && next ? place(next) : undefined;
  change();
  if (from !== undefined && place(next) !== undefined) window.scrollBy(0, place(next) - from);
}
function planMeal(day, what) {
  closeSheet(); const y = window.scrollY; const m = L.addMeal(S, day, what); if (!m) return;
  save(); render(); window.scrollTo(0, y);
  if (m.r) toast(`${mealName(m)} geplant`, () => DO.meal(m.id), 'Zutaten abwählen'); else toast(`${m.name} ${onDay(day)} geplant`);
}
function addedKeep(items) {
  flash = new Set(items.map(i => i.id)); save(); refreshList();
  app.querySelector('.flash')?.scrollIntoView({ block: 'nearest' });
  if (items.length && matchMedia('(pointer:fine)').matches) $('#entry').focus();
}

document.addEventListener('click', e => {
  const seg = sheetName === 'place' && e.target.closest('[data-seg]');
  if (seg) { const i = byId(sheetData.item); const m = storeBy(sheetData.store); m.places[i.key] = seg.dataset.seg; delete order[m.id]; save(); render(); closeSheet(); return toast(`Gemerkt für ${m.name}: ${i.name} steht dort`); }
  const b = e.target.closest('[data-do]');
  if (b?.dataset.hold != null && held) { held = false; return; }
  if (!b) { if (e.target.closest('#toast')) clearToast(); else if (e.target.closest('#say')) say(''); return; }   // Antippen schließt Meldungen und Hinweise
  if (b.disabled) return;
  const { do: act, arg } = b.dataset;
  DO[act](arg);
  // Nach dem Neuzeichnen bleibt der Fokus am selben Knopf, wichtig für Vorlese-Funktion und Tastatur
  if (!b.isConnected && document.activeElement === document.body) [...document.querySelectorAll(`[data-do="${act}"]`)].find(x => x.dataset.arg === arg)?.focus({ preventScroll: true });
});
// Artikel zur Seite wischen entfernt ihn samt Menge. Senkrecht scrollt weiter die Seite.
let swipe = null; let wiped = false;
document.addEventListener('pointerdown', e => {
  if (swipe?.on) return endSwipe(false);   // ein zweiter Finger bricht ab, sonst bliebe die Zeile verschoben stehen
  wiped = false; const row = e.isPrimary && e.target.closest('[data-swipe]');
  swipe = row ? { row, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false } : null;
});
document.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x;
  if (!swipe.on) {
    if (Math.abs(e.clientY - swipe.y) > 12 || held) { swipe = null; return; }
    if (Math.abs(dx) < 12) return;
    swipe.on = wiped = true; stopHold(); swipe.row.classList.add('swipe');
  }
  swipe.dx = dx; swipe.row.style.transform = `translateX(${dx * 100 / S.opts.size}px)`;
  swipe.row.classList.toggle('far', farEnough(swipe));
});
const farEnough = ({ row, dx }) => Math.abs(dx) > row.getBoundingClientRect().width * 0.35;
function endSwipe(remove) {
  const s = swipe; swipe = null; if (!s?.on) return;
  setTimeout(() => { wiped = false; }, 300); s.row.classList.remove('swipe', 'far'); s.row.style.transform = '';
  if (!remove || !farEnough(s) || !byId(s.row.dataset.swipe)) return;
  S.opts.swiped = true; const y = window.scrollY; DO.remove(s.row.dataset.swipe); window.scrollTo(0, y);
}
document.addEventListener('pointerup', () => endSwipe(true));
document.addEventListener('pointercancel', () => endSwipe(false));
// Das Loslassen nach dem Wischen ist kein Antippen
document.addEventListener('click', e => { if (wiped) { wiped = false; e.stopPropagation(); e.preventDefault(); } }, true);
// Gedrückt halten wiederholt den Schritt, alles zusammen ist ein einziges „Rückgängig“
let hold = null; let held = false;
const stopHold = () => { clearTimeout(hold); hold = null; };
document.addEventListener('pointerdown', e => {
  held = false; stopHold();
  const b = e.target.closest('[data-hold]'); if (!b) return;
  const { do: act, arg } = b.dataset;
  const again = () => { const first = !held; held = true; hold = setTimeout(again, 110); DO[act](arg, first); };
  hold = setTimeout(again, 450);
});
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, stopHold);
document.addEventListener('contextmenu', e => { if (e.target.closest?.('[data-hold]')) e.preventDefault(); });
document.addEventListener('change', e => {
  if (e.target.id !== 'hold-secs') return;
  const ms = readSecs(e.target.value); const [min, max] = L.HOLD;
  if (ms === null || ms < min || ms > max) toast(`Möglich sind ${formatAmount({ n: min / 1000, u: '' })} bis ${formatAmount({ n: max / 1000, u: '' })} Sekunden.`);
  if (ms !== null) setHold(ms);
  showHold();
});
document.addEventListener('keydown', e => { if (['hold-secs', 'recipe-find', 'ing-find'].includes(e.target.id) && e.key === 'Enter') e.target.blur(); if (e.target.id === 'article-find' && e.key === 'Enter') DO['article-new'](); });
document.addEventListener('input', e => {
  // Gleich merken, falls das Fenster mit „Zurück“ zugeht
  if (e.target.id === 'hold-secs') { const ms = readSecs(e.target.value); if (ms >= L.HOLD[0] && ms <= L.HOLD[1]) setHold(ms); }
  if (['entry', 'stock-entry'].includes(e.target.id)) say('');
  if (e.target.id === 'entry') refreshChips();
  if (e.target.id === 'stock-entry') { stockText = e.target.value; refreshStock(); }
  if (e.target.id === 'custom-name') filterCats();
  if (e.target.id === 'article-find') refreshArticles();
  if (e.target.id === 'recipe-find') { recipeText = e.target.value; refreshRecipes(); }
  if (e.target.id === 'ing-find') filterIngs();
  if (e.target.id === 'meal-text') filterMeals();
  if (e.target.id === 'pic-find') filterPics();
  if (e.target.id === 'paste-text') refreshPaste();
  if (e.target.id === 'load-text') refreshLoad();
});
// Mehrere Zeilen im Eingabefeld gehen sonst verloren, deshalb öffnen sie das Einfügen-Fenster
document.addEventListener('paste', e => {
  const text = e.clipboardData?.getData('text') || '';
  if (['entry', 'stock-entry'].includes(e.target.id) && /\n/.test(text.trim())) { e.preventDefault(); DO.paste(e.target.id === 'entry' ? 'liste' : 'inventar'); openSheet('paste', text); }
});
// Knöpfe im Feld lassen die Tastatur offen. Sonst klappt sie beim Antippen zu, alles verrutscht und der Tipp geht daneben.
document.addEventListener('mousedown', e => { if (e.target.closest?.('.field .icon')) e.preventDefault(); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const kind = e.target.dataset.form;
  if (['add', 'stock-add'].includes(kind) && !e.target.querySelector('input').value.trim()) { e.target.querySelector('input').focus(); return say('Schreib oder sprich zuerst, was du brauchst. Plus trägt es dann ein.'); }
  if (kind === 'add') { const input = $('#entry'); const items = addText(input.value); if (items.length) { input.value = ''; addedKeep(items); input.focus(); } }
  if (kind === 'stock-add' && addStock($('#stock-entry').value) && !sheet.open) $('#stock-entry').focus({ preventScroll: true });
  if (kind === 'stock') { if (applyStock()) { save(); render(); closeSheet(); } }
  if (kind === 'more') { const items = addText($('#more-text').value); if (items.length) { closeSheet(); save(); render(); toast(`${items.map(i => i.name).join(', ')} eingeplant`); } }
  if (kind === 'item') { if (applyItem()) { save(); render(); closeSheet(); } }
  if (kind === 'meal') { const text = $('#meal-text').value; const r = S.recipes.find(x => keyOf(x.name) === keyOf(text)); planMeal(sheetData.day, r ? { recipe: r } : { name: text }); }
  if (kind === 'finish' && !bill.busy) { const entry = readBill(); if (entry) endTrip(entry); }
  if (kind === 'trip' && !bill.busy) {
    const entry = readBill(); if (!entry) return;
    const t = tripBy(sheetData); const name = $('#t-market').value.trim(); const day = $('#t-day').value;
    if (name !== marketOf(S, t)) Object.assign(t, { market: name, store: S.stores.find(m => m.name === name)?.id || '' });
    Object.assign(t, { sum: entry.sum, day }); if (entry.photo) t.photo = entry.photo; else if (entry.photo === '') delete t.photo;
    save(); render(); closeSheet(); toast('Einkauf gespeichert');
  }
  if (kind === 'link') loadRecipe($('#link-text').value);
  if (kind === 'recipe') {
    const text = $('#r-text').value;
    if (!parseIngredients(text).length) return toast('Trage mindestens eine Zutat ein.');
    const r = L.saveRecipe(S, sheetData, { name: $('#r-name').value, portions: Number($('#r-portions').value), text, steps: $('#r-steps').value, url: sheetData ? '' : draft?.url,
      times: [...document.querySelectorAll('[data-do=form-time][aria-pressed=true]')].map(b => b.dataset.arg), photo: shot.changed ? (shot.pic ? putPhoto(shot.pic) : '') : undefined });
    draft = null; if (!shownRecipe(r)) showAll(); if (shot.busy) shot.later = r.id;
    save(); render();
    if (view === 'kochen' && cooking()?.r.id === r.id) closeSheet(); else DO.recipe(r.id);
    toast('Rezept gespeichert');
  }
  if (kind === 'market') {
    const id = sheetData.pick; const base = id.startsWith('copy:') ? S.stores.find(m => m.id === id.slice(5)) : LEVELS.flatMap(l => l[2]).find(t => t.id === id);
    const m = newStore($('#m-name').value.trim(), base);
    m.sample = !!base.sample;
    // Festgelegte Plätze zeigen auf die alten Regale und müssen auf die kopierten umziehen
    const ids = new Map(base.shelves.map((s, i) => [s.id, m.shelves[i].id]));
    m.places = Object.fromEntries(Object.entries(m.places).map(([k, v]) => { const cut = v.indexOf('/'); return [k, `${ids.get(v.slice(0, cut))}${v.slice(cut)}`]; }));
    S.stores.push(m); S.storeId = m.id; save(); closeSheet(); DO['edit-market'](m.id); if (isChain(m) && !m.shelves.length) DO['link-add']();
  }
  if (kind === 'rename') { remember(); editor.store.name = $('#m-rename').value.trim() || editor.store.name; editor.store.sample = false; save(); closeSheet(); renderEditor(); }
  if (kind === 'cat') {
    const { id, group, icon } = sheetData; const name = $('#cat-name').value.trim(); const key = keyOf(name);
    if (!key) return toast('Gib der Abteilung einen Namen.');
    if ([...CATS, ...S.custom].some(c => c.id !== id && keyOf(c.name) === key)) return toast(`${name} gibt es schon.`);
    L.editCat(S, id, { name, group, icon }); save(); if (editor) drawEditor(); else render(); closeSheet(); toast(`${name} gespeichert`);
  }
  if (kind === 'custom') { const had = S.custom.length; const id = newCat($('#custom-name').value); const plan = ['cats', 'linkCats'].includes(sheetName); if (sheetName === 'cats' && sel().cats.includes(id)) return drawSheet(); if (id) DO[{ cats: 'shelf-toggle-cat', linkCats: 'link-put', pasteCat: 'paste-cat', ingCat: 'ing-set-cat', stockCat: 'stock-set-cat', stockNew: 'stock-new-set' }[sheetName] || 'set-cat'](id); if (plan && S.custom.length > had) DO['cat-edit'](id); }
});

native?.App?.addListener?.('backButton', () => {
  if (sheet.open) closeSheet();
  else if (Guide.isOpen()) Guide.back();
  else if (editor || shopping) DO.leave();
  else if (view === 'kochen' && cooking()) DO['cook-close']();
  else if (view !== 'liste') DO.tab('liste');
  else native.App.minimizeApp?.();
});

const saved = await load(); await loadImports(); await openPhotos();
// In der Vorschau bekommen schon gespeicherte Beispielrezepte ihre Zubereitung nachgereicht
if (saved && document.documentElement.dataset.demo != null) for (const x of saved.recipes) if (!x.steps.length && DEMO_STEPS[x.name]) x.steps = L.parseSteps(DEMO_STEPS[x.name]);
if (saved?.cook && !saved.cook.done.length) saved.cook = null;
if (saved && !hadTrips && document.documentElement.dataset.demo != null) saved.trips = demoTrips(saved.stores[0]);
S = saved || (document.documentElement.dataset.demo != null ? demo() : L.fresh());
current = snap();
// Bilder gelöschter Rezepte aufräumen. Erst beim Start, denn bis dahin lässt sich das Löschen rückgängig machen.
if (saved) tidyPhotos(new Set([...[...S.recipes, ...S.trips].map(x => x.photo), ...(JSON.stringify(imports).match(/"photo":"[\w-]+"/g) || []).map(x => x.slice(9, -1))]));
render();
if (damaged) openSheet('damaged');
native?.Datei?.addListener('incoming', takeIncoming);
if (native?.Datei && !damaged) takeIncoming();
native?.SpeechRecognition?.available?.().then(r => { hears = r.available; }).catch(() => {});
if (locked) toast('Deine Daten ließen sich nicht lesen. Schließe die App und öffne sie neu, bis dahin wird nichts gespeichert.');
