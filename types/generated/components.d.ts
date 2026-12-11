import type { Schema, Struct } from '@strapi/strapi';

export interface HoursOfOperationHoursOfOperation
  extends Struct.ComponentSchema {
  collectionName: 'components_hours_of_operation_hours_of_operations';
  info: {
    description: '';
    displayName: 'hours of operation';
  };
  attributes: {
    saturdays: Schema.Attribute.String;
    sundays: Schema.Attribute.String;
    weekdays: Schema.Attribute.String;
  };
}

export interface PortfolioComponentPortfolioComponent
  extends Struct.ComponentSchema {
  collectionName: 'components_portfolio_component_portfolio_components';
  info: {
    description: '';
    displayName: 'portfolioComponent';
  };
  attributes: {
    description: Schema.Attribute.RichText;
    image: Schema.Attribute.Media<'images' | 'files' | 'videos' | 'audios'>;
    title: Schema.Attribute.String;
  };
}

export interface ProductComponentProductComponent
  extends Struct.ComponentSchema {
  collectionName: 'components_product_component_product_components';
  info: {
    description: '';
    displayName: 'productComponent';
  };
  attributes: {
    functionDescription: Schema.Attribute.RichText;
    functionTitle: Schema.Attribute.String;
    image: Schema.Attribute.Media<'images' | 'files' | 'videos' | 'audios'>;
    optionalImages: Schema.Attribute.Media<
      'images' | 'files' | 'videos' | 'audios',
      true
    >;
    price: Schema.Attribute.Integer;
    productDescription: Schema.Attribute.RichText;
    swatches: Schema.Attribute.Media<
      'images' | 'files' | 'videos' | 'audios',
      true
    >;
    title: Schema.Attribute.String;
  };
}

export interface SharedSeo extends Struct.ComponentSchema {
  collectionName: 'components_shared_seos';
  info: {
    description: '';
    displayName: 'SEO';
  };
  attributes: {
    metaDescription: Schema.Attribute.Text &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 170;
      }>;
    metaTitle: Schema.Attribute.String &
      Schema.Attribute.SetMinMaxLength<{
        maxLength: 70;
      }>;
    shareImage: Schema.Attribute.Media<'images'>;
  };
}

export interface StoreInquiryItem extends Struct.ComponentSchema {
  collectionName: 'components_store_inquiry_items';
  info: {
    description: 'A line on a quote or order request';
    displayName: 'Inquiry item';
  };
  attributes: {
    height: Schema.Attribute.Decimal &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    measureUnit: Schema.Attribute.Enumeration<['cm', 'm', 'mm', 'ft', 'in']> &
      Schema.Attribute.DefaultTo<'cm'>;
    notes: Schema.Attribute.Text;
    product: Schema.Attribute.Relation<
      'manyToOne',
      'api::store-product.store-product'
    >;
    productName: Schema.Attribute.String;
    quantity: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      > &
      Schema.Attribute.DefaultTo<1>;
    variantLabel: Schema.Attribute.String;
    width: Schema.Attribute.Decimal &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
  };
}

export interface StoreSpec extends Struct.ComponentSchema {
  collectionName: 'components_store_specs';
  info: {
    description: 'A label and value pair such as Roll width: 53cm or Pattern repeat: 64cm';
    displayName: 'Specification';
  };
  attributes: {
    label: Schema.Attribute.String & Schema.Attribute.Required;
    value: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface StoreVariant extends Struct.ComponentSchema {
  collectionName: 'components_store_variants';
  info: {
    description: 'A purchasable option of a product, e.g. a colourway, roll size, blind size or panel thickness';
    displayName: 'Variant';
  };
  attributes: {
    colorHex: Schema.Attribute.String;
    colorName: Schema.Attribute.String;
    image: Schema.Attribute.Media<'images'>;
    isAvailable: Schema.Attribute.Boolean & Schema.Attribute.DefaultTo<true>;
    label: Schema.Attribute.String & Schema.Attribute.Required;
    price: Schema.Attribute.Decimal &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    salePrice: Schema.Attribute.Decimal &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
    size: Schema.Attribute.String;
    sku: Schema.Attribute.String;
    stock: Schema.Attribute.Integer &
      Schema.Attribute.SetMinMax<
        {
          min: 0;
        },
        number
      >;
  };
}

declare module '@strapi/strapi' {
  export namespace Public {
    export interface ComponentSchemas {
      'hours-of-operation.hours-of-operation': HoursOfOperationHoursOfOperation;
      'portfolio-component.portfolio-component': PortfolioComponentPortfolioComponent;
      'product-component.product-component': ProductComponentProductComponent;
      'shared.seo': SharedSeo;
      'store.inquiry-item': StoreInquiryItem;
      'store.spec': StoreSpec;
      'store.variant': StoreVariant;
    }
  }
}
