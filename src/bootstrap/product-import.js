'use strict';

/**
 * Bulk product import from a CSV file (Excel: File > Save as > CSV).
 *
 * Staff use it from the admin panel (menu: "Import products"). It talks to two
 * admin-only endpoints, which need a logged-in admin who is allowed to create
 * Store Products:
 *
 *   GET  /admin/product-import/template   a CSV template with real category names
 *   POST /admin/product-import/run        { csv: "<file text>", mode: "check" | "import" }
 *
 * Rules:
 *  - "check" reads the whole file and reports every problem without saving.
 *  - "import" saves every valid row and skips the ones with problems.
 *  - A row whose SKU already exists UPDATES that product; otherwise it creates
 *    a new one. On an update, blank cells leave the existing value alone.
 *  - New products are saved as Draft unless the Publish column says yes.
 *  - Pictures are not part of the CSV; add them afterwards in the admin.
 *  - Product type and Sub-category follow the same rules as the product form, so
 *    the Sub-category must sit inside the chosen Product type.
 */

const slugifyLib = require('@sindresorhus/slugify');
const { errors } = require('@strapi/utils');

const slugify = slugifyLib.default || slugifyLib;
const { ForbiddenError, ValidationError } = errors;

const PRODUCT = 'api::store-product.store-product';
const CATEGORY = 'api::category.category';
const MAX_ROWS = 1000;

const norm = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const same = (a, b) => norm(a) !== '' && norm(a) === norm(b);

// Column heading (letters and digits only, lowercase) -> what it fills in.
const COLUMN_ALIASES = {
  name: ['name', 'productname', 'title'],
  type: ['producttype', 'type', 'maincategory'],
  category: ['category', 'subcategory'],
  sku: ['sku', 'code', 'productcode'],
  slug: ['slug', 'webaddress'],
  price: ['price'],
  salePrice: ['saleprice', 'offerprice'],
  currency: ['currency'],
  pricingUnit: ['pricingunit', 'unit', 'soldper'],
  shortDescription: ['shortdescription', 'summary'],
  description: ['description', 'details'],
  brand: ['brand'],
  material: ['material'],
  color: ['colour', 'color'],
  finish: ['finish'],
  pattern: ['pattern'],
  widthCm: ['widthcm', 'width'],
  lengthCm: ['lengthcm', 'length'],
  thicknessMm: ['thicknessmm', 'thickness'],
  inStock: ['instock'],
  stock: ['stock', 'quantity'],
  isFeatured: ['featured', 'isfeatured'],
  isNewArrival: ['newarrival', 'isnewarrival'],
  madeToMeasure: ['madetomeasure'],
  priceOnRequest: ['priceonrequest'],
  publish: ['publish', 'published'],
};

const TEXT_FIELDS = ['brand', 'material', 'color', 'finish', 'pattern', 'shortDescription', 'description'];
const DECIMAL_FIELDS = ['price', 'salePrice', 'widthCm', 'lengthCm', 'thicknessMm'];
const DECIMAL_LABELS = { price: 'Price', salePrice: 'Sale price', widthCm: 'Width', lengthCm: 'Length', thicknessMm: 'Thickness' };
const BOOLEAN_LABELS = { inStock: 'In stock', isFeatured: 'Featured', isNewArrival: 'New arrival', madeToMeasure: 'Made to measure', priceOnRequest: 'Price on request' };
const BOOLEAN_FIELDS = ['inStock', 'isFeatured', 'isNewArrival', 'madeToMeasure', 'priceOnRequest'];

const TEMPLATE_HEADERS = [
  'Name',
  'Product type',
  'Sub-category',
  'SKU',
  'Price',
  'Sale price',
  'Currency',
  'Pricing unit',
  'Short description',
  'Description',
  'Brand',
  'Material',
  'Colour',
  'Finish',
  'Pattern',
  'Width (cm)',
  'Length (cm)',
  'Thickness (mm)',
  'In stock',
  'Stock',
  'Featured',
  'New arrival',
  'Made to measure',
  'Price on request',
  'Publish',
  'Slug',
];

