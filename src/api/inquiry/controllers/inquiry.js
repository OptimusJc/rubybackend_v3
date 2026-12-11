'use strict';

const { createCoreController } = require('@strapi/strapi').factories;

const ALLOWED_FIELDS = [
  'type',
  'customerName',
  'email',
  'phone',
  'preferredContact',
  'location',
  'message',
  'items',
];

const ALLOWED_ITEM_FIELDS = [
  'product',
  'productName',
  'variantLabel',
  'quantity',
  'width',
  'height',
  'measureUnit',
  'notes',
];

const MAX_ITEMS = 50;

const pick = (source, keys) =>
  keys.reduce((acc, key) => {
    if (source[key] !== undefined) acc[key] = source[key];
    return acc;
  }, {});

module.exports = createCoreController('api::inquiry.inquiry', () => ({
  /**
   * Public endpoint used by the storefront contact / quote / order form.
   * Only whitelisted fields are accepted, `status` is always forced to `new`,
   * and only the new entry's id is returned (no data is echoed back).
   */
  async create(ctx) {
    const body = ctx.request.body && ctx.request.body.data;

    if (!body || typeof body !== 'object') {
      return ctx.badRequest('Missing "data" payload');
    }

    // Honeypot: real users never fill this hidden field, bots usually do.
    // Pretend success so the bot does not adapt.
    if (body.website) {
      ctx.status = 201; // same status as a real submission
      return { data: { id: null, documentId: null }, meta: {} };
    }

    const data = pick(body, ALLOWED_FIELDS);

    if (!data.email && !data.phone) {
      return ctx.badRequest('Please provide a phone number or an email address');
    }

    if (data.items !== undefined) {
      if (!Array.isArray(data.items) || data.items.length > MAX_ITEMS) {
        return ctx.badRequest(`"items" must be a list of at most ${MAX_ITEMS} entries`);
      }
      data.items = data.items
        .filter((item) => item && typeof item === 'object')
        .map((item) => pick(item, ALLOWED_ITEM_FIELDS));
    }

    data.status = 'new';
    ctx.request.body.data = data;

    const result = await super.create(ctx);
    return { data: { id: result.data.id, documentId: result.data.documentId }, meta: {} };
  },
}));
