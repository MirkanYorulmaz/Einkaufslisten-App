// Markt mit Leitfaden anlegen: von der ersten Frage bis zum fertigen Markt
import { test } from 'node:test';
import { assert, open, wait } from './helper.js';

const SIZE = { width: 384, height: 677 };
async function guide(t, how = {}) {
  const a = await open(t, { ...SIZE, demo: false, ...how }); const { page } = a;
  // Fenster schließen: der Knopf im Fenster, nicht die Fläche dahinter. Meldungen vorher wegtippen, sie liegen sonst darüber.
  const quiet = async () => { const m = page.locator('#toast span'); if (await m.count()) await m.click(); };
  const go = (act, arg) => page.locator(`.leit [data-do="${act}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}:not(.hinter)`)[act === 'zu' ? 'last' : 'first']().click();
  const draft = async () => (await a.state()).drafts[0];
  const fits = async what => assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth), `${what}: passt nicht auf den Bildschirm`);
  const plan = async (x, y) => { const b = await page.locator('#draw svg').boundingBox(); return [b.x + b.width * x, b.y + b.height * y]; };
  const swipe = async (from, to) => { const [p, q] = [await plan(...from), await plan(...to)]; await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 3 }); await page.mouse.move(...q, { steps: 3 }); await page.mouse.up(); };
  const start = async () => { await a.tab('Märkte'); await page.click('text=Markt mit Leitfaden anlegen'); };
  const shelf = async id => { const b = await page.locator(`.leit [data-tap] [data-shelf="${id}"]`).first().boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  return { ...a, quiet, go, draft, fits, plan, swipe, start, shelf };
}

test('Vom Eingang bis zum fertigen Markt', async t => {
  const { page, go, draft, fits, start, state, toast, tab, add } = await guide(t);
  await start(); await page.fill('#name', 'Testmarkt'); await fits('Eingang');
  await go('weiter'); await fits('Reihen'); assert.equal(await page.locator('.voll').count(), 1);
  await go('gn+'); assert.equal(Object.values((await draft()).grp)[0].n, 4);
  await go('weiter'); await fits('Regale'); await go('passt'); await go('rest'); assert.match(await toast(), /Regale gefüllt/);
  await page.click('#toast button'); assert.equal(Object.values((await draft()).shelf).filter(s => s.cats.length).length, 1);
  await go('rest'); await go('zum-abgleich'); await page.waitForSelector('text=üblichen Artikeln haben einen Platz');
  if (await page.locator('.leit [data-do="alle-ein"]').count()) await go('alle-ein');
  await go('weiter'); await fits('Fertig'); await go('fertig');
  assert.match(await toast(), /Testmarkt ist angelegt/);
  const s = await state(); const [m] = s.stores; assert.deepEqual([s.stores.length, s.storeId, m.name, m.sample, s.drafts.length], [1, m.id, 'Testmarkt', false, 0]);
  assert.ok(m.shelves.length > 8 && m.shelves.some(x => x.cats.length));
  // Der Markt führt durch einen echten Einkauf
  await tab('Liste'); await add('Milch, Brot, Äpfel'); await page.waitForSelector('text=sortiert für Testmarkt'); assert.equal(await page.locator('.dept:has-text("nicht im Plan")').count(), 0);
  // und bleibt nach einem Neustart mit dem Leitfaden änderbar
  await page.reload(); await tab('Märkte'); await page.click('text=Mit Leitfaden ändern'); await page.waitForSelector('text=Testmarkt ist fertig');
});

test('Angefangenes bleibt liegen, lässt sich weitermachen und verwerfen', async t => {
  const { page, go, draft, start, state, toast, tab } = await guide(t);
  await start(); await go('zurueck'); assert.equal((await state()).drafts.length, 0);   // nichts geändert, nichts übrig
  await page.click('text=Markt mit Leitfaden anlegen'); await go('art', 'drogerie'); assert.equal((await draft()).name, 'Meine Drogerie'); assert.equal(Object.values((await draft()).grp)[0].o, 'q');
  await go('entry', 'l'); await go('dir', 'gegen'); await go('exit', 'm'); await go('weiter'); await page.reload(); await tab('Märkte');
  await page.waitForSelector('text=Angefangen, Schritt 2 von 5'); assert.equal(await page.locator('text=Markt mit Leitfaden anlegen').count(), 0);
  await page.click('text=Neuer Markt'); await page.click('text=Im Leitfaden weitermachen'); assert.equal(await page.locator('.voll').count(), 1); await go('barzu');
  await go('zurueck'); assert.equal(await page.inputValue('#name'), 'Meine Drogerie'); await go('step', 0); await go('zurueck');
  await page.click('text=Verwerfen'); assert.equal((await state()).drafts.length, 0);
  await page.click('#toast button'); assert.equal((await draft()).art, 'drogerie'); assert.equal((await draft()).exit, 'm');
  await page.click('text=Weitermachen'); await go('weiter'); await go('weiter'); await go('rest'); assert.match(await toast(), /Regale gefüllt/);
  const cats = Object.values((await draft()).shelf).flatMap(s => s.cats); assert.ok(cats.includes('drogerie') && !cats.includes('fleisch'));
});

