import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../');

const sqlPath = path.join(rootDir, 'perfumezone_database_complete.sql');
const sqlContent = fs.readFileSync(sqlPath, 'utf8');

const txtHeader = `================================================================================
PERFUME ZONE UK — POSTGRESQL RELATIONAL DATABASE COMPLETE DOCUMENTATION
================================================================================
Database Name: perfumezone
Character Encoding: UTF8
Engine: PostgreSQL 14 / 15 / 16 / 17
Storefront URL: https://perfumezone.uk
Password Encryption: Bcrypt Salted Hashes (Cost Factor 10)
Generated Date: 2026-12-01
================================================================================

TABLE OF CONTENTS:
--------------------------------------------------------------------------------
1. EXECUTIVE ARCHITECTURAL OVERVIEW
2. DATABASE SETUP GUIDE (PGADMIN 4 & COMMAND LINE)
3. RELATIONAL SCHEMA SUMMARY (14 TABLES)
4. ENVIRONMENT (.ENV) CONFIGURATION GUIDE
5. COMPLETE SQL SCRIPT (EXTENSIONS, DDL TABLES, INDEXES & DATA INSERTS)
6. VERIFICATION QUERIES
================================================================================


1. EXECUTIVE ARCHITECTURAL OVERVIEW
--------------------------------------------------------------------------------
Perfume Zone UK has been structured into a production-grade relational database
(3NF normalization). All legacy file stores (JSON files) are replaced by this
PostgreSQL architecture:

• Passwords Encrypted: Admin and customer passwords are saved as salted
  bcrypt hashes. Plaintext passwords are never stored in the database.
• Relational Integrity: Strict Foreign Keys with ON DELETE CASCADE and ON DELETE
  SET NULL prevent orphaned records.
• High-Speed Indexing: B-Tree indexes on search handles, lowercase emails,
  order statuses, prices, and timestamp desc sorting.
• Automated Auditing: A database trigger (set_updated_at) automatically updates
  the updated_at timestamp whenever any row is modified.


2. DATABASE SETUP GUIDE
--------------------------------------------------------------------------------
OPTION A: Using pgAdmin 4 (GUI)
1. Open pgAdmin 4 and connect to your local PostgreSQL server.
2. In the left panel, right-click 'Databases' -> 'Create' -> 'Database...'.
3. Set Database Name to: perfumezone
4. Click 'Save'.
5. Right-click on the newly created 'perfumezone' database -> Select 'Query Tool'.
6. Copy all the SQL code from Section 5 below and paste it into the Query Tool.
7. Click the 'Execute / Run' button (or press F5 on your keyboard).
8. All tables, indexes, triggers, and seed records will be created in seconds.

OPTION B: Using Command Line (psql / PowerShell)
1. Open PowerShell or Command Prompt.
2. Run:
   psql -U postgres -c "CREATE DATABASE perfumezone;"
3. Then execute the complete SQL script file:
   psql -U postgres -d perfumezone -f "perfumezone_database_complete.sql"


3. RELATIONAL SCHEMA SUMMARY (14 TABLES)
--------------------------------------------------------------------------------
1. collections          - Fragrance categories, genders, formats & brand collections
2. products             - All 24 authentic luxury Arabian perfumes & flacons
3. product_collections  - Many-to-many junction table linking products to collections
4. users                - Administrator & customer accounts with encrypted passwords
5. orders               - Customer orders, shipping details, tracking & statuses
6. order_items          - Normalized individual line items linked to orders
7. blogs                - Fragrance Insights editorial articles & cover photos
8. cms_pages            - Static content pages (About Us, Southampton Boutique, FAQs)
9. site_content         - Storefront banners, promo codes, announcements & popup
10. navigation_items    - Customizable navbar megamenu brand & gender dropdowns
11. category_discounts  - Promotions engine for percentage and flat off sales
12. subscribers         - VIP Newsletter Circle emails & sources
13. contacts            - Customer inquiry messages & contact submissions
14. wholesale_applications - B2B trade account applications & merchant inquiries


4. ENVIRONMENT (.ENV) CONFIGURATION GUIDE
--------------------------------------------------------------------------------
Once your database is created, update your server/.env file with your credentials:

PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRES_PASSWORD_HERE
DB_NAME=perfumezone
DB_SSL=false


================================================================================
5. COMPLETE SQL SCRIPT (EXTENSIONS, DDL TABLES, INDEXES & DATA INSERTS)
================================================================================

`;

const fullText = txtHeader + sqlContent;

const outPath1 = path.join(rootDir, 'PerfumeZone_PostgreSQL_Database_Documentation.txt');
const outPath2 = path.join(rootDir, 'server/PerfumeZone_PostgreSQL_Database_Documentation.txt');

fs.writeFileSync(outPath1, fullText, 'utf8');
fs.writeFileSync(outPath2, fullText, 'utf8');

console.log('✅ Generated text file successfully!');
console.log('Path 1:', outPath1, 'Size:', (fs.statSync(outPath1).size / 1024).toFixed(1), 'KB');
console.log('Path 2:', outPath2, 'Size:', (fs.statSync(outPath2).size / 1024).toFixed(1), 'KB');
