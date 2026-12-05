import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import pg from 'pg';
import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';
import {
  sendOrderConfirmationEmail,
  sendContactInquiryEmail,
  sendNewsletterSubscriptionEmail,
  sendWholesaleInquiryEmail
} from './email.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const { Pool: PgPool } = pg;

const useSsl = process.env.DB_SSL === 'true';
const dbHost = process.env.DB_HOST || 'localhost';
const dbPort = Number(process.env.DB_PORT || 5432);
const dbUser = process.env.DB_USER || 'postgres';
const dbPassword = process.env.DB_PASSWORD ?? 'postgres';
const dbName = process.env.DB_NAME || 'perfumezone';
const isNeon = Boolean(
  dbHost.includes('neon.tech') ||
  (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('neon.tech'))
);

const DB_CONFIG = process.env.DATABASE_URL
  ? {
    connectionString: process.env.DATABASE_URL,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  }
  : {
    host: dbHost,
    port: dbPort,
    user: dbUser,
    password: dbPassword,
    database: dbName,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  };

function createNeonHttpPool(neonUrl) {
  const sql = neon(neonUrl, { fullResults: true });
  const runQuery = async (text, params = []) => {
    const trimmed = String(text || '').trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'BEGIN' || upper === 'COMMIT' || upper === 'ROLLBACK') {
      return { rows: [], rowCount: 0 };
    }
    if (Array.isArray(params) && params.length > 0) {
      return await sql.query(trimmed, params);
    }
    return await sql.query(trimmed);
  };
  return {
    on: () => {},
    query: runQuery,
    connect: async () => ({
      query: runQuery,
      release: () => {}
    })
  };
}

let pool;
if (isNeon) {
  const neonUrl =
    process.env.DATABASE_URL ||
    `postgresql://${encodeURIComponent(dbUser)}:${encodeURIComponent(dbPassword)}@${dbHost}/${dbName}?sslmode=require`;
  pool = createNeonHttpPool(neonUrl);
} else {
  pool = new PgPool(DB_CONFIG);
}

let isDbConnected = false;
let pendingDbCheck = null;
let lastDbError = null;