test('Reihen im Vollbild: wischen, verschieben, einstellen, zurücknehmen', async t => {
  const { page, go, draft, plan, swipe, start, toast } = await guide(t);
  await start(); await go('weiter'); const grp = async () => Object.values((await draft()).grp).at(-1); const n = async () => (await draft()).bars.length;
  await go('gk+'); assert.equal((await grp()).k, 3); await go('gk-'); await go('gn-'); assert.equal((await grp()).n, 2);
  await go('go', 'q'); assert.equal((await grp()).o, 'q'); await go('go', 's'); assert.match(await toast(), /noch einmal auf „Schräg“/); await go('go', 's'); assert.equal((await grp()).v, 1); await go('go', 'l');
  const before = JSON.stringify((await draft()).bars); await go('zurueck-strich'); assert.notEqual(JSON.stringify((await draft()).bars), before); await go('vor-strich'); assert.equal(JSON.stringify((await draft()).bars), before);
  await go('leer'); assert.equal(await n(), 0); assert.match(await toast(), /zurückgesetzt/); assert.equal(await page.locator('#vorn').isDisabled(), true);
  // Einzelne Regale
  await go('art2', 0); await swipe([0.3, 0.3], [0.3, 0.6]); assert.equal(await n(), 1); assert.equal((await draft()).bars[0].two, 0);
  await go('art2', 1); await swipe([0.6, 0.3], [0.6, 0.6]); assert.equal(await n(), 2);
  await page.mouse.click(...await plan(0.6, 0.45)); await go('aendern', 0); assert.equal((await draft()).bars.find(b => b.x > 12).two, 0); await go('aendern', 1);
  const x = (await draft()).bars.at(-1).x; await swipe([0.6, 0.45], [0.7, 0.45]); assert.ok((await draft()).bars.some(b => b.x > x)); await go('barweg'); assert.equal(await n(), 1);
  // Ein ganzes Feld voll Reihen, am Griff größer ziehen, verschieben, wegnehmen
  await go('leer'); await go('art2', 2); await swipe([0.2, 0.2], [0.6, 0.5]); const rows = await n(); assert.ok(rows > 1);
  const b = await page.locator('.griff').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 90, b.y + 60, { steps: 5 }); await page.mouse.up(); assert.ok(await n() >= rows);
  const at = (await draft()).bars[0]; await swipe([0.35, 0.35], [0.45, 0.45]); assert.notDeepEqual((await draft()).bars[0], at); await go('gweg'); assert.equal(await n(), 0);
  // Größe, Wände und die Ansicht ohne Vollbild
  const { W, H } = await draft(); await go('rand', 'r+'); await go('rand', 'b+'); assert.deepEqual([(await draft()).W, (await draft()).H], [W + 2, H + 2]); await go('rand', 'r-');
  for (let i = 0; i < 12; i++) await go('rand', 'b-'); assert.match(await toast(), /Kleiner geht es/);
  await go('wand'); await go('wall', 'b'); assert.equal((await draft()).walls.b, 0); await go('wr+'); assert.ok((await draft()).walls.rn > 1); await go('wr-'); await go('barzu');
  await go('voll'); assert.equal(await page.locator('.voll').count(), 0); await go('wand'); await page.waitForSelector('text=An welchen Wänden stehen Regale?'); await go('barzu'); await go('voll'); await page.keyboard.press('Escape'); assert.equal(await page.locator('.voll').count(), 0);
});

