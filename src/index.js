'use strict';

const seedCategories = require('./bootstrap/categories');
const { registerCategoryRules, backfillCategoryPaths } = require('./bootstrap/category-rules');
const { registerProductImportRoutes } = require('./bootstrap/product-import');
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
  'api::product.product.find',
  'api::article.article.find',
  'api::article.article.findOne',
  'api::blog-category.blog-category.find',
  'api::blog-category.blog-category.findOne',
  'api::inquiry.inquiry.create',
];

async function grantPublicPermissions(strapi) {
  const publicRole = await strapi
    .query('plugin::users-permissions.role')
    .findOne({ where: { type: 'public' } });

  if (!publicRole) {
    strapi.log.warn('[bootstrap] Public role not found, skipping permissions');
    return;
  }

  const permissionQuery = strapi.query('plugin::users-permissions.permission');

  for (const action of PUBLIC_ACTIONS) {
    const existing = await permissionQuery.findOne({
      where: { action, role: publicRole.id },
    });
    if (!existing) {
      await permissionQuery.create({ data: { action, role: publicRole.id } });
    }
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
      await grantPublicPermissions(strapi);

      if (process.env.SEED_CATEGORIES !== 'false') {
        await seedCategories(strapi);
      }

      await store.set({ key: 'initialized', value: true });
      strapi.log.info('[bootstrap] Store defaults applied');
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
