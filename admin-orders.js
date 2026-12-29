/* Gradina Admin — Orders management, detail drawer, tracking, invoices */
(function (A) {
  'use strict';

  var PAGE_SIZE = 10;

  function filteredOrders() {
    var s = A.state;
    var q = s.orderQuery.trim().toLowerCase();
    return A.getOrders().filter(function (o) {
      if (s.orderStatus !== 'all' && A.orderStatus(o) !== s.orderStatus) return false;
      if (!q) return true;
      var c = o.customer || {};
      var hay = [
        o.id, c.name, c.phone, c.email, c.address, o.awbCode, o.payment, o.paymentId,
        A.orderItems(o).map(function (i) { return i.name; }).join(' ')
      ].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    }).sort(function (a, b) {
      if (s.orderSort === 'oldest') return new Date(A.orderDate(a)) - new Date(A.orderDate(b));
      if (s.orderSort === 'highest') return A.orderTotal(b) - A.orderTotal(a);
      if (s.orderSort === 'lowest') return A.orderTotal(a) - A.orderTotal(b);
      return new Date(A.orderDate(b)) - new Date(A.orderDate(a));
    });
  }

  A.exportOrdersCSV = function (orders) {
    orders = orders || filteredOrders();
    if (!orders.length) { A.toast('No orders to export.', 'error'); return; }
    var rows = [['Order ID', 'Date', 'Customer Name', 'Phone', 'Email', 'Address', 'Items', 'Subtotal', 'Shipping', 'Total (INR)', 'Payment Method', 'Status', 'AWB Code', 'Courier', 'Note']];
    orders.forEach(function (o) {
      var c = o.customer || {};
      var items = A.orderItems(o).map(function (i) { return i.name + ' x ' + (i.qty || 1); }).join(' | ');
      var subtotal = A.orderItems(o).reduce(function (s, i) { return s + (Number(i.price) || 0) * (Number(i.qty) || 1); }, 0);
      rows.push([
        o.id, A.fmtDateTime(A.orderDate(o)), c.name || '', c.phone || '', c.email || '', c.address || '',
        items, subtotal, o.shipping || 0, A.orderTotal(o), o.paymentLabel || o.payment || '',
        A.orderStatus(o), o.awbCode || '', o.courierName || '', o.note || ''
      ]);
    });
    A.downloadFile('gradina-orders-' + new Date().toISOString().slice(0, 10) + '.csv', '\uFEFF' + A.toCSV(rows), 'text/csv;charset=utf-8');
    A.toast('Exported ' + orders.length + ' orders to CSV.');
  };

  A.renderOrders = function () {
    var el = document.getElementById('page-orders');
    var all = A.getOrders();
    var s = A.state;

    var tabs = [{ key: 'all', label: 'All' }, { key: 'pending', label: 'Pending' }, { key: 'paid', label: 'Paid' }, { key: 'processing', label: 'Processing' }, { key: 'shipped', label: 'Shipped' }, { key: 'delivered', label: 'Delivered' }, { key: 'cancelled', label: 'Cancelled' }];
    var tabHtml = tabs.map(function (t) {
      var count = t.key === 'all' ? all.length : all.filter(function (o) { return A.orderStatus(o) === t.key; }).length;
      return '<button class="filter-tab ' + (s.orderStatus === t.key ? 'active' : '') + '" data-order-tab="' + t.key + '">' +
        A.esc(t.label) + '<span class="tab-count">' + count + '</span></button>';
    }).join('');

    var list = filteredOrders();
    var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (s.orderPage > totalPages) s.orderPage = totalPages;
    var pageItems = list.slice((s.orderPage - 1) * PAGE_SIZE, s.orderPage * PAGE_SIZE);

    var selectedIds = Object.keys(s.selectedOrders).filter(function (id) { return s.selectedOrders[id]; });
    var allPageSelected = pageItems.length > 0 && pageItems.every(function (o) { return s.selectedOrders[o.id]; });

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Orders</h2><p>Track, manage and fulfill customer orders. Changes sync with your storefront session.</p></div>' +
        '<div class="page-actions">' +
          '<button class="btn btn-ghost" id="syncOrdersBtn"><svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3"/></svg><span>Sync Orders</span></button>' +
          '<button class="btn btn-ghost" id="exportOrdersBtn"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>Export CSV</button>' +
          '<button class="btn btn-primary" id="newOrderBtn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Create Order</button>' +
        '</div>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="filter-tabs">' + tabHtml + '</div>' +
        '<div class="toolbar">' +
          '<div class="toolbar-left">' +
            '<div class="search-box"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input id="orderSearchInput" type="text" placeholder="Search order ID, customer, phone, AWB..." value="' + A.esc(s.orderQuery) + '"></div>' +
          '</div>' +
          '<div class="toolbar-right">' +
            '<select class="input" id="orderSortSelect" style="width:auto;min-width:170px;padding:8px 32px 8px 12px">' +
              '<option value="newest"' + (s.orderSort === 'newest' ? ' selected' : '') + '>Newest first</option>' +
              '<option value="oldest"' + (s.orderSort === 'oldest' ? ' selected' : '') + '>Oldest first</option>' +
              '<option value="highest"' + (s.orderSort === 'highest' ? ' selected' : '') + '>Total: High to Low</option>' +
              '<option value="lowest"' + (s.orderSort === 'lowest' ? ' selected' : '') + '>Total: Low to High</option>' +
            '</select>' +
          '</div>' +
        '</div>' +

        '<div class="bulk-bar ' + (selectedIds.length ? 'show' : '') + '" id="bulkBar">' +
          '<span>' + selectedIds.length + ' order(s) selected</span>' +
          '<div class="flex">' +
            '<button class="btn btn-xs btn-ghost" data-bulk-status="processing">Mark Processing</button>' +
            '<button class="btn btn-xs btn-ghost" data-bulk-status="shipped">Mark Shipped</button>' +
            '<button class="btn btn-xs btn-ghost" data-bulk-status="delivered">Mark Delivered</button>' +
            '<button class="btn btn-xs btn-danger-soft" id="bulkDeleteBtn">Delete</button>' +
            '<button class="btn btn-xs btn-ghost" id="clearSelectionBtn">Clear</button>' +
          '</div>' +
        '</div>' +

        '<div class="panel-body flush">' +
          (pageItems.length ?
            '<div class="table-wrap"><table class="data-table">' +
              '<thead><tr>' +
                '<th style="width:40px"><input type="checkbox" id="selectAllOrders"' + (allPageSelected ? ' checked' : '') + '></th>' +
                '<th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Payment</th><th>Status</th><th class="text-right">Total</th><th></th>' +
              '</tr></thead><tbody>' +
              pageItems.map(function (o) {
                var c = o.customer || {};
                var items = A.orderItems(o);
                var thumbs = items.slice(0, 3).map(function (it) {
                  return '<img src="' + A.esc(A.productThumbForItem(it)) + '" alt="" onerror="this.src=\'images/gradina-logo.png\'">';
                }).join('');
                var summary = items.map(function (it) { return (it.qty || 1) + '× ' + (it.name || ''); }).join(', ');
                return '<tr>' +
                  '<td onclick="event.stopPropagation()"><input type="checkbox" data-select-order="' + A.esc(o.id) + '"' + (s.selectedOrders[o.id] ? ' checked' : '') + '></td>' +
                  '<td class="clickable" data-open-order="' + A.esc(o.id) + '"><span class="order-link">' + A.esc(o.id) + '</span>' + (o.demo ? '<span class="cell-sub">Demo</span>' : '') + '</td>' +
                  '<td class="clickable" data-open-order="' + A.esc(o.id) + '"><span class="cell-main" style="font-weight:500">' + A.fmtDate(A.orderDate(o)) + '</span><span class="cell-sub">' + A.timeAgo(A.orderDate(o)) + '</span></td>' +
                  '<td class="clickable" data-open-order="' + A.esc(o.id) + '"><div class="flex">' + A.customerAvatar(c.name, 34) + '<div><span class="cell-main">' + A.esc(c.name || '-') + '</span><span class="cell-sub">' + A.esc(c.phone || '') + '</span></div></div></td>' +
                  '<td class="clickable" data-open-order="' + A.esc(o.id) + '"><div class="flex"><div class="thumb-stack">' + thumbs + '</div><span class="muted" style="font-size:12px">' + A.orderQty(o) + ' pcs</span></div></td>' +
                  '<td>' + A.paymentBadge(o) + '</td>' +
                  '<td>' + A.statusSelectHtml(o) + '</td>' +
                  '<td class="text-right"><span class="cell-main">' + A.money(A.orderTotal(o)) + '</span></td>' +
                  '<td class="text-right clickable" data-open-order="' + A.esc(o.id) + '"><span class="muted">&rarr;</span></td>' +
                '</tr>';
              }).join('') + '</tbody></table></div>'
            :
            '<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></div>' +
            '<h4>No orders match your filters</h4><p>Try clearing your search or choosing a different status tab.</p>' +
            '<button class="btn btn-ghost btn-sm" id="resetOrderFilters">Reset filters</button></div>') +
        '</div>' +

        '<div class="pagination">' +
          '<span>Showing ' + (list.length ? ((s.orderPage - 1) * PAGE_SIZE + 1) + '–' + Math.min(list.length, s.orderPage * PAGE_SIZE) : 0) + ' of ' + list.length + ' orders</span>' +
          '<div class="page-btns">' +
            '<button class="btn btn-sm btn-ghost" id="prevOrderPage"' + (s.orderPage <= 1 ? ' disabled' : '') + '>&larr; Prev</button>' +
            '<button class="btn btn-sm btn-ghost" disabled>Page ' + s.orderPage + ' / ' + totalPages + '</button>' +
            '<button class="btn btn-sm btn-ghost" id="nextOrderPage"' + (s.orderPage >= totalPages ? ' disabled' : '') + '>Next &rarr;</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    // Bind events
    el.querySelectorAll('[data-order-tab]').forEach(function (btn) {
      btn.onclick = function () { s.orderStatus = btn.getAttribute('data-order-tab'); s.orderPage = 1; A.renderOrders(); };
    });
    var search = document.getElementById('orderSearchInput');
    search.addEventListener('input', function () {
      s.orderQuery = search.value;
      s.orderPage = 1;
      A.renderOrders();
      var next = document.getElementById('orderSearchInput');
      next.focus();
      next.setSelectionRange(next.value.length, next.value.length);
    });
    document.getElementById('orderSortSelect').onchange = function (e) { s.orderSort = e.target.value; A.renderOrders(); };
    document.getElementById('exportOrdersBtn').onclick = function () { A.exportOrdersCSV(); };
    document.getElementById('syncOrdersBtn').onclick = async function (e) {
      var btn = e.currentTarget || document.getElementById('syncOrdersBtn');
      var label = btn.querySelector('span');
      btn.disabled = true;
      if (label) label.textContent = 'Syncing…';
      var res = await A.syncOrdersFromSheet();
      btn.disabled = false;
      if (label) label.textContent = 'Sync Orders';
      if (res.ok) {
        A.toast(res.message);
      } else if (res.configured === false) {
        A.openModal('Connect Google Sheets for live orders',
          '<p style="margin:0 0 12px;line-height:1.65;font-size:13.5px">Right now, the admin can only see orders placed <strong>in this browser</strong>. To see every customer order from all devices inside your Google Sheet:</p>' +
          '<ol style="margin:0;padding-left:20px;font-size:13px;line-height:1.8;color:var(--ink-2)">' +
            '<li>Open <code>google-apps-script/Code.gs</code> from your project, copy it into <strong>Google Sheet &rarr; Extensions &rarr; Apps Script</strong>, and click Save.</li>' +
            '<li>Click <strong>Deploy &rarr; Manage deployments &rarr; Edit</strong>, choose <strong>New version</strong>, and click Deploy.</li>' +
            '<li>In Vercel, add <code>GOOGLE_SHEET_WEBAPP_URL</code> (and <code>GOOGLE_SHEET_TOKEN</code> if you set a token) in Project Settings &rarr; Environment Variables, then redeploy.</li>' +
          '</ol>',
          '<button class="btn btn-primary" data-close-modal>Got it</button>', false);
      } else {
        A.toast(res.message, 'error');
      }
    };
    document.getElementById('newOrderBtn').onclick = function () { A.openCreateOrderModal(); };

    var selAll = document.getElementById('selectAllOrders');
    if (selAll) selAll.onchange = function () {
      pageItems.forEach(function (o) { s.selectedOrders[o.id] = selAll.checked; });
      A.renderOrders();
    };
    el.querySelectorAll('[data-select-order]').forEach(function (cb) {
      cb.onchange = function () { s.selectedOrders[cb.getAttribute('data-select-order')] = cb.checked; A.renderOrders(); };
    });
    el.querySelectorAll('[data-bulk-status]').forEach(function (b) {
      b.onclick = function () {
        var st = b.getAttribute('data-bulk-status');
        var ids = Object.keys(s.selectedOrders).filter(function (k) { return s.selectedOrders[k]; });
        var orders = A.getOrders();
        orders.forEach(function (o) {
          if (s.selectedOrders[o.id]) {
            o.status = st;
            if (!Array.isArray(o.history)) o.history = [];
            o.history.unshift({ status: st, at: new Date().toISOString() });
            if (!o.demo) A.pushStatusToSheet(o.id, st);
          }
        });
        A.setOrders(orders);
        s.selectedOrders = {};
        A.toast(ids.length + ' orders updated to ' + st);
        A.render();
      };
    });
    var clearSel = document.getElementById('clearSelectionBtn');
    if (clearSel) clearSel.onclick = function () { s.selectedOrders = {}; A.renderOrders(); };
    var bulkDel = document.getElementById('bulkDeleteBtn');
    if (bulkDel) bulkDel.onclick = function () {
      var ids = Object.keys(s.selectedOrders).filter(function (k) { return s.selectedOrders[k]; });
      A.confirm({
        title: 'Delete ' + ids.length + ' order(s)?',
        message: 'This will permanently remove the selected orders from this browser. Export a CSV first if you need a backup.',
        danger: true, confirmText: 'Delete orders',
        onConfirm: function () {
          A.setOrders(A.getOrders().filter(function (o) { return !s.selectedOrders[o.id]; }));
          s.selectedOrders = {};
          A.toast('Selected orders deleted.');
          A.render();
        }
      });
    };
    document.getElementById('prevOrderPage').onclick = function () { if (s.orderPage > 1) { s.orderPage--; A.renderOrders(); } };
    document.getElementById('nextOrderPage').onclick = function () { s.orderPage++; A.renderOrders(); };
    var resetBtn = document.getElementById('resetOrderFilters');
    if (resetBtn) resetBtn.onclick = function () {
      s.orderQuery = ''; s.orderStatus = 'all'; s.orderPage = 1; A.renderOrders();
    };
  };

  // Global change handler for inline status dropdowns
  document.addEventListener('change', function (e) {
    var sel = e.target && e.target.getAttribute ? e.target.getAttribute('data-order-status') : null;
    if (!sel) return;
    e.stopPropagation();
    A.setOrderStatus(sel, e.target.value);
    A.render();
  });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('status-select')) e.stopPropagation();
  });

  /* ---------------- Order Detail Drawer ---------------- */
  A.openOrderDrawer = function (id) {
    A.state.drawerOrderId = String(id);
    A.renderOrderDrawer(id);
    document.getElementById('drawerBackdrop').classList.add('open');
    document.getElementById('orderDrawer').classList.add('open');
  };
  A.closeOrderDrawer = function () {
    A.state.drawerOrderId = null;
    document.getElementById('drawerBackdrop').classList.remove('open');
    document.getElementById('orderDrawer').classList.remove('open');
  };
  document.getElementById('drawerBackdrop').addEventListener('click', A.closeOrderDrawer);

  A.renderOrderDrawer = function (id) {
    var o = A.getOrders().find(function (x) { return String(x.id) === String(id); });
    if (!o) return;
    var c = o.customer || {};
    var st = A.orderStatus(o);
    var items = A.orderItems(o);
    var subtotal = items.reduce(function (s, i) { return s + (Number(i.price) || 0) * (Number(i.qty) || 1); }, 0);
    var shipping = o.shipping != null ? Number(o.shipping) : Math.max(0, A.orderTotal(o) - subtotal);
    var phoneDigits = String(c.phone || '').replace(/\D/g, '').slice(-10);
    var waNum = phoneDigits ? ('91' + phoneDigits) : '';

    document.getElementById('drawerHead').innerHTML =
      '<div><div class="flex"><h3 style="margin:0;font-size:19px;font-weight:800">' + A.esc(o.id) + '</h3>' + A.statusBadge(st) + '</div>' +
      '<div class="muted" style="font-size:12.5px;margin-top:4px">' + A.fmtDateTime(A.orderDate(o)) + ' &bull; ' + A.paymentBadge(o) + '</div></div>' +
      '<button class="icon-btn" id="closeDrawerBtn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>';

    // Stepper
    var steps = ['pending', 'processing', 'shipped', 'delivered'];
    var labels = { pending: 'Placed', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered' };
    var stepperHtml = '';
    if (st === 'cancelled') {
      stepperHtml = '<div class="notice warn" style="margin-bottom:0;text-align:center">This order has been cancelled.</div>';
    } else {
      var idx = steps.indexOf(st);
      if (st === 'paid') idx = 1;
      stepperHtml = '<div class="stepper">' + steps.map(function (k, i) {
        var done = i <= idx ? 'done' : '';
        return '<div class="step ' + done + '"><span class="step-dot">' + (done ? '&#10003;' : (i + 1)) + '</span>' + labels[k] + '</div>';
      }).join('') + '</div>';
    }

    // History timeline
    var hist = Array.isArray(o.history) ? o.history : [];
    var timeline = [{ status: 'Order placed', at: A.orderDate(o), sub: 'Order received via ' + (o.source || 'storefront') }]
      .concat(hist.map(function (h) { return { status: 'Status changed to ' + String(h.status).toUpperCase(), at: h.at, sub: '' }; }));

    document.getElementById('drawerBody').innerHTML =
      '<div class="panel"><div class="panel-body">' + stepperHtml + '</div></div>' +

      '<div class="panel">' +
        '<div class="panel-head"><h3 class="panel-title">Items (' + A.orderQty(o) + ')</h3>' +
        '<select class="input" id="drawerStatusSelect" style="width:auto;padding:6px 30px 6px 10px;font-size:12px;font-weight:600">' +
          A.STATUSES.map(function (stt) { return '<option value="' + stt + '"' + (stt === st ? ' selected' : '') + '>Status: ' + stt.charAt(0).toUpperCase() + stt.slice(1) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="panel-body">' +
          items.map(function (it) {
            var qty = Number(it.qty) || 1, price = Number(it.price) || 0;
            return '<div class="order-item-row">' +
              '<img class="thumb thumb-lg" src="' + A.esc(A.productThumbForItem(it)) + '" alt="" onerror="this.src=\'images/gradina-logo.png\'">' +
              '<div class="grow"><div style="font-weight:600;font-size:13.5px;color:var(--ink)">' + A.esc(it.name) + '</div>' +
              '<div class="cell-sub">' + A.money(price) + ' ' + (it.unit ? '/ ' + A.esc(it.unit) : '') + ' &times; ' + qty + '</div></div>' +
              '<strong style="font-size:14px">' + A.money(price * qty) + '</strong>' +
            '</div>';
          }).join('') +
          '<div class="info-list" style="margin-top:12px">' +
            '<div class="info-row"><span class="k">Subtotal</span><span class="v">' + A.money(subtotal) + '</span></div>' +
            '<div class="info-row"><span class="k">Shipping</span><span class="v">' + (shipping > 0 ? A.money(shipping) : 'FREE') + '</span></div>' +
            '<div class="info-row total"><span class="k" style="color:var(--ink)">Total</span><span class="v">' + A.money(A.orderTotal(o)) + '</span></div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid-2" style="gap:14px">' +
        '<div class="panel" style="margin-bottom:14px">' +
          '<div class="panel-head" style="display:flex;justify-content:space-between"><h3 class="panel-title">Customer</h3>' +
          (waNum ? '<a class="btn btn-xs btn-soft" target="_blank" rel="noopener" href="https://wa.me/' + waNum + '">WhatsApp</a>' : '') + '</div>' +
          '<div class="panel-body">' +
            '<div class="flex" style="margin-bottom:10px">' + A.customerAvatar(c.name, 36) + '<div><div class="cell-main">' + A.esc(c.name || '-') + '</div><div class="cell-sub">' + A.esc(c.email || 'No email') + '</div></div></div>' +
            '<div class="info-list">' +
              '<div class="info-row"><span class="k">Phone</span><span class="v">' + A.esc(c.phone || '-') + '</span></div>' +
              '<div class="info-row" style="flex-direction:column;gap:3px"><span class="k">Address</span><span class="v" style="text-align:left;font-weight:400;line-height:1.5">' + A.esc(c.address || '-') + '</span></div>' +
              (o.note || c.note ? '<div class="info-row" style="flex-direction:column;gap:3px"><span class="k">Order note</span><span class="v" style="text-align:left;font-weight:400;color:#92400E">' + A.esc(o.note || c.note) + '</span></div>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="panel" style="margin-bottom:14px">' +
          '<div class="panel-head"><h3 class="panel-title">Payment &amp; Shipping</h3></div>' +
          '<div class="panel-body">' +
            '<div class="info-list">' +
              '<div class="info-row"><span class="k">Method</span><span class="v">' + A.esc(o.paymentLabel || o.payment || '-') + '</span></div>' +
              (o.paymentId ? '<div class="info-row"><span class="k">Payment ID</span><span class="v mono" style="font-size:11px">' + A.esc(o.paymentId) + '</span></div>' : '') +
              '<div class="info-row"><span class="k">Courier</span><span class="v">' + A.esc(o.courierName || (o.shiprocketOrderId ? 'Shiprocket' : '-')) + '</span></div>' +
              '<div class="info-row"><span class="k">AWB</span><span class="v mono" style="font-size:12px">' + A.esc(o.awbCode || 'Not assigned') + '</span></div>' +
            '</div>' +
            '<div style="margin-top:12px;display:grid;gap:8px">' +
              (o.awbCode ? '<button class="btn btn-sm btn-primary btn-block" id="trackAwbBtn">Track Shipment</button>' : '') +
              '<button class="btn btn-sm btn-ghost btn-block" id="editShippingBtn">' + (o.awbCode ? 'Edit Tracking Info' : '+ Add Tracking / AWB') + '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div id="trackingResult"></div>' +

      '<div class="panel">' +
        '<div class="panel-head"><h3 class="panel-title">Timeline</h3></div>' +
        '<div class="panel-body"><div class="timeline">' +
          timeline.map(function (t) {
            return '<div class="tl-item"><div class="tl-title">' + A.esc(t.status) + '</div><div class="tl-sub">' + A.fmtDateTime(t.at) + (t.sub ? ' &bull; ' + A.esc(t.sub) : '') + '</div></div>';
          }).join('') +
        '</div></div>' +
      '</div>';

    document.getElementById('drawerFoot').innerHTML =
      '<button class="btn btn-danger-soft" id="drawerDeleteBtn">Delete</button>' +
      '<div class="grow"></div>' +
      '<button class="btn btn-ghost" id="drawerInvoiceBtn"><svg viewBox="0 0 24 24"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>Print Invoice</button>';

    document.getElementById('closeDrawerBtn').onclick = A.closeOrderDrawer;
    document.getElementById('drawerStatusSelect').onchange = function (e) {
      A.setOrderStatus(o.id, e.target.value);
      A.render();
    };
    document.getElementById('drawerDeleteBtn').onclick = function () {
      A.confirm({
        title: 'Delete order ' + o.id + '?',
        message: 'This order record will be permanently removed from this device.',
        danger: true, confirmText: 'Delete order',
        onConfirm: function () {
          A.setOrders(A.getOrders().filter(function (x) { return String(x.id) !== String(o.id); }));
          A.closeOrderDrawer();
          A.toast('Order deleted.');
          A.render();
        }
      });
    };
    document.getElementById('drawerInvoiceBtn').onclick = function () { A.printInvoice(o); };

    document.getElementById('editShippingBtn').onclick = function () { A.openTrackingModal(o); };
    var trackBtn = document.getElementById('trackAwbBtn');
    if (trackBtn) trackBtn.onclick = function () { A.trackOrderAwb(o); };
  };

  /* ---------------- Tracking ---------------- */
  A.openTrackingModal = function (o) {
    var body = '<div class="form-grid">' +
      '<div class="field"><label>Courier partner</label><input class="input" id="trkCourier" value="' + A.esc(o.courierName || '') + '" placeholder="Delhivery / BlueDart / Shiprocket"></div>' +
      '<div class="field"><label>AWB / Tracking number</label><input class="input mono" id="trkAwb" value="' + A.esc(o.awbCode || '') + '" placeholder="e.g. 1234567890"></div>' +
    '</div><p class="muted" style="font-size:12.5px;margin:12px 0 0">Live tracking lookups require Shiprocket credentials to be configured in your server environment.</p>';
    var foot = '<button class="btn btn-ghost" data-close-modal>Cancel</button><button class="btn btn-primary" id="saveTrkBtn">Save Tracking</button>';
    A.openModal('Tracking details — ' + A.esc(o.id), body, foot, false);
    document.getElementById('saveTrkBtn').onclick = function () {
      var list = A.getOrders();
      var target = list.find(function (x) { return String(x.id) === String(o.id); });
      if (!target) return;
      target.courierName = document.getElementById('trkCourier').value.trim();
      target.awbCode = document.getElementById('trkAwb').value.trim().replace(/\s+/g, '');
      if (target.awbCode && ['pending', 'paid'].indexOf(A.orderStatus(target)) >= 0) target.status = 'shipped';
      A.setOrders(list);
      A.closeModal();
      A.toast('Tracking details saved.');
      A.render();
    };
  };

  A.trackOrderAwb = async function (o) {
    var box = document.getElementById('trackingResult');
    if (!box) return;
    box.innerHTML = '<div class="panel"><div class="panel-body muted">Checking live tracking for AWB ' + A.esc(o.awbCode) + '…</div></div>';
    try {
      var res = await fetch('/api/track?awb=' + encodeURIComponent(o.awbCode));
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok) throw new Error(data.error || 'Tracking unavailable right now.');
      var td = data.tracking_data || {};
      var status = td.shipment_status_text || td.current_status || (td.track_status ? 'In transit' : 'Status fetched');
      var activities = Array.isArray(td.shipment_track_activities) ? td.shipment_track_activities.slice(0, 8) : [];
      box.innerHTML = '<div class="panel">' +
        '<div class="panel-head"><h3 class="panel-title">Live Tracking — ' + A.esc(status) + '</h3></div>' +
        '<div class="panel-body">' +
          (activities.length ? '<div class="timeline">' + activities.map(function (a) {
            return '<div class="tl-item"><div class="tl-title">' + A.esc(a.activity || a.status || '-') + '</div><div class="tl-sub">' + A.esc(a.location || '') + (a.location ? ' &bull; ' : '') + A.esc(a.date || '') + '</div></div>';
          }).join('') + '</div>' : '<p class="muted" style="margin:0;font-size:13px">Courier data: ' + A.esc(JSON.stringify(td).slice(0, 300)) + '</p>') +
        '</div></div>';
    } catch (e) {
      box.innerHTML = '<div class="notice warn" style="margin-bottom:14px"><strong>Live tracking:</strong> ' + A.esc(e.message) + '<br><span style="font-size:11.5px">You can track on the carrier site or open customer tracking page.</span></div>';
    }
  };

  /* ---------------- Invoice Print ---------------- */
  A.printInvoice = function (o) {
    var s = A.getSettings();
    var c = o.customer || {};
    var items = A.orderItems(o);
    var subtotal = items.reduce(function (sum, i) { return sum + (Number(i.price) || 0) * (Number(i.qty) || 1); }, 0);
    document.getElementById('printArea').innerHTML =
      '<div style="font-family:Arial,sans-serif;color:#111;max-width:760px;margin:0 auto">' +
        '<div style="display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:16px;margin-bottom:20px">' +
          '<div><h2 style="margin:0;font-size:26px">' + A.esc(s.storeName || 'Gradina') + '</h2><p style="margin:6px 0 0;font-size:12px;color:#555;max-width:320px">' + A.esc(s.address || '') + '</p></div>' +
          '<div style="text-align:right"><h3 style="margin:0;font-size:20px">TAX INVOICE</h3><p style="margin:4px 0 0;font-size:13px">Order: <strong>' + A.esc(o.id) + '</strong><br>Date: ' + A.fmtDate(A.orderDate(o)) + '</p></div>' +
        '</div>' +
        '<div style="margin-bottom:20px"><strong>Bill To:</strong><br>' + A.esc(c.name || '') + '<br>' + A.esc(c.address || '') + '<br>Phone: ' + A.esc(c.phone || '') + (c.email ? ' &bull; ' + A.esc(c.email) : '') + '</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:#f2f2f2"><th style="padding:10px;text-align:left;border:1px solid #ddd">Item</th><th style="padding:10px;border:1px solid #ddd">Qty</th><th style="padding:10px;text-align:right;border:1px solid #ddd">Rate</th><th style="padding:10px;text-align:right;border:1px solid #ddd">Amount</th></tr></thead><tbody>' +
          items.map(function (it) {
            var p = Number(it.price) || 0, q = Number(it.qty) || 1;
            return '<tr><td style="padding:10px;border:1px solid #ddd">' + A.esc(it.name) + '</td><td style="padding:10px;border:1px solid #ddd;text-align:center">' + q + '</td><td style="padding:10px;border:1px solid #ddd;text-align:right">' + A.money(p) + '</td><td style="padding:10px;border:1px solid #ddd;text-align:right">' + A.money(p * q) + '</td></tr>';
          }).join('') +
        '</tbody></table>' +
        '<div style="margin-top:14px;text-align:right;font-size:14px"><div>Subtotal: ' + A.money(subtotal) + '</div><div>Shipping: ' + (Number(o.shipping || 0) ? A.money(o.shipping) : 'FREE') + '</div><div style="font-size:18px;font-weight:bold;margin-top:6px">Total: ' + A.money(A.orderTotal(o)) + '</div></div>' +
        '<p style="margin-top:28px;font-size:12px;color:#555">Payment: ' + A.esc(o.paymentLabel || o.payment || '') + ' &bull; Status: ' + A.esc(A.orderStatus(o)) + '</p>' +
        '<p style="margin-top:30px;font-size:12px;color:#777;text-align:center">Thank you for shopping with ' + A.esc(s.storeName || 'Gradina') + '!</p>' +
      '</div>';
    window.print();
  };

  /* ---------------- Create Manual Order ---------------- */
  A.openCreateOrderModal = function () {
    var products = A.getProducts();
    var body =
      '<div class="form-grid">' +
        '<div class="field"><label>Customer name *</label><input class="input" id="moName" placeholder="Full name"></div>' +
        '<div class="field"><label>Phone *</label><input class="input" id="moPhone" placeholder="10-digit mobile"></div>' +
        '<div class="field"><label>Email</label><input class="input" id="moEmail" placeholder="customer@email.com"></div>' +
        '<div class="field"><label>Payment method</label><select class="input" id="moPay"><option value="cod">Cash on Delivery</option><option value="online">Online / Prepaid</option></select></div>' +
        '<div class="field span-2"><label>Delivery address *</label><input class="input" id="moAddress" placeholder="House, street, city, state, pincode"></div>' +
      '</div>' +
      '<div style="margin-top:16px"><label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:8px">Select items</label>' +
        '<div style="display:grid;gap:8px" id="moItemsList">' +
          products.map(function (p) {
            return '<div class="flex-between" style="padding:9px 12px;border:1px solid var(--line);border-radius:9px">' +
              '<div class="flex"><img class="thumb" src="' + A.esc(p.img) + '" alt=""><div><div style="font-weight:600;font-size:13px">' + A.esc(p.name) + '</div><div class="cell-sub">' + A.money(p.price) + ' / ' + A.esc(p.unit || 'unit') + '</div></div></div>' +
              '<div class="flex"><span class="muted" style="font-size:12px">Qty</span><input type="number" min="0" max="999" value="0" class="input" style="width:70px;padding:5px 8px" data-mo-prod="' + A.esc(p.id) + '"></div>' +
            '</div>';
          }).join('') +
        '</div></div>' +
      '<div class="field" style="margin-top:12px"><label>Order note (optional)</label><input class="input" id="moNote" placeholder="Delivery instructions"></div>';

    var foot = '<button class="btn btn-ghost" data-close-modal>Cancel</button><button class="btn btn-primary" id="moSaveBtn">Create Order</button>';
    A.openModal('Create Manual Order', body, foot, true);

    document.getElementById('moSaveBtn').onclick = function () {
      var name = document.getElementById('moName').value.trim();
      var phone = document.getElementById('moPhone').value.trim();
      var email = document.getElementById('moEmail').value.trim();
      var addr = document.getElementById('moAddress').value.trim();
      var pay = document.getElementById('moPay').value;
      var note = document.getElementById('moNote').value.trim();
      if (name.length < 2) { A.toast('Please enter customer name.', 'error'); return; }
      if (!phone) { A.toast('Please enter customer phone.', 'error'); return; }
      if (!addr) { A.toast('Please enter delivery address.', 'error'); return; }

      var items = [];
      document.querySelectorAll('[data-mo-prod]').forEach(function (inp) {
        var qty = parseInt(inp.value, 10) || 0;
        if (qty > 0) {
          var p = products.find(function (x) { return x.id === inp.getAttribute('data-mo-prod'); });
          if (p) items.push({ id: p.id, name: p.name, price: p.price, qty: qty, unit: p.unit, img: p.img });
        }
      });
      if (!items.length) { A.toast('Select at least one product.', 'error'); return; }

      var subtotal = items.reduce(function (s, i) { return s + i.price * i.qty; }, 0);
      var record = {
        id: 'GRD-MAN-' + Date.now().toString().slice(-6),
        date: new Date().toISOString(),
        customer: { name: name, phone: phone, email: email, address: addr },
        items: items, total: subtotal, shipping: 0,
        payment: pay, paymentLabel: pay === 'cod' ? 'Cash on Delivery' : 'Online (Manual)',
        note: note, status: pay === 'cod' ? 'pending' : 'paid', source: 'manual'
      };
      var all = A.getOrders();
      all.unshift(record);
      A.setOrders(all);
      A.closeModal();
      A.toast('Order ' + record.id + ' created.');
      A.render();
      A.openOrderDrawer(record.id);
    };
  };
})(window.Admin);
