'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;

/**
 * Portfolio entries are just a title and a picture. The website gets the
 * picture with every request, newest first, unless it asks otherwise.
 */
const defaults = (ctx, next) => {
  if (ctx.query.populate === undefined) ctx.query.populate = { image: true };
  if (ctx.query.sort === undefined) ctx.query.sort = ['createdAt:desc'];
  return next();
};

module.exports = createCoreRouter('api::portfolio.portfolio', {
  config: {
    find: { middlewares: [defaults] },
    findOne: { middlewares: [defaults] },
  },
});