function csvCell(value) {
  const text = value === undefined || value === null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvLine = (cells) => cells.map(csvCell).join(',');

function toNumber(raw) {
  const text = String(raw)
    .trim()
    .replace(/^(kes|ksh|kshs|ksh\.)\s*/i, '')
    .replace(/(?<=\d),(?=\d{3}(\D|$))/g, '')
    .replace(/\s/g, '');
  return /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
}

function toBoolean(raw) {
  const text = String(raw).trim().toLowerCase();
  if (['yes', 'y', 'true', '1'].includes(text)) return true;
  if (['no', 'n', 'false', '0'].includes(text)) return false;
  return null;
}

function toPricingUnit(raw, allowed) {
  let text = slugify(String(raw));
  const synonyms = { sqm: 'per-sqm', m2: 'per-sqm', 'sq-m': 'per-sqm', 'per-m2': 'per-sqm', meter: 'per-metre', metre: 'per-metre', 'per-meter': 'per-metre', m: 'per-metre' };
  if (synonyms[text]) text = synonyms[text];
  if (!text.startsWith('per-')) text = `per-${text}`;
  return allowed.includes(text) ? text : null;
}

// Loaded when first used, so a missing install only affects the import page,
// not the whole admin panel.
function loadParser() {
  try {
    return require('csv-parse/sync').parse;
  } catch (error) {
    throw new ValidationError(
      'The CSV reader is not installed on the server yet. Run "yarn install" and restart Strapi.'
    );
  }
}

function readCsv(text) {
  const parse = loadParser();
  const clean = String(text || '').replace(/^﻿/, '');
  if (!clean.trim()) throw new ValidationError('The file is empty.');

  // Excel in some regions saves with semicolons instead of commas.
  const firstLine = clean.split(/\r?\n/, 1)[0];
  const delimiter = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';

  try {
    return parse(clean, {
      delimiter,
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    });
  } catch (error) {
    throw new ValidationError(`The file could not be read as CSV (${error.message}).`);
  }
}

/** Looks up categories once per import. */
async function loadCategories(strapi) {
  const rows = await strapi.db.query(CATEGORY).findMany({ populate: { parent: true } });
  const byDocument = new Map();
  for (const row of rows) {
    if (!byDocument.has(row.documentId)) byDocument.set(row.documentId, row);
  }
  const all = [...byDocument.values()].map((row) => ({
    documentId: row.documentId,
    name: row.name,
    slug: row.slug,
    parentId: row.parent ? row.parent.documentId : null,
    parentName: row.parent ? row.parent.name : null,
  }));
  return { mains: all.filter((c) => !c.parentId), subs: all.filter((c) => c.parentId) };
}

function matchesCategory(category, text) {
  return (
    same(category.name, text) ||
    same(category.slug, text) ||
    (category.parentName && same(`${category.parentName} ${category.name}`, text))
  );
}

async function buildPlan(strapi, csvText) {
  const table = readCsv(csvText);
  const [headerRow, ...dataRows] = table;

  // Which column is which.
  const columns = {};
  const ignored = [];
  headerRow.forEach((heading, index) => {
    const key = norm(heading);
    const field = Object.keys(COLUMN_ALIASES).find((name) => COLUMN_ALIASES[name].includes(key));
    if (field && columns[field] === undefined) columns[field] = index;
    else if (String(heading).trim()) ignored.push(String(heading).trim());
  });

  const missing = [];
  if (columns.name === undefined) missing.push('Name');
  if (columns.type === undefined) missing.push('Product type');
  if (missing.length) {
    throw new ValidationError(
      `The first row must have these column headings: ${missing.join(', ')}. Download the template to see them all.`
    );
  }
  if (dataRows.length === 0) throw new ValidationError('The file has headings but no products.');
  if (dataRows.length > MAX_ROWS) {
    throw new ValidationError(`The file has ${dataRows.length} products. Please import at most ${MAX_ROWS} at a time.`);
  }

  const { mains, subs } = await loadCategories(strapi);
  const pricingUnits = strapi.contentTypes[PRODUCT].attributes.pricingUnit.enum;

  const skus = dataRows
    .map((row) => String(row[columns.sku] || '').trim())
    .filter(Boolean);
  const existingRows = skus.length
    ? await strapi.db.query(PRODUCT).findMany({ where: { sku: { $in: skus } } })
    : [];
  const existingBySku = new Map(existingRows.map((row) => [String(row.sku).toLowerCase(), row.documentId]));

  const seenSkus = new Map();
  const rows = dataRows.map((cells, index) => {
    const line = index + 2; // the heading row is line 1
    const get = (field) => (columns[field] === undefined ? '' : String(cells[columns[field]] || '').trim());
    const problems = [];
    const data = {};

    const name = get('name');
    const sku = get('sku');
    const entry = { line, name, sku, action: 'create', publish: false, problems, data };

    // A SKU that already exists means "update that product": blank cells then keep what is there.
    const existingId = sku ? existingBySku.get(sku.toLowerCase()) : undefined;
    if (existingId) {
      entry.action = 'update';
      entry.documentId = existingId;
    }
    const isUpdate = entry.action === 'update';

    if (name.length >= 2) data.name = name;
    else if (!isUpdate || name) problems.push('Name is missing (at least 2 letters).');

    // Product type and Sub-category
    const typeText = get('type');
    let type = null;
    if (!typeText) {
      if (!isUpdate) problems.push('Product type is missing.');
      else if (get('category')) problems.push('Fill in Product type too when you change Sub-category.');
    } else {
      type = mains.find((main) => matchesCategory(main, typeText));
      if (!type) {
        problems.push(
          `Product type "${typeText}" is not one of: ${mains.map((main) => main.name).join(', ')}.`
        );
      } else {
        data.mainCategory = type.documentId;
      }
    }

    const categoryText = get('category');
    if (categoryText && type) {
      const inside = subs.filter((sub) => sub.parentId === type.documentId);
      const found = inside.find((sub) => matchesCategory(sub, categoryText));
      if (found) {
        data.category = found.documentId;
      } else {
        const anywhere = subs.find((sub) => matchesCategory(sub, categoryText));
        problems.push(
          anywhere
            ? `Sub-category "${categoryText}" belongs to ${anywhere.parentName}, not ${type.name}.`
            : inside.length
              ? `Sub-category "${categoryText}" was not found in ${type.name}. Choose one of: ${inside.map((sub) => sub.name).join(', ')}.`
              : `${type.name} has no sub-categories, so leave Sub-category empty.`
        );
      }
    }

    // SKU: duplicates in the file, existing products
    if (sku) {
      data.sku = sku;
      const key = sku.toLowerCase();
      if (seenSkus.has(key)) {
        problems.push(`SKU "${sku}" is already used on line ${seenSkus.get(key)} of this file.`);
      } else {
        seenSkus.set(key, line);
      }
    }

    const slug = get('slug');
    if (slug) data.slug = slug;

    for (const field of TEXT_FIELDS) {
      const value = get(field);
      if (value) data[field] = value;
    }
    if (data.shortDescription && data.shortDescription.length > 300) {
      problems.push('Short description is longer than 300 characters.');
    }

    for (const field of DECIMAL_FIELDS) {
      const value = get(field);
      if (!value) continue;
      const number = toNumber(value);
      if (Number.isNaN(number)) problems.push(`${DECIMAL_LABELS[field]} "${value}" is not a number.`);
      else data[field] = number;
    }

    const stock = get('stock');
    if (stock) {
      const number = toNumber(stock);
      if (Number.isNaN(number) || !Number.isInteger(number)) problems.push(`Stock "${stock}" must be a whole number.`);
      else data.stock = number;
    }

    const currency = get('currency');
    if (currency) {
      if (/^[A-Za-z]{3}$/.test(currency)) data.currency = currency.toUpperCase();
      else problems.push(`Currency "${currency}" must be 3 letters, for example KES.`);
    }

    const unit = get('pricingUnit');
    if (unit) {
      const value = toPricingUnit(unit, pricingUnits);
      if (value) data.pricingUnit = value;
      else problems.push(`Pricing unit "${unit}" must be one of: ${pricingUnits.join(', ')}.`);
    }

    for (const field of BOOLEAN_FIELDS) {
      const value = get(field);
      if (!value) continue;
      const flag = toBoolean(value);
      if (flag === null) problems.push(`${BOOLEAN_LABELS[field]} "${value}" must be yes or no.`);
      else data[field] = flag;
    }

    const publish = get('publish');
    if (publish) {
      const flag = toBoolean(publish);
      if (flag === null) problems.push(`"${publish}" in Publish must be yes or no.`);
      else entry.publish = flag;
    }

    return entry;
  });

  return { rows, ignored, matched: Object.keys(columns) };
}

function summarise(plan, mode, results) {
  const rows = plan.rows.map((row) => {
    const result = results && results.get(row.line);
    const problems = result && result.error ? [...row.problems, result.error] : row.problems;
    let status;
    if (problems.length) status = 'error';
    else if (mode === 'import') status = row.action === 'update' ? 'updated' : 'created';
    else status = row.action === 'update' ? 'will-update' : 'will-create';
    return { line: row.line, name: row.name, sku: row.sku, status, published: Boolean(result && result.published), problems };
  });

  const count = (...statuses) => rows.filter((row) => statuses.includes(row.status)).length;
  return {
    mode,
    total: rows.length,
    created: count('created', 'will-create'),
    updated: count('updated', 'will-update'),
    errors: count('error'),
    published: rows.filter((row) => row.published).length,
    ignoredColumns: plan.ignored,
    rows,
  };
}

async function run(strapi, ctx, csvText, mode) {
  const plan = await buildPlan(strapi, csvText);
  const ability = ctx.state.userAbility;

  if (mode !== 'import') return summarise(plan, 'check');

  const wantsPublish = plan.rows.some((row) => row.publish);
  if (wantsPublish && !ability.can('plugin::content-manager.explorer.publish', PRODUCT)) {
    throw new ForbiddenError('You are not allowed to publish products. Set Publish to no, or ask an administrator.');
  }

  const results = new Map();
  for (const row of plan.rows) {
    if (row.problems.length) continue;
    try {
      let documentId = row.documentId;
      if (row.action === 'update') {
        await strapi.documents(PRODUCT).update({ documentId, data: row.data });
      } else {
        const created = await strapi.documents(PRODUCT).create({ data: row.data });
        documentId = created.documentId;
      }
      if (row.publish) {
        await strapi.documents(PRODUCT).publish({ documentId });
        results.set(row.line, { published: true });
      }
    } catch (error) {
      results.set(row.line, { error: error.message || 'This row could not be saved.' });
    }
  }
  return summarise(plan, 'import', results);
}

async function template(strapi) {
  const { mains, subs } = await loadCategories(strapi);
  const lines = [csvLine(TEMPLATE_HEADERS)];

  const main = mains[0];
  const sub = main && subs.find((candidate) => candidate.parentId === main.documentId);
  if (main) {
    const blank = (values) => TEMPLATE_HEADERS.map((heading) => values[heading] || '');
    lines.push(
      csvLine(
        blank({
          Name: 'Example product (replace me)',
          'Product type': main.name,
          'Sub-category': sub ? sub.name : '',
          SKU: 'EX-001',
          Price: '2500',
          Currency: 'KES',
          'Pricing unit': 'per-roll',
          'Short description': 'One line shown on product cards',
          Colour: 'Grey',
          'In stock': 'yes',
          Featured: 'no',
          Publish: 'no',
        })
      )
    );
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

function registerProductImportRoutes(strapi) {
  const guard = (ctx) => {
    const ability = ctx.state.userAbility;
    if (!ability || !ability.can('plugin::content-manager.explorer.create', PRODUCT)) {
      throw new ForbiddenError('You are not allowed to create products.');
    }
  };

  strapi.server.routes({
    type: 'admin',
    prefix: '/admin',
    routes: [
      {
        method: 'GET',
        path: '/product-import/template',
        handler: async (ctx) => {
          guard(ctx);
          ctx.body = { csv: await template(strapi) };
        },
        config: { policies: ['admin::isAuthenticatedAdmin'] },
        info: { pluginName: 'admin' },
      },
      {
        method: 'POST',
        path: '/product-import/run',
        handler: async (ctx) => {
          guard(ctx);
          const body = ctx.request.body || {};
          if (typeof body.csv !== 'string') throw new ValidationError('No file was received.');
          ctx.body = await run(strapi, ctx, body.csv, body.mode === 'import' ? 'import' : 'check');
        },
        config: { policies: ['admin::isAuthenticatedAdmin'] },
        info: { pluginName: 'admin' },
      },
    ],
  });
}

module.exports = { registerProductImportRoutes, buildPlan, TEMPLATE_HEADERS };
