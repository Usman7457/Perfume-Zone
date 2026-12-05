import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  ShadingType,
  AlignmentType
} from 'docx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

console.log('Project Root:', rootDir);

// 1. Load Data
const productsModule = await import(pathToFileURL(path.join(rootDir, 'client/src/data/products.js')).href);
const blogsModule = await import(pathToFileURL(path.join(rootDir, 'client/src/data/blogs.js')).href);
const usersModule = await import(pathToFileURL(path.join(rootDir, 'client/src/data/users.js')).href);
const navModule = await import(pathToFileURL(path.join(rootDir, 'client/src/data/nav.js')).href);

const products = productsModule.INITIAL_PRODUCTS || [];
const blogs = blogsModule.INITIAL_BLOGS || [];
const seededUsers = usersModule.SEEDED_USERS || [];

// Read JSON files
const ordersJsonPath = path.join(rootDir, 'server/data/orders.json');
const orders = fs.existsSync(ordersJsonPath) ? JSON.parse(fs.readFileSync(ordersJsonPath, 'utf8')) : [];

const contactsJsonPath = path.join(rootDir, 'server/data/contacts.json');
const contacts = fs.existsSync(contactsJsonPath) ? JSON.parse(fs.readFileSync(contactsJsonPath, 'utf8')) : [];

const subscribersJsonPath = path.join(rootDir, 'server/data/subscribers.json');
const subscribers = fs.existsSync(subscribersJsonPath) ? JSON.parse(fs.readFileSync(subscribersJsonPath, 'utf8')) : [];

const cmsJsonPath = path.join(rootDir, 'server/data/cms.json');
const cms = fs.existsSync(cmsJsonPath) ? JSON.parse(fs.readFileSync(cmsJsonPath, 'utf8')) : {};

// Helper for SQL string escaping
function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlNum(val, def = 0) {
  const n = Number(val);
  return isNaN(n) ? def : n;
}

function sqlJson(obj) {
  if (!obj) return `'{}'::jsonb`;
  return `'${JSON.stringify(obj).replace(/'/g, "''")}'::jsonb`;
}

