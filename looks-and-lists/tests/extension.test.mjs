// Loads the real extension in Chromium. Playwright can't click a toolbar icon, so saves are started by firing the same event.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import * as p from './pages.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..'), made = [];
async function launch(edit = m => m) {
  const root = mkdtempSync(join(tmpdir(), 'looks-')), ext = join(root, 'ext'); made.push(root);
  cpSync(src, ext, { recursive: true, filter: f => basename(f) !== 'tests' });
  const file = join(ext, 'manifest.json');
  writeFileSync(file, JSON.stringify(edit(JSON.parse(readFileSync(file)))));
  const ctx = await chromium.launchPersistentContext(join(root, 'profile'), { channel: 'chromium', args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  return { ctx, sw, panel: `chrome-extension://${new URL(sw.url()).host}/panel.html` };
}
let ctx, sw, panel, walmartPrice = '24.00', errors = [];
before(async () => {
  // Stands in for the access a toolbar click gives, which a test can't grant
  ({ ctx, sw, panel } = await launch(m => ({ ...m, host_permissions: ['https://*/*'] })));
  await ctx.route('https://**/*', r => {
    const u = r.request().url();
    if (!r.request().isNavigationRequest()) return r.abort();
    const body = u.includes('walmart') ? p.walmart({ price: `<span itemprop="price">$${walmartPrice}</span>` }) : u.includes('gu-global') ? p.gu() : u.includes('hm.com') ? p.hm() : p.amazon;
    return r.fulfill({ contentType: 'text/html', body });
  });
});
after(async () => { await ctx?.close(); made.forEach(d => rmSync(d, { recursive: true, force: true })); });
const items = () => sw.evaluate(async () => (await chrome.storage.local.get('db')).db?.items || []);
async function until(fn) { for (let n = 0; n < 60; n++) { if (await fn()) return; await new Promise(r => setTimeout(r, 200)); } assert.fail('timed out: ' + fn); }

test('the extension as shipped loads and its panel opens without errors', async () => {
  const x = await launch(), tab = await x.ctx.newPage(), bad = [];
  tab.on('pageerror', e => bad.push(e.message));
  await tab.goto(x.panel);
  await tab.getByText('Nothing saved yet').waitFor();
  assert.equal(await x.sw.evaluate(() => chrome.runtime.getManifest().version), JSON.parse(readFileSync(join(src, 'manifest.json'))).version);
  await x.ctx.close();
  assert.deepEqual(bad, []);
});
test('saves from each store into a look and totals it per store', async () => {
  await sw.evaluate(() => chrome.storage.local.set({ db: { items: [], looks: [{ id: 'l1', name: 'Mock look' }], saveTo: 'l1' } }));
  const tab = await ctx.newPage();
  for (const [n, url] of [p.WALMART, p.GU, p.HM, p.AMAZON].entries()) {
    await tab.goto(url); await tab.bringToFront();
    await sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); chrome.action.onClicked.dispatch(t); });
    await until(async () => (await items()).length === n + 1);
  }
  assert.deepEqual((await items()).reverse().map(i => [i.host, i.price, i.size, i.color]), [['www.walmart.com', 24, 'S', 'Navy'], ['www.gu-global.com', 29.9, 'L', 'NAVY'], ['www2.hm.com', 27.99, 'L', 'Light blue'], ['www.amazon.com', 12.34, 'Large', 'Tan']]);
  const side = await ctx.newPage(); side.on('pageerror', e => errors.push(e.message));
  await side.setViewportSize({ width: 380, height: 760 });
  await side.goto(panel); await side.locator('.item').first().waitFor(); // the last save opens the Items tab first
  await side.locator('#vLooks').click(); await side.locator('.stores').waitFor();
  assert.deepEqual(await side.locator('.stores li').allInnerTexts().then(a => a.map(t => t.replace(/\s+/g, ' ')).sort()), ['Amazon, 1 item $12.34', 'GU, 1 item $29.90', 'H&M, 1 item $27.99', 'Walmart, 1 item $24.00']);
  assert.equal(await side.locator('.lh b').innerText(), '$94.23');
  if (process.env.SHOT) await side.screenshot({ path: process.env.SHOT });
  assert.deepEqual(errors, []);
});
test('opening a saved page again picks up a price drop', async () => {
  walmartPrice = '18.00';
  const tab = await ctx.newPage(); await tab.goto('https://www.walmart.com/ip/1001');
  await until(async () => (await items()).find(i => i.host === 'www.walmart.com').price === 18);
});