pool.on('error', (err) => {
  console.warn('PostgreSQL pool error:', err.message);
  lastDbError = err.message;
  isDbConnected = false;
});

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const handleToTitle = (handle) =>
  String(handle || '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

function formatProduct(row) {
  if (!row) return null;
  let notes = row.notes || {};
  if (typeof notes === 'string') {
    try {
      notes = JSON.parse(notes);
    } catch {
      notes = {};
    }
  }
  return {
    id: Number(row.id),
    handle: row.handle,
    title: row.title,
    brand: row.brand || '',
    price: Number(row.price || 0),
    compare_at_price:
      row.compare_at_price !== null && row.compare_at_price !== undefined
        ? Number(row.compare_at_price)
        : null,
    image_url: row.image_url || '',
    image_url_2: row.image_url_2 || '',
    description: row.description || '',
    size: row.size || '100ml Eau De Parfum',
    collections: row.collections || '',
    notes,
    sku: row.sku || ('PZ-' + String(row.id || 1).padStart(4, '0')),
    stock_quantity:
      row.stock_quantity !== undefined && row.stock_quantity !== null
        ? Number(row.stock_quantity)
        : (row.in_stock ? 15 : 0),
    in_stock:
      row.in_stock !== undefined && row.in_stock !== null
        ? Number(row.in_stock)
        : 1,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function formatOrder(row, lineItems = null) {
  if (!row) return null;
  let items = Array.isArray(lineItems) && lineItems.length ? lineItems : row.items;
  if (typeof items === 'string') {
    try {
      items = JSON.parse(items);
    } catch {
      items = [];
    }
  }
  if (!Array.isArray(items)) items = [];

  items = items.map((item) => ({
    id: item.id || item.product_id || null,
    handle: item.handle || item.product_handle || null,
    title: item.title || '',
    brand: item.brand || '',
    size: item.size || '',
    price: Number(item.price ?? item.unit_price ?? 0),
    qty: Number(item.qty ?? item.quantity ?? 1),
    image: item.image || item.image_url || ''
  }));

  return {
    id: row.id,
    userId: row.user_id || null,
    email: row.email,
    customerName:
      row.customer_name ||
      row.customerName ||
      `${row.shippingAddress?.firstName || ''} ${row.shippingAddress?.lastName || ''}`.trim(),
    shippingAddress: row.shippingAddress || {
      address: row.address || '',
      apartment: row.apartment || '',
      city: row.city || '',
      postcode: row.postcode || '',
      country: row.country || 'United Kingdom',
      phone: row.phone || ''
    },
    items,
    subtotal: Number(row.subtotal || 0),
    shippingCost: Number(row.shipping_cost ?? row.shippingCost ?? 0),
    discount: Number(row.discount || 0),
    couponCode: row.coupon_code || row.couponCode || null,
    total: Number(row.total || 0),
    shippingMethod: row.shipping_method || row.shippingMethod || 'standard',
    paymentMethod: row.payment_method || row.paymentMethod || 'card',
    paymentPlatform:
      row.payment_platform ||
      row.paymentPlatform ||
      (row.payment_method === 'googlepay' ? 'Google Pay (UK)' :
        row.payment_method === 'paypal' ? 'PayPal Express' :
          row.payment_method === 'klarna' ? 'Klarna (Pay in 3)' : 'Stripe / Card Payment'),
    currency: row.currency || 'GBP',
    orderNote: row.order_note || row.orderNote || null,
    trackingNumber: row.tracking_number || row.trackingNumber || '',
    courier: row.courier || 'Royal Mail Tracked',
    adminNote: row.admin_note || row.adminNote || '',
    status: row.status || 'Confirmed',
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || row.created_at || null
  };
}

// Empty in-memory fallback; products are managed directly in PostgreSQL
const FALLBACK_PRODUCTS = [];

const inMemoryOrders = [];
const inMemoryUsers = [];
const inMemorySubscribers = [];
const inMemoryContacts = [];
const inMemoryWholesale = [];
const inMemoryCms = {};

async function checkDbConnection() {
  if (pendingDbCheck) return await pendingDbCheck;

  pendingDbCheck = (async () => {
    let client;
    try {
      client = await pool.connect();
      await client.query('SELECT 1');
      if (!isDbConnected) {
        const target = process.env.DATABASE_URL ? 'DATABASE_URL' : `${dbName}@${dbHost}:${isNeon ? 443 : dbPort}`;
        console.log(`Connected to PostgreSQL database [${target}] via ${isNeon ? 'Neon HTTPS Fetch (443)' : 'TCP'}`);
      }
      lastDbError = null;
      isDbConnected = true;
      return true;
    } catch (err) {
      lastDbError =
        err?.message ||
        err?.code ||
        (Array.isArray(err?.errors) ? err.errors.map((e) => e?.message || String(e)).join('; ') : '') ||
        String(err) ||
        'Unknown database connection error';
      if (isDbConnected) {
        console.warn('PostgreSQL connection lost:', lastDbError);
      } else {
        console.warn('PostgreSQL connection check failed:', lastDbError);
      }
      isDbConnected = false;
      return false;
    } finally {
      if (client) client.release();
      pendingDbCheck = null;
    }
  })();

  return await pendingDbCheck;
}

async function linkProductCollections(client, productId, collectionsInput) {
  const handles = String(collectionsInput || '')
    .split(/[|,]/)
    .map((h) => slugify(h))
    .filter(Boolean);

  await client.query('DELETE FROM product_collections WHERE product_id = $1', [productId]);

  for (const h of handles) {
    await client.query(
      `INSERT INTO collections (handle, title, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (handle) DO NOTHING`,
      [h, handleToTitle(h), `Discover our luxury selection of fragrances for ${handleToTitle(h)} at Perfume Zone UK.`]
    );
    await client.query(
      `INSERT INTO product_collections (product_id, collection_id)
       SELECT $1, id FROM collections WHERE handle = $2
       ON CONFLICT DO NOTHING`,
      [productId, h]
    );
  }
}

async function initDatabaseTables() {
  const connected = await checkDbConnection();
  if (!connected) {
    console.warn('PostgreSQL is unreachable. Server is operating in in-memory fallback mode.');
    return;
  }

  let client;
  try {
    client = await pool.connect();

    // If schema already exists (e.g. Neon neondb), skip multi-statement DDL blocks
    const tblCheck = await client.query("SELECT to_regclass('public.products') AS tbl");
    const schemaExists = Boolean(tblCheck.rows?.[0]?.tbl);

    if (!schemaExists) {
      await client.query(`
        CREATE OR REPLACE FUNCTION set_updated_at()
        RETURNS TRIGGER AS $$
        BEGIN
          NEW.updated_at = NOW();
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS collections (
          id          SERIAL PRIMARY KEY,
          handle      VARCHAR(190) UNIQUE NOT NULL,
          title       VARCHAR(255) NOT NULL,
          description TEXT,
          image_url   VARCHAR(500),
          created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
      await client.query('CREATE INDEX IF NOT EXISTS idx_collections_handle ON collections(handle)');

      await client.query(`
        CREATE TABLE IF NOT EXISTS products (
          id               SERIAL PRIMARY KEY,
          handle           VARCHAR(190) UNIQUE NOT NULL,
          title            VARCHAR(255) NOT NULL,
          brand            VARCHAR(100),
          price            NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
          compare_at_price NUMERIC(10, 2) NULL CHECK (compare_at_price IS NULL OR compare_at_price >= 0),
          image_url        VARCHAR(500),
          image_url_2      VARCHAR(500),
          description      TEXT,
          size             VARCHAR(100) DEFAULT '100ml Eau De Parfum',
          collections      TEXT,
          notes            JSONB NOT NULL DEFAULT '{}'::jsonb,
          in_stock         SMALLINT NOT NULL DEFAULT 1 CHECK (in_stock IN (0, 1)),
          created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    }

    if (!schemaExists) {
      await client.query(`
        CREATE TABLE IF NOT EXISTS product_collections (
          product_id    INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
          PRIMARY KEY (product_id, collection_id)
        )
      `);
    }

    console.log('PostgreSQL schema ready.');
  } catch (err) {
    console.warn('PostgreSQL initialization error:', err.message);
  } finally {
    if (client) client.release();
  }
}

initDatabaseTables();

setInterval(() => {
  checkDbConnection().catch(() => { });
}, 60000);

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

function resolveUploadImagesConfig() {
  const localDistDir = path.resolve(__dirname, '../client/dist');
  const localPublicDir = path.resolve(__dirname, '../client/public');
  const localPublicImagesDir = fs.existsSync(localPublicDir)
    ? path.join(localPublicDir, 'images')
    : null;

  let targetDir = null;
  let publicUrlPrefix = '/images';

  if (process.env.UPLOAD_IMAGES_DIR) {
    targetDir = path.resolve(process.env.UPLOAD_IMAGES_DIR);
  } else if (fs.existsSync(localDistDir)) {
    targetDir = path.join(localDistDir, 'images');
  } else if (
    fs.existsSync(path.resolve(__dirname, '../.htaccess')) ||
    fs.existsSync(path.resolve(__dirname, '../index.html'))
  ) {
    targetDir = path.resolve(__dirname, '../images');
  } else if (fs.existsSync(path.resolve(__dirname, '../public_html'))) {
    targetDir = path.resolve(__dirname, '../public_html/images');
  } else if (fs.existsSync(path.resolve(__dirname, '../../public_html'))) {
    targetDir = path.resolve(__dirname, '../../public_html/images');
  } else {
    const homeMatch = __dirname.match(/^(\/home\/[^/]+)\//);
    const cpanelPublicHtml = homeMatch ? path.join(homeMatch[1], 'public_html') : null;
    if (cpanelPublicHtml && fs.existsSync(cpanelPublicHtml)) {
      targetDir = path.join(cpanelPublicHtml, 'images');
    } else {
      targetDir = path.join(__dirname, 'uploads', 'images');
      publicUrlPrefix = '/api/images';
    }
  }

  fs.mkdirSync(targetDir, { recursive: true });
  if (localPublicImagesDir && localPublicImagesDir !== targetDir) {
    fs.mkdirSync(localPublicImagesDir, { recursive: true });
  }

  return { targetDir, localPublicImagesDir, publicUrlPrefix };
}

const UPLOAD_IMAGES_CFG = resolveUploadImagesConfig();
app.use('/images', express.static(UPLOAD_IMAGES_CFG.targetDir, { maxAge: '7d' }));
app.use('/api/images', express.static(UPLOAD_IMAGES_CFG.targetDir, { maxAge: '7d' }));
if (UPLOAD_IMAGES_CFG.localPublicImagesDir) {
  app.use('/images', express.static(UPLOAD_IMAGES_CFG.localPublicImagesDir, { maxAge: '7d' }));
}

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((e) => {
    console.error(e);
    res.status(500).json({ error: 'Server error: ' + (e.message || 'unknown') });
  });

const SORTS = {
  manual: 'p.id ASC',
  'created-descending': 'p.created_at DESC, p.id DESC',
  'price-ascending': 'p.price ASC, p.id ASC',
  'price-descending': 'p.price DESC, p.id ASC',
  'title-ascending': 'p.title ASC',
  'title-descending': 'p.title DESC'
};

// POST /api/upload-image (Save uploaded device image into dist/images or public_html/images and return URL)
app.post(
  '/api/upload-image',
  wrap(async (req, res) => {
    const { dataUrl, fileName = '' } = req.body || {};
    if (typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Image data is required' });
    }

    const match = dataUrl.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=\r\n]+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Invalid image format. Allowed: PNG, JPG, WebP, GIF.' });
    }

    const rawExt = match[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
    const base64Clean = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Clean, 'base64');

    if (!buffer.length || buffer.length > 15 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image file size must be between 1 byte and 15 MB.' });
    }

    const rawStem =
      path
        .basename(String(fileName || 'image'), path.extname(String(fileName || '')))
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'image';

    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const finalName = `${rawStem}-${uniqueSuffix}.${ext}`;

    fs.mkdirSync(UPLOAD_IMAGES_CFG.targetDir, { recursive: true });
    const destPath = path.join(UPLOAD_IMAGES_CFG.targetDir, finalName);
    fs.writeFileSync(destPath, buffer);

    if (
      UPLOAD_IMAGES_CFG.localPublicImagesDir &&
      UPLOAD_IMAGES_CFG.localPublicImagesDir !== UPLOAD_IMAGES_CFG.targetDir
    ) {
      fs.mkdirSync(UPLOAD_IMAGES_CFG.localPublicImagesDir, { recursive: true });
      fs.writeFileSync(path.join(UPLOAD_IMAGES_CFG.localPublicImagesDir, finalName), buffer);
    }

    const url = `${UPLOAD_IMAGES_CFG.publicUrlPrefix}/${finalName}`;
    return res.json({ ok: true, filename: finalName, url });
  })
);

// Health & DB Status endpoint
app.get('/api/health', async (req, res) => {
  if (!isDbConnected) {
    await checkDbConnection();
  }
  res.json({
    status: 'ok',
    db: isDbConnected ? 'connected' : 'disconnected',
    engine: 'postgresql',
    transport: isNeon ? 'neon-http-fetch-443' : 'pg-tcp',
    mode: isDbConnected ? 'postgresql' : 'in-memory-fallback',
    host: dbHost || 'url',
    port: isNeon ? 443 : dbPort,
    database: dbName || 'configured',
    ...(isDbConnected ? {} : { error: lastDbError })
  });
});

// GET /api/admin/dashboard-data (Single parallel bootstrap fetch for Admin Dashboard)
app.get(
  '/api/admin/dashboard-data',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const [productsRes, ordersRes, blogsRes, discountsRes, subscribersRes] = await Promise.all([
          pool.query('SELECT * FROM products ORDER BY id DESC LIMIT 500'),
          pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200'),
          pool.query('SELECT * FROM blogs ORDER BY created_at DESC'),
          pool.query('SELECT * FROM category_discounts ORDER BY created_at DESC'),
          pool.query('SELECT id, email, source, status, subscribed_at FROM subscribers ORDER BY subscribed_at DESC LIMIT 200')
        ]);

        const discounts = discountsRes.rows.map((r) => ({
          id: r.id,
          title: r.title,
          categories: Array.isArray(r.categories) ? r.categories : ['all'],
          category: Array.isArray(r.categories) ? r.categories.join(', ') : 'all',
          type: r.type === 'flat' ? 'flat' : 'percent',
          value: Number(r.value || 0),
          active: r.active !== false,
          createdAt: r.created_at
        }));

        return res.json({
          products: productsRes.rows.map(formatProduct),
          orders: ordersRes.rows.map((r) => formatOrder(r)),
          blogs: blogsRes.rows,
          discounts,
          subscribers: subscribersRes.rows,
          storage: 'postgresql'
        });
      } catch (err) {
        console.warn('PostgreSQL dashboard bootstrap error:', err.message);
      }
    }

    return res.json({
      products: [...FALLBACK_PRODUCTS],
      orders: inMemoryOrders.map((r) => formatOrder(r)),
      blogs: [],
      discounts: [],
      subscribers: inMemorySubscribers,
      storage: 'in-memory'
    });
  })
);

