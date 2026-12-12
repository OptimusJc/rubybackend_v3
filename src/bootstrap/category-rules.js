'use strict';

/**
 * Rules that keep categories and slugs simple for the people using the admin
 * panel. They run on every create/update, from the admin UI or the API:
 *
 *  1. Slugs: a slug typed by hand is cleaned up (lowercase, dashes, no spaces
 *     or accents). If it is left blank, one is made from the name when saving.
 *  2. Categories have two levels only: main categories and their
 *     sub-categories. Mistakes (a category inside itself, a third level,
 *     deleting a category that still has sub-categories, the same name twice in
 *     one place) get a clear message.
 *  3. Each category keeps a readable `path` such as "Wallpapers › Kids", so the
 *     two "Kids" sub-categories can be told apart in every list and dropdown.
 *  4. Saving a category publishes it straight away, so nobody has to learn the
 *     draft/publish step for something as basic as a category. (Draft and
 *     publish stays switched on at the data level: turning it off would delete
 *     draft-only categories and unlink draft products from their category.)
 */

const slugifyLib = require('@sindresorhus/slugify');
const { errors } = require('@strapi/utils');

const slugify = slugifyLib.default || slugifyLib;
const { ValidationError } = errors;

const CATEGORY = 'api::category.category';
const PRODUCT = 'api::store-product.store-product';
const ARTICLE = 'api::article.article';
const BLOG_CATEGORY = 'api::blog-category.blog-category';
const SLUG_TYPES = [CATEGORY, PRODUCT, ARTICLE, BLOG_CATEGORY];
// The field each type's slug is made from.
const NAME_FIELD = { [ARTICLE]: 'title' };
const nameFieldOf = (uid) => NAME_FIELD[uid] || 'name';
const SEPARATOR = ' › ';

const categoryDb = (strapi) => strapi.db.query(CATEGORY);

/**
 * Works out which entry a to-one relation points to in a save, whatever shape
 * it arrives in (admin form, REST API, scripts). Returns undefined (relation
 * not part of this save), null (relation removed) or a documentId string.
 */
async function intendedDocumentId(strapi, value, uid = CATEGORY) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.length ? intendedDocumentId(strapi, value[0], uid) : null;

  if (typeof value === 'object') {
    if (value.documentId) return value.documentId;
    if (Array.isArray(value.set)) {
      return value.set.length ? intendedDocumentId(strapi, value.set[0], uid) : null;
    }
    if (Array.isArray(value.connect) && value.connect.length) {
      return intendedDocumentId(strapi, value.connect[0], uid);
    }
    if (Array.isArray(value.disconnect) && value.disconnect.length) return null;
    if (value.id !== undefined && value.id !== null) {
      const row = await strapi.db.query(uid).findOne({ where: { id: value.id } });
      return row ? row.documentId : undefined;
    }
  }
  return undefined;
}

async function checkParent(strapi, documentId, parentDocumentId) {
  if (!parentDocumentId) return;

  if (parentDocumentId === documentId) {
    throw new ValidationError('A category cannot belong to itself.');
  }

  const db = categoryDb(strapi);
  const parent = await db.findOne({
    where: { documentId: parentDocumentId },
    populate: { parent: true },
  });

  if (!parent) {
    throw new ValidationError('The chosen main category could not be found.');
  }
  if (parent.parent) {
    throw new ValidationError(
      `"${parent.name}" is already a sub-category. Please pick a main category in "Belongs to".`
    );
  }
  if (documentId) {
    const children = await db.count({ where: { parent: { documentId } } });
    if (children > 0) {
      throw new ValidationError(
        'This category already has sub-categories, so it cannot be placed inside another category.'
      );
    }
  }
}

/**
 * The same name cannot be used twice in the same place ("Kids" can exist under
 * Wallpapers and under Wall Murals, but not twice under Wallpapers).
 * `parentDocumentId` is undefined when this save does not touch the parent.
 */
async function checkDuplicateName(strapi, documentId, data, parentDocumentId) {
  if (data.name === undefined && parentDocumentId === undefined) return;

  const db = categoryDb(strapi);
  const existing = documentId
    ? await db.findOne({ where: { documentId }, populate: { parent: true } })
    : null;

  const name = typeof data.name === 'string' ? data.name.trim() : existing && existing.name;
  if (!name) return;

  const parent =
    parentDocumentId !== undefined
      ? parentDocumentId
      : (existing && existing.parent && existing.parent.documentId) || null;

  const sameName = await db.findMany({
    where: { name: { $eqi: name } },
    populate: { parent: true },
  });
  const duplicate = sameName.find(
    (row) => row.documentId !== documentId && (row.parent ? row.parent.documentId : null) === (parent || null)
  );

  if (duplicate) {
    throw new ValidationError(
      duplicate.parent
        ? `There is already a sub-category called "${duplicate.name}" in "${duplicate.parent.name}".`
        : `There is already a main category called "${duplicate.name}".`
    );
  }
}

