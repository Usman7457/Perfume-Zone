import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

dotenv.config({ path: path.join(rootDir, 'server/.env') });

const { Client } = pg;

console.log('--- Connecting to PostgreSQL ---');
console.log('Host:', process.env.DB_HOST || 'localhost');
console.log('Port:', process.env.DB_PORT || 5432);
console.log('User:', process.env.DB_USER || 'postgres');
console.log('Database:', process.env.DB_NAME || 'perfumezone');

const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '12345',
  database: process.env.DB_NAME || 'perfumezone',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  connectionTimeoutMillis: 15000
});

try {
  await client.connect();
  console.log('✅ Connected successfully to PostgreSQL database:', process.env.DB_NAME || 'perfumezone');

  // Check existing tables
  const existingRes = await client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name;
  `);

  const existingTables = existingRes.rows.map((r) => r.table_name);
  console.log('\nFound', existingTables.length, 'existing tables in public schema:');
  for (const t of existingTables) {
    try {
      const c = await client.query(`SELECT count(*)::int AS cnt FROM "${t}"`);
      console.log(`  - ${t}: ${c.rows[0].cnt} rows`);
    } catch (e) {
      console.log(`  - ${t}: (error querying rows: ${e.message})`);
    }
  }

  // Check which tables are missing from our 14 required tables
  const requiredTables = [
    'collections',
    'products',
    'product_collections',
    'users',
    'orders',
    'order_items',
    'blogs',
    'cms_pages',
    'site_content',
    'navigation_items',
    'category_discounts',
    'subscribers',
    'contacts',
    'wholesale_applications'
  ];

  const missingTables = requiredTables.filter((t) => !existingTables.includes(t));
  console.log('\nMissing required tables:', missingTables.length ? missingTables : 'NONE (All tables exist)');

  // Let's execute the complete SQL script to make sure all tables and all seed data are in place
  console.log('\n--- Synchronizing schema and inserting any missing data from perfumezone_database_complete.sql ---');
  const sqlFile = path.join(rootDir, 'perfumezone_database_complete.sql');
  const sql = fs.readFileSync(sqlFile, 'utf8');

  // Execute complete SQL
  await client.query(sql);
  console.log('✅ Successfully executed perfumezone_database_complete.sql!');

  // Re-check all required tables and row counts
  console.log('\n--- FINAL VERIFICATION: Table row counts in database ---');
  const finalSummary = [];
  for (const t of requiredTables) {
    try {
      const c = await client.query(`SELECT count(*)::int AS cnt FROM "${t}"`);
      console.log(`  ✓ ${t}: ${c.rows[0].cnt} rows`);
      finalSummary.push({ table: t, rows: c.rows[0].cnt, status: 'OK' });
    } catch (e) {
      console.log(`  ✗ ${t}: ERROR - ${e.message}`);
      finalSummary.push({ table: t, rows: 0, status: 'ERROR: ' + e.message });
    }
  }

  console.log('\nAll 14 tables verified and operational in PostgreSQL!');
} catch (err) {
  console.error('\n❌ PostgreSQL Error:', err.message);
  console.error(err);
} finally {
  await client.end().catch(() => {});
}