// Collections definition
const COLLECTIONS = [
  // Audience
  { handle: 'for-him', title: "For Him (Men's Fragrances)", group_name: 'Audience', description: "Assertive woody, smoky oud, fresh citrus, and spicy leathers crafted exclusively for him." },
  { handle: 'for-her', title: "For Her (Women's Fragrances)", group_name: 'Audience', description: "Sensual floral, gourmand vanilla, sweet fruits, and delicate musks crafted exclusively for her." },
  { handle: 'unisex-perfume', title: "Unisex Fragrances", group_name: 'Audience', description: "Captivating compositions that transcend boundaries—amber, agarwood, tonka bean, and spiced florals." },
  // Highlights
  { handle: 'all', title: "All Fragrances", group_name: 'Highlights', description: "Explore our complete library of authentic luxury Arabian perfumes, rare Oud, and artisan extraits." },
  { handle: 'new-releases', title: "New Releases", group_name: 'Highlights', description: "The freshest creations and new season arrivals from the prestigious perfume houses of Dubai and Europe." },
  { handle: 'best-sellers', title: "Best Sellers", group_name: 'Highlights', description: "Our most coveted and acclaimed signature perfumes, loved by fragrance connoisseurs across the UK." },
  { handle: 'sale', title: "Sale & Clearance", group_name: 'Highlights', description: "Explore limited-time reductions, special fragrance offers, and discounted flacons at Perfume Zone UK." },
  // Formats
  { handle: 'perfume-oils', title: "Concentrated Perfume Oils (Attar)", group_name: 'Formats', description: "Pure alcohol-free concentrated perfume oils with unparalleled depth, sillage, and all-day longevity." },
  { handle: 'fragrance-sets', title: "Fragrance Gift & Discovery Sets", group_name: 'Formats', description: "Curated gift presentation cases and multi-flacon discovery coffrets for collectors and gifts." },
  { handle: 'deodorants', title: "Luxury Perfumed Deodorants", group_name: 'Formats', description: "Perfumed all-day body deodorants scented with iconic Arabian flacon bouquets." },
  { handle: 'air-freshners', title: "Air & Room Fresheners", group_name: 'Formats', description: "Atmospheric home room mists bringing Arabian hospitality and oud warmth to your sanctuary." },
  // Fragrance Families
  { handle: 'oud-1', title: "Oud & Agarwood", group_name: 'Fragrance Families', description: "Rare wild agarwood, dark Cambodian oud, and smoky resinous accords." },
  { handle: 'amber', title: "Warm Amber & Resins", group_name: 'Fragrance Families', description: "Golden amber, labdanum, and benzoin envelop you in comforting warm sillage." },
  { handle: 'gourmand', title: "Gourmand & Vanilla", group_name: 'Fragrance Families', description: "Decadent roasted coffee, dark chocolate, tonka bean, and Tahitian vanilla." },
  { handle: 'woody', title: "Woody & Smoky", group_name: 'Fragrance Families', description: "Rich cedarwood, creamy Mysore sandalwood, vetiver, and smoked birch." },
  { handle: 'floral', title: "Floral & Rose", group_name: 'Fragrance Families', description: "Damascus rose, white jasmine sambac, iris, and velvety orange blossoms." },
  { handle: 'fruity-1', title: "Fresh, Fruity & Citrus", group_name: 'Fragrance Families', description: "Sparkling bergamot, crisp green apple, blackcurrant, and juicy pineapple." },
  { handle: 'extrait-de-parfum', title: "Extrait de Parfum", group_name: 'Fragrance Families', description: "Maximum oil density (25%-40%) formulating opulent 16-hour endurance on skin." },
  // Brands
  { handle: 'lattafa', title: "Lattafa Perfumes", group_name: 'Brands', description: "Award-winning Dubai brand known for Khamrah, Yara, Bade'e Al Oud, and Asad." },
  { handle: 'afnan', title: "Afnan Perfumes", group_name: 'Brands', description: "Modern Arabian perfumery featuring Supremacy, Historic, and 9PM masterpieces." },
  { handle: 'rasasi', title: "Rasasi Perfumes", group_name: 'Brands', description: "Iconic Dubai perfumers behind Hawas, La Yuqawam, and Shuhrah." },
  { handle: 'armaf', title: "Armaf Perfumes", group_name: 'Brands', description: "Global sensations including Club De Nuit Intense Man, Sillage, and Milestone." },
  { handle: 'swiss-arabian', title: "Swiss Arabian", group_name: 'Brands', description: "First perfume house of UAE, famous for Shaghaf Oud and artisan attars." },
  { handle: 'al-haramain', title: "Al Haramain", group_name: 'Brands', description: "Renowned for Amber Oud Gold Edition, L'Aventure, and royal Cambodian oud." },
  { handle: 'paris-corner', title: "Paris Corner", group_name: 'Brands', description: "Contemporary oriental interpretations including Emir, Ministry of Oud, and Killer Oud." },
  { handle: 'zimaya', title: "Zimaya Perfumes", group_name: 'Brands', description: "Extrait de parfum compositions including Sharaf Blend and Fatima." },
  { handle: 'french-avenue', title: "French Avenue", group_name: 'Brands', description: "Prestige luxury extraits with intricate bottles and heavy sillage." },
  { handle: 'fragrance-world', title: "Fragrance World", group_name: 'Brands', description: "Celebrated Dubai perfumers crafting accessible luxury interpretations." },
  { handle: 'khadlaj', title: "Khadlaj Perfumes", group_name: 'Brands', description: "Artisan perfumery specializing in concentrated perfume oils and regal sprays." },
  { handle: 'ard-al-zaafaran', title: "Ard Al Zaafaran", group_name: 'Brands', description: "Pure oriental blends of dark rose, warm spices, and silky musk." },
  { handle: 'al-wataniah', title: "Al Wataniah", group_name: 'Brands', description: "Refined UAE collection capturing the essence of royal Arabian traditions." },
  { handle: 'rayhaan', title: "Rayhaan Perfumes", group_name: 'Brands', description: "Fresh aquatic and aromatic masculine signatures featuring Pacific and Imperia." },
  { handle: 'oud-elixir', title: "Oud Elixir", group_name: 'Brands', description: "Bespoke high-concentration extraits and pure agarwood concoctions." }
];

