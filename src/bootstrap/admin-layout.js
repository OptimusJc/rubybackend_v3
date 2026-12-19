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
const LAYOUT_VERSION = 2;
const PRODUCT_LAYOUT_VERSION = 4;
const ARTICLE = 'api::article.article';
const ARTICLE_LAYOUT_VERSION = 1;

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
  seo: {
    label: 'Search engines (SEO)',
    description:
      'Optional. What Google shows for this category. Leave blank to use the category name and description.',
  },
};

// Still in the database and the API, but kept out of the way in the admin.
const HIDDEN_FIELDS = [
  'path',
  'children',
  'storeProducts',
  'subCategory',
  'parents',
  'productInfo',
];

/** Plain labels for the fields inside the SEO box (shared by categories and products). */
async function applySeoComponentLayout(strapi) {
  const service = strapi.plugin('content-manager').service('components');
  const component = strapi.components['shared.seo'];
  const current = await service.findConfiguration(component);

  const label = (name, edit) => {
    const existing = current.metadatas[name] || {};
    current.metadatas[name] = {
      ...existing,
      edit: { ...(existing.edit || {}), ...edit },
      list: { ...(existing.list || {}), label: edit.label },
    };
  };

  label('metaTitle', {
    label: 'Page title',
    description: 'Up to 70 characters. Leave blank to use the name.',
    placeholder: 'Leave blank to use the name',
  });
  label('metaDescription', {
    label: 'Page description',
    description:
      'Up to 170 characters. The short text under the title in Google. Leave blank to use the description.',
    placeholder: 'Leave blank to use the description',
  });
  label('shareImage', {
    label: 'Share picture',
    description: 'Shown when the page is shared on WhatsApp or social media. Leave blank to use the main picture.',
  });

  await service.updateConfiguration(component, current);
}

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
        [{ name: 'seo', size: 12 }],
      ],
    },
  });

  await applySeoComponentLayout(strapi);

  strapi.log.info('[bootstrap] Category admin screens set up');
}

/**
 * Store Product form: "Product type" (a main category) and "Category" (a
 * sub-category inside it) sit together near the top, with plain-language help.
 * The dropdown contents are narrowed by src/middlewares/admin-pickers.js.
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
    'mainCategory',
    {
      label: 'Product type',
      description: 'What kind of product this is. Pick a main category, for example: Wallpapers.',
      placeholder: 'Choose a product type',
      mainField: 'name',
      visible: true,
      editable: true,
    },
    { label: 'Product type', mainField: 'name' }
  );
  tweak(
    'category',
    {
      label: 'Sub-category',
      description:
        'Optional. Choose the Product type first, then pick a sub-category inside it, for example: Wallpapers › Kids. Leave empty if the type has no sub-categories.',
      placeholder: 'Pick a sub-category (optional)',
      mainField: 'path',
      visible: true,
      editable: true,
    },
    { label: 'Sub-category', mainField: 'path' }
  );
  // The old fixed list is filled in automatically; no need to show it.
  tweak('productType', { visible: false, editable: false });
  tweak('slug', {
    label: 'Web address (slug)',
    description:
      'Leave blank: it is made from the name when you save. To choose your own, type it here (lowercase letters, numbers and dashes).',
    placeholder: 'Made automatically when you save',
  });
  tweak('seo', {
    label: 'Search engines (SEO)',
    description:
      'Optional. What Google shows for this product. Leave blank to use the product name and short description.',
  });
  await applySeoComponentLayout(strapi);

  // Put the two pickers on the second row, right under name and slug.
  const moved = ['productType', 'mainCategory', 'category'];
  const rows = ((current.layouts && current.layouts.edit) || [])
    .map((row) => row.filter((field) => !moved.includes(field.name)))
    .filter((row) => row.length);
  rows.splice(Math.min(1, rows.length), 0, [
    { name: 'mainCategory', size: 6 },
    { name: 'category', size: 6 },
  ]);

  const attributes = strapi.contentTypes[PRODUCT].attributes;
  const list = ['name', 'mainCategory', 'category', 'price', 'inStock', 'isFeatured'].filter(
    (name) => attributes[name]
  );

  await service.updateConfiguration(contentType, {
    ...current,
    metadatas,
    layouts: { ...(current.layouts || {}), edit: rows, list },
  });
  strapi.log.info('[bootstrap] Store Product admin screen set up');
}

async function applyArticleAdminLayout(strapi) {
  const service = strapi.plugin('content-manager').service('content-types');
  const contentType = strapi.contentTypes[ARTICLE];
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

  tweak('title', { label: 'Title', placeholder: 'For example: How to choose a wallpaper' });
  tweak('slug', {
    label: 'Web address (slug)',
    description:
      'Leave blank: it is made from the title when you save. To choose your own, type it here (lowercase letters, numbers and dashes).',
    placeholder: 'Made automatically when you save',
  });
  tweak('coverImage', {
    label: 'Cover picture',
    description: 'The main picture, shown at the top of the post and on blog cards.',
  });
  tweak(
    'blogCategory',
    {
      label: 'Topic',
      description: 'Groups posts, for example: Decorating tips.',
      placeholder: 'Choose a topic (optional)',
      mainField: 'name',
    },
    { label: 'Topic', mainField: 'name' }
  );
  tweak('excerpt', {
    label: 'Short summary',
    description:
      'One or two sentences shown on blog cards. Leave blank to use the start of the post.',
  });
  tweak('content', { label: 'Post', description: 'Write the post here. Use the toolbar for headings, lists, links and pictures.' });
  tweak('authorName', { label: 'Written by', placeholder: 'For example: Ruby Interiors team' });
  tweak('publishedOn', {
    label: 'Date shown on the post',
    description: 'Leave blank to use today. Posts are listed newest first by this date.',
  }, { label: 'Date' });
  tweak('isFeatured', { label: 'Feature on homepage' });
  tweak('relatedProducts', {
    label: 'Products mentioned',
    description: 'Optional. Products to show with this post.',
    mainField: 'name',
  });
  tweak('seo', {
    label: 'Search engines (SEO)',
    description:
      'Optional. What Google shows for this post. Leave blank to use the title and short summary.',
  });
  tweak('readingMinutes', { visible: false, editable: false });
  await applySeoComponentLayout(strapi);

  const edit = [
    [{ name: 'title', size: 8 }, { name: 'slug', size: 4 }],
    [{ name: 'coverImage', size: 6 }, { name: 'blogCategory', size: 6 }],
    [{ name: 'excerpt', size: 12 }],
    [{ name: 'content', size: 12 }],
    [{ name: 'authorName', size: 4 }, { name: 'publishedOn', size: 4 }, { name: 'isFeatured', size: 4 }],
    [{ name: 'relatedProducts', size: 12 }],
    [{ name: 'seo', size: 12 }],
  ];

  await service.updateConfiguration(contentType, {
    ...current,
    metadatas,
    settings: { ...(current.settings || {}), mainField: 'title', defaultSortBy: 'publishedOn', defaultSortOrder: 'DESC' },
    layouts: {
      ...(current.layouts || {}),
      edit,
      list: ['title', 'blogCategory', 'publishedOn', 'isFeatured'],
    },
  });
  strapi.log.info('[bootstrap] Blog Post admin screen set up');
}

module.exports = {
  applyArticleAdminLayout,
  ARTICLE_LAYOUT_VERSION,
  applyCategoryAdminLayout,
  applyProductAdminLayout,
  LAYOUT_VERSION,
  PRODUCT_LAYOUT_VERSION,
};
