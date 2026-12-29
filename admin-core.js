/* Gradina Admin — Core state, storage, auth, routing & shared UI helpers */
window.Admin = window.Admin || {};

(function (A) {
  'use strict';

  A.LS = {
    products: 'ft_admin_products',
    orders: 'ft_orders',
    messages: 'ft_admin_messages',
    settings: 'ft_admin_settings',
    session: 'ft_admin_session',
    demoFlag: 'ft_admin_demo_v2'
  };

  A.ADMIN_PASSWORD = 'gradina123';
  A.CART_IMAGE_OPTIONS = [
    'images/product-facial-tissue-3-sq.webp',
    'images/product-facial-tissue-2-sq.webp',
    'images/product-facial-tissue-sq.webp',
    'images/product-facial-tissue-1-sq.webp',
    'images/product-toilet-roll-2-sq.webp',
    'images/product-toilet-roll-1-sq.webp',
    'images/product-toilet-roll-sq.webp',
    'images/product-toilet-roll-3-sq.webp'
  ];

  A.DEFAULT_PRODUCTS = [
    {id:'softra-facial-tissue', name:'Gradina Facial Tissue Box', price:120, unit:'box', category:'Gradina Tissue', img:'images/product-facial-tissue-3-sq.webp', note:'Gentle facial tissues for home, office and hospitality.', stock:120, status:'active', sku:'GRD-FT-01', hsn:'4818', tax:0, weight:0.35, length:20, breadth:12, height:8},
    {id:'softra-toilet-roll', name:'Gradina Soft Toilet Roll Pack', price:120, unit:'pack', category:'Gradina Tissue', img:'images/product-toilet-roll-2-sq.webp', note:'Soft, strong 2-ply toilet tissue for everyday use.', stock:200, status:'active', sku:'GRD-TR-01', hsn:'4818', tax:0, weight:0.45, length:20, breadth:12, height:12}
  ];

  A.DEFAULT_SETTINGS = {
    storeName: 'Gradina',
    email: 'support@gradina.com',
    phone: '918089718733',
    address: 'No.2/276-1 Kongu Nagar, K. Paramathi, Aravakurichi Subdistrict, Karur District, 639111',
    currency: '\u20B9',
    lowStock: 20
  };

  A.STATUSES = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];

  A.PAGE_META = {
    dashboard: { title: 'Dashboard', crumb: 'Overview' },
    orders: { title: 'Orders', crumb: 'Sales / Orders' },
    products: { title: 'Products', crumb: 'Catalog / Products' },
    customers: { title: 'Customers', crumb: 'Sales / Customers' },
    messages: { title: 'Customer Messages', crumb: 'Sales / Messages' },
    settings: { title: 'Settings & Integrations', crumb: 'Configuration' }
  };

  /* ---------------- Storage & data access ---------------- */
  A.clone = function (obj) { return JSON.parse(JSON.stringify(obj)); };

  A.loadJSON = function (key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return A.clone(fallback);
      var v = JSON.parse(raw);
      return v == null ? A.clone(fallback) : v;
    } catch (e) { return A.clone(fallback); }
  };

  A.saveJSON = function (key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { A.toast('Storage limit reached — could not save.', 'error'); }
  };

  A.getSettings = function () {
    return Object.assign({}, A.DEFAULT_SETTINGS, A.loadJSON(A.LS.settings, {}) || {});
  };
  A.setSettings = function (s) {
    A.saveJSON(A.LS.settings, Object.assign({}, A.getSettings(), s || {}));
  };

  A.getProducts = function () {
    var p = A.loadJSON(A.LS.products, null);
    if (Array.isArray(p)) return p;
    A.saveJSON(A.LS.products, A.clone(A.DEFAULT_PRODUCTS));
    return A.clone(A.DEFAULT_PRODUCTS);
  };
  A.setProducts = function (list) { A.saveJSON(A.LS.products, list); };

  function cleanOrderItems(raw) {
    if (Array.isArray(raw)) {
      return raw.filter(function (i) { return i != null; }).map(function (i) {
        if (typeof i !== 'object') {
          return { id: '', name: String(i), price: 0, qty: 1, unit: '', img: '' };
        }
        return {
          id: i.id || '',
          name: String(i.name || i.title || 'Item'),
          price: Number(i.price != null ? i.price : (i.unitPrice || 0)) || 0,
          qty: Math.max(1, Number(i.qty || i.quantity) || 1),
          unit: i.unit || '',
          img: i.img || ''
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
    var id = raw.id || raw.orderId || raw['Order ID'] || ('ORD-' + Math.random().toString(36).slice(2, 8).toUpperCase());
    var c = raw.customer;
    if (!c || typeof c !== 'object') c = {};
    var t = raw.totals && typeof raw.totals === 'object' ? raw.totals : {};
    var items = cleanOrderItems(raw.items != null ? raw.items : raw['Items']);
    var dateVal = raw.date || raw.createdAt || raw.Timestamp || new Date().toISOString();
    var d = new Date(dateVal);
    var isoDate = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();

    var subtotal = raw.subtotal != null ? Number(raw.subtotal) : (t.subtotal != null ? Number(t.subtotal) : items.reduce(function (s, i) { return s + i.price * i.qty; }, 0));
    var shipping = raw.shipping != null ? Number(raw.shipping) : (t.shipping != null ? Number(t.shipping) : (raw['Shipping (INR)'] != null && raw['Shipping (INR)'] !== '' ? Number(raw['Shipping (INR)']) : 0));
    var totalRaw = raw.total != null && raw.total !== '' ? raw.total : (t.total != null && t.total !== '' ? t.total : (raw['Total (INR)'] != null && raw['Total (INR)'] !== '' ? raw['Total (INR)'] : null));
    var total = totalRaw != null ? (Number(totalRaw) || 0) : (subtotal + shipping);

    var payMethod = raw.payment || raw.paymentMethod || raw['Payment Method'] || '';
    var payStatus = String(raw.paymentStatus || raw['Payment Status'] || '').toLowerCase();
    var rawStatus = String(raw.status || '').toLowerCase();
    var st = rawStatus;
    if (['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'].indexOf(st) < 0) {
      if (payStatus === 'delivered') st = 'delivered';
      else if (payStatus === 'shipped') st = 'shipped';
      else if (payStatus === 'captured' || payStatus === 'paid' || payStatus === 'authorized') st = 'paid';
      else if (payStatus.indexOf('cancel') >= 0) st = 'cancelled';
      else st = 'pending';
    }

    var addr = c.address || raw.address || raw['Address'] || '';
    if (!addr && c.address1) {
      addr = [c.address1, c.address2, c.city, c.state, c.pincode].filter(Boolean).join(', ');
    }

    var shipment = raw.shipment && typeof raw.shipment === 'object' ? raw.shipment : {};
    var pmLower = String(payMethod).toLowerCase();
    var paymentKind = (pmLower === 'cod' || pmLower.indexOf('cash') >= 0) ? 'cod' : (pmLower ? pmLower : (raw.paymentId ? 'online' : ''));
    var label = raw.paymentLabel || (paymentKind === 'cod' ? 'Cash on Delivery' : (paymentKind ? 'Online payment' : ''));

    return {
      id: String(id),
      date: isoDate,
      customer: {
        name: String(c.name || raw['Customer Name'] || 'Customer'),
        phone: String(c.phone || raw.Phone || ''),
        email: String(c.email || raw.Email || ''),
        address: String(addr)
      },
      items: items,
      subtotal: Number(subtotal) || 0,
      shipping: Number(shipping) || 0,
      total: total,
      payment: paymentKind,
      paymentLabel: label,
      paymentId: raw.paymentId || raw['Payment ID'] || '',
      note: raw.note || c.note || raw['Customer Note'] || '',
      status: st,
      source: raw.source || (raw.orderId ? 'website' : 'storefront'),
      shiprocketOrderId: raw.shiprocketOrderId || shipment.shiprocketOrderId || raw['Shiprocket Order ID'] || '',
      shipmentId: raw.shipmentId || shipment.shipmentId || raw['Shipment ID'] || '',
      awbCode: raw.awbCode || shipment.awbCode || raw['AWB Code'] || '',
      courierName: raw.courierName || shipment.courierName || raw.Courier || '',
      history: Array.isArray(raw.history) ? raw.history : [],
      demo: !!raw.demo
    };
  };

  A.getOrders = function () {
    var o = A.loadJSON(A.LS.orders, []);
    if (!Array.isArray(o)) return [];
    var normalized = o.map(A.normalizeOrder);
    return normalized.sort(function (a, b) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  };
  A.setOrders = function (list) { A.saveJSON(A.LS.orders, (list || []).map(A.normalizeOrder)); };

  /* Sync orders from Google Sheets via the server endpoint (works across browsers/devices) */
  A.syncOrdersFromSheet = async function () {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;
    try {
      var res = await fetch('/api/admin-orders', controller ? { signal: controller.signal } : {});
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || 'Sync failed (HTTP ' + res.status + ').');
      if (!data.configured) {
        return { ok: false, configured: false, message: data.message || 'Google Sheets is not connected yet.' };
      }
      var incoming = Array.isArray(data.orders) ? data.orders.map(A.normalizeOrder) : [];
      var local = A.getOrders();
      var byId = {};
      local.forEach(function (o) { byId[o.id] = o; });

      var added = 0, updated = 0;
      incoming.forEach(function (s) {
        if (byId[s.id]) {
          // Preserve local admin status overrides if status differs and local history exists
          var prev = byId[s.id];
          var merged = Object.assign({}, s, {
            status: prev.history && prev.history.length ? prev.status : s.status,
            history: prev.history || s.history,
            demo: prev.demo || false
          });
          byId[s.id] = merged;
          updated++;
        } else {
          byId[s.id] = s;
          added++;
        }
      });
      var mergedList = Object.keys(byId).map(function (k) { return byId[k]; });
      A.setOrders(mergedList);
      A.render();
      return { ok: true, count: incoming.length, added: added, updated: updated, message: incoming.length ? ('Synced ' + incoming.length + ' orders from Google Sheets (' + added + ' new).') : 'Connected to Google Sheets — no orders in the sheet yet.' };
    } catch (e) {
      return { ok: false, configured: null, message: e.name === 'AbortError' ? 'Sync timed out — please try again.' : (e.message || 'Could not reach the order server. Run node server.js to enable live sync.') };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  A.getMessages = function () {
    var m = A.loadJSON(A.LS.messages, null);
    if (Array.isArray(m)) return m;
    var now = Date.now();
    var seeded = [
      {id:'MSG-1042', name:'Anjali Menon', contact:'anjali@example.com', subject:'Bulk order inquiry', message:'Hi, we would like to order 200 facial tissue boxes for our office in Kochi. Please share bulk pricing and delivery timeline.', date:new Date(now - 1000*60*60*5).toISOString(), status:'new'},
      {id:'MSG-1041', name:'Rahul K.', contact:'+91 98765 43210', subject:'Delivery to Trivandrum', message:'Do you deliver to Trivandrum? Also want to know if toilet rolls are available in larger packs.', date:new Date(now - 1000*60*60*26).toISOString(), status:'new'},
      {id:'MSG-1040', name:'Hotel Lakeview', contact:'purchase@lakeview.example', subject:'Monthly supply arrangement', message:'We are interested in a monthly supply arrangement for tissues. Please contact us with your catalog and wholesale rates.', date:new Date(now - 1000*60*60*72).toISOString(), status:'resolved'}
    ];
    A.saveJSON(A.LS.messages, seeded);
    return seeded;
  };
  A.setMessages = function (list) { A.saveJSON(A.LS.messages, list); };

  /* ---------------- Formatting & helpers ---------------- */
  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m];
    });
  };

  A.cur = function () { return A.getSettings().currency || '\u20B9'; };
  A.money = function (n) {
    var num = Number(n || 0);
    var str = num % 1 !== 0 ? num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : num.toLocaleString('en-IN');
    return A.cur() + str;
  };
  A.moneyCompact = function (n) {
    var num = Number(n || 0);
    if (num >= 10000000) return A.cur() + (num / 10000000).toFixed(2) + 'Cr';
    if (num >= 100000) return A.cur() + (num / 100000).toFixed(2) + 'L';
    if (num >= 1000) return A.cur() + (num / 1000).toFixed(1) + 'k';
    return A.money(num);
  };

  A.fmtDate = function (iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };
  A.fmtDateTime = function (iso) {
    if (!iso) return '-';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return A.fmtDate(iso) + ', ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };
  A.timeAgo = function (iso) {
    var diff = Date.now() - new Date(iso).getTime();
    if (isNaN(diff)) return '';
    var m = Math.floor(diff / 60000);
    if (m < 1) return 'Just now';
    if (m < 60) return m + 'm ago';
    var h = Math.floor(m / 60);
    if (h < 24) return h + 'h ago';
    var d = Math.floor(h / 24);
    if (d < 30) return d + 'd ago';
    return A.fmtDate(iso);
  };

  A.uid = function (prefix) {
    return (prefix || 'ID') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase() + Date.now().toString().slice(-5);
  };

  A.orderDate = function (o) { return o.date || o.createdAt || o.Timestamp || new Date().toISOString(); };
  A.orderStatus = function (o) {
    var s = String(o.status || '').toLowerCase();
    if (s === 'paid' || s === 'delivered' || s === 'processing' || s === 'shipped' || s === 'cancelled') return s;
    return 'pending';
  };
  A.orderItems = function (o) {
    if (Array.isArray(o.items)) return o.items;
    if (typeof o.items === 'string' && o.items.trim()) {
      return o.items.split('|').map(function (part) {
        var m = part.trim().match(/^(.*)\s+x\s+(\d+)/);
        return m ? { name: m[1], qty: Number(m[2]), price: 0 } : { name: part.trim(), qty: 1, price: 0 };
      });
    }
    return [];
  };
  A.orderTotal = function (o) {
    if (o.total != null && o.total !== '') return Number(o.total) || 0;
    if (o.totals && o.totals.total != null) return Number(o.totals.total) || 0;
    return A.orderItems(o).reduce(function (s, i) { return s + (Number(i.price) || 0) * (Number(i.qty) || 1); }, 0);
  };
  A.orderQty = function (o) {
    return A.orderItems(o).reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
  };

  A.statusBadge = function (status, label) {
    var s = String(status || 'pending').toLowerCase();
    var text = label || (s.charAt(0).toUpperCase() + s.slice(1));
    return '<span class="badge b-' + A.esc(s) + '">' + A.esc(text) + '</span>';
  };

  A.statusSelectHtml = function (order) {
    var st = A.orderStatus(order);
    var opts = A.STATUSES.map(function (s) {
      return '<option value="' + s + '"' + (s === st ? ' selected' : '') + '>' + s.charAt(0).toUpperCase() + s.slice(1) + '</option>';
    }).join('');
    return '<select class="status-select b-' + st + '" data-order-status="' + A.esc(order.id) + '" title="Change order status">' + opts + '</select>';
  };

  A.paymentBadge = function (o) {
    var p = String(o.payment || o.paymentMethod || '').toLowerCase();
    if (p === 'cod' || p.indexOf('cash') >= 0) return '<span class="badge no-dot b-cod">COD</span>';
    var label = o.paymentLabel || (p ? p.toUpperCase() : 'Online');
    if (p === 'online' || p.indexOf('razorpay') >= 0 || p.indexOf('online') >= 0) label = 'Online';
    if (p === 'upi') label = 'UPI';
    if (p === 'card') label = 'Card';
    if (p === 'netbanking') label = 'NetBanking';
    return '<span class="badge no-dot b-online">' + A.esc(label) + '</span>';
  };

  A.productThumbForItem = function (item) {
    if (item.img) return item.img;
    var prods = A.getProducts();
    var match = prods.find(function (p) { return p.id === item.id; }) ||
      prods.find(function (p) { return p.name === item.name; });
    return match ? match.img : 'images/gradina-logo.png';
  };

  A.initials = function (name) {
    var parts = String(name || 'U').trim().split(/\s+/);
    return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : '')).toUpperCase();
  };

  A.avatarColors = ['#DBEAFE', '#D1FAE5', '#FEF3C7', '#EDE9FE', '#FCE7F3', '#E0E7FF', '#CFFAFE'];
  A.customerAvatar = function (name, size) {
    var idx = 0;
    var s = String(name || '');
    for (var i = 0; i < s.length; i++) idx = (idx + s.charCodeAt(i)) % A.avatarColors.length;
    var fg = ['#1D4ED8', '#047857', '#B45309', '#6D28D9', '#BE185D', '#4338CA', '#0E7490'][idx];
    var st = size ? 'style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.36) + 'px;background:' + A.avatarColors[idx] + ';color:' + fg + '"' : 'style="background:' + A.avatarColors[idx] + ';color:' + fg + '"';
    return '<span class="avatar" ' + st + '>' + A.esc(A.initials(name)) + '</span>';
  };

  /* ---------------- Demo data seeding ---------------- */
  A.seedDemoOrders = function (count) {
    var products = A.getProducts();
    if (!products.length) products = A.clone(A.DEFAULT_PRODUCTS);
    var firstNames = ['Priya', 'Arjun', 'Meera', 'Suresh', 'Fathima', 'Rahul', 'Divya', 'Karthik', 'Anjali', 'Vikram', 'Lakshmi', 'Naveen', 'Sneha', 'Ravi', 'Deepa', 'Manoj', 'Kavya', 'Sandeep'];
    var lastNames = ['Nair', 'Das', 'Joseph', 'Kumar', 'R.', 'Menon', 'Iyer', 'Sharma', 'Pillai', 'Reddy', 'Verma', 'Khan'];
    var cities = [
      { a: 'Kakkanad, Kochi', s: 'Kerala', p: '682030' },
      { a: 'Pattom, Thiruvananthapuram', s: 'Kerala', p: '695004' },
      { a: 'Kaloor, Kochi', s: 'Kerala', p: '682017' },
      { a: 'Thrissur', s: 'Kerala', p: '680001' },
      { a: 'Calicut', s: 'Kerala', p: '673001' },
      { a: 'Peelamedu, Coimbatore', s: 'Tamil Nadu', p: '641004' },
      { a: 'Indiranagar, Bengaluru', s: 'Karnataka', p: '560038' },
      { a: 'Adyar, Chennai', s: 'Tamil Nadu', p: '600020' }
    ];
    var statuses = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'delivered', 'delivered', 'delivered', 'shipped', 'processing'];
    var payMethods = ['online', 'cod', 'online', 'online', 'cod'];
    var now = Date.now();
    var existing = A.getOrders();
    var n = count || 24;
    var created = [];
    for (var i = 0; i < n; i++) {
      var c = cities[i % cities.length];
      var fn = firstNames[i % firstNames.length] + ' ' + lastNames[(i * 3) % lastNames.length];
      var itemCount = (i % 3 === 0) ? 2 : 1;
      var items = [];
      for (var j = 0; j < itemCount; j++) {
        var p = products[(i + j) % products.length];
        var qty = 1 + ((i + j) % 4);
        items.push({ id: p.id, name: p.name, price: p.price, qty: qty, unit: p.unit, img: p.img });
      }
      var subtotal = items.reduce(function (s, it) { return s + it.price * it.qty; }, 0);
      var shipping = subtotal >= 499 ? 0 : 49;
      var st = statuses[i % statuses.length];
      var pay = payMethods[i % payMethods.length];
      var daysAgo = (i * 1.27) + 0.02;
      var dateIso = new Date(now - daysAgo * 86400000).toISOString();
      var phone = '9' + String(100000000 + ((i * 7349837) % 899999999)).slice(0, 9);
      var hasShip = st === 'shipped' || st === 'delivered';
      created.push({
        id: 'GRD-' + dateIso.slice(5, 10).replace('-', '') + '-' + (1000 + i * 37).toString(36).toUpperCase().slice(0, 4),
        date: dateIso,
        customer: {
          name: fn,
          phone: phone,
          email: fn.toLowerCase().replace(/[^a-z]/g, '') + i + '@gmail.com',
          address: c.a + ', ' + c.s + ' ' + c.p
        },
        items: items,
        total: subtotal + shipping,
        shipping: shipping,
        payment: pay,
        paymentLabel: pay === 'cod' ? 'Cash on Delivery' : 'Online payment (Razorpay)',
        paymentId: pay === 'online' ? 'pay_' + Math.random().toString(36).slice(2, 12) : '',
        note: i % 5 === 0 ? 'Please deliver before evening' : '',
        status: st,
        source: 'website',
        awbCode: hasShip ? 'SR' + (908712340000 + i * 137) : '',
        courierName: hasShip ? (i % 2 === 0 ? 'Delhivery' : 'BlueDart') : '',
        demo: true
      });
    }
    var all = created.concat(existing);
    A.setOrders(all);
    try { localStorage.setItem(A.LS.demoFlag, '1'); } catch (e) {}
    return created.length;
  };

  /* ---------------- Auth ---------------- */
  A.isAuthed = function () {
    try { return sessionStorage.getItem(A.LS.session) === '1'; } catch (e) { return false; }
  };
  A.setAuthed = function (v) {
    try { if (v) sessionStorage.setItem(A.LS.session, '1'); else sessionStorage.removeItem(A.LS.session); } catch (e) {}
  };
  A.showLogin = function () {
    document.getElementById('app').classList.remove('ready');
    document.getElementById('loginView').style.display = 'flex';
  };
  A.showApp = function () {
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('app').classList.add('ready');
    A.render();
    A.closeSidebar();
    if (!A.autoSyncDone) {
      A.autoSyncDone = true;
      // Silent first sync so real customer orders from Google Sheets appear automatically
      setTimeout(function () {
        A.syncOrdersFromSheet().then(function (res) {
          if (res && res.ok && (res.added > 0 || res.updated > 0)) {
            A.toast(res.message);
          }
        }).catch(function () {});
      }, 700);
    }
  };

  /* ---------------- State & Router ---------------- */
  A.state = {
    page: 'dashboard',
    dashRange: '30',
    orderQuery: '',
    orderStatus: 'all',
    orderSort: 'newest',
    orderPage: 1,
    selectedOrders: {},
    productQuery: '',
    productCategory: 'all',
    productStatus: 'all',
    customerQuery: '',
    messageQuery: '',
    messageStatus: 'all',
    drawerOrderId: null,
    settingsTab: 'store'
  };

  A.goTo = function (page) {
    if (!A.PAGE_META[page]) page = 'dashboard';
    A.state.page = page;
    document.querySelectorAll('.nav-item[data-page]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-page') === page);
    });
    document.querySelectorAll('.page').forEach(function (sec) {
      sec.classList.toggle('active', sec.id === 'page-' + page);
    });
    var meta = A.PAGE_META[page];
    document.getElementById('topbarTitle').textContent = meta.title;
    document.getElementById('crumbPage').textContent = meta.crumb;
    document.title = meta.title + ' | Gradina Admin';
    A.render();
    A.closeSidebar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  A.render = function () {
    A.updateBadges();
    var s = A.state;
    var map = {
      dashboard: A.renderDashboard,
      orders: A.renderOrders,
      products: A.renderProducts,
      customers: A.renderCustomers,
      messages: A.renderMessages,
      settings: A.renderSettings
    };
    if (typeof map[s.page] === 'function') map[s.page]();
    if (s.drawerOrderId && typeof A.renderOrderDrawer === 'function') {
      var exists = A.getOrders().some(function (o) { return String(o.id) === String(s.drawerOrderId); });
      if (exists) A.renderOrderDrawer(s.drawerOrderId); else A.closeOrderDrawer();
    }
  };

  A.updateBadges = function () {
    var orders = A.getOrders();
    var open = orders.filter(function (o) { return ['pending', 'paid', 'processing'].indexOf(A.orderStatus(o)) >= 0; });
    var products = A.getProducts();
    var msgs = A.getMessages();
    var newMsgs = msgs.filter(function (m) { return m.status === 'new'; });

    document.getElementById('navOrderBadge').textContent = open.length;
    document.getElementById('navProdBadge').textContent = products.filter(function (p) { return p.status !== 'hidden'; }).length;
    document.getElementById('navProdBadge').style.display = products.length ? '' : 'none';
    var custMap = {};
    orders.forEach(function (o) {
      var ph = (o.customer && o.customer.phone) || (o.customer && o.customer.name) || o.id;
      custMap[ph] = true;
    });
    document.getElementById('navCustBadge').textContent = Object.keys(custMap).length;

    var msgBadge = document.getElementById('navMsgBadge');
    msgBadge.classList.toggle('hidden', newMsgs.length === 0);
    msgBadge.textContent = newMsgs.length;

    document.getElementById('notifDot').classList.toggle('hidden', open.length === 0);
    var notifList = document.getElementById('notifList');
    if (!notifList) return;
    if (!open.length) {
      notifList.innerHTML = '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px">All caught up! No pending orders.</div>';
    } else {
      notifList.innerHTML = open.slice(0, 5).map(function (o) {
        return '<div class="dropdown-item" data-open-order="' + A.esc(o.id) + '">' +
          '<div class="flex-between"><span class="cell-main">' + A.esc(o.id) + '</span>' + A.statusBadge(A.orderStatus(o)) + '</div>' +
          '<div class="cell-sub">' + A.esc((o.customer && o.customer.name) || 'Customer') + ' &bull; ' + A.money(A.orderTotal(o)) + ' &bull; ' + A.timeAgo(A.orderDate(o)) + '</div></div>';
      }).join('') + '<div class="dropdown-item" data-page-link="orders" style="text-align:center;color:var(--primary);font-weight:600">View all orders &rarr;</div>';
    }

    var sName = A.getSettings().storeName || 'Gradina';
    var el = document.getElementById('storeSwitchName');
    if (el) el.textContent = sName + ' Store';
  };

  A.closeSidebar = function () {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
  };

  /* ---------------- Toast, Modal, Confirm, Download ---------------- */
  A.toast = function (msg, type) {
    var wrap = document.getElementById('toastWrap');
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = '<span>' + (type === 'error' ? '&#9888;' : '&#10003;') + '</span><span>' + A.esc(msg) + '</span>';
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity .25s';
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 3200);
  };

  A.openModal = function (title, bodyHtml, footHtml, large) {
    document.getElementById('modalTitle').innerHTML = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFoot').innerHTML = footHtml || '';
    document.getElementById('modalBox').classList.toggle('modal-lg', !!large);
    document.getElementById('modalBackdrop').classList.add('open');
  };
  A.closeModal = function () {
    document.getElementById('modalBackdrop').classList.remove('open');
  };
  A.confirm = function (opts) {
    var body = '<p style="margin:0;font-size:14px;line-height:1.65;color:var(--ink-2)">' + (opts.message || '') + '</p>';
    var foot = '<button class="btn btn-ghost" data-close-modal>Cancel</button>' +
      '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" id="confirmActionBtn">' + A.esc(opts.confirmText || 'Confirm') + '</button>';
    A.openModal(A.esc(opts.title || 'Confirm'), body, foot, false);
    document.getElementById('confirmActionBtn').onclick = function () {
      A.closeModal();
      if (typeof opts.onConfirm === 'function') opts.onConfirm();
    };
  };

  A.downloadFile = function (filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
  };

  A.toCSV = function (rows) {
    return rows.map(function (row) {
      return row.map(function (v) {
        var s = v == null ? '' : String(v);
        if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
        return s;
      }).join(',');
    }).join('\r\n');
  };

  /* ---------------- Order helpers ---------------- */
  A.pushStatusToSheet = function (orderId, status) {
    try {
      fetch('/api/admin-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'updateStatus', orderId: orderId, status: status })
      }).catch(function () {});
    } catch (e) {}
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
    A.toast('Order ' + o.id + ' marked as ' + status);
  };

  A.copyText = function (text, label) {
    function done() { A.toast(label || 'Copied to clipboard'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      document.body.removeChild(ta);
    }
  };

  /* ---------------- Init & global bindings ---------------- */
  A.init = function () {
    // Seed demo orders once for a rich first-run experience
    var orders = A.getOrders();
    var seeded = false;
    try { seeded = localStorage.getItem(A.LS.demoFlag) === '1'; } catch (e) {}
    if (!orders.length && !seeded) A.seedDemoOrders(24);

    // Login form
    document.getElementById('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var pass = document.getElementById('loginPassword').value || '';
      var expected = A.ADMIN_PASSWORD;
      try { expected = localStorage.getItem('ft_admin_custom_password') || expected; } catch (err) {}
      if (pass === expected) {
        document.getElementById('loginError').style.display = 'none';
        A.setAuthed(true);
        A.showApp();
        A.toast('Welcome back to Gradina Admin.');
      } else {
        document.getElementById('loginError').style.display = 'block';
      }
    });

    document.getElementById('logoutBtn').addEventListener('click', function () {
      A.setAuthed(false);
      A.closeModal();
      A.closeOrderDrawer && A.closeOrderDrawer();
      A.showLogin();
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', function () {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarOverlay').classList.add('open');
    });
    document.getElementById('sidebarOverlay').addEventListener('click', A.closeSidebar);

    document.getElementById('notifBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      document.getElementById('notifDropdown').classList.toggle('open');
    });

    document.getElementById('topQuickAdd').addEventListener('click', function () {
      if (A.openProductModal) A.openProductModal(null);
    });

    document.getElementById('modalBackdrop').addEventListener('click', function (e) {
      if (e.target.id === 'modalBackdrop') A.closeModal();
    });

    document.addEventListener('click', function (e) {
      var t = e.target;
      var closeBtn = t.closest('[data-close-modal]');
      if (closeBtn) { A.closeModal(); return; }

      var nav = t.closest('[data-page]');
      if (nav) { A.goTo(nav.getAttribute('data-page')); return; }

      var link = t.closest('[data-page-link]');
      if (link) { A.goTo(link.getAttribute('data-page-link')); return; }

      var openOrder = t.closest('[data-open-order]');
      if (openOrder) {
        e.stopPropagation();
        document.getElementById('notifDropdown').classList.remove('open');
        if (A.openOrderDrawer) A.openOrderDrawer(openOrder.getAttribute('data-open-order'));
        return;
      }

      if (!t.closest('.notif-wrap')) {
        document.getElementById('notifDropdown').classList.remove('open');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (document.getElementById('modalBackdrop').classList.contains('open')) A.closeModal();
        else if (document.getElementById('orderDrawer').classList.contains('open') && A.closeOrderDrawer) A.closeOrderDrawer();
      }
    });

    // Cross-tab sync so storefront orders appear in admin live
    window.addEventListener('storage', function (e) {
      if (e.key && [A.LS.orders, A.LS.products, A.LS.settings, A.LS.messages].indexOf(e.key) >= 0 && A.isAuthed()) {
        A.render();
      }
    });

    if (A.isAuthed()) A.showApp(); else A.showLogin();
  };
})(window.Admin);