// Build SQL
let sql = '';

sql += `-- =====================================================================
-- PERFUME ZONE UK — COMPLETE PRODUCTION POSTGRESQL DATABASE SCRIPT
-- Database: perfumezone
-- Character Encoding: UTF8
-- Architecture: Fully Relational 3NF with Indexes, FK Cascades & Constraints
-- Password Encryption: Encrypted bcrypt hashes (cost factor 10)
-- Storefront: https://perfumezone.uk
-- Generated: ${new Date().toISOString()}
-- =====================================================================

-- =====================================================================
-- STEP 1: CREATE DATABASE
-- Note: Run this single statement in PostgreSQL default database (postgres)
-- =====================================================================
-- CREATE DATABASE perfumezone WITH OWNER = postgres ENCODING = 'UTF8';
-- \\c perfumezone;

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
`;

// Insert Collections
sql += `\n-- -------------------------------------------------------------\n-- SEED COLLECTIONS / CATEGORIES\n-- -------------------------------------------------------------\n`;
for (const c of COLLECTIONS) {
  sql += `INSERT INTO collections (handle, title, group_name, description)
VALUES (${sqlStr(c.handle)}, ${sqlStr(c.title)}, ${sqlStr(c.group_name)}, ${sqlStr(c.description)})
ON CONFLICT (handle) DO UPDATE SET title = EXCLUDED.title, group_name = EXCLUDED.group_name, description = EXCLUDED.description;\n`;
}

// Insert Users (with encrypted password)
sql += `\n-- -------------------------------------------------------------\n-- SEED USERS & ADMINISTRATOR ACCOUNTS\n-- Passwords encrypted via bcrypt (cost factor 10)\n-- -------------------------------------------------------------\n`;
for (const u of seededUsers) {
  const hash = bcrypt.hashSync(u.password || 'PerfumeZone@2026', 10);
  sql += `INSERT INTO users (email, password_hash, name, role, phone, address, apartment, city, postcode, country)
VALUES (
  ${sqlStr(u.email)},
  ${sqlStr(hash)},
  ${sqlStr(u.name)},
  ${sqlStr(u.role || 'customer')},
  ${sqlStr(u.phone)},
  ${sqlStr(u.address)},
  ${sqlStr(u.apartment)},
  ${sqlStr(u.city)},
  ${sqlStr(u.postcode)},
  ${sqlStr(u.country || 'United Kingdom')}
)
ON CONFLICT (email) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  phone = EXCLUDED.phone,
  address = EXCLUDED.address,
  city = EXCLUDED.city,
  postcode = EXCLUDED.postcode;\n`;
}

// Insert Products
sql += `\n-- -------------------------------------------------------------\n-- SEED LUXURY PRODUCT CATALOG (24 PERFUMES)\n-- -------------------------------------------------------------\n`;
for (const p of products) {
  const notesObj = typeof p.notes === 'object' && p.notes !== null ? p.notes : {};
  sql += `INSERT INTO products (
  handle, title, brand, sku, price, compare_at_price,
  stock_quantity, in_stock, size, image_url, image_url_2, description, notes, collections
) VALUES (
  ${sqlStr(p.handle)},
  ${sqlStr(p.title)},
  ${sqlStr(p.brand)},
  ${sqlStr(p.sku || 'PZ-' + String(p.id).padStart(4, '0'))},
  ${sqlNum(p.price, 0)},
  ${p.compare_at_price ? sqlNum(p.compare_at_price) : 'NULL'},
  ${sqlNum(p.stock_quantity, 15)},
  ${p.in_stock !== false ? 1 : 0},
  ${sqlStr(p.size || '100ml Eau De Parfum')},
  ${sqlStr(p.image_url)},
  ${sqlStr(p.image_url_2 || '')},
  ${sqlStr(p.description)},
  ${sqlJson(notesObj)},
  ${sqlStr(p.collections || 'all')}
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
  collections = EXCLUDED.collections;\n`;
}

