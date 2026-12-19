'use strict';

const seedCategories = require('./bootstrap/categories');
const { registerCategoryRules, backfillCategoryPaths } = require('./bootstrap/category-rules');
const { registerProductImportRoutes } = require('./bootstrap/product-import');
const { registerPortfolioRules } = require('./bootstrap/portfolio-rules');
const { registerArticleRules } = require('./bootstrap/article-rules');
const { registerProductRules, backfillProductTypes } = require('./bootstrap/product-rules');
const {
  applyCategoryAdminLayout,
  applyProductAdminLayout,
  LAYOUT_VERSION,
  PRODUCT_LAYOUT_VERSION,
  applyArticleAdminLayout,
  ARTICLE_LAYOUT_VERSION,
} = require('./bootstrap/admin-layout');

// Public (unauthenticated) API access the storefront needs. Granted once on
// first boot; after that, permissions are managed in
// Settings > Users & Permissions > Roles > Public.
const PUBLIC_ACTIONS = [
  'api::store-product.store-product.find',
  'api::store-product.store-product.findOne',
  'api::category.category.find',
  'api::category.category.findOne',
  'api::banner.banner.find',
  'api::banner.banner.findOne',
  'api::contact.contact.find',
  'api::portfolio.portfolio.find',
  'api::portfolio.portfolio.findOne',
  'api::product.product.find',
  'api::article.article.find',
  'api::article.article.findOne',
  'api::blog-category.blog-category.find',
  'api::blog-category.blog-category.findOne',
  'api::inquiry.inquiry.create',
];

// Public actions that existed when the store was first set up. Installs from
// before the blog and portfolio changes already have these; only newer ones
// are granted later (see grantNewPublicPermissions).
const ORIGINAL_PUBLIC_ACTIONS = [
  'api::store-product.store-product.find',
  'api::store-product.store-product.findOne',
  'api::category.category.find',
  'api::category.category.findOne',
  'api::banner.banner.find',
  'api::banner.banner.findOne',
  'api::contact.contact.find',
  'api::portfolio.portfolio.find',
  'api::product.product.find',
  'api::inquiry.inquiry.create',
];

async function grantPublicPermissions(strapi, actions) {
  const publicRole = await strapi
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });

  if (!publicRole) {
    strapi.log.warn('[bootstrap] Public role not found, skipping permissions');
    return false;
  }

  const permissionQuery = strapi.query('plugin::users-permissions.permission');

  for (const action of actions) {
    const existing = await permissionQuery.findOne({
      where: { action, role: publicRole.id },
    });
    if (!existing) {
      await permissionQuery.create({ data: { action, role: publicRole.id } });
    }
  }
  return true;
}

/**
 * Grants public read access to API actions added after the first boot (blog,
 * portfolio), once each. An action that was granted and later revoked in the
 * admin panel is never granted again.
 */
async function grantNewPublicPermissions(strapi, store, firstBoot) {
  const key = 'granted-public-actions';
  const known = (await store.get({ key })) || (firstBoot ? [] : ORIGINAL_PUBLIC_ACTIONS);
  const fresh = PUBLIC_ACTIONS.filter((action) => !known.includes(action));
  if (!fresh.length) return;
  if (await grantPublicPermissions(strapi, fresh)) {
    await store.set({ key, value: PUBLIC_ACTIONS });
    strapi.log.info(`[bootstrap] Public API access added for: ${fresh.join(', ')}`);
  }
}

module.exports = {
  /**
   * Runs before the application is initialized.
   */
  register({ strapi }) {
    // Slug clean-up and the two-level category rules (see src/bootstrap/category-rules.js)
    registerCategoryRules(strapi);
    // Product type must be a main category; Category a sub-category inside it
    registerProductRules(strapi);
    // Blog posts: publish date, excerpt and reading time
    registerArticleRules(strapi);
    // Portfolio items need a title and a picture to be published
    registerPortfolioRules(strapi);
    // Bulk product import from CSV (admin-only endpoints, see src/bootstrap/product-import.js)
    registerProductImportRoutes(strapi);
  },

  /**
   * Runs before the application starts.
   */
  async bootstrap({ strapi }) {
    if (
      process.env.NODE_ENV === 'production' &&
      !(
        process.env.CLOUDINARY_NAME &&
        process.env.CLOUDINARY_KEY &&
        process.env.CLOUDINARY_SECRET
      )
    ) {
      strapi.log.warn(
        '[bootstrap] Cloudinary is not configured. Uploads will be written to local disk and may be lost on redeploy.'
      );
    }

    // One-time setup, tracked in Strapi's key-value store so that changes made
    // later in the admin panel (e.g. revoking a permission) are never undone.
    const store = strapi.store({ type: 'app', name: 'ruby-store' });
    const initialized = await store.get({ key: 'initialized' });

    if (!initialized) {
      await grantPublicPermissions(strapi, PUBLIC_ACTIONS);

      if (process.env.SEED_CATEGORIES !== 'false') {
        await seedCategories(strapi);
      }

      await store.set({ key: 'initialized', value: true });
      await store.set({ key: 'granted-public-actions', value: PUBLIC_ACTIONS });
      strapi.log.info('[bootstrap] Store defaults applied');
    } else {
      await grantNewPublicPermissions(strapi, store, false);
    }

    // Portfolio used to be one entry holding a list; it is now one entry per
    // project (title + picture). Remove the empty shell left by the old shape.
    if (!(await store.get({ key: 'portfolio-shell-removed' }))) {
      await strapi.db.query('api::portfolio.portfolio').deleteMany({ where: { title: { $null: true } } });
      await store.set({ key: 'portfolio-shell-removed', value: true });
    }

    // Categories created before the "path" field existed get one.
    await backfillCategoryPaths(strapi);

    // Products saved before "Product type" was a main-category choice get one.
    await backfillProductTypes(strapi);

    // Plain-language admin screens, each applied once per layout version.
    const layoutVersion = await store.get({ key: 'category-layout-version' });
    if (layoutVersion !== LAYOUT_VERSION) {
      await applyCategoryAdminLayout(strapi);
      await store.set({ key: 'category-layout-version', value: LAYOUT_VERSION });
    }

    const productLayoutVersion = await store.get({ key: 'product-layout-version' });
    if (productLayoutVersion !== PRODUCT_LAYOUT_VERSION) {
      await applyProductAdminLayout(strapi);
      await store.set({ key: 'product-layout-version', value: PRODUCT_LAYOUT_VERSION });
    }

    const articleLayoutVersion = await store.get({ key: 'article-layout-version' });
    if (articleLayoutVersion !== ARTICLE_LAYOUT_VERSION) {
      await applyArticleAdminLayout(strapi);
      await store.set({ key: 'article-layout-version', value: ARTICLE_LAYOUT_VERSION });
    }
  },
};
