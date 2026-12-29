import test from 'node:test';
import { open, assert } from './helper.js';

const enter = async (t, o) => { const e = await open(t, o); await e.tab('Inventar'); const { page } = e;
  return { ...e, count: () => page.innerText('#stock-count'), put: async text => { await page.fill('#stock-entry', text); await page.press('#stock-entry', 'Enter'); },
    need: n => page.locator('.stock li', { has: page.locator(`b:text-is("${n}")`) }).locator('.tick'), dots: n => page.click(`[aria-label="${n} bearbeiten"]`), stock: async () => (await e.state()).stock }; };

test('Leeres Inventar: Typisches antippen, wieder abwählen', async t => {
  const e = await enter(t, { demo: false }); const { page } = e; assert.match(await page.innerText('#stock'), /Was soll nie ausgehen/);
  await page.click('text=Typisches auswählen'); await page.click('.chip >> text=Toilettenpapier'); await page.click('.chip >> text=Kaffee >> nth=0'); await page.click('.chip[data-arg=Kaffee], .chip[data-arg=Kaffeefilter][aria-pressed=true]');
  assert.equal((await e.stock()).length, 1); await e.foot(); assert.equal(await page.locator('.stock li').count(), 1); assert.match(await e.count(), /Tippe an, was fehlt/);
});
test('Was fehlt, steht auf der Liste und ist nach dem Einkauf wieder da', async t => {
  const e = await enter(t); const { page } = e; assert.equal(await e.count(), '3 von 17 fehlen und stehen auf der Liste');
  await e.need('Zahnpasta').click(); assert.equal(await e.need('Zahnpasta').getAttribute('aria-pressed'), 'true'); assert.match(await e.need('Zahnpasta').innerText(), /Fehlt, steht auf der Liste/); assert.ok((await e.names()).includes('Zahnpasta'));
  await e.need('Zahnpasta').click(); assert.ok(!(await e.names()).includes('Zahnpasta')); assert.equal(await e.toast(), 'Zahnpasta von der Liste genommen | Rückgängig'); await page.click('[data-do=toast-undo]'); assert.ok((await e.names()).includes('Zahnpasta'));
  await e.tab('Liste'); await page.click('[data-do=shop]'); await e.tick('Zahnpasta').click(); await page.click('.bar [data-do=leave]'); await e.tab('Inventar'); assert.match(await e.need('Zahnpasta').innerText(), /Liegt schon im Wagen/);
  await e.tab('Liste'); await page.click('.both [data-do=finish]'); await page.click('text=Nein danke'); await e.tab('Inventar'); assert.equal(await e.need('Zahnpasta').innerText(), 'Zahnpasta');
});
test('Suchen und ergänzen im selben Feld', async t => {
  const e = await enter(t); const { page } = e;
  await page.fill('#stock-entry', 'spül'); assert.equal(await page.locator('.stock li').count(), 1); assert.ok(await page.locator('#stock-chips .chip').count() > 1); assert.equal(await page.locator('#stock-chips [data-arg=Spülmittel]').count(), 0);
  await page.click('#stock-chips >> text=Spülmaschinentabs'); assert.equal(await e.toast(), 'Spülmaschinentabs aufgenommen | Fehlt gerade'); assert.equal(await page.inputValue('#stock-entry'), '');
  await page.click('[data-do=toast-undo]'); assert.ok((await e.names()).includes('Spülmaschinentabs'));
  await e.put('Reis'); assert.match(await e.toast(), /schon im Inventar/); await e.put('Reis, Mehl'); assert.match(await e.toast(), /Alles davon/); await e.put('Essig, Alufolie'); assert.match(await e.toast(), /^2 Sachen aufgenommen/);
  await page.fill('#stock-entry', 'Zorbfix'); assert.match(await page.innerText('#stock'), /Noch nicht im Inventar/); await e.put('  '); assert.equal((await e.stock()).length, 20);
});
test('Tippfehler und Unbekanntes', async t => {
  const e = await enter(t, { demo: false }); const { page } = e;
  await e.put('Kafee'); assert.equal(await e.toast(), '„Kafee“ als Kaffee aufgenommen | So lassen'); await page.click('[data-do=toast-undo]'); assert.deepEqual((await e.stock()).map(v => v.name), ['Kafee']);
  await e.put('Waschmitel, Shampo'); assert.match(await e.toast(), /2 Schreibweisen/);
  await e.put('Zorbfix'); assert.match(await page.innerText('.sheet-head'), /Wo gehört Zorbfix hin/); await page.fill('#custom-name', 'Hobbyraum'); await page.click('#custom-add'); await page.click('.face[data-arg=werkzeug]'); await page.click('#pic-ok'); assert.equal(await e.toast(), 'Zorbfix aufgenommen unter Hobbyraum | Fehlt gerade'); await page.click('[data-do=toast-undo]'); assert.ok((await e.names()).includes('Zorbfix')); assert.match(await page.innerText('#stock'), /Hobbyraum/);
  await e.put('Quaxi, Blorbi'); assert.match(await e.toast(), /2 Sachen kennen|2 Sachen kennt/); await page.click('[data-do=toast-undo]'); assert.ok(await e.isOpen());
});
test('Bearbeiten: Kaufmenge, Name, Abteilung, Entfernen', async t => {
  const e = await enter(t); const { page } = e; await e.dots('Batterien');
  await page.fill('#amount0', 'viele'); await e.foot(); assert.match(await e.toast(), /Menge als Zahl/); await page.click('[data-do=stock-cat]'); assert.ok(await page.isVisible('#amount0'));
  await page.fill('#amount0', '4'); await page.click('[aria-label=Mehr]'); await page.click('[aria-label=Mehr]'); await page.click('[aria-label=Weniger]'); await page.fill('#stock-name', 'Akkus');
  await page.click('[data-do=stock-cat]'); await page.click('.cat[data-arg=aktion]'); await e.foot(); assert.match(await e.need('Akkus').innerText(), /Du kaufst 5/);
  await e.need('Akkus').click(); const i = (await e.state()).items.find(x => x.name === 'Akkus'); assert.deepEqual([i.cat, i.parts[0].n], ['aktion', 5]); assert.match(await e.need('Akkus').innerText(), /Liste: 5/);
  await e.dots('Akkus'); await page.fill('#amount0', ''); await page.click('[data-do=stock-remove]'); assert.equal((await e.stock()).length, 16); await page.click('[data-do=toast-undo]'); assert.equal((await e.stock()).length, 17);
});
test('Ganze Liste ins Inventar einfügen', async t => {
  const e = await enter(t); const { page } = e; await page.click('[data-arg=inventar][data-do=paste]'); assert.match(await page.innerText('.sheet-head'), /Ins Inventar/);
  await page.fill('#paste-text', 'Reis\n2 Shampoo\nZorbfix'); assert.equal(await page.innerText('#paste-add'), '3 Artikel aufnehmen'); await page.click('[data-do=paste-pick]'); await page.click('.cat[data-arg=drogerie]'); await e.foot();
  assert.equal(await e.toast(), '2 Artikel aufgenommen, 1 war schon da'); assert.deepEqual((await e.stock()).slice(-2).map(v => [v.name, v.n, v.cat]), [['Shampoo', 2, 'drogerie'], ['Zorbfix', null, 'drogerie']]); assert.equal((await e.names()).length, 16);
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text', 'Reis\nMehl'); document.querySelector('#stock-entry').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await e.foot(); assert.match(await e.toast(), /Alles davon/);
  await e.tab('Liste'); await page.click('[data-do=paste]'); assert.match(await page.innerText('.sheet-head'), /Liste einfügen/);
});
test('Artikel aus der Liste ins Inventar aufnehmen', async t => {
  const e = await open(t); const { page } = e; await page.click('.name >> text=Mineralwasser'); const sw = page.locator('[data-do=item-stock]'); assert.equal(await sw.getAttribute('aria-checked'), 'false');
  await sw.click(); assert.equal(await sw.getAttribute('aria-checked'), 'true'); const v = (await e.state()).stock.at(-1); assert.deepEqual([v.name, v.n, v.cat], ['Mineralwasser', 6, 'wasser']);
  await sw.click(); assert.equal((await e.state()).stock.length, 17); await page.fill('#amount0', 'viele'); await sw.click(); assert.match(await e.toast(), /Menge als Zahl/);
});
test('Rezept: Vorhandenes auf einmal abwählen', async t => {
  const e = await open(t); const { page } = e; await e.tab('Rezepte'); await page.click('.card .open >> text=Pfannkuchen'); assert.equal(await page.locator('#sheet .note').count(), 4, 'Milch steht auf der Liste, ist also nicht zu Hause');
  assert.match(await page.innerText('.sheet-body'), /5 von 5/); await page.click('[data-do=ing-home]'); assert.match(await page.innerText('.sheet-body'), /1 von 5/); assert.equal(await page.locator('[data-do=ing-home]').count(), 0);
});
test('Nach dem Kochen Leeres antippen, Rezeptzutaten bleiben stehen', async t => {
  const e = await open(t); const { page } = e; await e.tab('Kochen'); await page.click('text=Pfannkuchen'); for (let i = 0; i < 3; i++) await page.click(`.step >> nth=${i}`);
  assert.match(await page.innerText('main'), /Ist etwas leer geworden/); await page.click('.chip >> text=Eier'); assert.ok((await e.names()).includes('Eier')); assert.equal(await page.locator('.chip >> text=Eier').getAttribute('aria-pressed'), 'true');
  await page.click('.chip >> text=Eier'); assert.ok(!(await e.names()).includes('Eier')); await page.click('[data-do=cook-close].wide');
  await page.click('text=Rote Linsensuppe'); const n = await page.locator('.step').count(); for (let i = 0; i < n; i++) await page.click(`.step >> nth=${i}`);
  await page.click('.chip >> text=Rote Linsen'); assert.match(await e.toast(), /bleibt auf der Liste, ein Rezept braucht es/);
});
test('Schmaler Bildschirm: fünf Bereiche passen, nichts läuft über', async t => {
  const e = await enter(t, { width: 320 }); const { page } = e; await e.put(`Extralanger${'n'.repeat(60)}ame`); await page.click('[data-do=close]');
  for (const v of ['Liste', 'Inventar', 'Rezepte', 'Märkte', 'Kochen']) { await e.tab(v); assert.deepEqual(await e.page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('.tabs button')].every(b => b.scrollWidth <= b.clientWidth)]), [true, true], v); }
});
test('Abteilung schon beim Eintippen wählen', async t => {
  const e = await enter(t, { demo: false }); const { page } = e; const card = () => page.innerText('#stock-new').then(s => s.replace(/\s*\n\s*/g, ' | '));
  await page.fill('#stock-entry', 'Z'); assert.ok(!(await page.isVisible('#stock-new'))); await page.fill('#stock-entry', 'Tee'); assert.equal(await card(), 'Tee | Kommt zu Kaffee & Tee');
  await page.fill('#stock-entry', 'Reis, 2 Zorbfix'); assert.equal(await card(), 'Zorbfix | Abteilung wählen'); await page.click('[data-do=stock-new-cat]'); await page.click('[data-do=close]'); assert.equal(await page.inputValue('#stock-entry'), 'Reis, 2 Zorbfix'); assert.equal(await page.locator('.stock li').count(), 0);
  await page.click('[data-do=stock-new-cat]'); await page.click('.cat[data-arg=drogerie]'); await page.keyboard.press('Escape'); assert.deepEqual((await e.stock()).map(v => [v.name, v.cat, v.n]), [['Reis', 'pasta', null], ['Zorbfix', 'drogerie', 2]]); assert.equal(await page.inputValue('#stock-entry'), '');
  await page.fill('#stock-entry', 'Zorbfix'); assert.ok(!(await page.isVisible('#stock-new')), 'schon vorhanden');
  await page.fill('#stock-entry', 'Kafee'); assert.match(await card(), /^Kaffee/); await page.click('[data-do=stock-new-cat]'); await page.fill('#custom-name', 'Büro'); await page.click('#custom-add'); await page.click('[data-do=toast-undo]');
  const s = await e.state(); assert.deepEqual([s.stock.at(-1).name, s.stock.at(-1).cat], ['Kafee', s.custom[0].id]);
  await page.fill('#stock-entry', 'Seife'); await page.click('[data-do=stock-new-cat]'); assert.equal(await page.locator('.cat[aria-pressed=true]').getAttribute('data-arg'), 'drogerie'); await page.click('.cat[data-arg=haushalt]'); assert.equal(await e.toast(), 'Seife aufgenommen unter Haushalt & Putzen | Fehlt gerade');
});
test('Von der Liste aus etwas aus dem Inventar holen', async t => {
  const e = await open(t); const { page } = e; const chip = n => page.locator(`#sheet .chip:has-text("${n}")`);
  await page.click('text=Aus dem Inventar'); assert.equal(await page.locator('#sheet .chip').count(), 17); assert.equal(await page.locator('#sheet .chip.on').count(), 3);
  await chip('Zahnpasta').click(); assert.equal(await chip('Zahnpasta').getAttribute('aria-pressed'), 'true'); assert.ok((await e.names()).includes('Zahnpasta'));
  await chip('Zahnpasta').click(); assert.ok(!(await e.names()).includes('Zahnpasta')); await page.click('[data-do=toast-undo]'); assert.equal(await chip('Zahnpasta').getAttribute('aria-pressed'), 'true');
  await e.foot(); assert.equal(await e.isOpen(), false); assert.equal(await e.row('Zahnpasta').count(), 1);
  await page.fill('#entry', 'Mil'); assert.equal(await page.locator('[data-do=from-stock]').count(), 0);
  const leer = await open(t, { demo: false }); await leer.page.click('text=Aus dem Inventar'); await leer.page.click('text=Inventar füllen'); assert.equal(await leer.page.innerText('h1'), 'Inventar');
});