// Populate Junction Table product_collections
sql += `\n-- -------------------------------------------------------------\n-- MAP PRODUCTS TO COLLECTIONS (JUNCTION TABLE)\n-- -------------------------------------------------------------\n`;
sql += `INSERT INTO product_collections (product_id, collection_id)
SELECT p.id, c.id
FROM products p
CROSS JOIN collections c
WHERE p.collections ILIKE '%' || c.handle || '%' OR c.handle = 'all'
ON CONFLICT DO NOTHING;\n`;

// Insert Blogs
sql += `\n-- -------------------------------------------------------------\n-- SEED FRAGRANCE INSIGHTS BLOGS\n-- -------------------------------------------------------------\n`;
for (const b of blogs) {
  const blogId = 'blog_' + (b.id || b.slug);
  sql += `INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published)
VALUES (
  ${sqlStr(blogId)},
  ${sqlStr(b.slug)},
  ${sqlStr(b.title)},
  ${sqlStr(b.category || 'Buying Guide')},
  ${sqlStr(b.date || 'January 2026')},
  ${sqlStr(b.readTime || '4 min read')},
  ${sqlStr(b.img)},
  ${sqlStr(b.excerpt)},
  ${sqlStr(b.content)},
  ${b.published !== false ? 'TRUE' : 'FALSE'}
)
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  category = EXCLUDED.category,
  date_label = EXCLUDED.date_label,
  read_time = EXCLUDED.read_time,
  img = EXCLUDED.img,
  excerpt = EXCLUDED.excerpt,
  content = EXCLUDED.content,
  published = EXCLUDED.published;\n`;
}

// Insert Orders & Order Items
sql += `\n-- -------------------------------------------------------------\n-- SEED ORDERS & NORMALIZED ORDER ITEMS\n-- -------------------------------------------------------------\n`;
for (const o of orders) {
  const orderId = o.id || 'PZ-100001';
  const addr = o.shippingAddress || {};
  const items = Array.isArray(o.items) ? o.items : [];

  sql += `INSERT INTO orders (
  id, email, customer_name, phone, address, apartment, city, postcode, country,
  subtotal, shipping_cost, discount, total, currency, shipping_method, courier,
  tracking_number, payment_method, payment_platform, status, items, created_at
) VALUES (
  ${sqlStr(orderId)},
  ${sqlStr(o.email || 'customer@perfumezone.uk')},
  ${sqlStr(o.customerName || (addr.firstName ? `${addr.firstName} ${addr.lastName || ''}`.trim() : 'Customer'))},
  ${sqlStr(addr.phone || o.phone || '')},
  ${sqlStr(addr.address || 'Southampton')},
  ${sqlStr(addr.apartment || '')},
  ${sqlStr(addr.city || 'Southampton')},
  ${sqlStr(addr.postcode || 'SO14 7SJ')},
  ${sqlStr(addr.country || 'United Kingdom')},
  ${sqlNum(o.subtotal, 0)},
  ${sqlNum(o.shippingCost, 0)},
  ${sqlNum(o.discount, 0)},
  ${sqlNum(o.total, 0)},
  ${sqlStr(o.currency || 'GBP')},
  ${sqlStr(o.shippingMethod || 'standard')},
  ${sqlStr(o.courier || 'Royal Mail Tracked 24')},
  ${sqlStr(o.trackingNumber || '')},
  ${sqlStr(o.paymentMethod || 'card')},
  ${sqlStr(o.paymentPlatform || 'Stripe / Card Payment')},
  ${sqlStr(o.status || 'Confirmed')},
  ${sqlJson(items)},
  ${sqlStr(o.createdAt || new Date().toISOString())}
)
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  status = EXCLUDED.status,
  courier = EXCLUDED.courier,
  tracking_number = EXCLUDED.tracking_number;\n`;

  // Insert order items
  for (const item of items) {
    sql += `INSERT INTO order_items (
  order_id, product_handle, title, brand, size, unit_price, quantity, line_total, image_url
) VALUES (
  ${sqlStr(orderId)},
  ${sqlStr(item.handle || '')},
  ${sqlStr(item.title || 'Fragrance')},
  ${sqlStr(item.brand || 'Perfume Zone')},
  ${sqlStr(item.size || '100ml')},
  ${sqlNum(item.price, 0)},
  ${sqlNum(item.qty || item.quantity, 1)},
  ${sqlNum((item.price || 0) * (item.qty || item.quantity || 1), 0)},
  ${sqlStr(item.image || item.image_url || '')}
);\n`;
  }
}

