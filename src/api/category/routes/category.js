'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;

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

module.exports = createCoreRouter('api::category.category', {
  config: {
    find: { middlewares: [defaultPopulate] },
    findOne: { middlewares: [defaultPopulate] },
  },
});
