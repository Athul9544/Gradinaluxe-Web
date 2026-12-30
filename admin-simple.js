/* Simple Gradina Admin — plain JS, no dependencies.
   Keeps the same localStorage keys and server APIs as the storefront. */
(function () {
  var A = window.Admin = {};
  var LS = {
    products: 'ft_admin_products',
    orders: 'ft_orders',
    settings: 'ft_admin_settings',
    messages: 'ft_admin_messages',
    password: 'ft_admin_custom_password',
    session: 'ft_admin_session',
    hideNotice: 'ft_hide_product_sync_notice'
  };
  A.LS = LS;

  var DEFAULT_PRODUCTS = [
    { id: 'softra-facial-tissue', name: 'Gradina Facial Tissue Box', price: 120, unit: 'box', category: 'Gradina Tissue', img: 'images/product-facial-tissue-3-sq.webp', note: 'Gentle facial tissues for home, office and hospitality.', stock: 120, status: 'active', sku: 'GRD-FT-01', hsn: '4818', tax: 0, weight: 0.35, length: 20, breadth: 12, height: 8 },
    { id: 'softra-toilet-roll', name: 'Gradina Facial Tissue Box', price: 120, unit: 'pack', category: 'Gradina Tissue', img: 'images/product-toilet-roll-2-sq.webp', note: 'Soft, strong 2-ply toilet tissue for everyday use.', stock: 200, status: 'active', sku: 'GRD-TR-01', hsn: '4818', tax: 0, weight: 0.45, length: 20, breadth: 12, height: 12 }
  ];
  var STATUSES = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];

  function loadJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (e) { return fallback; }
  }
  function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function uid(prefix) {
    return (prefix || 'ID') + '-' + Date.now().toString(36).toUpperCase().slice(-6);
  }
  A.esc = function (v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  A.money = function (n) { return '₹' + (Number(n) || 0).toLocaleString('en-IN'); };
  A.toast = function (msg, isError) {
    var wrap = document.getElementById('toastWrap');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast' + (isError ? ' error' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3600);
  };
  A.copyText = function (text, doneMsg) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      A.toast(doneMsg || 'Copied');
    } catch (e) {
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { A.toast(doneMsg || 'Copied'); });
      else A.toast('Select and copy the text manually.', true);
    }
    document.body.removeChild(ta);
  };

  /* ---------- Orders (safe against old/partial records) ---------- */
  function cleanItems(raw) {
    if (Array.isArray(raw)) {
      return raw.filter(function (i) { return i != null; }).map(function (i) {
        if (typeof i !== 'object') return { id: '', name: String(i), price: 0, qty: 1, unit: '', img: '' };
        return {
          id: i.id || '', name: String(i.name || i.title || 'Item'),
          price: Number(i.price != null ? i.price : (i.unitPrice || 0)) || 0,
          qty: Math.max(1, Number(i.qty || i.quantity) || 1), unit: i.unit || '', img: i.img || ''
        };
      });
    }
    if (typeof raw === 'string' && raw.trim()) {
      return raw.split('|').map(function (part) {
        var text = part.trim();
        if (!text) return null;
        var m = text.match(/^(.*?)\s*[x×]\s*(\d+)(?:\s*\(Rs\s*([\d.]+)\))?/i);
        if (m) return { id: '', name: m[1].trim(), price: Number(m[3]) || 0, qty: Math.max(1, Number(m[2]) || 1), unit: '', img: '' };
        return { id: '', name: text, price: 0, qty: 1, unit: '', img: '' };
      }).filter(Boolean);
    }
    return [];
  }
  A.normalizeOrder = function (raw) {
    if (!raw || typeof raw !== 'object') raw = {};
    var c = raw.customer && typeof raw.customer === 'object' ? raw.customer : {};
    var t = raw.totals && typeof raw.totals === 'object' ? raw.totals : {};
    var s = raw.shipment && typeof raw.shipment === 'object' ? raw.shipment : {};
    var items = cleanItems(raw.items != null ? raw.items : raw['Items']);
    var dateVal = raw.date || raw.createdAt || raw.Timestamp || new Date().toISOString();
    var d = new Date(dateVal);
    var subtotal = raw.subtotal != null ? Number(raw.subtotal) : (t.subtotal != null ? Number(t.subtotal) : items.reduce(function (a, i) { return a + i.price * i.qty; }, 0));
    var shipping = raw.shipping != null ? Number(raw.shipping) : (t.shipping != null ? Number(t.shipping) : (raw['Shipping (INR)'] != null && raw['Shipping (INR)'] !== '' ? Number(raw['Shipping (INR)']) : 0));
    var totalRaw = raw.total != null && raw.total !== '' ? raw.total : (t.total != null && t.total !== '' ? t.total : (raw['Total (INR)'] != null && raw['Total (INR)'] !== '' ? raw['Total (INR)'] : null));
    var total = totalRaw != null ? (Number(totalRaw) || 0) : ((Number(subtotal) || 0) + (Number(shipping) || 0));
    var payMethod = String(raw.payment || raw.paymentMethod || raw['Payment Method'] || '').toLowerCase();
    var payStatus = String(raw.paymentStatus || raw['Payment Status'] || '').toLowerCase();
    var st = String(raw.status || raw['Order Status'] || '').toLowerCase();
    if (STATUSES.indexOf(st) < 0) {
      if (payStatus === 'delivered' || payStatus === 'shipped') st = payStatus;
      else if (payStatus === 'captured' || payStatus === 'paid' || payStatus === 'authorized') st = 'paid';
      else if (payStatus.indexOf('cancel') >= 0) st = 'cancelled';
      else st = 'pending';
    }
    var addr = c.address || raw.address || raw['Address'] || '';
    if (!addr && c.address1) addr = [c.address1, c.address2, c.city, c.state, c.pincode].filter(Boolean).join(', ');
    return {
      id: String(raw.id || raw.orderId || raw['Order ID'] || uid('ORD')),
      date: isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString(),
      customer: {
        name: String(c.name || raw['Customer Name'] || 'Customer'),
        phone: String(c.phone || raw.Phone || ''),
        email: String(c.email || raw.Email || ''),
        address: String(addr)
      },
      items: items,
      subtotal: Number(subtotal) || 0,
      shipping: Number(shipping) || 0,
      discount: Number(raw.discount != null ? raw.discount : (t.discount != null ? t.discount : Math.max(0, (Number(subtotal) || 0) + (Number(shipping) || 0) - (Number(total) || 0)))) || 0,
      total: Number(total) || 0,
      payment: (payMethod.indexOf('cash') >= 0 || payMethod === 'cod') ? 'cod' : (payMethod || (raw.paymentId ? 'online' : '')),
      paymentId: raw.paymentId || raw['Payment ID'] || '',
      advance: raw.advance != null ? Number(raw.advance) || 0 : (raw.advanceAmount != null ? Number(raw.advanceAmount) || 0 : 0),
      balanceDue: raw.balanceDue != null ? Number(raw.balanceDue) || 0 : 0,
      advancePaid: raw.advancePaid === true || String(raw.advanceStatus || '').toLowerCase() === 'paid',
      advanceReference: raw.advanceReference || '',
      note: raw.note || c.note || raw['Customer Note'] || '',
      status: st,
      deliveryType: raw.deliveryType || raw['Delivery Type'] || '',
      source: raw.source || (raw.orderId ? 'website' : 'storefront'),
      courierName: raw.courierName || s.courierName || raw.Courier || '',
      awbCode: raw.awbCode || s.awbCode || raw['AWB Code'] || '',
      shiprocketOrderId: raw.shiprocketOrderId || '',
      shipmentId: raw.shipmentId || '',
      history: Array.isArray(raw.history) ? raw.history : [],
      demo: !!raw.demo
    };
  };
  A.getOrders = function () {
    var o = loadJSON(LS.orders, []);
    if (!Array.isArray(o)) return [];
    return o.map(A.normalizeOrder).sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  };
  A.setOrders = function (list) { saveJSON(LS.orders, (list || []).map(A.normalizeOrder)); };

  A.pushStatusToSheet = function (orderId, status) {
    if (location.protocol === 'file:') return;
    fetch('/api/admin-orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'updateStatus', orderId: orderId, status: status })
    }).catch(function () {});
  };
  A.setOrderStatus = function (id, status) {
    var list = A.getOrders();
    var o = list.find(function (x) { return String(x.id) === String(id); });
    if (!o) return;
    o.status = status;
    if (!Array.isArray(o.history)) o.history = [];
    o.history.unshift({ status: status, at: new Date().toISOString() });
    A.setOrders(list);
    if (!o.demo) A.pushStatusToSheet(o.id, status);
    A.toast('Order ' + o.id + ' → ' + status);
    A.render();
    if (A.selectedOrderId === String(id)) A.showOrderDetail(id);
  };

  A.syncOrdersFromSheet = async function () {
    if (location.protocol === 'file:') return { ok: false, configured: false, message: 'Open the site through http:// or https:// to sync Google Sheets orders.' };
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;
    try {
      var res = await fetch('/api/admin-orders', controller ? { signal: controller.signal } : {});
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || 'Sync failed.');
      if (!data.configured) return { ok: false, configured: false, message: 'Google Sheets is not connected yet. Orders are shown from this browser only.' };
      var incoming = (Array.isArray(data.orders) ? data.orders : []).map(A.normalizeOrder);
      var byId = {};
      A.getOrders().forEach(function (o) { byId[o.id] = o; });
      var added = 0;
      incoming.forEach(function (s) {
        var prev = byId[s.id];
        byId[s.id] = prev && prev.history && prev.history.length
          ? Object.assign({}, s, { status: prev.status, history: prev.history })
          : s;
        // Keep details that exist only in this browser (the sheet has no such columns, or they were typed here)
        if (prev) ['deliveryType', 'awbCode', 'courierName', 'advance', 'balanceDue', 'advancePaid', 'advanceReference'].forEach(function (k) {
          if (prev[k]) byId[s.id][k] = prev[k];
        });
        if (!prev) added++;
      });
      A.setOrders(Object.keys(byId).map(function (k) { return byId[k]; }));
      A.render();
      return { ok: true, message: 'Synced ' + incoming.length + ' orders (' + added + ' new).' };
    } catch (e) {
      return { ok: false, configured: null, message: e.name === 'AbortError' ? 'Sync timed out.' : (e.message || 'Could not reach the order server.') };
    } finally { if (timer) clearTimeout(timer); }
  };

  /* ---------- Products & settings ---------- */
  A.getProducts = function () {
    var p = loadJSON(LS.products, null);
    if (!Array.isArray(p) || !p.length) return DEFAULT_PRODUCTS.map(function (x) { return Object.assign({}, x); });
    return p.filter(Boolean).map(function (x) {
      return Object.assign({ id: uid('P'), name: 'Product', price: 0, unit: 'box', category: 'Gradina Tissue', img: '', note: '', stock: 0, status: 'active', sku: '', hsn: '4818', tax: 0, weight: 0.35, length: 20, breadth: 12, height: 8 }, x);
    });
  };
  A.setProducts = function (list) { saveJSON(LS.products, list || []); };
  A.getSettings = function () {
    return Object.assign({ storeName: 'Gradina', currency: 'INR', phone: '918089718733' }, loadJSON(LS.settings, {}) || {});
  };
  A.setSettings = function (s) { saveJSON(LS.settings, Object.assign(A.getSettings(), s || {})); };
  A.getMessages = function () {
    var m = loadJSON(LS.messages, []);
    return Array.isArray(m) ? m : [];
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
    A.copyText(JSON.stringify(A.buildServerCatalog(), null, 2), 'Catalog JSON copied — set PRODUCT_CATALOG_JSON in Vercel, then redeploy.');
  };

  A.exportOrdersCSV = function (list) {
    var rows = (list || A.getOrders()).map(function (o) {
      return [o.id, o.date, o.customer.name, o.customer.phone, o.customer.address,
        o.items.map(function (i) { return i.name + ' x' + i.qty; }).join('; '),
        o.total, o.payment, o.status, o.awbCode];
    });
    var csv = [['ID', 'Date', 'Customer', 'Phone', 'Address', 'Items', 'Total', 'Payment', 'Status', 'AWB']]
      .concat(rows).map(function (r) {
        return r.map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
      }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gradina-orders.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /* ---------- Auth & navigation ---------- */
  A.login = function (password) {
    var expected = localStorage.getItem(LS.password) || 'gradina123';
    if (String(password) !== expected) return false;
    try { sessionStorage.setItem(LS.session, '1'); } catch (e) {}
    A.showApp();
    return true;
  };
  A.logout = function () {
    try { sessionStorage.removeItem(LS.session); } catch (e) {}
    document.getElementById('app').hidden = true;
    document.getElementById('loginView').hidden = false;
    document.getElementById('loginPassword').value = '';
    document.getElementById('loginError').hidden = true;
  };
  A.showApp = function () {
    document.getElementById('loginView').hidden = true;
    document.getElementById('app').hidden = false;
    A.render();
    if (!A.autoSyncDone && location.protocol !== 'file:') {
      A.autoSyncDone = true;
      setTimeout(function () {
        A.syncOrdersFromSheet().then(function (r) { if (r.ok) A.toast(r.message); }).catch(function () {});
      }, 700);
    }
  };
  A.goTo = function (page) {
    A.currentPage = page;
    var tabs = document.querySelectorAll('#tabs .tab');
    tabs.forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-page') === page); });
    ['dashboard', 'orders', 'products', 'messages', 'settings'].forEach(function (p) {
      var el = document.getElementById('page-' + p);
      if (el) el.hidden = p !== page;
    });
    var title = document.getElementById('pageTitle');
    if (title) {
      var names = { dashboard: 'Dashboard', orders: 'Orders', products: 'Products', messages: 'Messages', settings: 'Settings' };
      title.textContent = names[page] || 'Dashboard';
    }
    A.render();
    window.scrollTo(0, 0);
  };
  A.render = function () {
    var p = A.currentPage || 'dashboard';
    if (p === 'dashboard') A.renderDashboard();
    else if (p === 'orders') A.renderOrders();
    else if (p === 'products') A.renderProducts();
    else if (p === 'messages') A.renderMessages();
    else if (p === 'settings') A.renderSettings();
  };

  var DELIVERY_TYPES = ['Speed Post', 'Business Post'];

  function statusSelect(orderId, current) {
    return '<select class="input status-sel" data-id="' + A.esc(orderId) + '">' +
      STATUSES.map(function (st) {
        return '<option value="' + st + '"' + (st === current ? ' selected' : '') + '>' + st + '</option>';
      }).join('') + '</select>';
  }
  function deliverySelect(orderId, current) {
    return '<select class="input delivery-sel" data-id="' + A.esc(orderId) + '">' +
      '<option value="">Select</option>' +
      DELIVERY_TYPES.map(function (t) {
        return '<option value="' + A.esc(t) + '"' + (t === current ? ' selected' : '') + '>' + A.esc(t) + '</option>';
      }).join('') + '</select>';
  }
  A.setDeliveryType = function (id, type) {
    var list = A.getOrders();
    var o = list.find(function (x) { return String(x.id) === String(id); });
    if (!o) return;
    o.deliveryType = type;
    A.setOrders(list);
    A.toast('Delivery type updated');
    if (A.selectedOrderId === String(id)) A.showOrderDetail(id);
  };
  function bindDeliverySelects(root) {
    (root || document).querySelectorAll('.delivery-sel').forEach(function (sel) {
      sel.onchange = function () { A.setDeliveryType(sel.getAttribute('data-id'), sel.value); };
    });
  }
  function bindStatusSelects(root) {
    (root || document).querySelectorAll('.status-sel').forEach(function (sel) {
      sel.onchange = function () { A.setOrderStatus(sel.getAttribute('data-id'), sel.value); };
    });
  }
  function shortItems(o) {
    return (o.items || []).map(function (i) { return A.esc(i.name) + ' ×' + i.qty; }).join(', ') || '—';
  }
  function fmtDate(d) {
    var x = new Date(d);
    return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  /* ---------- Dashboard ---------- */
  A.renderDashboard = function () {
    var orders = A.getOrders();
    var revenue = orders.filter(function (o) { return o.status !== 'cancelled'; }).reduce(function (s, o) { return s + o.total; }, 0);
    var pending = orders.filter(function (o) { return o.status === 'pending' || o.status === 'processing'; }).length;
    var active = A.getProducts().filter(function (p) { return p.status !== 'hidden'; }).length;
    var recent = orders.slice(0, 8);
    var el = document.getElementById('page-dashboard');
    el.innerHTML =
      '<div class="page-head"><h2>Dashboard</h2><div class="btn-row">' +
        '<button class="btn" id="dashSyncBtn">Sync Orders</button>' +
        '<button class="btn" id="dashExportBtn">Export CSV</button>' +
      '</div></div>' +
      '<div class="stats">' +
        '<div class="stat"><div class="stat-label">Total Orders</div><div class="stat-value">' + orders.length + '</div></div>' +
        '<div class="stat"><div class="stat-label">Revenue</div><div class="stat-value">' + A.money(revenue) + '</div></div>' +
        '<div class="stat"><div class="stat-label">Pending / Processing</div><div class="stat-value">' + pending + '</div></div>' +
        '<div class="stat"><div class="stat-label">Active Products</div><div class="stat-value">' + active + '</div></div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="page-head"><h3>Recent orders</h3><button class="btn sm" id="viewAllOrdersBtn">View all</button></div>' +
        (recent.length ? '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Delivery Type</th><th>Status</th><th></th></tr></thead><tbody>' +
          recent.map(function (o) {
            return '<tr><td>' + fmtDate(o.date) + '</td><td>' + A.esc(o.id) + '</td><td>' + A.esc(o.customer.name) + '<br><span class="muted small">' + A.esc(o.customer.phone) + '</span></td>' +
              '<td>' + shortItems(o) + '</td><td>' + A.money(o.total) + '</td><td>' + deliverySelect(o.id, o.deliveryType) + '</td><td>' + statusSelect(o.id, o.status) + '</td>' +
              '<td><button class="btn sm view-order" data-id="' + A.esc(o.id) + '">View</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty">No orders yet. Click “Sync Orders” to load orders from Google Sheets.</div>') +
      '</div>';
    bindStatusSelects(el);
    bindDeliverySelects(el);
    document.getElementById('dashSyncBtn').onclick = function (e) { runSync(e.currentTarget); };
    document.getElementById('dashExportBtn').onclick = function () { A.exportOrdersCSV(); };
    document.getElementById('viewAllOrdersBtn').onclick = function () { A.goTo('orders'); };
    bindViewOrderButtons(el);
  };

  /* ---------- Orders ---------- */
  A.orderFilter = { status: 'all', query: '', from: '', to: '' };
  A.renderOrders = function () {
    var all = A.getOrders();
    var f = A.orderFilter;
    var filtered = all.filter(function (o) {
      if (f.status !== 'all' && o.status !== f.status) return false;
      if (f.query) {
        var hay = [o.id, o.customer.name, o.customer.phone, o.awbCode, (o.items||[]).map(function(i){return i.name;}).join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(f.query.toLowerCase()) < 0) return false;
      }
      if (f.from) {
        var from = new Date(f.from + 'T00:00:00');
        if (!isNaN(from.getTime()) && new Date(o.date) < from) return false;
      }
      if (f.to) {
        var to = new Date(f.to + 'T23:59:59');
        if (!isNaN(to.getTime()) && new Date(o.date) > to) return false;
      }
      return true;
    });
    var el = document.getElementById('page-orders');
    el.innerHTML =
      '<div class="page-head"><h2>Orders</h2><div class="btn-row">' +
        '<button class="btn" id="syncOrdersBtn">Sync Orders</button>' +
        '<button class="btn" id="exportOrdersBtn">Export CSV</button>' +
        '<button class="btn primary" id="newOrderBtn">Add Order</button>' +
      '</div></div>' +
      '<form id="newOrderForm" class="form-box" hidden>' +
        '<h3>Manual order</h3>' +
        '<div class="form-row">' +
          '<div><label>Customer name *</label><input class="input" id="moName" required></div>' +
          '<div><label>Phone *</label><input class="input" id="moPhone" required></div>' +
          '<div><label>Payment</label><select class="input" id="moPay"><option value="cod">Cash on Delivery</option><option value="online">Online / Prepaid</option></select></div>' +
        '</div>' +
        '<div class="form-row"><div><label>Address *</label><input class="input" id="moAddress" required></div></div>' +
        '<div class="form-row">' +
          '<div><label>Product</label><select class="input" id="moProduct"></select></div>' +
          '<div><label>Quantity</label><input class="input" id="moQty" type="number" min="1" value="1"></div>' +
          '<div><label>Note (optional)</label><input class="input" id="moNote"></div>' +
        '</div>' +
        '<div class="btn-row"><button type="submit" class="btn primary">Save Order</button><button type="button" class="btn" id="cancelNewOrder">Cancel</button></div>' +
      '</form>' +
      '<div class="panel">' +
        '<div class="toolbar">' +
          '<select class="input" id="orderStatusFilter">' +
            ['all'].concat(STATUSES).map(function (st) {
              return '<option value="' + st + '"' + (f.status === st ? ' selected' : '') + '>' + (st === 'all' ? 'All statuses' : st) + '</option>';
            }).join('') +
          '</select>' +
          '<input class="input" id="orderSearch" placeholder="Search order, product, name, phone, AWB" value="' + A.esc(f.query) + '">' +
          '<label class="muted small" style="display:inline-flex;align-items:center;gap:6px;margin:0">From <input class="input" id="orderDateFrom" type="date" value="' + A.esc(f.from) + '" style="min-width:140px"></label>' +
          '<label class="muted small" style="display:inline-flex;align-items:center;gap:6px;margin:0">To <input class="input" id="orderDateTo" type="date" value="' + A.esc(f.to) + '" style="min-width:140px"></label>' +
          '<button class="btn sm" id="clearOrderDates">Clear dates</button>' +
          '<span class="muted small">' + filtered.length + ' of ' + all.length + ' orders</span>' +
        '</div>' +
        (filtered.length ? '<div class="table-wrap"><table><thead><tr><th>Date</th><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Delivery Type</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
          filtered.map(function (o) {
            return '<tr><td>' + fmtDate(o.date) + '</td><td>' + A.esc(o.id) + '</td><td>' + A.esc(o.customer.name) + '<br><span class="muted small">' + A.esc(o.customer.phone) + '</span></td>' +
              '<td>' + shortItems(o) + '</td><td>' + A.money(o.total) + '</td><td>' + deliverySelect(o.id, o.deliveryType) + '</td><td>' + statusSelect(o.id, o.status) + '</td>' +
              '<td class="btn-row"><button class="btn sm view-order" data-id="' + A.esc(o.id) + '">View</button><button class="btn sm danger del-order" data-id="' + A.esc(o.id) + '">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="empty">No matching orders.</div>') +
      '</div>';
    bindStatusSelects(el);
    bindDeliverySelects(el);
    bindViewOrderButtons(el);
    document.getElementById('syncOrdersBtn').onclick = function (e) { runSync(e.currentTarget); };
    document.getElementById('exportOrdersBtn').onclick = function () { A.exportOrdersCSV(filtered); };
    document.getElementById('orderStatusFilter').onchange = function (e) { A.orderFilter.status = e.target.value; A.renderOrders(); };
    var search = document.getElementById('orderSearch');
    search.oninput = function () { A.orderFilter.query = search.value.trim(); A.renderOrders(); var s = document.getElementById('orderSearch'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } };
    var fromDate = document.getElementById('orderDateFrom');
    var toDate = document.getElementById('orderDateTo');
    if (fromDate) fromDate.onchange = function () { A.orderFilter.from = fromDate.value; A.renderOrders(); };
    if (toDate) toDate.onchange = function () { A.orderFilter.to = toDate.value; A.renderOrders(); };
    var clearDates = document.getElementById('clearOrderDates');
    if (clearDates) clearDates.onclick = function () { A.orderFilter.from = ''; A.orderFilter.to = ''; A.renderOrders(); };
    var form = document.getElementById('newOrderForm');
    document.getElementById('newOrderBtn').onclick = function () {
      form.hidden = !form.hidden;
      if (!form.hidden) {
        document.getElementById('moProduct').innerHTML = A.getProducts().map(function (p) {
          return '<option value="' + A.esc(p.id) + '">' + A.esc(p.name) + ' — ' + A.money(p.price) + '</option>';
        }).join('');
      }
    };
    document.getElementById('cancelNewOrder').onclick = function () { form.hidden = true; };
    form.onsubmit = function (e) {
      e.preventDefault();
      var p = A.getProducts().find(function (x) { return x.id === document.getElementById('moProduct').value; });
      var qty = Math.max(1, parseInt(document.getElementById('moQty').value, 10) || 1);
      if (!p) return;
      var pay = document.getElementById('moPay').value;
      var rec = {
        id: uid('GRD-MAN'), date: new Date().toISOString(),
        customer: { name: document.getElementById('moName').value.trim(), phone: document.getElementById('moPhone').value.trim(), address: document.getElementById('moAddress').value.trim(), email: '' },
        items: [{ id: p.id, name: p.name, price: p.price, qty: qty, unit: p.unit, img: p.img }],
        subtotal: p.price * qty, shipping: 0, total: p.price * qty,
        payment: pay, status: pay === 'cod' ? 'pending' : 'paid',
        note: document.getElementById('moNote').value.trim(), source: 'manual'
      };
      var list = A.getOrders();
      list.unshift(rec);
      A.setOrders(list);
      A.toast('Order ' + rec.id + ' created');
      A.render();
    };
    el.querySelectorAll('.del-order').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-id');
        if (!confirm('Delete order ' + id + '?')) return;
        A.setOrders(A.getOrders().filter(function (o) { return String(o.id) !== String(id); }));
        A.toast('Order deleted');
        A.render();
      };
    });
    if (A.selectedOrderId) A.showOrderDetail(A.selectedOrderId);
  };

  function line(label, value) {
    return '<div class="detail-line"><span>' + label + '</span><strong>' + (value || '—') + '</strong></div>';
  }
  function bindViewOrderButtons(root) {
    (root || document).querySelectorAll('.view-order').forEach(function (b) {
      b.onclick = function () { A.showOrderDetail(b.getAttribute('data-id')); };
    });
  }
  A.showOrderDetail = function (id) {
    A.selectedOrderId = String(id);
    var o = A.getOrders().find(function (x) { return String(x.id) === String(id); });
    var box = document.getElementById('orderDetail');
    var modal = document.getElementById('orderModal');
    if (!box) return;
    if (!o) { A.closeOrderDrawer(); return; }
    var payLabel = o.payment === 'cod' ? 'Cash on Delivery' : (o.payment === 'online' ? 'Online / Prepaid' : (o.payment || '—'));
    var itemRows = (o.items || []).map(function (i) {
      return '<tr><td>' + A.esc(i.name) + '</td><td>' + A.esc(i.qty) + '</td><td>' + A.money(i.price) + '</td><td>' + A.money(i.price * i.qty) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="muted">No items recorded</td></tr>';

    box.innerHTML = '<div class="detail">' +
      '<div class="detail-head">' +
        '<div>' +
          '<h3 id="orderModalTitle">Order ' + A.esc(o.id) + '</h3>' +
          '<div class="muted small">Placed on ' + fmtDate(o.date) + ' &nbsp;·&nbsp; ' + A.esc(new Date(o.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })) + ' &nbsp;·&nbsp; Source: ' + A.esc(o.source || 'storefront') + '</div>' +
          '<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><span class="badge ' + A.esc(o.status) + '">' + A.esc(o.status) + '</span>' + (o.deliveryType ? '<span class="badge">' + A.esc(o.deliveryType) + '</span>' : '') + '</div>' +
        '</div>' +
        '<div class="btn-row"><button class="btn sm" id="printInvoiceBtn">Print Invoice</button><button class="btn sm" id="closeDetailBtn">Close</button></div>' +
      '</div>' +
      '<div class="detail-grid">' +
        '<div class="detail-card"><h4>Customer &amp; Address</h4>' +
          line('Name', A.esc(o.customer.name)) +
          line('Phone', A.esc(o.customer.phone)) +
          line('Email', A.esc(o.customer.email)) +
          line('Address', A.esc(o.customer.address || '—')) +
        '</div>' +
        '<div class="detail-card"><h4>Payment</h4>' +
          line('Method', A.esc(payLabel)) +
          line('Payment ID', A.esc(o.paymentId || '—')) +
          (o.advance > 0 ? line('Advance paid', A.money(o.advance) + (o.advancePaid ? ' (Received)' : ' (Pending)')) : '') +
          (o.advance > 0 ? line('Balance on delivery', A.money(o.balanceDue)) : '') +
          (o.advanceReference ? line('Advance reference', A.esc(o.advanceReference)) : '') +
          line('Subtotal', A.money(o.subtotal)) +
          (o.discount > 0 ? line('Discount', '-' + A.money(o.discount)) : '') +
          line('Shipping', A.money(o.shipping)) +
          '<div class="detail-line total"><span>Total</span><strong>' + A.money(o.total) + '</strong></div>' +
        '</div>' +
        '<div class="detail-card"><h4>Delivery &amp; Tracking</h4>' +
          line('Order status', A.esc(o.status)) +
          line('Delivery type', A.esc(o.deliveryType || 'Not set')) +
          line('Courier', A.esc(o.courierName || '—')) +
          line('AWB / Tracking', A.esc(o.awbCode || '—')) +
          (o.shiprocketOrderId ? line('Shiprocket ID', A.esc(o.shiprocketOrderId)) : '') +
          (o.note ? line('Note', A.esc(o.note)) : '') +
        '</div>' +
        '<div class="detail-card"><h4>Quick update</h4>' +
          '<div style="display:grid;gap:8px">' +
            '<label class="small muted">Delivery Type' + deliverySelect(o.id, o.deliveryType) + '</label>' +
            '<label class="small muted">Order Status' + statusSelect(o.id, o.status) + '</label>' +
          '</div>' +
        '</div>' +
        '<div class="detail-card full"><h4>Items</h4><div class="table-wrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Line total</th></tr></thead><tbody>' + itemRows + '</tbody></table></div></div>' +
      '</div>' +
      '<div class="detail-foot">' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;flex:1;min-width:260px">' +
          '<div><label class="small muted">Courier</label><input class="input" id="trkCourier" value="' + A.esc(o.courierName || '') + '" placeholder="Speed Post / Business Post"></div>' +
          '<div><label class="small muted">AWB / Tracking</label><input class="input" id="trkAwb" value="' + A.esc(o.awbCode || '') + '" placeholder="Tracking number"></div>' +
          '<div style="display:flex;align-items:flex-end"><button class="btn" id="saveTrkBtn">Save Tracking</button></div>' +
        '</div>' +
      '</div>' +
    '</div>';
    if (modal) modal.hidden = false;
    bindStatusSelects(box);
    bindDeliverySelects(box);
    document.getElementById('closeDetailBtn').onclick = function () { A.closeOrderDrawer(); };
    document.getElementById('printInvoiceBtn').onclick = function () { A.printInvoice(o); };
    document.getElementById('saveTrkBtn').onclick = function () {
      o.courierName = document.getElementById('trkCourier').value.trim();
      o.awbCode = document.getElementById('trkAwb').value.trim();
      var list = A.getOrders();
      var idx = list.findIndex(function (x) { return String(x.id) === String(o.id); });
      if (idx >= 0) list[idx] = o;
      A.setOrders(list);
      A.toast('Tracking saved');
      A.showOrderDetail(o.id);
    };
  };
  A.openOrderDrawer = A.showOrderDetail;
  A.closeOrderDrawer = function () {
    A.selectedOrderId = null;
    var box = document.getElementById('orderDetail');
    var modal = document.getElementById('orderModal');
    if (box) box.innerHTML = '';
    if (modal) modal.hidden = true;
  };

  A.printInvoice = function (o) {
    var area = document.getElementById('printArea');
    area.hidden = false;
    area.innerHTML = '<h2>GRADINA — Invoice</h2><p>Order: ' + A.esc(o.id) + '<br>Date: ' + fmtDate(o.date) + '<br>Status: ' + A.esc(o.status) + '</p>' +
      '<p><strong>Bill to:</strong> ' + A.esc(o.customer.name) + '<br>' + A.esc(o.customer.phone) + '<br>' + A.esc(o.customer.address) + '</p>' +
      '<table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>' +
      (o.items || []).map(function (i) {
        return '<tr><td>' + A.esc(i.name) + '</td><td>' + i.qty + '</td><td>' + A.money(i.price) + '</td><td>' + A.money(i.price * i.qty) + '</td></tr>';
      }).join('') + '</tbody></table><p><strong>Subtotal:</strong> ' + A.money(o.subtotal) + (o.discount > 0 ? '<br><strong>Discount:</strong> -' + A.money(o.discount) : '') + '<br><strong>Shipping:</strong> ' + A.money(o.shipping) + '<br><strong>Total:</strong> ' + A.money(o.total) + '</p>';
    window.print();
    setTimeout(function () { area.hidden = true; area.innerHTML = ''; }, 500);
  };

  /* ---------- Products ---------- */
  A.renderProducts = function () {
    var products = A.getProducts();
    var notice = localStorage.getItem(LS.hideNotice) === '1' ? '' :
      '<div class="notice" id="prodSyncNotice"><div><strong>Price sync:</strong> Product edits save here right away. To publish names/prices to all customers and checkout, click <strong>Copy Catalog JSON</strong>, set <code>PRODUCT_CATALOG_JSON</code> in Vercel (project <code>gradina-web</code>), and redeploy. Stock and visibility are published the same way.</div>' +
      '<button class="btn sm" id="dismissProdNotice">Hide</button></div>';
    var el = document.getElementById('page-products');
    el.innerHTML =
      '<div class="page-head"><h2>Products</h2><div class="btn-row">' +
        '<button class="btn" id="copyCatalogJsonBtn">Copy Catalog JSON</button>' +
        '<button class="btn primary" id="addProductBtn">Add Product</button>' +
      '</div></div>' + notice +
      '<form id="productForm" class="form-box" hidden>' +
        '<h3 id="productFormTitle">Add product</h3>' +
        '<input type="hidden" id="pfId">' +
        '<div class="form-row">' +
          '<div><label>Name *</label><input class="input" id="pfName" required></div>' +
          '<div><label>Price (INR) *</label><input class="input" id="pfPrice" type="number" min="1" required></div>' +
          '<div><label>Stock (0 = out of stock)</label><input class="input" id="pfStock" type="number" min="0" value="100"></div>' +
          '<div><label>Unit</label><input class="input" id="pfUnit" value="box"></div>' +
        '</div>' +
        '<div class="form-row">' +
          '<div><label>Status</label><select class="input" id="pfStatus"><option value="active">Active</option><option value="hidden">Hidden</option></select></div>' +
          '<div><label>Image URL / path</label><input class="input" id="pfImg" placeholder="images/... or https://..."></div>' +
          '<div><label>Description</label><input class="input" id="pfNote"></div>' +
        '</div>' +
        '<div class="btn-row"><button type="submit" class="btn primary">Save Product</button><button type="button" class="btn" id="cancelProductBtn">Cancel</button></div>' +
      '</form>' +
      '<div class="panel"><div class="table-wrap"><table><thead><tr><th>Name</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        products.map(function (p) {
          return '<tr><td>' + A.esc(p.name) + '<br><span class="muted small">' + A.esc(p.sku || p.id) + '</span></td>' +
            '<td>' + A.money(p.price) + ' / ' + A.esc(p.unit || 'box') + '</td>' +
            '<td>' + Number(p.stock || 0) + '</td>' +
            '<td><span class="badge ' + (p.status === 'hidden' ? '' : 'paid') + '">' + (p.status === 'hidden' ? 'Hidden' : 'Active') + '</span></td>' +
            '<td class="btn-row"><button class="btn sm edit-product" data-id="' + A.esc(p.id) + '">Edit</button>' +
            '<button class="btn sm danger del-product" data-id="' + A.esc(p.id) + '">Delete</button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
    var form = document.getElementById('productForm');
    document.getElementById('addProductBtn').onclick = function () {
      form.reset();
      document.getElementById('pfId').value = '';
      document.getElementById('productFormTitle').textContent = 'Add product';
      form.hidden = !form.hidden;
    };
    document.getElementById('cancelProductBtn').onclick = function () { form.hidden = true; };
    form.onsubmit = function (e) {
      e.preventDefault();
      var id = document.getElementById('pfId').value;
      var list = A.getProducts();
      var obj = {
        id: id || uid('PRD'),
        name: document.getElementById('pfName').value.trim(),
        price: Number(document.getElementById('pfPrice').value) || 0,
        stock: Math.max(0, parseInt(document.getElementById('pfStock').value, 10) || 0),
        unit: document.getElementById('pfUnit').value.trim() || 'box',
        status: document.getElementById('pfStatus').value,
        img: document.getElementById('pfImg').value.trim(),
        note: document.getElementById('pfNote').value.trim()
      };
      // Defaults for new products only; editing keeps the existing SKU, weight and dimensions
      var defaults = { category: 'Gradina Tissue', sku: id || uid('SKU'), hsn: '4818', tax: 0, weight: 0.35, length: 20, breadth: 12, height: 8 };
      if (id) {
        var idx = list.findIndex(function (p) { return p.id === id; });
        obj = Object.assign({}, defaults, idx >= 0 ? list[idx] : {}, obj);
        if (idx >= 0) list[idx] = obj; else list.push(obj);
      } else list.push(Object.assign({}, defaults, obj));
      A.setProducts(list);
      A.toast(id ? 'Product updated' : 'Product added');
      A.render();
    };
    el.querySelectorAll('.edit-product').forEach(function (b) {
      b.onclick = function () {
        var p = A.getProducts().find(function (x) { return x.id === b.getAttribute('data-id'); });
        if (!p) return;
        form.hidden = false;
        document.getElementById('productFormTitle').textContent = 'Edit product';
        document.getElementById('pfId').value = p.id;
        document.getElementById('pfName').value = p.name || '';
        document.getElementById('pfPrice').value = p.price || '';
        document.getElementById('pfStock').value = p.stock || 0;
        document.getElementById('pfUnit').value = p.unit || 'box';
        document.getElementById('pfStatus').value = p.status === 'hidden' ? 'hidden' : 'active';
        document.getElementById('pfImg').value = p.img || '';
        document.getElementById('pfNote').value = p.note || '';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
    });
    el.querySelectorAll('.del-product').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-id');
        if (!confirm('Delete this product?')) return;
        A.setProducts(A.getProducts().filter(function (p) { return p.id !== id; }));
        A.toast('Product deleted');
        A.render();
      };
    });
    document.getElementById('copyCatalogJsonBtn').onclick = A.copyServerCatalogJson;
    var dismiss = document.getElementById('dismissProdNotice');
    if (dismiss) dismiss.onclick = function () {
      try { localStorage.setItem(LS.hideNotice, '1'); } catch (e) {}
      var n = document.getElementById('prodSyncNotice');
      if (n) n.remove();
    };
  };

  /* ---------- Messages ---------- */
  A.renderMessages = function () {
    var msgs = A.getMessages().slice().reverse();
    var el = document.getElementById('page-messages');
    el.innerHTML = '<div class="page-head"><h2>Messages</h2></div>' +
      '<div class="panel">' + (msgs.length ? msgs.map(function (m) {
        return '<div class="msg"><p style="margin:0 0 4px"><strong>' + A.esc(m.name || m.phone || 'Visitor') + '</strong> ' +
          '<span class="muted small">' + A.esc(m.date || '') + '</span></p><p style="margin:0">' + A.esc(m.message || m.text || JSON.stringify(m)) + '</p></div>';
      }).join('') : '<div class="empty">No messages yet.</div>') + '</div>';
  };

  /* ---------- Settings ---------- */
  A.renderSettings = function () {
    var s = A.getSettings();
    var el = document.getElementById('page-settings');
    el.innerHTML =
      '<div class="page-head"><h2>Settings</h2></div>' +
      '<div class="panel">' +
        '<h3>Store</h3>' +
        '<div class="form-row">' +
          '<div><label>WhatsApp number (used on storefront)</label><input class="input" id="setPhone" value="' + A.esc(s.phone || '') + '" placeholder="918089718733"></div>' +
          '<div><label>Admin password</label><input class="input" id="setPassword" type="text" value="' + A.esc(localStorage.getItem(LS.password) || 'gradina123') + '"></div>' +
        '</div>' +
        '<div class="btn-row"><button class="btn primary" id="saveSettingsBtn">Save Settings</button></div>' +
      '</div>' +
      '<div class="panel">' +
        '<h3>Connections</h3><div id="integrationStatus"><div class="status-line"><span>Checking server configuration…</span></div></div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="page-head"><h3>Server product catalog</h3><button class="btn sm" id="copyCatalogBtn2">Copy Catalog JSON</button></div>' +
        '<p class="muted small">If you changed a price or product name, set <code>PRODUCT_CATALOG_JSON</code> to this JSON in Vercel (project <code>gradina-web</code>) and redeploy.</p>' +
        '<div class="code-block" id="catalogPreview">' + A.esc(JSON.stringify(A.buildServerCatalog(), null, 2)) + '</div>' +
      '</div>' +
      '<div class="panel">' +
        '<h3>Backup</h3>' +
        '<div class="btn-row">' +
          '<button class="btn" id="backupBtn">Download Backup</button>' +
          '<label class="btn" style="cursor:pointer">Restore Backup<input type="file" id="restoreInput" accept=".json" hidden></label>' +
          '<button class="btn danger" id="resetBtn">Reset Demo Data</button>' +
        '</div>' +
      '</div>';
    document.getElementById('saveSettingsBtn').onclick = function () {
      var phone = document.getElementById('setPhone').value.trim().replace(/[^0-9]/g, '');
      var pw = document.getElementById('setPassword').value.trim();
      if (pw.length < 4) { A.toast('Password must be at least 4 characters.', true); return; }
      A.setSettings({ phone: phone || '918089718733' });
      try { localStorage.setItem(LS.password, pw); } catch (e) {}
      A.toast('Settings saved');
    };
    document.getElementById('copyCatalogBtn2').onclick = A.copyServerCatalogJson;
    document.getElementById('backupBtn').onclick = function () {
      var data = {};
      Object.keys(LS).forEach(function (k) {
        if (k === 'password' || k === 'session' || k === 'hideNotice') return;
        var raw = localStorage.getItem(LS[k]);
        if (raw) { try { data[LS[k]] = JSON.parse(raw); } catch (e) { data[LS[k]] = raw; } }
      });
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'gradina-admin-backup.json';
      a.click();
      URL.revokeObjectURL(a.href);
    };
    document.getElementById('restoreInput').onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          Object.keys(LS).forEach(function (k) {
            if (data[LS[k]] != null) localStorage.setItem(LS[k], JSON.stringify(data[LS[k]]));
          });
          A.toast('Backup restored');
          A.render();
        } catch (err) { A.toast('Invalid backup file.', true); }
      };
      reader.readAsText(file);
    };
    document.getElementById('resetBtn').onclick = function () {
      if (!confirm('Reset orders and product edits back to demo data?')) return;
      [LS.orders, LS.products, LS.messages, LS.settings].forEach(function (k) { localStorage.removeItem(k); });
      A.toast('Demo data restored');
      A.render();
    };
    if (location.protocol !== 'file:') {
      fetch('/api/config', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (cfg) {
        var box = document.getElementById('integrationStatus');
        if (!box || !cfg) return;
        function line(name, ok, hint) {
          return '<div class="status-line"><span><strong>' + name + '</strong> — <span class="muted">' + hint + '</span></span>' +
            '<span class="badge ' + (ok ? 'paid' : '') + '">' + (ok ? 'Connected' : 'Not configured') + '</span></div>';
        }
        box.innerHTML =
          line('Google Sheets orders', !!cfg.sheetsEnabled, cfg.sheetsEnabled ? 'Orders sync across devices' : 'Set GOOGLE_SHEET_WEBAPP_URL in Vercel') +
          line('Razorpay payments', !!cfg.onlineEnabled, cfg.onlineEnabled ? 'Online checkout active' : 'Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET') +
          line('Shiprocket shipping', !!cfg.shippingEnabled, cfg.shippingEnabled ? 'Shipping rates active' : 'Set SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD and SHIPROCKET_PICKUP_LOCATION');
      }).catch(function () {});
    }
  };

  async function runSync(btn) {
    if (!btn) return;
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = 'Syncing…';
    var res = await A.syncOrdersFromSheet();
    btn.disabled = false;
    btn.textContent = old;
    A.toast(res.message, res.ok || res.configured === false ? '' : 'error');
  }

  /* ---------- Init ---------- */
  A.init = function () {
    var form = document.getElementById('loginForm');
    var err = document.getElementById('loginError');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!A.login(document.getElementById('loginPassword').value)) {
        err.hidden = false;
      } else {
        err.hidden = true;
      }
    });
    document.getElementById('logoutBtn').onclick = A.logout;
    document.getElementById('topSyncBtn').onclick = function (e) { runSync(e.currentTarget); };
    var backdrop = document.getElementById('orderModalBackdrop');
    if (backdrop) backdrop.onclick = A.closeOrderDrawer;
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') A.closeOrderDrawer();
    });
    document.querySelectorAll('#tabs .tab').forEach(function (t) {
      t.onclick = function () { A.goTo(t.getAttribute('data-page')); };
    });
    try {
      if (sessionStorage.getItem(LS.session) === '1') A.showApp();
    } catch (e) {}
  };
})();