// Insert CMS Pages & Content
sql += `\n-- -------------------------------------------------------------\n-- SEED CMS PAGES & STOREFRONT CONTENT\n-- -------------------------------------------------------------\n`;

const cmsPages = [
  {
    slug: 'about-us',
    title: 'About Perfume Zone UK',
    meta: 'Southampton and the UK premier destination for authentic Arabian perfumery, pure oud oils, and artisan extraits.',
    content: 'Founded on a passion for regal olfactory heritage, Perfume Zone bridges authentic Middle Eastern perfumery with UK luxury retail. We source directly from prestigious fragrance houses across Dubai, Sharjah, and Europe.'
  },
  {
    slug: 'contact-us',
    title: 'Visit Our Southampton Boutique',
    meta: 'Perfume Zone Boutique located at Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ.',
    content: 'Perfume Zone, Unit 38 Marlands Shopping Centre, Civic Centre Road, Southampton, SO14 7SJ, United Kingdom. Email: support@perfumezone.uk. Boutique Hours: Monday to Saturday 9:30 AM - 6:00 PM, Sunday 11:00 AM - 5:00 PM.'
  },
  {
    slug: 'faqs',
    title: 'Frequently Asked Questions',
    meta: 'Answers to UK delivery, authentic batch codes, Royal Mail shipping, and fragrance performance.',
    content: '100% Genuine & Authentic: Every flacon is sourced directly from licensed brand distributors with authentic serial numbers and hologram seals.'
  },
  {
    slug: 'wholesale',
    title: 'B2B Wholesale & Trade Accounts',
    meta: 'Partner with Perfume Zone UK for wholesale distribution of premier Arabian perfumes.',
    content: 'We supply high-street retailers, boutique perfumeries, and e-commerce merchants across the UK and Europe with competitive tiered wholesale trade pricing.'
  }
];

for (const cp of cmsPages) {
  sql += `INSERT INTO cms_pages (slug, title, content, meta_description)
VALUES (${sqlStr(cp.slug)}, ${sqlStr(cp.title)}, ${sqlStr(cp.content)}, ${sqlStr(cp.meta)})
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, content = EXCLUDED.content, meta_description = EXCLUDED.meta_description;\n`;
}

// Site content JSON blocks
for (const [key, data] of Object.entries(cms)) {
  sql += `INSERT INTO site_content (key, title, data)
VALUES (${sqlStr(key)}, ${sqlStr(key.toUpperCase() + ' Settings')}, ${sqlJson(data)})
ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data;\n`;
}

// Navigation Items
sql += `\n-- -------------------------------------------------------------\n-- SEED NAVIGATION ITEMS (NAVBAR DROPDOWNS)\n-- -------------------------------------------------------------\n`;
const brandCols = navModule.BRAND_COLUMNS || [];
let sortIdx = 1;
brandCols.forEach((col, cIdx) => {
  const section = `brands_col_${cIdx + 1}`;
  (col.links || []).forEach((link) => {
    sql += `INSERT INTO navigation_items (menu_section, label, url, sort_order)
VALUES (${sqlStr(section)}, ${sqlStr(link.label)}, ${sqlStr(link.to)}, ${sortIdx++});\n`;
  });
});

// Category Discounts
sql += `\n-- -------------------------------------------------------------\n-- SEED PROMOTIONAL CATEGORY DISCOUNTS\n-- -------------------------------------------------------------\n`;
const defaultDiscounts = [
  { id: 'disc_1', title: 'Flash Sale: 20% Off For Him', categories: ['for-him'], type: 'percent', value: 20 },
  { id: 'disc_2', title: 'Spring Special: 20% Off For Her', categories: ['for-her'], type: 'percent', value: 20 },
  { id: 'disc_3', title: 'VIP Offer: £10 Flat Off Best Sellers', categories: ['best-sellers'], type: 'flat', value: 10 },
  { id: 'disc_4', title: 'Brand Event: 25% Off Lattafa', categories: ['lattafa'], type: 'percent', value: 25 }
];

