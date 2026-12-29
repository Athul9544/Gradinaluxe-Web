/* Gradina Admin — Dashboard overview, KPIs and charts */
(function (A) {
  'use strict';

  function startOfDay(d) {
    var x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  function bucketize(orders, days) {
    var buckets = [];
    var today = startOfDay(new Date());
    for (var i = days - 1; i >= 0; i--) {
      var d = new Date(today.getTime() - i * 86400000);
      buckets.push({ date: d, key: d.toDateString(), revenue: 0, orders: 0 });
    }
    var map = {};
    buckets.forEach(function (b) { map[b.key] = b; });
    orders.forEach(function (o) {
      if (A.orderStatus(o) === 'cancelled') return;
      var d = new Date(A.orderDate(o));
      if (isNaN(d.getTime())) return;
      var b = map[startOfDay(d).toDateString()];
      if (b) { b.revenue += A.orderTotal(o); b.orders += 1; }
    });
    return buckets;
  }

  function filterRange(orders, days) {
    if (!days || days === 'all') return orders;
    var cutoff = Date.now() - Number(days) * 86400000;
    return orders.filter(function (o) { return new Date(A.orderDate(o)).getTime() >= cutoff; });
  }

  function percentChange(cur, prev) {
    if (!prev && !cur) return { txt: '0%', cls: 'flat' };
    if (!prev) return { txt: '+100%', cls: 'up' };
    var pct = ((cur - prev) / prev) * 100;
    var rounded = Math.round(pct);
    if (rounded === 0) return { txt: '0%', cls: 'flat' };
    return { txt: (rounded > 0 ? '+' : '') + rounded + '%', cls: rounded > 0 ? 'up' : 'down' };
  }

  function sparkline(values, color) {
    var w = 96, h = 32, pad = 2;
    if (!values.length) values = [0, 0];
    var max = Math.max.apply(null, values.concat([1]));
    var min = Math.min.apply(null, values);
    var span = (max - min) || 1;
    var pts = values.map(function (v, i) {
      var x = pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2);
      var y = h - pad - ((v - min) / span) * (h - pad * 2);
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="overflow:visible">' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
  }

  function renderRevenueChart(buckets) {
    var W = 720, H = 260, padL = 54, padR = 14, padT = 18, padB = 32;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var maxVal = Math.max.apply(null, buckets.map(function (b) { return b.revenue; }).concat([100]));
    var niceMax = Math.ceil(maxVal / 500) * 500 || 500;
    var steps = 4;
    var grid = '';
    for (var i = 0; i <= steps; i++) {
      var val = (niceMax / steps) * i;
      var y = padT + plotH - (val / niceMax) * plotH;
      grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#EEF2F7" stroke-width="1"/>' +
        '<text x="' + (padL - 9) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10.5" fill="#94A3B8" font-family="Archivo,sans-serif">' + A.esc(A.moneyCompact(val)) + '</text>';
    }

    var n = buckets.length;
    var slot = plotW / Math.max(n, 1);
    var barW = Math.min(30, slot * 0.62);
    var bars = '';
    buckets.forEach(function (b, idx) {
      var x = padL + idx * slot + (slot - barW) / 2;
      var bh = (b.revenue / niceMax) * plotH;
      if (b.revenue > 0 && bh < 3) bh = 3;
      var y = padT + plotH - bh;
      var label = b.date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      bars += '<rect class="chart-bar" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="5" fill="' + (idx === n - 1 ? '#2E3946' : '#3B6FE0') + '" data-rev="' + b.revenue + '" data-orders="' + b.orders + '" data-label="' + A.esc(label) + '">' +
        '<title>' + label + ': ' + A.money(b.revenue) + ' (' + b.orders + ' orders)</title></rect>';
      // X labels: thin out when dense
      var every = n <= 7 ? 1 : (n <= 14 ? 2 : Math.ceil(n / 8));
      if (idx % every === 0 || idx === n - 1) {
        bars += '<text x="' + (x + barW / 2) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10.5" fill="#94A3B8" font-family="Archivo,sans-serif">' + label + '</text>';
      }
    });

    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">' + grid + bars + '</svg>';
  }

  function renderDonut(statusCounts, total) {
    var items = [
      { key: 'delivered', label: 'Delivered', color: '#159A63' },
      { key: 'shipped', label: 'Shipped', color: '#7C3AED' },
      { key: 'processing', label: 'Processing', color: '#2563EB' },
      { key: 'paid', label: 'Paid (unshipped)', color: '#0EA5E9' },
      { key: 'pending', label: 'Pending', color: '#E2A336' },
      { key: 'cancelled', label: 'Cancelled', color: '#DC3F3F' }
    ].filter(function (it) { return statusCounts[it.key] > 0; });

    var r = 64, cx = 90, cy = 90, circ = 2 * Math.PI * r;
    var offset = 0;
    var circles = '';
    if (!total) {
      circles = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#EEF2F7" stroke-width="20"/>';
    } else {
      items.forEach(function (it) {
        var frac = statusCounts[it.key] / total;
        var dash = Math.max(0, frac * circ - 2);
        circles += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + it.color + '" stroke-width="20" ' +
          'stroke-dasharray="' + dash.toFixed(2) + ' ' + circ.toFixed(2) + '" stroke-dashoffset="' + (-offset * circ).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
        offset += frac;
      });
    }

    var legend = items.map(function (it) {
      var pct = total ? Math.round((statusCounts[it.key] / total) * 100) : 0;
      return '<div class="flex-between" style="padding:6px 0;font-size:12.5px">' +
        '<span class="flex"><span class="legend-swatch" style="background:' + it.color + '"></span><span style="color:var(--ink-2);font-weight:500">' + it.label + '</span></span>' +
        '<span class="nowrap"><strong>' + statusCounts[it.key] + '</strong> <span class="muted">(' + pct + '%)</span></span></div>';
    }).join('');

    return '<div class="flex" style="gap:20px;align-items:center;flex-wrap:wrap">' +
      '<div style="position:relative;width:180px;height:180px;flex:0 0 180px;margin:0 auto">' +
        '<svg viewBox="0 0 180 180" width="180" height="180">' + circles + '</svg>' +
        '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">' +
          '<div style="font-size:26px;font-weight:800;line-height:1">' + total + '</div><div class="muted" style="font-size:11.5px;margin-top:4px">Orders</div>' +
        '</div>' +
      '</div>' +
      '<div class="grow" style="min-width:170px">' + legend + '</div>' +
    '</div>';
  }

  A.renderDashboard = function () {
    var el = document.getElementById('page-dashboard');
    var allOrders = A.getOrders();
    var products = A.getProducts();
    var range = A.state.dashRange;

    var ranges = [
      { v: '1', label: 'Today' },
      { v: '7', label: '7 days' },
      { v: '30', label: '30 days' },
      { v: 'all', label: 'All time' }
    ];
    var segHtml = '<div class="seg">' + ranges.map(function (r) {
      return '<button type="button" class="' + (range === r.v ? 'active' : '') + '" data-dash-range="' + r.v + '">' + r.label + '</button>';
    }).join('') + '</div>';

    var days = range === 'all' ? 30 : Math.max(1, Number(range));
    var curOrders = filterRange(allOrders, range === 'all' ? null : Number(range));
    var prevOrders;
    if (range === 'all') prevOrders = [];
    else prevOrders = allOrders.filter(function (o) {
      var t = new Date(A.orderDate(o)).getTime();
      return t >= Date.now() - days * 2 * 86400000 && t < Date.now() - days * 86400000;
    });

    function activeList(list) { return list.filter(function (o) { return A.orderStatus(o) !== 'cancelled'; }); }
    var activeCur = activeList(curOrders);
    var activePrev = activeList(prevOrders);

    var revCur = activeCur.reduce(function (s, o) { return s + A.orderTotal(o); }, 0);
    var revPrev = activePrev.reduce(function (s, o) { return s + A.orderTotal(o); }, 0);
    var cntCur = curOrders.length;
    var cntPrev = prevOrders.length;
    var avgCur = activeCur.length ? revCur / activeCur.length : 0;
    var avgPrev = activePrev.length ? revPrev / activePrev.length : 0;

    function uniqueCust(list) {
      var m = {};
      list.forEach(function (o) {
        var k = (o.customer && (o.customer.phone || o.customer.email || o.customer.name)) || o.id;
        m[k] = true;
      });
      return Object.keys(m).length;
    }
    var custCur = uniqueCust(curOrders), custPrev = uniqueCust(prevOrders);

    var revTrend = percentChange(revCur, revPrev);
    var ordTrend = percentChange(cntCur, cntPrev);
    var custTrend = percentChange(custCur, custPrev);
    var avgTrend = percentChange(avgCur, avgPrev);

    var buckets = range === '1'
      ? bucketize(allOrders, 14)
      : bucketize(allOrders, days === 'all' || days > 30 ? 30 : days);
    var chartBuckets = range === 'all' ? bucketize(allOrders, 30) : buckets;
    var revSpark = chartBuckets.map(function (b) { return b.revenue; });
    var ordSpark = chartBuckets.map(function (b) { return b.orders; });

    var trendNote = range === 'all' ? 'vs previous period' : 'vs previous period';

    // Status donut counts (in selected range)
    var statusCounts = { pending: 0, paid: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 };
    curOrders.forEach(function (o) { var st = A.orderStatus(o); statusCounts[st] = (statusCounts[st] || 0) + 1; });

    // Top products in range
    var prodMap = {};
    activeCur.forEach(function (o) {
      A.orderItems(o).forEach(function (it) {
        var key = it.name || it.id || 'Item';
        if (!prodMap[key]) {
          var match = products.find(function (p) { return p.id === it.id || p.name === it.name; });
          prodMap[key] = { name: key, qty: 0, revenue: 0, img: A.productThumbForItem(it) };
        }
        prodMap[key].qty += Number(it.qty) || 1;
        prodMap[key].revenue += (Number(it.price) || 0) * (Number(it.qty) || 1);
      });
    });
    var topProds = Object.keys(prodMap).map(function (k) { return prodMap[k]; })
      .sort(function (a, b) { return b.revenue - a.revenue; }).slice(0, 5);
    var maxTopRev = topProds.length ? Math.max.apply(null, topProds.map(function (p) { return p.revenue; })) : 1;

    // Low stock
    var lowStockThreshold = Number(A.getSettings().lowStock) || 20;
    var lowStock = products.filter(function (p) { return Number(p.stock || 0) <= lowStockThreshold; });

    var recent = allOrders.slice(0, 6);

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Store Overview</h2><p>Track sales performance, order activity and catalog health in real time.</p></div>' +
        '<div class="page-actions">' + segHtml +
          '<button class="btn btn-ghost" id="dashSyncBtn"><svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3"/></svg>Sync</button>' +
          '<button class="btn btn-ghost" id="dashExportBtn"><svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>Export</button>' +
          '<button class="btn btn-dark" id="dashNewOrderBtn"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Create order</button>' +
        '</div>' +
      '</div>' +

      (lowStock.length ?
        '<div class="notice warn flex-between" style="margin-bottom:20px">' +
          '<div><strong>Low stock alert:</strong> ' + lowStock.map(function (p) { return A.esc(p.name) + ' (' + Number(p.stock || 0) + ' left)'; }).join(', ') + '</div>' +
          '<button class="btn btn-sm btn-ghost" data-page-link="products">Review inventory &rarr;</button>' +
        '</div>' : '') +

      '<div class="kpi-grid">' +
        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Total Revenue</span><span class="kpi-icon ic-green"><svg viewBox="0 0 24 24"><path d="M6 3h12M6 8h12M9 21l6-6c3-3 2-7-3-7"/></svg></span></div>' +
          '<div class="kpi-mid"><div class="kpi-value">' + A.money(revCur) + '</div><div style="opacity:.9;flex:0 0 auto">' + sparkline(revSpark.slice(-14), '#159A63') + '</div></div>' +
          '<div class="kpi-bottom"><span class="trend ' + revTrend.cls + '">' + revTrend.txt + '</span><span class="kpi-sub">' + trendNote + '</span></div></div>' +

        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Orders</span><span class="kpi-icon ic-blue"><svg viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 01-8 0"/></svg></span></div>' +
          '<div class="kpi-mid"><div class="kpi-value">' + cntCur.toLocaleString('en-IN') + '</div><div style="opacity:.9;flex:0 0 auto">' + sparkline(ordSpark.slice(-14), '#2563EB') + '</div></div>' +
          '<div class="kpi-bottom"><span class="trend ' + ordTrend.cls + '">' + ordTrend.txt + '</span><span class="kpi-sub">' + trendNote + '</span></div></div>' +

        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Customers</span><span class="kpi-icon ic-purple"><svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg></span></div>' +
          '<div class="kpi-value">' + custCur.toLocaleString('en-IN') + '</div>' +
          '<div class="kpi-bottom"><span class="trend ' + custTrend.cls + '">' + custTrend.txt + '</span><span class="kpi-sub">unique buyers</span></div></div>' +

        '<div class="kpi"><div class="kpi-top"><span class="kpi-label">Avg. Order Value</span><span class="kpi-icon ic-amber"><svg viewBox="0 0 24 24"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg></span></div>' +
          '<div class="kpi-value">' + A.money(Math.round(avgCur)) + '</div>' +
          '<div class="kpi-bottom"><span class="trend ' + avgTrend.cls + '">' + avgTrend.txt + '</span><span class="kpi-sub">' + trendNote + '</span></div></div>' +
      '</div>' +

      '<div class="grid-3-1">' +
        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Revenue Overview</h3><p class="panel-sub">Daily gross merchandise value (excludes cancelled orders)</p></div>' +
          '<div class="legend"><span class="legend-item"><span class="legend-swatch" style="background:#3B6FE0"></span>Daily revenue</span><span class="legend-item"><span class="legend-swatch" style="background:#2E3946"></span>Today</span></div></div>' +
          '<div class="panel-body"><div class="chart-wrap" id="revChartBox">' + renderRevenueChart(chartBuckets) + '</div></div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Order Status</h3><p class="panel-sub">Breakdown for selected period</p></div></div>' +
          '<div class="panel-body">' + renderDonut(statusCounts, curOrders.length) + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="grid-3-1">' +
        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Recent Orders</h3><p class="panel-sub">Latest customer purchases across your store</p></div>' +
          '<button class="btn btn-ghost btn-sm" data-page-link="orders">View all orders &rarr;</button></div>' +
          '<div class="panel-body flush">' +
            (recent.length ?
              '<div class="table-wrap"><table class="data-table" style="min-width:660px"><thead><tr><th>Order</th><th>Customer</th><th>Payment</th><th>Status</th><th class="text-right">Total</th></tr></thead><tbody>' +
              recent.map(function (o) {
                return '<tr class="clickable" data-open-order="' + A.esc(o.id) + '">' +
                  '<td><span class="order-link">' + A.esc(o.id) + '</span><span class="cell-sub">' + A.timeAgo(A.orderDate(o)) + '</span></td>' +
                  '<td><div class="flex">' + A.customerAvatar(o.customer && o.customer.name, 32) + '<div><span class="cell-main">' + A.esc((o.customer && o.customer.name) || '-') + '</span><span class="cell-sub">' + A.esc(A.orderQty(o)) + ' items</span></div></div></td>' +
                  '<td>' + A.paymentBadge(o) + '</td>' +
                  '<td onclick="event.stopPropagation()">' + A.statusSelectHtml(o) + '</td>' +
                  '<td class="text-right"><span class="cell-main">' + A.money(A.orderTotal(o)) + '</span></td>' +
                '</tr>';
              }).join('') + '</tbody></table></div>'
              : emptyBox('No orders yet', 'Orders placed on your storefront will appear here instantly.')) +
          '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Top Products</h3><p class="panel-sub">Best sellers by revenue</p></div></div>' +
          '<div class="panel-body">' +
            (topProds.length ? topProds.map(function (p) {
              var pct = Math.round((p.revenue / maxTopRev) * 100);
              return '<div class="top-prod-row">' +
                '<img class="thumb" src="' + A.esc(p.img) + '" alt="">' +
                '<div class="grow"><div class="flex-between"><span style="font-weight:600;font-size:13px;color:var(--ink)" class="nowrap">' + A.esc(p.name.length > 28 ? p.name.slice(0, 28) + '…' : p.name) + '</span><strong style="font-size:13px">' + A.money(p.revenue) + '</strong></div>' +
                '<div class="flex-between" style="font-size:11.5px;color:var(--muted)"><span>' + p.qty + ' units sold</span></div>' +
                '<div class="progress-track"><div class="progress-bar" style="width:' + pct + '%"></div></div></div>' +
              '</div>';
            }).join('') : '<div class="muted" style="text-align:center;padding:20px;font-size:13px">No sales data yet.</div>') +
          '</div>' +
        '</div>' +
      '</div>';

    el.querySelectorAll('[data-dash-range]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        A.state.dashRange = btn.getAttribute('data-dash-range');
        A.renderDashboard();
      });
    });
    document.getElementById('dashExportBtn').onclick = function () {
      if (A.exportOrdersCSV) A.exportOrdersCSV(filterRange(allOrders, range === 'all' ? null : Number(range)));
    };
    document.getElementById('dashSyncBtn').onclick = async function (e) {
      var btn = e.currentTarget || document.getElementById('dashSyncBtn');
      btn.disabled = true;
      var res = await A.syncOrdersFromSheet();
      btn.disabled = false;
      A.toast(res.message, res.ok || res.configured === false ? '' : 'error');
    };
    document.getElementById('dashNewOrderBtn').onclick = function () {
      if (A.openCreateOrderModal) A.openCreateOrderModal();
    };

    // Hover tooltips on revenue bars
    var tip = document.getElementById('chartTooltip');
    el.querySelectorAll('.chart-bar').forEach(function (bar) {
      bar.addEventListener('mouseenter', function (e) {
        tip.innerHTML = '<strong>' + A.esc(bar.getAttribute('data-label')) + '</strong><br>' +
          A.money(bar.getAttribute('data-rev')) + ' &bull; ' + bar.getAttribute('data-orders') + ' orders';
        tip.style.opacity = '1';
      });
      bar.addEventListener('mousemove', function (e) {
        tip.style.left = Math.min(window.innerWidth - 180, e.clientX + 14) + 'px';
        tip.style.top = (e.clientY - 48) + 'px';
      });
      bar.addEventListener('mouseleave', function () { tip.style.opacity = '0'; });
    });
  };

  function emptyBox(title, sub) {
    return '<div class="empty"><div class="empty-icon"><svg viewBox="0 0 24 24"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><path d="M3 6h18"/></svg></div>' +
      '<h4>' + A.esc(title) + '</h4><p>' + A.esc(sub) + '</p></div>';
  }
})(window.Admin);
