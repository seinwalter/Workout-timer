# Looks and Lists

A personal Chrome extension for shopping on Amazon, Walmart, GU, H&M and other clothing sites. It saves products as you browse, groups them into looks, watches prices and fills carts.

Version 1.2.0, December 27, 2026. Computer only: Chrome extensions don't run on an iPhone.

## Install or update

**First time**
1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this `Looks and Lists` folder.
3. Click the puzzle piece in the toolbar and pin the extension.

**Update without losing your lists**
1. In the side panel, open **Copy, paste or back up**, click **Copy list**, and paste it into a note.
2. Find the folder Chrome uses now: on the Looks and Lists card in `chrome://extensions`, click **Details** and look for **Loaded from** (or **Source**).
3. Copy the new files into that same folder and replace the old ones. The `tests` folder isn't needed.
4. Click the circular arrow on the card, then close and reopen the side panel.
5. Check that the card says the new version and that your items are still there.

Don't click **Remove**, and don't use **Load unpacked** on a different folder. Chrome ties your lists to the folder's location, so a copy loaded from somewhere else starts empty. If that happens, load the original folder again, or paste your copied list.

Don't move, rename or delete the folder. Chrome runs the extension from it.

## Everyday use

| To do this | Do this |
|---|---|
| Save a product | Pick your size, then click the toolbar icon or press Option+Shift+S |
| Fix a wrong size, color or price | **Edit** under the item |
| Set a price limit | **Edit**, then **Most I would pay** |
| Build a look | **Looks** tab, name it, **Add look**. New saves go into it until you change **New saves go to** |
| Put a saved item in a look | **Add a saved item** on the look, or tick the look under **Edit** |
| See what a look costs at each store | **Looks** tab, under the look's name |
| Fill the Amazon cart | Tick items, then **Add to Amazon cart**. Leave the tab and panel open until it finishes |
| Watch prices on another store | **Watch prices here** next to the store name, once per store |
| Back up or show Claude the list | **Copy, paste or back up**, then **Copy list** |

## Pasting a list

Open **Copy, paste or back up**, paste, and click **Add to list**. One item per line. Only the link is required.

```
Look: Winter office
https://www.amazon.com/dp/B0XXXXXXXX | Wool coat | $89.00 | size M | color Charcoal | qty 1 | limit 80

Not in a look
https://www.example.com/products/belt | Leather belt | $40.00
```

Items without a price fill in when you open their page. On stores other than Amazon, click **Watch prices here** first.

To get a list from Claude, ask for it "in Looks and Lists format" and paste this example along with the request.

## How carts work

- **Amazon:** Opens each ticked item in one tab, presses Add to Cart, then reads the cart before moving to the next one. Up to 20 items at a time.
  - Picks the one-time purchase when Subscribe & Save is preselected.
  - Stops if it can't read the cart, or if the cart gains more than it added.
  - Never removes anything or lowers a quantity. It tells you about extras, and you fix them in the cart.
  - Skips items that are over your limit, out of stock, already in the cart, or showing a different size than the one you saved.
  - Never clicks Buy Now or checks out.
  - Stops if Amazon asks whether you're human. Answer that yourself, then run it again.
- **Shopify stores:** Opens one link with everything in it. This may replace what is already in that store's cart.
- **Other stores:** Opens the product pages, up to 10 at a time, so you can add items by hand.

Check sizes, sellers and prices in the cart before you pay.

## Walmart, GU and H&M

- Open one product's page and pick your size and color before you save. Search and category pages can't be saved from.
- **Walmart:** each size and color has its own address, so a saved item opens on the version you picked.
- **GU:** every color shares one address. If you save two colors, a price check updates the one showing on the page.
- **H&M:** each color has its own address. The size is whatever you picked on the page.
- If the size or color can't be read, it's left blank and the panel tells you. Add it under **Edit**.
- Carts aren't filled on these stores. **Open product pages** opens them so you can add items by hand.
- Coupons, member prices and shipping aren't included in the totals.

## How prices work

- Prices update only when you open a saved item's page. Nothing runs in the background.
- A number on the toolbar icon means that many saved items dropped in price since you last looked.
- A price you type in yourself restarts that item's price history.

## Your data

- Lists are stored in Chrome on this computer, not in this folder and not online.
- **Removing the extension deletes your lists.** Use **Copy list** first.
- The backup keeps names, links, prices, sizes, colors, quantities, limits and looks. It doesn't keep photos, price history or ticks.
- It can read www.amazon.com. It can read another store only when you click the icon there, or after you click **Watch prices here**.

## If something goes wrong

| Problem | Try this |
|---|---|
| "I can't find a product on this page" | Make sure you're on one product's page, not search results. Then use **Save it anyway** |
| Wrong price or size saved | Fix it under **Edit**, and note the link so the reader can be improved |
| Cart button does nothing | Reload the extension and reopen the panel |
| "No Add to Cart button" | Open the item and check whether it needs a size or option |
| "I can't read your cart" | Click **Copy report** and paste it to Claude. Until that's fixed, add items by hand |
| Extra copies in the cart | Lower the quantity in the cart, then run it again |

## Known limits

- The automated tests used mock store pages, not live Amazon or clothing sites. On live Amazon, 1.1.0 missed items and added one three times. 1.1.1 hasn't been confirmed there yet, and 1.2.0 doesn't change how the cart is filled.
- Walmart, GU and H&M haven't been tried on their live sites. The mock pages follow published descriptions of Walmart and H&M pages. GU's page layout is partly a guess, so check its first few saves.
- Amazon may not like automation on an account. Keep it to normal shopping lists.
- Claude can't open Amazon or click this extension. Paste a copied list or the panel's message into a chat instead.

## For whoever edits this next

| File | What it does |
|---|---|
| `manifest.json` | Name, version, permissions, keyboard shortcut |
| `extract.js` | Reads the product page: name, price, size, color, photo. Fix wrong saves here |
| `fill.js` | Fills and checks the Amazon cart. Fix cart problems here |
| `lib.js` | Links, prices, totals, storage, copy and paste format |
| `bg.js` | Toolbar click, price checks, the number on the icon |
| `panel.html`, `panel.js` | The side panel |
| `tests/` | Mock store pages and automated tests. Not part of the extension |

To run the tests, with Node 22.7 or later: `cd tests && npm install && npx playwright install chromium && npm test`.

Don't add a `key` to `manifest.json`. It would change the extension's ID and leave the saved lists behind.

Raise `version` in `manifest.json` with each change so you can tell whether Chrome loaded it.

## Changes

- **1.2.0:** Reads name, price, size and color on Walmart, GU and H&M. Shows each look's total per store. Recognises a saved item from these stores even when its address has tracking added.
- **1.1.1:** Fixed repeat adds. The old version added an item again on each run when it couldn't read the cart. Now it checks after every item and stops at the first surprise. Also handles preselected Subscribe & Save, and adds **Copy report**.
- **1.1.0:** Fills the Amazon cart page by page and checks the result. Amazon's multi-item cart link opened but added nothing, so it's gone.
- **1.0.1:** Fixed a lost click on the cart button right after typing in a box. Added messages that say what happened.
- **1.0.0:** First version.
