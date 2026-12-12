'use strict';

/**
 * Small conveniences for Blog Posts, applied on every save:
 *  - Publish date: filled with today's date when left blank.
 *  - Excerpt (the short summary shown on blog cards): made from the start of
 *    the post when left blank. Clear it and save to make a fresh one.
 *  - Reading time in minutes: always recalculated from the content.
 * (Slugs are handled with the other slugs in category-rules.js.)
 */

const { readingMinutes, excerptFromBlocks } = require('../utils/blocks');

const ARTICLE = 'api::article.article';
const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';

function registerArticleRules(strapi) {
  strapi.documents.use(async (ctx, next) => {
    if (ctx.uid !== ARTICLE || (ctx.action !== 'create' && ctx.action !== 'update')) return next();

    const data = ctx.params && ctx.params.data;
    if (data && typeof data === 'object') {
      const isCreate = ctx.action === 'create';

      if (isCreate && isBlank(data.publishedOn)) {
        data.publishedOn = new Date().toISOString().slice(0, 10);
      }

      let content = data.content;
      if (content === undefined && 'excerpt' in data && isBlank(data.excerpt)) {
        const existing = await strapi.db
          .query(ARTICLE)
          .findOne({ where: { documentId: ctx.params.documentId } });
        content = existing && existing.content;
      }

      if (Array.isArray(content)) {
        if (data.content !== undefined) data.readingMinutes = readingMinutes(content);
        const excerptTouched = isCreate || 'excerpt' in data;
        if (excerptTouched && isBlank(data.excerpt)) data.excerpt = excerptFromBlocks(content);
      }
    }

    return next();
  });
}

module.exports = { registerArticleRules };
