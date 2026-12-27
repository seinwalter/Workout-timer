// Fills the Amazon cart the way you would: open each page, press Add to Cart, then look in the cart.
// It never touches Buy Now or checkout, and it stops if Amazon asks for a human check.
import { extract } from './extract.js';
import { parsePrice, money } from './lib.js';

const CART = 'https://www.amazon.com/gp/cart/view.html';
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = async (tabId, func, args = []) => (await chrome.scripting.executeScript({ target: { tabId }, func, args }))[0]?.result;

// Marks the page being left, then waits until a different, finished page is showing. Never returns on the old page.
async function visit(tabId, url, ms = 30000) {
  await run(tabId, () => { globalThis.__leaving = true; }).catch(() => {});
  const alive = () => chrome.tabs.get(tabId).catch(() => { throw new Error('closed'); });
  await alive(); await chrome.tabs.update(tabId, { url });
  for (const t0 = Date.now(); Date.now() - t0 < ms;) {
    await wait(300); await alive();
    const [p] = await chrome.scripting.executeScript({ target: { tabId }, injectImmediately: true, func: () => ({ old: !!globalThis.__leaving, state: document.readyState }) }).catch(() => []);
    const s = p?.result;
    if (s && !s.old && (s.state === 'complete' || (s.state === 'interactive' && Date.now() - t0 > 9000))) { await wait(400); return true; }
  }
  return false;
}

// The functions below run inside the Amazon page, so each must be self-contained.
function pageCart() {
  if (document.querySelector('form[action*="validateCaptcha"], #captchacharacters')) return { captcha: true };
  const roots = '#sc-active-cart, #activeCartViewForm, [data-name="Active Cart"]', box = document.querySelector(roots);
  const empty = !!document.querySelector('.sc-your-amazon-cart-is-empty, #sc-empty-cart') || /your amazon cart is empty/i.test(box?.textContent || '');
  const has = {};
  let rows = [...document.querySelectorAll(roots)].flatMap(x => [...x.querySelectorAll('[data-asin]')]);
  if (!rows.length) rows = [...document.querySelectorAll('[data-itemtype="active"][data-asin]')]; // in case Amazon renames the box around them
  for (const e of new Set(rows)) {
    if (!/^[A-Z0-9]{10}$/i.test(e.dataset.asin) || e.matches('.sc-list-item-removed, [data-removed="true"]') || e.parentElement.closest('[data-asin]')) continue;
    has[e.dataset.asin.toUpperCase()] = (has[e.dataset.asin.toUpperCase()] || 0) + (+e.dataset.quantity || 1);
  }
  const count = document.querySelector('#nav-cart-count')?.textContent.trim();
  return { known: empty || Object.keys(has).length > 0, has, count: /^\d+$/.test(count || '') ? +count : null, hint: `${location.pathname.slice(0, 40)}, "${document.title.slice(0, 40)}", box ${!!box}, rows ${rows.length}, any ${document.querySelectorAll('[data-asin]').length}` };
}
function pageAdd(asin, qty, again) {
  if (document.querySelector('form[action*="validateCaptcha"], #captchacharacters')) return { state: 'captcha' };
  if (!document.querySelector('#productTitle')) return { state: 'skip', why: 'Amazon showed something other than its product page' };
  const all = [...document.querySelectorAll('#add-to-cart-button, [name="submit.add-to-cart"]')].filter(e => !e.disabled), b = all.find(e => e.getClientRects().length);
  const idBox = 'input#ASIN, input[name="ASIN"], input[name="ASIN.0"], input[name="items[0.base][asin]"]';
  const on = (b?.form?.querySelector(idBox)?.value || document.querySelector(idBox)?.value || (location.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i) || [])[1] || '').toUpperCase();
  if (on !== asin) return { state: 'skip', why: on ? 'Amazon opened a different size or version' : "I couldn't tell which item the page was for", on };
  if (!b) {
    // Subscribe & Save can be preselected, which folds the one-time button away. Open that row and look again.
    const row = !again && all.map(e => e.closest('.a-accordion-row-container, [id*="AccordionRow"]')).find(e => e && !/sns|used|subscri/i.test(e.id));
    const head = row?.querySelector('.a-accordion-row, [data-action="a-accordion"]');
    if (head) { head.click(); return { state: 'again' }; }
    const stock = (document.querySelector('#availability')?.textContent || '').replace(/\s+/g, ' ').trim();
    return { state: 'skip', why: /unavailable|out of stock/i.test(stock) ? 'out of stock' : 'no Add to Cart button, so it may need a size or option picked' };
  }
  let short = false;
  if (qty > 1) {
    const s = document.querySelector('select#quantity, select[name="quantity"]');
    if (s && [...s.options].some(o => o.value === String(qty))) { s.value = String(qty); s.dispatchEvent(new Event('change', { bubbles: true })); } else short = true;
  }
  const before = parseInt(document.querySelector('#nav-cart-count')?.textContent) || 0;
  setTimeout(() => b.click(), 60); // answer first: the click may replace the page
  return { state: 'clicked', before, short, on };
}
function pageDone(before) {
  document.querySelector('#attachSiNoCoverage input, #attachSiNoCoverage, #siNoCoverage-announce')?.click(); // turns down the warranty offer
  const n = parseInt(document.querySelector('#nav-cart-count')?.textContent) || 0;
  return n > before || !!document.querySelector('#NATC_SMART_WAGON_CONF_MSG_SUCCESS, #sw-atc-confirmation');
}

