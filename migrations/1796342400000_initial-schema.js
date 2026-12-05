'use strict';

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE roles (
      id BIGSERIAL PRIMARY KEY,
      slug VARCHAR(30) NOT NULL UNIQUE,
      name VARCHAR(60) NOT NULL,
      description TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE users (
      id BIGSERIAL PRIMARY KEY,
      role_id BIGINT NOT NULL REFERENCES roles(id),
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(254) NOT NULL,
      phone VARCHAR(20) NOT NULL,
      password_hash TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT users_email_unique UNIQUE (email),
      CONSTRAINT users_email_lowercase CHECK (email = lower(email))
    );

    CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));

    CREATE TABLE categories (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(80) NOT NULL,
      description TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE UNIQUE INDEX categories_name_lower_unique ON categories (lower(name));

    CREATE TABLE products (
      id BIGSERIAL PRIMARY KEY,
      sku VARCHAR(32) NOT NULL UNIQUE,
      name VARCHAR(150) NOT NULL,
      description TEXT,
      category_id BIGINT NOT NULL REFERENCES categories(id),
      base_price NUMERIC(12, 2) NOT NULL CHECK (base_price >= 0),
      discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 100),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
      image_url TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      is_seasonal BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX products_category_id_idx ON products (category_id);
    CREATE INDEX products_active_stock_idx ON products (is_active, stock);

    CREATE TABLE promotions (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      description TEXT,
      discount_percent NUMERIC(5, 2) NOT NULL CHECK (discount_percent BETWEEN 0 AND 100),
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      product_id BIGINT REFERENCES products(id),
      category_id BIGINT REFERENCES categories(id),
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT promotions_dates_check CHECK (ends_at > starts_at),
      CONSTRAINT promotions_target_check CHECK (
        ((product_id IS NOT NULL)::int + (category_id IS NOT NULL)::int) = 1
      )
    );

    CREATE INDEX promotions_product_id_idx ON promotions (product_id);
    CREATE INDEX promotions_category_id_idx ON promotions (category_id);
    CREATE INDEX promotions_active_dates_idx ON promotions (is_active, starts_at, ends_at);

    CREATE TABLE ingredients (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      quantity NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      unit VARCHAR(10) NOT NULL,
      min_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (min_quantity >= 0),
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE inventory_movements (
      id BIGSERIAL PRIMARY KEY,
      ingredient_id BIGINT NOT NULL REFERENCES ingredients(id),
      movement_type VARCHAR(12) NOT NULL CHECK (movement_type IN ('entrada', 'salida', 'merma', 'ajuste')),
      quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
      previous_quantity NUMERIC(12, 3) NOT NULL CHECK (previous_quantity >= 0),
      resulting_quantity NUMERIC(12, 3) NOT NULL CHECK (resulting_quantity >= 0),
      reason TEXT,
      created_by BIGINT REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX inventory_movements_ingredient_date_idx ON inventory_movements (ingredient_id, created_at);

    CREATE TABLE branches (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      address VARCHAR(200) NOT NULL,
      phone VARCHAR(20),
      schedule JSONB NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE orders (
      id BIGSERIAL PRIMARY KEY,
      folio VARCHAR(24) NOT NULL UNIQUE,
      public_token VARCHAR(64) NOT NULL UNIQUE,
      user_id BIGINT REFERENCES users(id),
      customer_name VARCHAR(120) NOT NULL,
      customer_email VARCHAR(254) NOT NULL,
      customer_phone VARCHAR(20) NOT NULL,
      delivery_type VARCHAR(10) NOT NULL CHECK (delivery_type IN ('domicilio', 'recogida')),
      address_line VARCHAR(200),
      address_number VARCHAR(20),
      address_interior VARCHAR(20),
      neighborhood VARCHAR(100),
      postal_code VARCHAR(5),
      address_references TEXT,
      branch_id BIGINT REFERENCES branches(id),
      pickup_at TIMESTAMPTZ,
      status VARCHAR(24) NOT NULL DEFAULT 'recibido' CHECK (
        status IN ('recibido', 'en_preparacion', 'listo_despacho', 'en_camino', 'listo_recoger', 'entregado')
      ),
      subtotal NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
      discount_total NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_total >= 0),
      total NUMERIC(12, 2) NOT NULL CHECK (total >= 0),
      accepted_at TIMESTAMPTZ,
      delivered_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      CONSTRAINT orders_customer_email_lowercase CHECK (customer_email = lower(customer_email)),
      CONSTRAINT orders_totals_check CHECK (
        total = subtotal - discount_total AND discount_total <= subtotal
      ),
      CONSTRAINT orders_delivery_data_check CHECK (
        (
          delivery_type = 'domicilio'
          AND address_line IS NOT NULL
          AND address_number IS NOT NULL
          AND neighborhood IS NOT NULL
          AND postal_code IS NOT NULL
          AND branch_id IS NULL
          AND pickup_at IS NULL
        )
        OR
        (
          delivery_type = 'recogida'
          AND branch_id IS NOT NULL
          AND pickup_at IS NOT NULL
          AND address_line IS NULL
          AND address_number IS NULL
          AND address_interior IS NULL
          AND neighborhood IS NULL
          AND postal_code IS NULL
          AND address_references IS NULL
        )
      )
    );

    CREATE INDEX orders_status_created_idx ON orders (status, created_at);
    CREATE INDEX orders_user_id_idx ON orders (user_id);

    CREATE TABLE order_items (
      id BIGSERIAL PRIMARY KEY,
      order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
      product_name VARCHAR(150) NOT NULL,
      unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
      unit_discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (unit_discount_percent BETWEEN 0 AND 100),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
    );

    CREATE INDEX order_items_order_id_idx ON order_items (order_id);

    CREATE TABLE payments (
      id BIGSERIAL PRIMARY KEY,
      order_id BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      method VARCHAR(16) NOT NULL CHECK (method IN ('transferencia', 'terminal')),
      status VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'validated', 'rejected')),
      amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
      transfer_reference TEXT,
      validated_by BIGINT REFERENCES users(id),
      validated_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX payments_status_idx ON payments (status);
    CREATE INDEX payments_order_id_idx ON payments (order_id);

    CREATE TABLE deliveries (
      id BIGSERIAL PRIMARY KEY,
      order_id BIGINT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      courier_id BIGINT REFERENCES users(id),
      status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'in_transit', 'delivered')),
      assigned_at TIMESTAMPTZ,
      delivered_at TIMESTAMPTZ,
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX deliveries_courier_status_idx ON deliveries (courier_id, status);

    CREATE TABLE order_status_history (
      id BIGSERIAL PRIMARY KEY,
      order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      previous_status VARCHAR(24),
      new_status VARCHAR(24) NOT NULL,
      changed_by BIGINT REFERENCES users(id),
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE INDEX order_status_history_order_date_idx ON order_status_history (order_id, created_at);

    CREATE TABLE settings (
      key VARCHAR(60) PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE OR REPLACE FUNCTION set_updated_at()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$;

    CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER categories_set_updated_at BEFORE UPDATE ON categories
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER products_set_updated_at BEFORE UPDATE ON products
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER promotions_set_updated_at BEFORE UPDATE ON promotions
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER ingredients_set_updated_at BEFORE UPDATE ON ingredients
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER branches_set_updated_at BEFORE UPDATE ON branches
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER orders_set_updated_at BEFORE UPDATE ON orders
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER payments_set_updated_at BEFORE UPDATE ON payments
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER deliveries_set_updated_at BEFORE UPDATE ON deliveries
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    CREATE TRIGGER settings_set_updated_at BEFORE UPDATE ON settings
      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS settings CASCADE;
    DROP TABLE IF EXISTS order_status_history CASCADE;
    DROP TABLE IF EXISTS deliveries CASCADE;
    DROP TABLE IF EXISTS payments CASCADE;
    DROP TABLE IF EXISTS order_items CASCADE;
    DROP TABLE IF EXISTS orders CASCADE;
    DROP TABLE IF EXISTS branches CASCADE;
    DROP TABLE IF EXISTS inventory_movements CASCADE;
    DROP TABLE IF EXISTS ingredients CASCADE;
    DROP TABLE IF EXISTS promotions CASCADE;
    DROP TABLE IF EXISTS products CASCADE;
    DROP TABLE IF EXISTS categories CASCADE;
    DROP TABLE IF EXISTS users CASCADE;
    DROP TABLE IF EXISTS roles CASCADE;
    DROP FUNCTION IF EXISTS set_updated_at();
  `);
};
