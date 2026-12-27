import { fillCart } from './fill.js';
import { change, load, totals, money, day, carts, storeName, storeTotals, isAmazon, parsePrice, toText, fromText, uid } from './lib.js';

const $ = id => document.getElementById(id);
// Page text is never treated as markup: every string goes in as a text node.
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? (e[k] = v) : e.setAttribute(k, v === true ? '' : v);
  e.append(...kids.flat().filter(x => x != null && x !== false && x !== ''));
  return e;
};
let db, view = 'items', note = null, undo = null, allowed = new Set(), draft = '', stamp = 0;
const open = new Set();
let filling = false, stop = false;
const edit = (id, fn) => change(d => { const i = d.items.find(x => x.id === id); if (i) fn(i, d); });
async function go(url, store) {
  try { await chrome.tabs.create({ url }); if (store) note = { kind: 'sent', store, url }; else return; }
  catch (e) { note = { kind: 'text', text: `Chrome couldn't open that page. ${e.message}` }; }
  render();
}
const pic = i => i.img ? h('img', { className: 'pic', src: i.img, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: e => e.target.replaceWith(h('span', { className: 'pic' })) }) : h('span', { className: 'pic' });
const sub = i => [i.size && 'Size ' + i.size, i.color, i.qty > 1 && 'Qty ' + i.qty].filter(Boolean).join(', ');

function status(i) {
  const out = [];
  if (i.limit && i.price) out.push(i.price <= i.limit ? h('span', { className: 'good' }, `Within your ${money(i.limit, i.cur)} limit`) : h('span', { className: 'bad' }, `${money(i.price - i.limit, i.cur)} over your limit`));
  const first = i.hist?.[0];
  if (first && i.hist.length > 1 && first[1] !== i.price) { const diff = i.price - first[1]; out.push(h('span', { className: diff < 0 ? 'good' : 'bad' }, `${diff < 0 ? 'Down' : 'Up'} ${money(Math.abs(diff), i.cur)} since ${day(first[0])}`)); }
  return out.map(x => h('div', {}, x));
}
async function fill(items) {
  if (filling) return;
  filling = true; stop = false; undo = null;
  const list = items.slice(0, 20);
  try {
    const r = await fillCart(list, (k, text) => { note = { kind: 'filling', text: k ? `${k} of ${list.length}: ${text.slice(0, 60)}` : text }; render(); }, () => stop);
    note = { kind: 'filled', r, n: list.length };
  } catch (e) { note = { kind: 'text', text: `Something broke while filling the cart: ${e.message}` }; }
  filling = false; render();
}
function filledText({ r, n }) {
  const got = r.added.length, had = r.already.length;
  if (r.captcha) return 'Amazon wants to check that you are human. Do that in its tab, then look at your cart before you run this again.';
  if (r.unreadable === 'start') return "I can't read your cart, so I added nothing. Open the items and add them by hand.";
  if (r.unreadable) return `I stopped because I can't read your cart. I had just pressed Add to Cart for ${r.unreadable.slice(0, 60)}. Check the cart before you run this again.`;
  if (r.odd) return `I stopped because your cart gained more than I added: ${r.odd.n} of ${r.odd.name.slice(0, 60)}. Fix it in the cart before you run this again.`;
  if (had === n) return n === 1 ? 'It was already in your Amazon cart.' : `All ${n} were already in your Amazon cart.`;
  return [r.stopped && 'Stopped early.', got + had === n ? (n === 1 ? 'It is in your Amazon cart.' : `All ${n} are in your Amazon cart.`) : `${got + had} of ${n} are in your Amazon cart.`, had && `${had} ${had > 1 ? 'were' : 'was'} already there.`].filter(Boolean).join(' ');
}
function remove(i) {
  undo = { item: structuredClone(i), at: db.items.findIndex(x => x.id === i.id) };
  note = { kind: 'removed', name: i.name };
  change(d => { d.items = d.items.filter(x => x.id !== i.id); });
}
const field = (i, key, label, type = {}) => h('label', {}, label, h('input', { id: `${key}-${i.id}`, value: i[key] ?? '', ...type, onchange: e => {
  const v = e.target.value.trim();
  edit(i.id, x => {
    if (key === 'qty') x.qty = Math.min(99, Math.max(1, parseInt(v) || 1));
    else if (key === 'limit') x.limit = parsePrice(v);
    else if (key === 'price') { const p = parsePrice(v); if (p) { x.price = p; x.hist = [[Date.now(), p]]; } }
    else x[key] = v;
  });
} }));

