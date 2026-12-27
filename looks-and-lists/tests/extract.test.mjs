import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { extract } from '../extract.js';
import * as p from './pages.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(() => browser.close());
async function read(url, html, act) {
  const tab = await browser.newPage();
  await tab.route('**/*', r => r.request().isNavigationRequest() ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await tab.goto(url);
  if (act) await tab.evaluate(act);
  const out = await tab.evaluate(extract);
  await tab.close();
  return out;
}
const has = (got, want) => assert.deepEqual(Object.fromEntries(Object.keys(want).map(k => [k, got[k]])), want);

test('Walmart: reads the version in the address', async () => {
  has(await read(p.WALMART, p.walmart()), { product: true, name: 'Mock Ribbed Polo', price: '$24.00', size: 'S', color: 'Navy', cur: 'USD', img: 'https://i5.walmartimages.com/navy.jpg' });
});
test('Walmart: follows a size change that swaps the address without a reload', async () => {
  has(await read(p.WALMART, p.walmart({ price: '' }), () => history.pushState({}, '', '/ip/Mock-Polo/1002')), { price: '19.5', size: 'XL', color: 'Black', img: 'https://i5.walmartimages.com/black.jpg' });
});
test('Walmart: a choice on the page beats the loaded data, but only if it is a real option', async () => {
  has(await read(p.WALMART, p.walmart({ picks: '<div>Color: Black</div><div role="group" aria-label="Clothing Size"><button aria-pressed="true">XL, selected</button></div>' })), { size: 'XL', color: 'Black' });
  has(await read(p.WALMART, p.walmart({ picks: '<div>Color: See details</div>' })), { color: 'Navy' });
});
test('Walmart: ignores data left over from a different product', async () => {
  has(await read(p.WALMART, p.walmart({ title: 'Different Boots', price: '<span itemprop="price">Was $60.00 Now $35.00</span>' }), () => history.pushState({}, '', '/ip/7777')), { name: 'Different Boots', price: '$35.00', size: '', color: '' });
});
test('Walmart: a robot check or a search page is not a product', async () => {
  has(await read('https://www.walmart.com/ip/1001', '<h1>Robot or human?</h1>'), { product: false, price: '' });
  has(await read('https://www.walmart.com/search?q=polo', p.walmart()), { product: false, price: '' });
});
test('GU: sale price, plain color name, plain size', async () => {
  has(await read(p.GU, p.gu()), { product: true, name: 'Mock Slacks', price: '$29.90', size: 'L', color: 'NAVY' });
});
test("GU: leaves the size and color blank rather than guess or show GU's number", async () => {
  has(await read(p.GU, p.gu({ size: 'Select a size', color: '' })), { size: '', color: '' });
});
test('GU: keeps a waist size', async () => { has(await read(p.GU, p.gu({ size: '32' })), { size: '32' }); });
test('H&M: takes the color in the address and the size that is picked', async () => {
  has(await read(p.HM, p.hm()), { product: true, name: 'Mock Oxford Shirt', price: '27.99', cur: 'USD', color: 'Light blue', size: 'L', img: 'https://image.hm.com/1234567002.jpg' });
});
test('H&M: no size picked means no size', async () => { has(await read(p.HM, p.hm({ size: '' })), { size: '' }); });
test('H&M: shown sale price wins over the crossed-out one', async () => {
  has(await read(p.HM, p.hm({ price: '<span data-testid="line-through-white-price">$34.99</span><span data-testid="red-price">$20.99</span>' })), { price: '$20.99' });
});
test('H&M: does not use another color\'s price after a color change', async () => {
  has(await read(p.HM, p.hm({ price: '<span data-testid="white-price">$31.99</span>' }), () => history.pushState({}, '', '/en_us/productpage.1234567009.html')), { price: '$31.99', color: '' });
});
test('Amazon reads as before', async () => {
  has(await read(p.AMAZON, p.amazon), { product: true, name: 'Mock Belt', price: '$12.34', size: 'Large', color: 'Tan', asin: 'B0MOCK0001' });
});
test('Other stores read as before, with labels left alone', async () => {
  has(await read(p.OTHER, p.other), { name: 'Mock Hat', price: '15.00', color: 'Red', size: 'Size 7, selected' });
});
