import test from 'node:test';
import { open, assert } from './helper.js';

const SCREENS = [['kleines Handy', 320, 568], ['übliches Handy', 393, 852], ['großes Handy', 480, 1040], ['Handy quer', 852, 393], ['Tablet', 820, 1180], ['Tablet quer', 1280, 800]];
const VIEWS = ['Liste', 'Inventar', 'Märkte', 'Rezepte', 'Kochen', 'Historie'];

for (const [name, width, height] of SCREENS) test(`${name}, ${width} x ${height}: nichts ragt heraus, alles lässt sich bedienen`, async t => {
  const { page, tab } = await open(t, { width, height });
  const fits = what => page.evaluate(() => document.documentElement.scrollWidth - innerWidth).then(over => assert.ok(over <= 0, `${what} ist ${over} Punkte zu breit`));
  for (const view of VIEWS) {
    await tab(view); await fits(view);
    const bar = await page.locator('nav.tabs').boundingBox(); assert.ok(bar.y >= 0 && bar.y + bar.height <= height + 1, `${view}: Leiste unten ist sichtbar`);
  }
  await tab('Liste'); await page.click('[data-do=settings]'); const foot = await page.locator('#sheet [data-do=close]').first().boundingBox(); assert.ok(foot.y >= 0 && foot.x + foot.width <= width, 'Fenster lässt sich schließen'); await page.click('#sheet [data-do=close]');
  await page.click('text=Einkauf starten'); await fits('Einkauf'); await page.waitForTimeout(100);
  const at = await page.evaluate(() => { const tick = document.querySelector('.walk .next .tick'); const r = tick.getBoundingClientRect(); const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]; return { x, y, free: tick.contains(document.elementFromPoint(x, y)) }; });
  assert.ok(at.free, 'der nächste Artikel ist ohne Scrollen zu sehen'); await page.mouse.click(at.x, at.y); assert.equal(await page.locator('.tick[aria-checked=true]').count(), 1);
  await page.click('.end'); await page.click('text=Nein danke');
});

for (const [name, width, height] of [['Handy', 393, 852], ['Handy quer', 852, 393], ['Tablet quer', 1280, 800]]) test(`${name}: Was die Tastatur im Einkauf ansteuert, liegt nie unter dem Plan`, async t => {
  const { page } = await open(t, { width, height });
  const padding = () => page.evaluate(() => document.documentElement.style.scrollPadding);
  const hidden = () => page.evaluate(() => {
    scrollTo(0, document.body.scrollHeight); const box = s => document.querySelector(s).getBoundingClientRect();
    return [...document.querySelectorAll('.walk .tick')].reverse().filter(tick => { tick.focus(); const r = tick.getBoundingClientRect(); return r.top < box('.dock').bottom || r.bottom > box('.finish').top; }).map(tick => tick.textContent);
  });
  await page.click('text=Einkauf starten'); await page.waitForFunction(() => document.documentElement.style.scrollPadding);
  assert.deepEqual(await hidden(), []);
  const before = await padding(); await page.click('.sizer'); await page.waitForTimeout(100);
  if (height > 480) assert.notEqual(await padding(), before, 'der andere Plan ist anders hoch'); assert.deepEqual(await hidden(), []);
  await page.click('[data-do=leave]'); await page.waitForFunction(() => !document.documentElement.style.scrollPadding);
});