test('Näher heran: Lupe, doppelt tippen, zwei Finger und kleiner Plan', async t => {
  const { page, go, plan, start, draft } = await guide(t); await start(); await go('weiter'); await go('barzu');
  const box = () => page.locator('#draw svg').getAttribute('viewBox'); const all = await box();
  await go('lupe'); assert.notEqual(await box(), all); const near = await box();
  const m = await page.locator('#mini').boundingBox(); await page.mouse.move(m.x + 8, m.y + 8); await page.mouse.down(); await page.mouse.move(m.x + 30, m.y + 34, { steps: 3 }); await page.mouse.up(); assert.notEqual(await box(), near);
  const bars = JSON.stringify((await draft())?.bars); const [x, y] = await plan(0.3, 0.3); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 200, { steps: 4 }); const e = await plan(0.5, 0.99); await page.mouse.move(...e); await wait(120); await page.mouse.up(); assert.notEqual(JSON.stringify((await draft()).bars), bars);
  await go('lupe'); assert.equal((await box()).split(' ')[0] === near.split(' ')[0], false);
  const cdp = await page.context().newCDPSession(page); const touch = (type, ...p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([px, py], id) => ({ x: px, y: py, id })) });
  const [c, d] = await plan(0.5, 0.5); const wide = await box(); await touch('touchStart', [c - 20, d]); await touch('touchStart', [c - 20, d], [c + 20, d]); for (const k of [40, 70, 100]) await touch('touchMove', [c - k, d], [c + k, d]); await touch('touchEnd'); assert.notEqual(await box(), wide);
  await go('lupe'); const w2 = await box(); await page.touchscreen.tap(c, d); await page.touchscreen.tap(c, d); assert.notEqual(await box(), w2);
});

test('Regal füllen: tippen, Sammelwörter, Neues, abwählen, umziehen', async t => {
  const { page, go, draft, start, shelf, toast, fits, quiet } = await guide(t); await start(); await go('weiter'); await go('weiter');
  const cur = async () => (await draft()).shelf; const say = async s => { await page.fill('#satz', s); await page.press('#satz', 'Enter'); };
  await say('Getränke, Bratwurst, weiter, Nudeln'); const ids = Object.keys(await cur()); assert.equal(ids.length, 2); assert.match(await toast(), /Eingetragen/);
  assert.deepEqual((await cur())[ids[0]].cats.includes('wasser'), true); assert.equal((await cur())[ids[0]].nur?.wasser, undefined);   // „Getränke“ meint alles, Bratwurst nur die eine
  assert.equal(Object.values((await cur())[ids[0]].nur || {}).filter(x => Object.keys(x).length === 1).length, 1);
  await say('Blubberwumpel'); await page.click('.notice [data-do="dazu"]'); assert.ok(JSON.stringify(await cur()).includes('Blubberwumpel')); await say('Blubberwampel'); await go('unklar-weg'); await say('kein Regal'); await page.waitForSelector('text=Hier steht kein Regal'); await quiet(); await go('kein'); await say('weiter'); await say('und'); await quiet();
  await go('vor', -1); await go('vor', -1); await go('leeres'); await page.locator('.feld', { hasText: 'Abteilung wählen' }).click(); await fits('Abteilungen'); await go('abt', 'obst'); await go('abt', 'brot'); await go('abt', 'brot'); await go('zu');
  await page.locator('.feld', { hasText: 'Obst' }).click(); await fits('Lebensmittel'); const chips = page.locator('.fenster .tog'); const first = await chips.nth(0).innerText();
  await chips.nth(0).click(); assert.equal(Object.keys((await draft()).none).length, 1); await page.waitForSelector(`text=${first} ist heraus`); await chips.nth(0).click(); assert.equal(Object.keys((await draft()).none).length, 0);
  await page.fill('#neu-in', 'zauberfrucht'); assert.equal(await chips.count(), 1); await page.press('#neu-in', 'Enter'); assert.equal(Object.values((await draft()).own)[0], 'obst');
  await go('keine4'); assert.equal(await page.locator('.fenster [aria-pressed="true"]').count(), 0); await go('alle4'); assert.ok(await page.locator('.fenster [aria-pressed="true"]').count() > 5);
  await chips.nth(1).click(); await go('umzug'); await shelf('wl0'); assert.match(await toast(), /steht jetzt/); await page.click('#toast button');
  await page.keyboard.press('Escape'); await go('vor', 1); await go('vor', -1); await page.locator('.feld', { hasText: 'Obst' }).click(); await go('catweg', 'obst'); assert.equal(await page.locator('.fenster').count(), 0);
});