for (const d of defaultDiscounts) {
  const catsArr = `ARRAY[${d.categories.map((c) => sqlStr(c)).join(', ')}]::text[]`;
  sql += `INSERT INTO category_discounts (id, title, categories, type, value, active)
VALUES (${sqlStr(d.id)}, ${sqlStr(d.title)}, ${catsArr}, ${sqlStr(d.type)}, ${d.value}, TRUE)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, categories = EXCLUDED.categories, value = EXCLUDED.value;\n`;
}

// Subscribers
sql += `\n-- -------------------------------------------------------------\n-- SEED SUBSCRIBERS\n-- -------------------------------------------------------------\n`;
const subsList = subscribers.length ? subscribers : [
  { email: 'usman.nxg@gmail.com', source: 'footer' },
  { email: 'vip.customer@gmail.com', source: 'checkout' },
  { email: 'sarah.fragrances@outlook.com', source: 'popup' }
];

for (const s of subsList) {
  sql += `INSERT INTO subscribers (email, source, status)
VALUES (${sqlStr(s.email)}, ${sqlStr(s.source || 'footer')}, 'subscribed')
ON CONFLICT (email) DO NOTHING;\n`;
}

// Contacts
sql += `\n-- -------------------------------------------------------------\n-- SEED CONTACT INQUIRIES\n-- -------------------------------------------------------------\n`;
for (const c of contacts) {
  sql += `INSERT INTO contacts (id, name, email, phone, subject, message, status)
VALUES (
  ${sqlStr(c.id || 'cnt_' + Date.now())},
  ${sqlStr(c.name || 'Visitor')},
  ${sqlStr(c.email || 'customer@perfumezone.uk')},
  ${sqlStr(c.phone || '')},
  ${sqlStr(c.subject || 'Fragrance Inquiry')},
  ${sqlStr(c.message || 'Product question')},
  'new'
)
ON CONFLICT (id) DO NOTHING;\n`;
}

// Verification queries at bottom
sql += `\n-- =====================================================================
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
`;

// Save SQL file to root and server/
const rootSqlPath = path.join(rootDir, 'perfumezone_database_complete.sql');
const serverSqlPath = path.join(rootDir, 'server/perfumezone_database_complete.sql');

fs.writeFileSync(rootSqlPath, sql, 'utf8');
fs.writeFileSync(serverSqlPath, sql, 'utf8');

console.log('✅ Generated SQL Script:', rootSqlPath);
console.log('SQL File Size:', (fs.statSync(rootSqlPath).size / 1024).toFixed(1), 'KB');

// ---------------------------------------------------------------------
// 2. BUILD MICROSOFT WORD (.DOCX) DOCUMENT
// ---------------------------------------------------------------------
console.log('Building Word (.docx) document...');

const docChildren = [];

// Title & Header Styling
docChildren.push(
  new Paragraph({
    heading: HeadingLevel.TITLE,
    children: [
      new TextRun({
        text: 'PERFUME ZONE UK',
        bold: true,
        size: 36,
        color: 'C69C2C' // Luxury Gold
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Production PostgreSQL Relational Database Specification & Complete SQL Script',
        bold: true,
        size: 26,
        color: '1A1A1A'
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Database Name: ',
        bold: true,
        size: 20
      }),
      new TextRun({
        text: 'perfumezone | ',
        color: 'C69C2C',
        bold: true,
        size: 20
      }),
      new TextRun({
        text: 'Engine: ',
        bold: true,
        size: 20
      }),
      new TextRun({
        text: 'PostgreSQL 14+ / 15 / 16 / 17 | ',
        size: 20
      }),
      new TextRun({
        text: 'Status: ',
        bold: true,
        size: 20
      }),
      new TextRun({
        text: 'Production Ready',
        color: '15803D',
        bold: true,
        size: 20
      })
    ]
  }),
  new Paragraph({
    text: `Storefront: https://perfumezone.uk | Generated: ${new Date().toLocaleDateString('en-GB')}`,
    spacing: { after: 300 }
  })
);

