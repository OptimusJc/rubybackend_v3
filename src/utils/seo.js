'use strict';

/**
 * SEO fallbacks for the public API.
 *
 * Editors only fill in the SEO box when they want something special. Whenever
 * a title, description or share image is left empty, the API fills it in from
 * the entry itself, so the storefront can always read `entry.seo.metaTitle`
 * and `entry.seo.metaDescription` without any fallback code of its own.
 * Anything typed by hand is returned untouched. Nothing is written to the
 * database; this only shapes the response.
 */

const TITLE_MAX = 70;
const DESCRIPTION_MAX = 160; // the field allows 170; stay a little under

/** Plain text from Markdown/HTML: no tags, links, images or formatting marks. */
function toPlainText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+.*$/gm, ' ') // headings usually just repeat the name
    .replace(/^\s{0,3}(>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Shortens at a word boundary and adds an ellipsis only when it cut something. */
function truncate(text, max) {
  if (!text || text.length <= max) return text || null;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

const blank = (value) => value === undefined || value === null || String(value).trim() === '';

function withSeoFallback(entry, { title, description, image }) {
  if (!entry || typeof entry !== 'object') return entry;

  const seo = entry.seo && typeof entry.seo === 'object' ? entry.seo : {};

  entry.seo = {
    ...seo,
    metaTitle: blank(seo.metaTitle) ? truncate(toPlainText(title), TITLE_MAX) : seo.metaTitle,
    metaDescription: blank(seo.metaDescription)
      ? truncate(toPlainText(description), DESCRIPTION_MAX)
      : seo.metaDescription,
    shareImage: seo.shareImage || image || null,
  };

  return entry;
}

/** Route middleware: applies `describe(entry)` fallbacks to find / findOne responses. */
function seoFallbackMiddleware(describe) {
  return async (ctx, next) => {
    await next();

    const body = ctx.body;
    if (!body || !body.data) return;

    const entries = Array.isArray(body.data) ? body.data : [body.data];
    for (const entry of entries) withSeoFallback(entry, describe(entry));
  };
}

module.exports = { seoFallbackMiddleware, withSeoFallback, toPlainText, truncate };