// GET /api/products
app.get(
  '/api/products',
  wrap(async (req, res) => {
    const { collection, q, brand, sort = 'manual' } = req.query;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 500);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

    if (isDbConnected) {
      try {
        const where = [];
        const params = [];

        if (collection && collection !== 'all') {
          const rawTarget = collection.toLowerCase().trim();
          const aliasMap = {
            'new-in': ['new-in', 'new-releases', 'new-release1'],
            'new-releases': ['new-releases', 'new-in', 'new-release1'],
            'new-release1': ['new-release1', 'new-releases', 'new-in'],
            'mens': ['mens', 'for-him'],
            'for-him': ['for-him', 'mens'],
            'womens': ['womens', 'for-her'],
            'for-her': ['for-her', 'womens'],
            'unisex': ['unisex', 'unisex-perfume'],
            'unisex-perfume': ['unisex-perfume', 'unisex'],
            'sale': ['sale', 'last-chance'],
            'last-chance': ['last-chance', 'sale']
          };
          const targets = aliasMap[rawTarget] || [rawTarget];
          params.push(targets);
          const idx = params.length;
          params.push(rawTarget);
          const rawIdx = params.length;
          where.push(`(
            EXISTS (
              SELECT 1
              FROM product_collections pc
              JOIN collections c ON c.id = pc.collection_id
              WHERE pc.product_id = p.id AND LOWER(c.handle) = ANY($${idx}::text[])
            )
            OR LOWER(REGEXP_REPLACE(COALESCE(p.brand, ''), '[^a-zA-Z0-9]+', '-', 'g')) = $${rawIdx}
            OR (($${rawIdx} = 'sale' OR $${rawIdx} = 'last-chance') AND p.compare_at_price IS NOT NULL AND p.compare_at_price > p.price)
          )`);
        }

        if (brand) {
          params.push(brand.trim());
          where.push(`LOWER(COALESCE(p.brand, '')) = LOWER($${params.length})`);
        }

        if (q) {
          params.push(`%${q.trim()}%`);
          const idx = params.length;
          where.push(`(p.title ILIKE $${idx} OR COALESCE(p.brand, '') ILIKE $${idx} OR COALESCE(p.description, '') ILIKE $${idx})`);
        }

        const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
        const orderBy = SORTS[sort] || SORTS.manual;
        const offset = (page - 1) * limit;
        const listParams = [...params, limit, offset];
        const rowsResult = await pool.query(
          `SELECT p.*, COUNT(*) OVER()::int AS _total_count FROM products p ${w} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
          listParams
        );

        let total = rowsResult.rows[0]?._total_count || 0;
        if (page > 1 && rowsResult.rows.length === 0) {
          const countResult = await pool.query(`SELECT COUNT(*)::int AS total FROM products p ${w}`, params);
          total = countResult.rows[0]?.total || 0;
        }

        return res.json({
          products: rowsResult.rows.map((row) => {
            const { _total_count, ...rest } = row;
            return formatProduct(rest);
          }),
          total,
          page,
          pages: Math.max(1, Math.ceil(total / limit))
        });
      } catch (dbErr) {
        console.warn('PostgreSQL product query failed, using in-memory fallback:', dbErr.message);
        isDbConnected = false;
      }
    }

    // Fast in-memory fallback
    let list = [...FALLBACK_PRODUCTS];
    if (collection && collection !== 'all') {
      const target = collection.toLowerCase().trim();
      list = list.filter((p) => {
        const cols = (p.collections || '').toLowerCase().split('|').map((s) => s.trim());
        if (cols.includes(target)) return true;
        if ((target === 'for-him' || target === 'mens') && (cols.includes('for-him') || cols.includes('mens'))) return true;
        if ((target === 'for-her' || target === 'womens') && (cols.includes('for-her') || cols.includes('womens'))) return true;
        if ((target === 'unisex-perfume' || target === 'unisex') && (cols.includes('unisex-perfume') || cols.includes('unisex') || (!cols.includes('for-him') && !cols.includes('for-her') && !cols.includes('mens') && !cols.includes('womens')))) return true;
        if ((target === 'new-releases' || target === 'new-release1' || target === 'new-in') && (cols.includes('new-releases') || cols.includes('new-release1') || cols.includes('new-in') || p.id <= 10)) return true;
        if (target === 'best-sellers' && (cols.includes('best-sellers') || p.price > 40)) return true;
        if ((target === 'sale' || target === 'last-chance') && (cols.includes('sale') || cols.includes('last-chance') || (p.compare_at_price && p.compare_at_price > p.price))) return true;
        if (p.brand && slugify(p.brand) === target) return true;
        return false;
      });
    }

    if (brand) {
      list = list.filter((p) => (p.brand || '').toLowerCase() === brand.toLowerCase());
    }

    if (q) {
      const query = q.toLowerCase();
      list = list.filter(
        (p) =>
          (p.title || '').toLowerCase().includes(query) ||
          (p.brand || '').toLowerCase().includes(query) ||
          (p.description || '').toLowerCase().includes(query)
      );
    }

    if (sort === 'price-ascending') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price-descending') list.sort((a, b) => b.price - a.price);
    else if (sort === 'title-ascending') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else if (sort === 'title-descending') list.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
    else if (sort === 'created-descending') list.sort((a, b) => (b.id || 0) - (a.id || 0));

    const total = list.length;
    const start = (page - 1) * limit;
    const paginated = list.slice(start, start + limit).map(formatProduct);

    res.json({ products: paginated, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  })
);

// GET /api/products/:handle
app.get(
  '/api/products/:handle',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const result = await pool.query('SELECT * FROM products WHERE handle = $1', [req.params.handle]);
        if (result.rows[0]) return res.json(formatProduct(result.rows[0]));
      } catch (err) {
        console.warn('PostgreSQL product lookup error:', err.message);
        isDbConnected = false;
      }
    }

    const found = FALLBACK_PRODUCTS.find((p) => p.handle === req.params.handle);
    if (found) return res.json(formatProduct(found));
    res.status(404).json({ error: 'Product not found' });
  })
);

// GET /api/collections
app.get(
  '/api/collections',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const result = await pool.query('SELECT id, handle, title, description, image_url FROM collections ORDER BY id ASC');
        return res.json({ collections: result.rows });
      } catch (err) {
        console.warn('PostgreSQL collections query error:', err.message);
        isDbConnected = false;
      }
    }

    const handles = new Set();
    FALLBACK_PRODUCTS.forEach((p) => {
      String(p.collections || '')
        .split('|')
        .filter(Boolean)
        .forEach((h) => handles.add(h.trim()));
    });
    res.json({
      collections: Array.from(handles).map((h, i) => ({
        id: i + 1,
        handle: h,
        title: handleToTitle(h),
        description: `Discover our exclusive selection of luxury fragrances for ${handleToTitle(h)} at Perfume Zone UK.`
      }))
    });
  })
);

// GET /api/collections/:handle
app.get(
  '/api/collections/:handle',
  wrap(async (req, res) => {
    const handle = req.params.handle || 'all';
    if (isDbConnected && handle !== 'all') {
      try {
        const result = await pool.query('SELECT * FROM collections WHERE handle = $1', [handle]);
        if (result.rows[0]) return res.json(result.rows[0]);
      } catch (err) {
        console.warn('PostgreSQL collection lookup error:', err.message);
        isDbConnected = false;
      }
    }

    const title = handleToTitle(handle);
    res.json({
      handle,
      title: handle === 'all' ? 'All Fragrances' : title,
      description: `Discover our exclusive selection of luxury fragrances for ${handle === 'all' ? 'All Fragrances' : title} at Perfume Zone UK.`
    });
  })
);

// POST /api/import
app.post(
  '/api/import',
  wrap(async (req, res) => {
    const products = req.body.products || [];
    if (!Array.isArray(products) || !products.length) {
      return res.status(400).json({ error: 'No products provided' });
    }

    if (isDbConnected) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        let count = 0;

        for (const r of products) {
          if (!r.title || !r.handle) continue;
          const cleanHandle = slugify(r.handle) || r.handle;
          const collectionsText = Array.isArray(r.collections)
            ? r.collections.join('|')
            : String(r.collections || 'new-in');
          const notesObj = r.notes && typeof r.notes === 'object' ? r.notes : {};

          const upsert = await client.query(
            `INSERT INTO products (
               handle, title, brand, price, compare_at_price,
               image_url, image_url_2, description, size, collections, notes, in_stock
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
             ON CONFLICT (handle) DO UPDATE SET
               title = EXCLUDED.title,
               brand = EXCLUDED.brand,
               price = EXCLUDED.price,
               compare_at_price = EXCLUDED.compare_at_price,
               image_url = EXCLUDED.image_url,
               image_url_2 = EXCLUDED.image_url_2,
               description = EXCLUDED.description,
               size = EXCLUDED.size,
               collections = EXCLUDED.collections,
               notes = EXCLUDED.notes,
               in_stock = EXCLUDED.in_stock
             RETURNING id`,
            [
              cleanHandle,
              r.title,
              r.brand || 'Perfume Zone',
              Number(r.price || 0),
              r.compare_at_price ? Number(r.compare_at_price) : null,
              r.image_url || '',
              r.image_url_2 || '',
              r.description || '',
              r.size || '100ml Eau De Parfum',
              collectionsText,
              JSON.stringify(notesObj),
              r.in_stock === 0 ? 0 : 1
            ]
          );

          await linkProductCollections(client, upsert.rows[0].id, collectionsText);
          count++;
        }

        await client.query('COMMIT');
        return res.json({ ok: true, imported: count, storage: 'postgresql' });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        console.warn('PostgreSQL import failed, storing in memory:', err.message);
        isDbConnected = false;
      } finally {
        client.release();
      }
    }

    // Fallback import in-memory
    let count = 0;
    for (const r of products) {
      if (!r.handle || !r.title) continue;
      const idx = FALLBACK_PRODUCTS.findIndex((p) => p.handle === r.handle);
      if (idx >= 0) FALLBACK_PRODUCTS[idx] = { ...FALLBACK_PRODUCTS[idx], ...r };
      else FALLBACK_PRODUCTS.push({ id: FALLBACK_PRODUCTS.length + 1, ...r });
      count++;
    }

    res.json({ ok: true, imported: count, storage: 'in-memory' });
  })
);

// POST /api/products (Admin single product create/update in PostgreSQL)
app.post(
  '/api/products',
  wrap(async (req, res) => {
    const r = req.body || {};
    if (!r.title || !r.handle) {
      return res.status(400).json({ error: 'Title and handle are required' });
    }
    const cleanHandle = slugify(r.handle) || r.handle;
    const collectionsText = Array.isArray(r.collections)
      ? r.collections.join('|')
      : String(r.collections || 'new-in');
    const notesObj = r.notes && typeof r.notes === 'object' ? r.notes : {};

    if (isDbConnected) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const upsert = await client.query(
          `INSERT INTO products (
             handle, title, brand, sku, price, compare_at_price,
             stock_quantity, in_stock, size, image_url, image_url_2, description, collections, notes, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, NOW())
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
             collections = EXCLUDED.collections,
             notes = EXCLUDED.notes,
             updated_at = NOW()
           RETURNING *`,
          [
            cleanHandle,
            r.title,
            r.brand || 'Perfume Zone',
            r.sku || null,
            Number(r.price || 0),
            r.compare_at_price ? Number(r.compare_at_price) : null,
            r.stock_quantity != null ? Number(r.stock_quantity) : 15,
            r.in_stock === 0 || r.in_stock === false ? 0 : 1,
            r.size || '100ml Eau De Parfum',
            r.image_url || '',
            r.image_url_2 || '',
            r.description || '',
            collectionsText,
            JSON.stringify(notesObj)
          ]
        );

        if (upsert.rows[0]) {
          await linkProductCollections(client, upsert.rows[0].id, collectionsText);
        }
        await client.query('COMMIT');
        return res.json({ ok: true, product: upsert.rows[0], storage: 'postgresql' });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        console.warn('PostgreSQL product upsert error:', err.message);
      } finally {
        client.release();
      }
    }

    res.json({ ok: true, product: r, storage: 'local' });
  })
);

// DELETE /api/products/:handle (Admin delete product from PostgreSQL)
app.delete(
  '/api/products/:handle',
  wrap(async (req, res) => {
    const handle = req.params.handle;
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM products WHERE handle = $1', [handle]);
        return res.json({ ok: true, deleted: handle, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL product delete error:', err.message);
      }
    }
    res.json({ ok: true, deleted: handle, storage: 'local' });
  })
);

// POST /api/orders
app.post(
  '/api/orders',
  wrap(async (req, res) => {
    const {
      id = 'PZ-' + Math.floor(100000 + Math.random() * 900000),
      email,
      customerName,
      shippingAddress = {},
      subtotal = 0,
      shippingCost = 0,
      discount = 0,
      couponCode = null,
      total = 0,
      shippingMethod = 'standard',
      paymentMethod = 'card',
      paymentPlatform = null,
      currency = 'GBP',
      orderNote = null,
      trackingNumber = '',
      courier = 'Royal Mail Tracked',
      adminNote = '',
      status = 'Confirmed',
      items = [],
      newsletter = false
    } = req.body;

    if (!email || !/^\S+@\S+\.\S+$/.test(String(email).trim())) {
      return res.status(400).json({ error: 'Valid customer email is required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const resolvedName =
      (customerName && String(customerName).trim()) ||
      `${shippingAddress.firstName || ''} ${shippingAddress.lastName || ''}`.trim() ||
      'Perfume Zone Customer';

    const cleanItems = (Array.isArray(items) ? items : []).map((item) => ({
      id: item.id || null,
      handle: item.handle || null,
      title: String(item.title || 'Luxury Fragrance'),
      brand: item.brand || '',
      size: item.size || '100ml',
      price: Number(item.price || 0),
      qty: Math.max(1, Number(item.qty || 1)),
      image: item.image || item.image_url || ''
    }));

    const normalizedOrder = {
      id,
      userId: req.body.userId || null,
      email: cleanEmail,
      customerName: resolvedName,
      shippingAddress: {
        firstName: shippingAddress.firstName || '',
        lastName: shippingAddress.lastName || '',
        address: shippingAddress.address || '',
        apartment: shippingAddress.apartment || '',
        city: shippingAddress.city || '',
        postcode: shippingAddress.postcode || '',
        country: shippingAddress.country || 'United Kingdom',
        phone: shippingAddress.phone || ''
      },
      items: cleanItems,
      shippingMethod: shippingMethod || 'standard',
      shippingCost: Number(shippingCost || 0),
      subtotal: Number(subtotal || 0),
      discount: Number(discount || 0),
      couponCode: couponCode || null,
      total: Number(total || 0),
      paymentMethod: paymentMethod || 'card',
      paymentPlatform:
        paymentPlatform ||
        (paymentMethod === 'googlepay' ? 'Google Pay (UK)' :
          paymentMethod === 'paypal' ? 'PayPal Express' :
            paymentMethod === 'klarna' ? 'Klarna (Pay in 3)' : 'Stripe / Card Payment'),
      currency: currency || 'GBP',
      orderNote: orderNote || null,
      trackingNumber: trackingNumber || '',
      courier: courier || 'Royal Mail Tracked',
      adminNote: adminNote || '',
      status,
      createdAt: new Date().toISOString()
    };

    // Memory fallback update
    const existingIdx = inMemoryOrders.findIndex((o) => o.id === id);
    if (existingIdx >= 0) inMemoryOrders[existingIdx] = normalizedOrder;
    else inMemoryOrders.unshift(normalizedOrder);

    if (newsletter && !inMemorySubscribers.some((s) => s.email === cleanEmail)) {
      inMemorySubscribers.push({
        email: cleanEmail,
        source: 'checkout',
        status: 'subscribed',
        subscribed_at: new Date().toISOString()
      });
    }

    if (isDbConnected) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Upsert customer in users table
        const userRes = await client.query(
          `INSERT INTO users (email, name, phone, address, apartment, city, postcode, country)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (email) DO UPDATE SET
             name = COALESCE(NULLIF(EXCLUDED.name, ''), users.name),
             phone = COALESCE(NULLIF(EXCLUDED.phone, ''), users.phone),
             address = COALESCE(NULLIF(EXCLUDED.address, ''), users.address),
             apartment = COALESCE(NULLIF(EXCLUDED.apartment, ''), users.apartment),
             city = COALESCE(NULLIF(EXCLUDED.city, ''), users.city),
             postcode = COALESCE(NULLIF(EXCLUDED.postcode, ''), users.postcode),
             country = COALESCE(NULLIF(EXCLUDED.country, ''), users.country)
           RETURNING id`,
          [
            cleanEmail,
            resolvedName,
            shippingAddress.phone || null,
            shippingAddress.address || null,
            shippingAddress.apartment || null,
            shippingAddress.city || null,
            shippingAddress.postcode || null,
            shippingAddress.country || 'United Kingdom'
          ]
        );
        const userId = userRes.rows[0].id;

        // Insert order row
        const orderRes = await client.query(
          `INSERT INTO orders (
             id, user_id, email, customer_name, phone, address, apartment,
             city, postcode, country, subtotal, shipping_cost, discount,
             coupon_code, total, shipping_method, payment_method, payment_platform, currency, order_note, status, items
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb)
           RETURNING *`,
          [
            id,
            userId,
            cleanEmail,
            resolvedName,
            shippingAddress.phone || null,
            shippingAddress.address || '',
            shippingAddress.apartment || null,
            shippingAddress.city || '',
            shippingAddress.postcode || '',
            shippingAddress.country || 'United Kingdom',
            Number(subtotal || 0),
            Number(shippingCost || 0),
            Number(discount || 0),
            couponCode || null,
            Number(total || 0),
            shippingMethod || 'standard',
            paymentMethod || 'card',
            normalizedOrder.paymentPlatform,
            normalizedOrder.currency,
            orderNote || null,
            status,
            JSON.stringify(cleanItems)
          ]
        );

        // Insert relational order_items
        for (const item of cleanItems) {
          let productId = null;
          if (item.handle) {
            const pRes = await client.query('SELECT id FROM products WHERE handle = $1', [item.handle]);
            if (pRes.rows[0]) productId = pRes.rows[0].id;
          } else if (Number.isInteger(Number(item.id))) {
            const pRes = await client.query('SELECT id FROM products WHERE id = $1', [Number(item.id)]);
            if (pRes.rows[0]) productId = pRes.rows[0].id;
          }

          await client.query(
            `INSERT INTO order_items (
               order_id, product_id, product_handle, title, brand, size,
               unit_price, quantity, line_total, image_url
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
              id,
              productId,
              item.handle,
              item.title,
              item.brand || null,
              item.size || null,
              item.price,
              item.qty,
              Number((item.price * item.qty).toFixed(2)),
              item.image || null
            ]
          );
        }

        // Save subscriber if opted in during checkout
        if (newsletter) {
          await client.query(
            `INSERT INTO subscribers (email, source, status)
             VALUES ($1, 'checkout', 'subscribed')
             ON CONFLICT (email) DO UPDATE SET status = 'subscribed'`,
            [cleanEmail]
          );
        }

        await client.query('COMMIT');
        // Dispatch order confirmation email notification to store owner (support@perfumezone.uk) and customer
        sendOrderConfirmationEmail(normalizedOrder).catch((err) => {
          console.warn('[Order Email Error]', err.message);
        });
        return res.status(201).json({
          ok: true,
          id,
          userId,
          storage: 'postgresql',
          order: formatOrder(orderRes.rows[0])
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        console.warn('PostgreSQL order insert failed, using in-memory fallback:', err.message);
        isDbConnected = false;
      } finally {
        client.release();
      }
    }

    // Dispatch order confirmation email notification to store owner (support@perfumezone.uk) and customer
    sendOrderConfirmationEmail(normalizedOrder).catch((err) => {
      console.warn('[Order Email Error]', err.message);
    });

    res.status(201).json({
      ok: true,
      id,
      userId: 1,
      storage: 'file-json',
      order: formatOrder(normalizedOrder)
    });
  })
);

// GET /api/orders (All orders for Admin Dashboard)
app.get(
  '/api/orders',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const ordersRes = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
        return res.json({ orders: ordersRes.rows.map((r) => formatOrder(r)), storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL orders list failed:', err.message);
        isDbConnected = false;
      }
    }
    res.json({ orders: inMemoryOrders.map((r) => formatOrder(r)), storage: 'file-json' });
  })
);

