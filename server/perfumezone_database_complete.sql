-- =====================================================================
-- PERFUME ZONE UK — COMPLETE PRODUCTION POSTGRESQL DATABASE SCRIPT
-- Database: perfumezone
-- Character Encoding: UTF8
-- Architecture: Fully Relational 3NF with Indexes, FK Cascades & Constraints
-- Password Encryption: Encrypted bcrypt hashes (cost factor 10)
-- Storefront: https://perfumezone.uk
-- Generated: 2026-11-30T19:35:05.218Z
-- =====================================================================

-- =====================================================================
-- STEP 1: CREATE DATABASE
-- Note: Run this single statement in PostgreSQL default database (postgres)
-- =====================================================================
-- CREATE DATABASE perfumezone WITH OWNER = postgres ENCODING = 'UTF8';
-- \c perfumezone;

-- =====================================================================
-- STEP 2: POSTGRESQL EXTENSIONS & HELPER FUNCTIONS
-- =====================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatic timestamp updater trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =====================================================================
-- STEP 3: RELATIONAL TABLES CREATION (DDL)
-- =====================================================================

-- 1. COLLECTIONS / CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS collections (
  id          SERIAL PRIMARY KEY,
  handle      VARCHAR(190) UNIQUE NOT NULL,
  title       VARCHAR(255) NOT NULL,
  group_name  VARCHAR(100) DEFAULT 'General',
  description TEXT,
  image_url   VARCHAR(500),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_collections_handle ON collections(handle);
CREATE INDEX IF NOT EXISTS idx_collections_group ON collections(group_name);

-- 2. PRODUCTS TABLE
CREATE TABLE IF NOT EXISTS products (
  id               SERIAL PRIMARY KEY,
  handle           VARCHAR(190) UNIQUE NOT NULL,
  title            VARCHAR(255) NOT NULL,
  brand            VARCHAR(100) NOT NULL,
  sku              VARCHAR(100),
  price            NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  compare_at_price NUMERIC(10, 2) NULL CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
  stock_quantity   INTEGER NOT NULL DEFAULT 15 CHECK (stock_quantity >= 0),
  in_stock         SMALLINT NOT NULL DEFAULT 1 CHECK (in_stock IN (0, 1)),
  size             VARCHAR(100) DEFAULT '100ml Eau De Parfum',
  image_url        VARCHAR(500),
  image_url_2      VARCHAR(500),
  description      TEXT,
  notes            JSONB NOT NULL DEFAULT '{}'::jsonb,
  collections      TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_handle ON products(handle);
CREATE INDEX IF NOT EXISTS idx_products_brand ON products(brand);
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
CREATE INDEX IF NOT EXISTS idx_products_in_stock ON products(in_stock);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 3. PRODUCT_COLLECTIONS (JUNCTION TABLE)
CREATE TABLE IF NOT EXISTS product_collections (
  product_id    INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, collection_id)
);
CREATE INDEX IF NOT EXISTS idx_pc_collection_id ON product_collections(collection_id);

-- 4. USERS TABLE (CUSTOMERS & ADMINS)
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(150),
  role          VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'staff', 'customer')),
  phone         VARCHAR(50),
  address       VARCHAR(255),
  apartment     VARCHAR(100),
  city          VARCHAR(100),
  postcode      VARCHAR(30),
  country       VARCHAR(100) NOT NULL DEFAULT 'United Kingdom',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 5. ORDERS TABLE
CREATE TABLE IF NOT EXISTS orders (
  id               VARCHAR(50) PRIMARY KEY,
  user_id          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  email            VARCHAR(255) NOT NULL,
  customer_name    VARCHAR(150) NOT NULL,
  phone            VARCHAR(50),
  address          VARCHAR(255) NOT NULL,
  apartment        VARCHAR(100),
  city             VARCHAR(100) NOT NULL,
  postcode         VARCHAR(30) NOT NULL,
  country          VARCHAR(100) NOT NULL DEFAULT 'United Kingdom',
  subtotal         NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
  shipping_cost    NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (shipping_cost >= 0),
  discount         NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (discount >= 0),
  coupon_code      VARCHAR(50),
  total            NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  currency         VARCHAR(10) NOT NULL DEFAULT 'GBP',
  shipping_method  VARCHAR(100) NOT NULL DEFAULT 'standard',
  courier          VARCHAR(100) DEFAULT 'Royal Mail Tracked 24',
  tracking_number  VARCHAR(100),
  payment_method   VARCHAR(50) NOT NULL DEFAULT 'card',
  payment_platform VARCHAR(100) NOT NULL DEFAULT 'Stripe / Card Payment',
  status           VARCHAR(50) NOT NULL DEFAULT 'Confirmed',
  admin_note       TEXT,
  order_note       TEXT,
  items            JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 6. ORDER_ITEMS TABLE (NORMALIZED LINE ITEMS)
CREATE TABLE IF NOT EXISTS order_items (
  id             SERIAL PRIMARY KEY,
  order_id       VARCHAR(50) NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id     INTEGER REFERENCES products(id) ON DELETE SET NULL,
  product_handle VARCHAR(190),
  title          VARCHAR(255) NOT NULL,
  brand          VARCHAR(100),
  size           VARCHAR(100),
  unit_price     NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity       INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  line_total     NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0),
  image_url      VARCHAR(500)
);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON order_items(product_id);