function row(i) {
  const id = 'more-' + i.id;
  return h('div', { className: 'item' },
    h('input', { type: 'checkbox', id: 'on-' + i.id, checked: i.on, 'aria-label': 'Buy ' + i.name, onchange: e => edit(i.id, x => { x.on = e.target.checked; }) }),
    pic(i),
    h('div', {},
      h('a', { className: 'name', href: i.url, title: i.name, onclick: e => { e.preventDefault(); go(i.url); } }, i.name),
      h('div', { className: 'sub' }, sub(i)),
      h('span', { className: 'price' }, i.price ? money(i.price, i.cur) : 'No price yet'),
      status(i),
      h('details', { id, open: open.has(id), ontoggle: e => e.target.open ? open.add(id) : open.delete(id) },
        h('summary', { id: 's-' + i.id }, 'Edit'),
        h('div', { className: 'form' },
          field(i, 'size', 'Size'), field(i, 'color', 'Color'),
          field(i, 'price', 'Price', { inputMode: 'decimal' }), field(i, 'limit', 'Most I would pay', { inputMode: 'decimal' }),
          field(i, 'qty', 'Quantity', { type: 'number', min: 1, max: 99 }),
          h('div', { className: 'sub' }, `Price checked ${day(i.checked || i.added)}`),
          db.looks.length ? h('div', { className: 'chips' }, db.looks.map(l => h('label', {}, h('input', { type: 'checkbox', id: `l-${l.id}-${i.id}`, checked: i.looks.includes(l.id), onchange: e => edit(i.id, x => { x.looks = e.target.checked ? [...new Set([...x.looks, l.id])] : x.looks.filter(y => y !== l.id); }) }), l.name))) : null,
          h('button', { className: 'text', id: 'del-' + i.id, onclick: () => remove(i) }, 'Remove item')))));
}

function storeHead(host, n) {
  const on = isAmazon(host) || allowed.has(host);
  return h('div', { className: 'store' }, h('h2', {}, storeName(host)),
    on ? h('small', {}, 'Updates price when you visit')
      : h('button', { className: 'text', id: 'watch-' + host, onclick: () => chrome.permissions.request({ origins: [`https://${host}/*`] }).then(refresh) }, 'Watch prices here'));
}
function cartButtons(items, main) {
  const { out, rest } = carts(items);
  return [
    ...out.map(c => h('button', { className: main ? 'main' : '', title: c.replaces ? 'This may replace what is already in that cart' : '', disabled: !!c.fill && filling, onclick: () => c.fill ? fill(c.fill) : go(c.url, c.store) }, c.fill ? (filling ? 'Adding to Amazon cart' : `Add ${c.n} to Amazon cart`) : `Send ${c.n} to ${c.store} cart`)),
    rest.length ? h('button', { onclick: () => rest.slice(0, 10).forEach(i => go(i.url)) }, `Open ${Math.min(rest.length, 10)} product page${rest.length > 1 ? 's' : ''}`) : null].filter(Boolean);
}

