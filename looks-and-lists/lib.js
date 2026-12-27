// Shared by the background worker and the side panel.
export const isAmazon = host => /(^|\.)amazon\.com$/.test(host);
export const asinOf = url => ((String(url).match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?=[/?#]|$)/i) || [])[1] || '').toUpperCase();
export const uid = () => crypto.randomUUID().slice(0, 8);
export const hostOf = url => { try { return new URL(url).hostname; } catch { return ''; } };
export const shortHost = h => h.replace(/^www\./, '');
const NAMES = { 'www.walmart.com': 'Walmart', 'www.gu-global.com': 'GU', 'www2.hm.com': 'H&M' };
export const storeName = h => isAmazon(h) ? 'Amazon' : NAMES[h] || shortHost(h);
export const isClothing = h => h in NAMES; // the stores extract.js reads closely
const IDS = ['pid', 'id', 'productid', 'product_id', 'sku', 'variant', 'style', 'item', 'itemid', 'productcode'];

// These three stores put the product number in the path and fill the rest of the address with tracking.
function clothingUrl(u) {
  const id = re => (u.pathname.match(re) || [])[1];
  if (/(^|\.)walmart\.com$/.test(u.hostname)) { const n = id(/\/ip\/(?:[^/]+\/)*(\d+)\/?$/); return n && { base: 'walmart:' + n, url: `https://www.walmart.com/ip/${n}` }; }
  if (/(^|\.)hm\.com$/.test(u.hostname)) { const n = id(/\/productpage\.(\d+)\.html/); return n && { base: 'hm:' + n, url: `https://${u.hostname}${u.pathname}` }; }
  if (/(^|\.)gu-global\.com$/.test(u.hostname)) {
    const n = id(/\/products\/(E\d+-\d+)/i), pick = ['colorDisplayCode', 'sizeDisplayCode'].filter(k => u.searchParams.get(k)).map(k => `${k}=${encodeURIComponent(u.searchParams.get(k))}`).join('&');
    return n && { base: 'gu:' + n.toUpperCase(), url: `https://${u.hostname}${u.pathname}${pick ? '?' + pick : ''}` };
  }
}
export function cleanUrl(url) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('not a web page');
  const asin = isAmazon(u.hostname) && asinOf(url);
  if (asin) return `https://www.amazon.com/dp/${asin}`;
  const shop = clothingUrl(u);
  if (shop) return shop.url;
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|gbraid|wbraid|fbclid|msclkid|srsltid|mc_.id|ref)$/i.test(k)) u.searchParams.delete(k);
  u.hash = '';
  return u.href;
}
// The part of an address that identifies the product, so a saved item is recognised on the next visit.
export function baseOf(url) {
  const u = new URL(url), asin = isAmazon(u.hostname) && asinOf(url);
  if (asin) return 'amazon:' + asin;
  const shop = clothingUrl(u);
  if (shop) return shop.base;
  const keep = [...u.searchParams].filter(([k]) => IDS.includes(k.toLowerCase())).map(([k, v]) => `${k.toLowerCase()}=${v}`).sort().join('&');
  return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + (keep ? '?' + keep : '');
}
export function parsePrice(v) {
  if (v == null) return null;
  let s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return +s > 0 ? +s : null;
  s = (s.match(/\d[\d.,\s]*/) || [''])[0].replace(/\s/g, '').replace(/[.,]+$/, '');
  if (!s) return null;
  const cut = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), tail = cut < 0 ? 0 : s.length - cut - 1;
  const n = tail === 1 || tail === 2 ? +(s.slice(0, cut).replace(/[.,]/g, '') + '.' + s.slice(cut + 1)) : +s.replace(/[.,]/g, '');
  return n > 0 ? n : null;
}
export const curOf = (code, price) => /^[A-Z]{3}$/.test(code || '') ? code : /£/.test(price) ? 'GBP' : /€/.test(price) ? 'EUR' : 'USD';
export const money = (n, cur = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency: cur }).format(n);
export const day = ts => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
export function totals(items) {
  const by = {};
  for (const i of items) if (i.price) by[i.cur] = (by[i.cur] || 0) + i.price * i.qty;
  const parts = Object.entries(by).map(([c, n]) => money(n, c));
  return parts.length ? parts.join(' + ') : money(0);
}
// One line per store, for a look that mixes stores.
export function storeTotals(items) {
  return [...new Set(items.map(i => i.host))].map(host => {
    const its = items.filter(i => i.host === host);
    return { store: storeName(host), n: its.reduce((n, i) => n + i.qty, 0), total: totals(its), unpriced: its.filter(i => !i.price).length };
  });
}
// The saved items a page's price applies to. GU sells every color at one address, sometimes at different prices.
export function pricedBy(items, base, color) {
  const mine = items.filter(i => baseOf(i.url) === base), low = s => (s || '').toLowerCase();
  const same = base.startsWith('gu:') && color ? mine.filter(i => low(i.color) === low(color)) : [];
  return same.length ? same : mine;
}

const EMPTY = { items: [], looks: [], saveTo: '' };
export const load = async () => ({ ...structuredClone(EMPTY), ...(await chrome.storage.local.get('db')).db });
// Panel and background both write, so every change takes the same lock.
export const change = fn => navigator.locks.request('db', async () => { const d = await load(), r = await fn(d); await chrome.storage.local.set({ db: d }); return r; });