// GET /api/orders/:id
app.get(
  '/api/orders/:id',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const orderRes = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
        if (orderRes.rows[0]) {
          const itemsRes = await pool.query(
            'SELECT product_id, product_handle, title, brand, size, unit_price, quantity, image_url FROM order_items WHERE order_id = $1 ORDER BY id ASC',
            [req.params.id]
          );
          return res.json(formatOrder(orderRes.rows[0], itemsRes.rows));
        }
      } catch (err) {
        console.warn('PostgreSQL order lookup failed:', err.message);
        isDbConnected = false;
      }
    }

    const found = inMemoryOrders.find(
      (o) => String(o.id || '').toUpperCase() === String(req.params.id || '').toUpperCase()
    );
    if (found) return res.json(formatOrder(found));
    res.status(404).json({ error: 'Order not found' });
  })
);

// PATCH /api/orders/:id (Update status, trackingNumber, courier, adminNote in PostgreSQL)
app.patch(
  '/api/orders/:id',
  wrap(async (req, res) => {
    const orderId = String(req.params.id || '').trim();
    const { status, trackingNumber, courier, adminNote } = req.body || {};

    if (isDbConnected) {
      try {
        const updateRes = await pool.query(
          `UPDATE orders SET
             status = COALESCE($2, status),
             tracking_number = COALESCE($3, tracking_number),
             courier = COALESCE($4, courier),
             admin_note = COALESCE($5, admin_note),
             updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [orderId, status ?? null, trackingNumber ?? null, courier ?? null, adminNote ?? null]
        );
        if (updateRes.rows[0]) {
          const itemsRes = await pool.query(
            'SELECT product_id, product_handle, title, brand, size, unit_price, quantity, image_url FROM order_items WHERE order_id = $1 ORDER BY id ASC',
            [orderId]
          );
          return res.json({ ok: true, order: formatOrder(updateRes.rows[0], itemsRes.rows), storage: 'postgresql' });
        }
      } catch (err) {
        console.warn('PostgreSQL order update failed:', err.message);
      }
    }

    const idx = inMemoryOrders.findIndex(
      (o) => String(o.id || '').toUpperCase() === orderId.toUpperCase()
    );
    if (idx >= 0) {
      inMemoryOrders[idx] = {
        ...inMemoryOrders[idx],
        ...(status !== undefined ? { status } : {}),
        ...(trackingNumber !== undefined ? { trackingNumber } : {}),
        ...(courier !== undefined ? { courier } : {}),
        ...(adminNote !== undefined ? { adminNote } : {}),
        updatedAt: new Date().toISOString()
      };
      return res.json({ ok: true, order: formatOrder(inMemoryOrders[idx]), storage: 'in-memory' });
    }

    res.status(404).json({ error: 'Order not found' });
  })
);

// DELETE /api/orders/:id (Delete from PostgreSQL order_items and orders)
app.delete(
  '/api/orders/:id',
  wrap(async (req, res) => {
    const orderId = String(req.params.id || '').trim();
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM order_items WHERE order_id = $1', [orderId]);
        await pool.query('DELETE FROM orders WHERE id = $1', [orderId]);
        return res.json({ ok: true, deleted: orderId, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL order delete error:', err.message);
      }
    }

    const idx = inMemoryOrders.findIndex(
      (o) => String(o.id || '').toUpperCase() === orderId.toUpperCase()
    );
    if (idx >= 0) {
      inMemoryOrders.splice(idx, 1);
    }

    res.json({ ok: true, deleted: orderId, storage: 'in-memory' });
  })
);

// POST /api/auth/login (Verify user against PostgreSQL database using bcrypt)
app.post(
  '/api/auth/login',
  wrap(async (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const pass = String(password || '');

    if (!cleanEmail || !pass) {
      return res.status(400).json({ error: 'Please enter both your email address and password.' });
    }

    if (isDbConnected) {
      try {
        const userRes = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail]);
        const dbUser = userRes.rows[0];
        if (dbUser) {
          let valid = false;
          if (dbUser.password_hash) {
            valid = bcrypt.compareSync(pass, dbUser.password_hash);
          }
          if (!valid && dbUser.password && dbUser.password === pass) {
            valid = true;
          }
          if (valid) {
            const { password_hash, ...safeUser } = dbUser;
            return res.json({ ok: true, user: safeUser, storage: 'postgresql' });
          }
        }
      } catch (err) {
        console.warn('PostgreSQL login error:', err.message);
      }
    }

    // Fallback to inMemoryUsers
    const found = inMemoryUsers.find(
      (u) => String(u.email || '').toLowerCase() === cleanEmail && u.password === pass
    );
    if (found) {
      const { password, ...safeUser } = found;
      return res.json({ ok: true, user: safeUser, storage: 'file-json' });
    }

    return res.status(401).json({ error: 'Invalid email address or password. Please check your credentials.' });
  })
);

// GET /api/users (Read users from PostgreSQL)
app.get(
  '/api/users',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const usersRes = await pool.query(
          'SELECT id, email, name, role, phone, address, apartment, city, postcode, country, created_at FROM users ORDER BY id ASC'
        );
        return res.json({ users: usersRes.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL users query notice:', err.message);
      }
    }
    res.json({ users: inMemoryUsers, storage: 'in-memory' });
  })
);

// POST /api/users (Register or update user in PostgreSQL)
app.post(
  '/api/users',
  wrap(async (req, res) => {
    const incoming = req.body || {};
    const cleanEmail = String(incoming.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Valid email is required' });
    }

    if (incoming.isRegistration && isDbConnected) {
      try {
        const dbUser = await pool.query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail]);
        if (dbUser.rows && dbUser.rows.length > 0) {
          return res.status(400).json({ error: 'An account with this email address already exists. Please log in instead.' });
        }
      } catch (err) {
        console.warn('PostgreSQL user check notice:', err.message);
      }
    }

    if (isDbConnected) {
      try {
        const passwordHash = incoming.password ? bcrypt.hashSync(incoming.password, 10) : null;
        const upsertRes = await pool.query(
          `INSERT INTO users (email, password_hash, name, role, phone, address, apartment, city, postcode, country)
           VALUES ($1, COALESCE($2, (SELECT password_hash FROM users WHERE LOWER(email) = LOWER($1)), 'temporary_hash'), $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (email) DO UPDATE SET
             name = COALESCE(NULLIF(EXCLUDED.name, ''), users.name),
             role = COALESCE(NULLIF(EXCLUDED.role, ''), users.role),
             phone = COALESCE(NULLIF(EXCLUDED.phone, ''), users.phone),
             address = COALESCE(NULLIF(EXCLUDED.address, ''), users.address),
             apartment = COALESCE(NULLIF(EXCLUDED.apartment, ''), users.apartment),
             city = COALESCE(NULLIF(EXCLUDED.city, ''), users.city),
             postcode = COALESCE(NULLIF(EXCLUDED.postcode, ''), users.postcode),
             country = COALESCE(NULLIF(EXCLUDED.country, ''), users.country),
             password_hash = CASE WHEN $2 IS NOT NULL THEN $2 ELSE users.password_hash END,
             updated_at = NOW()
           RETURNING id, email, name, role, phone, address, apartment, city, postcode, country, created_at`,
          [
            cleanEmail,
            passwordHash,
            incoming.name || 'Customer',
            incoming.role || 'customer',
            incoming.phone || null,
            incoming.address || null,
            incoming.apartment || null,
            incoming.city || null,
            incoming.postcode || null,
            incoming.country || 'United Kingdom'
          ]
        );
        return res.status(201).json({ ok: true, user: upsertRes.rows[0], storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL user upsert failed:', err.message);
      }
    }

    const existingIdx = inMemoryUsers.findIndex(
      (u) => String(u.email || '').toLowerCase() === cleanEmail
    );
    if (incoming.isRegistration && existingIdx >= 0) {
      return res.status(400).json({ error: 'An account with this email address already exists. Please log in instead.' });
    }
    const mergedUser =
      existingIdx >= 0
        ? {
          ...inMemoryUsers[existingIdx],
          ...incoming,
          email: cleanEmail,
          password: incoming.password || inMemoryUsers[existingIdx].password
        }
        : {
          id: incoming.id || Date.now(),
          name: String(incoming.name || 'Customer').trim(),
          email: cleanEmail,
          password: incoming.password || '',
          role: incoming.role === 'admin' ? 'admin' : 'customer',
          phone: incoming.phone || '',
          address: incoming.address || '',
          apartment: incoming.apartment || '',
          city: incoming.city || '',
          postcode: incoming.postcode || '',
          country: incoming.country || 'United Kingdom',
          joinedDate: incoming.joinedDate || new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
        };

    if (existingIdx >= 0) inMemoryUsers[existingIdx] = mergedUser;
    else inMemoryUsers.push(mergedUser);

    res.status(201).json({ ok: true, user: mergedUser, storage: 'in-memory' });
  })
);

// DELETE /api/users/:email (Delete from PostgreSQL users table)
app.delete(
  '/api/users/:email',
  wrap(async (req, res) => {
    const cleanEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [cleanEmail]);
        return res.json({ ok: true, deleted: cleanEmail, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL user delete notice:', err.message);
      }
    }
    const idx = inMemoryUsers.findIndex((u) => (u.email || '').toLowerCase() === cleanEmail);
    if (idx >= 0) {
      inMemoryUsers.splice(idx, 1);
    }
    res.json({ ok: true, deleted: cleanEmail, storage: 'in-memory' });
  })
);

// GET /api/users/orders
app.get(
  '/api/users/orders',
  wrap(async (req, res) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email parameter required' });

    if (isDbConnected) {
      try {
        const ordersRes = await pool.query(
          'SELECT * FROM orders WHERE LOWER(email) = LOWER($1) ORDER BY created_at DESC',
          [email]
        );
        return res.json({ orders: ordersRes.rows.map((r) => formatOrder(r)) });
      } catch (err) {
        console.warn('PostgreSQL user orders query failed:', err.message);
        isDbConnected = false;
      }
    }

    const matched = inMemoryOrders
      .filter((o) => (o.email || '').toLowerCase() === email)
      .map((r) => formatOrder(r));
    res.json({ orders: matched });
  })
);

// POST /api/newsletter
app.post(
  '/api/newsletter',
  wrap(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const source = String(req.body.source || 'footer').trim().slice(0, 50) || 'footer';
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }

    // Check if user is already subscribed (enforce 1 subscription per email)
    const alreadySubscribed = inMemorySubscribers.some((s) => (s.email || '').toLowerCase() === email);
    if (alreadySubscribed) {
      return res.status(400).json({ error: 'This email is already subscribed to the Perfume Zone Circle.' });
    }

    if (isDbConnected) {
      try {
        const checkRes = await pool.query('SELECT id FROM subscribers WHERE LOWER(email) = LOWER($1)', [email]);
        if (checkRes.rows && checkRes.rows.length > 0) {
          return res.status(400).json({ error: 'This email is already subscribed to the Perfume Zone Circle.' });
        }
      } catch (err) {
        console.warn('PostgreSQL subscriber check notice:', err.message);
      }
    }

    if (isDbConnected) {
      try {
        const subRes = await pool.query(
          `INSERT INTO subscribers (email, source, status, subscribed_at)
           VALUES ($1, $2, 'subscribed', NOW())
           ON CONFLICT (email) DO UPDATE SET
             status = 'subscribed',
             source = EXCLUDED.source
           RETURNING id, email, source, status, subscribed_at`,
          [email, source]
        );
        sendNewsletterSubscriptionEmail({ email, source }).catch((err) => {
          console.warn('[Newsletter Email Error]', err.message);
        });
        return res.json({ ok: true, subscriber: subRes.rows[0], storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL newsletter insert failed:', err.message);
      }
    }

    inMemorySubscribers.push({
      email,
      source,
      status: 'subscribed',
      subscribed_at: new Date().toISOString()
    });

    sendNewsletterSubscriptionEmail({ email, source }).catch((err) => {
      console.warn('[Newsletter Email Error]', err.message);
    });

    res.json({ ok: true, storage: 'in-memory' });
  })
);

// DELETE /api/newsletter/:email (Delete subscriber from PostgreSQL)
app.delete(
  '/api/newsletter/:email',
  wrap(async (req, res) => {
    const cleanEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM subscribers WHERE LOWER(email) = LOWER($1)', [cleanEmail]);
        return res.json({ ok: true, deleted: cleanEmail, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL subscriber delete notice:', err.message);
      }
    }
    const idx = inMemorySubscribers.findIndex((s) => (s.email || '').toLowerCase() === cleanEmail);
    if (idx >= 0) {
      inMemorySubscribers.splice(idx, 1);
    }
    res.json({ ok: true, deleted: cleanEmail, storage: 'in-memory' });
  })
);

// GET /api/subscribers
app.get(
  '/api/subscribers',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const result = await pool.query(
          'SELECT id, email, source, status, subscribed_at FROM subscribers ORDER BY subscribed_at DESC LIMIT 200'
        );
        return res.json({ count: result.rows.length, subscribers: result.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL subscribers query failed:', err.message);
        isDbConnected = false;
      }
    }

    res.json({ count: inMemorySubscribers.length, subscribers: inMemorySubscribers, storage: 'in-memory' });
  })
);

// POST /api/contact
app.post(
  '/api/contact',
  wrap(async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const subject = String(req.body.subject || 'General Inquiry').trim();
    const message = String(req.body.message || '').trim();

    if (!name) {
      return res.status(400).json({ error: 'Please provide your full name' });
    }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }
    if (!message) {
      return res.status(400).json({ error: 'Please enter your message or inquiry' });
    }

    const inquiry = {
      id: `CNT-${Date.now()}`,
      name,
      email,
      phone: phone || null,
      subject,
      message,
      createdAt: new Date().toISOString()
    };

    if (isDbConnected) {
      try {
        await pool.query(
          `INSERT INTO contacts (id, name, email, phone, subject, message, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (id) DO NOTHING`,
          [inquiry.id, name, email, phone || null, subject || null, message]
        );
      } catch (err) {
        console.warn('PostgreSQL contact insert notice:', err.message);
      }
    }

    inMemoryContacts.unshift(inquiry);

    sendContactInquiryEmail(inquiry).catch((err) => {
      console.warn('[Contact Email Error]', err.message);
    });

    res.status(201).json({ ok: true, id: inquiry.id, message: 'Your message has been sent successfully.', storage: isDbConnected ? 'postgresql' : 'in-memory' });
  })
);

// DELETE /api/contacts/:id (Delete contact message from PostgreSQL)
app.delete(
  '/api/contacts/:id',
  wrap(async (req, res) => {
    const { id } = req.params;
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM contacts WHERE id = $1', [id]);
        return res.json({ ok: true, deleted: id, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL contact delete notice:', err.message);
      }
    }
    const idx = inMemoryContacts.findIndex((c) => c.id === id);
    if (idx >= 0) inMemoryContacts.splice(idx, 1);
    res.json({ ok: true, deleted: id, storage: 'in-memory' });
  })
);

// POST /api/wholesale
app.post(
  '/api/wholesale',
  wrap(async (req, res) => {
    const businessName = String(req.body.businessName || '').trim();
    const contactName = String(req.body.contactName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const website = String(req.body.website || '').trim();
    const country = String(req.body.country || 'United Kingdom').trim();
    const estimatedOrderValue = String(req.body.estimatedOrderValue || '').trim();
    const message = String(req.body.message || '').trim();

    if (!businessName) {
      return res.status(400).json({ error: 'Please provide your company or registered business name' });
    }
    if (!contactName) {
      return res.status(400).json({ error: 'Please provide a contact person name' });
    }
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid business email address' });
    }
    if (!phone) {
      return res.status(400).json({ error: 'Please provide a contact telephone number for trade verification' });
    }

    const application = {
      id: `WHL-${Date.now()}`,
      businessName,
      contactName,
      email,
      phone,
      website: website || null,
      country: country || 'United Kingdom',
      estimatedOrderValue: estimatedOrderValue || null,
      message: message || null,
      createdAt: new Date().toISOString()
    };

    if (isDbConnected) {
      try {
        await pool.query(
          `INSERT INTO wholesale_applications (id, business_name, contact_name, email, phone, website, country, estimated_order_value, message, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
           ON CONFLICT (id) DO NOTHING`,
          [
            application.id,
            businessName,
            contactName,
            email,
            phone,
            website || null,
            country || 'United Kingdom',
            estimatedOrderValue || null,
            message || null
          ]
        );
      } catch (err) {
        console.warn('PostgreSQL wholesale insert notice:', err.message);
      }
    }

    inMemoryWholesale.unshift(application);

    sendWholesaleInquiryEmail(application).catch((err) => {
      console.warn('[Wholesale Email Error]', err.message);
    });

    res.status(201).json({ ok: true, id: application.id, message: 'Trade application received successfully.', storage: isDbConnected ? 'postgresql' : 'in-memory' });
  })
);

// DELETE /api/wholesale/:id (Delete wholesale trade application from PostgreSQL)
app.delete(
  '/api/wholesale/:id',
  wrap(async (req, res) => {
    const { id } = req.params;
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM wholesale_applications WHERE id = $1', [id]);
        return res.json({ ok: true, deleted: id, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL wholesale delete notice:', err.message);
      }
    }
    const idx = inMemoryWholesale.findIndex((w) => w.id === id);
    if (idx >= 0) inMemoryWholesale.splice(idx, 1);
    res.json({ ok: true, deleted: id, storage: 'in-memory' });
  })
);

// GET /api/cms (Read site content from PostgreSQL site_content table)
app.get(
  '/api/cms',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT key, data FROM site_content');
        if (rows.rows && rows.rows.length) {
          const result = {};
          rows.rows.forEach((r) => {
            result[r.key] = r.data;
          });
          return res.json(result);
        }
      } catch (err) {
        console.warn('PostgreSQL CMS query notice:', err.message);
      }
    }
    res.json(inMemoryCms);
  })
);

// POST /api/cms (Save site content to PostgreSQL site_content table)
app.post(
  '/api/cms',
  wrap(async (req, res) => {
    const incoming = req.body;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return res.status(400).json({ error: 'Invalid CMS payload' });
    }

    Object.assign(inMemoryCms, incoming);

    if (isDbConnected) {
      try {
        for (const [key, data] of Object.entries(incoming)) {
          await pool.query(
            `INSERT INTO site_content (key, title, data, updated_at)
             VALUES ($1, $2, $3, NOW())
             ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
            [key, key.toUpperCase() + ' Settings', JSON.stringify(data)]
          );
        }
      } catch (err) {
        console.warn('PostgreSQL CMS sync notice:', err.message);
      }
    }

    res.json({ ok: true, cms: inMemoryCms, storage: 'postgresql' });
  })
);

// GET /api/blogs
app.get(
  '/api/blogs',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT * FROM blogs ORDER BY created_at DESC');
        return res.json({ blogs: rows.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL blogs query notice:', err.message);
      }
    }
    res.json({ blogs: [], storage: 'local' });
  })
);

