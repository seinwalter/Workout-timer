// Made-up store pages. They copy the structure these stores are described as using, not real saved pages.
const ld = o => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const nextData = props => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: props } })}</script>`;
const page = (head, body) => `<!DOCTYPE html><html><head><title>Mock store</title>${head}</head><body><main>${body}</main></body></html>`;

export const WALMART = 'https://www.walmart.com/ip/Mock-Polo/1001?athbdg=L1600&from=/search';
const product = {
  usItemId: '1001', name: 'Mock Ribbed Polo', priceInfo: { currentPrice: { price: 24, priceString: '$24.00' } }, imageInfo: { thumbnailUrl: 'https://i5.walmartimages.com/navy.jpg' },
  variantCriteria: [
    { id: 'actual_color', name: 'Color', variantList: [{ id: 'actual_color-navy', name: 'Navy' }, { id: 'actual_color-black', name: 'Black' }] },
    { id: 'clothing_size', name: 'Clothing Size', variantList: [{ id: 'clothing_size-s', name: 'S' }, { id: 'clothing_size-xl', name: 'XL' }] },
  ],
  variantsMap: {
    A: { usItemId: '1001', variants: ['actual_color-navy', 'clothing_size-s'], priceInfo: { currentPrice: { price: 24 } } },
    B: { usItemId: '1002', variants: ['actual_color-black', 'clothing_size-xl'], priceInfo: { currentPrice: { price: 19.5 } }, imageInfo: { thumbnailUrl: 'https://i5.walmartimages.com/black.jpg' } },
  },
};
export const walmart = ({ price = '<span itemprop="price" data-seo-id="hero-price">Now $24.00</span>', picks = '', title = 'Mock Ribbed Polo' } = {}) => page(
  nextData({ initialData: { data: { product } } }),
  `<a href="/ip/9"><span itemprop="price">$3.00</span></a><h1 id="main-title" itemprop="name">${title}</h1>${price}${picks}`);

export const GU = 'https://www.gu-global.com/us/en/products/E123456-000/00?colorDisplayCode=69&sizeDisplayCode=005&utm_source=x';
export const gu = ({ price = '29.90', color = '69 NAVY', size = 'MEN L' } = {}) => page(
  ld({ '@type': 'Product', name: 'Mock Slacks', color: 'BLACK', offers: { price: '39.90', priceCurrency: 'USD' } }),
  `<h1>Mock Slacks</h1><p class="fr-ec-price-text" style="text-decoration:line-through">$39.90</p><p class="fr-ec-price-text">$${price}</p>
   <div><span>Color: </span><span>${color}</span></div><div>Size: ${size}</div>
   <fieldset class="size-picker"><label><input type="radio" name="size" value="005" checked></label></fieldset>
   <a href="/us/en/products/E9-000/00"><h3>Other</h3><p class="fr-ec-price-text">$1.00</p></a>`);

export const HM = 'https://www2.hm.com/en_us/productpage.1234567002.html?utm_campaign=x';
const hmVariant = (article, color, size, price) => ({ '@type': 'Product', sku: `${article}${size}`, color, size, image: `https://image.hm.com/${article}.jpg`, offers: { price, priceCurrency: 'USD', priceSpecification: { price: 49.99 } } });
export const hm = ({ price = '', size = '<div role="radio" aria-checked="true">L Few pieces left</div>' } = {}) => page(
  ld({ '@type': 'ProductGroup', name: 'Mock Oxford Shirt', hasVariant: [hmVariant('1234567001', 'White', 'XS', 34.99), hmVariant('1234567002', 'Light blue', 'XS', 27.99), hmVariant('1234567002', 'Light blue', 'L', 27.99)] }),
  `<h1 data-testid="product-name">Mock Oxford Shirt</h1>${price}<div role="radiogroup" aria-label="Select size"><div role="radio" aria-checked="false">XS</div>${size}</div>`);

export const AMAZON = 'https://www.amazon.com/dp/B0MOCK0001';
export const amazon = page('', `<span id="productTitle">Mock Belt</span><div id="corePrice_feature_div"><span class="a-price"><span class="a-offscreen">$12.34</span></span></div>
  <div id="variation_size_name"><span class="selection">Large</span></div><div id="variation_color_name"><span class="selection">Tan</span></div>`);

export const OTHER = 'https://shop.example.com/products/hat';
export const other = page(ld({ '@type': 'Product', name: 'Mock Hat', color: 'Red', offers: { price: '15.00', priceCurrency: 'USD' } }), `<h1>Hat</h1><select name="Size"><option value="1" selected>Size 7, selected</option></select>`);
