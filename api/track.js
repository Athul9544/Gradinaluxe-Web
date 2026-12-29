const lib = require('./_lib');

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'GET') return lib.send(res, 405, { error: 'Method not allowed' });
  const awb = String(req.query.awb || '').trim();
  if (!/^[A-Za-z0-9-]{6,30}$/.test(awb)) return lib.send(res, 400, { error: 'Invalid AWB number.' });
  try {
    const data = await lib.shiprocketRequest('/courier/track/awb/' + encodeURIComponent(awb), 'GET', null, lib.getConfig());
    return lib.send(res, 200, data);
  } catch (e) {
    return lib.send(res, 400, { error: e.message || 'Tracking lookup failed.' });
  }
};
