# Grocery Compare: design

Date: 2026-12-02
Status: awaiting owner approval

## Intent and why

Grocery shopping in Germany means choosing between many chains (Aldi, Lidl, Penny,
Edeka, Rewe, and more), each with its own prices, own brands and weekly offers. Finding
the cheapest place for a whole shopping list today means reading flyers and comparing by
hand. The owner wants **one easy tool** that:

1. shows products with their price at every store, side by side, and
2. accepts a whole grocery list and tells you where buying it is cheapest.

It should make everyday grocery shopping easier and cheaper, and be simple to use on a
phone in the store.

## Users

- **Now:** the owner and their family (private use, based in Duisburg).
- **Later, maybe:** opened to the public. Do not build for that yet (no accounts, no
  legal review of data sources), but avoid choices that make it hard later: keep data,
  settings and code free of anything hard-wired to one person.

## Coverage

- **Region:** all of North Rhine-Westphalia (NRW). Most chains price uniformly across NRW
  and run NRW-wide offers. Where prices can vary by store (Edeka, Rewe, many run by
  independent owners), show the chain/region price and let the user correct it locally.
- **Stores:**
  - Discounters: Aldi Nord, Aldi Süd (shown as two separate stores, as both operate in
    NRW with different ranges/prices), Lidl, Penny, Netto Marken-Discount, Norma,
    Netto (dog logo)
  - Supermarkets/hypermarkets: Edeka, Rewe, Kaufland, Marktkauf
  - Drugstores: dm, Rossmann
  - Others: any store the user adds by hand (e.g. Turkish or Asian markets), with
    prices entered manually.

## Goals

1. **Search:** type a product (e.g. "Vollmilch 1L") and see its price at each store,
   cheapest first. Show **similar products** across stores, including own brands
   (e.g. Milsani / Milbona / Gut & Günstig milk), together. Compare by **unit price**
   (€/kg, €/L, €/piece) so different pack sizes are fair.
2. **My list:** type or paste a grocery list (free text, one item per line or
   comma-separated, as copied from WhatsApp or notes). The tool matches each line to
   products and shows:
   - the total at each store, cheapest first,
   - the cheapest single store,
   - the cheapest split across two stores, if it saves money,
   - items it could not match, so the user can pick or skip them.
   The user can change any matched item to a different product.
3. **Offers:** this week's offers in NRW, with items on the user's list highlighted.
4. **Fix a price:** when the user sees a different price in a store, they correct it in
   a couple of taps. The correction is used from then on and marked as user-entered.
5. **Freshness:** every price shows its date and source (website, weekly offer, or
   user-entered), so the user knows how far to trust it.

## Non-goals (for now)

- User accounts, logins, public launch.
- Photo search (snap a product to find it). Planned as the next step after the basics.
- Photo or file upload of the shopping list (typed/pasted text only for now).
- Ordering, delivery, payments, store maps or routing.
- Germany-wide coverage beyond NRW.

## Anti-goals (would make it a failure even if it "works")

- Showing prices as current when they are old or guessed. Stale or estimated data must
  be visibly marked.
- Matching the wrong product silently (e.g. comparing 1L milk with 200ml cream) and
  presenting a misleading "cheapest" total.
- Being fiddly on a phone. If pasting a list and getting the answer takes more than a few
  taps, it has failed its purpose.

## Constraints

- **Price data is the hard part.** No chain offers a public price API. Some publish
  product prices on their websites, some only weekly offers, some neither. The first
  build step is a **source check**: for each store, find what it publishes, whether it
  can be collected reliably, and what its terms of use say. Report the result to the
  owner before building collectors on it. Stores with no usable online source start with
  weekly offers (where available) plus user-entered prices.
- Private use only for now; collect gently (low request rate, once a day, identify the
  client honestly). Revisit terms of use before any public launch.
- This repository is **public**. Nothing private (home address, family data, keys) goes
  into it.
- Phone-first: must work well on a phone browser; desktop is secondary.

## Approaches considered

- **A. Shopping list + offers, phone web app, prices from store websites and weekly
  offers (chosen).** Useful soonest and fits how people shop. Depends on what stores
  publish; gaps filled by user corrections.
- **B. Photo search first.** Impressive, but needs the same price data underneath and
  costs per AI call. Deferred to the next step.
- **C. Crowd-sourced prices from scanned receipts.** Avoids store-site dependence but is
  empty until many people use it. Kept as a possible later source if it goes public.

The owner picked A, with B as the next step.

## Decided by the owner

- Form: a tool that shows products with price comparison, plus list upload.
- List upload: typed or pasted text.
- Region: all of NRW (owner is in Duisburg).
- Stores: discounters, supermarkets, drugstores and others (list above).
- Users: the owner and family now; possibly public later.
- Price corrections are **shared by the whole family**: one person fixes a price and
  everyone sees it. This needs a small shared online store for corrections and
  hand-added stores/prices (a static page alone cannot do it).
- **A public link is fine.** The site may be openly reachable (e.g. GitHub Pages) and
  collected price data may live in the public repo. The owner accepted this knowing
  store terms of use may not allow republishing prices; revisit if a store objects or
  before any public launch.

## Builder's calls (stated to the owner, can be changed)

- Delivered as a phone-friendly website that can be added to the home screen (PWA).
- Code lives in `grocery-compare/` in this repository. The existing `job-agent/` is a
  model for style: Python collectors using the standard library, a static web page.
- Prices refreshed once a day automatically.
- Each price carries date and source.
- **Writing is protected, reading is open:** anyone with the link can view, but adding
  or correcting prices and stores needs a shared family code (no personal accounts).
  The code is never stored in the repo.
- **Correction vs. collected price:** a family correction wins until a newer collected
  price for the same product and store arrives; then the newer one wins. Both stay in
  history, and the shown price says which it is and its date.
- **App/loyalty prices** (Lidl Plus, Payback, Kaufland Card, Rewe app coupons): totals
  use the normal shelf price. Loyalty-only offers are shown, clearly labeled, and a
  setting lets the family say which programs they use so those prices count too.
- **My stores:** a setting to choose which stores the family actually visits (default:
  all). Search shows all stores; list totals and the two-store split use only "my
  stores".
- **If the source check finds thin data:** the first version still ships, using
  whatever each store offers (full prices, weekly offers, or only family-entered
  prices), with each store's data coverage shown. The source check result goes to the
  owner before collector work starts.

## Left to the builder

- Tech stack, data model, how prices are stored and served, and where it is hosted
  (the repo already deploys static pages with GitHub Pages and has a GitHub Actions
  workflow, which may be reused).
- Product matching method (how "similar product" and list lines are matched), as long as
  matches show unit price and the user can override them.
- Which free service stores shared corrections, and how the family code is checked.
- Visual design, within "simple and phone-first".