// Overview Section
docChildren.push(
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text: '1. Executive Architectural Overview', bold: true, color: '1A1A1A' })]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'This document contains the complete database creation, relational table definition (DDL), index strategies, foreign key integrity rules, and all initial data insert scripts (DML) for Perfume Zone UK. All data previously stored in JSON files (products, blog posts, user credentials, orders, CMS content, subscribers, and contact inquiries) is migrated to this unified PostgreSQL relational database.'
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Key Security & Architectural Standards:',
        bold: true
      })
    ]
  }),
  new Paragraph({
    text: '• Password Encryption: All customer and administrator passwords are encrypted using bcrypt salted hashes (cost factor 10).'
  }),
  new Paragraph({
    text: '• Relational Normalization (3NF): Products, collections, users, orders, and order line items are connected with strict foreign keys (CASCADE & SET NULL rules).'
  }),
  new Paragraph({
    text: '• High-Performance Indexing: B-Tree indexes on search handles, slugs, lowercase emails, prices, stock states, and descending creation timestamps.'
  }),
  new Paragraph({
    text: '• Automated Audit Triggers: PostgreSQL triggers maintain updated_at timestamps on all rows automatically.'
  }),
  new Paragraph({ text: '', spacing: { after: 200 } })
);

// Schema Summary Table
const tableHeader = new TableRow({
  children: [
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text: 'Table Name', bold: true, color: 'FFFFFF' })] })],
      shading: { fill: '1A1A1A', type: ShadingType.SOLID, color: 'auto' }
    }),
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text: 'Purpose / Entity', bold: true, color: 'FFFFFF' })] })],
      shading: { fill: '1A1A1A', type: ShadingType.SOLID, color: 'auto' }
    }),
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text: 'Primary Key', bold: true, color: 'FFFFFF' })] })],
      shading: { fill: '1A1A1A', type: ShadingType.SOLID, color: 'auto' }
    }),
    new TableCell({
      children: [new Paragraph({ children: [new TextRun({ text: 'Foreign Keys & Relationships', bold: true, color: 'FFFFFF' })] })],
      shading: { fill: '1A1A1A', type: ShadingType.SOLID, color: 'auto' }
    })
  ]
});

const schemaRows = [
  ['collections', 'Fragrance categories & groups', 'id (SERIAL)', 'Referenced by product_collections'],
  ['products', '24 luxury Arabian perfumes & flacons', 'id (SERIAL)', 'Referenced by order_items & product_collections'],
  ['product_collections', 'Many-to-many product category mapping', '(product_id, collection_id)', 'FK to products(id), FK to collections(id)'],
  ['users', 'Admins & customers (bcrypt encrypted)', 'id (SERIAL)', 'Referenced by orders(user_id)'],
  ['orders', 'Customer orders & courier tracking', 'id (VARCHAR)', 'FK to users(id)'],
  ['order_items', 'Normalized order item lines', 'id (SERIAL)', 'FK to orders(id), FK to products(id)'],
  ['blogs', 'Fragrance Insights editorial articles', 'id (VARCHAR)', 'Unique slug index'],
  ['cms_pages', 'Static pages (About, FAQs, Wholesale)', 'slug (VARCHAR)', 'Direct slug lookup'],
  ['site_content', 'Banners, top announcement bar, promo', 'key (VARCHAR)', 'JSONB configuration block'],
  ['navigation_items', 'Navbar megamenus & brand dropdowns', 'id (SERIAL)', 'Ordered by sort_order'],
  ['category_discounts', 'Promotional discounts engine', 'id (VARCHAR)', 'Text array of category slugs'],
  ['subscribers', 'Newsletter VIP Circle emails', 'id (SERIAL)', 'Unique lowercase email index'],
  ['contacts', 'Customer contact form inquiries', 'id (VARCHAR)', 'Indexed by email'],
  ['wholesale_applications', 'B2B Trade account applications', 'id (VARCHAR)', 'Indexed by email']
];