function itemsView() {
  if (!db.items.length) return [h('div', { className: 'empty' }, h('h2', {}, 'Nothing saved yet'), h('p', {}, 'Open a product page, pick your size, then click the Looks and Lists icon in the toolbar.')), tools()];
  const hosts = [...new Set(db.items.map(i => i.host))];
  return [...hosts.flatMap(x => { const its = db.items.filter(i => i.host === x); return [storeHead(x, its.length), ...its.map(row)]; }), tools()];
}
function looksView() {
  const add = () => { const v = $('newLook').value.trim().slice(0, 60); if (v) { $('newLook').value = ''; change(d => { const l = { id: uid(), name: v }; d.looks.unshift(l); d.saveTo = l.id; }); } };
  return [
    h('div', { className: 'row', style: 'padding:16px 0 4px' }, h('input', { id: 'newLook', placeholder: 'Name a look, like Winter office', 'aria-label': 'New look name', maxLength: 60, onkeydown: e => e.key === 'Enter' && add() }), h('button', { className: 'main', id: 'addLook', onclick: add }, 'Add look')),
    db.looks.length ? null : h('p', { className: 'empty' }, 'A look is a set of pieces you would wear together. Add one, and everything you save next goes into it.'),
    ...db.looks.map(l => {
      const its = db.items.filter(i => i.looks.includes(l.id)), others = db.items.filter(i => !i.looks.includes(l.id));
      return h('section', { className: 'look' },
        h('div', { className: 'lh' }, h('h2', {}, l.name), h('b', {}, totals(its))),
        its.length ? h('ul', { className: 'stores' }, storeTotals(its).map(s => h('li', {}, h('span', {}, `${s.store}, ${s.n} item${s.n > 1 ? 's' : ''}${s.unpriced ? ` (${s.unpriced} without a price)` : ''}`), h('span', {}, s.total)))) : null,
        its.length ? h('div', { className: 'rail' }, its.map(i => h('figure', {}, pic(i), h('button', { 'aria-label': `Take ${i.name} out of ${l.name}`, onclick: () => edit(i.id, x => { x.looks = x.looks.filter(y => y !== l.id); }) }, '×'), h('figcaption', { title: i.name }, i.name), h('div', { className: 'sub' }, [i.price && money(i.price, i.cur), i.size].filter(Boolean).join(', '))))) : h('p', { className: 'sub' }, 'No pieces yet.'),
        others.length ? h('select', { id: 'add-' + l.id, 'aria-label': 'Add a saved item to ' + l.name, onchange: e => e.target.value && edit(e.target.value, x => x.looks.push(l.id)) }, h('option', { value: '' }, 'Add a saved item'), others.map(i => h('option', { value: i.id }, i.name.slice(0, 70)))) : null,
        h('div', { className: 'row', style: 'margin-top:10px' }, cartButtons(its), h('button', { className: 'text', id: 'dl-' + l.id, onclick: () => { undo = { look: l, ids: its.map(i => i.id) }; note = { kind: 'removed', name: l.name }; change(d => { d.looks = d.looks.filter(x => x.id !== l.id); d.items.forEach(i => { i.looks = i.looks.filter(y => y !== l.id); }); if (d.saveTo === l.id) d.saveTo = ''; }); } }, 'Delete look')));
    })].filter(Boolean);
}
function tools() {
  return h('details', { className: 'more', id: 'tools', open: open.has('tools'), ontoggle: e => e.target.open ? open.add('tools') : open.delete('tools') },
    h('summary', { id: 's-tools' }, 'Copy, paste or back up'),
    h('p', {}, 'Copy the list to show Claude prices and sizes from your pages. Paste a list or links to add them.'),
    h('textarea', { id: 'paste', placeholder: 'Paste links, one per line', 'aria-label': 'List to add', value: draft, oninput: e => { draft = e.target.value; } }),
    h('div', { className: 'row' },
      h('button', { id: 'addPaste', onclick: async () => { const t = draft; draft = ''; const n = await change(d => fromText(d, t)); note = { kind: 'text', text: n ? `${n} item${n > 1 ? 's' : ''} read from your list. Open any without a price once to fill it in.` : 'No links found in that text.' }; render(); } }, 'Add to list'),
      h('button', { id: 'copy', onclick: async () => { await navigator.clipboard.writeText(toText(db)); note = { kind: 'text', text: 'List copied. Paste it into a Claude chat or a note.' }; render(); } }, 'Copy list')));
}

