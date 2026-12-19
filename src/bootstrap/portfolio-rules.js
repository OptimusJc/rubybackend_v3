'use strict';

/**
 * A Portfolio entry is a title and a picture. Strapi lets media fields slip
 * through on Publish, so check here: a project cannot go live without both,
 * otherwise the website would receive a card with no picture.
 */

const { errors } = require('@strapi/utils');

const PORTFOLIO = 'api::portfolio.portfolio';

function registerPortfolioRules(strapi) {
  strapi.documents.use(async (ctx, next) => {
    const publishing =
      ctx.uid === PORTFOLIO &&
      (ctx.action === 'publish' ||
        ((ctx.action === 'create' || ctx.action === 'update') && ctx.params && ctx.params.status === 'published'));
    if (!publishing) return next();

    let title;
    let image;
    if (ctx.action === 'publish') {
      const draft = await strapi.documents(PORTFOLIO).findOne({
        documentId: ctx.params.documentId,
        status: 'draft',
        populate: { image: true },
      });
      if (!draft) return next();
      ({ title, image } = draft);
    } else {
      const data = (ctx.params && ctx.params.data) || {};
      title = data.title;
      image = data.image;
    }

    if (typeof title !== 'string' || !title.trim()) {
      throw new errors.ValidationError('Add a title before publishing this portfolio item.');
    }
    if (!image) {
      throw new errors.ValidationError('Add a picture before publishing this portfolio item.');
    }
    return next();
  });
}

module.exports = { registerPortfolioRules };
