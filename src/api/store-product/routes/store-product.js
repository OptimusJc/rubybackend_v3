'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;

/**
 * Populate the fields a storefront always needs when the client has not asked
 * for a specific `populate`. Clients can still pass their own `populate`
 * (including `populate=deep`) and this will not override it.
 */
const defaultPopulate = (ctx, next) => {
  if (ctx.query.populate === undefined) {
    ctx.query.populate = {
      coverImage: true,
      images: true,
      mainCategory: true,
      category: { populate: { parent: true } },
      variants: { populate: { image: true } },
      specifications: true,
      seo: { populate: { shareImage: true } },
    };
  }
  return next();
};

module.exports = createCoreRouter('api::store-product.store-product', {
  config: {
    find: { middlewares: [defaultPopulate] },
    findOne: { middlewares: [defaultPopulate] },
  },
});