const MAX_HISTORY = 60;
export function setPrice(item, price, cur, now = Date.now()) {
  item.checked = now;
  if (!price) return false;
  const old = item.price;
  item.cur = cur || item.cur || 'USD';
  if (old === price) return false;
  item.price = price;
  item.hist = [...(item.hist || []), [now, price]].slice(-MAX_HISTORY);
  if (old && price < old) item.unseen = true; else item.unseen = false;
  return !!old;
}
const clip = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
export function makeItem(r) {
  const price = parsePrice(r.price), asin = r.asin || '';
  const url = asin ? `https://www.amazon.com/dp/${asin}` : cleanUrl(r.url);
  const item = { id: uid(), url, host: hostOf(url), asin, variant: r.variant || '', name: clip(r.name || r.title || url, 200), img: /^https:/.test(r.img || '') ? r.img : '', size: clip(r.size, 40), color: clip(r.color, 40), qty: Math.min(99, Math.max(1, r.qty | 0 || 1)), limit: r.limit || null, looks: [], on: false, added: Date.now(), price: null, cur: 'USD', hist: [] };
  setPrice(item, price, curOf(r.cur, r.price));
  return item;
}
export function addItem(d, item, lookId = d.saveTo) {
  const low = s => (s || '').toLowerCase();
  const twin = d.items.find(i => baseOf(i.url) === baseOf(item.url) && low(i.size) === low(item.size) && low(i.color) === low(item.color));
  const it = twin || item;
  if (twin) { setPrice(twin, item.price, item.cur); twin.img ||= item.img; twin.variant ||= item.variant; } else d.items.unshift(item);
  if (lookId && d.looks.some(l => l.id === lookId) && !it.looks.includes(lookId)) it.looks.push(lookId);
  return { id: it.id, name: it.name, twin: !!twin, host: it.host, missing: isClothing(it.host) ? ['size', 'color'].filter(k => !it[k]) : [] };
}

// Amazon is filled page by page (fill.js). Shopify stores take one link. Everything else is opened to add by hand.
export function carts(items) {
  const out = [], rest = [], amazon = items.filter(i => i.asin), shops = {};
  for (const i of items) if (!i.asin) i.variant ? (shops[i.host] ||= []).push(i) : rest.push(i);
  if (amazon.length) out.push({ store: 'Amazon', n: amazon.length, fill: amazon });
  for (const [h, list] of Object.entries(shops)) out.push({ store: shortHost(h), n: list.length, replaces: true, url: `https://${h}/cart/${list.map(i => `${i.variant}:${i.qty}`).join(',')}?storefront=true` });
  return { out, rest };
}

// Plain text that Claude can read, and that pastes back in as a backup.
export function toText(d) {
  const line = i => [i.url, i.name.replaceAll('|', '/'), i.price && money(i.price, i.cur), i.size && 'size ' + i.size, i.color && 'color ' + i.color, i.qty > 1 && 'qty ' + i.qty, i.limit && 'limit ' + i.limit].filter(Boolean).join(' | ');
  const out = [`Shopping list, ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`];
  for (const l of d.looks) { const its = d.items.filter(i => i.looks.includes(l.id)); out.push('', `Look: ${l.name} (${totals(its)})`, ...its.map(line)); }
  const loose = d.items.filter(i => !i.looks.length);
  if (loose.length) out.push('', 'Not in a look', ...loose.map(line));
  return out.join('\n');
}
export function fromText(d, text) {
  let look = '', n = 0;
  for (const raw of text.split('\n')) {
    const s = raw.trim(), head = s.match(/^(?:#+\s*)?look:\s*(.+?)(?:\s*\([^()]*\d\.\d\d[^()]*\))?$/i);
    if (head) { let l = d.looks.find(x => x.name.toLowerCase() === head[1].toLowerCase()); if (!l) d.looks.push(l = { id: uid(), name: clip(head[1], 60) }); look = l.id; continue; }
    if (/^not in a look$/i.test(s)) { look = ''; continue; }
    const url = (s.match(/https?:\/\/[^\s|)\]]+/) || [])[0];
    if (!url) continue;
    const r = { url, name: '', price: '', size: '', color: '', qty: 1, limit: null };
    for (const f of s.replace(url, '').split('|').map(x => x.trim()).filter(Boolean)) {
      let m;
      if ((m = f.match(/^size:?\s+(.+)/i))) r.size = m[1];
      else if ((m = f.match(/^colou?r:?\s+(.+)/i))) r.color = m[1];
      else if ((m = f.match(/^qty:?\s+(\d+)/i))) r.qty = +m[1];
      else if ((m = f.match(/^limit:?\s+(.+)/i))) r.limit = parsePrice(m[1]);
      else if (/^[A-Z]{0,3}\s?[$£€]?\s?\d[\d.,]*$/.test(f)) r.price = f;
      else r.name ||= f.replace(/^[-*[\]()\s]+|[-[\]()\s]+$/g, '');
    }
    try {
      r.asin = isAmazon(hostOf(url)) ? asinOf(url) : '';
      r.name ||= r.asin ? `Amazon item ${r.asin}` : shortHost(hostOf(url)) + new URL(url).pathname;
      addItem(d, makeItem(r), look); n++;
    } catch { /* not a usable link */ }
  }
  return n;
}
