import test from 'node:test';
import { open, assert } from './helper.js';

const enter = async (t, o = {}) => { const e = await open(t, { native: true, speech: 'ja', demo: false, ...o }); return { ...e, say: async (text, error) => { await e.page.evaluate(([x, y]) => { window.said = x; window.sayError = y; }, [text, error]); await e.page.click('[data-do=speak]'); } }; };

test('Sprechen: alles Bekannte steht sofort auf der Liste', async t => {
  const e = await enter(t); const { page } = e; await page.waitForSelector('[data-do=speak]'); assert.ok(!(await page.isVisible('.field .icon:not(.mic)')), 'leeres Feld zeigt das Mikrofon');
  await page.fill('#entry', 'M'); assert.ok(!(await page.isVisible('.mic'))); await page.fill('#entry', '');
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
test('Ohne Spracherkennung bleibt das Plus', async t => { const e = await enter(t, { speech: null }); assert.equal(await e.page.locator('.mic').count(), 0); assert.ok(await e.page.isVisible('.field .icon')); });
test('Zwei Wörter ohne Komma: getrennt, mit einem Tipp wieder zusammen', async t => {
  const e = await open(t, { demo: false }); await e.add('Thunfisch Pizza'); assert.deepEqual(await e.names(), ['Pizza', 'Thunfisch']); assert.equal(await e.toast(), 'Thunfisch und Pizza getrennt eingetragen | Zusammenlassen'); await e.page.click('[data-do=toast-undo]'); assert.deepEqual(await e.names(), ['Thunfisch Pizza']);
  await e.tab('Inventar'); await e.page.fill('#stock-entry', 'Milch Brot'); await e.page.press('#stock-entry', 'Enter'); assert.equal((await e.state()).stock.length, 2);
});
