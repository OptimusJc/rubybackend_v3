# Ruby Store Backend (Strapi 4)

Headless CMS and API for an interiors store selling **wallpapers, wall murals, window blinds, carpets, window films, contact papers, fluted panels and flatboards**.

- Strapi **4.26.2** (Node **18 to 20**; Strapi 4 does not support Node 22 yet, see `.nvmrc`)
- SQLite locally, PostgreSQL in production
- Cloudinary for media uploads
- REST API for the storefront, admin panel for the shop team

## Quick start

```bash
nvm use                  # Node 20
cp .env.example .env     # then replace every "tobemodified" secret
yarn install
yarn develop             # http://localhost:1337/admin
```

Generate secrets with `node -e "console.log(require('crypto').randomBytes(16).toString('base64'))"`. `APP_KEYS` needs four comma separated values.

On the **first boot** the app creates the 8 top-level categories (plus sub-categories, see `src/bootstrap/categories.js`) and grants the public role read access to the catalogue and create access to the inquiry form. This runs once; later permission changes made in the admin panel are never overwritten. Set `SEED_CATEGORIES=false` to skip the categories.

## Content model

| Type | Purpose |
| --- | --- |
| **Store Product** (`/api/store-products`) | Catalogue items. `productType` is one of `wallpaper`, `wall-mural`, `window-blind`, `carpet`, `window-film`, `contact-paper`, `fluted-panel`, `flatboard`. |
| **Category** (`/api/categories`) | Two-level tree through `parent` / `children`. Top-level categories have no parent. |
| **Banner** (`/api/banners`) | Homepage and promo banners. |
| **Inquiry** (`POST /api/inquiries`) | Quote, order and general requests. Write-only from the API; manage entries in the admin panel. |
| **Contact** (`/api/contact`) | Single type: phone, WhatsApp, address, hours, social links. |

A Store Product has the shared fields (name, slug, SKU, price, sale price, currency, `pricingUnit`, images, brand, material, colour, finish, pattern), size fields (`widthCm`, `lengthCm`, `thicknessMm`), repeatable **variants** (colourway, size, own price and stock) and free-form **specifications** (label and value, e.g. "Pattern repeat: 64cm"). `madeToMeasure` and `priceOnRequest` cover custom blinds and murals.

`pricingUnit` can be `per-piece`, `per-roll`, `per-sqm`, `per-metre`, `per-panel` or `per-set`.

The older `product`, `portfolio` and `contact` types, and the `subCategory`, `parents` and `productInfo` fields on Category, are unchanged so the existing frontend keeps working. Migrate content to Store Product when ready, then remove them.

## API examples

```
GET  /api/categories?filters[parent][id][$null]=true&sort=sortOrder      top-level categories
GET  /api/store-products?filters[productType][$eq]=carpet&pagination[pageSize]=12
GET  /api/store-products?filters[category][slug][$eq]=window-blinds-zebra-blinds
GET  /api/store-products?filters[category][parent][slug][$eq]=window-blinds   all blinds
GET  /api/store-products?filters[isFeatured][$eq]=true&sort=sortOrder
GET  /api/store-products?filters[slug][$eq]=my-product                    product page by slug
GET  /api/store-products?filters[name][$containsi]=floral                 search
POST /api/inquiries    { "data": { "type": "quote", "customerName": "...", "phone": "...", "items": [...] } }
```

Product and category list endpoints populate images, category, variants and specifications by default. Pass your own `populate` to override.

## Inquiry form protections

The public inquiry endpoint only accepts whitelisted fields, always stores `status: "new"`, requires a phone number or email, limits items to 50, rate limits to 5 submissions per 10 minutes per IP (`INQUIRY_RATE_MAX`, `INQUIRY_RATE_WINDOW_MS`), and silently drops submissions that fill the hidden `website` honeypot field. The rate limiter is in memory per instance, so also limit at your proxy or CDN if you run several instances. Add a hidden, empty `website` input to the storefront form.

## Deployment

Set `NODE_ENV=production` and the variables in `.env.example`:

- `APP_URL`, `DATABASE_*` (PostgreSQL), and the four secrets
- `CORS_ORIGINS`: comma separated storefront origins (production domain and any preview domains)
- `CLOUDINARY_NAME`, `CLOUDINARY_KEY`, `CLOUDINARY_SECRET`: required, because most hosts have no persistent disk
- `DATABASE_SSL_SELF=false` keeps TLS certificate verification on. Set it to `true` only for a database with a self-signed certificate.

Run `yarn build` then `yarn start`.

## Things to do in the admin panel

- Settings > Users & Permissions > Advanced settings: turn off **Enable sign-ups** if the store has no customer accounts. The default public role can call `/api/auth/local/register`.
- Create an API token for server-side calls (for example from Vercel functions) instead of widening public permissions.
