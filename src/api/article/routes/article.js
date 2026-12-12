'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;
const { seoFallbackMiddleware } = require('../../../utils/seo');

/**
 * Defaults for the website when the client has not asked for anything special:
 * newest first, and the cover, topic and SEO picture filled in. The list
 * leaves out the full article text (`content`) to keep it light; ask for one
 * article by slug (`?filters[slug][$eq]=...`, which also returns the full post),
 * or pass your own `populate` / `fields`, to get it.
 */
const detailPopulate = (ctx, next) => {
  if (ctx.query.populate === undefined) {
    ctx.query.populate = {
      coverImage: true,
      blogCategory: true,
      relatedProducts: { populate: { coverImage: true, mainCategory: true } },
      seo: { populate: { shareImage: true } },
    };
  }
  return next();
};

const asksForOnePost = (ctx) => {
  const filters = ctx.query.filters;
  return Boolean(filters && typeof filters === 'object' && filters.slug !== undefined);
};

const defaults = (ctx, next) => {
  if (asksForOnePost(ctx)) return detailPopulate(ctx, next);
  if (ctx.query.sort === undefined) ctx.query.sort = ['publishedOn:desc', 'publishedAt:desc'];
  if (ctx.query.populate === undefined) {
    ctx.query.populate = {
      coverImage: true,
      blogCategory: true,
      seo: { populate: { shareImage: true } },
    };
  }
  return next();
};

const listFields = (ctx, next) => {
  if (ctx.query.fields === undefined && !asksForOnePost(ctx)) {
    ctx.query.fields = [
      'title',
      'slug',
      'excerpt',
      'authorName',
      'publishedOn',
      'isFeatured',
      'readingMinutes',
    ];
  }
  return next();
};

// Empty SEO title / description / image fall back to the post itself.
const seoFallback = seoFallbackMiddleware((article) => ({
  title: article.title,
  description: article.excerpt,
  image: article.coverImage || null,
}));

module.exports = createCoreRouter('api::article.article', {
  config: {
    find: { middlewares: [defaults, listFields, seoFallback] },
    findOne: { middlewares: [detailPopulate, seoFallback] },
  },
});