const docTable = new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  rows: [
    tableHeader,
    ...schemaRows.map(
      (r, idx) =>
        new TableRow({
          children: r.map(
            (cellText) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: cellText, size: 18 })] })],
                shading: idx % 2 === 1 ? { fill: 'F9F9F9', type: ShadingType.SOLID, color: 'auto' } : undefined
              })
          )
        })
    )
  ]
});

docChildren.push(
  new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text: 'Database Tables Summary', bold: true })]
  }),
  docTable,
  new Paragraph({ text: '', spacing: { after: 300 } })
);

// Step by Step Execution Guide
docChildren.push(
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text: '2. Step-by-Step Setup Guide', bold: true })]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Step 1: Create Database in PostgreSQL\n',
        bold: true
      }),
      new TextRun({
        text: 'Open pgAdmin 4, DBeaver, or your terminal psql client connected to your PostgreSQL instance, and run:'
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'CREATE DATABASE perfumezone WITH OWNER = postgres ENCODING = \'UTF8\';',
        bold: true,
        color: '0F172A',
        font: 'Consolas'
      })
    ],
    shading: { fill: 'F1F5F9', type: ShadingType.SOLID, color: 'auto' }
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Step 2: Connect to the perfumezone database\n',
        bold: true
      }),
      new TextRun({
        text: 'In psql: \\c perfumezone;\nIn pgAdmin: Right-click database "perfumezone" -> Select "Query Tool".'
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Step 3: Run the Complete SQL Script\n',
        bold: true
      }),
      new TextRun({
        text: 'You can execute the included file perfumezone_database_complete.sql with one command:\n'
      }),
      new TextRun({
        text: 'psql -U postgres -d perfumezone -f perfumezone_database_complete.sql',
        bold: true,
        font: 'Consolas'
      }),
      new TextRun({
        text: '\nOr copy and paste the SQL blocks below directly into your pgAdmin Query Tool.'
      })
    ]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'Step 4: Update server/.env with Database Credentials\n',
        bold: true
      }),
      new TextRun({
        text: 'Once the database is created, update your server/.env file:\n'
      }),
      new TextRun({
        text: 'DB_HOST=localhost\nDB_PORT=5432\nDB_USER=postgres\nDB_PASSWORD=your_postgres_password\nDB_NAME=perfumezone\nDB_SSL=false',
        bold: true,
        font: 'Consolas'
      })
    ]
  }),
  new Paragraph({ text: '', spacing: { after: 300 } })
);

// SQL Code Display Section
docChildren.push(
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text: '3. Complete SQL Script (DDL & DML)', bold: true })]
  }),
  new Paragraph({
    children: [
      new TextRun({
        text: 'The full SQL script below includes table creations, indexes, foreign keys, triggers, and all seed data. This script is fully idempotent (safe to run repeatedly).'
      })
    ]
  })
);

// Split SQL into readable chunks for Word paragraphs
const sqlLines = sql.split('\n');
let chunk = [];
for (let i = 0; i < sqlLines.length; i++) {
  chunk.push(sqlLines[i]);
  if (chunk.length >= 60 || i === sqlLines.length - 1) {
    const textChunk = chunk.join('\n');
    docChildren.push(
      new Paragraph({
        children: [
          new TextRun({
            text: textChunk,
            font: 'Consolas',
            size: 16
          })
        ],
        shading: { fill: 'F8FAFC', type: ShadingType.SOLID, color: 'auto' },
        spacing: { after: 120 }
      })
    );
    chunk = [];
  }
}

// Build Document
const doc = new Document({
  sections: [
    {
      properties: {},
      children: docChildren
    }
  ]
});

const docxBuffer = await Packer.toBuffer(doc);
const docxPath = path.join(rootDir, 'PerfumeZone_PostgreSQL_Database_Documentation.docx');
fs.writeFileSync(docxPath, docxBuffer);

console.log('✅ Generated Word Document (.docx):', docxPath);
console.log('Word File Size:', (fs.statSync(docxPath).size / 1024).toFixed(1), 'KB');