// One item at a time, with a look in the cart after each. At the first surprise it stops, so a mistake can't repeat.
export async function fillCart(items, step, stopped) {
  const res = { added: [], already: [], skipped: [], captcha: false, unreadable: '', odd: null, stopped: false, log: [] };
  const skip = (i, why) => { res.skipped.push({ name: i.name, why }); res.log.push(`${i.asin} skipped: ${why}`); };
  const look = async () => {
    await visit(tab.id, CART);
    let c = null;
    for (let n = 0; n < 4; n++) { c = await run(tab.id, pageCart).catch(() => null); if (c?.known || c?.captcha) break; await wait(800); }
    res.log.push(`cart ${c?.captcha ? 'human check' : c?.known ? JSON.stringify(c.has) : `unreadable, count ${c?.count}, ${c?.hint}`}`);
    return c || { known: false, has: {} };
  };
  step(0, 'Checking what is already in your cart');
  const tab = await chrome.tabs.create({ url: 'about:blank' });
  try {
    let cart = await look();
    if (cart.captcha) { res.captcha = true; return res; }
    if (!cart.known && cart.count !== 0) { res.unreadable = 'start'; return res; }
    for (const [k, i] of items.entries()) {
      if (stopped()) { res.stopped = true; break; }
      const had = cart.has?.[i.asin] || 0;
      if (had) { res.already.push(i); res.log.push(`${i.asin} already in cart x${had}`); if (had > i.qty) skip(i, `${had} in your cart, you wanted ${i.qty}. Lower it there`); continue; }
      step(k + 1, i.name);
      if (!await visit(tab.id, `https://www.amazon.com/dp/${i.asin}?th=1&psc=1`)) { skip(i, "its page didn't load in time"); continue; }
      const now = parsePrice((await run(tab.id, extract).catch(() => null))?.price);
      if (i.limit && now > i.limit) { skip(i, `now ${money(now)}, over your ${money(i.limit)} limit`); continue; }
      const press = again => run(tab.id, pageAdd, [i.asin, i.qty, again]).catch(() => null);
      let r = await press(false);
      if (r?.state === 'again') { await wait(1200); r = await press(true); }
      r ||= { state: 'skip', why: "Chrome couldn't read its page" };
      if (r.state === 'captcha') { res.captcha = true; break; }
      if (r.state !== 'clicked') { skip(i, r.why + (r.on && r.on !== i.asin ? ` (${r.on})` : '')); continue; }
      res.log.push(`${i.asin} pressed Add to Cart at ${now ?? 'unknown price'}`);
      for (let n = 0; n < 20; n++) { await wait(500); if (await run(tab.id, pageDone, [r.before]).catch(() => false)) break; }
      const next = await look();
      if (next.captcha) { res.captcha = true; break; }
      if (!next.known) { res.unreadable = i.name; break; }
      const want = { ...cart.has, [i.asin]: i.qty }, odd = Object.entries(next.has).find(([a, n]) => n > (want[a] || 0));
      const got = next.has[i.asin] || 0;
      cart = next;
      if (!got) skip(i, "Amazon didn't keep it, so add it by hand");
      else { res.added.push(i); if (got < i.qty) skip(i, `only ${got} added, so set the quantity to ${i.qty} in the cart`); }
      if (odd) { res.odd = { asin: odd[0], n: odd[1], name: items.find(x => x.asin === odd[0])?.name || odd[0] }; break; }
    }
  } catch (e) { if (e.message === 'closed') res.stopped = true; else throw e; }
  return res;
}
