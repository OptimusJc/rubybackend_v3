'use strict';

/**
 * Rules for the "Product type" and "Category" fields on a Store Product.
 *
 *  - Product type (the `mainCategory` field) is required and must be a main
 *    category such as Wallpapers. It follows whatever main categories exist, so
 *    adding a new main category adds a new product type.
 *  - Category is optional and must be a sub-category inside the chosen type
 *    (Fluted Panels and Flatboards have none, so it cannot be required).
 *  - The older fixed-list `productType` field is filled in automatically for
 *    the original eight types, so existing data and API filters keep working.
 *
 * The admin dropdowns are narrowed by src/middlewares/admin-pickers.js; the
 * checks here make sure the rules also hold for the API and for imports.
 */

const { errors } = require('@strapi/utils');
const { intendedDocumentId } = require('./category-rules');

const { ValidationError } = errors;

const CATEGORY = 'api::category.category';
const PRODUCT = 'api::store-product.store-product';

// Slug of each original main category -> value of the legacy fixed-list field.
const LEGACY_TYPE_BY_SLUG = {
  wallpapers: 'wallpaper',
  'wall-murals': 'wall-mural',
  'window-blinds': 'window-blind',
  carpets: 'carpet',
  'window-films': 'window-film',
  'contact-papers': 'contact-paper',
  'fluted-panels': 'fluted-panel',
  flatboards: 'flatboard',
};
const SLUG_BY_LEGACY_TYPE = Object.fromEntries(
  Object.entries(LEGACY_TYPE_BY_SLUG).map(([slug, type]) => [type, slug])
);

const categoryDb = (strapi) => strapi.db.query(CATEGORY);
const productDb = (strapi) => strapi.db.query(PRODUCT);

async function checkTypeAndCategory(strapi, ctx, data) {
  const isCreate = ctx.action === 'create';

  const typeInSave = await intendedDocumentId(strapi, data.mainCategory);
  const categoryInSave = await intendedDocumentId(strapi, data.category);

  const existing = isCreate
    ? null
    : await productDb(strapi).findOne({
        where: { documentId: ctx.params.documentId },
        populate: { mainCategory: true, category: true },
      });

  const typeId = typeInSave !== undefined ? typeInSave : existing && existing.mainCategory && existing.mainCategory.documentId;
  const categoryId = categoryInSave !== undefined ? categoryInSave : existing && existing.category && existing.category.documentId;

  if (!typeId) {
    throw new ValidationError('Please choose a Product type (a main category such as Wallpapers).');
  }

  const type = await categoryDb(strapi).findOne({
    where: { documentId: typeId },
    populate: { parent: true },
  });
  if (!type) throw new ValidationError('The chosen Product type could not be found.');
  if (type.parent) {
    throw new ValidationError(
      `"${type.path || type.name}" is a sub-category. Product type must be a main category such as Wallpapers; choose it under Sub-category instead.`
    );
  }

  // Keep the older fixed-list field in step (null for main categories added later).
  if (typeInSave !== undefined) {
    data.productType = LEGACY_TYPE_BY_SLUG[type.slug] || null;
  }

  // Only re-check the category when this save touches the type or the category.
  const touched = isCreate || typeInSave !== undefined || categoryInSave !== undefined;
  if (!touched || !categoryId) return;

  const category = await categoryDb(strapi).findOne({
    where: { documentId: categoryId },
    populate: { parent: true },
  });
  if (!category) throw new ValidationError('The chosen Sub-category could not be found.');

  if (!category.parent) {
    throw new ValidationError(
      `"${category.name}" is a main category. Pick it as the Product type, and use Sub-category only for a sub-category inside it (or leave Sub-category empty).`
    );
  }
  if (category.parent.documentId !== type.documentId) {
    throw new ValidationError(
      `"${category.path || category.name}" is not inside "${type.name}". Choose a sub-category under ${type.name}, or change the Product type.`
    );
  }
}

function registerProductRules(strapi) {
  strapi.documents.use(async (ctx, next) => {
    if (ctx.uid !== PRODUCT) return next();

    const isWrite = ctx.action === 'create' || ctx.action === 'update';
    const data = ctx.params && ctx.params.data;

    if (isWrite && data && typeof data === 'object') {
      await checkTypeAndCategory(strapi, ctx, data);
    }

    return next();
  });
}

/**
 * Products saved before "Product type" became a main-category choice get one:
 * from their old fixed-list type when it matches a main category, otherwise
 * from their category. A product whose "category" was really a main category
 * keeps that as its Product type and its Category is cleared (that's now the
 * type). Runs on every boot but only touches products still missing a type.
 */
async function backfillProductTypes(strapi) {
  const db = productDb(strapi);
  const rows = await db.findMany({
    where: { mainCategory: { id: { $null: true } } },
    populate: { category: { populate: { parent: true } } },
  });
  if (!rows.length) return;

  let updated = 0;
  for (const row of rows) {
    let typeDocumentId = null;

    const legacySlug = row.productType && SLUG_BY_LEGACY_TYPE[row.productType];
    if (legacySlug) {
      const match = await categoryDb(strapi).findOne({ where: { slug: legacySlug } });
      typeDocumentId = match && match.documentId;
    }
    if (!typeDocumentId && row.category) {
      typeDocumentId = row.category.parent ? row.category.parent.documentId : row.category.documentId;
    }
    if (!typeDocumentId) continue;

    // Draft rows link to draft categories and published rows to published ones.
    const typeRow = await categoryDb(strapi).findOne({
      where: {
        documentId: typeDocumentId,
        publishedAt: row.publishedAt ? { $notNull: true } : { $null: true },
      },
    });
    if (!typeRow) continue;

    const data = { mainCategory: typeRow.id };
    if (row.category && !row.category.parent) data.category = null;

    await db.update({ where: { id: row.id }, data });
    updated += 1;
  }

  strapi.log.info(`[products] Set the Product type on ${updated} existing product entries`);
}

module.exports = { registerProductRules, backfillProductTypes };
