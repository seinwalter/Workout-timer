import { extract } from './extract.js';
import { change, load, makeItem, addItem, setPrice, parsePrice, curOf, baseOf, isAmazon, isClothing, pricedBy, hostOf } from './lib.js';

const say = m => chrome.storage.session.set({ say: { ...m, at: Date.now() } });
const read = async tabId => (await chrome.scripting.executeScript({ target: { tabId }, func: extract }))[0]?.result;
const wait = ms => new Promise(r => setTimeout(r, ms));

// Walmart, GU and H&M finish drawing after Chrome says the page is loaded, and can briefly show the last product's
// price under the new address. Trust a price once two readings in a row agree.
async function settled(tabId) {
  let last = '';
  for (let n = 0; n < 6; n++) {
    await wait(700);
    const r = await read(tabId), now = r?.price ? [r.url, r.name, r.price].join('|') : '';
    if (now && now === last) return r;
    last = now;
  }
  return null;
}

async function save(tabId, force) {
  let r;
  try { r = await read(tabId); } catch { return say({ kind: 'blocked' }); }
  if (!r || (!force && !(r.product && (r.price || r.asin)))) return say({ kind: 'none', tabId });
  const res = await change(d => addItem(d, makeItem(r)));
  await say({ kind: 'saved', ...res });
  badge();
}

// Price check: only when you open a page you already saved, on a store you allowed.
async function watch(tabId, url) {
  let base;
  try { base = baseOf(url); } catch { return; }
  const amazon = isAmazon(hostOf(url)), mine = (await load()).items;
  if (!mine.some(i => amazon ? i.asin : baseOf(i.url) === base)) return;
  let r;
  try { r = await (isClothing(hostOf(url)) ? settled : read)(tabId); } catch { return; }
  const price = parsePrice(r?.price);
  if (!r || !(price || r.product)) return;
  const now = amazon ? 'amazon:' + r.asin : base;
  if (isClothing(hostOf(url)) && baseOf(r.url) !== base) return; // moved on while we waited; the next page gets its own check
  await change(d => {
    for (const i of pricedBy(d.items, now, r.color)) {
      setPrice(i, price, curOf(r.cur, r.price));
      if (/^Amazon item /.test(i.name) && r.name) i.name = r.name.slice(0, 200);
      i.img ||= r.img; i.size ||= r.size; i.color ||= r.color; i.variant ||= r.variant;
    }
  });
  badge();
}

async function badge() {
  const n = (await load()).items.filter(i => i.unseen).length;
  chrome.action.setBadgeBackgroundColor({ color: '#0a6b42' });
  chrome.action.setBadgeText({ text: n ? String(n) : '' });
}

chrome.action.onClicked.addListener(tab => {
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {}); // must come first, while the click still counts
  save(tab.id);
});
chrome.tabs.onUpdated.addListener((id, info, tab) => { if (info.status === 'complete' && tab.url) watch(id, tab.url); });
chrome.runtime.onMessage.addListener((m, sender) => {
  if (sender.id !== chrome.runtime.id || sender.tab) return;
  if (m.do === 'force') save(m.tabId, true);
  if (m.do === 'seen') change(d => d.items.forEach(i => { i.unseen = false; })).then(badge);
});
chrome.runtime.onInstalled.addListener(() => { chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }); badge(); });
chrome.runtime.onStartup.addListener(badge);
