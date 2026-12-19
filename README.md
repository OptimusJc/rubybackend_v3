# Ruby Store Backend (Strapi 5)

Headless CMS and API for an interiors store selling **wallpapers, wall murals, window blinds, carpets, window films, contact papers, fluted panels and flatboards**.

- Strapi **5.66** (Node **22 to 26**, see `.nvmrc`; Node 22 LTS is what this project is tested on)
- SQLite locally, PostgreSQL in production
- Cloudinary for media uploads
- REST API for the storefront, admin panel for the shop team

## Quick start

```bash
nvm use                  # Node 22
cp .env.example .env     # then replace every "tobemodified" secret
yarn install
yarn develop             # http://localhost:1337/admin
```

Generate secrets with `node -e "console.log(require('crypto').randomBytes(16).toString('base64'))"`. `APP_KEYS` needs four comma separated values. `ENCRYPTION_KEY` is new in Strapi 5 and must also be set.

On the **first boot** the app creates the 8 top-level categories (plus sub-categories, see `src/bootstrap/categories.js`) and grants the public role read access to the catalogue and create access to the inquiry form. This runs once; later permission changes made in the admin panel are never overwritten. Set `SEED_CATEGORIES=false` to skip the categories.

## Content model

| Type | Purpose |
| --- | --- |
| **Store Product** (`/api/store-products`) | Catalogue items. **Product type** (`mainCategory`, required) is a main category such as Wallpapers; **Sub-category** (`category` in the API, optional) is a sub-category inside it. |
| **Category** (`/api/categories`) | Two-level tree through `parent` / `children`. Top-level categories have no parent. Each has a readable `path` such as `Wallpapers › Kids`. |
| **Banner** (`/api/banners`) | Homepage and promo banners. |
| **Inquiry** (`POST /api/inquiries`) | Quote, order and general requests. Write-only from the API; manage entries in the admin panel. |
| **Blog Post** (`/api/articles`) | Blog posts. Rich-text `content` stored as JSON blocks, cover picture, **Topic** (`blogCategory`), author, date, related products and SEO. |
| **Blog Topic** (`/api/blog-categories`) | Groups blog posts, for example "Decorating tips". No publish step needed. |
| **Portfolio** (`/api/portfolios`) | Past projects: just a **title** and a **picture** per entry. Both are needed to publish. |
| **Product** (`/api/product`) | Older single type kept for the existing frontend, not part of the shop catalogue. See [The older Product type](#the-older-product-type). |
| **Contact** (`/api/contact`) | Single type: phone, WhatsApp, address, hours, social links. |

A Store Product has the shared fields (name, slug, SKU, price, sale price, currency, `pricingUnit`, images, brand, material, colour, finish, pattern), size fields (`widthCm`, `lengthCm`, `thicknessMm`), repeatable **variants** (colourway, size, own price and stock) and free-form **specifications** (label and value, e.g. "Pattern repeat: 64cm"). `madeToMeasure` and `priceOnRequest` cover custom blinds and murals.

`pricingUnit` can be `per-piece`, `per-roll`, `per-sqm`, `per-metre`, `per-panel` or `per-set`.

The older `product` and `contact` types, and the `subCategory`, `parents` and `productInfo` fields on Category, are unchanged so the existing frontend keeps working.

## Managing categories in the admin

Open **Content Manager > Category**. The list reads like a tree (`Wallpapers`, `Wallpapers › Floral`, `Wallpapers › Kids`, ...).

- **Add a main category** (for example Wallpapers): click *Create new entry*, type the **Category name**, leave **Belongs to** empty, click **Save**.
- **Add a sub-category**: type its name, then in **Belongs to** start typing the main category's name and pick it, then **Save**.
- **Saving makes it live.** Categories publish automatically, so nobody needs to learn the Publish button for these.
- **Slugs** (the web address part): leave the box blank and it is made from the name when you save (`Tiles & Stone` becomes `tiles-and-stone`; a repeat gets `-1`). To choose your own, type it, and spaces and capitals are cleaned up for you (`My Rugs PAGE` becomes `my-rugs-page`). Renaming a category does **not** change its slug, so shop links keep working. To rebuild a slug from the name, clear the box and save.
- **Products** pick their category from the same list, shown as `Wallpapers › Kids`, so two "Kids" are never confused. Product slugs work the same way.

### Adding a product

Open **Content Manager > Store Product > Create new entry**.

1. Type the **name**. Leave the slug blank.
2. **Product type** (required): pick a main category, for example Wallpapers. The list is your main categories, so a main category you add later appears here automatically.
3. **Sub-category** (optional): pick a sub-category inside that type, for example `Wallpapers › Kids`. This list shows sub-categories only, and typing narrows it. Leave it empty for types that have no sub-categories (Fluted Panels, Flatboards).
4. Fill in the rest and **Save**. **Publish** when the product should appear in the shop.

If the Sub-category does not belong to the chosen Product type, saving is refused with a message saying which type it belongs to.

The earlier fixed `productType` list is hidden and kept up to date automatically for the original eight types (so older API filters such as `filters[productType][$eq]=carpet` still work). For new code, filter on `mainCategory` and `category`.

### SEO (search engines)

Categories and products both have a **Search engines (SEO)** box at the bottom of the form: click it and choose **Empty entry** to fill in a **Page title** (up to 70 characters), **Page description** (up to 170) and **Share picture**. It is optional, and categories are the best place to spend the effort: they are the pages that rank for broad searches such as "window blinds".

Anything left blank is filled in by the API, so the storefront can always read `seo.metaTitle`, `seo.metaDescription` and `seo.shareImage` without its own fallback code:

| Left blank | Category uses | Product uses |
| --- | --- | --- |
| Page title | the name | the name |
| Page description | the description | the short description, else the description |
| Share picture | the category picture | the cover image, else the first image |

Text is cleaned of formatting and cut at a word boundary to fit (70 / 160 characters). Nothing is invented: a category with no description gets no description. Hand-written values are never changed. The storefront still has to put these values into each page's `<head>`. The logic is in `src/utils/seo.js`.

The system stops common mistakes with a plain message: a missing Product type, a category that does not sit inside the chosen type, a category inside itself, a sub-category inside a sub-category (two levels only), deleting a category that still has sub-categories, and the same name twice in one place. The rules live in `src/bootstrap/category-rules.js` and `src/bootstrap/product-rules.js`; the dropdown filtering is in `src/middlewares/admin-pickers.js`; the form layout and wording are in `src/bootstrap/admin-layout.js` and are applied once per `LAYOUT_VERSION`, so later changes made in the admin (Content-Type Builder, *Configure the view*) are kept.

The old `subCategory`, `parents` and `productInfo` fields still exist in the database and API but are hidden in the admin.

## API examples

```
GET  /api/categories?filters[parent][id][$null]=true&sort=sortOrder      top-level categories
GET  /api/store-products?filters[mainCategory][slug][$eq]=carpets&pagination[pageSize]=12   all carpets
GET  /api/store-products?filters[category][slug][$eq]=window-blinds-zebra-blinds            one sub-category
GET  /api/store-products?filters[mainCategory][slug][$eq]=window-blinds                     all blinds
GET  /api/store-products?filters[isFeatured][$eq]=true&sort=sortOrder
GET  /api/store-products?filters[slug][$eq]=my-product                    product page by slug
GET  /api/store-products/:documentId                                      one product (Strapi 5 uses documentId, not the numeric id)
GET  /api/store-products?filters[name][$containsi]=floral                 search
POST /api/inquiries    { "data": { "type": "quote", "customerName": "...", "phone": "...", "items": [...] } }
```

Product and category list endpoints populate images, category, variants and specifications by default. Pass your own `populate` to override, or add `?pLevel` (optionally `?pLevel=3`) to populate nested relations deeply.

### Strapi 5 response shape

Responses are flat: fields sit directly on each entry (`entry.name`), not under `entry.attributes`, and relations are plain objects or arrays (`product.category.name`, not `product.category.data.attributes.name`). Entries are addressed by `documentId`, and relations in requests connect by `documentId`, for example `"category": { "connect": [{ "documentId": "..." }] }`. Only published entries are returned by the public API.

## Bulk product import (CSV)

For loading many products at once. In the admin panel open **Import products** (left menu, upload icon; shown to anyone allowed to create Store Products).

1. **Download template** and fill it in with Excel or Google Sheets, one product per row. Required: **Name** and **Product type**.
2. Save as **CSV** and **Choose file**.
3. **Check file** lists every problem without saving anything, then **Import** saves the valid rows and skips the rest, with the reason shown per row.

| Column | Notes |
| --- | --- |
| Product type | A main category name or slug, e.g. `Window Blinds`. |
| Sub-category | Optional sub-category inside that type, e.g. `Zebra Blinds`. Must belong to the chosen type. |
| SKU | The product code. A SKU that already exists **updates** that product (empty cells keep the existing value); a new SKU creates one. |
| Price, Sale price | `1850`, `1,850` and `KES 1850` all work. |
| Pricing unit | `per-roll`, `per roll`, `per sqm`, ... (per-piece, per-roll, per-sqm, per-metre, per-panel, per-set). |
| In stock, Featured, New arrival, Made to measure, Price on request | `yes` / `no`. |
| Publish | `yes` publishes the product; empty or `no` saves new products as Draft. Updating a live product without Publish `yes` leaves it Modified until published. |
| Slug | Optional; made from the name when empty. |

Also accepted: Short description, Description, Brand, Material, Colour, Finish, Pattern, Width (cm), Length (cm), Thickness (mm), Stock, Currency (default KES). Semicolon-separated files from some Excel regions work too. Up to 1000 rows per file. Pictures, variants and SEO are not in the CSV; add them on each product afterwards. Unknown columns are ignored and reported.

Sample files for trying it out are in `samples/` (see `samples/README.md`).

Technical: the page calls `GET /admin/product-import/template` and `POST /admin/product-import/run` (`{ csv, mode: "check" | "import" }`). Both need an admin login with permission to create Store Products. The logic is in `src/bootstrap/product-import.js`, the page in `src/admin/`.

## Portfolio

Each portfolio entry is a **title** and a **picture**. In the admin: **Content Manager > Portfolio > Create new entry**, type the title, add the picture, **Publish**. A project cannot be published without both.

```
GET /api/portfolios                  all published projects, newest first, picture included
GET /api/portfolios/:documentId      one project
```

```json
{ "data": [ { "documentId": "...", "title": "Hotel lobby", "image": { "url": "/uploads/lobby.png", "width": 1200, "height": 800 } } ] }
```

With Cloudinary the picture `url` is already absolute; locally it is a path, so prefix the API address. `sort`, `pagination` and `filters[title][$containsi]=villa` work as on the other endpoints.

Upgrading: Portfolio used to be a single entry holding a list of items at `/api/portfolio`. It is now one entry per project at `/api/portfolios`, so update the website's request. Items stored in the old shape are not carried over; re-add them as separate entries.

## The older Product type

**Content Manager > Product** (`api::product.product`, API `/api/product`) is a leftover from the original project, before Store Product existed. It is a single type, so there is exactly one of it: a single page of content whose only field is a repeatable list of items (title, rich-text description, picture), the same item shape the old Portfolio used. It was a simple way to edit one "our products" style showcase list on a page; it is not the shop catalogue.

- It has no prices, categories, SKUs, variants, stock or inquiry link, so nothing in the store logic uses it (searching, product type and sub-category rules, bulk import, SEO fallbacks and the publish guide all work on **Store Product**).
- Its API returns nothing until someone adds items and publishes the page, and items and pictures only appear with `populate` (for example `?populate[products][populate]=image`).
- It is kept, untouched, so the existing frontend keeps working. If the website does not call `/api/product`, it can be removed. Use Store Product for everything you sell.

## Blog

### Writing a post (admin)

1. **Content Manager > Blog Post > Create new entry**.
2. Fill in **Title** and write the **Post** (toolbar: headings, bold, lists, links, quotes, pictures). Only these two are required.
3. Optional: **Cover picture**, **Topic**, **Short summary**, **Written by**, **Products mentioned**, **Search engines (SEO)**.
4. **Save** keeps it as a Draft; **Publish** puts it on the website. Unpublish from the same screen (see the publish and unpublish guide).

Made automatically, and editable: the web address (slug) from the title; the date (today) when blank; the short summary from the start of the post when blank (clear it and save to make a fresh one); the reading time in minutes. Blank SEO title and description fall back to the post title and short summary. Topics are created under **Content Manager > Blog Topic**.

### Fetching posts (API)

```
GET /api/blog-categories?sort=name                                    topics
GET /api/articles?pagination[pageSize]=9                              latest posts, newest first (no body text)
GET /api/articles?filters[blogCategory][slug][$eq]=decorating-tips    posts in one topic
GET /api/articles?filters[isFeatured][$eq]=true                       featured posts
GET /api/articles?filters[slug][$eq]=how-to-choose-a-wallpaper        one full post, with content, cover, topic, related products
GET /api/articles?filters[title][$containsi]=wallpaper                search
```

The list returns title, slug, excerpt, authorName, publishedOn, isFeatured, readingMinutes, coverImage, blogCategory and seo, so blog cards stay light. A request filtered by `slug` returns the whole post, including `content`. Pass your own `fields` / `populate` to change either.

### Rendering on the React site

`content` is Strapi's "blocks" JSON. Render it with the official renderer:

```
npm install @strapi/blocks-react-renderer
```

```jsx
import { BlocksRenderer } from '@strapi/blocks-react-renderer';

const API = process.env.REACT_APP_API_URL; // or your Vercel env var

export async function getPost(slug) {
  const res = await fetch(`${API}/api/articles?filters[slug][$eq]=${encodeURIComponent(slug)}`);
  const { data } = await res.json();
  return data[0] || null; // null: show a 404 page
}

export function Post({ post }) {
  const cover = post.coverImage?.url;
  return (
    <article>
      <title>{post.seo.metaTitle}</title>
      {cover && <img src={cover} alt={post.coverImage.alternativeText || post.title} />}
      <h1>{post.title}</h1>
      <p>{post.publishedOn} · {post.readingMinutes} min read</p>
      <BlocksRenderer content={post.content} />
    </article>
  );
}
```

Image `url` is already absolute when Cloudinary is used. Locally it is a path such as `/uploads/...`, so prefix it with the API address. Remember the website needs a redeploy or revalidate when a post is published or unpublished if pages are built ahead of time.

## Inquiry form protections

The public inquiry endpoint only accepts whitelisted fields, always stores `status: "new"`, requires a phone number or email, limits items to 50, rate limits to 5 submissions per 10 minutes per IP (`INQUIRY_RATE_MAX`, `INQUIRY_RATE_WINDOW_MS`), and silently drops submissions that fill the hidden `website` honeypot field. The rate limiter is in memory per instance, so also limit at your proxy or CDN if you run several instances. Add a hidden, empty `website` input to the storefront form.

## Deployment

Set `NODE_ENV=production` and the variables in `.env.example`:

- `APP_URL`, `DATABASE_*` (PostgreSQL), and the secrets (`APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `ENCRYPTION_KEY`, `JWT_SECRET`)
- `CORS_ORIGINS`: comma separated storefront origins (production domain and any preview domains)
- `CLOUDINARY_NAME`, `CLOUDINARY_KEY`, `CLOUDINARY_SECRET`: required, because most hosts have no persistent disk
- `DATABASE_SSL_SELF=false` keeps TLS certificate verification on. Set it to `true` only for a database with a self-signed certificate.

Run `yarn build` then `yarn start`.

## Things to do in the admin panel

- Settings > Users & Permissions > Advanced settings: turn off **Enable sign-ups** if the store has no customer accounts. The default public role can call `/api/auth/local/register`.
- Create an API token for server-side calls (for example from Vercel functions) instead of widening public permissions.

## Upgrading an existing Strapi 4 database

This branch upgrades Strapi 4.26 to 5.66. Strapi 5 migrates the database schema automatically on first boot (it adds `document_id` columns), and the migration cannot be undone. **Back up the production database first**, run the upgrade against a copy, check the admin panel and the API, then deploy. API clients must move to the flat response shape and `documentId`s described above, and replace `populate=deep` with `pLevel`.
