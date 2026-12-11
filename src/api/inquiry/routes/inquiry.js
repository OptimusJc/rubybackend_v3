'use strict';

const { createCoreRouter } = require('@strapi/strapi').factories;

/**
 * Small in-memory, per-IP rate limiter for the public inquiry form.
 * Defaults to 5 submissions per 10 minutes per IP. For multi-instance
 * deployments, also rate limit at the proxy / CDN.
 */
const WINDOW_MS = Number(process.env.INQUIRY_RATE_WINDOW_MS) || 10 * 60 * 1000;
const MAX_REQUESTS = Number(process.env.INQUIRY_RATE_MAX) || 5;
const hits = new Map();

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [ip, stamps] of hits) {
    const recent = stamps.filter((t) => now - t < WINDOW_MS);
    if (recent.length) hits.set(ip, recent);
    else hits.delete(ip);
  }
}, WINDOW_MS);
cleanup.unref();

const rateLimit = (ctx, next) => {
  const ip = ctx.request.ip || 'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);

  if (recent.length >= MAX_REQUESTS) {
    return ctx.tooManyRequests('Too many submissions. Please try again later.');
  }

  recent.push(now);
  hits.set(ip, recent);
  return next();
};

// Only the public "create" route is exposed. Entries are read and managed in
// the admin panel, never through the REST API.
module.exports = createCoreRouter('api::inquiry.inquiry', {
  only: ['create'],
  config: {
    create: { middlewares: [rateLimit] },
  },
});
