import pg from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '12345',
  database: process.env.DB_NAME || 'perfumezone',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: 15000
});

async function runTests() {
  console.log('--- Verifying Database Connection and Queries ---');
  const client = await pool.connect();
  try {
    // 1. Health & Connection
    const ping = await client.query('SELECT current_database(), current_user, version()');
    console.log('✓ Connected to DB:', ping.rows[0].current_database, 'as user:', ping.rows[0].current_user);

    // 2. Products table
    const productsRes = await client.query('SELECT COUNT(*)::int AS count FROM products');
    console.log('✓ Products table rows:', productsRes.rows[0].count);

    // 3. Collections table
    const collectionsRes = await client.query('SELECT COUNT(*)::int AS count FROM collections');
    console.log('✓ Collections table rows:', collectionsRes.rows[0].count);

    // 4. Product collections relation
    const pcRes = await client.query('SELECT COUNT(*)::int AS count FROM product_collections');
    console.log('✓ Product-Collection relations:', pcRes.rows[0].count);

    // 5. Orders table
    const ordersRes = await client.query('SELECT COUNT(*)::int AS count FROM orders');
    console.log('✓ Orders table rows:', ordersRes.rows[0].count);

    // 6. Order items table
    const orderItemsRes = await client.query('SELECT COUNT(*)::int AS count FROM order_items');
    console.log('✓ Order Items table rows:', orderItemsRes.rows[0].count);

    // 7. Users table & authentication check
    const usersRes = await client.query('SELECT id, email, role, password_hash FROM users ORDER BY id ASC');
    console.log('✓ Users table count:', usersRes.rows.length);
    for (const u of usersRes.rows) {
      let passOk = false;
      if (u.email === 'admin@perfumezone.uk') passOk = bcrypt.compareSync('Admin@123', u.password_hash);
      else if (u.email === 'demo@perfumezone.uk') passOk = bcrypt.compareSync('Customer@123', u.password_hash);
      else if (u.email === 'sarah@perfumezone.uk') passOk = bcrypt.compareSync('Sarah@123', u.password_hash);
      console.log(`   User: ${u.email} (${u.role}) - Bcrypt Password Hash valid: ${passOk}`);
    }

    // 8. Blogs table
    const blogsRes = await client.query('SELECT COUNT(*)::int AS count FROM blogs');
    console.log('✓ Blogs table rows:', blogsRes.rows[0].count);

    // 9. Subscribers table
    const subsRes = await client.query('SELECT COUNT(*)::int AS count FROM subscribers');
    console.log('✓ Subscribers table rows:', subsRes.rows[0].count);

    // 10. Site content (CMS) table
    const cmsRes = await client.query('SELECT key FROM site_content');
    console.log('✓ Site Content (CMS) keys:', cmsRes.rows.map(r => r.key).join(', '));

    // 11. Navigation items table
    const navRes = await client.query('SELECT COUNT(*)::int AS count FROM navigation_items');
    console.log('✓ Navigation items count:', navRes.rows[0].count);

    // 12. Category discounts table
    const discountsRes = await client.query('SELECT COUNT(*)::int AS count FROM category_discounts');
    console.log('✓ Category discounts count:', discountsRes.rows[0].count);

    // 13. Contacts table
    const contactsRes = await client.query('SELECT COUNT(*)::int AS count FROM contacts');
    console.log('✓ Customer inquiries count:', contactsRes.rows[0].count);

    // 14. Wholesale applications table
    const wholesaleRes = await client.query('SELECT COUNT(*)::int AS count FROM wholesale_applications');
    console.log('✓ Wholesale applications count:', wholesaleRes.rows[0].count);

    console.log('\nAll 14 tables verified working directly with PostgreSQL!');
  } finally {
    client.release();
    await pool.end();
  }
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
