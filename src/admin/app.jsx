import { Upload } from '@strapi/icons';

const PRODUCT = 'api::store-product.store-product';

export default {
  config: {
    locales: [],
  },
  register(app) {
    // "Import products" in the left menu, shown only to people who may create products.
    app.addMenuLink({
      to: '/product-import',
      icon: Upload,
      intlLabel: { id: 'ruby.product-import.title', defaultMessage: 'Import products' },
      permissions: [{ action: 'plugin::content-manager.explorer.create', subject: PRODUCT }],
      Component: async () => {
        const page = await import('./pages/ProductImport');
        return page.default;
      },
    });
  },
  bootstrap() {},
};