// POST /api/blogs
app.post(
  '/api/blogs',
  wrap(async (req, res) => {
    const b = req.body || {};
    const id = b.id || ('blog_' + Date.now());
    const slug =
      b.slug ||
      String(b.title || '')
        .toLowerCase()
        .trim()
        .replace(/[\s\W-]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      ('post-' + Date.now());

    if (isDbConnected) {
      try {
        await pool.query(
          `INSERT INTO blogs (id, slug, title, category, date_label, read_time, img, excerpt, content, published, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
           ON CONFLICT (slug) DO UPDATE SET
             title = EXCLUDED.title,
             category = EXCLUDED.category,
             date_label = EXCLUDED.date_label,
             read_time = EXCLUDED.read_time,
             img = EXCLUDED.img,
             excerpt = EXCLUDED.excerpt,
             content = EXCLUDED.content,
             published = EXCLUDED.published,
             updated_at = NOW()`,
          [
            id,
            slug,
            b.title || 'Untitled Post',
            b.category || 'Buying Guide',
            b.date_label || b.date || 'January 2026',
            b.read_time || b.readTime || '4 min read',
            b.img || '',
            b.excerpt || '',
            b.content || '',
            b.published !== false
          ]
        );
        return res.json({ ok: true, id, slug, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL save blog error:', err.message);
      }
    }
    res.json({ ok: true, id, slug, storage: 'local' });
  })
);

// DELETE /api/blogs/:id
app.delete(
  '/api/blogs/:id',
  wrap(async (req, res) => {
    const { id } = req.params;
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM blogs WHERE id = $1 OR slug = $1', [id]);
      } catch (err) {
        console.warn('PostgreSQL delete blog error:', err.message);
      }
    }
    res.json({ ok: true });
  })
);

// GET /api/contacts (Admin inquiries list)
app.get(
  '/api/contacts',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT * FROM contacts ORDER BY created_at DESC LIMIT 200');
        return res.json({ contacts: rows.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL contacts query notice:', err.message);
      }
    }
    res.json({ contacts: inMemoryContacts, storage: 'in-memory' });
  })
);