test('Ein Regal in 3D genau anordnen', async t => {
  const { page, go, draft, start } = await guide(t); await start(); await go('weiter'); await go('weiter'); await go('passt'); await go('vor', -1);
  await page.locator('.feld').first().click(); await go('ran3'); await page.waitForSelector('.stage.zoom'); const items = async () => Object.values((await draft()).shelf)[0].items;
  await page.locator('#tray button').first().click(); await page.locator('#tray button').nth(1).click(); const set = await items(); assert.equal(Object.keys(set).length, 2);
  await page.fill('#such', 'milch'); await page.locator('#tray button').first().click(); assert.equal(Object.keys(await items()).length, 3); await go('raus'); assert.equal(Object.keys(await items()).length, 2);
  const it = page.locator('.sh.cur .it:not(.gh)').first(); const b = await it.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  const r = await page.locator('.sh.cur').boundingBox(); const was = JSON.stringify(await items()); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(r.x + r.width * 0.95, r.y + r.height * 0.9, { steps: 5 }); assert.equal(await page.locator('.ghost').count(), 1); await page.mouse.up(); assert.notEqual(JSON.stringify(await items()), was); assert.equal(await page.locator('.ghost').count(), 0);
  await go('leerregal'); assert.deepEqual(await items(), {}); await go('weg'); assert.equal(await page.locator('.stage').count(), 0);
});

test('Abgleich, Standardliste und ihr Rückweg', async t => {
  const { page, go, draft, start, state, toast, tab, quiet } = await guide(t); await start(); await go('weiter'); await go('weiter'); await go('rest'); await quiet(); await go('zum-abgleich'); await go('zurueck'); await page.locator('.feld').first().click(); await go('keine4'); await go('zu'); await go('zum-abgleich');
  await page.click('summary'); await go('einzel'); await go('einzel'); await go('liste');
  await page.fill('#add-name', 'Kokoswasser'); await page.press('#add-name', 'Enter'); assert.ok((await state()).standard.supermarkt.includes('Kokoswasser')); await page.fill('#add-name', 'Kokoswasser'); await page.press('#add-name', 'Enter'); assert.match(await toast(), /steht schon/);
  await go('liste-weg'); assert.match(await toast(), /entfernt/); await page.click('#toast button'); await go('liste-art', 'drogerie'); await go('liste-art', 'supermarkt'); await go('liste-reset'); assert.deepEqual((await state()).standard, {}); await go('liste-zu'); await page.waitForSelector('text=üblichen Artikeln');
  await go('zurueck'); await go('zurueck'); await go('zurueck'); await go('zurueck'); await tab('Märkte'); await page.click('text=Standardliste ansehen'); await go('liste-weg'); await go('liste-zu'); await page.waitForSelector('text=Markt importieren'); assert.ok((await state()).standard.supermarkt);
  await page.click('#tools [data-do="step-back"]'); assert.deepEqual((await state()).standard, {}); assert.ok(await draft());   // Angefangenes bleibt beim Zurücknehmen
});

test('Fehlende Abteilung einplanen', async t => {
  const { page, go, draft, start, quiet } = await guide(t); await start(); await go('weiter'); await go('weiter'); await go('passt'); await go('step', 2);
  await go('rest'); await quiet(); await page.locator('.feld').first().click(); await go('catweg'); await go('zum-abgleich');
  await go('wo'); await page.waitForSelector('text=Mein Vorschlag blinkt'); await go('doch-nicht'); await go('wo'); await go('hier'); assert.ok(Object.keys((await draft()).shelf).length);
  await go('zurueck'); await page.locator('.feld').first().click(); await go('catweg'); await go('zum-abgleich'); await go('gibtsnicht'); assert.ok(Object.keys((await draft()).none).length); await go('weiter'); await go('weg-zeigen'); await go('weg-zeigen');
});

