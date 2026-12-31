import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync('www/app.css', 'utf8').split('/* ---------- Grundlage')[0];
const looks = [...css.matchAll(/\[data-look=(\w+)\]\{([^}]+)\}/g)].map(([, id, body]) => [id, Object.fromEntries([...body.matchAll(/--([\w-]+):([^;]+)/g)].map(m => [m[1], m[2].trim()]))]);
const light = hex => { const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex; const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Jedes Aussehen steht in der Auswahl und hat alle Farben', () => {
  const app = readFileSync('www/js/app.js', 'utf8').match(/const LOOKS = \[([\s\S]*?)\];/)[1];
  assert.deepEqual([...app.matchAll(/\['(\w+)'/g)].map(m => m[1]).sort(), looks.map(l => l[0]).sort());
  for (const [id, c] of looks) assert.deepEqual(Object.keys(c).sort(), Object.keys(looks[0][1]).sort(), id);
});

test('Schrift ist in jedem Aussehen gut lesbar', () => {
  const pairs = [['on-field', 'field'], ['ink', 'bg'], ['ink', 'card'], ['ink', 'mark'], ['soft', 'bg'], ['on-act', 'act']];
  for (const [id, c] of looks) {
    for (const [a, b] of pairs) assert.ok(contrast(c[a], c[b]) >= 4.5, `${id}: ${a} auf ${b} ${contrast(c[a], c[b]).toFixed(2)}`);
    for (const g of Object.keys(c).filter(k => k.startsWith('g-') && k !== 'g-leer')) assert.ok(contrast(c['shelf-ink'], c[g]) >= 4.5, `${id}: Schrift auf ${g}`);
  }
});

test('Der Haken hebt sich in jedem Aussehen vom Plus ab', () => {
  const hue = hex => { const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex; const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return (Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180 / Math.PI + 360) % 360; };
  for (const [id, c] of looks) {
    const d = Math.abs(hue(c.act) - hue(c.tick)); assert.ok(Math.min(d, 360 - d) >= 60, `${id}: Haken und Plus haben fast dieselbe Farbe`);
    assert.ok(contrast(c['on-tick'], c.tick) >= 3, `${id}: Haken auf seinem Knopf`); assert.ok(contrast(c.tick, c.card) >= 3, `${id}: Haken-Knopf auf der Karte`);
  }
});
