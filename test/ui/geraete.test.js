import test from 'node:test';
import { open, assert } from './helper.js';

const SCREENS = [['kleines Handy', 320, 568], ['übliches Handy', 393, 852], ['großes Handy', 480, 1040], ['Handy quer', 852, 393], ['Tablet', 820, 1180]];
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
