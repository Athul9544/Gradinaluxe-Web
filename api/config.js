const lib = require('./_lib');

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'GET') return lib.send(res, 405, { error: 'Method not allowed' });
  return lib.send(res, 200, lib.publicConfig(lib.getConfig()));
};
