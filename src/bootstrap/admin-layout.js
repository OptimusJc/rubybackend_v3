'use strict';

/**
 * Sets up how the Category screens look in the admin panel: plain-language
 * labels and help text, only the fields a shop owner needs, and a list that
 * reads "Wallpapers", "Wallpapers › Kids", and so on.
 *
 * Applied once per LAYOUT_VERSION (see src/index.js), so anything an admin
 * changes later under Content-Type Builder > Configure the view is kept.
 * Bump LAYOUT_VERSION to roll out a new layout.
 */

const CATEGORY = 'api::category.category';
const PRODUCT = 'api::store-product.store-product';
const LAYOUT_VERSION = 1;

const SIMPLE_FIELDS = {
  name: {
    label: 'Category name',
    description: 'What customers see, for example: Wallpapers',
    placeholder: 'For example: Wallpapers',
  },
  slug: {
    label: 'Web address (slug)',
    description:
      'Leave blank: it is made from the name when you save. To choose your own, type it here (lowercase letters, numbers and dashes).',
    placeholder: 'Made automatically when you save',
  },
  parent: {
    mainField: 'path',
    label: 'Belongs to',
    description:
      'Leave empty for a main category (like Wallpapers). To make a sub-category, pick the main category it belongs to.',
    placeholder: 'Leave empty for a main category',
  },
  image: {
    label: 'Picture',
    description: 'Optional. Shown on the category tile in the shop.',
  },
  description: {
    label: 'Short description',
    description: 'Optional.',
  },
  sortOrder: {
    label: 'Display order',
    description: 'Smaller numbers appear first. Leave as 0 if you do not mind.',
  },
  isFeatured: {
    label: 'Show on homepage',
    description: 'Switch on to feature this category on the homepage.',
  },
};

// Still in the database and the API, but kept out of the way in the admin.
const HIDDEN_FIELDS = [
  'path',
  'children',
  'storeProducts',
  'seo',
  'subCategory',
  'parents',
  'productInfo',
];

async function applyCategoryAdminLayout(strapi) {
  const service = strapi.plugin('content-manager').service('content-types');
  const contentType = strapi.contentTypes[CATEGORY];
  const current = await service.findConfiguration(contentType);

  const metadatas = { ...(current.metadatas || {}) };

  for (const [name, edit] of Object.entries(SIMPLE_FIELDS)) {
    const existing = metadatas[name] || {};
    metadatas[name] = {
      ...existing,
      edit: { ...(existing.edit || {}), visible: true, editable: true, ...edit },
      list: {
        ...(existing.list || {}),
        label: edit.label,
        ...(edit.mainField ? { mainField: edit.mainField } : {}),
      },
    };
  }

  for (const name of HIDDEN_FIELDS) {
    const existing = metadatas[name] || {};
    metadatas[name] = {
      ...existing,
      edit: { ...(existing.edit || {}), visible: false, editable: false },
    };
  }

  // "path" is the column people read in lists and dropdowns.
  metadatas.path = {
    ...metadatas.path,
    edit: { ...(metadatas.path.edit || {}), visible: false, editable: false },
    list: { ...(metadatas.path.list || {}), label: 'Category', searchable: true, sortable: true },
  };

  await service.updateConfiguration(contentType, {
    settings: {
      ...(current.settings || {}),
      mainField: 'path',
      defaultSortBy: 'path',
      defaultSortOrder: 'ASC',
      pageSize: 50,
      searchable: true,
      filterable: true,
      bulkable: true,
    },
    metadatas,
    layouts: {
      list: ['path', 'slug', 'sortOrder', 'isFeatured'],
      edit: [
        [{ name: 'name', size: 12 }],
        [{ name: 'slug', size: 12 }],
        [{ name: 'parent', size: 12 }],
        [{ name: 'image', size: 12 }],
        [{ name: 'description', size: 12 }],
        [
          { name: 'sortOrder', size: 6 },
          { name: 'isFeatured', size: 6 },
        ],
      ],
    },
  });

  strapi.log.info('[bootstrap] Category admin screens set up');
}

/**
 * Store Product form: the category picker shows "Wallpapers › Kids" (so the two
 * "Kids" can be told apart) and the slug explains itself.
 */
async function applyProductAdminLayout(strapi) {
  const service = strapi.plugin('content-manager').service('content-types');
  const contentType = strapi.contentTypes[PRODUCT];
  const current = await service.findConfiguration(contentType);
  const metadatas = { ...(current.metadatas || {}) };

  const tweak = (name, edit, list = {}) => {
    const existing = metadatas[name] || {};
    metadatas[name] = {
      ...existing,
      edit: { ...(existing.edit || {}), ...edit },
      list: { ...(existing.list || {}), ...list },
    };
  };

  tweak(
    'category',
    {
      label: 'Category',
      description: 'Where this product belongs, for example: Window Blinds › Zebra Blinds.',
      placeholder: 'Pick a category',
      mainField: 'path',
    },
    { label: 'Category', mainField: 'path' }
  );
  tweak('slug', {
    label: 'Web address (slug)',
    description:
      'Leave blank: it is made from the name when you save. To choose your own, type it here (lowercase letters, numbers and dashes).',
    placeholder: 'Made automatically when you save',
  });

  await service.updateConfiguration(contentType, { ...current, metadatas });
  strapi.log.info('[bootstrap] Store Product admin screen tweaked');
}

module.exports = { applyCategoryAdminLayout, applyProductAdminLayout, LAYOUT_VERSION };
