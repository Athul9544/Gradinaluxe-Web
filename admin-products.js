/* Gradina Admin — Product catalog management */
(function (A) {
  'use strict';

  A.slugify = function (s) {
    return String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  };

  function filteredProducts() {
    var s = A.state;
    var q = s.productQuery.trim().toLowerCase();
    return A.getProducts().filter(function (p) {
      if (s.productStatus === 'active' && p.status === 'hidden') return false;
      if (s.productStatus === 'hidden' && p.status !== 'hidden') return false;
      if (s.productStatus === 'low' && Number(p.stock || 0) > (Number(A.getSettings().lowStock) || 20)) return false;
      if (s.productCategory !== 'all' && (p.category || '') !== s.productCategory) return false;
      if (!q) return true;
      return [p.name, p.sku, p.category, p.id, p.note].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }

  A.renderProducts = function () {
    var el = document.getElementById('page-products');
    var all = A.getProducts();
    var s = A.state;
    var lowStockLimit = Number(A.getSettings().lowStock) || 20;
    var categories = Array.from(new Set(all.map(function (p) { return p.category || 'Uncategorized'; })));

    var totalStockValue = all.reduce(function (sum, p) { return sum + (Number(p.price) || 0) * (Number(p.stock) || 0); }, 0);
    var activeCount = all.filter(function (p) { return p.status !== 'hidden'; }).length;
    var lowCount = all.filter(function (p) { return Number(p.stock || 0) <= lowStockLimit; }).length;

    var list = filteredProducts();

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Products</h2><p>Manage your catalog, pricing, inventory and Shiprocket product details.</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-ghost" id="copyCatalogJsonBtn">Copy Catalog JSON</button>' +
          '<button class="btn btn-primary" id="addProductBtn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Add Product</button>' +
        '</div>' +
      '</div>' +

      '<div class="kpi-grid kpi-grid-3" style="margin-bottom:20px">' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Active Products</span><span class="kpi-icon ic-blue"><svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg></span></div><div class="kpi-value">' + activeCount + ' <span class="muted" style="font-size:15px;font-weight:500">/ ' + all.length + ' total</span></div></div>' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Inventory Value</span><span class="kpi-icon ic-green"><svg viewBox="0 0 24 24"><path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg></span></div><div class="kpi-value">' + A.money(totalStockValue) + '</div></div>' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Low Stock Alerts</span><span class="kpi-icon ic-amber"><svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg></span></div><div class="kpi-value">' + lowCount + '</div></div>' +
      '</div>' +

      (localStorage.getItem('ft_hide_product_sync_notice')==='1' ? '' :
      '<div class="notice" id="prodSyncNotice" style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap">' +
        '<div><strong>How product prices sync:</strong> Changes you save here update this admin right away. The live website uses the server product catalog, so every customer sees the same price. If you changed a <em>price or product name</em>, click <strong>Copy Catalog JSON</strong>, then in Vercel (project <code>gradina-web</code>) set <code>PRODUCT_CATALOG_JSON</code> to that value and redeploy. <span style="color:#35507a">No action needed for stock or visibility changes.</span></div>' +
        '<button class="btn btn-sm btn-ghost" id="dismissProdNotice" style="flex-shrink:0">Hide</button>' +
      '</div>') +

      '<div class="panel">' +
        '<div class="filter-tabs">' +
          [['all', 'All products'], ['active', 'Active'], ['low', 'Low stock'], ['hidden', 'Hidden']].map(function (t) {
            var c = t[0] === 'all' ? all.length : (t[0] === 'active' ? activeCount : (t[0] === 'low' ? lowCount : all.length - activeCount));
            return '<button class="filter-tab ' + (s.productStatus === t[0] ? 'active' : '') + '" data-prod-tab="' + t[0] + '">' + t[1] + '<span class="tab-count">' + c + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input id="prodSearchInput" type="text" placeholder="Search by name, SKU, category..." value="' + A.esc(s.productQuery) + '"></div>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<select class="input" id="prodCatSelect" style="width:auto;min-width:170px;padding:8px 32px 8px 12px">' +
              '<option value="all">All categories</option>' +
              categories.map(function (c) { return '<option value="' + A.esc(c) + '"' + (s.productCategory === c ? ' selected' : '') + '>' + A.esc(c) + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
        '</div>' +

        '<div class="panel-body flush">' +
          (list.length ?
            '<div class="table-wrap"><table class="data-table">' +
              '<thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>SKU</th><th>Visible</th><th class="text-right">Actions</th></tr></thead><tbody>' +
              list.map(function (p) {
                var stock = Number(p.stock || 0);
                var stockCls = stock === 0 ? 'out' : (stock <= lowStockLimit ? 'low' : 'in');
                var stockTxt = stock === 0 ? 'Out of stock' : (stock <= lowStockLimit ? stock + ' (low)' : stock + ' in stock');
                return '<tr>' +
                  '<td><div class="prod-cell"><img class="thumb" src="' + A.esc(p.img || 'images/gradina-logo.png') + '" alt="" onerror="this.src=\'images/gradina-logo.png\'">' +
                    '<div><div class="name">' + A.esc(p.name) + '</div><div class="cell-sub">' + A.esc(p.category || 'Uncategorized') + ' &bull; per ' + A.esc(p.unit || 'unit') + '</div></div></div></td>' +
                  '<td><span class="cell-main">' + A.money(p.price) + '</span></td>' +
                  '<td><div class="flex" style="gap:6px"><span class="stock-pill ' + stockCls + '">' + stockTxt + '</span></div></td>' +
                  '<td><span class="mono" style="font-size:12px;color:var(--muted)">' + A.esc(p.sku || '-') + '</span></td>' +
                  '<td><label class="switch" title="Toggle visibility on shop"><input type="checkbox" data-prod-visibility="' + A.esc(p.id) + '"' + (p.status !== 'hidden' ? ' checked' : '') + '><span class="slider"></span></label></td>' +
                  '<td class="text-right"><div class="flex" style="justify-content:flex-end;gap:6px">' +
                    '<button class="btn btn-xs btn-ghost" data-restock="' + A.esc(p.id) + '" title="Quick adjust stock">Stock</button>' +
                    '<button class="btn btn-xs btn-ghost" data-edit-prod="' + A.esc(p.id) + '">Edit</button>' +
                    '<button class="icon-btn" style="width:30px;height:30px" data-dup-prod="' + A.esc(p.id) + '" title="Duplicate"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg></button>' +
                    '<button class="icon-btn" style="width:30px;height:30px;color:var(--bad)" data-del-prod="' + A.esc(p.id) + '" title="Delete"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/></svg></button>' +
                  '</div></td>' +
                '</tr>';
              }).join('') + '</tbody></table></div>'
            :
            '<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/></svg></div>' +
            '<h4>No products found</h4><p>Adjust your filters or add a new product to your store.</p></div>') +
        '</div>' +
      '</div>';

    el.querySelectorAll('[data-prod-tab]').forEach(function (b) {
      b.onclick = function () { s.productStatus = b.getAttribute('data-prod-tab'); A.renderProducts(); };
    });
    var search = document.getElementById('prodSearchInput');
    search.addEventListener('input', function () {
      s.productQuery = search.value;
      A.renderProducts();
      var next = document.getElementById('prodSearchInput');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    document.getElementById('prodCatSelect').onchange = function (e) { s.productCategory = e.target.value; A.renderProducts(); };
    document.getElementById('addProductBtn').onclick = function () { A.openProductModal(null); };
    document.getElementById('copyCatalogJsonBtn').onclick = A.copyServerCatalogJson;
    var dismissBtn = document.getElementById('dismissProdNotice');
    if (dismissBtn) dismissBtn.onclick = function () {
      try { localStorage.setItem('ft_hide_product_sync_notice', '1'); } catch (e) {}
      var n = document.getElementById('prodSyncNotice');
      if (n) n.remove();
    };

    el.querySelectorAll('[data-edit-prod]').forEach(function (b) { b.onclick = function () { A.openProductModal(b.getAttribute('data-edit-prod')); }; });
    el.querySelectorAll('[data-restock]').forEach(function (b) { b.onclick = function () { A.openRestockModal(b.getAttribute('data-restock')); }; });
    el.querySelectorAll('[data-prod-visibility]').forEach(function (cb) {
      cb.onchange = function () {
        var id = cb.getAttribute('data-prod-visibility');
        var prods = A.getProducts();
        var p = prods.find(function (x) { return x.id === id; });
        if (p) { p.status = cb.checked ? 'active' : 'hidden'; A.setProducts(prods); A.toast(p.name + (cb.checked ? ' is now visible' : ' is now hidden')); A.renderProducts(); A.updateBadges(); }
      };
    });
    el.querySelectorAll('[data-dup-prod]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-dup-prod');
        var prods = A.getProducts();
        var p = prods.find(function (x) { return x.id === id; });
        if (!p) return;
        var copy = A.clone(p);
        copy.id = A.slugify(p.name) + '-' + Math.random().toString(36).slice(2, 5);
        copy.name = p.name + ' (Copy)';
        copy.sku = (p.sku || 'SKU') + '-C';
        prods.push(copy);
        A.setProducts(prods);
        A.toast('Product duplicated.');
        A.render();
      };
    });
    el.querySelectorAll('[data-del-prod]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-del-prod');
        var p = A.getProducts().find(function (x) { return x.id === id; });
        A.confirm({
          title: 'Delete product?',
          message: 'Are you sure you want to remove <strong>' + A.esc(p ? p.name : id) + '</strong> from the catalog? Past orders keep their history.',
          danger: true, confirmText: 'Delete product',
          onConfirm: function () {
            A.setProducts(A.getProducts().filter(function (x) { return x.id !== id; }));
            A.toast('Product deleted.');
            A.render();
          }
        });
      };
    });
  };

  A.openRestockModal = function (id) {
    var p = A.getProducts().find(function (x) { return x.id === id; });
    if (!p) return;
    var body = '<div class="flex" style="margin-bottom:14px"><img class="thumb thumb-lg" src="' + A.esc(p.img) + '" alt=""><div><div style="font-weight:700">' + A.esc(p.name) + '</div><div class="cell-sub">Current stock: <strong>' + Number(p.stock || 0) + '</strong></div></div></div>' +
      '<div class="field"><label>New stock quantity</label><input type="number" min="0" class="input" id="restockQty" value="' + Number(p.stock || 0) + '"></div>' +
      '<div class="flex" style="margin-top:10px;gap:6px"><button class="btn btn-xs btn-ghost" data-add-qty="10">+10</button><button class="btn btn-xs btn-ghost" data-add-qty="50">+50</button><button class="btn btn-xs btn-ghost" data-add-qty="100">+100</button></div>';
    var foot = '<button class="btn btn-ghost" data-close-modal>Cancel</button><button class="btn btn-primary" id="saveRestockBtn">Update Stock</button>';
    A.openModal('Update Inventory', body, foot, false);
    document.querySelectorAll('[data-add-qty]').forEach(function (b) {
      b.onclick = function () {
        var inp = document.getElementById('restockQty');
        inp.value = (parseInt(inp.value, 10) || 0) + Number(b.getAttribute('data-add-qty'));
      };
    });
    document.getElementById('saveRestockBtn').onclick = function () {
      var qty = Math.max(0, parseInt(document.getElementById('restockQty').value, 10) || 0);
      var prods = A.getProducts();
      var t = prods.find(function (x) { return x.id === id; });
      if (t) { t.stock = qty; A.setProducts(prods); }
      A.closeModal();
      A.toast('Stock updated to ' + qty);
      A.render();
    };
  };

  A.openProductModal = function (id) {
    var prods = A.getProducts();
    var existing = id ? prods.find(function (x) { return x.id === id; }) : null;
    var p = existing ? A.clone(existing) : {
      id: '', name: '', price: 120, unit: 'box', category: 'Gradina Tissue', img: A.CART_IMAGE_OPTIONS[0],
      note: '', stock: 100, status: 'active', sku: 'GRD-' + Math.random().toString(36).slice(2, 5).toUpperCase(),
      hsn: '4818', tax: 0, weight: 0.35, length: 20, breadth: 12, height: 8
    };
    var selectedImg = p.img;

    var body =
      '<div class="form-grid">' +
        '<div class="field span-2"><label>Product name *</label><input class="input" id="pfName" value="' + A.esc(p.name) + '" placeholder="e.g. Gradina Facial Tissue Box"></div>' +
        '<div class="field"><label>Price (INR) *</label><input class="input" id="pfPrice" type="number" min="1" step="1" value="' + A.esc(p.price) + '"></div>' +
        '<div class="field"><label>Unit label</label><input class="input" id="pfUnit" value="' + A.esc(p.unit || 'box') + '" placeholder="box / pack"></div>' +
        '<div class="field"><label>Category</label><input class="input" id="pfCategory" value="' + A.esc(p.category || '') + '" placeholder="Gradina Tissue"></div>' +
        '<div class="field"><label>SKU</label><input class="input" id="pfSku" value="' + A.esc(p.sku || '') + '"></div>' +
        '<div class="field"><label>Stock quantity</label><input class="input" id="pfStock" type="number" min="0" value="' + Number(p.stock || 0) + '"></div>' +
        '<div class="field"><label>Status</label><select class="input" id="pfStatus"><option value="active"' + (p.status !== 'hidden' ? ' selected' : '') + '>Active (visible)</option><option value="hidden"' + (p.status === 'hidden' ? ' selected' : '') + '>Hidden</option></select></div>' +
        '<div class="field span-2"><label>Description</label><textarea class="input" id="pfNote" placeholder="Short product description shown in the shop">' + A.esc(p.note || '') + '</textarea></div>' +
      '</div>' +

      '<div style="margin-top:16px"><label style="font-size:12.5px;font-weight:600">Product image</label>' +
        '<div class="img-pick-grid" id="pfImgGrid">' +
          A.CART_IMAGE_OPTIONS.map(function (src) {
            return '<div class="img-pick' + (src === selectedImg ? ' selected' : '') + '" data-pick-img="' + src + '"><img src="' + src + '" alt=""></div>';
          }).join('') +
        '</div>' +
        '<div class="flex" style="margin-top:10px;gap:8px">' +
          '<input class="input grow" id="pfImgUrl" value="' + A.esc(selectedImg) + '" placeholder="Image path or https:// URL">' +
          '<label class="btn btn-ghost" style="cursor:pointer">Upload<input type="file" id="pfImgFile" accept="image/*" style="display:none"></label>' +
        '</div>' +
      '</div>' +

      '<div style="margin-top:18px;border-top:1px solid var(--line-light);padding-top:14px">' +
        '<div style="font-size:12.5px;font-weight:700;margin-bottom:10px">Shipping &amp; Tax dimensions <span class="muted" style="font-weight:400">(Shiprocket)</span></div>' +
        '<div class="form-grid-3">' +
          '<div class="field"><label>Weight (kg)</label><input class="input" id="pfWeight" type="number" step="0.01" value="' + Number(p.weight || 0.35) + '"></div>' +
          '<div class="field"><label>Length (cm)</label><input class="input" id="pfLength" type="number" step="1" value="' + Number(p.length || 20) + '"></div>' +
          '<div class="field"><label>Breadth (cm)</label><input class="input" id="pfBreadth" type="number" step="1" value="' + Number(p.breadth || 12) + '"></div>' +
          '<div class="field"><label>Height (cm)</label><input class="input" id="pfHeight" type="number" step="1" value="' + Number(p.height || 8) + '"></div>' +
          '<div class="field"><label>HSN code</label><input class="input" id="pfHsn" value="' + A.esc(p.hsn || '4818') + '"></div>' +
          '<div class="field"><label>Tax (%)</label><input class="input" id="pfTax" type="number" step="0.1" value="' + Number(p.tax || 0) + '"></div>' +
        '</div>' +
      '</div>';

    var foot = '<button class="btn btn-ghost" data-close-modal>Cancel</button><button class="btn btn-primary" id="saveProdBtn">' + (existing ? 'Save Changes' : 'Create Product') + '</button>';
    A.openModal(existing ? 'Edit Product' : 'Add New Product', body, foot, true);

    var imgUrlInput = document.getElementById('pfImgUrl');
    function syncSelectedUI(src) {
      selectedImg = src;
      imgUrlInput.value = src;
      document.querySelectorAll('[data-pick-img]').forEach(function (d) {
        d.classList.toggle('selected', d.getAttribute('data-pick-img') === src);
      });
    }
    document.querySelectorAll('[data-pick-img]').forEach(function (d) {
      d.onclick = function () { syncSelectedUI(d.getAttribute('data-pick-img')); };
    });
    imgUrlInput.addEventListener('input', function () { syncSelectedUI(imgUrlInput.value.trim()); });

    document.getElementById('pfImgFile').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          var max = 480;
          var ratio = Math.min(1, max / Math.max(img.width, img.height));
          canvas.width = Math.round(img.width * ratio);
          canvas.height = Math.round(img.height * ratio);
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          syncSelectedUI(canvas.toDataURL('image/jpeg', 0.82));
          A.toast('Image attached to product.');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('saveProdBtn').onclick = function () {
      var name = document.getElementById('pfName').value.trim();
      var price = Number(document.getElementById('pfPrice').value);
      if (!name) { A.toast('Product name is required.', 'error'); return; }
      if (!(price > 0)) { A.toast('Enter a valid price.', 'error'); return; }

      var updated = {
        id: existing ? existing.id : (A.slugify(name) || A.uid('prod')),
        name: name,
        price: price,
        unit: document.getElementById('pfUnit').value.trim() || 'unit',
        category: document.getElementById('pfCategory').value.trim() || 'Gradina Tissue',
        sku: document.getElementById('pfSku').value.trim(),
        stock: Math.max(0, parseInt(document.getElementById('pfStock').value, 10) || 0),
        status: document.getElementById('pfStatus').value,
        note: document.getElementById('pfNote').value.trim(),
        img: imgUrlInput.value.trim() || selectedImg,
        weight: Number(document.getElementById('pfWeight').value) || 0.35,
        length: Number(document.getElementById('pfLength').value) || 20,
        breadth: Number(document.getElementById('pfBreadth').value) || 12,
        height: Number(document.getElementById('pfHeight').value) || 8,
        hsn: document.getElementById('pfHsn').value.trim() || '4818',
        tax: Number(document.getElementById('pfTax').value) || 0
      };

      var list = A.getProducts();
      if (existing) {
        var idx = list.findIndex(function (x) { return x.id === existing.id; });
        if (idx >= 0) list[idx] = updated; else list.push(updated);
      } else {
        // Ensure unique id
        if (list.some(function (x) { return x.id === updated.id; })) updated.id = updated.id + '-' + Date.now().toString().slice(-4);
        list.unshift(updated);
      }
      A.setProducts(list);
      A.closeModal();
      A.toast(existing ? 'Product updated.' : 'New product added to catalog.');
      A.render();
    };
  };

  A.buildServerCatalog = function () {
    var catalog = {};
    A.getProducts().filter(function (p) { return p.status !== 'hidden'; }).forEach(function (p) {
      catalog[p.id] = {
        name: p.name, price: Number(p.price) || 0, sku: p.sku || p.id, hsn: p.hsn || '4818',
        unit: p.unit || 'box', category: p.category || 'Gradina Tissue',
        img: p.img || '', note: p.note || '', stock: Number(p.stock || 0), status: 'active',
        tax: Number(p.tax || 0), weight: Number(p.weight || 0.35),
        length: Number(p.length || 20), breadth: Number(p.breadth || 12), height: Number(p.height || 8)
      };
    });
    return catalog;
  };

  A.copyServerCatalogJson = function () {
    var json = JSON.stringify(A.buildServerCatalog());
    A.copyText(json, 'Server catalog JSON copied — paste into PRODUCT_CATALOG_JSON in Vercel.');
  };
})(window.Admin);
