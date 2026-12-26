import test from 'node:test';
import { open, assert } from './helper.js';

const enter = async (t, o = {}) => { const e = await open(t, { native: true, speech: 'ja', demo: false, ...o }); return { ...e, say: async (text, error) => { await e.page.evaluate(([x, y]) => { window.said = x; window.sayError = y; }, [text, error]); await e.page.click('[data-do=speak]'); } }; };

test('Sprechen: alles Bekannte steht sofort auf der Liste', async t => {
  const e = await enter(t); const { page } = e; await page.waitForSelector('[data-do=speak]'); assert.equal(await page.locator('.field .icon:visible').count(), 2, 'Mikrofon und Plus');
  await e.say('zwei Milch, Brot und Käse'); await page.waitForSelector('.items li'); assert.deepEqual(await e.names(), ['Brot', 'Käse', 'Milch']); assert.equal(await e.toast(), 'Milch, Brot, Käse eingetragen | Rückgängig'); assert.equal((await e.calls('hören'))[0][1].language, 'de-DE');
  await page.click('[data-do=toast-undo]'); assert.deepEqual(await e.names(), []); await e.say('Milch Brot Käse Butter'); await page.waitForSelector('.items li'); assert.match(await e.toast(), /^4 Artikel/);
});
test('Sprechen: Unsicheres wird erst gezeigt, auch im Inventar', async t => {
  const e = await enter(t); const { page } = e; await e.say('Milch Zorbfix'); await page.waitForSelector('#paste-text'); assert.equal(await page.inputValue('#paste-text'), 'Milch\nZorbfix'); assert.match(await page.innerText('#paste-out'), /Kurz prüfen/); await e.foot(); assert.deepEqual(await e.names(), ['Milch', 'Zorbfix']);
  await e.tab('Inventar'); await e.say('Klopapier Seife'); await page.waitForSelector('.stock li'); assert.equal((await e.state()).stock.length, 2); assert.match(await e.toast(), /aufgenommen/); await e.say('Quaxi'); await page.waitForSelector('#paste-text'); assert.match(await page.innerText('.sheet-head'), /Inventar/);
});
test('Sprechen: abgebrochen, nichts verstanden, Störung, ohne Erlaubnis', async t => {
  const e = await enter(t); const { page } = e; await e.say(null, '0'); await page.waitForTimeout(100); assert.equal(await e.toast(), ''); await e.say('ähm'); await page.waitForSelector('#toast >> text=nicht verstanden'); await e.say(null, 'Network error'); await page.waitForSelector('#toast >> text=nicht geklappt');
  const no = await enter(t, { speech: 'verboten' }); await no.say('Milch'); await no.page.waitForSelector('#toast >> text=braucht die App das Mikrofon'); assert.equal((await no.calls('hören')).length, 0);
});
test('Ohne Spracherkennung und in der Vorschau hilft das Mikrofon der Tastatur', async t => {
  for (const o of [{ speech: null }, { native: false }]) { const e = await enter(t, o); const { page } = e; const focus = () => page.evaluate(() => document.activeElement.id); await page.click('.mic'); assert.match(await page.innerText('#say'), /Mikrofon deiner Tastatur/); await page.keyboard.type('M'); assert.ok(!(await page.isVisible('#say'))); assert.equal(await focus(), 'entry'); await e.tab('Inventar'); await page.click('.mic'); assert.equal(await focus(), 'stock-entry'); }
});
test('Plus: leeres Feld erklärt sich, sonst bleibt die Tastatur offen', async t => {
  const e = await open(t); const { page } = e; const focus = () => page.evaluate(() => document.activeElement.id);
  for (const [tab, id] of [['Liste', 'entry'], ['Inventar', 'stock-entry']]) { await e.tab(tab); const plus = '.field .icon:not(.mic)'; await page.tap(plus); assert.match(await page.innerText('#say'), /zuerst, was du brauchst/); assert.equal(await focus(), id); await page.fill(`#${id}`, 'Papaya'); await page.tap(plus); assert.equal(await page.inputValue(`#${id}`), ''); assert.equal(await focus(), id); }
  const s = await e.state(); assert.ok(s.items.some(i => i.name === 'Papaya') && s.stock.some(v => v.name === 'Papaya'));
});
test('Zwei Wörter ohne Komma: getrennt, mit einem Tipp wieder zusammen', async t => {
  const e = await open(t, { demo: false }); await e.add('Thunfisch Pizza'); assert.deepEqual(await e.names(), ['Pizza', 'Thunfisch']); assert.equal(await e.toast(), 'Thunfisch und Pizza getrennt eingetragen | Zusammenlassen'); await e.page.click('[data-do=toast-undo]'); assert.deepEqual(await e.names(), ['Thunfisch Pizza']);
  await e.tab('Inventar'); await e.page.fill('#stock-entry', 'Milch Brot'); await e.page.press('#stock-entry', 'Enter'); assert.equal((await e.state()).stock.length, 2);
});