// GET /api/wholesale (Admin wholesale applications list)
app.get(
  '/api/wholesale',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT * FROM wholesale_applications ORDER BY created_at DESC LIMIT 200');
        return res.json({ applications: rows.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL wholesale applications query notice:', err.message);
      }
    }
    res.json({ applications: inMemoryWholesale, storage: 'in-memory' });
  })
);

// GET /api/discounts (Promotions from PostgreSQL)
app.get(
  '/api/discounts',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT * FROM category_discounts ORDER BY created_at DESC');
        const normalized = rows.rows.map((r) => ({
          id: r.id,
          title: r.title,
          categories: Array.isArray(r.categories) ? r.categories : ['all'],
          category: Array.isArray(r.categories) ? r.categories.join(', ') : 'all',
          type: r.type === 'flat' ? 'flat' : 'percent',
          value: Number(r.value || 0),
          active: r.active !== false,
          createdAt: r.created_at
        }));
        return res.json({ discounts: normalized, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL discounts query notice:', err.message);
      }
    }
    res.json({ discounts: [], storage: 'local' });
  })
);

// POST /api/discounts
app.post(
  '/api/discounts',
  wrap(async (req, res) => {
    const d = req.body || {};
    const id = d.id || ('disc_' + Date.now());
    const cats = Array.isArray(d.categories) ? d.categories : [d.category || 'all'];
    if (isDbConnected) {
      try {
        await pool.query(
          `INSERT INTO category_discounts (id, title, categories, type, value, active, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (id) DO UPDATE SET
             title = EXCLUDED.title,
             categories = EXCLUDED.categories,
             type = EXCLUDED.type,
             value = EXCLUDED.value,
             active = EXCLUDED.active`,
          [id, d.title || 'Promotion', cats, d.type || 'percent', Number(d.value || 0), d.active !== false]
        );
        return res.json({ ok: true, id, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL save discount error:', err.message);
      }
    }
    res.json({ ok: true, id, storage: 'local' });
  })
);

// DELETE /api/discounts/:id
app.delete(
  '/api/discounts/:id',
  wrap(async (req, res) => {
    const { id } = req.params;
    if (isDbConnected) {
      try {
        await pool.query('DELETE FROM category_discounts WHERE id = $1', [id]);
      } catch (err) {
        console.warn('PostgreSQL delete discount error:', err.message);
      }
    }
    res.json({ ok: true });
  })
);

// GET /api/navigation (Navbar megamenu from PostgreSQL)
app.get(
  '/api/navigation',
  wrap(async (req, res) => {
    if (isDbConnected) {
      try {
        const rows = await pool.query('SELECT * FROM navigation_items WHERE is_active = TRUE ORDER BY menu_section, sort_order ASC');
        return res.json({ items: rows.rows, storage: 'postgresql' });
      } catch (err) {
        console.warn('PostgreSQL navigation query notice:', err.message);
      }
    }
    res.json({ items: [], storage: 'local' });
  })
);

// POST /api/navigation
app.post(
  '/api/navigation',
  wrap(async (req, res) => {
    const { items } = req.body || {};
    if (isDbConnected && Array.isArray(items)) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('TRUNCATE navigation_items RESTART IDENTITY');
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          await client.query(
            `INSERT INTO navigation_items (menu_section, label, url, sort_order, is_active)
             VALUES ($1, $2, $3, $4, $5)`,
            [item.menu_section || 'brands', item.label, item.url || item.path || item.to, i + 1, item.is_active !== false]
          );
        }
        await client.query('COMMIT');
        return res.json({ ok: true, count: items.length, storage: 'postgresql' });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => { });
        console.warn('PostgreSQL navigation save error:', err.message);
      } finally {
        client.release();
      }
    }
    res.json({ ok: true });
  })
);

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log('Perfume Zone API running on port ' + PORT));