test('Fertigen Markt ändern: gemerkte Plätze und Neues bleiben', async t => {
  const { page, go, state, start, tab, shelf, toast, add, quiet } = await guide(t); await start(); await go('weiter'); await go('weiter'); await go('rest'); await quiet(); await page.locator('.feld').first().click();
  const cat = await page.locator('.fenster [data-do="catweg"]').getAttribute('data-arg'); await page.fill('#neu-in', 'Zauberfrucht'); await page.press('#neu-in', 'Enter'); await page.fill('#neu-in', 'Zahnpasta'); await page.press('#neu-in', 'Enter'); await go('zu'); await go('zum-abgleich'); await go('weiter'); await go('fertig');
  let s = await state(); const [m] = s.stores; const key = Object.keys(s.learned)[0]; assert.equal(s.learned[key], cat); assert.equal(s.freq[key].name, 'Zauberfrucht'); assert.ok(Object.values(m.places).some(p => p.endsWith(`/${cat}`)));   // Zahnpasta steht nur hier dort
  // Von Hand gemerkter Platz
  const other = m.shelves.find(x => x.cats.length && !x.cats.includes('brot')); await page.evaluate(([id, seg]) => { const k = 'laufliste.v1'; const v = JSON.parse(localStorage[k]); v.stores.find(x => x.id === id).places.handseife = seg; localStorage[k] = JSON.stringify(v); }, [m.id, `${other.id}/${other.cats[0]}`]); await page.reload();
  await tab('Märkte'); await page.click('text=Mit Leitfaden ändern'); await shelf('wr0'); await page.waitForSelector('text=Regal fertig'); await go('regal-zu'); await go('step', 0); await page.fill('#name', 'Umbenannt');
  await go('step', 4); await go('fertig'); assert.match(await toast(), /Umbenannt ist geändert/); s = await state(); assert.deepEqual([s.stores.length, s.stores[0].id, s.stores[0].name, s.stores[0].places.handseife], [1, m.id, 'Umbenannt', `${other.id}/${other.cats[0]}`]);
  await tab('Liste'); await add('Zauberfrucht'); assert.equal((await state()).items[0].cat, cat);
  // Von Hand umgestellt passt er nicht mehr zum Leitfaden
  await page.evaluate(() => { const k = 'laufliste.v1'; const v = JSON.parse(localStorage[k]); v.stores[0].shelves.pop(); localStorage[k] = JSON.stringify(v); }); await page.reload(); await tab('Märkte'); assert.equal(await page.locator('text=Mit Leitfaden ändern').count(), 0);
});

test('Handy: Zurück-Taste, Sprache und eine Datei zwischendurch', async t => {
  const { page, go, draft, start, tab, calls } = await guide(t, { native: true, speech: true }); await start(); const back = () => page.evaluate(() => window.pressBack());
  await go('art', 'discounter'); await go('weiter'); await back(); assert.equal(await page.locator('.voll').count(), 1); await go('weiter');   // erst die Auswahl der Reihen
  await page.evaluate(() => { window.said = 'Nudeln und Reis'; }); await go('hoeren'); await page.waitForSelector('#toast >> text=Eingetragen'); assert.equal((await calls('hören'))[0][1].prompt, 'Was steht hier?'); assert.ok(Object.values((await draft()).shelf)[0].cats.includes('pasta'));
  await page.locator('.feld').first().click(); await back(); assert.equal(await page.locator('.fenster').count(), 0); await back(); await back(); assert.equal(await page.locator('.leit').count(), 1); await back(); assert.equal(await page.locator('.leit').count(), 0);
  await page.click('text=Standardliste ansehen'); await back(); await page.click('text=Weitermachen');
  await page.evaluate(() => window.openFile({ text: '{"laufliste":"kaputt"' })); await wait(100); assert.equal(await page.locator('.leit').count(), 1); await go('step', 0); await back(); await tab('Liste');
});

test('Ohne Spracherkennung hilft die Tastatur, und alles passt auch in groß', async t => {
  const { page, go, start, fits, state } = await guide(t); await page.click('[data-do="settings"]'); for (let i = 0; i < 2; i++) await page.locator('#sheet [data-do*="size"]').last().click(); assert.ok((await state()).opts.size > 100); await page.keyboard.press('Escape');
  await start(); await go('weiter'); const w = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert.ok(w); await fits('Reihen in groß');
  await go('weiter'); await go('hoeren'); await page.waitForSelector('text=Mikrofon deiner Tastatur'); const id = await page.locator('.leit [data-tap] [data-shelf="wl0"]').first().boundingBox(); await page.mouse.click(id.x + id.width / 2, id.y + id.height / 2); await page.waitForSelector('h2:has-text("Linke Wand")');
});

test('Weniger Wandregale: ihre Abteilungen ziehen um, nichts geht verloren', async t => {
  const { go, draft, start, quiet, page } = await guide(t); await start(); await go('weiter'); await go('weiter'); await go('rest'); await quiet();
  const cats = async () => [...new Set(Object.entries((await draft()).shelf).flatMap(([, s]) => s.cats))].sort(); const all = await cats(); const count = async () => (await page.locator('.map [data-shelf^="wl"]').count());
  await go('zurueck'); await go('wand'); const n = await count(); await go('wl-'); assert.ok(await count() < n); assert.deepEqual(await cats(), all);
});
