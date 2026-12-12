# Sample CSV files for testing the bulk import

Use them in the admin panel under **Import products**. They use the starter categories, so they work on a fresh install.

| File | What it is | Expected result |
| --- | --- | --- |
| `products-sample.csv` | 38 clean products across all 8 product types (SKUs start with `SMP-`). Each has a price, size, colour and stock; one is left as a Draft, one is made-to-measure with price on request. | 38 new, 0 problems, 37 published |
| `products-with-mistakes.csv` | 9 rows, 7 of them deliberately wrong (unknown type, wrong category, text in a price, duplicate SKU, short name, bad unit, category on a type with none). | 2 new, 7 skipped with a reason each |
| `products-update.csv` | Run after the first file. Changes prices and stock by SKU, publishes a draft, and adds one new product. Blank cells keep existing values. | 3 updated, 1 new |

Test products can be removed in Content Manager (select the `SMP-` and `ERR-` rows and delete).
