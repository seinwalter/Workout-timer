import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, baseOf, makeItem, addItem, storeTotals, pricedBy, fromText, toText, carts } from '../lib.js';

const db = () => ({ items: [], looks: [], saveTo: '' });
const item = (url, price, more = {}) => makeItem({ url, price: String(price), name: 'x', ...more });

test('addresses lose tracking but still open the right version', () => {
  assert.equal(cleanUrl('https://www.walmart.com/ip/Some-Polo/123?from=/search'), 'https://www.walmart.com/ip/123');
  assert.equal(cleanUrl('https://www2.hm.com/en_us/productpage.1234567001.html?x=1#a'), 'https://www2.hm.com/en_us/productpage.1234567001.html');
  assert.equal(cleanUrl('https://www.gu-global.com/us/en/products/E123456-000/00?utm_source=a&colorDisplayCode=69&sizeDisplayCode=004'), 'https://www.gu-global.com/us/en/products/E123456-000/00?colorDisplayCode=69&sizeDisplayCode=004');
  assert.equal(cleanUrl('https://www.amazon.com/Thing/dp/B0MOCK0001/ref=x?th=1'), 'https://www.amazon.com/dp/B0MOCK0001');
});
test('a saved item is recognised under any form of its address', () => {
  assert.equal(baseOf('https://www.walmart.com/ip/Some-Polo/123?x=1'), baseOf('https://www.walmart.com/ip/123'));
  assert.notEqual(baseOf('https://www.walmart.com/ip/123'), baseOf('https://www.walmart.com/ip/124'));
  assert.equal(baseOf('https://www.gu-global.com/us/en/products/E123456-000/00'), baseOf('https://www.gu-global.com/us/en/products/E123456-000/01?colorDisplayCode=69'));
});
test('saving again updates, and a new size is a new item', () => {
  const d = db(), u = 'https://www.walmart.com/ip/123';
  addItem(d, item(u, 10, { size: 'S' })); const again = addItem(d, item(u, 8, { size: 'S' })); addItem(d, item(u, 8, { size: 'XL' }));
  assert.equal(again.twin, true); assert.equal(d.items.length, 2); assert.deepEqual(again.missing, ['color']);
});
test('each store gets its own total, and missing prices are counted', () => {
  const its = [item('https://www.walmart.com/ip/1', 10, { qty: 2 }), item('https://www.walmart.com/ip/2', ''), item('https://www.gu-global.com/us/en/products/E1-000/00', 19.9), item('https://www2.hm.com/en_us/productpage.1.html', 5)];
  assert.deepEqual(storeTotals(its), [{ store: 'Walmart', n: 3, total: '$20.00', unpriced: 1 }, { store: 'GU', n: 1, total: '$19.90', unpriced: 0 }, { store: 'H&M', n: 1, total: '$5.00', unpriced: 0 }]);
});
test('a GU price goes to the matching color, or to all when none match', () => {
  const u = 'https://www.gu-global.com/us/en/products/E1-000/00', a = item(u, 1, { color: 'Navy' }), b = item(u, 1, { color: 'Gray' });
  assert.deepEqual(pricedBy([a, b], baseOf(u), 'NAVY'), [a]);
  assert.deepEqual(pricedBy([a, b], baseOf(u), 'Pink'), [a, b]);
});
test('a copied list pastes back the same', () => {
  const d = db();
  assert.equal(fromText(d, 'Look: Test\nhttps://www.walmart.com/ip/1 | Polo | $10.00 | size S | color Navy\nhttps://www2.hm.com/en_us/productpage.1.html | Tee | $5.00'), 2);
  const e = db(); fromText(e, toText(d));
  const lines = x => toText(x).split('\n').sort(); // pasting reverses the order, as it always has
  assert.deepEqual(lines(e), lines(d));
});
test('the clothing stores never get a cart link', () => {
  const { out, rest } = carts([item('https://www.walmart.com/ip/1', 1), item('https://www.amazon.com/dp/B0MOCK0001', 1, { asin: 'B0MOCK0001' })]);
  assert.deepEqual(out.map(c => c.store), ['Amazon']); assert.equal(rest.length, 1);
});
