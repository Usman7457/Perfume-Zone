import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { saveImportedProducts, getCustomProducts, clearCustomProducts, money } from '../api.js';
import { UploadIcon, CheckIcon, TrashIcon } from '../components/Icons.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';

export default function ImportProducts({ embedded = false }) {
  const [file, setFile] = useState(null);
  const [parsedRows, setParsedRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [replaceMode, setReplaceMode] = useState(false);
  const [existingCount, setExistingCount] = useState(() => getCustomProducts().length);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Helper to slugify handle
  const slugify = (text = '') =>
    text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/[\s\W-]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const CATEGORY_SYNONYMS = {
    // Genders
    'for-him': 'for-him',
    'him': 'for-him',
    'men': 'for-him',
    'mens': 'for-him',
    "men's": 'for-him',
    'male': 'for-him',

    'for-her': 'for-her',
    'her': 'for-her',
    'women': 'for-her',
    'womens': 'for-her',
    "women's": 'for-her',
    'female': 'for-her',
    'ladies': 'for-her',

    'unisex': 'unisex-perfume',
    'unisex-perfume': 'unisex-perfume',
    'unisex-fragrance': 'unisex-perfume',
    'unisex-fragrances': 'unisex-perfume',

    // Curations
    'new-releases': 'new-releases',
    'new-release': 'new-releases',
    'new-in': 'new-releases',
    'new': 'new-releases',
    'latest': 'new-releases',
    'arrivals': 'new-releases',

    'best-sellers': 'best-sellers',
    'best-seller': 'best-sellers',
    'bestsellers': 'best-sellers',
    'bestseller': 'best-sellers',
    'trending': 'best-sellers',
    'popular': 'best-sellers',

    'sale': 'sale',
    'clearance': 'sale',
    'last-chance': 'sale',
    'discount': 'sale',
    'offers': 'sale',

    // Product Types & Formats
    'oils': 'oils',
    'oil': 'oils',
    'perfume-oils': 'perfume-oils',
    'perfume-oil': 'perfume-oils',
    'attar': 'perfume-oils',
    'attars': 'perfume-oils',
    'concentrated-oil': 'perfume-oils',
    'concentrated-oils': 'perfume-oils',

    'fragrance-sets': 'fragrance-sets',
    'fragrance-set': 'fragrance-sets',
    'gift-sets': 'fragrance-sets',
    'gift-set': 'fragrance-sets',
    'discovery-sets': 'fragrance-sets',
    'discovery-set': 'fragrance-sets',
    'sets': 'fragrance-sets',

    'deodorants': 'deodorants',
    'deodorant': 'deodorants',
    'body-sprays': 'deodorants',
    'body-spray': 'deodorants',

    'air-freshners': 'air-freshners',
    'air-fresheners': 'air-freshners',
    'air-freshener': 'air-freshners',
    'air-freshner': 'air-freshners',
    'room-spray': 'air-freshners',
    'room-sprays': 'air-freshners',
    'room-freshener': 'air-freshners',

    // Fragrance Families & Accords
    'oud': 'oud-1',
    'oud-1': 'oud-1',
    'agarwood': 'oud-1',
    'amber': 'amber',
    'gourmand': 'gourmand',
    'vanilla': 'gourmand',
    'woody': 'woody',
    'woods': 'woody',
    'fruity': 'fruity-1',
    'fruity-1': 'fruity-1',
    'citrus': 'fruity-1',
    'floral': 'floral',
    'flowers': 'floral',
    'rose': 'floral',
    'extrait': 'extrait-de-parfum',
    'extrait-de-parfum': 'extrait-de-parfum',
    'pure-perfume': 'extrait-de-parfum',

    // Occasions / Seasons
    'summer': 'summer-fragrances',
    'summer-fragrances': 'summer-fragrances',
    'spring': 'spring-collection',
    'spring-collection': 'spring-collection',
    'autumn': 'autumn',
    'winter': 'winter',
    'everyday': 'everyday-fragrances',
    'everyday-fragrances': 'everyday-fragrances',
    'evening': 'evening-fragrances',
    'evening-fragrances': 'evening-fragrances'
  };

  const normalizeCategoryString = (rawInput, brand = '') => {
    const matched = new Set();

    if (rawInput) {
      const rawParts = String(rawInput)
        .split(/[,|;/]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      for (const part of rawParts) {
        const slug = part.replace(/[\s\xa0_]+/g, '-').replace(/[^a-z0-9-]/g, '');
        if (!slug) continue;
        if (CATEGORY_SYNONYMS[slug]) {
          matched.add(CATEGORY_SYNONYMS[slug]);
        } else {
          matched.add(slug);
        }
      }
    }

    if (brand) {
      const brandSlug = brand.toLowerCase().trim().replace(/[\s\xa0_]+/g, '-').replace(/[^a-z0-9-]/g, '');
      if (brandSlug) {
        matched.add(brandSlug);
      }
    }

    matched.add('all');

    if (!matched.has('for-him') && !matched.has('for-her') && !matched.has('unisex-perfume')) {
      matched.add('unisex-perfume');
    }

    return Array.from(matched).join('|');
  };

  const handleFileUpload = (e) => {
    const uploaded = e.target.files?.[0];
    if (!uploaded) return;
    processFile(uploaded);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) processFile(dropped);
  };

  const processFile = (f) => {
    setError('');
    setSuccess('');
    setFile(f);
    setLoading(true);

    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsName = wb.SheetNames[0];
        const ws = wb.Sheets[wsName];
        const data = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (!data || data.length === 0) {
          setError('No data rows found in the uploaded spreadsheet.');
          setLoading(false);
          return;
        }

        // Map columns flexibly
        const normalized = data.map((row, idx) => {
          const keys = Object.keys(row);
          const findVal = (...fieldNames) => {
            const foundKey = keys.find((k) =>
              fieldNames.some((fn) => k.toLowerCase().replace(/[\s_-]/g, '') === fn.toLowerCase().replace(/[\s_-]/g, ''))
            );
            return foundKey ? row[foundKey] : '';
          };

          const title = findVal('title', 'producttitle', 'name', 'productname', 'item') || `Perfume Product ${idx + 1}`;
          let handle = findVal('handle', 'slug', 'sku', 'producthandle');
          if (!handle) handle = slugify(title) || `perfume-${idx + 1}`;

          const brand = findVal('brand', 'vendor', 'designer', 'maker') || 'Perfume Zone';
          const priceRaw = findVal('price', 'cost', 'unitprice', 'saleprice') || 0;
          const price = parseFloat(String(priceRaw).replace(/[^0-9.]/g, '')) || 0;

          const compareRaw = findVal('compare_at_price', 'compareatprice', 'regularprice', 'retailprice', 'msrp', 'rrp');
          const compare_at_price = compareRaw ? parseFloat(String(compareRaw).replace(/[^0-9.]/g, '')) : null;

          const rawImage1 = findVal('image_url', 'imageurl', 'image_url_1', 'imageurl1', 'image1', 'image', 'photo', 'mainimage', 'primaryimage', 'pic', 'img');
          const rawImage2 = findVal('image_url_2', 'imageurl2', 'image2', 'secondaryimage', 'alternateimage', 'backimage', 'boximage', 'photo2');
          const description = findVal('description', 'desc', 'details', 'body') || 'Luxurious fragrance crafted for lasting elegance.';
          const size = findVal('size', 'volume', 'bottle', 'variant') || '100ml Eau De Parfum';
          const rawCategory = findVal('category', 'categories', 'collection', 'collections', 'tags', 'department', 'type', 'productcategory');
          const collections = normalizeCategoryString(rawCategory, brand);

          const parseNotesCell = (val) =>
            String(val || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
          const rawTopNotes = findVal('topnotes', 'topnote', 'top');
          const rawHeartNotes = findVal('heartnotes', 'heartnote', 'middlenotes', 'middlenote', 'heart', 'middle');
          const rawBaseNotes = findVal('basenotes', 'basenote', 'base');

          return {
            id: Date.now() + idx,
            handle,
            title,
            brand,
            price,
            compare_at_price,
            image_url: String(rawImage1 || '').trim(),
            image_url_2: String(rawImage2 || '').trim(),
            description,
            size,
            collections,
            notes: {
              top: parseNotesCell(rawTopNotes),
              middle: parseNotesCell(rawHeartNotes),
              base: parseNotesCell(rawBaseNotes)
            },
            in_stock: 1
          };
        });

        setParsedRows(normalized);
        setLoading(false);
      } catch (err) {
        console.error(err);
        setError('Failed to parse spreadsheet. Please ensure it is a valid .xlsx, .xls, or .csv file.');
        setLoading(false);
      }
    };

    reader.onerror = () => {
      setError('Could not read the file.');
      setLoading(false);
    };

    reader.readAsBinaryString(f);
  };

  const handleSaveToStore = async () => {
    if (!parsedRows.length) return;
    setLoading(true);
    const res = await saveImportedProducts(parsedRows, replaceMode);
    setLoading(false);
    setSuccess(`Successfully imported ${parsedRows.length} products to Perfume Zone!`);
    setExistingCount(res.length);
  };

  const handleClearCustom = () => {
    setConfirmResetOpen(true);
  };

  const handleConfirmReset = () => {
    clearCustomProducts();
    setExistingCount(0);
    setSuccess('Custom products cleared. Reverted to standard catalog.');
    setConfirmResetOpen(false);
  };

  const downloadSampleTemplate = () => {
    const sampleData = [
      {
        Handle: 'lattafa-khamrah-qahwa',
        Title: 'Lattafa Khamrah Qahwa Edition',
        Brand: 'Lattafa',
        Price: 48.00,
        Compare_At_Price: 60.00,
        Category: 'unisex-perfume, new-releases, best-sellers',
        Image_URL: 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
        Image_URL_2: 'https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=800&q=80',
        Size: '100ml Eau De Parfum',
        'Top Notes': 'Cinnamon, Cardamom, Ginger',
        'Heart Notes': 'Praline, Candied Fruits, White Flowers',
        'Base Notes': 'Roasted Coffee, Vanilla, Tonka Bean, Benzoin',
        Description: 'An intoxicating blend of cardamom, roasted Arabica coffee, ginger, sweet candied pralines, and benzoin.'
      },
      {
        Handle: 'afnan-supremacy-not-only-intense',
        Title: 'Afnan Supremacy Not Only Intense',
        Brand: 'Afnan',
        Price: 55.00,
        Compare_At_Price: 70.00,
        Category: 'for-him, best-sellers',
        Image_URL: 'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
        Image_URL_2: 'https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=80',
        Size: '100ml Extrait De Parfum',
        'Top Notes': 'Blackcurrant, Bergamot, Apple',
        'Heart Notes': 'Oakmoss, Patchouli, Lavender',
        'Base Notes': 'Ambergris, Musk, Saffron',
        Description: 'Fresh bergamot, crisp apple and blackcurrant transitioning into rich oakmoss, musk and patchouli.'
      },
      {
        Handle: 'rasasi-hawas-for-her',
        Title: 'Rasasi Hawas For Her',
        Brand: 'Rasasi',
        Price: 52.00,
        Compare_At_Price: 65.00,
        Category: 'for-her, new-releases',
        Image_URL: 'https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=80',
        Image_URL_2: 'https://images.unsplash.com/photo-1616949755610-8c9bbc08f138?auto=format&fit=crop&w=800&q=80',
        Size: '100ml Eau De Parfum',
        'Top Notes': 'Apple, Grapefruit, Pomegranate',
        'Heart Notes': 'Jasmine Sambac, Iris, Citrus Blossom',
        'Base Notes': 'Patchouli, Vetiver, Praline',
        Description: 'Enchanting pomegranate, jasmine sambac, and iris with warm praline and patchouli base.'
      },
      {
        Handle: 'swiss-arabian-shaghaf-oud-attar',
        Title: 'Swiss Arabian Shaghaf Oud Concentrated Oil',
        Brand: 'Swiss Arabian',
        Price: 34.00,
        Compare_At_Price: 42.00,
        Category: 'perfume-oils, unisex-perfume',
        Image_URL: 'https://images.unsplash.com/photo-1595425970377-c9703cf48b6d?auto=format&fit=crop&w=800&q=80',
        Image_URL_2: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
        Size: '12ml Concentrated Oil (Attar)',
        'Top Notes': 'Saffron',
        'Heart Notes': 'Damask Rose, Agarwood (Oud)',
        'Base Notes': 'Praline, Vanilla, Oud',
        Description: 'Pure agarwood oud and precious saffron enveloped in delicate rose and praline sweetness.'
      },
      {
        Handle: 'armaf-club-de-nuit-discovery-set',
        Title: 'Armaf Club De Nuit Discovery Gift Set',
        Brand: 'Armaf',
        Price: 65.00,
        Compare_At_Price: 85.00,
        Category: 'fragrance-sets, for-him, best-sellers',
        Image_URL: 'https://images.unsplash.com/photo-1563178406-4cdc2923acbc?auto=format&fit=crop&w=800&q=80',
        Image_URL_2: 'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
        Size: '3 x 30ml Luxury Set',
        'Top Notes': 'Lemon, Pineapple, Bergamot, Blackcurrant',
        'Heart Notes': 'Birch, Jasmine, Rose',
        'Base Notes': 'Musk, Ambergris, Patchouli, Vanilla',
        Description: 'Iconic trio featuring Intense Man, Sillage, and Milestone in luxury travel presentation.'
      }
    ];

    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    XLSX.writeFile(wb, 'perfumezone_products_template.xlsx');
  };

  return (
    <div className={embedded ? "import-page embedded-dash" : "container import-page"}>
      <header className="import-header" style={embedded ? { textAlign: 'left', marginBottom: 20 } : undefined}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            {embedded && <span className="eyebrow">Inventory Catalog Automation</span>}
            <h1 style={embedded ? { fontSize: '1.65rem', margin: '4px 0 6px' } : undefined}>Import Products from Excel / CSV</h1>
            <p className="muted" style={{ margin: 0 }}>
              Easily upload your product inventory spreadsheet into <strong>perfumezone.uk</strong>. Supports <code>.xlsx</code>, <code>.xls</code>, and <code>.csv</code> files.
            </p>
          </div>
          {embedded && (
            <Link to="/admin/products" className="btn ghost btn-sm">
              ← Back to Catalog CMS
            </Link>
          )}
        </div>
      </header>

      {/* Action / Help banner */}
      <div className="import-actions-bar">
        <button
          type="button"
          className="btn ghost download-template-btn"
          onClick={downloadSampleTemplate}
        >
          ⬇ Download Sample Excel Template (.xlsx)
        </button>

        {existingCount > 0 && (
          <button
            type="button"
            className="btn ghost clear-products-btn"
            onClick={handleClearCustom}
          >
            <TrashIcon /> Reset Custom Products ({existingCount})
          </button>
        )}
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        className="upload-dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <div className="dropzone-icon">
          <UploadIcon />
        </div>
        <h3>Select or Drag & Drop your Excel file here</h3>
        <p className="muted">
          Supported formats: Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv)
        </p>
        <label className="btn upload-file-label">
          Browse File
          <input
            type="file"
            accept=".xlsx, .xls, .csv"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
          />
        </label>
        {file && <div className="selected-file-info">Selected file: <strong>{file.name}</strong></div>}
      </div>

      {loading && <p className="import-loading-text">Parsing spreadsheet rows...</p>}
      {error && <div className="import-error-banner">{error}</div>}
      {success && (
        <div className="import-success-banner">
          <CheckIcon />
          <div>
            <strong>{success}</strong>
            <div className="import-success-links" style={{ display: 'flex', gap: 14, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {embedded && (
                <Link to="/admin/products" className="btn btn-sm">
                  View in Products Catalog →
                </Link>
              )}
              <Link to="/collections/all" className="link">View All Products in Store →</Link>
            </div>
          </div>
        </div>
      )}

      {/* Parsed Preview Table */}
      {parsedRows.length > 0 && (
        <div className="import-preview-section">
          <div className="preview-header-row">
            <div>
              <h2>Products Preview ({parsedRows.length} items found)</h2>
              <p className="muted">Review the detected columns and values below before importing into the store.</p>
            </div>

            <div className="import-controls">
              <label className="replace-toggle-label">
                <input
                  type="checkbox"
                  checked={replaceMode}
                  onChange={(e) => setReplaceMode(e.target.checked)}
                />
                <span>Replace all previous custom products</span>
              </label>

              <button
                type="button"
                className="btn primary-import-btn"
                onClick={handleSaveToStore}
              >
                Save &amp; Import {parsedRows.length} Products to Website
              </button>
            </div>
          </div>

          <div className="table-responsive">
            <table className="import-preview-table">
              <thead>
                <tr>
                  <th>Images (1 &amp; 2)</th>
                  <th>Title</th>
                  <th>Brand</th>
                  <th>Price</th>
                  <th>Compare At</th>
                  <th>Size</th>
                  <th>Top Notes</th>
                  <th>Heart Notes</th>
                  <th>Base Notes</th>
                  <th>Category / Collections</th>
                  <th>Handle</th>
                </tr>
              </thead>
              <tbody>
                {parsedRows.slice(0, 50).map((r, idx) => (
                  <tr key={idx}>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <div className="table-thumb" title={r.image_url ? 'Primary Image (Image_URL)' : 'No Image 1'}>
                          {r.image_url ? (
                            <img src={r.image_url} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                          ) : (
                            <div className="ph" title="No URL (Upload via admin panel)" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: '#d4af37', textAlign: 'center', padding: 2 }}>
                              📷 1
                            </div>
                          )}
                        </div>
                        {r.image_url_2 && (
                          <div className="table-thumb" title="Secondary Image (Image_URL_2)" style={{ opacity: 0.85 }}>
                            <img src={r.image_url_2} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                          </div>
                        )}
                      </div>
                    </td>
                    <td><strong>{r.title}</strong></td>
                    <td>{r.brand}</td>
                    <td><strong>{money(r.price)}</strong></td>
                    <td>{r.compare_at_price ? money(r.compare_at_price) : '—'}</td>
                    <td>{r.size}</td>
                    <td className="small">{(r.notes?.top || []).join(', ') || '—'}</td>
                    <td className="small">{(r.notes?.middle || []).join(', ') || '—'}</td>
                    <td className="small">{(r.notes?.base || []).join(', ') || '—'}</td>
                    <td>
                      <span className="collection-tags">
                        {r.collections.split('|').filter(Boolean).map((c) => (
                          <span key={c} className="col-pill">{c}</span>
                        ))}
                      </span>
                    </td>
                    <td><code>{r.handle}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsedRows.length > 50 && (
            <p className="muted preview-cutoff">Showing first 50 of {parsedRows.length} products.</p>
          )}
        </div>
      )}

      {/* Supported Columns Guide */}
      <section className="import-guide-section">
        <h3>Spreadsheet Column Headers Guide</h3>
        <p className="muted">The importer intelligently matches these columns from your Excel (.xlsx / .csv) file:</p>
        <div className="columns-grid">
          <div className="col-guide-card">
            <strong>Title / Name</strong>
            <span>Product name (e.g., Lattafa Khamrah Qahwa)</span>
          </div>
          <div className="col-guide-card">
            <strong>Brand / Vendor</strong>
            <span>Brand name (e.g., Lattafa, Afnan, Rasasi, Armaf, Swiss Arabian)</span>
          </div>
          <div className="col-guide-card">
            <strong>Price / Cost</strong>
            <span>Numeric selling price in GBP £ (e.g., 48.00)</span>
          </div>
          <div className="col-guide-card">
            <strong>Compare_At_Price</strong>
            <span>Original / RRP price for sale discount calculation (e.g., 60.00)</span>
          </div>
          <div className="col-guide-card" style={{ borderColor: 'var(--gold)', background: 'rgba(212, 175, 55, 0.06)' }}>
            <strong>Category / Collections</strong>
            <span>Comma or pipe-separated categories (e.g. <code>for-him, best-sellers</code> or <code>for-her, new-releases</code>). Automatically maps to store collections and product tags.</span>
          </div>
          <div className="col-guide-card" style={{ borderColor: 'var(--gold)', background: 'rgba(212, 175, 55, 0.06)' }}>
            <strong>Image_URL</strong>
            <span>Direct link to primary bottle photo (e.g., <code>https://...</code>). Can also be replaced via Admin file picker.</span>
          </div>
          <div className="col-guide-card" style={{ borderColor: 'var(--gold)', background: 'rgba(212, 175, 55, 0.06)' }}>
            <strong>Image_URL_2</strong>
            <span>Direct link to secondary / box / hover image (e.g., <code>https://...</code>).</span>
          </div>
          <div className="col-guide-card">
            <strong>Size</strong>
            <span>Bottle size / concentration (e.g., 100ml Eau De Parfum, 12ml Attar Oil)</span>
          </div>
          <div className="col-guide-card">
            <strong>Top Notes</strong>
            <span>Comma-separated opening notes (e.g., Bergamot, Saffron, Cardamom)</span>
          </div>
          <div className="col-guide-card">
            <strong>Heart Notes</strong>
            <span>Comma-separated middle/heart notes (e.g., Rose, Jasmine, Praline)</span>
          </div>
          <div className="col-guide-card">
            <strong>Base Notes</strong>
            <span>Comma-separated dry-down notes (e.g., Agarwood Oud, Amber, Musk)</span>
          </div>
          <div className="col-guide-card">
            <strong>Description</strong>
            <span>Fragrance story, notes, and sillage description</span>
          </div>
          <div className="col-guide-card">
            <strong>Handle / Slug</strong>
            <span>Optional URL slug. Auto-generated from Title if omitted.</span>
          </div>
        </div>

        {/* Categories Reference Directory */}
        <div className="categories-directory-card" style={{ marginTop: 24, padding: '24px 20px', background: '#141417', border: '1px solid #27272a', borderRadius: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
            <div>
              <h4 style={{ margin: 0, color: 'var(--gold)', fontSize: 16 }}>📋 Valid Category Slugs &amp; Collections Directory</h4>
              <p className="muted" style={{ margin: '4px 0 0 0', fontSize: 13 }}>
                Use any of these slugs in the <code>Category</code> column (separated by commas or pipes). Products will automatically map to their respective pages.
              </p>
            </div>
            <span style={{ fontSize: 12, padding: '4px 10px', background: 'rgba(212, 175, 55, 0.1)', color: 'var(--gold)', borderRadius: 20, border: '1px solid rgba(212, 175, 55, 0.25)' }}>
              Auto-Maps on Import
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 16 }}>
            {/* Target Genders */}
            <div style={{ background: '#1c1c20', padding: 14, borderRadius: 6, border: '1px solid #2e2e33' }}>
              <strong style={{ display: 'block', color: '#fff', fontSize: 13, marginBottom: 8 }}>🎯 Primary Audience / Genders</strong>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#a1a1aa', lineHeight: '1.8' }}>
                <li><code>for-him</code> — For Him / Men's Fragrances</li>
                <li><code>for-her</code> — For Her / Women's Fragrances</li>
                <li><code>unisex-perfume</code> — Unisex Fragrances</li>
              </ul>
            </div>

            {/* Curations */}
            <div style={{ background: '#1c1c20', padding: 14, borderRadius: 6, border: '1px solid #2e2e33' }}>
              <strong style={{ display: 'block', color: '#fff', fontSize: 13, marginBottom: 8 }}>⭐ Curations &amp; Store Highlights</strong>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#a1a1aa', lineHeight: '1.8' }}>
                <li><code>new-releases</code> — New Arrivals &amp; Season Launches</li>
                <li><code>best-sellers</code> — Top Trending &amp; Best Sellers</li>
                <li><code>sale</code> — Clearance &amp; Special Sale</li>
                <li><code>all</code> — All Fragrances (Auto-included)</li>
              </ul>
            </div>

            {/* Product Types */}
            <div style={{ background: '#1c1c20', padding: 14, borderRadius: 6, border: '1px solid #2e2e33' }}>
              <strong style={{ display: 'block', color: '#fff', fontSize: 13, marginBottom: 8 }}>🧴 Product Formats &amp; Types</strong>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#a1a1aa', lineHeight: '1.8' }}>
                <li><code>oils</code> — Oils</li>
                <li><code>perfume-oils</code> — Concentrated Perfume Oils (Attar)</li>
                <li><code>fragrance-sets</code> — Discovery &amp; Bespoke Gift Sets</li>
                <li><code>deodorants</code> — Luxury Perfumed Body Deodorants</li>
                <li><code>air-freshners</code> — Luxury Air &amp; Room Fresheners</li>
              </ul>
            </div>

            {/* Fragrance Families */}
            <div style={{ background: '#1c1c20', padding: 14, borderRadius: 6, border: '1px solid #2e2e33' }}>
              <strong style={{ display: 'block', color: '#fff', fontSize: 13, marginBottom: 8 }}>🌿 Fragrance Notes &amp; Families (Optional)</strong>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#a1a1aa', lineHeight: '1.8' }}>
                <li><code>oud-1</code> — Precious Oud &amp; Agarwood</li>
                <li><code>amber</code> — Warm Golden Amber Accords</li>
                <li><code>gourmand</code> — Sweet Vanilla, Caramel &amp; Tonka</li>
                <li><code>woody</code> — Noble Cedar, Sandalwood &amp; Vetiver</li>
                <li><code>floral</code> — Velvet Jasmine, Rose &amp; Iris</li>
                <li><code>fruity-1</code> — Crisp Citrus &amp; Fresh Fruits</li>
                <li><code>extrait-de-parfum</code> — Extrait De Parfum (Pure Perfume)</li>
              </ul>
            </div>
          </div>

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #27272a', fontSize: 12, color: '#71717a' }}>
            <strong style={{ color: '#d4af37' }}>Tip:</strong> Brand slugs (e.g. <code>lattafa</code>, <code>afnan</code>, <code>rasasi</code>, <code>armaf</code>, <code>swiss-arabian</code>, <code>al-haramain</code>, <code>paris-corner</code>, <code>zimaya</code>, <code>french-avenue</code>, <code>khadlaj</code>) are automatically mapped from the <strong>Brand</strong> column so you don't even need to type them manually into Category!
          </div>
        </div>
      </section>

      {/* Luxury Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmResetOpen}
        title="Reset Custom Products"
        itemName={`Custom Products (${existingCount})`}
        message="Are you sure you want to delete and reset"
        subtext="All custom imported products will be removed and the store will revert to the standard default catalog."
        confirmText="Reset Catalog"
        isDanger={true}
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
