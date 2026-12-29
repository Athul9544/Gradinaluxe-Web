/* Admin order sync: reads (and updates status of) orders stored in Google Sheets.
   Uses server-side env vars so the Sheet token is never exposed to the browser. */
const lib = require('./_lib');

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;

  const cfg = lib.getConfig();
  const url = cfg.sheetWebhookUrl;

  if (!url || !/^https:\/\/script\.google\.com\//i.test(url)) {
    if (req.method === 'GET') {
      return lib.send(res, 200, {
        configured: false,
        message: 'GOOGLE_SHEET_WEBAPP_URL is not set. Orders are currently read from this browser only.'
      });
    }
    return lib.send(res, 200, { ok: false, skipped: true, message: 'Google Sheets is not configured.' });
  }

  try {
    if (req.method === 'GET') {
      const fetchUrl = url + (url.indexOf('?') >= 0 ? '&' : '?') +
        'action=list&token=' + encodeURIComponent(cfg.sheetToken || '');
      const response = await fetch(fetchUrl, { method: 'GET', redirect: 'follow' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || ('Google Sheet responded with HTTP ' + response.status));
      }
      return lib.send(res, 200, {
        configured: true,
        orders: Array.isArray(data.orders) ? data.orders : []
      });
    }

    if (req.method === 'POST') {
      const body = await lib.readBody(req);
      const action = String(body.action || 'updateStatus');
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        body: JSON.stringify({
          action,
          token: cfg.sheetToken || '',
          orderId: String(body.orderId || ''),
          status: String(body.status || '')
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) {
        throw new Error(data.error || 'Could not update order in Google Sheets.');
      }
      return lib.send(res, 200, { ok: true });
    }

    return lib.send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    return lib.send(res, 502, { error: e.message || 'Google Sheet connection failed.' });
  }
};
