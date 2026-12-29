// Startet die App in einem echten Chrome. Mit { native: true } stehen nachgebaute Android-Module bereit.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { extname, join, normalize, resolve } from 'node:path';
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const ROOT = resolve('www');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
export const KEY = 'laufliste.v1';
let server; let browser; export let base;

before(async () => {
  server = createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname); const file = join(ROOT, path === '/' ? 'index.html' : path);
    try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(path === '/favicon.ico' ? 204 : 404); res.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
});
after(async () => { await browser?.close(); server?.close(); });

function androidMock({ clip, page, saved, broken, speech, file }) {
  const calls = window.calls = []; const log = name => (...a) => { calls.push([name, ...a]); return Promise.resolve(); };
  const back = []; window.pressBack = () => back.forEach(f => f());
  window.pageAnswer = page; window.clipText = clip; window.incoming = file;
  if (saved != null && !localStorage.getItem('laufliste.v1')) localStorage.setItem('laufliste.v1', saved);
  window.Capacitor = { isNativePlatform: () => true, Plugins: {
    Preferences: { get: async ({ key }) => { if (broken === 'read') throw new Error('kaputt'); return { value: localStorage.getItem(key) }; }, set: async ({ key, value }) => { if (broken === 'write') throw new Error('voll'); localStorage.setItem(key, value); }, remove: async ({ key }) => localStorage.removeItem(key) },
    Clipboard: { read: async () => { if (window.clipText == null) throw new Error('leer'); return { type: 'text/plain', value: window.clipText }; } },
    Seite: { get: async o => { calls.push(['http', o]); const a = window.pageAnswer; if (a?.wait) await new Promise(r => setTimeout(r, a.wait)); if (!a || a.fail) throw new Error('offline'); return a; },
      image: async o => { calls.push(['image', o]); const a = window.imageAnswer; if (a?.wait) await new Promise(r => setTimeout(r, a.wait)); if (!a?.data) throw new Error('offline'); return { data: a.data }; } },
    Bon: { read: async o => { calls.push(['bon', o]); const a = window.bonAnswer; if (a?.wait) await new Promise(r => setTimeout(r, a.wait)); if (!a) throw new Error('unlesbar'); return a; } },
    Datei: {
      send: async o => { calls.push(['send', o]); if (window.sendFails) throw new Error('voll'); }, save: async o => { calls.push(['save', o]); if (window.sendFails) throw new Error('voll'); return { saved: !window.saveCancelled }; },
      take: async () => { const a = window.incoming || {}; window.incoming = null; return a; }, addListener: (n, f) => { window.openFile = a => { window.incoming = a; return f(); }; },
    }, KeepAwake: { keepAwake: log('wach'), allowSleep: log('schlaf') },
    SpeechRecognition: { available: async () => ({ available: !!speech }), checkPermissions: async () => ({ speechRecognition: 'prompt' }), requestPermissions: async () => ({ speechRecognition: speech === 'verboten' ? 'denied' : 'granted' }), start: async o => { calls.push(['hören', o]); if (window.said == null) throw new Error(window.sayError || '0'); return { matches: [window.said] }; } },
    App: { addListener: (n, f) => { if (n === 'backButton') back.push(f); }, minimizeApp: log('minimiert') },
  } };
}

export async function open(t, { native = false, state = null, demo = true, width = 360, height = 740, clip = null, page: answer = null, broken = '', speech = null, file = null, permissions = [] } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, locale: 'de-DE', permissions, reducedMotion: 'reduce' });
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });   // auch Verstöße gegen die Schutzregel (CSP)
  const saved = state && (typeof state === 'string' ? state : JSON.stringify(state));
  if (native) await page.addInitScript(androidMock, { clip, page: answer, saved, broken, speech, file });
  else if (saved) await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, saved]);
  const cov = process.env.UI_COVERAGE; if (cov) await page.coverage.startJSCoverage({ resetOnNavigation: false });
  await page.goto(base);
  await page.waitForSelector('h1');
  if (demo && !state) await page.click('text=Beispiel ansehen');
  t.after(async () => {
    if (cov) {
      const result = (await page.coverage.stopJSCoverage()).filter(e => e.url.startsWith(`${base}/js/`)).map(({ url, scriptId, functions }) => ({ url: `file://${ROOT}${new URL(url).pathname}`, scriptId, functions }));
      await mkdir(cov, { recursive: true }); await writeFile(join(cov, `coverage-ui-${randomUUID()}.json`), JSON.stringify({ result }));
    }
    await context.close();
    assert.deepEqual(errors, [], 'Fehler in der Browser-Konsole');
  });
  const ui = {
    page,
    state: () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY),
    names: async () => (await ui.state()).items.map(i => i.name).sort(),
    tab: name => page.click(`nav >> text=${name}`),
    add: async text => { await page.fill('#entry', text); await page.press('#entry', 'Enter'); },
    toast: () => page.innerText('#toast').then(s => s.replace(/\s*\n\s*/g, ' | ')),
    row: name => page.locator('.items li', { has: page.locator(`.name b:text-is("${name}")`) }),
    tick: name => page.locator('.tick', { has: page.locator(`b:text-is("${name}")`) }),
    foot: () => page.click('.sheet-foot .btn:not(.danger):not(.line)'),
    isOpen: () => page.evaluate(() => document.querySelector('#sheet').open),
    calls: name => page.evaluate(n => window.calls.filter(c => c[0] === n), name),
  };
  return ui;
}

export const wait = ms => new Promise(ok => setTimeout(ok, ms));
export { assert };