async function normaliseSlug(strapi, ctx, data) {
  const given = typeof data.slug === 'string' ? data.slug.trim() : '';

  if (given) {
    data.slug = slugify(given) || undefined;
    return;
  }

  // The admin form leaves the slug blank for people who just want it made from
  // the name (Strapi 5's slug field does not follow the name field by itself).
  // On create that means "make one"; on update it means the slug was cleared,
  // so make a fresh one. A save that does not mention the slug leaves it alone.
  const slugWasBlanked = 'slug' in data;
  const isCreate = ctx.action === 'create';
  if (!isCreate && !slugWasBlanked) return;

  const nameField = nameFieldOf(ctx.uid);
  let name = data[nameField];
  if (typeof name !== 'string' || !name.trim()) {
    const existing = await strapi.db.query(ctx.uid).findOne({
      where: { documentId: ctx.params.documentId },
    });
    name = existing && existing[nameField];
  }
  if (typeof name !== 'string' || !name.trim()) return;

  data.slug = await strapi
    .plugin('content-manager')
    .service('uid')
    .generateUIDField({
      contentTypeUID: ctx.uid,
      field: 'slug',
      data: { ...data, [nameField]: name },
    });
}

/**
 * Recomputes "Parent › Child" for a category and for its sub-categories.
 * Returns the category's own new path.
 */
async function refreshPaths(strapi, documentId) {
  const db = categoryDb(strapi);
  const rows = await db.findMany({ where: { documentId }, populate: { parent: true } });

  let ownPath;
  for (const row of rows) {
    const path = row.parent ? `${row.parent.name}${SEPARATOR}${row.name}` : row.name;
    if (row.path !== path) await db.update({ where: { id: row.id }, data: { path } });
    ownPath = path;
  }

  const self = rows[0];
  if (!self) return ownPath;

  const children = await db.findMany({ where: { parent: { documentId } } });
  for (const child of children) {
    const path = `${self.name}${SEPARATOR}${child.name}`;
    if (child.path !== path) await db.update({ where: { id: child.id }, data: { path } });
  }

  return ownPath;
}

/** Fills in `path` for categories created before this rule existed. */
async function backfillCategoryPaths(strapi) {
  const db = categoryDb(strapi);
  const missing = await db.count({ where: { path: { $null: true } } });
  if (!missing) return;

  const rows = await db.findMany({ where: { path: { $null: true } } });
  for (const row of rows) await refreshPaths(strapi, row.documentId);
  strapi.log.info(`[categories] Filled in the display path for ${rows.length} categories`);
}

function registerCategoryRules(strapi) {
  strapi.documents.use(async (ctx, next) => {
    if (!SLUG_TYPES.includes(ctx.uid)) return next();

    const isWrite = ctx.action === 'create' || ctx.action === 'update';
    const isCategory = ctx.uid === CATEGORY;

    if (isWrite) {
      const data = ctx.params && ctx.params.data;
      if (data && typeof data === 'object') {
        await normaliseSlug(strapi, ctx, data);

        if (isCategory) {
          const parent = await intendedDocumentId(strapi, data.parent);
          if (parent !== undefined) {
            await checkParent(strapi, ctx.params.documentId, parent);
          }
          await checkDuplicateName(strapi, ctx.params.documentId, data, parent);
        }
      }
    }

    if (isCategory && ctx.action === 'delete') {
      const children = await categoryDb(strapi).findMany({
        where: { parent: { documentId: ctx.params.documentId } },
      });
      if (children.length) {
        const names = children.map((child) => child.name).join(', ');
        throw new ValidationError(
          `This category still has sub-categories (${names}). Delete or move them first.`
        );
      }
    }

    const result = await next();

    if (isCategory && isWrite && result && result.documentId) {
      // Skip when the caller already asked for a published entry (e.g. the seed).
      if (ctx.params.status !== 'published') {
        await strapi.documents(CATEGORY).publish({ documentId: result.documentId });
      }
      const path = await refreshPaths(strapi, result.documentId);
      if (path) result.path = path; // so the response matches what was stored
    }

    return result;
  });
}

module.exports = { registerCategoryRules, backfillCategoryPaths, intendedDocumentId };
