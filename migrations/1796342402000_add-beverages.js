'use strict';

exports.up = (pgm) => {
  pgm.sql(`
    INSERT INTO categories (name, description, is_active)
    VALUES ('Bebidas', 'Bebidas para acompañar el pan.', true)
    ON CONFLICT (lower(name)) DO UPDATE
      SET description = EXCLUDED.description,
          is_active = true;

    WITH bebida AS (
      SELECT id FROM categories WHERE lower(name) = 'bebidas' LIMIT 1
    )
    INSERT INTO products
      (sku, name, description, category_id, base_price, discount_percent,
       stock, min_stock, image_url, is_active, is_seasonal)
    SELECT
      'BE-001',
      'Café',
      'Café caliente recién preparado.',
      bebida.id,
      35.00,
      0,
      20,
      5,
      'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?q=80&w=600&auto=format&fit=crop',
      true,
      false
    FROM bebida
    ON CONFLICT (sku) DO UPDATE
      SET name = EXCLUDED.name,
          description = EXCLUDED.description,
          category_id = EXCLUDED.category_id,
          base_price = EXCLUDED.base_price,
          stock = EXCLUDED.stock,
          min_stock = EXCLUDED.min_stock,
          image_url = EXCLUDED.image_url,
          is_active = true,
          is_seasonal = EXCLUDED.is_seasonal;

    WITH bebida AS (
      SELECT id FROM categories WHERE lower(name) = 'bebidas' LIMIT 1
    )
    INSERT INTO products
      (sku, name, description, category_id, base_price, discount_percent,
       stock, min_stock, image_url, is_active, is_seasonal)
    SELECT
      'BE-002',
      'Chocolate caliente',
      'Chocolate caliente cremoso y aromático.',
      bebida.id,
      45.00,
      0,
      20,
      5,
      'https://images.unsplash.com/photo-1517578239113-b03992dcdd25?q=80&w=600&auto=format&fit=crop',
      true,
      false
    FROM bebida
    ON CONFLICT (sku) DO UPDATE
      SET name = EXCLUDED.name,
          description = EXCLUDED.description,
          category_id = EXCLUDED.category_id,
          base_price = EXCLUDED.base_price,
          stock = EXCLUDED.stock,
          min_stock = EXCLUDED.min_stock,
          image_url = EXCLUDED.image_url,
          is_active = true,
          is_seasonal = EXCLUDED.is_seasonal;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DELETE FROM promotions
      WHERE product_id IN (
        SELECT id FROM products WHERE sku IN ('BE-001', 'BE-002')
      );

    DELETE FROM products
      WHERE sku IN ('BE-001', 'BE-002');

    DELETE FROM categories
      WHERE lower(name) = 'bebidas'
        AND NOT EXISTS (
          SELECT 1 FROM products WHERE category_id = categories.id
        );
  `);
};
