'use strict';

/**
 * Helpers for Strapi's "blocks" rich text (the JSON the Blog Post `content`
 * field holds): plain text, reading time and a ready-made excerpt.
 */

const WORDS_PER_MINUTE = 200;
const EXCERPT_MAX = 160;

function collect(node, parts, { skipHeadings }) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((child) => collect(child, parts, { skipHeadings }));
    return;
  }
  if (node.type === 'heading' && skipHeadings) return;
  if (node.type === 'image' || node.type === 'code') return;
  if (typeof node.text === 'string') parts.push(node.text);
  if (Array.isArray(node.children)) {
    collect(node.children, parts, { skipHeadings });
    // keep words from running together between paragraphs, list items, etc.
    if (node.type !== 'text' && node.type !== 'link') parts.push(' ');
  }
}

function blocksToText(blocks, { skipHeadings = false } = {}) {
  if (!Array.isArray(blocks)) return '';
  const parts = [];
  collect(blocks, parts, { skipHeadings });
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function readingMinutes(blocks) {
  const words = blocksToText(blocks).split(' ').filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function excerptFromBlocks(blocks, max = EXCERPT_MAX) {
  const text = blocksToText(blocks, { skipHeadings: true });
  if (!text || text.length <= max) return text || null;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.\-–—]+$/, '')}…`;
}

module.exports = { blocksToText, readingMinutes, excerptFromBlocks };
