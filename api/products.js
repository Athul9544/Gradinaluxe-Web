/* Public product catalog for the storefront.
   Source of truth: PRODUCT_CATALOG_JSON env var (set in Vercel) or the built-in default catalog.
   This keeps product names/prices consistent for every visitor. */
const lib = require('./_lib');

const DISPLAY_DEFAULTS = {
  'softra-facial-tissue': {
    unit: 'box', category: 'Gradina Tissue', img: 'images/product-facial-tissue-3-sq.webp',
    note: 'Gentle facial tissues for home, office and hospitality.', stock: 120, status: 'active'
  },
  'softra-toilet-roll': {
    unit: 'pack', category: 'Gradina Tissue', img: 'images/product-toilet-roll-2-sq.webp',
    note: 'Soft, strong 2-ply toilet tissue for everyday use.', stock: 200, status: 'active'
  }
};

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'GET') return lib.send(res, 405, { error: 'Method not allowed' });

  const catalog = lib.getCatalog();
  const products = Object.keys(catalog).map(function (id) {
    const p = catalog[id] || {};
    const d = DISPLAY_DEFAULTS[id] || {};
    return {
      id: id,
      name: p.name || d.name || id,
      price: Number(p.price) || 0,
      unit: p.unit || d.unit || 'box',
      category: p.category || d.category || 'Gradina Tissue',
      img: p.img || d.img || '',
      note: p.note || d.note || '',
      stock: p.stock != null ? Number(p.stock) : (d.stock != null ? d.stock : null),
      status: p.status || d.status || 'active',
      sku: p.sku || id,
      hsn: p.hsn || '4818',
      tax: Number(p.tax || 0),
      weight: Number(p.weight || 0.35),
      length: Number(p.length || 20),
      breadth: Number(p.breadth || 12),
      height: Number(p.height || 8)
    };
  }).filter(function (p) { return p.status !== 'hidden'; });

  return lib.send(res, 200, { ok: true, products: products, source: process.env.PRODUCT_CATALOG_JSON ? 'env' : 'default' });
};