-- 7. BLOGS TABLE (FRAGRANCE INSIGHTS EDITORIAL CMS)
CREATE TABLE IF NOT EXISTS blogs (
  id         VARCHAR(100) PRIMARY KEY,
  slug       VARCHAR(200) UNIQUE NOT NULL,
  title      VARCHAR(255) NOT NULL,
  category   VARCHAR(100) NOT NULL DEFAULT 'Buying Guide',
  date_label VARCHAR(100),
  read_time  VARCHAR(50) DEFAULT '4 min read',
  img        VARCHAR(500),
  excerpt    TEXT NOT NULL,
  content    TEXT NOT NULL,
  published  BOOLEAN NOT NULL DEFAULT TRUE,
  author     VARCHAR(100) DEFAULT 'Perfume Zone Editorial',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_blogs_slug ON blogs(slug);
CREATE INDEX IF NOT EXISTS idx_blogs_category ON blogs(category);
CREATE INDEX IF NOT EXISTS idx_blogs_published ON blogs(published);

DROP TRIGGER IF EXISTS trg_blogs_updated_at ON blogs;
CREATE TRIGGER trg_blogs_updated_at
  BEFORE UPDATE ON blogs
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- 8. CMS_PAGES TABLE (ABOUT US, FAQS, DELIVERY, PRIVACY, TERMS)
CREATE TABLE IF NOT EXISTS cms_pages (
  slug             VARCHAR(100) PRIMARY KEY,
  title            VARCHAR(255) NOT NULL,
  content          TEXT,
  meta_description TEXT,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. SITE_CONTENT TABLE (TOP ANNOUNCEMENTS, PROMO CODES, OFFERS HEADLINES, POPUP)
CREATE TABLE IF NOT EXISTS site_content (
  key        VARCHAR(100) PRIMARY KEY,
  title      VARCHAR(255),
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. NAVIGATION_ITEMS TABLE (CUSTOMIZABLE HEADER NAVBAR & MEGA-MENUS)
CREATE TABLE IF NOT EXISTS navigation_items (
  id           SERIAL PRIMARY KEY,
  menu_section VARCHAR(100) NOT NULL,
  label        VARCHAR(150) NOT NULL,
  url          VARCHAR(255) NOT NULL,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_nav_section ON navigation_items(menu_section, sort_order);

-- 11. CATEGORY_DISCOUNTS TABLE (PROMOTIONS & DISCOUNT ENGINE)
CREATE TABLE IF NOT EXISTS category_discounts (
  id         VARCHAR(100) PRIMARY KEY,
  title      VARCHAR(255) NOT NULL,
  categories TEXT[] NOT NULL,
  type       VARCHAR(20) NOT NULL DEFAULT 'percent' CHECK (type IN ('percent', 'flat')),
  value      NUMERIC(10, 2) NOT NULL CHECK (value >= 0),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. SUBSCRIBERS TABLE (VIP NEWSLETTER CIRCLE)
CREATE TABLE IF NOT EXISTS subscribers (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) UNIQUE NOT NULL,
  source        VARCHAR(50) NOT NULL DEFAULT 'footer',
  status        VARCHAR(30) NOT NULL DEFAULT 'subscribed',
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscribers_email ON subscribers(LOWER(email));

-- 13. CONTACTS TABLE (CUSTOMER INQUIRIES)
CREATE TABLE IF NOT EXISTS contacts (
  id         VARCHAR(60) PRIMARY KEY,
  name       VARCHAR(255) NOT NULL,
  email      VARCHAR(255) NOT NULL,
  phone      VARCHAR(50),
  subject    VARCHAR(255),
  message    TEXT NOT NULL,
  status     VARCHAR(30) NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(LOWER(email));

-- 14. WHOLESALE_APPLICATIONS TABLE (B2B TRADE ACCOUNTS)
CREATE TABLE IF NOT EXISTS wholesale_applications (
  id                    VARCHAR(60) PRIMARY KEY,
  business_name         VARCHAR(255) NOT NULL,
  contact_name          VARCHAR(255) NOT NULL,
  email                 VARCHAR(255) NOT NULL,
  phone                 VARCHAR(50) NOT NULL,
  vat_number            VARCHAR(100),
  website               VARCHAR(255),
  store_type            VARCHAR(100),
  country               VARCHAR(100) DEFAULT 'United Kingdom',
  estimated_order_value VARCHAR(100),
  message               TEXT,
  status                VARCHAR(30) NOT NULL DEFAULT 'pending',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wholesale_email ON wholesale_applications(LOWER(email));

-- =====================================================================
-- STEP 4: DATA SEEDING (INSERT QUERIES)
-- =====================================================================

-- -------------------------------------------------------------
-- SEED COLLECTIONS / CATEGORIES
-- -------------------------------------------------------------
INSERT INTO collections (handle, title, group_name, description)
VALUES ('for-him', 'For Him (Men''s Fragrances)', 'Audience', 'Assertive woody, smoky oud, fresh citrus, and spicy leathers crafted exclusively for him.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('for-her', 'For Her (Women''s Fragrances)', 'Audience', 'Sensual floral, gourmand vanilla, sweet fruits, and delicate musks crafted exclusively for her.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('unisex-perfume', 'Unisex Fragrances', 'Audience', 'Captivating compositions that transcend boundaries—amber, agarwood, tonka bean, and spiced florals.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('all', 'All Fragrances', 'Highlights', 'Explore our complete library of authentic luxury Arabian perfumes, rare Oud, and artisan extraits.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('new-releases', 'New Releases', 'Highlights', 'The freshest creations and new season arrivals from the prestigious perfume houses of Dubai and Europe.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('best-sellers', 'Best Sellers', 'Highlights', 'Our most coveted and acclaimed signature perfumes, loved by fragrance connoisseurs across the UK.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('sale', 'Sale & Clearance', 'Highlights', 'Explore limited-time reductions, special fragrance offers, and discounted flacons at Perfume Zone UK.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('perfume-oils', 'Concentrated Perfume Oils (Attar)', 'Formats', 'Pure alcohol-free concentrated perfume oils with unparalleled depth, sillage, and all-day longevity.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('fragrance-sets', 'Fragrance Gift & Discovery Sets', 'Formats', 'Curated gift presentation cases and multi-flacon discovery coffrets for collectors and gifts.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('deodorants', 'Luxury Perfumed Deodorants', 'Formats', 'Perfumed all-day body deodorants scented with iconic Arabian flacon bouquets.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('air-freshners', 'Air & Room Fresheners', 'Formats', 'Atmospheric home room mists bringing Arabian hospitality and oud warmth to your sanctuary.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('oud-1', 'Oud & Agarwood', 'Fragrance Families', 'Rare wild agarwood, dark Cambodian oud, and smoky resinous accords.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('amber', 'Warm Amber & Resins', 'Fragrance Families', 'Golden amber, labdanum, and benzoin envelop you in comforting warm sillage.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('gourmand', 'Gourmand & Vanilla', 'Fragrance Families', 'Decadent roasted coffee, dark chocolate, tonka bean, and Tahitian vanilla.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('woody', 'Woody & Smoky', 'Fragrance Families', 'Rich cedarwood, creamy Mysore sandalwood, vetiver, and smoked birch.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('floral', 'Floral & Rose', 'Fragrance Families', 'Damascus rose, white jasmine sambac, iris, and velvety orange blossoms.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('fruity-1', 'Fresh, Fruity & Citrus', 'Fragrance Families', 'Sparkling bergamot, crisp green apple, blackcurrant, and juicy pineapple.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('extrait-de-parfum', 'Extrait de Parfum', 'Fragrance Families', 'Maximum oil density (25%-40%) formulating opulent 16-hour endurance on skin.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('lattafa', 'Lattafa Perfumes', 'Brands', 'Award-winning Dubai brand known for Khamrah, Yara, Bade''e Al Oud, and Asad.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('afnan', 'Afnan Perfumes', 'Brands', 'Modern Arabian perfumery featuring Supremacy, Historic, and 9PM masterpieces.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('rasasi', 'Rasasi Perfumes', 'Brands', 'Iconic Dubai perfumers behind Hawas, La Yuqawam, and Shuhrah.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('armaf', 'Armaf Perfumes', 'Brands', 'Global sensations including Club De Nuit Intense Man, Sillage, and Milestone.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('swiss-arabian', 'Swiss Arabian', 'Brands', 'First perfume house of UAE, famous for Shaghaf Oud and artisan attars.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('al-haramain', 'Al Haramain', 'Brands', 'Renowned for Amber Oud Gold Edition, L''Aventure, and royal Cambodian oud.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('paris-corner', 'Paris Corner', 'Brands', 'Contemporary oriental interpretations including Emir, Ministry of Oud, and Killer Oud.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('zimaya', 'Zimaya Perfumes', 'Brands', 'Extrait de parfum compositions including Sharaf Blend and Fatima.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('french-avenue', 'French Avenue', 'Brands', 'Prestige luxury extraits with intricate bottles and heavy sillage.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('fragrance-world', 'Fragrance World', 'Brands', 'Celebrated Dubai perfumers crafting accessible luxury interpretations.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('khadlaj', 'Khadlaj Perfumes', 'Brands', 'Artisan perfumery specializing in concentrated perfume oils and regal sprays.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('ard-al-zaafaran', 'Ard Al Zaafaran', 'Brands', 'Pure oriental blends of dark rose, warm spices, and silky musk.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('al-wataniah', 'Al Wataniah', 'Brands', 'Refined UAE collection capturing the essence of royal Arabian traditions.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('rayhaan', 'Rayhaan Perfumes', 'Brands', 'Fresh aquatic and aromatic masculine signatures featuring Pacific and Imperia.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;
INSERT INTO collections (handle, title, group_name, description)
VALUES ('oud-elixir', 'Oud Elixir', 'Brands', 'Bespoke high-concentration extraits and pure agarwood concoctions.')
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;

-- -------------------------------------------------------------
-- SEED USERS & ADMINISTRATOR ACCOUNTS
-- Passwords encrypted via bcrypt (cost factor 10)
-- -------------------------------------------------------------
INSERT INTO users (email, password_hash, name, role, phone, address, apartment, city, postcode, country)
VALUES (
  'admin@perfumezone.uk',
  '$2b$10$NJS0jQhMBl0DeKbGpxycj.bij7Wd4fkP8RH4N51u2iOhZZMZxpM0S',
  'Perfume Zone Admin',
  'admin',
  '+44 20 7946 0991',
  '48 Mayfair Luxury Lane',
  'Suite 4',
  'London',
  'W1K 2PB',
  'United Kingdom'
)
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  phone = EXCLUDED.phone,
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  postcode = EXCLUDED.postcode;
INSERT INTO users (email, password_hash, name, role, phone, address, apartment, city, postcode, country)
VALUES (
  'demo@perfumezone.uk',
  '$2b$10$JhpL3aAabL8VuQA..YgGneSGta92IqsSXEmmQsFl9OpYaRKwLUgzu',
  'Demo Customer',
  'customer',
  '+44 7700 900123',
  '10 Oxford Street',
  'Flat 2B',
  'London',
  'W1D 1BS',
  'United Kingdom'
)
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  phone = EXCLUDED.phone,
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  postcode = EXCLUDED.postcode;
INSERT INTO users (email, password_hash, name, role, phone, address, apartment, city, postcode, country)
VALUES (
  'sarah@perfumezone.uk',
  '$2b$10$.RmejeLGy8txyYxfTQvIz.ixun0CUjmrmpwWSjJeLrenXBNwDiJ3W',
  'Sarah Khan',
  'customer',
  '+44 7700 900456',
  '22 King Street',
  '',
  'Manchester',
  'M2 6AG',
  'United Kingdom'
)
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  phone = EXCLUDED.phone,
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  postcode = EXCLUDED.postcode;

-- -------------------------------------------------------------
-- SEED LUXURY PRODUCT CATALOG (24 PERFUMES)
-- -------------------------------------------------------------
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'oud-elixir-dubai-oud-intense',
  'Oud Elixir Dubai Oud Intense',
  'Oud Elixir',
  'PZ-1001-OUD',
  65,
  85,
  18,
  1,
  '100ml Extrait De Parfum',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'An opulent, regal blend of pure Cambodian oud, smokey incense, dark Bulgarian rose, and warm amber. Crafted for discerning connoisseurs who seek unrivaled projection and sillage.',
  '{"top":"Saffron, Bergamot, Nutmeg","middle":"Bulgarian Rose, Cambodian Oud, Labdanum","base":"Ambergris, Musk, Smoked Leather"}'::jsonb,
  'new-releases|new-in|best-sellers|oud-elixir|oud-1|extrait-de-parfum|evening-fragrances|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'afnan-supremacy-in-heaven',
  'Afnan Supremacy In Heaven',
  'Afnan',
  'PZ-1002-AFN',
  45,
  55,
  14,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'A crisp, exhilarating composition capturing the essence of fresh mountain air. Sparkling citrus and green tea harmonise with a subtle wood and musk foundation.',
  '{"top":"Bergamot, Mandarin Orange","middle":"Green Tea, Blackcurrant","base":"Musk, Sandalwood, Wood Notes"}'::jsonb,
  'new-releases|new-in|afnan|for-him|mens|everyday-fragrances|summer-fragrances|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'swiss-arabian-shaghaf-oud',
  'Swiss Arabian Shaghaf Oud',
  'Swiss Arabian',
  'PZ-1003-SWI',
  39.5,
  49,
  22,
  1,
  '75ml Eau De Parfum',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&w=800&q=80',
  'An iconic oriental gourmand fragrance that envelops you in passion. Sweet praline, velvety rose, and precious agarwood melt into golden vanilla and amber.',
  '{"top":"Saffron","middle":"Rose, Agarwood (Oud), Praline","base":"Vanilla, Amber, Oud"}'::jsonb,
  'best-sellers|swiss-arabian|gourmand|oud-1|winter|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'lattafa-khamrah',
  'Lattafa Khamrah Luxury Edition',
  'Lattafa',
  'PZ-1004-LAT',
  42,
  52,
  9,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
  'A sumptuous warm spicy masterpiece infused with sweet dates, cinnamon, roasted tonka bean, and creamy vanilla. Presented in an exquisite crystal-cut decanter bottle.',
  '{"top":"Cinnamon, Nutmeg, Bergamot","middle":"Dates, Praline, Tuberose, Mahonial","base":"Vanilla, Tonka Bean, Benzoin, Myrrh, Akigalawood"}'::jsonb,
  'new-releases|new-in|best-sellers|lattafa|gourmand|amber|evening-fragrances|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'zimaya-sharaf-blend',
  'Zimaya Sharaf Blend',
  'Zimaya',
  'PZ-1005-ZIM',
  36,
  45,
  16,
  1,
  '100ml Extrait De Parfum',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'Indulgent, seductive, and irresistibly intoxicating. Notes of dates, cognac aroma, and spiced vanilla create a rich and opulent aura that lasts through the night.',
  '{"top":"Dates, Nutmeg, Cinnamon","middle":"Vanilla, Praline, Tuberose","base":"Tonka Bean, Benzoin, Amberwood"}'::jsonb,
  'new-releases|new-in|best-sellers|zimaya|gourmand|amber|autumn|winter|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'rayhaan-elixir-imperial',
  'Rayhaan Elixir Imperial',
  'Rayhaan',
  'PZ-1006-RAY',
  38,
  48,
  12,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'An assertive and modern masculine statement with aromatic lavender, fresh mint, spicy cinnamon, and a seductive base of vanilla and dark woods.',
  '{"top":"Mint, Bergamot, Cardamom","middle":"Lavender, Cinnamon, Cumin","base":"Vanilla, Amber, Tonka Bean, Cedarwood"}'::jsonb,
  'new-releases|new-in|rayhaan|for-him|mens|everyday-fragrances|woody|spring-collection|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'ajmal-amber-wood',
  'Ajmal Amber Wood Signature Collection',
  'Ajmal',
  'PZ-1007-AJM',
  89,
  110,
  7,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'A crown jewel in niche perfumery. Each drop is deep, multifaceted and layered with white pepper, cardamom, luxurious cedarwood, and radiant golden amber.',
  '{"top":"White Pepper, Apple, Lavender, Cardamom","middle":"Orris, Cedarwood","base":"Amber, Patchouli, Woody Notes"}'::jsonb,
  'best-sellers|ajmal|amber|woody|evening-fragrances|unisex-perfume|unisex|for-him|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'rasasi-hawas-for-him',
  'Rasasi Hawas For Him',
  'Rasasi',
  'PZ-1008-RAS',
  48,
  58,
  25,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'The celebrated aquatic powerhouse. Fresh apple, cinnamon, citrus bergamot with aquatic marine accords and seductive ambergris.',
  '{"top":"Apple, Bergamot, Lemon, Cinnamon","middle":"Watery Notes, Plum, Orange Blossom, Cardamom","base":"Ambergris, Musk, Patchouli, Driftwood"}'::jsonb,
  'best-sellers|rasasi|for-him|mens|summer-fragrances|everyday-fragrances|fruity-1|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'blends-of-dubai-royal-bakhoor',
  'Blends of Dubai Royal Bakhoor Extrait',
  'Blends of Dubai',
  'PZ-1009-BOD',
  72,
  90,
  11,
  1,
  '100ml Extrait De Parfum',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'An authentic homage to traditional Arabian majlis bakhoor. Frankincense, myrrh, smoky woods, and sensual white amber that lingers gracefully.',
  '{"top":"Frankincense, Aldehydes, Saffron","middle":"Smoky Woods, Cashmere, Rose","base":"Oud, White Amber, Musk"}'::jsonb,
  'new-releases|blends-of-dubai|extrait-de-parfum|oud-1|woody|evening-fragrances|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'viali-velvet-musk',
  'Viali Velvet Musk Oil',
  'Viali',
  'PZ-1010-VIA',
  28,
  35,
  30,
  1,
  '12ml Concentrated Perfume Oil',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
  'Pure concentrated perfume oil (Attar). Alcohol-free and intensely skin-loving with velvety white musk, powdery iris, and fresh lily of the valley.',
  '{"top":"Lily of the Valley, Lotus Flower","middle":"Powdery Notes, White Iris","base":"Velvet White Musk, Clean Cedar"}'::jsonb,
  'viali|perfume-oils|for-her|womens|unisex-perfume|unisex|spring-collection|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'gulf-orchid-rose-vanilla',
  'Gulf Orchid Rose Vanilla',
  'Gulf Orchid',
  'PZ-1011-GOR',
  34,
  42,
  15,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'A delectable marriage of crystalline sugar roses and rich Madagascan vanilla bean with cedarwood undertones.',
  '{"top":"Calabrian Lemon, Dew Drops","middle":"Turkish Rose, Sugared Petals","base":"Vanilla, White Musk, Cedar"}'::jsonb,
  'new-releases|gulf-orchid|for-her|womens|floral|gourmand|everyday-fragrances|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'essential-perfume-oud-rose',
  'Essential Perfume Oud & Damask Rose',
  'Essential Perfume',
  'PZ-1012-ESS',
  52,
  65,
  8,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'Timeless luxury captured in a flacon. Damascus rose petals infused with rich agarwood oil and warm amber.',
  '{"top":"Taif Rose, Pink Pepper","middle":"Damask Rose, Clove, Agarwood","base":"Amber, Praline, Agarwood"}'::jsonb,
  'essential-perfume|floral|oud-1|for-her|womens|evening-fragrances|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'oud-elixir-discovery-set',
  'Oud Elixir Royal Discovery Collection (5 x 10ml Extrait)',
  'Oud Elixir',
  'PZ-1013-ODS',
  55,
  75,
  5,
  1,
  '5 x 10ml Luxury Discovery Set',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'A lavish presentation box containing five 10ml travel flacons of Oud Elixir’s most prestigious extraits: Dubai Oud Intense, Amber Mirage, Royal Musk, Smoked Leather, and Taif Rose.',
  '{"top":"Assorted Royal Accords","middle":"Cambodian Oud, Taif Rose, Saffron","base":"Ambergris, Musk, Cedarwood"}'::jsonb,
  'fragrance-sets|oud-elixir|new-releases|new-in|best-sellers|unisex-perfume|unisex|oud-1|extrait-de-parfum|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'afnan-supremacy-gift-set',
  'Afnan Supremacy Silver Luxury Gift Set',
  'Afnan',
  'PZ-1014-AGS',
  58,
  72,
  6,
  1,
  '100ml EDP + 150ml Deodorant Set',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
  'The ultimate masculine gift presentation. Includes a full-size 100ml Eau De Parfum and matching 150ml perfumed deodorant spray in an embossed collector box.',
  '{"top":"Apple, Bergamot, Blackcurrant, Pineapple","middle":"Rose, Birch, Moroccan Jasmine, Patchouli","base":"Oakmoss, Musk, Ambergris, Vanilla"}'::jsonb,
  'fragrance-sets|afnan|for-him|mens|best-sellers|fruity-1|woody|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'lattafa-khamrah-deodorant',
  'Lattafa Khamrah Perfumed Deodorant Spray',
  'Lattafa',
  'PZ-1015-LKD',
  14,
  18,
  20,
  1,
  '200ml Luxury Deodorant Body Spray',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
  'Rich, warming perfumed all-over deodorant spray echoing the sweet dates, cinnamon, and vanilla notes of Khamrah.',
  '{"top":"Cinnamon, Nutmeg","middle":"Dates, Praline","base":"Vanilla, Tonka Bean"}'::jsonb,
  'deodorants|lattafa|gourmand|unisex-perfume|unisex|new-releases|new-in|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'afnan-supremacy-deodorant',
  'Afnan Supremacy Silver Perfumed Deodorant Spray',
  'Afnan',
  'PZ-1016-ASD',
  14,
  18,
  24,
  1,
  '200ml Luxury Deodorant Body Spray',
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'Invigorating all-day perfumed body spray featuring crisp birch, pineapple, and smoky woods for lasting freshness.',
  '{"top":"Pineapple, Bergamot","middle":"Birch, Jasmine","base":"Musk, Ambergris"}'::jsonb,
  'deodorants|afnan|for-him|mens|summer-fragrances|fruity-1|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'blends-of-dubai-majlis-air-freshener',
  'Blends of Dubai Royal Majlis Air Freshener',
  'Blends of Dubai',
  'PZ-1017-BMA',
  16,
  22,
  17,
  1,
  '300ml Luxury Room & Linen Spray',
  'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'Transform your living space with the rich aromas of traditional Arabian bakhoor, frankincense, amber, and aged cedarwood.',
  '{"top":"Frankincense, Saffron","middle":"Smoky Woods, Cashmere","base":"Agarwood, Amber"}'::jsonb,
  'air-freshners|blends-of-dubai|oud-1|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'lattafa-raghba-air-freshener',
  'Lattafa Raghba Home & Linen Fragrance Mist',
  'Lattafa',
  'PZ-1018-LRA',
  15,
  20,
  19,
  1,
  '300ml Atmospheric Fragrance Mist',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'Enchanting room mist infused with sweet vanilla, caramel, sandalwood, and soft incense.',
  '{"top":"Vanilla, Sugar","middle":"Oud, Sandalwood","base":"Incense, Amber"}'::jsonb,
  'air-freshners|lattafa|gourmand|unisex-perfume|unisex|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'rue-broca-theoreme-pour-homme',
  'Rue Broca Théorème Pour Homme',
  'Rue Broca',
  'PZ-1019-RBT',
  35,
  45,
  13,
  1,
  '90ml Eau De Parfum',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
  'A sophisticated citrus-woody fragrance featuring sparkling grapefruit, spicy pink pepper, and rich ambroxan on a cedar base.',
  '{"top":"Grapefruit, Bergamot","middle":"Pink Pepper, Ginger","base":"Ambroxan, Cedarwood, Vetiver"}'::jsonb,
  'new-releases|new-in|rue-broca|for-him|mens|everyday-fragrances|woody|summer-fragrances|fruity-1|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'ard-al-zaafaran-shams-al-emarat',
  'Ard Al Zaafaran Shams Al Emarat Khususi',
  'Ard Al Zaafaran',
  'PZ-1020-AZS',
  32,
  42,
  21,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'An alluring oriental gourmand accord opening with crisp apple and mandarin, leading to warm vanilla, rose, and ambergris.',
  '{"top":"Apple, Mandarin Orange, Vanilla","middle":"Rose, Ylang-Ylang, Spices","base":"Ambergris, Sandalwood, White Musk"}'::jsonb,
  'best-sellers|ard-al-zaafaran|fruity-1|amber|unisex-perfume|unisex|gourmand|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'ard-al-zaafaran-dirham-gold',
  'Ard Al Zaafaran Dirham Gold',
  'Ard Al Zaafaran',
  'PZ-1021-AZD',
  29,
  38,
  10,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'Bright and opulent golden fragrance blending pineapple, bergamot, jasmine, and warm vanilla with sandalwood.',
  '{"top":"Pineapple, Bergamot","middle":"Jasmine, Rose, Carnation","base":"Vanilla, Sandalwood, Tonka Bean"}'::jsonb,
  'for-her|womens|ard-al-zaafaran|fruity-1|floral|everyday-fragrances|spring-collection|best-sellers|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'viali-santal-blanc-last-chance',
  'Viali Santal Blanc Rare Edition Flacon',
  'Viali',
  'PZ-1022-VSB',
  39,
  65,
  4,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'Final quantities of Viali’s coveted Santal Blanc. Creamy Australian sandalwood, white cardamom, and velvety iris.',
  '{"top":"White Cardamom, Fig Nectar","middle":"Iris, Violet Blossom","base":"Sandalwood, Tonka, Amber"}'::jsonb,
  'sale|last-chance|viali|woody|unisex-perfume|unisex|winter|autumn'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'essential-perfume-rose-oud-travel',
  'Essential Perfume Rose & Oud Travel Atomiser Set',
  'Essential Perfume',
  'PZ-1023-ERT',
  44,
  58,
  6,
  1,
  '3 x 15ml Extrait De Parfum Set',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
  'Three 15ml refillable travel atomisers housed in a leatherette pouch. High Extrait concentration of Damascus Rose & Oud.',
  '{"top":"Taif Rose, Saffron","middle":"Damask Rose, Clove","base":"Agarwood, Amber"}'::jsonb,
  'fragrance-sets|essential-perfume|sale|last-chance|floral|for-her|womens|oud-1'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;
INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  'swiss-arabian-casablanca',
  'Swiss Arabian Casablanca',
  'Swiss Arabian',
  'PZ-1024-SWC',
  46,
  58,
  16,
  1,
  '100ml Eau De Parfum',
  'https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
  'A breathtaking unisex gourmand with juicy ripe grapes, crisp apple, caramel, patchouli, and sensual white amber.',
  '{"top":"Apple, Grapes","middle":"Patchouli, Orris","base":"Amber, Balsam, Caramel, Musk, Suede"}'::jsonb,
  'best-sellers|swiss-arabian|fruity-1|gourmand|unisex-perfume|unisex|for-her|autumn|sale'
)
ON CONFLICT (handle) DO UPDATE SET
  title = EXCLUDED.title,
  brand = EXCLUDED.brand,
  sku = EXCLUDED.sku,
  price = EXCLUDED.price,
  compare_at_price = EXCLUDED.compare_at_price,
  stock_quantity = EXCLUDED.stock_quantity,
  in_stock = EXCLUDED.in_stock,
  size = EXCLUDED.size,
  image_url = EXCLUDED.image_url,
  image_url_2 = EXCLUDED.image_url_2,
  description = EXCLUDED.description,
  notes = EXCLUDED.notes,
  collections = EXCLUDED.collections;

-- -------------------------------------------------------------
-- MAP PRODUCTS TO COLLECTIONS (JUNCTION TABLE)
-- -------------------------------------------------------------
INSERT INTO product_collections (product_id, collection_id)
SELECT p.id, c.id
FROM products p
CROSS JOIN collections c
WHERE p.collections ILIKE '%' || c.handle || '%' OR c.handle = 'all'
ON CONFLICT DO NOTHING;

-- -------------------------------------------------------------
-- SEED FRAGRANCE INSIGHTS BLOGS
-- -------------------------------------------------------------
INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published)
VALUES (
  'blog_1',
  'art-of-arabian-perfume-layering',
  'The Art of Arabian Perfume Layering: How to Combine Oud, Rose & Musk',
  'Fragrance Rituals',
  'February 2026',
  '4 min read',
  'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
  'In Arabian fragrance culture, perfume is never applied as a single note. Discover how layering a pure attar oil with a rich Extrait De Parfum creates a signature trail that is completely your own.',
  'Start with hydrated skin and apply a single drop of alcohol-free concentrated attar oil such as white musk or Damascus rose to warm pulse points. Allow the oil to settle for two minutes before misting an Extrait De Parfum rich in Cambodian oud or golden amber over the same area. The oil anchors volatile top notes while magnifying depth and longevity well past twelve hours.',
  TRUE
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  date_label = EXCLUDED.date_label,
  read_time = EXCLUDED.read_time,
  img = EXCLUDED.img,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  published = EXCLUDED.published;
INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published)
VALUES (
  'blog_2',
  'extrait-vs-eau-de-parfum',
  'Extrait De Parfum vs Eau De Parfum: What Concentration Best Suits You?',
  'Scent Education',
  'January 2026',
  '5 min read',
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
  'Demystifying perfume concentration percentages. Discover why Extrait De Parfum boasts 25% to 40% aromatic oils for unsurpassed 16-hour longevity on skin.',
  'Eau De Parfum typically carries 15% to 20% aromatic compounds, offering luminous projection suited for daytime and office wear. Extrait De Parfum raises oil density to 25%–40%, wrapping the wearer in a denser, closer, yet long-enduring aura ideal for cooler evenings and formal occasions.',
  TRUE
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  date_label = EXCLUDED.date_label,
  read_time = EXCLUDED.read_time,
  img = EXCLUDED.img,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  published = EXCLUDED.published;
INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published)
VALUES (
  'blog_3',
  'mystique-of-agarwood-oud',
  'The Mystique of Agarwood: Why Real Oud Remains Liquid Gold',
  'Rare Ingredients',
  'January 2026',
  '6 min read',
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
  'Journey into the heart of wild Aquilaria trees. Understand how precious resin transforms into the most revered, complex aromatic material in the world of high perfumery.',
  'When Aquilaria heartwood develops dark aromatic resin over decades, distillation yields aged oud oil prized across the Arabian Peninsula. Depending on origin—Cambodian sweetness, Hindi smokiness, or Burmese leather—agarwood transforms rose, saffron, and vanilla accords into heirloom perfumery.',
  TRUE
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  date_label = EXCLUDED.date_label,
  read_time = EXCLUDED.read_time,
  img = EXCLUDED.img,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  published = EXCLUDED.published;
INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published)
VALUES (
  'blog_4',
  'tips-to-make-fragrance-last-all-day',
  '5 Expert Tips to Make Your Fragrance Last All Day',
  'Application Masterclass',
  'December 2025',
  '3 min read',
  'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
  'From pulse point hydration with unscented balm to spraying fabric linings, these professional perfumer secrets ensure your sillage stays vibrant throughout the day and evening.',
  '1. Apply fragrance right after a warm shower onto moisturized skin. 2. Never rub wrists together—allow top notes to dry naturally. 3. Mist lightly onto coat lapels or scarves for gentle sillage. 4. Keep flacons out of bright bathroom humidity. 5. Layer matching scented body oils underneath.',
  TRUE
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  date_label = EXCLUDED.date_label,
  read_time = EXCLUDED.read_time,
  img = EXCLUDED.img,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  published = EXCLUDED.published;

-- -------------------------------------------------------------
-- SEED ORDERS & NORMALIZED ORDER ITEMS
-- -------------------------------------------------------------
INSERT INTO orders (
  id, email, customer_name, phone, address, apartment, city, postcode, country,
  subtotal, shipping_cost, discount, total, currency, shipping_method, courier,
  tracking_number, payment_method, payment_platform, status, items, created_at
) VALUES (
  'PZ-356272',
  'usmansheikh.netflix@gmail.com',
  'Sheikh Muhammad Usman Ghani',
  '+923420057457',
  'I-9/4 Street 45',
  'I 9/4 I-9',
  'اسلام آباد',
  'W1K 2PB',
  'United Kingdom',
  39.5,
  3.99,
  0,
  43.49,
  'GBP',
  'standard',
  'Royal Mail Tracked',
  '',
  'cod',
  'Cash on Delivery (UK Mainland)',
  'Confirmed',
  '[{"id":3,"handle":"swiss-arabian-shaghaf-oud","title":"Swiss Arabian Shaghaf Oud","brand":"Swiss Arabian","size":"75ml Eau De Parfum","price":39.5,"qty":1,"image":"https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80"}]'::jsonb,
  '2026-11-24T12:38:41.306Z'
)
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  status = EXCLUDED.status,
  courier = EXCLUDED.courier,
  tracking_number = EXCLUDED.tracking_number;
INSERT INTO order_items (
  order_id, product_handle, title, brand, size, unit_price, quantity, line_total, image_url
) VALUES (
  'PZ-356272',
  'swiss-arabian-shaghaf-oud',
  'Swiss Arabian Shaghaf Oud',
  'Swiss Arabian',
  '75ml Eau De Parfum',
  39.5,
  1,
  39.5,
  'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80'
);
INSERT INTO orders (
  id, email, customer_name, phone, address, apartment, city, postcode, country,
  subtotal, shipping_cost, discount, total, currency, shipping_method, courier,
  tracking_number, payment_method, payment_platform, status, items, created_at
) VALUES (
  'PZ-480369',
  'usmanghani0057457@gmail.com',
  'Perfume Zone Admin',
  '+44 20 7946 0991',
  '48 Mayfair Luxury Lane',
  'Suite 4',
  'London',
  'W1K 2PB',
  'United Kingdom',
  14,
  3.99,
  0,
  17.990000000000002,
  'GBP',
  'standard',
  'Royal Mail Tracked',
  '',
  'cod',
  'Cash on Delivery (UK Mainland)',
  'Confirmed',
  '[{"id":16,"handle":"afnan-supremacy-deodorant","title":"Afnan Supremacy Silver Perfumed Deodorant Spray","brand":"Afnan","size":"200ml Luxury Deodorant Body Spray","price":14,"qty":1,"image":"https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80"}]'::jsonb,
  '2026-11-23T21:04:26.062Z'
)
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  status = EXCLUDED.status,
  courier = EXCLUDED.courier,
  tracking_number = EXCLUDED.tracking_number;
INSERT INTO order_items (
  order_id, product_handle, title, brand, size, unit_price, quantity, line_total, image_url
) VALUES (
  'PZ-480369',
  'afnan-supremacy-deodorant',
  'Afnan Supremacy Silver Perfumed Deodorant Spray',
  'Afnan',
  '200ml Luxury Deodorant Body Spray',
  14,
  1,
  14,
  'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80'
);
INSERT INTO orders (
  id, email, customer_name, phone, address, apartment, city, postcode, country,
  subtotal, shipping_cost, discount, total, currency, shipping_method, courier,
  tracking_number, payment_method, payment_platform, status, items, created_at
) VALUES (
  'PZ-100001',
  'demo@perfumezone.uk',
  'Demo Customer',
  '+44 7700 900123',
  '10 Oxford Street',
  'Flat 2B',
  'London',
  'W1D 1BS',
  'United Kingdom',
  107,
  0,
  10.7,
  96.3,
  'GBP',
  'free',
  'Royal Mail Tracked 48',
  'RM984512004GB',
  'card',
  'Stripe / Card Payment',
  'Dispatched',
  '[{"id":1,"handle":"oud-elixir-dubai-oud-intense","title":"Oud Elixir Dubai Oud Intense","brand":"Oud Elixir","size":"100ml Extrait De Parfum","price":65,"qty":1,"image":"https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80"},{"id":4,"handle":"lattafa-khamrah","title":"Lattafa Khamrah Luxury Edition","brand":"Lattafa","size":"100ml Eau De Parfum","price":42,"qty":1,"image":"https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80"}]'::jsonb,
  '2026-11-10T10:30:00.000Z'
)
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  status = EXCLUDED.status,
  courier = EXCLUDED.courier,
  tracking_number = EXCLUDED.tracking_number;
INSERT INTO order_items (
  order_id, product_handle, title, brand, size, unit_price, quantity, line_total, image_url
) VALUES (
  'PZ-100001',
  'oud-elixir-dubai-oud-intense',
  'Oud Elixir Dubai Oud Intense',
  'Oud Elixir',
  '100ml Extrait De Parfum',
  65,
  1,
  65,
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80'
);
INSERT INTO order_items (
  order_id, product_handle, title, brand, size, unit_price, quantity, line_total, image_url
) VALUES (
  'PZ-100001',
  'lattafa-khamrah',
  'Lattafa Khamrah Luxury Edition',
  'Lattafa',
  '100ml Eau De Parfum',
  42,
  1,
  42,
  'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80'
);

-- -------------------------------------------------------------
-- SEED CMS PAGES & STOREFRONT CONTENT
-- -------------------------------------------------------------
INSERT INTO cms_pages (slug, title, content, meta_description)
VALUES ('about-us', 'About Perfume Zone UK', 'Founded on a passion for regal olfactory heritage, Perfume Zone bridges authentic Middle Eastern perfumery with UK luxury retail. We source directly from prestigious fragrance houses across Dubai, Sharjah, and Europe.', 'Southampton and the UK premier destination for authentic Arabian perfumery, pure oud oils, and artisan extraits.')
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, meta_description = EXCLUDED.meta_description;
INSERT INTO cms_pages (slug, title, content, meta_description)
VALUES ('contact-us', 'Visit Our Southampton Boutique', 'Perfume Zone, Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ, United Kingdom. Email: support@perfumezone.uk. Boutique Hours: Monday to Saturday 9:30 AM - 6:00 PM, Sunday 11:00 AM - 5:00 PM.', 'Perfume Zone Boutique located at Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ.')
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, meta_description = EXCLUDED.meta_description;
INSERT INTO cms_pages (slug, title, content, meta_description)
VALUES ('faqs', 'Frequently Asked Questions', '100% Genuine & Authentic: Every flacon is sourced directly from licensed brand distributors with authentic serial numbers and hologram seals.', 'Answers to UK delivery, authentic batch codes, Royal Mail shipping, and fragrance performance.')
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, meta_description = EXCLUDED.meta_description;
INSERT INTO cms_pages (slug, title, content, meta_description)
VALUES ('wholesale', 'B2B Wholesale & Trade Accounts', 'We supply high-street retailers, boutique perfumeries, and e-commerce merchants across the UK and Europe with competitive tiered wholesale trade pricing.', 'Partner with Perfume Zone UK for wholesale distribution of premier Arabian perfumes.')
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, meta_description = EXCLUDED.meta_description;
INSERT INTO site_content (key, title, data)
VALUES ('headerNav', 'HEADERNAV Settings', '[{"id":"nav-1","label":"NEW RELEASES","to":"/collections/new-releases"},{"id":"nav-2","label":"BEST SELLERS","to":"/collections/best-sellers"},{"id":"nav-3","label":"UNISEX","to":"/collections/unisex-perfume"},{"id":"nav-4","label":"FOR HIM","to":"/collections/for-him","columns":[{"title":"POPULAR FOR HIM","links":[{"label":"AFNAN SUPREMACY INTENSE","to":"/collections/afnan"},{"label":"ARMAF CLUB DE NUIT","to":"/collections/armaf"},{"label":"RASASI HAWAS FOR MEN","to":"/collections/rasasi"},{"label":"LATTAFA ASAD BOURBON","to":"/collections/lattafa"},{"label":"VIEW ALL FOR HIM →","to":"/collections/for-him"}]},{"title":"SCENT PROFILES","links":[{"label":"SMOKY OUD & LEATHER","to":"/collections/for-him"},{"label":"FRESH & CITRUS AQUATIC","to":"/collections/for-him"},{"label":"ORIENTAL SPICE & AMBER","to":"/collections/for-him"},{"label":"WOODY & VETIVER","to":"/collections/for-him"}]},{"title":"BY CONCENTRATION","links":[{"label":"EAU DE PARFUM (EDP)","to":"/collections/for-him"},{"label":"EXTRAIT DE PARFUM","to":"/collections/for-him"},{"label":"CONCENTRATED OILS (ATTAR)","to":"/collections/perfume-oils"}]}],"feature":{"label":"Discover The Men''s Arabian Collection","to":"/collections/for-him"}},{"id":"nav-5","label":"FOR HER","to":"/collections/for-her","columns":[{"title":"POPULAR FOR HER","links":[{"label":"LATTAFA YARA PINK","to":"/collections/lattafa"},{"label":"RASASI HAWAS FOR HER","to":"/collections/rasasi"},{"label":"LATTAFA KHAMRAH QAHWA","to":"/collections/lattafa"},{"label":"SWISS ARABIAN SHAGHAF","to":"/collections/swiss-arabian"},{"label":"VIEW ALL FOR HER →","to":"/collections/for-her"}]},{"title":"SCENT MOODS","links":[{"label":"SWEET GOURMAND & VANILLA","to":"/collections/for-her"},{"label":"DAMASCUS ROSE & FLORAL","to":"/collections/for-her"},{"label":"WARM AMBER & MUSK","to":"/collections/for-her"},{"label":"FRUITY & EXOTIC BLENDS","to":"/collections/for-her"}]},{"title":"LUXURY CATEGORIES","links":[{"label":"PERFUMED HAIR & BODY MISTS","to":"/collections/for-her"},{"label":"CONCENTRATED ATTARS","to":"/collections/perfume-oils"},{"label":"DISCOVERY GIFT SETS","to":"/collections/fragrance-sets"}]}],"feature":{"label":"Explore The Women''s Luxury Collection","to":"/collections/for-her"}},{"id":"nav-6","label":"BRANDS","to":"/collections/all","columns":[{"title":"FEATURED HOUSES","links":[{"label":"AFNAN","to":"/collections/afnan"},{"label":"AL HARAMAIN","to":"/collections/al-haramain"},{"label":"ARBIYAT PRESTIGE","to":"/collections/arbiyat-prestige"},{"label":"ARD AL ZAAFARAN","to":"/collections/ard-al-zaafaran"},{"label":"ARMAF","to":"/collections/armaf"},{"label":"BUJAIRAMI","to":"/collections/bujairami"}]},{"title":"ARABIAN ICONS","links":[{"label":"FRAGRANCE WORLD","to":"/collections/fragrance-world"},{"label":"FRENCH AVENUE","to":"/collections/french-avenue"},{"label":"KHADLAJ","to":"/collections/khadlaj"},{"label":"LATTAFA","to":"/collections/lattafa"},{"label":"MAISON ASRAR","to":"/collections/maison-asrar"},{"label":"OUD ELIXIR","to":"/collections/oud-elixir"}]},{"title":"PRESTIGE PERFUMERS","links":[{"label":"PARIS CORNER","to":"/collections/paris-corner"},{"label":"RASASI","to":"/collections/rasasi"},{"label":"RAYHAAN","to":"/collections/rayhaan"},{"label":"SWISS ARABIAN","to":"/collections/swiss-arabian"},{"label":"ZIMAYA","to":"/collections/zimaya"},{"label":"VIEW ALL BRANDS →","to":"/collections/all"}]}],"feature":{"label":"Explore Complete Arabian Collection","to":"/collections/all"}},{"id":"nav-7","label":"LOCATIONS","to":"/pages/locations"},{"id":"nav-8","label":"CONTACT US","to":"/pages/contact"}]'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('home', 'HOME Settings', '{"heroSlides":[{"id":"slide-1","title":"Arabian Luxury & Rare Oud","subtitle":"Authentic extrait concentrations crafted for enduring elegance.","cta":"Explore All Scents","to":"/collections/all","bg":"https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1600&q=80"},{"id":"slide-2","title":"Oud Elixir Dubai Collection","subtitle":"Opulent Cambodian agarwood, Bulgarian rose & rich amber.","cta":"Discover Oud Elixir","to":"/collections/oud-elixir","bg":"https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=1600&q=80"},{"id":"slide-3","title":"Special Introductory Offers","subtitle":"10% off your entire order with code PERFUME10 + Free UK delivery over £50.","cta":"View Exclusive Deals","to":"/pages/perfume-offers","bg":"https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=1600&q=80"}],"trustBadges":[{"id":"tb-1","title":"Free UK Delivery","desc":"On all orders over £50","icon":"truck"},{"id":"tb-2","title":"100% Guaranteed Authentic","desc":"Direct from Dubai & European houses","icon":"shield"},{"id":"tb-3","title":"Secure Encrypted Checkout","desc":"SSL Protection & Fast Dispatch","icon":"lock"}],"middleBanner":{"title":"Artisan Arabian Extraits","subtitle":"Long-lasting projection and opulent sillage formulated with pure aged agarwood oils.","cta":"Shop High Concentration Scents","to":"/collections/extrait-de-parfum","bg":"https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=1600&q=80"}}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('contact', 'CONTACT Settings', '{"pageTitle":"Contact Perfume Zone","pageSubtitle":"Our dedicated fragrance concierge team is here to assist you with order inquiries, bespoke scent consultations, and wholesale partnerships.","showroomName":"Perfume Zone Southampton Store","address":"Perfume Zone\nUnit 38 Marlands Shopping Centre\nCivic Centre Road\nSouthampton\nSO14 7SJ\nUnited Kingdom","hours":"Monday – Saturday: 09:30 AM – 5:30 PM\nSunday: 11:00 AM – 5:00 PM","email":"support@perfumezone.uk","wholesaleEmail":"wholesale@perfumezone.uk","phone":"+44 (0) 20 7946 0991","website":"perfumezone.uk","deliveryAssurance":"All UK orders placed before 2:00 PM Monday through Friday are dispatched on the same business day in signature insulated fragrance boxes."}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('about', 'ABOUT Settings', '{"eyebrow":"OUR HERITAGE & PASSION","title":"Welcome to Perfume Zone","leadText":"Born from an obsession with rare aromas and rich Arabian heritage, Perfume Zone brings the world''s most evocative fragrances directly to fragrance lovers across the United Kingdom.","heroImage":"https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1400&q=80","storyHeading":"The Perfume Zone Story","storyParagraph1":"At Perfume Zone (perfumezone.uk), we believe that fragrance is not merely an accessory; it is an intimate expression of individuality, memory, and presence. Founded in the United Kingdom, our mission started with a clear vision: to bridge the gap between historic perfume houses in Dubai, Oman, and Grasse, and the discerning fragrance enthusiasts of the UK.","storyParagraph2":"From the deep, resinous allure of Cambodian and Hindi Agarwood (Oud) to the delicate sweetness of Taif Roses, warm ambergris, and delectable gourmand notes, our curation represents the pinnacle of oriental and modern niche perfumery.","values":[{"id":"v-1","title":"100% Genuine Authenticity","desc":"Every single bottle in our catalog is sourced directly from original manufacturers and authorized distributors. We guarantee absolute authenticity with batch codes and proof of provenance."},{"id":"v-2","title":"Artisanal Extrait Concentrations","desc":"We champion high-concentration formulations—Extrait De Parfum and Eau De Parfum—ensuring remarkable longevity, projection, and depth that evolve on skin throughout the day."},{"id":"v-3","title":"Curated Scent Wardrobe","desc":"Whether you seek a signature daily office fragrance, a sultry evening oud, or a fresh summer breeze accord, our team selects each creation for its outstanding artistic merit."}],"dispatchTitle":"Direct UK Dispatch & Concierge Care","dispatchText":"Operating from our central logistics hub in London, all orders placed on perfumezone.uk are carefully packaged in luxury protective cases to ensure pristine delivery to your doorstep. We are proud to offer free standard delivery across the United Kingdom on orders over £50.","ctaHeading":"Discover Your New Signature Fragrance","ctaSubheading":"Explore our latest arrivals, bestsellers, and exclusive private blends today."}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('faq', 'FAQ Settings', '{"pageTitle":"Frequently Asked Questions","pageSubtitle":"Find fast answers regarding genuine authenticity, UK tracked shipping, order fulfillment, and fragrance care.","categories":[{"id":"faq-cat-1","name":"Orders & Authenticity","items":[{"id":"faq-1","q":"Are all fragrances on perfumezone.uk 100% authentic?","a":"Yes, without exception. At Perfume Zone (perfumezone.uk), every fragrance we stock is 100% authentic and sourced directly from certified brand headquarters and primary distributors in Dubai and Europe. Each bottle comes in its original sealed manufacturer packaging with verifiable batch codes."},{"id":"faq-2","q":"Can I change or cancel my order after placing it?","a":"We process orders quickly to ensure rapid UK delivery. If you need to make changes, please email support@perfumezone.uk within 30 minutes of placing your order with your order number, and our concierge team will do their utmost to accommodate your request."},{"id":"faq-3","q":"What payment options do you accept?","a":"We accept all major credit and debit cards (Visa, Mastercard, American Express), Apple Pay, Google Pay, PayPal, and Klarna (Pay in 3 installments). We also offer Cash on Delivery for select UK mainland addresses."}]},{"id":"faq-cat-2","name":"Shipping & Delivery","items":[{"id":"faq-4","q":"How much does delivery cost, and how fast is it?","a":"We offer FREE UK Delivery on all orders over £50 via Royal Mail Tracked 48 (2–3 business days). For orders under £50, standard shipping is £3.99. We also offer Royal Mail Tracked 24 (Next Business Day) for £5.99."},{"id":"faq-5","q":"Do you deliver internationally or to Europe?","a":"Yes, we ship to Ireland, France, Germany, Spain, Netherlands, Poland, and select other European destinations. International shipping rates and times are calculated automatically at checkout."},{"id":"faq-6","q":"How can I track my package?","a":"Once your order is dispatched from our London facility, you will receive an email and SMS with your Royal Mail tracking reference and a direct tracking link."}]},{"id":"faq-cat-3","name":"Returns & Refunds","items":[{"id":"faq-7","q":"What is your return policy?","a":"We offer a 14-day return policy for unopened, unsealed items in their original factory cellophane condition. Because fragrance is a personal hygiene and cosmetic product, opened or used bottles cannot be returned for hygiene reasons. Please contact support@perfumezone.uk to initiate a return authorization."},{"id":"faq-8","q":"What if my bottle arrives damaged or broken?","a":"While our insulated packaging makes transit damage extremely rare, if your item arrives damaged, please send photos of the packaging and bottle to support@perfumezone.uk within 48 hours of receipt, and we will issue an immediate replacement or full refund."}]},{"id":"faq-cat-4","name":"Fragrance Advice & Care","items":[{"id":"faq-9","q":"How should I store my perfumes to ensure maximum longevity?","a":"Store your fragrance bottles in a cool, dark, and dry environment away from direct sunlight, extreme heat, and bathroom humidity. Keeping them in their original presentation box is ideal for preserving delicate top notes and essential oils."},{"id":"faq-10","q":"What is the difference between Eau De Parfum and Extrait De Parfum?","a":"Extrait De Parfum (Pure Perfume) contains the highest concentration of fragrance oils (typically 20% to 40%), providing richer sillage and up to 12-24 hours of longevity on skin. Eau De Parfum contains between 15% and 20% fragrance oil concentration, ideal for both everyday wear and evening elegance."}]}]}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('wholesale', 'WHOLESALE Settings', '{"eyebrow":"B2B & TRADE PARTNERSHIPS","title":"Wholesale Perfume Distribution","subtitle":"Partner with Perfume Zone UK (perfumezone.uk) for competitive wholesale pricing on authentic Arabian luxury perfumes, exclusive house creations, and fast UK dispatch.","contactEmail":"wholesale@perfumezone.uk","benefits":[{"id":"wb-1","title":"100% Guaranteed Stock Provenance","desc":"Direct allocations from premier houses in Dubai and the Gulf. Full batch authentication provided with every wholesale shipment."},{"id":"wb-2","title":"Fast UK Mainland Dispatch","desc":"Inventory held in our London logistics center. Fast next-day pallet and parcel courier delivery across the UK."},{"id":"wb-3","title":"Tiered Volume Discounts","desc":"Competitive margin structures for boutique perfumeries, concept stores, salons, and established online retailers."}]}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;
INSERT INTO site_content (key, title, data)
VALUES ('footer', 'FOOTER Settings', '{"companyName":"Perfume Zone UK","aboutText":"The UK''s premier destination for luxurious Arabian perfumes, rare Oud, and artisan Extrait De Parfum.","contactWebsite":"https://perfumezone.uk","contactEmail":"support@perfumezone.uk","contactPhone":"+44 (0) 20 7946 0991","copyrightText":"© 2026 Perfume Zone UK. All rights reserved.","newsletterTitle":"Join the Perfume Zone Circle","newsletterSubtitle":"Subscribe to receive private sale updates, new Arabian fragrance arrivals, and 10% off your first order.","socialLinks":[{"platform":"Instagram","url":"https://instagram.com/perfume_zone21"},{"platform":"LinkedIn","url":"https://www.linkedin.com/in/perfume-zone-b0b687443"},{"platform":"TikTok","url":"https://www.tiktok.com/@user8350399294532"},{"platform":"Facebook","url":"https://www.facebook.com/perfumezonesouthampton"}],"companyLinks":[{"label":"About Us","to":"/pages/about-us"},{"label":"Store Locations","to":"/pages/locations"},{"label":"Track Your Order","to":"/account/track-order"},{"label":"Wholesale & B2B","to":"/pages/wholesale"},{"label":"Contact Us","to":"/pages/contact"},{"label":"FAQ","to":"/pages/faqs"}],"legalLinks":[{"label":"Terms & Conditions","to":"/policies/terms-of-service"},{"label":"Privacy Policy","to":"/policies/privacy-policy"},{"label":"Return & Refund Policy","to":"/policies/refund-policy"},{"label":"Shipping & Delivery","to":"/policies/shipping-policy"}]}'::jsonb)
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;

-- -------------------------------------------------------------
-- SEED NAVIGATION ITEMS (NAVBAR DROPDOWNS)
-- -------------------------------------------------------------
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'AFNAN', '/collections/afnan', 1);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'AL HARAMAIN', '/collections/al-haramain', 2);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'ARBIYAT PRESTIGE', '/collections/arbiyat-prestige', 3);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'ARD AL ZAAFARAN', '/collections/ard-al-zaafaran', 4);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'ARMAF', '/collections/armaf', 5);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_1', 'BUJAIRAMI', '/collections/bujairami', 6);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'FRAGRANCE WORLD', '/collections/fragrance-world', 7);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'FRENCH AVENUE', '/collections/french-avenue', 8);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'KHADLAJ', '/collections/khadlaj', 9);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'LATTAFA', '/collections/lattafa', 10);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'MAISON ASRAR', '/collections/maison-asrar', 11);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_2', 'OUD ELIXIR', '/collections/oud-elixir', 12);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'PARIS CORNER', '/collections/paris-corner', 13);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'RASASI', '/collections/rasasi', 14);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'RAYHAAN', '/collections/rayhaan', 15);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'SWISS ARABIAN', '/collections/swiss-arabian', 16);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'ZIMAYA', '/collections/zimaya', 17);
INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES ('brands_col_3', 'VIEW ALL BRANDS →', '/collections/all', 18);

-- -------------------------------------------------------------
-- SEED PROMOTIONAL CATEGORY DISCOUNTS
-- -------------------------------------------------------------
INSERT INTO category_discounts (id, title, categories, type, value, active)
VALUES ('disc_1', 'Flash Sale: 20% Off For Him', ARRAY['for-him']::text[], 'percent', 20, TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, categories = EXCLUDED.categories, value = EXCLUDED.value;
INSERT INTO category_discounts (id, title, categories, type, value, active)
VALUES ('disc_2', 'Spring Special: 20% Off For Her', ARRAY['for-her']::text[], 'percent', 20, TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, categories = EXCLUDED.categories, value = EXCLUDED.value;
INSERT INTO category_discounts (id, title, categories, type, value, active)
VALUES ('disc_3', 'VIP Offer: £10 Flat Off Best Sellers', ARRAY['best-sellers']::text[], 'flat', 10, TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, categories = EXCLUDED.categories, value = EXCLUDED.value;
INSERT INTO category_discounts (id, title, categories, type, value, active)
VALUES ('disc_4', 'Brand Event: 25% Off Lattafa', ARRAY['lattafa']::text[], 'percent', 25, TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, categories = EXCLUDED.categories, value = EXCLUDED.value;

-- -------------------------------------------------------------
-- SEED SUBSCRIBERS
-- -------------------------------------------------------------
INSERT INTO subscribers (email, source, status)
VALUES ('demo@perfumezone.uk', 'checkout', 'subscribed')
ON CONFLICT (email) DO NOTHING;
INSERT INTO subscribers (email, source, status)
VALUES ('newsletter@perfumezone.uk', 'footer', 'subscribed')
ON CONFLICT (email) DO NOTHING;
INSERT INTO subscribers (email, source, status)
VALUES ('usmanghani0057457@gmail.com', 'checkout', 'subscribed')
ON CONFLICT (email) DO NOTHING;
INSERT INTO subscribers (email, source, status)
VALUES ('usmansheikh.netflix@gmail.com', 'checkout', 'subscribed')
ON CONFLICT (email) DO NOTHING;

-- -------------------------------------------------------------
-- SEED CONTACT INQUIRIES
-- -------------------------------------------------------------
INSERT INTO contacts (id, name, email, phone, subject, message, status)
VALUES (
  'CNT-1795611407125',
  'Usman',
  'usmanghani00@gmail.com',
  '+923420057457',
  'Customer Service',
  'Test',
  'new'
)
ON CONFLICT (id) DO NOTHING;
INSERT INTO contacts (id, name, email, phone, subject, message, status)
VALUES (
  'CNT-1795611389647',
  'Usman',
  'usmanghani00@gmail.com',
  '+923420057457',
  'Order Tracking',
  'Test',
  'new'
)
ON CONFLICT (id) DO NOTHING;
INSERT INTO contacts (id, name, email, phone, subject, message, status)
VALUES (
  'CNT-1795611291807',
  'Usman',
  'usmanghani00@gmail.com',
  '+923420057457',
  'Order Tracking',
  'Test',
  'new'
)
ON CONFLICT (id) DO NOTHING;
INSERT INTO contacts (id, name, email, phone, subject, message, status)
VALUES (
  'CNT-1795611169224',
  'Usman',
  'usmanghani00@gmail.com',
  '+923420057457',
  'Order Tracking',
  'Test',
  'new'
)
ON CONFLICT (id) DO NOTHING;

-- =====================================================================
-- STEP 5: VERIFICATION QUERIES (RUN TO CONFIRM COUNTS)
-- =====================================================================
SELECT 'collections' AS table_name, COUNT(*)::int AS total_rows FROM collections
UNION ALL
SELECT 'products', COUNT(*)::int FROM products
UNION ALL
SELECT 'product_collections', COUNT(*)::int FROM product_collections
UNION ALL
SELECT 'users', COUNT(*)::int FROM users
UNION ALL
SELECT 'orders', COUNT(*)::int FROM orders
UNION ALL
SELECT 'order_items', COUNT(*)::int FROM order_items
UNION ALL
SELECT 'blogs', COUNT(*)::int FROM blogs
UNION ALL
SELECT 'cms_pages', COUNT(*)::int FROM cms_pages
UNION ALL
SELECT 'site_content', COUNT(*)::int FROM site_content
UNION ALL
SELECT 'navigation_items', COUNT(*)::int FROM navigation_items
UNION ALL
SELECT 'category_discounts', COUNT(*)::int FROM category_discounts
UNION ALL
SELECT 'subscribers', COUNT(*)::int FROM subscribers
UNION ALL
SELECT 'contacts', COUNT(*)::int FROM contacts
UNION ALL
SELECT 'wholesale_applications', COUNT(*)::int FROM wholesale_applications;
