import * as XLSX from 'xlsx';

/**
 * Generate formatted timestamp string for filenames: YYYY-MM-DD
 */
function getDateStamp() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Export Customer Orders to Microsoft Excel (.xlsx)
 */
export function exportOrdersExcel(orders = []) {
  if (!orders || !orders.length) {
    return { ok: false, error: 'No orders found to export.' };
  }

  const rows = orders.map((ord, idx) => {
    const shipping = ord.shippingAddress || {};
    const itemsList = Array.isArray(ord.items)
      ? ord.items.map((i) => `${i.title || 'Product'} (${i.size || '100ml'}) x${i.qty || 1}`).join('; ')
      : 'N/A';

    return {
      '#': idx + 1,
      'Order ID': ord.id,
      'Date': ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-GB') : '',
      'Customer Name': ord.customerName || `${shipping.firstName || ''} ${shipping.lastName || ''}`.trim() || 'Guest',
      'Email': ord.email || '',
      'Phone': shipping.phone || ord.phone || '',
      'Total Amount (£)': Number(ord.total || 0).toFixed(2),
      'Subtotal (£)': Number(ord.subtotal || 0).toFixed(2),
      'Shipping (£)': Number(ord.shippingCost || 0).toFixed(2),
      'Discount (£)': Number(ord.discount || 0).toFixed(2),
      'Currency': ord.currency || 'GBP',
      'Payment Method': ord.paymentPlatform || ord.paymentMethod || 'Card',
      'Payment Status': 'Authorized / Paid',
      'Fulfillment Status': ord.status || 'Confirmed',
      'Shipping Courier': ord.courier || 'Royal Mail Tracked 48',
      'Tracking Number': ord.trackingNumber || '',
      'Items Count': Array.isArray(ord.items) ? ord.items.reduce((s, i) => s + (Number(i.qty) || 1), 0) : 1,
      'Purchased Items': itemsList,
      'Delivery Address': shipping.address || '',
      'Apartment / Suite': shipping.apartment || '',
      'City': shipping.city || '',
      'Postcode': shipping.postcode || '',
      'Country': shipping.country || 'United Kingdom'
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);

  // Set friendly column widths
  ws['!cols'] = [
    { wch: 5 },  // #
    { wch: 14 }, // Order ID
    { wch: 20 }, // Date
    { wch: 22 }, // Customer Name
    { wch: 26 }, // Email
    { wch: 16 }, // Phone
    { wch: 16 }, // Total Amount
    { wch: 14 }, // Subtotal
    { wch: 14 }, // Shipping
    { wch: 14 }, // Discount
    { wch: 10 }, // Currency
    { wch: 18 }, // Payment Method
    { wch: 18 }, // Payment Status
    { wch: 18 }, // Fulfillment Status
    { wch: 22 }, // Courier
    { wch: 18 }, // Tracking
    { wch: 12 }, // Items Count
    { wch: 45 }, // Items List
    { wch: 28 }, // Address
    { wch: 18 }, // Apt
    { wch: 16 }, // City
    { wch: 12 }, // Postcode
    { wch: 16 }  // Country
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  XLSX.writeFile(wb, `perfumezone_orders_report_${getDateStamp()}.xlsx`);
}

/**
 * Format fragrance note array or string into a readable spreadsheet cell
 */
function formatNotesCell(val) {
  if (Array.isArray(val)) return val.map((v) => String(v || '').trim()).filter(Boolean).join(', ');
  return String(val || '').trim();
}

/**
 * Export Products Catalog Inventory to Microsoft Excel (.xlsx)
 */
export function exportProductsExcel(products = []) {
  if (!products || !products.length) {
    return { ok: false, error: 'No products found to export.' };
  }

  const rows = products.map((p, idx) => {
    let notes = p.notes || {};
    if (typeof notes === 'string') {
      try {
        notes = JSON.parse(notes);
      } catch {
        notes = {};
      }
    }
    return {
      '#': idx + 1,
      'ID': p.id || '',
      'Handle / Slug': p.handle || '',
      'Title': p.title || '',
      'Brand': p.brand || '',
      'Price (£)': Number(p.price || 0).toFixed(2),
      'Compare At Price (£)': p.compare_at_price ? Number(p.compare_at_price).toFixed(2) : '',
      'Size / Volume': p.size || '100ml Eau De Parfum',
      'Categories / Collections': p.collections || '',
      'Top Notes': formatNotesCell(notes?.top),
      'Heart Notes': formatNotesCell(notes?.middle ?? notes?.heart),
      'Base Notes': formatNotesCell(notes?.base),
      'SKU': p.sku || '',
      'Stock Qty': p.stock_quantity != null ? p.stock_quantity : (p.in_stock ? 15 : 0),
      'Stock Status': (p.in_stock === 0 || p.in_stock === false) ? 'Out of Stock' : 'In Stock',
      'Primary Image URL': p.image_url || '',
      'Secondary Image URL': p.image_url_2 || '',
      'Description': p.description || ''
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);

  ws['!cols'] = [
    { wch: 5 },  // #
    { wch: 12 }, // ID
    { wch: 28 }, // Handle
    { wch: 32 }, // Title
    { wch: 18 }, // Brand
    { wch: 12 }, // Price
    { wch: 18 }, // Compare At
    { wch: 22 }, // Size
    { wch: 35 }, // Collections
    { wch: 28 }, // Top Notes
    { wch: 28 }, // Heart Notes
    { wch: 28 }, // Base Notes
    { wch: 14 }, // SKU
    { wch: 12 }, // Stock Qty
    { wch: 14 }, // Stock Status
    { wch: 45 }, // Image 1
    { wch: 45 }, // Image 2
    { wch: 50 }  // Description
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, `perfumezone_products_catalog_${getDateStamp()}.xlsx`);
}

/**
 * Export Newsletter & VIP Subscribers to Microsoft Excel (.xlsx)
 */
export function exportSubscribersExcel(subscribers = []) {
  if (!subscribers || !subscribers.length) {
    return { ok: false, error: 'No subscribers found to export.' };
  }

  const rows = subscribers.map((sub, idx) => ({
    '#': idx + 1,
    'ID': sub.id || idx + 1,
    'Email Address': sub.email || '',
    'Source': (sub.source || 'footer').toUpperCase(),
    'Status': (sub.status || 'subscribed').toUpperCase(),
    'Subscription Date': sub.subscribed_at ? new Date(sub.subscribed_at).toLocaleString('en-GB') : new Date().toLocaleString('en-GB')
  }));

  const ws = XLSX.utils.json_to_sheet(rows);

  ws['!cols'] = [
    { wch: 5 },  // #
    { wch: 10 }, // ID
    { wch: 32 }, // Email
    { wch: 16 }, // Source
    { wch: 16 }, // Status
    { wch: 22 }  // Date
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Subscribers');
  XLSX.writeFile(wb, `perfumezone_subscribers_${getDateStamp()}.xlsx`);
}
