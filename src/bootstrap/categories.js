'use strict';

/**
 * Starter category tree. Safe to edit: categories are matched by slug and are
 * only created when missing. Rename, reorder or delete them in the admin panel.
 */
const CATEGORIES = [
  {
    name: 'Wallpapers',
    slug: 'wallpapers',
    children: ['Floral', 'Geometric', 'Textured', 'Kids', 'Plain & Solid', 'Damask'],
  },
  {
    name: 'Wall Murals',
    slug: 'wall-murals',
    children: ['Nature & Landscape', 'Abstract', 'Kids', 'City & Travel'],
  },
  {
    name: 'Window Blinds',
    slug: 'window-blinds',
    children: [
      'Roller Blinds',
      'Zebra Blinds',
      'Vertical Blinds',
      'Venetian Blinds',
      'Blackout Blinds',
      'Roman Blinds',
    ],
  },
  {
    name: 'Carpets',
    slug: 'carpets',
    children: ['Wall-to-Wall Carpets', 'Carpet Tiles', 'Area Rugs'],
  },
  {
    name: 'Window Films',
    slug: 'window-films',
    children: ['Frosted', 'Tinted & Solar', 'Decorative & Privacy', 'Security'],
  },
  {
    name: 'Contact Papers',
    slug: 'contact-papers',
    children: ['Marble', 'Wood Grain', 'Plain Colours', 'Patterned'],
  },
  { name: 'Fluted Panels', slug: 'fluted-panels', children: [] },
  { name: 'Flatboards', slug: 'flatboards', children: [] },
];

const slugify = (value) =>
  value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function findOrCreate(strapi, { name, slug, sortOrder, parent }) {
  const existing = await strapi.documents('api::category.category').findMany({
    filters: { slug },
    limit: 1,
  });
  if (existing.length) return existing[0];

  // Strapi 5 creates drafts by default; publish immediately so the storefront
  // can read them. Relations reference the target's documentId.
  return strapi.documents('api::category.category').create({
    data: {
      name,
      slug,
      sortOrder,
      parent: parent ? parent.documentId : null,
    },
    status: 'published',
  });
}

module.exports = async function seedCategories(strapi) {
  for (const [index, top] of CATEGORIES.entries()) {
    const parent = await findOrCreate(strapi, {
      name: top.name,
      slug: top.slug,
      sortOrder: index,
    });

    for (const [childIndex, childName] of top.children.entries()) {
      await findOrCreate(strapi, {
        name: childName,
        // Prefix with the parent so "Kids" under wallpapers and murals stay unique.
        slug: `${top.slug}-${slugify(childName)}`,
        sortOrder: childIndex,
        parent,
      });
    }
  }

  strapi.log.info('[bootstrap] Starter categories created');
};