function sayView() {
  const n = note; if (!n) return [];
  const bye = h('button', { className: 'text', onclick: () => { note = null; render(); } }, 'Dismiss');
  if (n.kind === 'saved') { const look = db.looks.find(l => l.id === db.saveTo); return [h('span', {}, n.twin ? 'Already on your list, so I updated it.' : `Saved${look ? ' to ' + look.name : ''}. ${n.missing?.length ? `I couldn't read the ${n.missing.join(' or ')}. If it has one, add it under Edit.` : 'Check the size and price below.'}`), bye]; }
  if (n.kind === 'filling') return [h('span', {}, n.text), h('button', { className: 'text', id: 'stop', onclick: () => { stop = true; note = { kind: 'filling', text: 'Stopping after this item' }; render(); } }, 'Stop')];
  if (n.kind === 'filled') return [h('span', {}, filledText(n)), n.r.skipped.length ? h('ul', {}, n.r.skipped.map(s => h('li', {}, h('b', {}, s.name.slice(0, 60)), `: ${s.why}`))) : null, h('button', { className: 'text', id: 'report', onclick: () => navigator.clipboard.writeText([`Looks and Lists ${chrome.runtime.getManifest().version}`, filledText(n), ...n.r.log].join('\n')).then(() => { note = { kind: 'text', text: 'Report copied. Paste it to Claude.' }; render(); }) }, 'Copy report'), bye].filter(Boolean);
  if (n.kind === 'sent') return [h('span', {}, `Opened ${n.store} in a new tab. Sign in or confirm there if it asks.`), h('button', { className: 'text', id: 'copyCart', onclick: async () => { await navigator.clipboard.writeText(n.url); note = { kind: 'text', text: 'Cart link copied. Paste it into the address bar.' }; render(); } }, 'Copy cart link'), bye];
  if (n.kind === 'none') return [h('span', {}, "I can't find a product on this page."), h('button', { className: 'text', id: 'force', onclick: () => chrome.runtime.sendMessage({ do: 'force', tabId: n.tabId }) }, 'Save it anyway'), bye];
  if (n.kind === 'blocked') return [h('span', {}, "Chrome doesn't let extensions read this page."), bye];
  if (n.kind === 'removed') return [h('span', {}, `Removed ${n.name.slice(0, 40)}`), h('button', { className: 'text', id: 'undo', onclick: () => { const u = undo; note = undo = null; change(d => { if (u.item) d.items.splice(u.at, 0, u.item); else { d.looks.unshift(u.look); d.items.forEach(i => u.ids.includes(i.id) && i.looks.push(u.look.id)); } }); } }, 'Undo'), bye];
  return [h('span', {}, n.text), bye];
}
// Redrawing between press and release would swallow the click, so wait until the button is let go.
let held = false, waiting = false;
const letGo = () => { held = false; if (waiting) { waiting = false; render(); } };
addEventListener('pointerdown', () => { held = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(letGo, 30), true);
addEventListener('pointermove', e => { if (held && !e.buttons) letGo(); }, true); // a scrollbar drag never reports its release
addEventListener('blur', letGo);
function render() {
  if (held) { waiting = true; return; }
  const a = document.activeElement, keep = a?.id && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'checkbox' ? { v: a.value, s: a.type === 'number' ? null : a.selectionStart } : null, id = a?.id, y = scrollY;
  $('saveTo').replaceChildren(h('option', { value: '' }, 'My list, no look'), ...db.looks.map(l => h('option', { value: l.id }, l.name)));
  $('saveTo').value = db.saveTo;
  $('say').replaceChildren(...sayView());
  $('vItems').textContent = `Items (${db.items.length})`; $('vLooks').textContent = `Looks (${db.looks.length})`;
  $('vItems').ariaPressed = view === 'items'; $('vLooks').ariaPressed = view === 'looks';
  $('main').replaceChildren(...(view === 'items' ? itemsView() : looksView()));
  const on = db.items.filter(i => i.on);
  $('foot').hidden = view === 'looks';
  $('foot').replaceChildren(...(on.length ? [h('div', { className: 't' }, h('span', {}, `${on.length} ticked, before tax`), h('b', {}, totals(on))), h('div', { className: 'row' }, cartButtons(on, true))] : [h('span', { className: 'sub' }, 'Tick items to total them and fill a cart.')]));
  document.body.style.paddingBottom = $('foot').offsetHeight + 16 + 'px';
  const b = id && $(id);
  if (b && b !== document.activeElement) { if (keep) { b.value = keep.v; } b.focus({ preventScroll: true }); if (keep?.s != null) try { b.setSelectionRange(keep.s, keep.s); } catch { /* not a text box */ } }
  scrollTo(0, y);
}
async function refresh() {
  const mine = ++stamp, next = await load(), p = await chrome.permissions.getAll();
  if (mine !== stamp) return;
  db = next; allowed = new Set((p.origins || []).map(o => o.replace(/^https:\/\/|\/\*$/g, '')));
  render();
  if (db.items.some(i => i.unseen)) chrome.runtime.sendMessage({ do: 'seen' });
}
const heard = s => { if (s && !filling && Date.now() - s.at < 15000) { note = s; undo = null; if (s.kind === 'saved') view = 'items'; } };

$('vItems').onclick = () => { view = 'items'; render(); };
$('vLooks').onclick = () => { view = 'looks'; render(); };
$('saveTo').onchange = e => change(d => { d.saveTo = e.target.value; });
chrome.storage.onChanged.addListener((c, area) => { if (area === 'session') heard(c.say?.newValue); if (area === 'session' || c.db) refresh(); });
chrome.permissions.onAdded.addListener(refresh); chrome.permissions.onRemoved.addListener(refresh);
heard((await chrome.storage.session.get('say')).say);
refresh();
