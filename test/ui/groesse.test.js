import test from 'node:test';
import { open, wait, assert } from './helper.js';

const SIZE = '[data-do=size]';
const set = async ({ page }, times, dir = 1) => { await page.click('[data-do=settings]'); for (let i = 0; i < times; i++) await page.click(`${SIZE}[data-arg="${dir}"]`); await page.click('#sheet [data-do=close]'); };
const height = (page, q) => page.evaluate(s => document.querySelector(s).getBoundingClientRect().height, q);

test('Größe: ändert alles gemeinsam, bleibt gespeichert und hat Grenzen', async t => {
  const e = await open(t); const { page, state } = e; const icon = '.items .qty .icon'; const before = await height(page, icon);
  await page.click('[data-do=settings]'); assert.match(await page.innerText('.size'), /100 %/);
  const spot = async () => (await page.locator(`${SIZE}[data-arg="1"]`).boundingBox()).y; const y = await spot();
  for (let i = 0; i < 3; i++) { await page.click(`${SIZE}[data-arg="1"]`); if (i < 1) assert.ok(Math.abs(await spot() - y) < 60, 'der Knopf springt nicht weg'); }
  assert.match(await page.innerText('.size'), /130 %/); assert.ok(await page.isDisabled('[aria-label="Größer"]')); assert.equal((await state()).opts.size, 130);
  await page.click('#sheet [data-do=close]'); assert.ok(Math.abs(await height(page, icon) - before * 1.3) < 1);
  await page.reload(); await page.waitForSelector('nav'); assert.ok(Math.abs(await height(page, icon) - before * 1.3) < 1);
  await set(e, 5, -1); assert.equal((await state()).opts.size, 80); assert.ok(Math.abs(await height(page, icon) - before * 0.8) < 1);
  await page.click('[data-do=settings]'); assert.ok(await page.isDisabled('[aria-label="Kleiner"]'));
  await page.click('[data-do=wipe]'); await page.click('[data-do=confirm-yes]'); assert.equal((await state()).opts.size, 80, 'bleibt beim Zurücksetzen');
});

for (const [name, times, dir] of [['groß', 3, 1], ['klein', 2, -1]]) {
  test(`Größe ${name}: nichts ragt aus dem Bild, die Leiste bleibt unten`, async t => {
    const e = await open(t); const { page } = e; await set(e, times, dir);
    const fits = async where => assert.deepEqual(await page.evaluate(() => {
      const out = [...document.querySelectorAll('#app *, dialog[open] *')].filter(el => !el.closest('.chips, svg')).filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map(el => `${el.tagName}.${el.className}`);
      if (document.scrollingElement.scrollWidth > innerWidth) out.push('Seite'); return out;
    }), [], where);
    for (const tab of ['Liste', 'Inventar', 'Rezepte', 'Kochen', 'Märkte']) {
      await e.tab(tab); await fits(tab); assert.ok(Math.abs(await page.evaluate(() => document.querySelector('.tabs').getBoundingClientRect().bottom - innerHeight)) < 2, tab);
    }
    await page.click('text=Einrichten'); await fits('Einrichten'); await page.click('.bar [data-do=leave]');
    await e.tab('Liste'); await page.click('[data-do=settings]'); await fits('Einstellungen');
    const box = await page.locator('#sheet').boundingBox(); assert.ok(box.y >= 30 && Math.abs(box.y + box.height - 740) < 2, 'Fenster passt in die Höhe');
  });

  test(`Größe ${name}: beim Einkauf steht der nächste Halt unter dem Plan`, async t => {
    const e = await open(t); const { page } = e; await set(e, times, dir); await page.click('#start [data-do=shop]');
    for (let i = 0; i < 4; i++) { await page.locator('.walk .next .line:not(.isdone) .tick').first().evaluate(b => b.click()); await wait(1100); }
    const [next, dock] = await page.evaluate(() => [document.querySelector('.walk .next').getBoundingClientRect().top, document.querySelector('.dock').getBoundingClientRect().bottom]);
    assert.ok(next >= dock && next < 740, `Halt ${next}, Plan bis ${dock}`);
  });

  test(`Größe ${name}: im Plan landet das Regal unter dem Finger, die Lupe folgt ihm`, async t => {
    const e = await open(t); const { page } = e; await set(e, times, dir); await e.tab('Märkte'); await page.click('text=Einrichten');
    const seg = page.locator('#plan [data-seg$="/tk"]'); const middle = async () => { const b = await seg.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const [x, y] = await middle(); await page.mouse.click(x, y); assert.equal(await page.locator('#plan .sel').count(), 1);
    await page.mouse.click(5, 5); await page.click('.lens');
    const free = await page.evaluate(() => { const r = document.querySelector('.editbox').getBoundingClientRect(); for (let v = r.top + 90; v < Math.min(r.bottom, innerHeight) - 5; v += 6) for (let u = r.left + 90; u < r.right - 5; u += 6) if (!document.elementFromPoint(u, v)?.closest('[data-shelf],[data-door],[data-grip]')) return [u, v]; return null; });
    const from = await middle(); await page.mouse.move(...free); await page.mouse.down(); await page.mouse.move(free[0] - 40, free[1] - 20, { steps: 4 }); await page.mouse.up(); const to = await middle();
    assert.ok(Math.abs(from[0] - to[0] - 40) < 2 && Math.abs(from[1] - to[1] - 20) < 2, `${from} nach ${to}`);
  });
}
