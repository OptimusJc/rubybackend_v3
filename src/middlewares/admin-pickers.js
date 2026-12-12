'use strict';

/**
 * Narrows the dropdowns in the admin so people can only pick sensible things.
 *
 * Strapi's relation dropdowns normally list every entry. The admin asks the
 * server for the options of a field at
 *   GET /content-manager/relations/<content type>/<field>
 * and the server applies any `filters` it receives. This adds filters for the
 * fields below, so:
 *   - Store Product > Product type  lists main categories only
 *   - Store Product > Category      lists sub-categories only
 *   - Category > Belongs to         lists main categories only
 * (src/bootstrap/product-rules.js also checks the choice when saving, so the
 * rules hold even if a dropdown is bypassed.)
 */

const PREFIX = '/content-manager/relations/';

const MAIN_ONLY = { parent: { $null: true } };
const SUB_ONLY = { parent: { $notNull: true } };

const PICKER_FILTERS = {
  'api::store-product.store-product/mainCategory': MAIN_ONLY,
  'api::store-product.store-product/category': SUB_ONLY,
  'api::category.category/parent': MAIN_ONLY,
};

module.exports = () => async (ctx, next) => {
  if (ctx.method === 'GET' && ctx.path.startsWith(PREFIX)) {
    let key;
    try {
      key = decodeURIComponent(ctx.path.slice(PREFIX.length));
    } catch (error) {
      key = null;
    }

    const filters = key && PICKER_FILTERS[key];
    if (filters) {
      // Changed in place: Strapi hands the same parsed query object to the handler.
      const query = ctx.request.query;
      query.filters = { ...(query.filters || {}), ...filters };
    }
  }

  return next();
};
