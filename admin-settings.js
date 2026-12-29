/* Gradina Admin — Store settings, integrations, backup & data tools */
(function (A) {
  'use strict';

  A.renderSettings = function () {
    var el = document.getElementById('page-settings');
    var s = A.getSettings();

    el.innerHTML =
      '<div class="page-head">' +
        '<div><h2>Settings &amp; Integrations</h2><p>Configure your store details, check payment/shipping integrations, and manage data.</p></div>' +
      '</div>' +

      '<div class="grid-2">' +
        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Store Profile</h3><p class="panel-sub">Business details and WhatsApp ordering number</p></div></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              '<div class="field"><label>Store name</label><input class="input" id="setStoreName" value="' + A.esc(s.storeName) + '"></div>' +
              '<div class="field"><label>Support email</label><input class="input" id="setEmail" type="email" value="' + A.esc(s.email) + '"></div>' +
              '<div class="field"><label>WhatsApp / Phone number</label><input class="input" id="setPhone" value="' + A.esc(s.phone) + '" placeholder="918089718733"><span class="hint">Used for WhatsApp orders &amp; fallback. Include country code.</span></div>' +
              '<div class="field"><label>Currency symbol</label><input class="input" id="setCurrency" value="' + A.esc(s.currency) + '"></div>' +
              '<div class="field"><label>Low stock alert threshold</label><input class="input" id="setLowStock" type="number" min="0" value="' + Number(s.lowStock || 20) + '"></div>' +
            '</div>' +
            '<div class="field" style="margin-top:14px"><label>Business address</label><textarea class="input" id="setAddress">' + A.esc(s.address) + '</textarea></div>' +
            '<div class="flex" style="justify-content:flex-end;margin-top:16px"><button class="btn btn-primary" id="saveSettingsBtn">Save Store Settings</button></div>' +
          '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Checkout &amp; Shipping Integrations</h3><p class="panel-sub">Live status from your server <code>/api/config</code></p></div>' +
          '<button class="btn btn-xs btn-ghost" id="refreshIntBtn">Refresh</button></div>' +
          '<div class="panel-body" id="integrationBox"><div class="muted">Checking integration status…</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="panel-head"><div><h3 class="panel-title">Product Catalog Sync</h3><p class="panel-sub">Connect admin product edits with live server-side checkout pricing</p></div></div>' +
        '<div class="panel-body">' +
          '<div class="notice">Your live shop uses this server catalog so every customer sees the same prices. After editing prices or products in <strong>Products</strong>, click <strong>Copy Catalog JSON</strong> there, set <code>PRODUCT_CATALOG_JSON</code> in Vercel (project <code>gradina-web</code>), and redeploy. Stock and visibility changes take effect in this browser right away.</div>' +
          '<div class="code-block" id="catalogPreview">' + A.esc(JSON.stringify(A.buildServerCatalog(), null, 2)) + '</div>' +
          '<div class="flex" style="margin-top:12px;justify-content:flex-end"><button class="btn btn-dark btn-sm" id="copyCatalogBtn2">Copy JSON</button></div>' +
        '</div>' +
      '</div>' +

      '<div class="grid-2">' +
        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Data &amp; Backup</h3><p class="panel-sub">Export, import or seed demo data</p></div></div>' +
          '<div class="panel-body">' +
            '<div style="display:grid;gap:10px">' +
              '<div class="flex-between" style="padding:10px 0;border-bottom:1px solid var(--line-light)"><div><strong style="font-size:13px">Export full backup</strong><div class="cell-sub">Download products, orders, messages &amp; settings as JSON</div></div><button class="btn btn-sm btn-ghost" id="backupExportBtn">Download</button></div>' +
              '<div class="flex-between" style="padding:10px 0;border-bottom:1px solid var(--line-light)"><div><strong style="font-size:13px">Restore from backup</strong><div class="cell-sub">Import a previously exported JSON backup file</div></div><label class="btn btn-sm btn-ghost" style="cursor:pointer">Import JSON<input type="file" id="backupImportInput" accept=".json,application/json" style="display:none"></label></div>' +
              '<div class="flex-between" style="padding:10px 0;border-bottom:1px solid var(--line-light)"><div><strong style="font-size:13px">Add demo orders</strong><div class="cell-sub">Load sample orders to preview charts and reports</div></div><button class="btn btn-sm btn-ghost" id="addDemoBtn">Add 20 demo orders</button></div>' +
              '<div class="flex-between" style="padding:10px 0"><div><strong style="font-size:13px;color:var(--bad)">Clear demo orders</strong><div class="cell-sub">Remove only sample orders, keep real orders</div></div><button class="btn btn-sm btn-danger-soft" id="clearDemoBtn">Remove demo</button></div>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="panel-head"><div><h3 class="panel-title">Admin Security &amp; Reset</h3><p class="panel-sub">Password and factory reset</p></div></div>' +
          '<div class="panel-body">' +
            '<div class="form-grid">' +
              '<div class="field span-2"><label>New admin password</label><input class="input" id="newAdminPass" type="password" placeholder="Minimum 6 characters"><span class="hint">Stored locally on this browser. Default is <code>gradina123</code>.</span></div>' +
            '</div>' +
            '<div class="flex" style="justify-content:space-between;margin-top:16px;flex-wrap:wrap">' +
              '<button class="btn btn-primary btn-sm" id="changePassBtn">Update Password</button>' +
              '<button class="btn btn-danger-soft btn-sm" id="factoryResetBtn">Reset Everything</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.getElementById('saveSettingsBtn').onclick = function () {
      A.setSettings({
        storeName: document.getElementById('setStoreName').value.trim() || 'Gradina',
        email: document.getElementById('setEmail').value.trim(),
        phone: document.getElementById('setPhone').value.trim(),
        currency: document.getElementById('setCurrency').value.trim() || '\u20B9',
        lowStock: Math.max(0, parseInt(document.getElementById('setLowStock').value, 10) || 0),
        address: document.getElementById('setAddress').value.trim()
      });
      A.toast('Store settings saved.');
      A.render();
    };

    document.getElementById('refreshIntBtn').onclick = function () { loadIntegrations(); };
    document.getElementById('copyCatalogBtn2').onclick = A.copyServerCatalogJson;

    document.getElementById('backupExportBtn').onclick = function () {
      var data = {
        exportedAt: new Date().toISOString(),
        app: 'gradina-admin',
        version: 2,
        products: A.getProducts(),
        orders: A.getOrders(),
        messages: A.getMessages(),
        settings: A.getSettings()
      };
      A.downloadFile('gradina-admin-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data, null, 2), 'application/json');
      A.toast('Backup downloaded.');
    };

    document.getElementById('backupImportInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var data = JSON.parse(ev.target.result);
          if (!data || (!Array.isArray(data.products) && !Array.isArray(data.orders))) throw new Error('Not a valid Gradina backup file.');
          A.confirm({
            title: 'Restore backup?',
            message: 'This will overwrite current products, orders, messages and settings in this browser with the contents of the backup.',
            confirmText: 'Restore now',
            onConfirm: function () {
              if (Array.isArray(data.products)) A.setProducts(data.products);
              if (Array.isArray(data.orders)) A.setOrders(data.orders);
              if (Array.isArray(data.messages)) A.setMessages(data.messages);
              if (data.settings) A.setSettings(data.settings);
              try { localStorage.setItem(A.LS.demoFlag, '1'); } catch (err) {}
              A.toast('Backup restored successfully.');
              A.render();
            }
          });
        } catch (err) { A.toast('Invalid backup file: ' + err.message, 'error'); }
      };
      reader.readAsText(file);
    });

    document.getElementById('addDemoBtn').onclick = function () {
      var n = A.seedDemoOrders(20);
      A.toast(n + ' demo orders added.');
      A.render();
    };

    document.getElementById('clearDemoBtn').onclick = function () {
      var before = A.getOrders().length;
      var remaining = A.getOrders().filter(function (o) { return !o.demo; });
      A.setOrders(remaining);
      try { localStorage.setItem(A.LS.demoFlag, '1'); } catch (e) {}
      A.toast((before - remaining.length) + ' demo orders removed.');
      A.render();
    };

    document.getElementById('changePassBtn').onclick = function () {
      var v = document.getElementById('newAdminPass').value || '';
      if (v.length < 6) { A.toast('Password must be at least 6 characters.', 'error'); return; }
      try { localStorage.setItem('ft_admin_custom_password', v); } catch (e) {}
      document.getElementById('newAdminPass').value = '';
      A.toast('Admin password updated on this device.');
    };

    document.getElementById('factoryResetBtn').onclick = function () {
      A.confirm({
        title: 'Reset all store data?',
        message: 'All orders, custom products, messages and settings stored in this browser will be permanently deleted. Export a backup first!',
        danger: true, confirmText: 'Yes, reset everything',
        onConfirm: function () {
          try {
            localStorage.removeItem(A.LS.orders);
            localStorage.removeItem(A.LS.products);
            localStorage.removeItem(A.LS.messages);
            localStorage.removeItem(A.LS.settings);
            localStorage.removeItem(A.LS.demoFlag);
            localStorage.removeItem('ft_admin_custom_password');
          } catch (e) {}
          A.toast('Store data has been reset to defaults.');
          A.render();
        }
      });
    };

    loadIntegrations();
  };

  async function loadIntegrations() {
    var box = document.getElementById('integrationBox');
    if (!box) return;
    function statusRow(title, desc, ok, tag) {
      return '<div class="status-check">' +
        '<div class="status-check-icon" style="background:' + (ok ? 'var(--good-bg)' : 'var(--warn-bg)') + ';color:' + (ok ? 'var(--good)' : 'var(--warn)') + '">' +
          '<svg viewBox="0 0 24 24">' + (ok ? '<path d="M20 6L9 17l-5-5"/>' : '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>') + '</svg>' +
        '</div>' +
        '<div class="grow"><div style="font-weight:600;font-size:13.5px">' + A.esc(title) + '</div><div class="cell-sub">' + A.esc(desc) + '</div></div>' +
        '<span class="badge ' + (ok ? 'b-active' : 'b-low') + '">' + (tag || (ok ? 'Connected' : 'Not set')) + '</span>' +
      '</div>';
    }

    try {
      var res = await fetch('/api/config');
      if (!res.ok) throw new Error('Server endpoint returned HTTP ' + res.status);
      var cfg = await res.json();
      box.innerHTML =
        statusRow('Razorpay Online Payments', cfg.onlineEnabled ? 'UPI, cards & net banking checkout is live (Key ID: ' + cfg.razorpayKeyId + ')' : 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel', !!cfg.onlineEnabled, cfg.onlineEnabled ? 'Live' : 'Not configured') +
        statusRow('Shiprocket Delivery', cfg.shippingEnabled ? 'Automatic shipment & AWB generation is active' : 'Add SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD and SHIPROCKET_PICKUP_LOCATION', !!cfg.shippingEnabled, cfg.shippingEnabled ? 'Live' : 'Not configured') +
        statusRow('Google Sheets Orders Sync', cfg.sheetsEnabled ? 'Orders save to Google Sheets and sync into this dashboard' : 'Set GOOGLE_SHEET_WEBAPP_URL in Vercel to sync orders across devices', !!cfg.sheetsEnabled, cfg.sheetsEnabled ? 'Connected' : 'Not configured') +
        statusRow('Cash on Delivery (COD)', cfg.codEnabled ? 'Customers can choose COD at checkout' : 'COD is disabled (requires Shiprocket or COD_ENABLED=true)', !!cfg.codEnabled, cfg.codEnabled ? 'Enabled' : 'Disabled') +
        statusRow('Shipping Charges', 'Flat fee ' + A.money(cfg.shippingFee || 0) + (cfg.freeShippingAbove > 0 ? ' — free above ' + A.money(cfg.freeShippingAbove) : ''), true, 'Rule active');
    } catch (e) {
      box.innerHTML = '<div class="notice warn"><strong>Could not reach <code>/api/config</code>.</strong><br>' +
        A.esc(e.message) + '<br>If you opened admin.html directly from the file system, run <code>node server.js</code> and open <strong>http://localhost:8000/admin.html</strong> to enable live API status checks.</div>' +
        statusRow('Google Sheets Order Logger', 'Set GOOGLE_SHEET_WEBAPP_URL (and optional GOOGLE_SHEET_TOKEN) in Vercel environment variables', false, 'Manual check') +
        statusRow('Shiprocket AWB Tracking', 'Track button on orders queries /api/track using Shiprocket credentials', false, 'Manual check');
    }
  }
})(window.Admin);
