// Runs inside the product page. It must stay self-contained: Chrome copies this one function into the page.
export function extract() {
  const q = (s, r = document) => r.querySelector(s);
  const all = (s, r = document) => [...r.querySelectorAll(s)];
  const txt = e => (e?.textContent || '').replace(/\s+/g, ' ').trim();
  const abs = u => { try { const x = new URL(Array.isArray(u) ? u[0] : u, location.href); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
  const meta = (...names) => { for (const n of names) { const v = q(`meta[property="${n}"],meta[name="${n}"]`)?.content; if (v) return v.trim(); } return ''; };
  const out = { url: location.href, title: document.title, name: '', price: '', cur: '', img: '', size: '', color: '', asin: '', variant: '', product: false };
  const host = location.hostname;

  if (/(^|\.)amazon\.com$/.test(host)) {
    const title = q('#productTitle');
    if (!title) return out;
    out.product = true;
    out.name = txt(title);
    const fromUrl = (location.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})/i) || [])[1] || '';
    const field = q('input#ASIN, input[name="ASIN"], input[name="ASIN.0"]')?.value || '';
    out.asin = (/^[A-Z0-9]{10}$/i.test(field) ? field : fromUrl).toUpperCase();
    for (const s of ['#corePrice_feature_div', '#corePriceDisplay_desktop_feature_div', '#apex_desktop', '#buybox', '#corePrice_desktop']) {
      const box = all(`${s} .a-price:not(.a-text-price)`)[0];
      if (!box) continue;
      const whole = txt(q('.a-price-whole', box)).replace(/[^\d]/g, '');
      const v = txt(q('.a-offscreen', box)) || (whole && `$${whole}.${txt(q('.a-price-fraction', box)) || '00'}`);
      if (/\d/.test(v)) { out.price = v; break; }
    }
    if (!out.price) out.price = txt(q('#price_inside_buybox, #priceblock_ourprice, #priceblock_dealprice'));
    out.cur = 'USD';
    const im = q('#landingImage, #imgBlkFront, #main-image');
    out.img = abs(im?.dataset.oldHires || im?.src || '');
    const choice = k => {
      const v = txt(q(`#variation_${k}_name .selection, #inline-twister-expanded-dimension-text-${k}_name`)) || txt(q(`#native_dropdown_selected_${k}_name option:checked`));
      return /^select$/i.test(v) ? '' : v;
    };
    out.size = choice('size'); out.color = choice('color');
    return out;
  }

  // Structured product data that most stores publish for search engines
  const found = [], groups = [];
  const walk = n => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    const t = [].concat(n['@type'] || []).map(x => String(x).replace(/^.*[/:]/, ''));
    if (t.includes('ProductGroup')) groups.push(n); else if (t.includes('Product')) found.push(n);
    walk(n['@graph']); walk(n.mainEntity);
  };
  for (const s of all('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent)); } catch { /* broken block: skip it */ } }
  const here = new URL(location.href);
  const want = here.searchParams.get('variant') || q('form[action*="/cart/add"] [name="id"]')?.value || '';
  const same = u => { try { return new URL(u, location.href).pathname.replace(/\/$/, '') === here.pathname.replace(/\/$/, ''); } catch { return false; } };
  const urlOf = p => p.url || p['@id'] || [].concat(p.offers || [])[0]?.url || '';
  const group = groups.find(g => same(urlOf(g))) || (groups.length === 1 ? groups[0] : null);
  const isWanted = p => want && JSON.stringify([p.url, p['@id'], p.sku, p.productID, p.offers]).includes(want);
  let prod = null;
  if (group) {
    const vs = [].concat(group.hasVariant || []);
    const hit = vs.find(isWanted);
    prod = { ...(hit || vs[0] || {}), name: group.name || hit?.name };
    if (!hit) { delete prod.size; delete prod.color; }
    prod.image ||= group.image; prod.offers ||= group.offers;
  }
  prod ||= found.find(p => same(urlOf(p))) || (found.length && found.length <= 2 ? found[0] : null);

  const offerPrice = o => {
    if (!o) return null;
    const list = [].concat(o);
    const pick = list.find(x => want && JSON.stringify(x).includes(want)) || list[0];
    if (pick.offers) { const r = offerPrice(pick.offers); if (r) return r; }
    const spec = [].concat(pick.priceSpecification || [])[0];
    const p = pick.price ?? spec?.price ?? pick.lowPrice;
    return p == null || p === '' ? null : { p: String(p), c: pick.priceCurrency || spec?.priceCurrency || '' };
  };
  if (prod) {
    out.product = true;
    out.name = String(prod.name || '').replace(/\s+/g, ' ').trim();
    const im = [].concat(prod.image || [])[0];
    out.img = abs(typeof im === 'object' ? im?.url || im?.contentUrl || '' : im || '');
    const o = offerPrice(prod.offers);
    if (o) { out.price = o.p; out.cur = o.c; }
    if (typeof prod.size === 'string') out.size = prod.size; else if (prod.size?.name) out.size = prod.size.name;
    if (typeof prod.color === 'string') out.color = prod.color;
  }
  if (/product/i.test(meta('og:type'))) out.product = true;
  out.name ||= meta('og:title', 'twitter:title') || txt(q('h1')) || document.title;
  out.img ||= abs(meta('og:image:secure_url', 'og:image', 'twitter:image'));
  if (!out.price) {
    out.price = meta('product:sale_price:amount', 'product:price:amount', 'og:price:amount');
    out.cur = meta('product:sale_price:currency', 'product:price:currency', 'og:price:currency');
    if (out.price) out.product = true;
  }
  if (!out.price) {
    const m = q('[itemprop="price"]');
    out.price = m?.getAttribute('content') || txt(m);
    out.cur = q('[itemprop="priceCurrency"]')?.getAttribute('content') || '';
    if (out.price) out.product = true;
  }
  if (!out.price && out.product) {
    const el = all('main [data-testid*="price" i], main [class*="price" i], [class*="product" i] [class*="price" i]').find(e => /[$£€]\s?\d/.test(txt(e)) && txt(e).length < 60);
    out.price = (txt(el).match(/[$£€]\s?\d[\d.,]*/) || [''])[0];
  }

  // The size and color the shopper has actually picked on the page
  const picked = re => {
    const empty = v => !v || v.length > 30 || /^(select|choose|pick|please)\b/i.test(v);
    const label = e => [e.name, e.id, e.getAttribute('aria-label'), ...[...(e.labels || [])].map(txt)].join(' ');
    for (const s of all('select')) if (re.test(label(s))) { const o = s.selectedOptions[0]; if (o?.value && !empty(txt(o))) return txt(o); }
    const around = e => { const b = e.closest('fieldset,[role="radiogroup"],[role="group"],[class*="size" i],[class*="color" i],[class*="colour" i],[data-testid*="size" i],[data-testid*="color" i]'); return b ? [b.getAttribute('aria-label'), b.className, b.id, b.dataset.testid, txt(q('legend', b))].join(' ') : ''; };
    for (const r of all('input[type="radio"]:checked')) if (re.test(r.name + ' ' + around(r))) { const v = [txt(r.labels?.[0]), r.value].find(x => !empty(x)); if (v) return v; }
    for (const b of all('[aria-checked="true"],[aria-pressed="true"],[aria-selected="true"]')) if (re.test(around(b))) { const v = txt(b) || b.getAttribute('aria-label') || ''; if (!empty(v)) return v; }
    return '';
  };
  out.size = picked(/size/i) || out.size;
  out.color = picked(/colou?r/i) || out.color;

  // Shopify stores accept a cart link, if we know the variant number
  const shopify = all('script[src],link[href]').some(e => /cdn\.shopify\.com|\/cdn\/shop\//.test(e.src || e.href));
  if (shopify && /^\d{6,}$/.test(want)) out.variant = want;
  return out;
}
