'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;
const { seoFallbackMiddleware } = require('../../../utils/seo');

// Default populate for storefront navigation when the client does not ask for one.
const defaultPopulate = (ctx, next) => {
  if (ctx.query.populate === undefined) {
    ctx.query.populate = {
      image: true,
      parent: true,
      children: { populate: { image: true } },
      seo: { populate: { shareImage: true } },
    };
  }
  return next();
};

// Empty SEO title / description / image fall back to the category itself.
const seoFallback = seoFallbackMiddleware((category) => ({
  title: category.name,
  description: category.description,
  image: category.image || null,
}));

module.exports = createCoreRouter('api::category.category', {
  config: {
    find: { middlewares: [defaultPopulate, seoFallback] },
    findOne: { middlewares: [defaultPopulate, seoFallback] },
  },
});
