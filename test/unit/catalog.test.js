import test from 'node:test';
import assert from 'node:assert/strict';
import { catsWith } from '../../www/js/catalog.js';

const ids = (...a) => [...catsWith(...a).keys()];

test('Ein Artikel führt zu seiner Abteilung', () => {
  assert.deepEqual([...catsWith('mehl')], [['backen', 'Mehl']]);
  assert.deepEqual(ids('Zucker'), ['backen']);
  assert.deepEqual(ids('Dinkelmehl'), ['backen']);
  assert.ok(ids('zuc').includes('backen') && ids('zuc').includes('gemuese'));
  assert.deepEqual(ids('Mehl', { mehl: 'eigen1' }), ['eigen1']);
  for (const x of ['', ' ', 'm', 'getränkexyz', 'constructor']) assert.deepEqual(ids(x), []);
});
