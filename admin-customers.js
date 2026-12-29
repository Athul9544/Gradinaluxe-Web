/* Gradina Admin — Customers & Messages */
(function (A) {
  'use strict';

  function buildCustomers(orders) {
    var map = {};
    orders.forEach(function (o) {
      var c = o.customer || {};
      var phoneKey = String(c.phone || '').replace(/\D/g, '');
      var key = phoneKey || (c.email || '').toLowerCase() || (c.name || 'unknown').toLowerCase();
      if (!map[key]) {
        map[key] = {
          key: key, name: c.name || 'Customer', phone: c.phone || '', email: c.email || '',
          address: c.address || '', orders: [], spent: 0, lastDate: null, firstDate: null
        };
      }
      var cust = map[key];
      cust.orders.push(o);
      if (A.orderStatus(o) !== 'cancelled') cust.spent += A.orderTotal(o);
      var d = new Date(A.orderDate(o));
      if (!isNaN(d.getTime())) {
        if (!cust.lastDate || d > cust.lastDate) { cust.lastDate = d; cust.address = c.address || cust.address; if (c.email) cust.email = c.email; }
        if (!cust.firstDate || d < cust.firstDate) cust.firstDate = d;
      }
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.spent - a.spent; });
  }

  A.renderCustomers = function () {
    var el = document.getElementById('page-customers');
    var orders = A.getOrders();
    var customers = buildCustomers(orders);
    var q = A.state.customerQuery.trim().toLowerCase();

    var filtered = customers.filter(function (c) {
      if (!q) return true;
      return [c.name, c.phone, c.email, c.address].join(' ').toLowerCase().indexOf(q) >= 0;
    });

    var repeatCount = customers.filter(function (c) { return c.orders.length >= 2; }).length;
    var totalSpent = customers.reduce(function (s, c) { return s + c.spent; }, 0);
    var avgLtv = customers.length ? totalSpent / customers.length : 0;
    var monthAgo = Date.now() - 30 * 86400000;
    var newThisMonth = customers.filter(function (c) { return c.firstDate && c.firstDate.getTime() >= monthAgo; }).length;

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Customers</h2><p>Customer profiles and lifetime value automatically compiled from your orders.</p></div>' +
        '<div class="page-actions"><button class="btn btn-ghost" id="exportCustomersBtn"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>Export CSV</button></div>' +
      '</div>' +

      '<div class="kpi-grid">' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Total Customers</span><span class="kpi-icon ic-blue"><svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></span></div><div class="kpi-value">' + customers.length + '</div><div class="kpi-sub" style="margin-top:6px">' + newThisMonth + ' new in last 30 days</div></div>' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Repeat Customers</span><span class="kpi-icon ic-purple"><svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3"/></svg></span></div><div class="kpi-value">' + repeatCount + '</div><div class="kpi-sub" style="margin-top:6px">' + (customers.length ? Math.round(repeatCount / customers.length * 100) : 0) + '% repeat rate</div></div>' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Total Customer Spend</span><span class="kpi-icon ic-green"><svg viewBox="0 0 24 24"><path d="M6 3h12M6 8h12M9 21l6-6c3-3 2-7-3-7"/></svg></span></div><div class="kpi-value">' + A.money(totalSpent) + '</div><div class="kpi-sub" style="margin-top:6px">excludes cancelled orders</div></div>' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Avg. Lifetime Value</span><span class="kpi-icon ic-amber"><svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8"/></svg></span></div><div class="kpi-value">' + A.money(Math.round(avgLtv)) + '</div><div class="kpi-sub" style="margin-top:6px">per customer</div></div>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="toolbar" style="border-top:0">' +
          '<div class="search-box" style="min-width:300px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
          '<input id="custSearchInput" type="text" placeholder="Search by name, phone, email or city..." value="' + A.esc(A.state.customerQuery) + '"></div>' +
          '<span class="muted" style="font-size:12.5px">' + filtered.length + ' customers</span>' +
        '</div>' +
        '<div class="panel-body flush">' +
          (filtered.length ?
            '<div class="table-wrap"><table class="data-table">' +
              '<thead><tr><th>Customer</th><th>Contact</th><th>Location</th><th>Orders</th><th>Total Spent</th><th>Last Order</th><th></th></tr></thead><tbody>' +
              filtered.map(function (c) {
                var wa = String(c.phone || '').replace(/\D/g, '').slice(-10);
                return '<tr>' +
                  '<td><div class="flex">' + A.customerAvatar(c.name, 36) + '<div><span class="cell-main">' + A.esc(c.name) + '</span><span class="cell-sub">' + A.esc(c.email || '') + '</span></div></div></td>' +
                  '<td><span class="cell-main" style="font-weight:500">' + A.esc(c.phone || '-') + '</span>' + (wa.length === 10 ? '<span class="cell-sub"><a href="https://wa.me/91' + wa + '" target="_blank" rel="noopener" style="color:var(--primary)" onclick="event.stopPropagation()">Chat on WhatsApp</a></span>' : '') + '</td>' +
                  '<td><span class="muted" style="font-size:12.5px">' + A.esc(c.address ? (c.address.length > 34 ? c.address.slice(0, 34) + '…' : c.address) : '-') + '</span></td>' +
                  '<td><span class="badge no-dot b-neutral">' + c.orders.length + ' orders</span></td>' +
                  '<td><span class="cell-main">' + A.money(c.spent) + '</span></td>' +
                  '<td><span class="muted">' + (c.lastDate ? A.fmtDate(c.lastDate.toISOString()) : '-') + '</span></td>' +
                  '<td class="text-right"><button class="btn btn-xs btn-ghost" data-cust-key="' + A.esc(c.key) + '">View profile</button></td>' +
                '</tr>';
              }).join('') + '</tbody></table></div>'
            : '<div class="empty"><h4>No customers found</h4><p>Customers appear here automatically once orders are placed.</p></div>') +
        '</div>' +
      '</div>';

    var search = document.getElementById('custSearchInput');
    search.addEventListener('input', function () {
      A.state.customerQuery = search.value;
      A.renderCustomers();
      var n = document.getElementById('custSearchInput');
      n.focus(); n.setSelectionRange(n.value.length, n.value.length);
    });
    document.getElementById('exportCustomersBtn').onclick = function () {
      var rows = [['Name', 'Phone', 'Email', 'Address', 'Orders Count', 'Total Spent (INR)', 'Last Order']];
      customers.forEach(function (c) {
        rows.push([c.name, c.phone, c.email, c.address, c.orders.length, c.spent, c.lastDate ? A.fmtDateTime(c.lastDate.toISOString()) : '']);
      });
      A.downloadFile('gradina-customers.csv', '\uFEFF' + A.toCSV(rows), 'text/csv;charset=utf-8');
      A.toast('Customers exported to CSV.');
    };
    el.querySelectorAll('[data-cust-key]').forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute('data-cust-key');
        var c = customers.find(function (x) { return x.key === key; });
        if (c) A.openCustomerProfile(c);
      };
    });
  };

  A.openCustomerProfile = function (c) {
    var body =
      '<div class="flex" style="margin-bottom:18px">' + A.customerAvatar(c.name, 52) +
        '<div><div style="font-size:17px;font-weight:700">' + A.esc(c.name) + '</div><div class="muted" style="font-size:13px">' + A.esc(c.email || c.phone) + '</div></div>' +
      '</div>' +
      '<div class="info-list" style="padding:14px;background:var(--surface-2);border-radius:10px;margin-bottom:18px">' +
        '<div class="info-row"><span class="k">Phone</span><span class="v">' + A.esc(c.phone || '-') + '</span></div>' +
        '<div class="info-row"><span class="k">Email</span><span class="v">' + A.esc(c.email || '-') + '</span></div>' +
        '<div class="info-row"><span class="k">Address</span><span class="v" style="max-width:65%">' + A.esc(c.address || '-') + '</span></div>' +
        '<div class="info-row"><span class="k">Lifetime value</span><span class="v">' + A.money(c.spent) + ' (' + c.orders.length + ' orders)</span></div>' +
      '</div>' +
      '<div style="font-weight:700;font-size:13px;margin-bottom:10px">Order History</div>' +
      '<div style="display:grid;gap:8px">' +
        c.orders.map(function (o) {
          return '<div class="flex-between" style="padding:10px 12px;border:1px solid var(--line);border-radius:9px">' +
            '<div><span class="order-link">' + A.esc(o.id) + '</span><div class="cell-sub">' + A.fmtDate(A.orderDate(o)) + ' &bull; ' + A.orderQty(o) + ' items</div></div>' +
            '<div class="flex">' + A.statusBadge(A.orderStatus(o)) + '<strong>' + A.money(A.orderTotal(o)) + '</strong>' +
            '<button class="btn btn-xs btn-ghost" data-profile-open-order="' + A.esc(o.id) + '">Open</button></div></div>';
        }).join('') +
      '</div>';
    A.openModal('Customer Profile', body, '<button class="btn btn-ghost" data-close-modal>Close</button>', true);
    document.querySelectorAll('[data-profile-open-order]').forEach(function (btn) {
      btn.onclick = function () {
        A.closeModal();
        A.goTo('orders');
        A.openOrderDrawer(btn.getAttribute('data-profile-open-order'));
      };
    });
  };

  /* ---------------- Messages ---------------- */
  A.renderMessages = function () {
    var el = document.getElementById('page-messages');
    var msgs = A.getMessages().slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    var s = A.state;
    var filtered = msgs.filter(function (m) {
      if (s.messageStatus === 'new' && m.status !== 'new') return false;
      if (s.messageStatus === 'resolved' && m.status !== 'resolved') return false;
      if (!s.messageQuery.trim()) return true;
      var hay = [m.name, m.contact, m.subject, m.message].join(' ').toLowerCase();
      return hay.indexOf(s.messageQuery.trim().toLowerCase()) >= 0;
    });

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Customer Messages</h2><p>Inquiries and feedback received from customers.</p></div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="filter-tabs">' +
          [['all', 'All'], ['new', 'Unread'], ['resolved', 'Resolved']].map(function (t) {
            var cnt = t[0] === 'all' ? msgs.length : msgs.filter(function (m) { return m.status === t[0]; }).length;
            return '<button class="filter-tab ' + (s.messageStatus === t[0] ? 'active' : '') + '" data-msg-tab="' + t[0] + '">' + t[1] + '<span class="tab-count">' + cnt + '</span></button>';
          }).join('') +
        '</div>' +
        '<div class="toolbar"><div class="search-box" style="min-width:280px"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="msgSearchInput" type="text" placeholder="Search messages..." value="' + A.esc(s.messageQuery) + '"></div></div>' +
        '<div class="panel-body" style="display:grid;gap:12px">' +
          (filtered.length ? filtered.map(function (m) {
            var isPhone = /^[+\d][\d\s-]{6,}$/.test(String(m.contact || '').trim());
            return '<div style="border:1px solid var(--line);border-radius:11px;padding:16px;background:' + (m.status === 'new' ? '#FBFDFF' : '#fff') + '">' +
              '<div class="flex-between" style="margin-bottom:8px;flex-wrap:wrap">' +
                '<div class="flex">' + A.customerAvatar(m.name, 34) + '<div><div class="cell-main">' + A.esc(m.name) + '</div><div class="cell-sub">' + A.esc(m.contact || '') + '</div></div></div>' +
                '<div class="flex">' + A.statusBadge(m.status === 'new' ? 'new' : 'delivered', m.status === 'new' ? 'Unread' : 'Resolved') + '<span class="muted" style="font-size:12px">' + A.timeAgo(m.date) + '</span></div>' +
              '</div>' +
              '<div style="font-weight:700;font-size:14px;margin:8px 0 4px">' + A.esc(m.subject || 'Message') + '</div>' +
              '<p style="margin:0;font-size:13.5px;color:var(--ink-2);line-height:1.6">' + A.esc(m.message || '') + '</p>' +
              '<div class="flex" style="margin-top:12px;justify-content:flex-end">' +
                '<button class="btn btn-xs btn-ghost" data-msg-toggle="' + A.esc(m.id) + '">' + (m.status === 'new' ? 'Mark resolved' : 'Reopen') + '</button>' +
                (m.contact && m.contact.indexOf('@') >= 0 ? '<a class="btn btn-xs btn-soft" href="mailto:' + A.esc(m.contact) + '?subject=' + encodeURIComponent('Re: ' + (m.subject || 'Your inquiry')) + '">Reply by Email</a>' : '') +
                (isPhone ? '<a class="btn btn-xs btn-soft" target="_blank" rel="noopener" href="https://wa.me/' + String(m.contact).replace(/\D/g, '').slice(-10).replace(/^/, '91') + '">Reply on WhatsApp</a>' : '') +
              '</div>' +
            '</div>';
          }).join('') : '<div class="empty"><h4>No messages</h4><p>No customer messages match your filter.</p></div>') +
        '</div>' +
      '</div>';

    el.querySelectorAll('[data-msg-tab]').forEach(function (b) {
      b.onclick = function () { s.messageStatus = b.getAttribute('data-msg-tab'); A.renderMessages(); };
    });
    var search = document.getElementById('msgSearchInput');
    search.addEventListener('input', function () {
      s.messageQuery = search.value;
      A.renderMessages();
      var n = document.getElementById('msgSearchInput');
      n.focus(); n.setSelectionRange(n.value.length, n.value.length);
    });
    el.querySelectorAll('[data-msg-toggle]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-msg-toggle');
        var all = A.getMessages();
        var m = all.find(function (x) { return x.id === id; });
        if (m) m.status = m.status === 'new' ? 'resolved' : 'new';
        A.setMessages(all);
        A.render();
      };
    });
  };
})(window.Admin);
