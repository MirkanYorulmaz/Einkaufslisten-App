import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { open, assert, wait } from './helper.js';

const button = (page, text) => page.locator(`.choice button:text-is("${text}")`);

test('Markt als Datei senden und speichern', async t => {
  const { page, tab, calls, foot, toast } = await open(t, { native: true });
  await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); await page.click('text=Andere App wählen');
  const sent = (await calls('send')).map(c => c[1]); assert.deepEqual(sent.map(o => [o.name, o.whatsapp]), [['Laufliste-Markt-Lidl-Neukoelln.json', true], ['Laufliste-Markt-Lidl-Neukoelln.json', false]]); assert.match(JSON.parse(sent[0].text).inhalt, /LL1:/);
  await page.evaluate(() => { window.saveCancelled = true; }); await page.click('[data-do=save-file]'); assert.equal(await toast(), ''); await page.evaluate(() => { window.saveCancelled = false; }); await page.click('[data-do=save-file]'); assert.match(await toast(), /gespeichert/);
  await page.evaluate(() => { window.sendFails = true; }); await foot(); assert.match(await toast(), /Senden hat nicht geklappt/); await page.click('[data-do=save-file]'); assert.match(await toast(), /Speichern hat nicht/);
});

test('Datei antippen öffnet die App mit dem Markt: beide behalten oder ersetzen', async t => {
  const a = await open(t, { native: true }); await a.tab('Märkte'); await a.page.click('[data-do=share-market]'); await a.foot(); const { text } = (await a.calls('send'))[0][1];
  const { page, foot, state, toast, isOpen, tab } = await open(t, { native: true, demo: false, file: { text } }); await page.waitForSelector('#load-run');
  assert.equal(await page.locator('.twin').count(), 0); await foot(); assert.deepEqual((await state()).stores.map(m => m.name), ['Lidl Neukölln']); assert.match(await toast(), /hinzugefügt/);
  const { id } = (await state()).stores[0]; await page.click('[data-do=edit-market]'); await page.evaluate(x => window.openFile({ text: x }), text); assert.equal(await page.locator('#plan').count(), 0);
  await button(page, 'Meinen ersetzen').click(); await button(page, 'Beide behalten').click(); await button(page, 'Meinen ersetzen').click(); assert.equal(await page.innerText('#load-run'), 'Übernehmen'); await foot();
  assert.deepEqual((await state()).stores.map(m => m.id), [id]); assert.match(await toast(), /ersetzt/);
  await page.evaluate(x => window.openFile({ text: x }), text); await foot(); assert.deepEqual((await state()).stores.map(m => m.name), ['Lidl Neukölln', 'Lidl Neukölln (2)']);
  await tab('Märkte'); await page.click('text=Alle Märkte teilen'); await foot(); const both = (await page.evaluate(() => window.calls.filter(c => c[0] === 'send').at(-1)))[1].text;
  await page.click('[data-do=close]'); await page.evaluate(x => window.openFile({ text: x.replace(/\."$/m, '"') }), both); assert.match(await toast(), /beschädigt und fehlt/); await page.click('#sheet .line[data-do=close]');
  for (const [file, say] of [[{ text: 'Hallo' }, /nichts, was/], [{ text: 'LL1:abc.' }, /beschädigt/], [{ failed: true }, /nicht öffnen/]]) { await page.evaluate(f => window.openFile(f), file); assert.match(await toast(), say); assert.equal(await isOpen(), false); }
});

test('Im Browser: Datei herunterladen und auswählen', async t => {
  const { page, tab, foot, state, toast } = await open(t); await tab('Märkte'); await page.click('[data-do=share-market]'); await foot(); assert.match(await toast(), /installierten App/);
  const [down] = await Promise.all([page.waitForEvent('download'), page.click('[data-do=save-file]')]); assert.equal(down.suggestedFilename(), 'Laufliste-Markt-Lidl-Neukoelln.json'); const buffer = await readFile(await down.path());
  await page.click('[data-do=close]'); await page.click('text=Markt importieren');
  const pick = async file => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-do=pick-file]')]); await c.setFiles(file); await wait(80); };
  await pick([]); await pick({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.alloc(2100000, 'a') }); assert.match(await toast(), /nichts, was/);
  await pick({ name: 'x.json', mimeType: 'application/json', buffer }); await foot(); assert.equal((await state()).stores.length, 2);
});
